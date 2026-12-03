"""USDA lookup with name normalization and same-record nutrient hydration."""
import os
import re
import math
import asyncio
import logging
import aiohttp
from difflib import SequenceMatcher
from models import ExtractedNutrient

CACHE_VERSION = 'v2:'
FIELDS = ('energy_kj', 'sugars_g', 'sat_fat_g', 'sodium_mg', 'fiber_g', 'protein_g')
ALIASES = {
    'chana dal': 'chickpeas raw', 'kadalai paruppu': 'chickpeas raw',
    'moong dal': 'mung beans raw', 'paasi paruppu': 'mung beans raw',
    'masoor dal': 'lentils raw', 'masoordal': 'lentils raw',
    'toor dal': 'pigeon peas raw', 'tur dal': 'pigeon peas raw', 'turdal': 'pigeon peas raw',
    'thuvaram paruppu': 'pigeon peas raw', 'urad dal': 'mungo beans raw',
    'ulutham paruppu': 'mungo beans raw', 'atta': 'wheat flour whole grain',
    'vengayam': 'onions raw', 'thakkali': 'tomatoes raw', 'poondu': 'garlic raw',
    'paal': 'milk', 'sugar': 'sugars granulated',
}
NON_FOOD = re.compile(r'\b(deodorant|deo|detergent|soap|shampoo|handwash|towel|toothpaste|shorts)\b')

def normalize_query(name):
    name = name.lower().strip()
    name = re.sub(r'\b\d+(?:\.\d+)?\s*(?:kg|gm|g|ml|litre|liter|l|pcs)\b', ' ', name)
    name = re.sub(r'[^\w\s]', ' ', name)
    name = ' '.join(name.split())
    if 'milk' in name.split():
        # These descriptions are often absent from USDA's generic food titles.
        name = ' '.join(w for w in name.split() if w not in {
            'fresh', 'pasteurized', 'pasteurised', 'homogenized', 'homogenised', 'plain', 'dairy', 'cow', 'cows'})
    return ALIASES.get(name, name)

def tokens(text):
    return {w[:-1] if w.endswith('s') and len(w) > 3 else w for w in re.findall(r'[a-z0-9]+', text.lower())}

def match_confidence(query, label):
    q, f = tokens(query), tokens(label)
    if not q or not f:
        return 0.0
    # USDA search also returns dishes containing milk. Never offer those as
    # alternatives to plain milk, even to the LLM candidate selector.
    milk_variants = {'condensed', 'evaporated', 'powder', 'dry', 'dried', 'flavored', 'flavoured',
                     'sweetened', 'chocolate', 'strawberry', 'buttermilk', 'soy', 'almond', 'oat', 'coconut'}
    if 'milk' in q and not q & milk_variants:
        if not label.lower().startswith('milk') or (f & milk_variants) - q:
            return 0.0
        if f & {'shake', 'shakes', 'coffee', 'tea', 'potato', 'infant', 'formula', 'malted', 'beverage', 'drink'}:
            return 0.0
    qualifiers = {'raw', 'cooked', 'boiled', 'fried', 'roasted', 'salt', 'salted', 'unsalted', 'sweetened', 'unsweetened', 'dried', 'powder', 'juice', 'oil', 'sauce', 'syrup', 'sprouted', 'substitute'}
    identity = q - qualifiers
    if identity and not identity.issubset(f):
        return 0.0
    coverage = len(q & f) / len(q)
    similarity = SequenceMatcher(None, ' '.join(sorted(q)), ' '.join(sorted(f))).ratio()
    score = 0.72 * coverage + 0.28 * similarity
    if (q & qualifiers) != (f & qualifiers):
        score = min(score, 0.80)
    if coverage < 1:
        score = min(score, 0.79)
    return round(score, 3)

def nutrient_values(food):
    """Read both USDA formats; absent values remain absent, not zero."""
    values = {}
    for n in food.get('foodNutrients', []):
        meta = n.get('nutrient') or n
        nid = meta.get('id', n.get('nutrientId'))
        try:
            amount = float(n.get('amount', n.get('value')))
        except (TypeError, ValueError):
            continue
        if math.isfinite(amount) and amount >= 0:
            values[nid] = (amount, str(meta.get('unitName', n.get('unitName', ''))).lower())
    result = {}
    for nid in (1062, 1008, 2047, 2048):
        if nid in values:
            value, unit = values[nid]
            if unit in ('kj', 'kcal'):
                result['energy_kj'] = round(value * (4.184 if unit == 'kcal' else 1), 2)
                break
    for nid, field, expected in ((2000, 'sugars_g', 'g'), (1063, 'sugars_g', 'g'), (1258, 'sat_fat_g', 'g'), (1093, 'sodium_mg', 'mg'), (1079, 'fiber_g', 'g'), (1003, 'protein_g', 'g')):
        if nid in values and field not in result:
            value, unit = values[nid]
            if unit not in ('g', 'mg'):
                continue
            factor = 1 if unit == expected else 1000 if expected == 'mg' else .001
            result[field] = round(value * factor, 4)
    return result

async def search_foods(name: str) -> list[dict]:
    key = os.getenv('USDA_API')
    query = normalize_query(name)
    if not key or not query or NON_FOOD.search(query):
        return []
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=20)) as session:
            async with session.post('https://api.nal.usda.gov/fdc/v1/foods/search', params={'api_key': key}, json={'query': query, 'pageSize': 30, 'dataType': ['Foundation', 'SR Legacy', 'Survey (FNDDS)']}) as response:
                response.raise_for_status()
                foods = (await response.json()).get('foods', [])
            result = []
            for food in foods:
                label = food.get('description', '')
                confidence = match_confidence(query, label)
                if confidence < .35:
                    continue
                result.append({'id': food['fdcId'], 'name': label, 'confidence': confidence, 'nutrients': nutrient_values(food)})
            result.sort(key=lambda f: (f['confidence'], len(f['nutrients'])), reverse=True)
            result = result[:5]
            incomplete = [f['id'] for f in result if len(f['nutrients']) < len(FIELDS)]
            if incomplete:
                try:
                    async with session.post('https://api.nal.usda.gov/fdc/v1/foods', params={'api_key': key}, json={'fdcIds': incomplete, 'format': 'full'}) as response:
                        response.raise_for_status()
                        details = await response.json()
                    by_id = {d['fdcId']: nutrient_values(d) for d in details}
                    for food in result:
                        food['nutrients'].update(by_id.get(food['id'], {}))
                except (aiohttp.ClientError, asyncio.TimeoutError, ValueError, KeyError):
                    pass
            return result
    except (aiohttp.ClientError, asyncio.TimeoutError, ValueError, KeyError) as exc:
        logging.getLogger(__name__).warning('Food lookup failed (%s)', type(exc).__name__)
        return []

def usda_extract(item_names: list[str]):
    async def lookup():
        return await asyncio.gather(*(search_foods(name) for name in item_names))
    results = asyncio.run(lookup())
    return [{'name': name, 'values': foods[0]['nutrients'] if foods else {}} for name, foods in zip(item_names, results)]

def process_nutrition(items):
    return [ExtractedNutrient(item_name=item['name'], **item.get('values', {})) for item in items]
