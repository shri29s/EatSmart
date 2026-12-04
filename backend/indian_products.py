"""Small, explicit product identity catalog. Never a source of nutrient values.

Blue/Nice identity: https://consumeraffairs.gov.in/public/upload/admin/cmsfiles/consumer_products/Milk_consumer_products.pdf
Delight/Delite plain-milk identity: user-confirmed product names.
USDA whole milk is a generic proxy, not the product's verified label composition.
"""
import re
import unicodedata


def product_identity(name):
    text = unicodedata.normalize('NFKC', name).casefold()
    text = re.sub(r'\b\d+(?:\.\d+)?\s*(?:ml|litres?|liters?|l|gm|g|kg)\b', ' ', text)
    words = set(re.findall(r'[a-z]+', text))
    # Exact allowed vocabulary prevents Aavin ice cream/flavoured milk from
    # accidentally inheriting a plain milk mapping.
    if 'aavin' not in words:
        return None
    base = {'aavin', 'milk', 'paal', 'pack', 'packet', 'pouch', 'fresh'}
    variants = [({'blue', 'nice', 'toned'}, 'toned milk'),
                ({'delight', 'delite'}, 'plain milk, Delight/Delite variant')]
    for markers, variant in variants:
        if words & markers and words <= base | markers:
            return {'brand': 'Aavin', 'query': 'milk whole', 'variant': variant,
                    'food_name': 'plain dairy milk', 'generic_estimate': True,
                    'category': 'Dairy & Eggs',
                    'identity_source': 'indian_product_catalog_v1'}
    return None
