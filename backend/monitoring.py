"""Structured JSON logging and tracked LLM call audit helpers."""
from __future__ import annotations

from contextlib import contextmanager
from contextvars import ContextVar
from datetime import datetime, timezone
import json
import logging
import time
from typing import Any, Callable, TypeVar
from uuid import uuid4

from database import LlmCall, UserLlmDaily

T = TypeVar("T")

request_id_ctx: ContextVar[str | None] = ContextVar("request_id", default=None)
_llm_ctx: ContextVar[dict[str, Any] | None] = ContextVar("llm_ctx", default=None)


@contextmanager
def llm_context(*, db: Any = None, user_id: str | None = None, receipt_id: str | None = None):
    """Attach DB session, user_id, and receipt_id for nested tracked_llm_call invocations."""
    token = _llm_ctx.set({"db": db, "user_id": user_id, "receipt_id": receipt_id})
    try:
        yield
    finally:
        _llm_ctx.reset(token)


# Approximate per-1M token USD pricing for cost estimation.
_MODEL_PRICING_PER_1M: dict[str, tuple[float, float]] = {
    "openai/gpt-oss-120b": (0.15, 0.60),
    "llama-3.1-8b-instant": (0.05, 0.08),
    "llama-3.3-70b-versatile": (0.59, 0.79),
}


class JsonFormatter(logging.Formatter):
    """Format log records as single-line JSON with request_id and exception details."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "request_id": getattr(record, "request_id", None) or request_id_ctx.get(),
        }
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str)


def configure_logging(level: int = logging.INFO) -> None:
    """Configure root logger with structured JSON output."""
    root = logging.getLogger()
    if any(isinstance(h.formatter, JsonFormatter) for h in root.handlers):
        return
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    root.handlers = [handler]
    root.setLevel(level)


def estimate_llm_cost(model: str, prompt_tokens: int, completion_tokens: int) -> float:
    """Estimate USD cost from token counts."""
    in_rate, out_rate = _MODEL_PRICING_PER_1M.get(model, (0.20, 0.60))
    return round((prompt_tokens * in_rate + completion_tokens * out_rate) / 1_000_000, 6)


def _record_llm_db(
    db: Any,
    *,
    user_id: str | None,
    receipt_id: str | None,
    purpose: str,
    model: str,
    prompt_tokens: int,
    completion_tokens: int,
    cost_usd: float,
    latency_ms: int,
    success: bool,
    error: str | None,
) -> None:
    try:
        now = datetime.now(timezone.utc)
        with db.begin_nested():
            db.add(
                LlmCall(
                    id=str(uuid4()),
                    user_id=user_id,
                    receipt_id=receipt_id,
                    purpose=purpose,
                    model=model,
                    prompt_tokens=prompt_tokens,
                    completion_tokens=completion_tokens,
                    total_tokens=prompt_tokens + completion_tokens,
                    cost_usd=cost_usd,
                    latency_ms=latency_ms,
                    success=success,
                    error=error,
                    request_id=request_id_ctx.get(),
                    created_at=now,
                )
            )
            if user_id:
                today = now.date()
                daily = db.get(UserLlmDaily, (user_id, today))
                if daily is None:
                    db.add(
                        UserLlmDaily(
                            user_id=user_id,
                            day=today,
                            call_count=1,
                            total_tokens=prompt_tokens + completion_tokens,
                            total_cost_usd=cost_usd,
                        )
                    )
                else:
                    daily.call_count += 1
                    daily.total_tokens += prompt_tokens + completion_tokens
                    daily.total_cost_usd = round(daily.total_cost_usd + cost_usd, 6)
            db.flush()
    except Exception:
        logging.getLogger(__name__).warning("Failed to persist LLM call telemetry", exc_info=True)


def tracked_llm_call(
    purpose: str,
    model: str,
    fn: Callable[[], T],
    *,
    db: Any = None,
    user_id: str | None = None,
    receipt_id: str | None = None,
) -> T:
    """Execute an LLM call while recording DB audit rows for Metabase analytics."""
    ctx = _llm_ctx.get() or {}
    db = db if db is not None else ctx.get("db")
    user_id = user_id if user_id is not None else ctx.get("user_id")
    receipt_id = receipt_id if receipt_id is not None else ctx.get("receipt_id")
    start = time.perf_counter()
    try:
        response = fn()
        latency_ms = int((time.perf_counter() - start) * 1000)
        usage = getattr(response, "usage", None)
        prompt_tokens = int(getattr(usage, "prompt_tokens", 0) or 0)
        completion_tokens = int(getattr(usage, "completion_tokens", 0) or 0)
        cost_usd = estimate_llm_cost(model, prompt_tokens, completion_tokens)

        if db is not None:
            _record_llm_db(
                db,
                user_id=user_id,
                receipt_id=receipt_id,
                purpose=purpose,
                model=model,
                prompt_tokens=prompt_tokens,
                completion_tokens=completion_tokens,
                cost_usd=cost_usd,
                latency_ms=latency_ms,
                success=True,
                error=None,
            )
        return response
    except Exception as exc:
        latency_ms = int((time.perf_counter() - start) * 1000)
        if db is not None:
            _record_llm_db(
                db,
                user_id=user_id,
                receipt_id=receipt_id,
                purpose=purpose,
                model=model,
                prompt_tokens=0,
                completion_tokens=0,
                cost_usd=0.0,
                latency_ms=latency_ms,
                success=False,
                error=f"{type(exc).__name__}: {exc}"[:1000],
            )
        raise
