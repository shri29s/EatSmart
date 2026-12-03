from contextlib import asynccontextmanager
import logging
import os
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from database import Base, engine
from monitoring import configure_logging, request_id_ctx
from mvp import router

configure_logging()
logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app):
    # Local SQLite convenience. Production PostgreSQL uses Alembic migrations.
    if engine.dialect.name == "sqlite":
        Base.metadata.create_all(engine)
    yield

app = FastAPI(title="EatSmart API", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:8081,http://localhost:8082").split(","), allow_methods=["GET", "POST", "PUT", "DELETE"], allow_headers=["Authorization", "Content-Type"])

@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    req_id = request.headers.get("X-Request-ID") or str(uuid4())
    token = request_id_ctx.set(req_id)
    try:
        response = await call_next(request)
        response.headers["X-Request-ID"] = req_id
        return response
    except Exception:
        logger.exception("Unhandled exception on %s %s", request.method, request.url.path)
        raise
    finally:
        request_id_ctx.reset(token)

app.include_router(router)

@app.get("/health")
def health():
    return {"status": "ok"}
