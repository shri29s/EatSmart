from typing import Literal

from pydantic import BaseModel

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
