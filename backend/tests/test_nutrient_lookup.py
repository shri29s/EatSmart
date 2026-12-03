import asyncio
import nutrient

def test_normalize_and_avoid_wrong_preparation():
    assert nutrient.normalize_query('Chana Dal - 500gm') == 'chickpeas raw'
    assert nutrient.normalize_query('Moong Dal 1KG') == 'mung beans raw'
    assert nutrient.normalize_query('Acme sweetened milk 250ml') == 'acme sweetened milk'
    assert nutrient.match_confidence('onions raw', 'Onions, raw') == 1
    assert nutrient.match_confidence('onions raw', 'Onions, cooked, boiled') < .85
    assert nutrient.match_confidence('milk', 'Milk, sweetened, condensed') < .85
    assert nutrient.match_confidence('chickpeas raw', 'Apple, raw') == 0
    assert nutrient.match_confidence('mung beans raw', 'Green beans, raw') == 0
    assert nutrient.match_confidence('mung beans raw', 'Mung beans, sprouted, raw') < .85
    assert nutrient.match_confidence('sugars granulated', 'Sugar substitute, granulated') < .85
    assert nutrient.normalize_query('fresh pasteurised cow milk') == 'milk'
    assert nutrient.match_confidence('milk', 'Potato, mashed, made with milk') == 0
    assert nutrient.match_confidence('milk whole', 'Milk, whole, chocolate') == 0
    assert nutrient.match_confidence('milk', 'Milk, condensed, sweetened') == 0
    assert nutrient.match_confidence('milk', 'Milk, almond') == 0
    assert nutrient.match_confidence('milk whole', 'Milk, whole, 3.25% milkfat') >= .85

def test_nutrient_formats_units_and_missing():
    search = {'foodNutrients': [
        {'nutrientId': 2048, 'unitName': 'KCAL', 'value': 100},
        {'nutrientId': 1093, 'unitName': 'G', 'value': .1},
        {'nutrientId': 1063, 'unitName': 'G', 'value': 0},
        {'nutrientId': 1079, 'unitName': 'G', 'value': None},
        {'nutrientId': 1258, 'unitName': 'G', 'value': -1},
    ]}
    values = nutrient.nutrient_values(search)
    assert values == {'energy_kj': 418.4, 'sodium_mg': 100, 'sugars_g': 0}
    detail = {'foodNutrients': [{'nutrient': {'id': 1062, 'unitName': 'kJ'}, 'amount': 200}, {'nutrient': {'id': 1003, 'unitName': 'g'}, 'amount': 2}]}
    assert nutrient.nutrient_values(detail) == {'energy_kj': 200, 'protein_g': 2}

def test_hydrates_same_food_without_inventing_missing_values(monkeypatch):
    monkeypatch.setenv('USDA_API', 'test')
    calls = []
    class Response:
        def __init__(self, payload): self.payload = payload
        async def __aenter__(self): return self
        async def __aexit__(self, *args): pass
        def raise_for_status(self): pass
        async def json(self): return self.payload
    class Session:
        def __init__(self, **kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *args): pass
        def post(self, url, params, json):
            calls.append(json)
            if url.endswith('/search'):
                return Response({'foods': [{'fdcId': 7, 'description': 'Onions, raw', 'foodNutrients': []}]})
            return Response([{'fdcId': 7, 'foodNutrients': [{'nutrient': {'id': 1003, 'unitName': 'g'}, 'amount': 1.2}]}])
    monkeypatch.setattr(nutrient.aiohttp, 'ClientSession', Session)
    foods = asyncio.run(nutrient.search_foods('Vengayam'))
    assert calls[0]['query'] == 'onions raw'
    assert calls[1]['fdcIds'] == [7]
    assert foods[0]['nutrients'] == {'protein_g': 1.2}
