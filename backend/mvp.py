"""Authenticated receipt review, scoring, reports, and account lifecycle."""
import asyncio
import os
import json
import logging
from datetime import date, timedelta
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, delete
from sqlalchemy.orm import Session as DbSession
from firebase_admin import auth
from authentication import current_user, firebase_app
from database import session, User, Receipt, FoodCache
from schemas import *
from models import ReceiptItems, ExtractedNutrient, infer_category, normalize_category
from nutrient import search_foods
from food_matching import cached_foods, save_match, resolve, cache_prefix
from nutrient_score import score_items
from groq_api import client
from prompts import EXTRACTION_PROMPT
from utils import find_date
from monitoring import llm_context, sync_receipt_items, tracked_llm_call

router = APIRouter()
logger = logging.getLogger(__name__)

def get_user(db, uid):
    user = db.get(User, uid)
    if user is None:
        user = User(id=uid)
        db.add(user)
        db.commit()
    return user

def owned(db, uid, receipt_id):
    row = db.scalar(select(Receipt).where(Receipt.id == receipt_id, Receipt.user_id == uid))
    if row is None:
        raise HTTPException(404, "Receipt not found")
    return row

@router.post("/auth/session", response_model=Me)
@router.get("/me", response_model=Me)
def me(uid: str = Depends(current_user), db: DbSession = Depends(session)):
    user = get_user(db, uid)
    return Me(id=uid, profile=user.profile)

@router.put("/me/profile", response_model=Me)
def profile(body: Profile, uid: str = Depends(current_user), db: DbSession = Depends(session)):
    user = get_user(db, uid)
    user.profile = body.model_dump()
    # Re-evaluate stored scores and allergy warnings when preferences change.
    for row in db.scalars(select(Receipt).where(Receipt.user_id == uid)):
        receipt = ReceiptOut.model_validate(row.data)
        if receipt.status in ("scored", "confirmed"):
            apply_scores(receipt, body)
            row.data = receipt.model_dump(mode="json")
    db.commit()
    return Me(id=uid, profile=body)

@router.delete("/me", status_code=204)
def delete_account(uid: str = Depends(current_user), db: DbSession = Depends(session)):
    try:
        auth.delete_user(uid, app=firebase_app())
    except auth.UserNotFoundError:
        pass
    except Exception:
        raise HTTPException(503, "Account deletion is unavailable. Please retry.")
    db.execute(delete(Receipt).where(Receipt.user_id == uid))
    db.execute(delete(FoodCache).where(FoodCache.query.startswith(cache_prefix(uid))))
    db.execute(delete(User).where(User.id == uid))
    db.commit()


def _clean_number(value, maximum: float, positive: bool = False) -> float | None:
    try:
        value = float(value)
        return value if (0 < value if positive else 0 <= value) and value <= maximum else None
    except (ValueError, TypeError):
        return None


def _merge_continuation_items(entries: list[dict], total_items: int | None) -> list[dict]:
    """Merge unpriced text-only continuation lines back into their preceding item."""
    if not total_items or total_items <= 0 or len(entries) <= total_items:
        return entries
    excess = len(entries) - total_items
    merged: list[dict] = []
    for entry in entries:
        is_unpriced = entry["amount"] is None and entry["rate"] is None and entry["mrp"] is None
        if is_unpriced and merged and excess > 0:
            prev = merged[-1]
            if not prev["name"].casefold().endswith(entry["name"].casefold()):
                prev["name"] = f"{prev['name']} {entry['name']}"[:200]
            if not prev["raw_name"].casefold().endswith(entry["raw_name"].casefold()):
                prev["raw_name"] = f"{prev['raw_name']} {entry['raw_name']}"[:500]
            if prev["unit"] in (None, "pcs") and entry["unit"] not in (None, "pcs"):
                prev["unit"] = entry["unit"]
            excess -= 1
        else:
            merged.append(entry)
    return merged


def _repair_item_amounts(entries: list[dict], net_amount: float | None) -> None:
    """Repair missing or decimal-dropped line amounts using qty*rate, mrp, and net_amount."""
    for entry in entries:
        qty, rate, amount = entry["qty"], entry["rate"], entry["amount"]
        if amount is None and qty is not None and rate is not None:
            entry["amount"] = round(qty * rate, 2)
        elif amount is not None and qty is not None and rate is not None and rate > 0:
            expected = qty * rate
            if abs(amount - expected) > 0.5:
                for factor in (100.0, 10.0):
                    if abs(amount / factor - expected) <= 0.5:
                        entry["amount"] = round(amount / factor, 2)
                        break

    if net_amount is None or net_amount <= 0:
        return
    total = sum(e["amount"] for e in entries if e["amount"] is not None)
    excess = total - net_amount
    if excess <= 1.0:
        return
    for entry in entries:
        amount = entry["amount"]
        if amount is None or amount < 100 or amount != int(amount):
            continue
        for factor in (100.0, 10.0):
            if abs((amount - amount / factor) - excess) <= 1.0:
                qty, mrp = entry["qty"], entry["mrp"]
                if mrp is not None and qty is not None and qty > 0:
                    if not (amount > qty * mrp * 1.1 and amount / factor <= qty * mrp * 1.05):
                        continue
                entry["amount"] = round(amount / factor, 2)
                return


def _build_extracted_items(parsed: dict) -> list[Item]:
    entries = []
    for raw in parsed.get("items", [])[:100]:
        # A damaged amount or unit must not discard the entire receipt.
        name = str(raw.get("name") or raw.get("raw_name") or "").strip()[:200]
        if not name:
            continue
        entries.append({
            "name": name,
            "raw_name": str(raw.get("raw_name") or name)[:500],
            "category": normalize_category(raw.get("category")) or infer_category(name),
            "qty": _clean_number(raw.get("qty"), 10000, True),
            "unit": str(raw.get("unit") or "pcs")[:20],
            "mrp": _clean_number(raw.get("mrp"), 10000000),
            "rate": _clean_number(raw.get("rate"), 10000000),
            "amount": _clean_number(raw.get("amount"), 10000000),
        })
    if not entries:
        return []
    total_items = _clean_number(parsed.get("total_items"), 1000, True)
    entries = _merge_continuation_items(entries, int(total_items) if total_items is not None else None)
    net_amount = _clean_number(parsed.get("net_amount"), 10000000)
    _repair_item_amounts(entries, net_amount)
    return [
        Item(
            id=str(uuid4()),
            name=e["name"],
            raw_name=e["raw_name"],
            category=e["category"],
            quantity=e["qty"] or 1,
            unit=e["unit"],
            price=e["amount"],
        )
        for e in entries
    ]


def extract(text: str) -> list[Item]:
    if not os.getenv("GROQ_API"):
        return []
    model = os.getenv("GROQ_EXTRACTION_MODEL", "openai/gpt-oss-120b")
    # One schema retry, in addition to SDK transport retry with bounded timeout.
    for attempt in range(2):
        try:
            response = tracked_llm_call(
                "receipt_extraction",
                model,
                lambda: client.chat.completions.create(
                    model=model, temperature=0, max_completion_tokens=8192,
                    reasoning_effort="low",
                    response_format={"type": "json_schema", "json_schema": {"name": "receipt_items", "schema": ReceiptItems.model_json_schema()}},
                    messages=[{"role": "system", "content": EXTRACTION_PROMPT}, {"role": "user", "content": text}],
                ),
            )
            choice = response.choices[0]
            if choice.finish_reason == "length":
                continue
            parsed = json.loads(choice.message.content or "{}")
            items = _build_extracted_items(parsed)
            if items:
                return items
        except Exception as exc:
            # Do not log receipt text, credentials or provider response bodies.
            logger.warning("Receipt extraction attempt failed (%s)", type(exc).__name__)
            if attempt == 1:
                return []
    return []

@router.post("/receipts", response_model=ReceiptOut, status_code=201)
def submit(body: SubmitReceipt, uid: str = Depends(current_user), db: DbSession = Depends(session)):
    user = get_user(db, uid)
    if "purchased_at" not in body.model_fields_set:
        printed_date = find_date(body.raw_ocr_text.splitlines())
        if printed_date:
            try:
                body.purchased_at = date.fromisoformat(printed_date)
            except ValueError:
                pass
    receipt_id = str(uuid4())
    # Flush the receipt row first so llm_calls.receipt_id FK is satisfied in PostgreSQL.
    row = Receipt(
        id=receipt_id,
        user_id=uid,
        data=ReceiptOut(**body.model_dump(), id=receipt_id, status="uploaded", items=[]).model_dump(mode="json"),
    )
    db.add(row)
    db.flush()
    with llm_context(db=db, user_id=uid, receipt_id=receipt_id):
        items = extract(body.raw_ocr_text)
    result = ReceiptOut(**body.model_dump(), id=receipt_id, status="extracted" if items else "needs_review", items=items,
                        notice=None if items else "We could not extract this receipt. You can retry extraction or add items manually.")
    if items:
        match_items(result, db, uid)
        apply_scores(result, Profile(**user.profile) if user.profile else None)
    row.data = result.model_dump(mode="json")
    sync_receipt_items(db, receipt_id=receipt_id, user_id=uid, items=result.items)
    db.commit()
    return result

@router.get("/receipts", response_model=list[ReceiptOut])
def receipts(uid: str = Depends(current_user), db: DbSession = Depends(session)):
    return sorted([r.data for r in db.scalars(select(Receipt).where(Receipt.user_id == uid))], key=lambda r: r["purchased_at"], reverse=True)

@router.get("/receipts/{receipt_id}", response_model=ReceiptOut)
def receipt(receipt_id: str, uid: str = Depends(current_user), db: DbSession = Depends(session)):
    return owned(db, uid, receipt_id).data

@router.delete("/receipts/{receipt_id}", status_code=204)
def delete_receipt(receipt_id: str, uid: str = Depends(current_user), db: DbSession = Depends(session)):
    db.delete(owned(db, uid, receipt_id))
    db.commit()

@router.post("/receipts/{receipt_id}/extract", response_model=ReceiptOut)
def reextract(receipt_id: str, uid: str = Depends(current_user), db: DbSession = Depends(session)):
    row = owned(db, uid, receipt_id)
    result = ReceiptOut.model_validate(row.data)
    if result.status in ("confirmed", "scored"):
        raise HTTPException(409, "Edit reviewed items instead of extracting again")
    with llm_context(db=db, user_id=uid, receipt_id=receipt_id):
        items = extract(result.raw_ocr_text)
    if not items:
        raise HTTPException(502, "Extraction could not read the items. Try a clearer photo or enter items manually.")
    result.items, result.status, result.notice = items, "extracted", None
    match_items(result, db, uid)
    user = get_user(db, uid)
    apply_scores(result, Profile(**user.profile) if user.profile else None)
    row.data = result.model_dump(mode="json")
    sync_receipt_items(db, receipt_id=receipt_id, user_id=uid, items=result.items, reset_corrections=True)
    db.commit()
    return result


def match_items(receipt, db, uid):
    names = list(dict.fromkeys(i.name for i in receipt.items if i.match_id is None))
    cached = {name: cached_foods(db, name, uid) for name in names}
    missing = [name for name in names if cached[name] is None]
    found = asyncio.run(resolve(missing, search_foods)) if missing else {}
    for name, (foods, selected, metadata) in found.items():
        save_match(db, name, foods, selected, metadata)
    for item in receipt.items:
        if item.match_id is not None:
            continue
        records = cached[item.name]
        if records:
            meta = records[0].get('_cache', {})
            selected = meta.get('selected_id')
        else:
            records, selected, meta = found.get(item.name, ([], None, {}))
        item.suggestions = [Food(**{k: v for k, v in food.items() if k != '_cache'}) for food in records]
        food = next((f for f in item.suggestions if f.id == selected), None)
        item.match_id = food.id if food else None
        item.match_confidence = food.confidence if food else None
        if not item.category:
            item.category = (
                normalize_category(meta.get('category'))
                or infer_category(item.name, food.name if food else None)
            )


def apply_scores(receipt: ReceiptOut, profile: Profile | None):
    aliases = {"milk": ["milk", "cheese", "yogurt", "butter", "cream", "paneer"], "nuts": ["almond", "cashew", "walnut", "peanut", "nut"], "gluten": ["wheat", "bread", "pasta", "barley", "flour"], "soy": ["soy", "tofu"], "egg": ["egg"], "fish": ["fish", "salmon", "tuna"], "shellfish": ["shrimp", "prawn", "crab"]}
    for item in receipt.items:
        food = next((f for f in item.suggestions if f.id == item.match_id), None)
        item.score, item.bucket = None, "unknown"
        text = (item.name + " " + (food.name if food else "")).lower()
        item.allergen_warnings = [a for a in (profile.allergies if profile else []) if a.strip() and any(term in text for term in aliases.get(a.lower(), [a.lower()]))]
        if food:
            nutrient = score_items([ExtractedNutrient(item_name=item.name, **food.nutrients)], profile=profile)[0]
            item.score = nutrient.health_score
            if item.score is not None:
                item.bucket = "healthy" if item.score >= 70 else "moderate" if item.score >= 40 else "unhealthy"
    scores = [i.score for i in receipt.items if i.score is not None]
    receipt.score = round(sum(scores) / len(scores), 1) if scores else None
    receipt.status = "scored" if all(i.score is not None for i in receipt.items) else "confirmed"
    receipt.notice = "Nutrition uses generic USDA reference foods; packaged-product values may differ."
    if receipt.status != "scored":
        receipt.notice += " Some items could not be reliably matched or have missing nutrients. Corrections are optional; unknown items are excluded from the average score."

@router.put("/receipts/{receipt_id}/items", response_model=ReceiptOut)
def confirm(receipt_id: str, body: Review, uid: str = Depends(current_user), db: DbSession = Depends(session)):
    row = owned(db, uid, receipt_id)
    user = get_user(db, uid)
    result = ReceiptOut.model_validate(row.data)
    previous = {i.id: i for i in result.items}
    updated, seen, corrected_ids = [], set(), set()
    for incoming in body.items:
        if incoming.id is not None and (incoming.id not in previous or incoming.id in seen):
            raise HTTPException(422, "Receipt item is missing or duplicated. Reopen the receipt and try again.")
        seen.add(incoming.id)
        old = previous.get(incoming.id)
        values = incoming.model_dump(exclude={"id"})
        if values.get("category") is None:
            if old and old.name.casefold() == incoming.name.casefold() and old.category:
                values["category"] = old.category
            else:
                values["category"] = infer_category(incoming.name)
        else:
            values["category"] = normalize_category(values["category"]) or values["category"]
        if old and old.match_id is not None and old.name.casefold() == incoming.name.casefold() and old.unit == incoming.unit:
            item = old.model_copy(update=values)
        else:
            item = Item(**values, id=incoming.id or str(uuid4()))
        if (
            old is None
            or old.name.casefold() != incoming.name.casefold()
            or old.unit != incoming.unit
            or old.quantity != incoming.quantity
            or old.price != incoming.price
        ):
            corrected_ids.add(item.id)
        updated.append(item)
    result.items = updated
    if body.purchased_at is not None:
        result.purchased_at = body.purchased_at
    match_items(result, db, uid)
    apply_scores(result, Profile(**user.profile) if user.profile else None)
    row.data = result.model_dump(mode="json")
    sync_receipt_items(db, receipt_id=receipt_id, user_id=uid, items=result.items, corrected_ids=corrected_ids)
    db.commit()
    return result

@router.post("/receipts/{receipt_id}/items/{item_id}/match", response_model=ReceiptOut)
def match(receipt_id: str, item_id: str, body: Match, uid: str = Depends(current_user), db: DbSession = Depends(session)):
    row = owned(db, uid, receipt_id)
    result = ReceiptOut.model_validate(row.data)
    if result.status not in ("confirmed", "scored"):
        raise HTTPException(409, "Review and confirm this receipt first")
    item = next((i for i in result.items if i.id == item_id), None)
    if item is None:
        raise HTTPException(404, "Item not found")
    food = next((f for f in item.suggestions if f.id == body.food_id), None)
    if food is None and body.food_id is not None:
        raise HTTPException(422, "Choose one of the suggested foods")
    item.match_id, item.match_confidence = (food.id, food.confidence) if food else (None, None)
    # Corrections are scoped to this user, never promoted to every user's cache.
    save_match(db, item.name, [f.model_dump() for f in item.suggestions], food.id if food else None,
               {'method': 'user_correction'}, owner=uid)
    user = get_user(db, uid)
    apply_scores(result, Profile(**user.profile) if user.profile else None)
    row.data = result.model_dump(mode="json")
    sync_receipt_items(db, receipt_id=receipt_id, user_id=uid, items=result.items, corrected_ids={item_id})
    db.commit()
    return result


def bounds(period, start):
    today = start or date.today()
    if period == "weekly":
        first = today - timedelta(days=today.weekday())
        return first, first + timedelta(days=7), first - timedelta(days=7)
    first = today.replace(day=1)
    end = (first + timedelta(days=32)).replace(day=1)
    previous = (first - timedelta(days=1)).replace(day=1)
    return first, end, previous

def summarize(rows):
    amounts = dict.fromkeys(["healthy", "moderate", "unhealthy", "unknown"], 0.0)
    unpriced = 0
    for r in rows:
        for i in r["items"]:
            if i["price"] is None:
                unpriced += 1
            else:
                amounts[i["bucket"]] += i["price"]
    return {k: round(v, 2) for k, v in amounts.items()}, unpriced

@router.get("/reports", response_model=Report)
def reports(period: Literal["weekly", "monthly"] = "monthly", start: date | None = None, uid: str = Depends(current_user), db: DbSession = Depends(session)):
    first, end, previous = bounds(period, start)
    all_rows = [r.data for r in db.scalars(select(Receipt).where(Receipt.user_id == uid)) if r.data["status"] in ("confirmed", "scored")]
    rows = [r for r in all_rows if first <= date.fromisoformat(r["purchased_at"]) < end]
    prev_rows = [r for r in all_rows if previous <= date.fromisoformat(r["purchased_at"]) < first]
    buckets, unpriced = summarize(rows)
    prev_buckets, _ = summarize(prev_rows)
    total, prev_total = round(sum(buckets.values()), 2), sum(prev_buckets.values())
    daily = {}
    for r in rows:
        for item in r["items"]:
            if item["score"] is not None:
                daily.setdefault(r["purchased_at"], []).append(item["score"])
    scores = [i["score"] for r in rows for i in r["items"] if i["score"] is not None]
    total_items = sum(len(r["items"]) for r in rows)
    def top(bucket):
        items = {}
        for r in rows:
            for i in r["items"]:
                if i["bucket"] == bucket and i["price"] is not None:
                    items[i["name"]] = items.get(i["name"], 0) + i["price"]
        return [TopItem(name=k, spend=round(v, 2)) for k, v in sorted(items.items(), key=lambda pair: pair[1], reverse=True)[:5]]
    return Report(period=period, start=first, end=end, receipt_count=len(rows), total_items=total_items, scored_items=len(scores), unknown_items=total_items-len(scores), average_score=round(sum(scores)/len(scores), 1) if scores else None,
        spending=Spending(total=total, buckets=buckets, percentages={k: round(v/total*100, 1) if total else 0 for k,v in buckets.items()}, unpriced_items=unpriced,
            change_percent=round((total-prev_total)/prev_total*100, 1) if prev_total else None),
        trend=[Trend(date=d, score=round(sum(s)/len(s), 1)) for d,s in sorted(daily.items())], top_unhealthy=top("unhealthy"), top_healthy=top("healthy"))

@router.get("/reports/spending", response_model=Spending)
def spending(period: Literal["weekly", "monthly"] = "monthly", start: date | None = None, uid: str = Depends(current_user), db: DbSession = Depends(session)):
    return reports(period, start, uid, db).spending

@router.get("/recommendations", response_model=Recommendations)
def recommendations(uid: str = Depends(current_user), db: DbSession = Depends(session)):
    report = reports("monthly", None, uid, db)
    if not report.receipt_count:
        return Recommendations(items=["Review your first receipt to start discovering your shopping patterns."])
    tips = []
    if report.spending.buckets["unhealthy"] > 0:
        tips.append("Try replacing one lower-scoring purchase with fruit, vegetables, or an unsalted option.")
    if report.spending.buckets["unknown"] > 0:
        tips.append("Review unmatched foods to get a more complete picture of your spending.")
    user = get_user(db, uid)
    if user.profile and user.profile["goal"] == "more_protein":
        tips.append("Compare protein on labels when choosing beans, lentils, tofu, or yogurt, considering your allergies.")
    tips.append("Purchase scores describe your basket, not your diet. Check packaging for ingredients and allergens.")
    return Recommendations(items=tips)
