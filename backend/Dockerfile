FROM python:3.12-slim
WORKDIR /app

# Copy dependency files
COPY pyproject.toml uv.lock ./

# Install uv and sync dependencies
RUN pip install uv && uv sync --frozen --no-dev

COPY . .

# Run database migrations, then start the authenticated API
RUN chmod +x entrypoint.sh

EXPOSE 8000
CMD ["./entrypoint.sh"]
