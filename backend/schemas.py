from datetime import date
from typing import Literal
from pydantic import BaseModel, Field, ConfigDict, computed_field
from models import ExtractedNutrient
from nutrient_score import score_items

class StrictModel(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False, str_strip_whitespace=True, extra="forbid")

class Profile(StrictModel):
    age: int = Field(ge=13, le=120)
    sex: Literal["female", "male", "other"]
    goal: Literal["balanced", "less_sugar", "more_protein", "heart_health"]
    allergies: list[str] = Field(default_factory=list, max_length=30)

class Me(BaseModel):
    id: str
    profile: Profile | None = None

class SubmitReceipt(StrictModel):
    raw_ocr_text: str = Field(min_length=1, max_length=50000)
    store_name: str = Field(default="Grocery receipt", min_length=1, max_length=150)
    currency: Literal["INR"] = "INR"
    purchased_at: date = Field(default_factory=date.today)

class Food(BaseModel):
    id: int
    name: str
    confidence: float
    nutrients: dict[str, float]

    @computed_field
    @property
    def score(self) -> float | None:
        return score_items([ExtractedNutrient(item_name=self.name, **self.nutrients)])[0].health_score

    @computed_field
    @property
    def bucket(self) -> Literal["healthy", "moderate", "unhealthy", "unknown"]:
        score = self.score
        return "unknown" if score is None else "healthy" if score >= 70 else "moderate" if score >= 40 else "unhealthy"

class ItemInput(StrictModel):
    name: str = Field(min_length=1, max_length=200)
    raw_name: str = Field(default="", max_length=500)
    category: str | None = Field(default=None, max_length=64)
    quantity: float = Field(default=1, gt=0, le=10000)
    unit: str = Field(default="pcs", max_length=20)
    price: float | None = Field(default=None, ge=0, le=10000000)

class Item(ItemInput):
    id: str
    suggestions: list[Food] = Field(default_factory=list)
    match_id: int | None = None
    match_confidence: float | None = None
    score: float | None = None
    bucket: Literal["healthy", "moderate", "unhealthy", "unknown"] = "unknown"
    allergen_warnings: list[str] = Field(default_factory=list)

class ReviewItem(ItemInput):
    id: str | None = None

class Review(StrictModel):
    items: list[ReviewItem] = Field(min_length=1, max_length=100)
    purchased_at: date | None = None

class Match(StrictModel):
    food_id: int | None

class ReceiptOut(SubmitReceipt):
    id: str
    status: Literal["uploaded", "extracted", "needs_review", "confirmed", "scored"]
    items: list[Item] = Field(default_factory=list)
    score: float | None = None
    notice: str | None = None

class Spending(BaseModel):
    total: float
    buckets: dict[str, float]
    percentages: dict[str, float]
    unpriced_items: int
    change_percent: float | None

class Trend(BaseModel):
    date: str
    score: float

class TopItem(BaseModel):
    name: str
    spend: float

class Report(BaseModel):
    period: Literal["weekly", "monthly"]
    start: date
    end: date
    receipt_count: int
    total_items: int = 0
    scored_items: int = 0
    unknown_items: int = 0
    average_score: float | None
    spending: Spending
    trend: list[Trend]
    top_unhealthy: list[TopItem]
    top_healthy: list[TopItem]

class Recommendations(BaseModel):
    items: list[str]
