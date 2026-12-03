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
