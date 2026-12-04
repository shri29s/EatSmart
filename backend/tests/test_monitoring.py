import json
import logging
from types import SimpleNamespace

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

import app as app_module
from database import Base, LlmCall, Plan, ReceiptItemRow, User, UserEvent, UserLlmDaily
from monitoring import JsonFormatter, request_id_ctx, tracked_llm_call


def test_health_and_request_id():
    client = TestClient(app_module.app)
    res = client.get("/health", headers={"X-Request-ID": "req-test-123"})
    assert res.status_code == 200
    assert res.headers.get("X-Request-ID") == "req-test-123"


def test_json_formatter_includes_request_id():
    token = request_id_ctx.set("req-json-999")
    try:
        formatter = JsonFormatter()
        record = logging.LogRecord(
            name="test",
            level=logging.ERROR,
            pathname=__file__,
            lineno=1,
            msg="boom",
            args=(),
            exc_info=None,
        )
        parsed = json.loads(formatter.format(record))
        assert parsed["request_id"] == "req-json-999"
        assert parsed["level"] == "ERROR"
        assert parsed["message"] == "boom"
    finally:
        request_id_ctx.reset(token)


def test_tracked_llm_call_success_and_failure():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    SessionLocal = sessionmaker(engine, expire_on_commit=False)

    with SessionLocal() as db:
        db.add(User(id="u1"))
        db.commit()

        fake_resp = SimpleNamespace(usage=SimpleNamespace(prompt_tokens=100, completion_tokens=50))
        res = tracked_llm_call(
            "receipt_extraction",
            "openai/gpt-oss-120b",
            lambda: fake_resp,
            db=db,
            user_id="u1",
        )
        assert res is fake_resp

        with pytest.raises(RuntimeError, match="upstream"):
            tracked_llm_call(
                "receipt_extraction",
                "openai/gpt-oss-120b",
                lambda: (_ for _ in ()).throw(RuntimeError("upstream")),
                db=db,
                user_id="u1",
            )
        db.commit()

        calls = list(db.scalars(select(LlmCall)))
        assert len(calls) == 2
        assert calls[0].success is True
        assert calls[0].total_tokens == 150
        assert calls[1].success is False
        assert "RuntimeError" in (calls[1].error or "")

        daily = db.scalar(select(UserLlmDaily).where(UserLlmDaily.user_id == "u1"))
        assert daily is not None
        assert daily.call_count == 2


def test_submit_receipt_with_fk_enforcement_persists_llm_call(monkeypatch):
    from types import SimpleNamespace
    from fastapi.testclient import TestClient
    from sqlalchemy import event
    from sqlalchemy.pool import StaticPool
    import app as application
    import monitoring
    import mvp
    from authentication import current_user
    from database import session

    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    @event.listens_for(engine, "connect")
    def _fk_on(dbapi_conn, _):
        dbapi_conn.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    with factory() as db:
        db.add(Plan(id="free", name="Free"))
        db.commit()

    def db_dep():
        with factory() as db:
            yield db

    monkeypatch.setattr(application, "engine", engine)
    monkeypatch.setenv("GROQ_API", "test-key")
    monkeypatch.setattr(
        mvp.client.chat.completions,
        "create",
        lambda **kwargs: SimpleNamespace(
            choices=[SimpleNamespace(finish_reason="stop", message=SimpleNamespace(content='{"items": [{"raw_name": "Apple", "name": "Apple", "qty": 1, "unit": "pcs", "amount": 20}], "net_amount": 20, "total_items": 1}'))],
            usage=SimpleNamespace(prompt_tokens=10, completion_tokens=5),
        ),
    )
    async def search(name):
        return [{"id": 1, "name": "Apple", "confidence": 1.0, "nutrients": {"energy_kj": 200, "sugars_g": 4, "sat_fat_g": 0, "sodium_mg": 1, "fiber_g": 4, "protein_g": 2}}]
    monkeypatch.setattr(mvp, "search_foods", search)

    application.app.dependency_overrides[session] = db_dep
    application.app.dependency_overrides[current_user] = lambda: "alice"
    try:
        with TestClient(application.app) as client:
            resp = client.post("/receipts", json={"raw_ocr_text": "Apple 20", "purchased_at": "2026-12-03"})
            assert resp.status_code == 201
            rid = resp.json()["id"]
        with factory() as db:
            calls = list(db.scalars(select(LlmCall)))
            assert len(calls) == 1
            assert calls[0].receipt_id == rid
            # Telemetry FK failure must not poison the caller's session.
            monitoring._record_llm_db(
                db, user_id="alice", receipt_id="nonexistent", purpose="test", model="m",
                prompt_tokens=1, completion_tokens=1, cost_usd=0.0, latency_ms=1, success=True, error=None,
            )
            assert db.get(User, "alice") is not None
    finally:
        application.app.dependency_overrides.clear()
        engine.dispose()


def test_receipt_lifecycle_syncs_receipt_items(monkeypatch):
    from fastapi.testclient import TestClient
    from sqlalchemy import event
    from sqlalchemy.pool import StaticPool
    import app as application
    import mvp
    from authentication import current_user
    from database import session

    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    @event.listens_for(engine, "connect")
    def _fk_on(dbapi_conn, _):
        dbapi_conn.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    with factory() as db:
        db.add(Plan(id="free", name="Free"))
        db.commit()

    def db_dep():
        with factory() as db:
            yield db

    monkeypatch.setattr(application, "engine", engine)
    monkeypatch.setenv("GROQ_API", "test-key")
    monkeypatch.setattr(
        mvp.client.chat.completions,
        "create",
        lambda **kwargs: SimpleNamespace(
            choices=[SimpleNamespace(finish_reason="stop", message=SimpleNamespace(content='{"items": [{"raw_name": "APPLE 1KG", "name": "Apple", "qty": 1, "unit": "kg", "amount": 100}, {"raw_name": "SODA", "name": "Soda", "qty": 1, "unit": "pcs", "amount": 40}], "net_amount": 140, "total_items": 2}'))],
            usage=SimpleNamespace(prompt_tokens=10, completion_tokens=5),
        ),
    )

    async def search(name):
        if name.lower() == "apple":
            return [
                {"id": 1, "name": "Apple, raw", "confidence": 0.92, "nutrients": {"energy_kj": 218, "sugars_g": 10, "sat_fat_g": 0, "sodium_mg": 1, "fiber_g": 2.4, "protein_g": 0.3}},
                {"id": 2, "name": "Apple juice", "confidence": 0.70, "nutrients": {"energy_kj": 190, "sugars_g": 11, "sat_fat_g": 0, "sodium_mg": 4, "fiber_g": 0.2, "protein_g": 0.1}},
            ]
        return [{"id": 3, "name": "Cola", "confidence": 0.55, "nutrients": {"energy_kj": 180, "sugars_g": 10.6, "sat_fat_g": 0, "sodium_mg": 4, "fiber_g": 0, "protein_g": 0}}]

    monkeypatch.setattr(mvp, "search_foods", search)

    application.app.dependency_overrides[session] = db_dep
    application.app.dependency_overrides[current_user] = lambda: "alice"
    try:
        with TestClient(application.app) as client:
            resp = client.post("/receipts", json={"raw_ocr_text": "APPLE 1KG 100\nSODA 40", "purchased_at": "2026-12-03"})
            assert resp.status_code == 201
            data = resp.json()
            rid = data["id"]
            apple_id, soda_id = data["items"][0]["id"], data["items"][1]["id"]

            with factory() as db:
                rows = {r.name: r for r in db.scalars(select(ReceiptItemRow).where(ReceiptItemRow.receipt_id == rid))}
                assert set(rows) == {"Apple", "Soda"}
                assert rows["Apple"].match_id == "1"
                assert rows["Apple"].match_confidence == pytest.approx(0.92)
                assert rows["Apple"].category == "Produce"
                assert rows["Apple"].user_corrected is False
                assert rows["Soda"].category == "Beverages"
                assert rows["Soda"].match_confidence == pytest.approx(0.55)
                assert rows["Soda"].user_corrected is False

            # Confirm: keep Apple unchanged, remove Soda, add Banana.
            confirm_resp = client.put(
                f"/receipts/{rid}/items",
                json={
                    "items": [
                        {"id": apple_id, "name": "Apple", "raw_name": "APPLE 1KG", "quantity": 1, "unit": "kg", "price": 100},
                        {"name": "Banana", "raw_name": "BANANA", "quantity": 2, "unit": "pcs", "price": 30},
                    ]
                },
            )
            assert confirm_resp.status_code == 200

            with factory() as db:
                rows = {r.name: r for r in db.scalars(select(ReceiptItemRow).where(ReceiptItemRow.receipt_id == rid))}
                assert set(rows) == {"Apple", "Banana"}
                assert rows["Apple"].category == "Produce"
                assert rows["Apple"].user_corrected is False
                assert rows["Banana"].category == "Produce"
                assert rows["Banana"].user_corrected is True

            # Match: override Apple's food match -> marks Apple as user_corrected.
            match_resp = client.post(f"/receipts/{rid}/items/{apple_id}/match", json={"food_id": 2})
            assert match_resp.status_code == 200

            with factory() as db:
                rows = {r.name: r for r in db.scalars(select(ReceiptItemRow).where(ReceiptItemRow.receipt_id == rid))}
                assert rows["Apple"].match_id == "2"
                assert rows["Apple"].match_confidence == pytest.approx(0.70)
                assert rows["Apple"].user_corrected is True
                assert rows["Banana"].user_corrected is True
    finally:
        application.app.dependency_overrides.clear()
        engine.dispose()


def test_backfill_receipt_items():
    from database import FoodCache, Receipt
    from food_matching import cache_key
    from monitoring import backfill_receipt_items

    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    SessionLocal = sessionmaker(engine, expire_on_commit=False)

    with SessionLocal() as db:
        db.add(User(id="u1"))
        db.add(
            FoodCache(
                query=cache_key("Milk", owner="u1"),
                foods=[{"id": 10, "_cache": {"method": "user_correction", "selected_id": 10}}],
            )
        )
        db.add(
            Receipt(
                id="r1",
                user_id="u1",
                data={
                    "id": "r1",
                    "raw_ocr_text": "Milk 50",
                    "store_name": "Grocery receipt",
                    "currency": "INR",
                    "purchased_at": "2026-12-01",
                    "status": "scored",
                    "items": [
                        {
                            "id": "item-1",
                            "name": "Milk",
                            "raw_name": "MILK 1L",
                            "quantity": 1,
                            "unit": "l",
                            "price": 50,
                            "suggestions": [],
                            "match_id": 10,
                            "match_confidence": 0.88,
                            "score": 75.0,
                            "bucket": "healthy",
                            "allergen_warnings": [],
                        }
                    ],
                    "score": 75.0,
                },
            )
        )
        db.commit()

        count = backfill_receipt_items(db)
        db.commit()
        assert count == 1

        rows = list(db.scalars(select(ReceiptItemRow)))
        assert len(rows) == 1
        assert rows[0].receipt_id == "r1"
        assert rows[0].name == "Milk"
        assert rows[0].category == "Dairy & Eggs"
        assert rows[0].match_id == "10"
        assert rows[0].match_confidence == pytest.approx(0.88)
        assert rows[0].score == pytest.approx(75.0)
        assert rows[0].bucket == "healthy"
        assert rows[0].user_corrected is True


def test_extracted_category_is_preserved_for_unmatched_items(monkeypatch):
    from fastapi.testclient import TestClient
    from sqlalchemy import event
    from sqlalchemy.pool import StaticPool
    import app as application
    import mvp
    from authentication import current_user
    from database import session

    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    @event.listens_for(engine, "connect")
    def _fk_on(dbapi_conn, _):
        dbapi_conn.execute("PRAGMA foreign_keys=ON")

    Base.metadata.create_all(engine)
    factory = sessionmaker(engine, expire_on_commit=False)
    with factory() as db:
        db.add(Plan(id="free", name="Free"))
        db.commit()

    def db_dep():
        with factory() as db:
            yield db

    monkeypatch.setattr(application, "engine", engine)
    monkeypatch.setenv("GROQ_API", "test-key")
    monkeypatch.setattr(
        mvp.client.chat.completions,
        "create",
        lambda **kwargs: SimpleNamespace(
            choices=[SimpleNamespace(finish_reason="stop", message=SimpleNamespace(content='{"items": [{"raw_name": "VIM BAR 200G", "name": "Vim Bar", "category": "Household & Personal Care", "qty": 1, "unit": "pcs", "amount": 25}], "net_amount": 25, "total_items": 1}'))],
            usage=SimpleNamespace(prompt_tokens=10, completion_tokens=5),
        ),
    )

    async def search(name):
        return []

    monkeypatch.setattr(mvp, "search_foods", search)
    application.app.dependency_overrides[session] = db_dep
    application.app.dependency_overrides[current_user] = lambda: "alice"
    try:
        with TestClient(application.app) as client:
            resp = client.post("/receipts", json={"raw_ocr_text": "VIM BAR 200G 25", "purchased_at": "2026-12-03"})
            assert resp.status_code == 201
            data = resp.json()
            assert data["items"][0]["category"] == "Household & Personal Care"
            with factory() as db:
                row = db.scalar(select(ReceiptItemRow).where(ReceiptItemRow.receipt_id == data["id"]))
                assert row is not None
                assert row.category == "Household & Personal Care"
                assert row.match_id is None
    finally:
        application.app.dependency_overrides.clear()
        engine.dispose()
