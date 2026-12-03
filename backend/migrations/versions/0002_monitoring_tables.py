"""Add monitoring, analytics, and plan tables."""
from alembic import op
import sqlalchemy as sa

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    insp = sa.inspect(bind)
    existing_tables = set(insp.get_table_names())

    if "plans" not in existing_tables:
        op.create_table(
            "plans",
            sa.Column("id", sa.String(32), primary_key=True),
            sa.Column("name", sa.String(64), nullable=False),
            sa.Column("daily_call_limit", sa.Integer(), nullable=False, server_default="20"),
            sa.Column("daily_cost_limit_usd", sa.Float(), nullable=False, server_default="0.5"),
            sa.Column("monthly_price_usd", sa.Float(), nullable=False, server_default="0.0"),
        )
    user_cols = {c["name"] for c in insp.get_columns("users")}
    if "plan_id" not in user_cols:
        op.add_column(
            "users",
            sa.Column("plan_id", sa.String(32), sa.ForeignKey("plans.id", ondelete="SET NULL"), nullable=True),
        )
    if "llm_calls" not in existing_tables:
        op.create_table(
            "llm_calls",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(128), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
            sa.Column("receipt_id", sa.String(36), sa.ForeignKey("receipts.id", ondelete="SET NULL"), nullable=True),
            sa.Column("purpose", sa.String(64), nullable=False),
            sa.Column("model", sa.String(128), nullable=False),
            sa.Column("prompt_tokens", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("completion_tokens", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("total_tokens", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("cost_usd", sa.Float(), nullable=False, server_default="0.0"),
            sa.Column("latency_ms", sa.Integer(), nullable=True),
            sa.Column("success", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("error", sa.Text(), nullable=True),
            sa.Column("request_id", sa.String(64), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_llm_calls_user_id", "llm_calls", ["user_id"])
        op.create_index("ix_llm_calls_receipt_id", "llm_calls", ["receipt_id"])
        op.create_index("ix_llm_calls_purpose", "llm_calls", ["purpose"])
        op.create_index("ix_llm_calls_request_id", "llm_calls", ["request_id"])
        op.create_index("ix_llm_calls_created_at", "llm_calls", ["created_at"])

    if "user_llm_daily" not in existing_tables:
        op.create_table(
            "user_llm_daily",
            sa.Column("user_id", sa.String(128), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("day", sa.Date(), primary_key=True),
            sa.Column("call_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("total_tokens", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("total_cost_usd", sa.Float(), nullable=False, server_default="0.0"),
        )

    if "user_events" not in existing_tables:
        op.create_table(
            "user_events",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("user_id", sa.String(128), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("event_name", sa.String(64), nullable=False),
            sa.Column("feature", sa.String(64), nullable=False),
            sa.Column("metadata", sa.JSON(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_user_events_user_id", "user_events", ["user_id"])
        op.create_index("ix_user_events_event_name", "user_events", ["event_name"])
        op.create_index("ix_user_events_feature", "user_events", ["feature"])
        op.create_index("ix_user_events_created_at", "user_events", ["created_at"])

    if "receipt_items" not in existing_tables:
        op.create_table(
            "receipt_items",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("receipt_id", sa.String(36), sa.ForeignKey("receipts.id", ondelete="CASCADE"), nullable=False),
            sa.Column("user_id", sa.String(128), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("raw_name", sa.String(500), nullable=False),
            sa.Column("name", sa.String(200), nullable=False),
            sa.Column("category", sa.String(64), nullable=True),
            sa.Column("quantity", sa.Float(), nullable=False, server_default="1.0"),
            sa.Column("unit", sa.String(20), nullable=False, server_default="pcs"),
            sa.Column("price", sa.Float(), nullable=True),
            sa.Column("match_id", sa.String(64), nullable=True),
            sa.Column("match_confidence", sa.Float(), nullable=True),
            sa.Column("user_corrected", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("score", sa.Float(), nullable=True),
            sa.Column("bucket", sa.String(20), nullable=False, server_default="unknown"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_receipt_items_receipt_id", "receipt_items", ["receipt_id"])
        op.create_index("ix_receipt_items_user_id", "receipt_items", ["user_id"])
        op.create_index("ix_receipt_items_name", "receipt_items", ["name"])
        op.create_index("ix_receipt_items_category", "receipt_items", ["category"])
        op.create_index("ix_receipt_items_created_at", "receipt_items", ["created_at"])

    if "nutrition_facts" not in existing_tables:
        op.create_table(
            "nutrition_facts",
            sa.Column("food_id", sa.String(64), primary_key=True),
            sa.Column("name", sa.String(255), nullable=False),
            sa.Column("category", sa.String(64), nullable=True),
            sa.Column("energy_kj", sa.Float(), nullable=True),
            sa.Column("sugars_g", sa.Float(), nullable=True),
            sa.Column("sat_fat_g", sa.Float(), nullable=True),
            sa.Column("sodium_mg", sa.Float(), nullable=True),
            sa.Column("fiber_g", sa.Float(), nullable=True),
            sa.Column("protein_g", sa.Float(), nullable=True),
            sa.Column("source", sa.String(32), nullable=False, server_default="usda"),
        )
        op.create_index("ix_nutrition_facts_category", "nutrition_facts", ["category"])


def downgrade():
    op.drop_table("nutrition_facts")
    op.drop_table("receipt_items")
    op.drop_table("user_events")
    op.drop_table("user_llm_daily")
    op.drop_table("llm_calls")
    op.drop_column("users", "plan_id")
    op.drop_table("plans")
