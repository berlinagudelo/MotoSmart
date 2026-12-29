"""precios y detalle de facturas

Revision ID: d6e8f4a1b2c3
Revises: b8f2a61c9d30
Create Date: 2026-12-07 16:00:00.000000+00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd6e8f4a1b2c3'
down_revision: Union[str, None] = 'b8f2a61c9d30'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'inventario',
        sa.Column('precio', sa.Numeric(12, 2), server_default='0', nullable=False),
    )
    op.add_column(
        'ordenes_servicio',
        sa.Column('mano_obra', sa.Numeric(12, 2), server_default='0', nullable=False),
    )
    op.add_column(
        'ordenes_repuestos',
        sa.Column(
            'precio_unitario',
            sa.Numeric(12, 2),
            server_default='0',
            nullable=False,
        ),
    )
    with op.batch_alter_table('facturas') as batch_op:
        batch_op.add_column(sa.Column('orden_id', sa.Integer(), nullable=True))
        batch_op.create_foreign_key(
            'fk_facturas_orden_id_ordenes_servicio',
            'ordenes_servicio',
            ['orden_id'],
            ['id'],
            ondelete='RESTRICT',
        )
    op.create_index('ix_facturas_orden_id', 'facturas', ['orden_id'])

    with op.batch_alter_table('inventario') as batch_op:
        batch_op.create_check_constraint('ck_inventario_precio', 'precio >= 0')
    with op.batch_alter_table('ordenes_servicio') as batch_op:
        batch_op.create_check_constraint('ck_ordenes_mano_obra', 'mano_obra >= 0')
    with op.batch_alter_table('ordenes_repuestos') as batch_op:
        batch_op.create_check_constraint(
            'ck_orden_repuesto_precio',
            'precio_unitario >= 0',
        )

    op.execute(
        'UPDATE ordenes_repuestos '
        'SET precio_unitario = ('
        'SELECT precio FROM inventario '
        'WHERE inventario.id = ordenes_repuestos.inventario_id'
        ')'
    )

    op.create_table(
        'facturas_lineas',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('factura_id', sa.Integer(), nullable=False),
        sa.Column('tipo', sa.String(length=20), nullable=False),
        sa.Column('concepto', sa.String(length=200), nullable=False),
        sa.Column(
            'cantidad',
            sa.Numeric(12, 2),
            server_default='1',
            nullable=False,
        ),
        sa.Column(
            'precio_unitario',
            sa.Numeric(12, 2),
            server_default='0',
            nullable=False,
        ),
        sa.Column(
            'importe',
            sa.Numeric(12, 2),
            server_default='0',
            nullable=False,
        ),
        sa.CheckConstraint('cantidad >= 0', name='ck_factura_linea_cantidad'),
        sa.CheckConstraint('precio_unitario >= 0', name='ck_factura_linea_precio'),
        sa.CheckConstraint('importe >= 0', name='ck_factura_linea_importe'),
        sa.CheckConstraint(
            "tipo IN ('repuesto', 'mano_obra')",
            name='ck_factura_linea_tipo',
        ),
        sa.ForeignKeyConstraint(
            ['factura_id'],
            ['facturas.id'],
            ondelete='CASCADE',
        ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(
        'ix_facturas_lineas_factura_id',
        'facturas_lineas',
        ['factura_id'],
    )


def downgrade() -> None:
    op.drop_index('ix_facturas_lineas_factura_id', table_name='facturas_lineas')
    op.drop_table('facturas_lineas')
    op.drop_index('ix_facturas_orden_id', table_name='facturas')
    with op.batch_alter_table('facturas') as batch_op:
        batch_op.drop_constraint(
            'fk_facturas_orden_id_ordenes_servicio',
            type_='foreignkey',
        )
        batch_op.drop_column('orden_id')
    with op.batch_alter_table('ordenes_repuestos') as batch_op:
        batch_op.drop_constraint('ck_orden_repuesto_precio', type_='check')
        batch_op.drop_column('precio_unitario')
    with op.batch_alter_table('ordenes_servicio') as batch_op:
        batch_op.drop_constraint('ck_ordenes_mano_obra', type_='check')
        batch_op.drop_column('mano_obra')
    with op.batch_alter_table('inventario') as batch_op:
        batch_op.drop_constraint('ck_inventario_precio', type_='check')
        batch_op.drop_column('precio')
