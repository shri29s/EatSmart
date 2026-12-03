"""Initial users, receipts and nutrition cache schema."""
from alembic import op
import sqlalchemy as sa
revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

def upgrade():
    op.create_table("users", sa.Column("id", sa.String(128), primary_key=True), sa.Column("profile", sa.JSON(), nullable=True))
    op.create_table("receipts", sa.Column("id", sa.String(36), primary_key=True), sa.Column("user_id", sa.String(128), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False), sa.Column("data", sa.JSON(), nullable=False))
    op.create_index("ix_receipts_user_id", "receipts", ["user_id"])
    op.create_table("nutrition_cache", sa.Column("query", sa.String(200), primary_key=True), sa.Column("foods", sa.JSON(), nullable=False))

def downgrade():
    op.drop_table("nutrition_cache")
    op.drop_table("receipts")
    op.drop_table("users")
