import re
from typing import Literal

from pydantic import BaseModel

PRODUCT_CATEGORIES = (
    "Produce",
    "Dairy & Eggs",
    "Grains & Bakery",
    "Proteins & Pulses",
    "Snacks & Sweets",
    "Beverages",
    "Pantry & Condiments",
    "Prepared & Frozen",
    "Household & Personal Care",
    "Other",
)

ProductCategory = Literal[
    "Produce",
    "Dairy & Eggs",
    "Grains & Bakery",
    "Proteins & Pulses",
    "Snacks & Sweets",
    "Beverages",
    "Pantry & Condiments",
    "Prepared & Frozen",
    "Household & Personal Care",
    "Other",
]

_CATEGORY_LOOKUP = {c.casefold(): c for c in PRODUCT_CATEGORIES}

_CATEGORY_RULES: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("Household & Personal Care", re.compile(r"\b(detergent|soap|shampoo|deodorant|deo|toothpaste|toothbrush|handwash|towel|tissue|napkin|cleaner|bleach|dishwash|shorts|razor|diaper|sanitary|foil|body\s+lotion|face\s+wash)\b", re.I)),
    ("Beverages", re.compile(r"\b(coke|pepsi|sprite|fanta|soda|cola|tea|chai|coffee|juice|water|drink|smoothie|shake|beer|wine|energy\s+drink)\b", re.I)),
    ("Snacks & Sweets", re.compile(r"\b(chip|chips|crisp|crisps|biscuit|biscuits|cookie|cookies|chocolate|candy|sweet|sweets|ice\s+cream|namkeen|bhujia|kurkure|doritos|snack|snacks|popcorn|cracker|wafer|laddu|halwa|gulab\s+jamun)\b", re.I)),
    ("Dairy & Eggs", re.compile(r"\b(milk|paal|yogurt|yoghurt|curd|dahi|paneer|cheese|egg|eggs|butter|ghee|buttermilk|lassi|tofu|dairy)\b", re.I)),
    ("Produce", re.compile(r"\b(apple|banana|orange|mango|tomato|tomatoes|thakkali|onion|onions|vengayam|potato|potatoes|carrot|cucumber|spinach|greens|vegetable|vegetables|fruit|fruits|salad|lettuce|broccoli|capsicum|peas|garlic|poondu|ginger|lemon|avocado|berries|grape|grapes|curry\s+leaves|coriander|cilantro|mint|chilli|chili|okra|brinjal|cauliflower|cabbage)\b", re.I)),
    ("Proteins & Pulses", re.compile(r"\b(chicken|fish|salmon|tuna|mutton|meat|prawn|prawns|shrimp|crab|dal|dhal|lentil|lentils|paruppu|chickpea|chickpeas|chana|bean|beans|rajma|almond|almonds|walnut|walnuts|cashew|cashews|peanut|peanuts|nut|nuts|seed|seeds)\b", re.I)),
    ("Grains & Bakery", re.compile(r"\b(bread|bun|buns|rusk|cake|pastry|muffin|donut|oats|rice|atta|wheat|flour|maida|rava|ravva|suji|semolina|quinoa|roti|toast|grain|cereal|muesli|pasta|noodle|noodles|vermicelli|poha|idli|idly|dosa)\b", re.I)),
    ("Pantry & Condiments", re.compile(r"\b(oil|sunflower|sugar|sugars|jaggery|spice|spices|masala|turmeric|haldi|cumin|jeera|pepper|salt|sauce|ketchup|jam|spread|vinegar|honey|mayo|pickle|condiment|tamarind)\b", re.I)),
    ("Prepared & Frozen", re.compile(r"\b(pizza|burger|sandwich|biryani|meal|frozen|nuggets|fries|samosa|momo)\b", re.I)),
)


def normalize_category(value: str | None) -> str | None:
    if not value:
        return None
    cleaned = " ".join(str(value).strip().split())
    return _CATEGORY_LOOKUP.get(cleaned.casefold())


def infer_category(name: str, matched_name: str | None = None) -> str | None:
    """Infer a canonical product category from item/matched food names when none is stored."""
    for text in (name, matched_name):
        if not text:
            continue
        for category, pattern in _CATEGORY_RULES:
            if pattern.search(text):
                return category
    return None

class Word(BaseModel):
    text: str
    top: float
    left: float
    height: float


class RawText(BaseModel):
    words: list[Word]


class ReceiptItem(BaseModel):
    raw_name: str            # exactly as in the OCR text (for the error log)
    name: str                # cleaned name
    category: ProductCategory | None = None
    pack_size: float | None = None
    qty: float | None = None
    total_qty: float | None = None
    unit: Literal["kg", "g", "l", "ml", "pcs"] | None
    mrp: float | None = None
    rate: float | None = None
    amount: float | None = None


class ReceiptItems(BaseModel):
    items: list[ReceiptItem]
    net_amount: float | None = None   # final payable total
    total_items: int | None = None


class NutritionRecord(BaseModel):
    number: str
    name: str
    amount: float
    unitName: str
    derivationCode: str
    derivationDescription: str

class NutritionApiResult(BaseModel):
    fdcId: int
    description: str
    dataType: str
    publicationDate: str
    brandOwner: str
    gtinUpc: str
    foodNutrients: list[NutritionRecord]

class ExtractedNutrient(BaseModel):
    item_name: str
    energy_kj: float | None = None
    sugars_g: float | None = None
    sat_fat_g: float | None = None
    sodium_mg: float | None = None
    fiber_g: float | None = None
    protein_g: float | None = None
    health_score: float | int | None = None

    def __setitem__(self, key, value):
        setattr(self, key, value)
