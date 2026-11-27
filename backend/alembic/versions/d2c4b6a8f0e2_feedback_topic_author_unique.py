"""feedback unique (topic_id, author_id)

Revision ID: d2c4b6a8f0e2
Revises: a1b2c3d4e5f6
Create Date: 2026-11-27 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'd2c4b6a8f0e2'
down_revision: Union[str, Sequence[str], None] = 'a1b2c3d4e5f6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # README S5: one anonymous comment per (lesson topic, student) — enforced
    # by the database now, so the API's 409 path also catches races.
    op.create_unique_constraint(
        'uq_feedback_topic_author', 'feedback', ['topic_id', 'author_id']
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint('uq_feedback_topic_author', 'feedback', type_='unique')