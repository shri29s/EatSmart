// Generated from openapi.json. Run npm run api:types.
export type Food = { "id": number; "name": string; "confidence": number; "nutrients": Record<string, number>; "score": number | null; "bucket": "healthy" | "moderate" | "unhealthy" | "unknown"; };
export type HTTPValidationError = { "detail"?: Array<ValidationError>; };
export type Item = { "name": string; "raw_name"?: string; "quantity"?: number; "unit"?: string; "price"?: number | null; "id": string; "suggestions"?: Array<Food>; "match_id"?: number | null; "match_confidence"?: number | null; "score"?: number | null; "bucket"?: "healthy" | "moderate" | "unhealthy" | "unknown"; "allergen_warnings"?: Array<string>; };
export type Match = { "food_id": number | null; };
export type Me = { "id": string; "profile"?: Profile | null; };
export type Profile = { "age": number; "sex": "female" | "male" | "other"; "goal": "balanced" | "less_sugar" | "more_protein" | "heart_health"; "allergies"?: Array<string>; };
export type ReceiptOut = { "raw_ocr_text": string; "store_name"?: string; "currency"?: string; "purchased_at"?: string; "id": string; "status": "uploaded" | "extracted" | "needs_review" | "confirmed" | "scored"; "items"?: Array<Item>; "score"?: number | null; "notice"?: string | null; };
export type Recommendations = { "items": Array<string>; };
export type Report = { "period": "weekly" | "monthly"; "start": string; "end": string; "receipt_count": number; "total_items"?: number; "scored_items"?: number; "unknown_items"?: number; "average_score": number | null; "spending": Spending; "trend": Array<Trend>; "top_unhealthy": Array<TopItem>; "top_healthy": Array<TopItem>; };
export type Review = { "items": Array<ReviewItem>; "purchased_at"?: string | null; };
export type ReviewItem = { "name": string; "raw_name"?: string; "quantity"?: number; "unit"?: string; "price"?: number | null; "id"?: string | null; };
export type Spending = { "total": number; "buckets": Record<string, number>; "percentages": Record<string, number>; "unpriced_items": number; "change_percent": number | null; };
export type SubmitReceipt = { "raw_ocr_text": string; "store_name"?: string; "currency"?: string; "purchased_at"?: string; };
export type TopItem = { "name": string; "spend": number; };
export type Trend = { "date": string; "score": number; };
export type ValidationError = { "loc": Array<string | number>; "msg": string; "type": string; "input"?: unknown; "ctx"?: Record<string, unknown>; };
