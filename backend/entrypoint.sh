#!/bin/sh
set -e
uv run alembic upgrade head
if [ "$DEV_RELOAD" = "true" ]; then
    exec uv run uvicorn main:app --host 0.0.0.0 --port 8000 --reload
else
    exec uv run uvicorn main:app --host 0.0.0.0 --port 8000
fi
