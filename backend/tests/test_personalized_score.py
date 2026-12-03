import pytest
from nutrient_score import health_score, score_items, demographic_factors, goal_weights
from models import ExtractedNutrient
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app import app
from authentication import current_user
from database import Base, session
from schemas import Item
import mvp
import app as application


def test_demographic_factors():
    # Standard adult female baseline (2000 kcal)
    cal, sod, prot = demographic_factors(25, "female")
    assert cal == 1.0
    assert sod == 1.0
    assert prot == 1.0

    # Adult male (higher caloric requirement)
    cal_m, sod_m, prot_m = demographic_factors(25, "male")
    assert cal_m == 1.25
    assert sod_m == 1.0
    assert prot_m == 1.0

    # Older adult female (>= 60: lower calories, stricter sodium, higher protein reward)
    cal_o, sod_o, prot_o = demographic_factors(68, "female")
    assert cal_o == 0.85
    assert sod_o == 0.85
    assert prot_o == 1.25

    # Adolescent male (< 18)
    cal_teen, sod_teen, prot_teen = demographic_factors(15, "male")
    assert cal_teen == 1.2
    assert sod_teen == 1.0
    assert prot_teen == 1.25


def test_goal_weights():
    w_bal = goal_weights("balanced")
    assert w_bal["sugar"] == 1.0
    assert w_bal["protein"] == 1.0

    w_sugar = goal_weights("less_sugar")
    assert w_sugar["sugar"] == 1.5

    w_prot = goal_weights("more_protein")
    assert w_prot["protein"] == 1.5

    w_heart = goal_weights("heart_health")
    assert w_heart["sat_fat"] == 1.4
    assert w_heart["sodium"] == 1.4
    assert w_heart["fiber"] == 1.3


def test_score_adapts_to_goal():
    # Sugary item
    nutrients_sugar = dict(energy_kj=800, sugars_g=28, sat_fat_g=1, sodium_mg=50, fiber_g=0, protein_g=1)
    score_balanced = health_score(**nutrients_sugar, profile={"goal": "balanced", "age": 30, "sex": "female"})
    score_less_sugar = health_score(**nutrients_sugar, profile={"goal": "less_sugar", "age": 30, "sex": "female"})
    assert score_less_sugar < score_balanced, "High sugar item must score lower for 'less_sugar' goal"

    # High protein item
    nutrients_protein = dict(energy_kj=600, sugars_g=2, sat_fat_g=1, sodium_mg=80, fiber_g=1, protein_g=18)
    score_prot_bal = health_score(**nutrients_protein, profile={"goal": "balanced", "age": 30, "sex": "female"})
    score_prot_high = health_score(**nutrients_protein, profile={"goal": "more_protein", "age": 30, "sex": "female"})
    assert score_prot_high > score_prot_bal, "High protein item must score higher for 'more_protein' goal"

    # High sodium item
    nutrients_salty = dict(energy_kj=500, sugars_g=1, sat_fat_g=1, sodium_mg=650, fiber_g=1, protein_g=2)
    score_salty_bal = health_score(**nutrients_salty, profile={"goal": "balanced", "age": 30, "sex": "female"})
    score_salty_heart = health_score(**nutrients_salty, profile={"goal": "heart_health", "age": 30, "sex": "female"})
    assert score_salty_heart < score_salty_bal, "High sodium item must score lower for 'heart_health' goal"


def test_score_adapts_to_age_and_gender():
    # Item with moderate sugar and sodium
    snack = dict(energy_kj=900, sugars_g=15, sat_fat_g=3, sodium_mg=300, fiber_g=1, protein_g=2)
    score_young_male = health_score(**snack, profile={"age": 22, "sex": "male", "goal": "balanced"})
    score_elderly_female = health_score(**snack, profile={"age": 70, "sex": "female", "goal": "balanced"})
    # Senior female has lower energy allowance and stricter sodium sensitivity
    assert score_elderly_female < score_young_male

    # High protein item benefits older adults due to sarcopenia-preventive weighting
    high_protein = dict(energy_kj=500, sugars_g=0, sat_fat_g=1, sodium_mg=80, fiber_g=0, protein_g=12)
    score_young_adult = health_score(**high_protein, profile={"age": 30, "sex": "male", "goal": "balanced"})
    score_senior_adult = health_score(**high_protein, profile={"age": 65, "sex": "male", "goal": "balanced"})
    assert score_senior_adult > score_young_adult


@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv("GROQ_API", raising=False)
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    monkeypatch.setattr(application, "engine", engine)
    factory = sessionmaker(engine)
    def db():
        with factory() as value:
            yield value
    app.dependency_overrides[session] = db
    app.dependency_overrides[current_user] = lambda: "testuser"
    monkeypatch.setattr(mvp, "extract", lambda text: [Item(id="item1", name="Sweet Snack", quantity=1, price=50)])
    async def search(name):
        return [{"id": 10, "name": "Sweet Snack", "confidence": 1.0, "nutrients": {"energy_kj": 1200, "sugars_g": 30, "sat_fat_g": 3, "sodium_mg": 200, "fiber_g": 1, "protein_g": 2}}]
    monkeypatch.setattr(mvp, "search_foods", search)
    with TestClient(app) as value:
        yield value
    app.dependency_overrides.clear()
    engine.dispose()


def test_profile_update_rescores_existing_receipts(client):
    # Initial profile: balanced
    client.put("/me/profile", json={"age": 30, "sex": "female", "goal": "balanced", "allergies": []})
    resp = client.post("/receipts", json={"raw_ocr_text": "Sweet Snack 50", "purchased_at": "2026-11-10"})
    receipt_id = resp.json()["id"]
    initial_score = client.get(f"/receipts/{receipt_id}").json()["score"]
    assert initial_score is not None

    # Update profile goal to less_sugar -> should trigger re-scoring of existing receipts
    client.put("/me/profile", json={"age": 30, "sex": "female", "goal": "less_sugar", "allergies": []})
    updated_score = client.get(f"/receipts/{receipt_id}").json()["score"]
    assert updated_score < initial_score, "Score of sweet snack should decrease when user goal is less_sugar"
