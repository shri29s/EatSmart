import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app import app
from authentication import current_user
from database import Base, session
from schemas import Item
from models import ExtractedNutrient
from nutrient_score import score_items, points, SUGARS_G
import mvp
import app as application

@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv("GROQ_API", raising=False)
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    monkeypatch.setattr(application, 'engine', engine)
    factory = sessionmaker(engine)
    def db():
        with factory() as value:
            yield value
    app.dependency_overrides[session] = db
    app.dependency_overrides[current_user] = lambda: "alice"
    monkeypatch.setattr(mvp, "extract", lambda text: [Item(id="extracted", name="Apple", quantity=1, price=20)])
    async def search(name):
        return [{"id": 1, "name": "Apple", "confidence": 1.0, "nutrients": {"energy_kj": 200, "sugars_g": 4, "sat_fat_g": 0, "sodium_mg": 1, "fiber_g": 4, "protein_g": 2}}]
    monkeypatch.setattr(mvp, "search_foods", search)
    with TestClient(app) as value:
        yield value
    app.dependency_overrides.clear()
    engine.dispose()

def setup(client):
    assert client.put('/me/profile', json={"age": 25, "sex": "female", "goal": "balanced", "allergies": ["milk"]}).status_code == 200
    response = client.post('/receipts', json={"raw_ocr_text": "Apple 20", "purchased_at": "2026-11-03"})
    assert response.status_code == 201
    return response.json()['id']

def test_pipeline(client):
    rid = setup(client)
    assert client.get(f'/receipts/{rid}').json()['status'] == 'scored'
    assert client.get('/reports?start=2026-11-01').json()['spending']['total'] == 20
    r = client.put(f'/receipts/{rid}/items', json={"items": [{"name": "Apple", "price": 20}, {"name": "Apple", "price": None}]}).json()
    assert r['status'] == 'scored'
    assert r['score'] is not None
    report = client.get('/reports?start=2026-11-01').json()
    assert report['spending']['total'] == 20
    assert report['spending']['unpriced_items'] == 1
    assert report['spending']['buckets']['healthy'] == 20
    assert report['spending']['percentages']['healthy'] == 100


def test_upload_cache_hit_then_expiry_refresh(client, monkeypatch):
    import food_matching
    monkeypatch.setattr(food_matching.time, 'time', lambda: 1000)
    first = setup(client)
    calls = []
    async def refreshed(name):
        calls.append(name)
        return [{'id': 8, 'name': 'Apple', 'confidence': 1, 'nutrients': {'protein_g': 1}}]
    monkeypatch.setattr(mvp, 'search_foods', refreshed)
    second = setup(client)
    assert calls == []
    assert client.get(f'/receipts/{second}').json()['items'][0]['match_id'] == 1
    monkeypatch.setattr(food_matching.time, 'time', lambda: 1000 + 180 * 86400)
    third = setup(client)
    assert calls == ['apple']
    assert client.get(f'/receipts/{third}').json()['items'][0]['match_id'] == 8
    assert client.get(f'/receipts/{first}').json()['items'][0]['match_id'] == 1


def test_removed_match_is_not_reselected_on_next_upload(client):
    rid = setup(client)
    client.post(f'/receipts/{rid}/items/extracted/match', json={'food_id': None})
    next_id = setup(client)
    assert client.get(f'/receipts/{next_id}').json()['items'][0]['match_id'] is None

def test_ownership(client):
    rid = setup(client)
    app.dependency_overrides[current_user] = lambda: 'bob'
    assert client.get(f'/receipts/{rid}').status_code == 404
    assert client.put(f'/receipts/{rid}/items', json={"items": [{"name": "Apple"}]}).status_code == 404
    assert client.get('/receipts').json() == []

def test_profile_required(client):
    rid = client.post('/receipts', json={"raw_ocr_text": "Apple 20"}).json()['id']
    assert client.get(f'/receipts/{rid}').json()['status'] == 'scored'
    assert client.put(f'/receipts/{rid}/items', json={"items": [{"name": "Apple"}]}).status_code == 200

def test_missing_nutrition_never_scores_healthy(client, monkeypatch):
    async def search(name): return []
    monkeypatch.setattr(mvp, 'search_foods', search)
    rid = setup(client)
    r = client.put(f'/receipts/{rid}/items', json={"items": [{"name": "Unknown", "price": 15}]}).json()
    assert r['status'] == 'confirmed'
    assert r['score'] is None
    assert r['items'][0]['bucket'] == 'unknown'
    report = client.get('/reports?start=2026-11-01').json()
    assert report['spending']['buckets']['unknown'] == 15

def test_match_override_and_state(client, monkeypatch):
    async def search(name):
        return [{"id": 2, "name": "Milk", "confidence": .3, "nutrients": {}}]
    monkeypatch.setattr(mvp, 'search_foods', search)
    rid = setup(client)
    assert client.post(f'/receipts/{rid}/items/extracted/match', json={"food_id": 999}).status_code == 422
    r = client.put(f'/receipts/{rid}/items', json={"items": [{"name": "Milk", "price": 25}]}).json()
    item = r['items'][0]
    assert item['allergen_warnings'] == ['milk']
    assert item['match_id'] is None
    assert item['match_confidence'] is None
    assert item['score'] is None  # Selecting a record does not invent missing nutrients.
    path = f'/receipts/{rid}/items/{item["id"]}/match'
    assert client.post(path, json={"food_id": 999}).status_code == 422
    assert client.post(path, json={"food_id": 2}).json()['items'][0]['match_id'] == 2
    cleared = client.post(path, json={"food_id": None}).json()['items'][0]
    assert cleared['match_id'] is None
    assert cleared['score'] is None
    assert client.get(f'/receipts/{rid}').json()['items'][0]['match_id'] is None

@pytest.mark.parametrize('confidences, expected', [([], None), ([.2], None), ([.2, .1], None), ([.9, .89], None), ([.95, .8], 1)])
def test_default_nutrient_selection(client, monkeypatch, confidences, expected):
    async def search(name):
        return [{"id": index + 1, "name": f"Food {index}", "confidence": confidence, "nutrients": {}}
                for index, confidence in enumerate(confidences)]
    monkeypatch.setattr(mvp, 'search_foods', search)
    rid = setup(client)
    result = client.put(f'/receipts/{rid}/items', json={"items": [{"name": "Food", "price": 20}]}).json()
    assert result['items'][0]['match_id'] == expected
    assert client.get(f'/receipts/{rid}').json()['items'][0]['match_id'] == expected

def test_validation(client):
    rid = setup(client)
    for item in [{"name": " "}, {"name": "Apple", "quantity": 0}, {"name": "Apple", "price": -1}]:
        assert client.put(f'/receipts/{rid}/items', json={"items": [item]}).status_code == 422
    assert client.get('/reports?period=daily').status_code == 422
    assert client.put('/me/profile', json={"age": 0, "sex": "other", "goal": "balanced"}).status_code == 422

def test_auth_required(client):
    app.dependency_overrides.pop(current_user)
    assert client.get('/health').status_code == 200
    assert client.get('/me').status_code == 401
    assert client.get('/receipts').status_code == 401

def test_extraction_failure_reviewable(client, monkeypatch):
    monkeypatch.setattr(mvp, 'extract', lambda text: [])
    r = client.post('/receipts', json={"raw_ocr_text": "Unreadable receipt"}).json()
    assert r['status'] == 'needs_review'
    assert r['notice']

def test_delete_data(client, monkeypatch):
    setup(client)
    monkeypatch.setattr(mvp, 'firebase_app', lambda: None)
    monkeypatch.setattr(mvp.auth, 'delete_user', lambda *args, **kwargs: None)
    assert client.delete('/me').status_code == 204
    assert client.get('/receipts').json() == []
    assert client.get('/me').json()['profile'] is None

def test_score_missing_values_and_thresholds():
    assert points(4.5, SUGARS_G) == 0
    assert points(4.6, SUGARS_G) == 1
    assert score_items([ExtractedNutrient(item_name='unknown')])[0].health_score is None

def test_period_boundaries():
    from datetime import date
    assert mvp.bounds('monthly', date(2026, 1, 15)) == (date(2026, 1, 1), date(2026, 2, 1), date(2025, 12, 1))
    assert mvp.bounds('weekly', date(2026, 11, 3)) == (date(2026, 11, 2), date(2026, 11, 9), date(2026, 10, 26))

def test_printed_purchase_date(client):
    receipt = client.post('/receipts', json={"raw_ocr_text": "Date 03/10/2026\nApple 20"}).json()
    assert receipt['purchased_at'] == '2026-10-03'
    explicit = client.post('/receipts', json={"raw_ocr_text": "Date 03/10/2026\nApple 20", "purchased_at": "2026-10-04"}).json()
    assert explicit['purchased_at'] == '2026-10-04'


def test_receipt_deletion_ownership_and_reports(client):
    rid = setup(client)
    other = setup(client)
    client.put(f'/receipts/{rid}/items', json={'items': [{'name': 'Apple', 'price': 20}]})
    app.dependency_overrides[current_user] = lambda: 'bob'
    assert client.delete(f'/receipts/{rid}').status_code == 404
    app.dependency_overrides[current_user] = lambda: 'alice'
    assert client.delete(f'/receipts/{rid}').status_code == 204
    assert client.get(f'/receipts/{rid}').status_code == 404
    assert [r['id'] for r in client.get('/receipts').json()] == [other]
    assert client.get('/reports?start=2026-11-01').json()['spending']['total'] == 20
    app.dependency_overrides.pop(current_user)
    assert client.delete(f'/receipts/{other}').status_code == 401


def test_reextract_preserves_saved_draft_on_failure(client, monkeypatch):
    monkeypatch.setattr(mvp, 'extract', lambda text: [])
    rid = setup(client)
    monkeypatch.setattr(mvp, 'extract', lambda text: [])
    assert client.post(f'/receipts/{rid}/extract').status_code == 502
    assert client.get(f'/receipts/{rid}').json()['items'] == []
    monkeypatch.setattr(mvp, 'extract', lambda text: [Item(id='new', name='Milk')])
    assert client.post(f'/receipts/{rid}/extract').json()['items'][0]['name'] == 'Milk'
    client.put(f'/receipts/{rid}/items', json={'items': [{'name': 'Milk'}]})
    assert client.post(f'/receipts/{rid}/extract').status_code == 409


def test_report_item_weighting_and_unknown_spend(client, monkeypatch):
    async def search(name):
        return [{'id': 1, 'name': name, 'confidence': 1, 'nutrients': {}}]
    monkeypatch.setattr(mvp, 'search_foods', search)
    ids = [setup(client), setup(client)]
    client.put(f'/receipts/{ids[0]}/items', json={'items': [{'name': 'A', 'price': 10}]})
    client.put(f'/receipts/{ids[1]}/items', json={'items': [{'name': 'B', 'price': 20}, {'name': 'C', 'price': 30}, {'name': 'D', 'price': 40}]})
    # Set known scores to prove reports weight items, not receipt averages.
    from database import Receipt
    with next(app.dependency_overrides[session]()) as db:
        for rid, scores in zip(ids, [[90], [30, 30, None]]):
            row = db.get(Receipt, rid)
            data = dict(row.data)
            data['items'] = [dict(i, score=score) for i, score in zip(data['items'], scores)]
            row.data = data
        db.commit()
    report = client.get('/reports?start=2026-11-01').json()
    assert report['average_score'] == 50
    assert report['trend'][0]['score'] == 50
    assert report['scored_items'] == 3
    assert report['unknown_items'] == 1
    assert report['total_items'] == 4
    assert report['spending']['total'] == 100


def test_extraction_keeps_valid_items_with_damaged_values(monkeypatch):
    from types import SimpleNamespace
    monkeypatch.setenv('GROQ_API', 'test')
    response = SimpleNamespace(choices=[SimpleNamespace(finish_reason='stop', message=SimpleNamespace(content='{"items":[{"name":"Milk","amount":20,"qty":1},{"name":"Rice","amount":"unclear","qty":-1}]}'))])
    monkeypatch.setattr(mvp.client.chat.completions, 'create', lambda **kwargs: response)
    items = mvp.extract('Synthetic receipt')
    assert len(items) == 2
    assert items[0].price == 20
    assert items[1].price is None
    assert items[1].quantity == 1


def test_historical_receipt_and_date_correction(client):
    rid = setup(client)
    body = {'items': [{'name': 'Apple', 'price': 148}], 'purchased_at': '2026-09-02'}
    assert client.put(f'/receipts/{rid}/items', json=body).status_code == 200
    assert client.get('/reports?period=monthly&start=2026-11-05').json()['spending']['total'] == 0
    assert client.get('/reports?period=monthly&start=2026-09-01').json()['spending']['total'] == 148
    assert client.get('/reports?period=weekly&start=2026-09-02').json()['spending']['total'] == 148
    body['purchased_at'] = '2026-11-05'
    assert client.put(f'/receipts/{rid}/items', json=body).json()['purchased_at'] == '2026-11-05'
    assert client.get('/reports?start=2026-11-05').json()['spending']['total'] == 148
    assert client.get('/reports?start=2026-09-01').json()['spending']['total'] == 0
    body['purchased_at'] = '2026-02-30'
    assert client.put(f'/receipts/{rid}/items', json=body).status_code == 422


def test_suggestion_scores_match_selected_scores(client, monkeypatch):
    async def search(name):
        return [
            {'id': 1, 'name': 'Lower nutrients', 'confidence': .5, 'nutrients': dict(energy_kj=200, sugars_g=0, sat_fat_g=0, sodium_mg=0, fiber_g=4, protein_g=4)},
            {'id': 2, 'name': 'Higher nutrients', 'confidence': .5, 'nutrients': dict(energy_kj=4000, sugars_g=50, sat_fat_g=12, sodium_mg=1000, fiber_g=0, protein_g=0)},
            {'id': 3, 'name': 'Incomplete', 'confidence': .5, 'nutrients': {'protein_g': 3}},
        ]
    monkeypatch.setattr(mvp, 'search_foods', search)
    rid = setup(client)
    result = client.put(f'/receipts/{rid}/items', json={'items': [{'name': 'Food', 'price': 20}]}).json()
    item = result['items'][0]
    assert [f['bucket'] for f in item['suggestions']] == ['healthy', 'unhealthy', 'unknown']
    assert item['suggestions'][2]['score'] is None
    for food in item['suggestions']:
        selected = client.post(f'/receipts/{rid}/items/{item["id"]}/match', json={'food_id': food['id']}).json()['items'][0]
        assert selected['score'] == food['score']
        assert selected['bucket'] == food['bucket']
    # Persisted suggestions and old records get previews when read too.
    assert client.get(f'/receipts/{rid}').json()['items'][0]['suggestions'][0]['bucket'] == 'healthy'


def test_price_date_edits_preserve_match_and_rename_resets_it(client, monkeypatch):
    rid = setup(client)
    result = client.put(f'/receipts/{rid}/items', json={'items': [{'name': 'Apple', 'price': 20}]}).json()
    original = result['items'][0]
    async def no_lookup(name):
        raise AssertionError('An unchanged matched food should not need lookup')
    monkeypatch.setattr(mvp, 'search_foods', no_lookup)
    revised = {'id': original['id'], 'name': 'Apple', 'price': 50, 'quantity': 2}
    result = client.put(f'/receipts/{rid}/items', json={'items': [revised], 'purchased_at': '2026-10-01'}).json()
    assert result['items'][0]['match_id'] == original['match_id']
    assert result['items'][0]['id'] == original['id']
    assert result['items'][0]['price'] == 50
    assert result['purchased_at'] == '2026-10-01'
    assert client.put(f'/receipts/{rid}/items', json={'items': [revised, revised]}).status_code == 422
    assert client.put(f'/receipts/{rid}/items', json={'items': [dict(revised, id='not-in-this-receipt')]}).status_code == 422
    async def no_match(name): return []
    monkeypatch.setattr(mvp, 'search_foods', no_match)
    revised['name'] = 'Different food'
    result = client.put(f'/receipts/{rid}/items', json={'items': [revised]}).json()
    assert result['items'][0]['match_id'] is None
    assert result['items'][0]['score'] is None


def test_build_extracted_items_merges_continuations_and_repairs_dropped_decimals():
    parsed = {
        'items': [
            {'raw_name': 'AASHIRVAD MP AT1 1KG', 'name': 'AASHIRVAD MP AT1', 'qty': 1.0, 'unit': 'kg', 'mrp': 75.0, 'rate': 69.0, 'amount': 69.0},
            {'raw_name': 'FREEDOM REFINED SUNFLOWER', 'name': 'FREEDOM REFINED SUNFLOWER', 'qty': 3.0, 'unit': 'pcs', 'mrp': 175.0, 'rate': 175.0, 'amount': 525.0},
            {'raw_name': 'DOUBLEHORSEMOC ALL1/2KG', 'name': 'DOUBLEHORSEMOC ALL', 'qty': 1.0, 'unit': 'kg', 'mrp': 100.0, 'rate': 88.0, 'amount': 88.0},
            {'raw_name': 'AASHIRVAD', 'name': 'AASHIRVAD', 'qty': 1.0, 'unit': 'pcs', 'mrp': 41.0, 'rate': 38.0, 'amount': 3800.0},
            {'raw_name': 'BANSIRAVA 500G', 'name': 'BANSIRAVA', 'qty': None, 'unit': 'g', 'mrp': None, 'rate': None, 'amount': None},
            {'raw_name': 'LALITHA IDLY', 'name': 'LALITHA IDLY', 'qty': 1.0, 'unit': 'pcs', 'mrp': 72.0, 'rate': 65.0, 'amount': 65.0},
            {'raw_name': 'RAVVA 1KG', 'name': 'RAVVA', 'qty': None, 'unit': 'kg', 'mrp': None, 'rate': None, 'amount': None},
        ],
        'net_amount': 785.0,
        'total_items': 5,
    }
    items = mvp._build_extracted_items(parsed)
    assert len(items) == 5
    assert items[3].name == 'AASHIRVAD BANSIRAVA'
    assert items[3].unit == 'g'
    assert items[3].price == 38.0
    assert items[4].name == 'LALITHA IDLY RAVVA'
    assert items[4].unit == 'kg'
    assert items[4].price == 65.0
    assert sum(i.price for i in items if i.price is not None) == 785.0


def test_build_extracted_items_repairs_dropped_decimal_via_net_amount_and_fills_missing_amount():
    parsed = {
        'items': [
            {'raw_name': 'ITEM A', 'name': 'ITEM A', 'qty': 2.0, 'unit': 'pcs', 'mrp': 50.0, 'rate': 45.0, 'amount': None},
            {'raw_name': 'ITEM B', 'name': 'ITEM B', 'qty': 1.0, 'unit': 'pcs', 'mrp': 41.0, 'rate': 3800.0, 'amount': 3800.0},
        ],
        'net_amount': 128.0,
        'total_items': 2,
    }
    items = mvp._build_extracted_items(parsed)
    assert [i.price for i in items] == [90.0, 38.0]


def test_build_extracted_items_does_not_merge_unpriced_item_without_total_items():
    parsed = {
        'items': [
            {'raw_name': 'ITEM A', 'name': 'ITEM A', 'qty': 1.0, 'unit': 'pcs', 'mrp': None, 'rate': 50.0, 'amount': 50.0},
            {'raw_name': 'ITEM B', 'name': 'ITEM B', 'qty': None, 'unit': 'pcs', 'mrp': None, 'rate': None, 'amount': None},
        ],
        'net_amount': None,
        'total_items': None,
    }
    items = mvp._build_extracted_items(parsed)
    assert len(items) == 2
