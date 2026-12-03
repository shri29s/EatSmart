import asyncio
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from database import Base
import food_matching as matching


def food(id=1, confidence=.95):
    return {'id': id, 'name': 'Peanuts, roasted, salted', 'confidence': confidence,
            'nutrients': {'protein_g': 25}}


def test_cache_expiry_refresh_and_user_isolation(monkeypatch):
    engine = create_engine('sqlite://')
    Base.metadata.create_all(engine)
    monkeypatch.setenv('NUTRITION_CACHE_TTL_DAYS', '180')
    monkeypatch.setattr(matching.time, 'time', lambda: 1000)
    with Session(engine) as db:
        matching.save_match(db, 'Brand Peanuts', [food()], 1, {'brand': 'Brand'})
        db.commit()
        assert matching.cached_foods(db, ' BRAND   Peanuts ', 'alice')[0]['_cache']['selected_id'] == 1
        assert matching.cached_foods(db, 'OtherBrand Peanuts', 'alice') is None
        matching.save_match(db, 'Brand Peanuts', [food(2)], 2, owner='alice')
        db.commit()
        assert matching.cached_foods(db, 'Brand Peanuts', 'alice')[0]['id'] == 2
        assert matching.cached_foods(db, 'Brand Peanuts', 'bob')[0]['id'] == 1
        monkeypatch.setattr(matching.time, 'time', lambda: 1000 + 180 * 86400)
        assert matching.cached_foods(db, 'Brand Peanuts', 'alice') is None
        matching.save_match(db, 'Brand Peanuts', [food(3)], 3)
        db.commit()
        assert matching.cached_foods(db, 'Brand Peanuts', 'alice')[0]['id'] == 3
    engine.dispose()


@pytest.mark.parametrize('candidate_id,expected', [(2, 2), (999, None), (None, None)])
def test_llm_normalizes_brand_and_only_selects_real_records(monkeypatch, candidate_id, expected):
    def llm(schema, instruction, payload):
        if schema is matching.Normalizations:
            return schema(items=[{'index': 0, 'brand': 'Brand', 'query': 'peanuts roasted salted', 'is_food': True}])
        return schema(items=[{'index': 0, 'food_id': candidate_id}])
    monkeypatch.setattr(matching, 'llm_json', llm)
    async def search(query):
        assert query == 'peanuts roasted salted'
        return [food(1, .8), food(2, .79)]
    result = asyncio.run(matching.resolve(['Brand peanuts salted roasted'], search))
    records, selected, metadata = result['Brand peanuts salted roasted']
    assert selected == expected
    assert metadata['brand'] == 'Brand'
    assert records[0]['nutrients'] == {'protein_g': 25}


def test_nonfood_and_ambiguous_identity_skip_lookup(monkeypatch):
    monkeypatch.setattr(matching, 'llm_json', lambda schema, *args: schema(items=[
        {'index': 0, 'brand': None, 'query': None, 'is_food': False},
        {'index': 1, 'brand': None, 'query': None, 'is_food': True}]))
    async def search(query):
        raise AssertionError('Unknown identity must not be searched')
    result = asyncio.run(matching.resolve(['Detergent', 'Unreadable'], search))
    assert all(selected is None and not foods for foods, selected, _ in result.values())


def test_unavailable_llm_falls_back_without_accepting_weak_candidate(monkeypatch):
    monkeypatch.delenv('GROQ_API', raising=False)
    async def search(query):
        return [food(confidence=.2)]
    result = asyncio.run(matching.resolve(['peanuts'], search))
    assert result['peanuts'][1] is None


def test_llm_failure_is_recoverable(monkeypatch):
    monkeypatch.setenv('GROQ_API', 'test')
    def fail(**kwargs):
        raise TimeoutError()
    monkeypatch.setattr(matching.client, 'with_options', fail)
    assert matching.llm_json(matching.Normalizations, 'normalize', []) is None


@pytest.mark.parametrize('name', ['Aavin blue milk', 'AAVIN BLUE 500ML', 'Aavin Nice', 'Aavin delight', 'Aavin Delite 1L'])
def test_known_indian_milk_products_work_without_llm(monkeypatch, name):
    def unexpected(*args):
        raise AssertionError('Known product identity must not depend on an LLM')
    monkeypatch.setattr(matching, 'llm_json', unexpected)
    async def search(query):
        assert query == 'milk whole'
        return [{'id': 1, 'name': 'Milk, whole', 'confidence': 1, 'nutrients': {'protein_g': 3}}]
    foods, selected, metadata = asyncio.run(matching.resolve([name], search))[name]
    assert selected == 1
    assert metadata['generic_estimate'] is True
    assert metadata['brand'] == 'Aavin'
    assert metadata['variant']


@pytest.mark.parametrize('name', ['Aavin', 'Aavin Delight chocolate milk', 'Aavin blue ice cream',
                               'Aavin skimmed milk', 'Aavin Delight milk powder', 'Otherbrand blue milk'])
def test_catalog_does_not_erase_meaningful_variants(name):
    from indian_products import product_identity
    assert product_identity(name) is None
