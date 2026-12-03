from bisect import bisect_left
from typing import Any

from models import ExtractedNutrient

# Thresholds: a value earns 1 point for each threshold it is strictly greater than
ENERGY_KJ = [335, 670, 1005, 1340, 1675, 2010, 2345, 2680, 3015, 3350]
SUGARS_G  = [4.5, 9, 13.5, 18, 22.5, 27, 31, 36, 40, 45]
SAT_FAT_G = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
SODIUM_MG = [90, 180, 270, 360, 450, 540, 630, 720, 810, 900]
FIBRE_G   = [0.7, 1.4, 2.1, 2.8, 3.5]
PROTEIN_G = [1.6, 3.2, 4.8, 6.4, 8.0]

DEFAULT_CALORIES = 2000

def _profile_val(profile: Any, key: str, default: Any = None) -> Any:
    if profile is None:
        return default
    if isinstance(profile, dict):
        return profile.get(key, default)
    return getattr(profile, key, default)

def demographic_factors(age: int | None, sex: str | None) -> tuple[float, float, float]:
    """
    Computes caloric scale, sodium sensitivity factor, and protein reward factor
    based on age and sex reference dietary requirements (WHO / ICMR-NIN guidelines).
    """
    cal_factor = 1.0
    sodium_factor = 1.0
    protein_factor = 1.0

    if age is not None:
        if sex == "male":
            if age < 18:
                cal_factor = 1.2
            elif age >= 60:
                cal_factor = 1.0
            else:
                cal_factor = 1.25
        elif sex == "female":
            if age < 18:
                cal_factor = 1.05
            elif age >= 60:
                cal_factor = 0.85
            else:
                cal_factor = 1.0
        else:
            if age >= 60:
                cal_factor = 0.9
            elif age < 18:
                cal_factor = 1.1
            else:
                cal_factor = 1.0

        if age >= 55:
            sodium_factor = 0.85

        if age < 18 or age >= 60:
            protein_factor = 1.25

    return cal_factor, sodium_factor, protein_factor

def goal_weights(goal: str | None) -> dict[str, float]:
    """
    Nutrient point weights based on user dietary goal:
    - 'balanced': standard NPM balance
    - 'less_sugar': heightened penalty for free/added sugars
    - 'more_protein': higher positive score for dietary protein
    - 'heart_health': stricter penalties for saturated fat & sodium, bonus for fiber
    """
    w_sugar = 1.0
    w_sat_fat = 1.0
    w_sodium = 1.0
    w_protein = 1.0
    w_fiber = 1.0

    if goal == "less_sugar":
        w_sugar = 1.5
    elif goal == "more_protein":
        w_protein = 1.5
    elif goal == "heart_health":
        w_sat_fat = 1.4
        w_sodium = 1.4
        w_fiber = 1.3

    return {
        "sugar": w_sugar,
        "sat_fat": w_sat_fat,
        "sodium": w_sodium,
        "protein": w_protein,
        "fiber": w_fiber,
    }

def points(value, thresholds):
    # bisect_left counts thresholds strictly less than value
    return bisect_left(thresholds, value)

def health_score(energy_kj, sugars_g, sat_fat_g, sodium_mg, fiber_g, protein_g, profile: Any = None):
    age = _profile_val(profile, "age")
    sex = _profile_val(profile, "sex")
    goal = _profile_val(profile, "goal", "balanced")

    cal_factor, sodium_factor, protein_demo_factor = demographic_factors(age, sex)
    weights = goal_weights(goal)

    energy_thresh = [t * cal_factor for t in ENERGY_KJ]
    sugars_thresh = [t * cal_factor for t in SUGARS_G]
    sat_fat_thresh = [t * cal_factor for t in SAT_FAT_G]
    sodium_thresh = [t * sodium_factor for t in SODIUM_MG]

    energy_pts = points(energy_kj, energy_thresh)
    sugars_pts = points(sugars_g, sugars_thresh) * weights["sugar"]
    sat_fat_pts = points(sat_fat_g, sat_fat_thresh) * weights["sat_fat"]
    sodium_pts = points(sodium_mg, sodium_thresh) * weights["sodium"]

    fibre_pts = points(fiber_g, FIBRE_G) * weights["fiber"]
    protein_pts = points(protein_g, PROTEIN_G) * weights["protein"] * protein_demo_factor

    A = energy_pts + sugars_pts + sat_fat_pts + sodium_pts
    C = fibre_pts + protein_pts

    npm = A - C
    score = (40 - npm) / 55 * 100
    return round(max(0.0, min(100.0, score)), 1)

def score_items(items: list[ExtractedNutrient], profile: Any = None):
    for item in items:
        if any(getattr(item, field) is None for field in
               ("energy_kj", "sugars_g", "sat_fat_g", "sodium_mg", "fiber_g", "protein_g")):
            item.health_score = None
            continue
        item.health_score = health_score(item.energy_kj or 0, item.sugars_g or 0, item.sat_fat_g or 0,
                                         item.sodium_mg or 0, item.fiber_g or 0, item.protein_g or 0,
                                         profile=profile)
    return items
