"""evidencia de consentimiento para tratamiento de datos

Revision ID: ea24bc68d130
Revises: fa12cd34ef56
Create Date: 2026-12-07 17:00:00.000000+00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'ea24bc68d130'
down_revision: Union[str, None] = 'd6e8f4a1b2c3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'consentimientos_tratamiento',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('usuario_id', sa.Integer(), nullable=True),
        sa.Column('taller_id', sa.Integer(), nullable=True),
        sa.Column('version', sa.String(length=40), nullable=False),
        sa.Column('texto_hash', sa.String(length=64), nullable=False),
        sa.Column('texto', sa.Text(), nullable=False),
        sa.Column('origen', sa.String(length=30), nullable=False),
        sa.Column('aceptado_en', sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint('length(texto_hash) = 64', name='ck_consentimiento_hash'),
        sa.ForeignKeyConstraint(['taller_id'], ['talleres.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['usuario_id'], ['usuarios.id'], ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint(
            'usuario_id',
            'taller_id',
            'version',
            'texto_hash',
            name='uq_consentimiento_usuario_taller_version',
        ),
    )
    op.create_index(
        'ix_consentimiento_usuario_taller_fecha',
        'consentimientos_tratamiento',
        ['usuario_id', 'taller_id', 'aceptado_en'],
    )


def downgrade() -> None:
    op.drop_index(
        'ix_consentimiento_usuario_taller_fecha',
        table_name='consentimientos_tratamiento',
    )
    op.drop_table('consentimientos_tratamiento')
