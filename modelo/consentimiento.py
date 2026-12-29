from datetime import datetime, timezone

from db import db


def _ahora():
    return datetime.now(timezone.utc)


class ConsentimientoTratamiento(db.Model):
    __tablename__ = 'consentimientos_tratamiento'
    __table_args__ = (
        db.UniqueConstraint(
            'usuario_id',
            'taller_id',
            'version',
            'texto_hash',
            name='uq_consentimiento_usuario_taller_version',
        ),
        db.Index(
            'ix_consentimiento_usuario_taller_fecha',
            'usuario_id',
            'taller_id',
            'aceptado_en',
        ),
        db.CheckConstraint('length(texto_hash) = 64', name='ck_consentimiento_hash'),
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    usuario_id = db.Column(
        db.Integer,
        db.ForeignKey('usuarios.id', ondelete='SET NULL'),
        nullable=True,
    )
    taller_id = db.Column(
        db.Integer,
        db.ForeignKey('talleres.id', ondelete='SET NULL'),
        nullable=True,
    )
    version = db.Column(db.String(40), nullable=False)
    texto_hash = db.Column(db.String(64), nullable=False)
    texto = db.Column(db.Text, nullable=False)
    origen = db.Column(db.String(30), nullable=False)
    aceptado_en = db.Column(db.DateTime(timezone=True), nullable=False, default=_ahora)

