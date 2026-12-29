import hashlib
from datetime import datetime, timezone

from modelo.consentimiento import ConsentimientoTratamiento


VERSION_CONSENTIMIENTO = '1.0'
TEXTO_CONSENTIMIENTO = """Autorización para el tratamiento de datos personales

Al marcar «Acepto» autorizo a MotoSmart y al taller que seleccioné a tratar mis datos personales, bajo responsabilidad compartida, para crear y administrar mi cuenta; identificar mis motocicletas; gestionar citas, diagnósticos, órdenes de servicio, inventario asociado y facturas; enviarme comunicaciones relacionadas con esos servicios; y proteger la plataforma y cumplir obligaciones legales.

Los datos tratados pueden incluir mi nombre, correo electrónico, teléfono, credenciales de la cuenta, información de mis motocicletas, diagnósticos y el historial de servicios. El alojamiento, el envío de correos y otro procesamiento técnico pueden ser prestados por proveedores que actúan por cuenta de MotoSmart o del taller, únicamente para operar el servicio y proteger la información. Mis datos no se usan para publicidad ajena al servicio ni se venden a terceros.

Puedo ejercer mis derechos de conocer, actualizar, rectificar, solicitar prueba de esta autorización, revocar la autorización o pedir la supresión de mis datos, sujeto a los deberes legales de conservación, a través de los canales de atención indicados en la Política de Tratamiento de Datos Personales, disponible en la Plataforma. También puedo descargar mis datos o eliminar mi cuenta desde los ajustes de MotoSmart. Sin los datos necesarios no es posible crear la cuenta ni prestar los servicios solicitados.

La aceptación de esta autorización es libre, previa, expresa e informada. La Plataforma conserva como evidencia la versión del texto aceptado, su huella digital y la fecha de aceptación. La Política de Tratamiento de Datos Personales complementa las finalidades, los derechos y los canales de atención."""

HASH_CONSENTIMIENTO = hashlib.sha256(
    TEXTO_CONSENTIMIENTO.encode('utf-8')
).hexdigest()


def nuevo_snapshot():
    return {
        'version': VERSION_CONSENTIMIENTO,
        'texto_hash': HASH_CONSENTIMIENTO,
        'texto': TEXTO_CONSENTIMIENTO,
        'aceptado_en': datetime.now(timezone.utc).isoformat(),
    }


def validar_aceptacion(data):
    if not isinstance(data, dict) or data.get('acepto_tratamiento') is not True:
        raise ValueError('Debes aceptar el tratamiento de datos para continuar.')
    return nuevo_snapshot()


def snapshot_pendiente(datos):
    consentimiento = datos.get('consentimiento') if isinstance(datos, dict) else None
    if not isinstance(consentimiento, dict):
        raise ValueError('El registro no contiene la aceptación del tratamiento.')
    texto = consentimiento.get('texto')
    texto_hash = consentimiento.get('texto_hash')
    version = consentimiento.get('version')
    aceptado_en = consentimiento.get('aceptado_en')
    if (
        not isinstance(texto, str)
        or not isinstance(texto_hash, str)
        or not isinstance(version, str)
        or not isinstance(aceptado_en, str)
        or hashlib.sha256(texto.encode('utf-8')).hexdigest() != texto_hash
    ):
        raise ValueError('La evidencia de aceptación no es válida.')
    try:
        fecha = datetime.fromisoformat(aceptado_en.replace('Z', '+00:00'))
    except ValueError as error:
        raise ValueError('La fecha de aceptación no es válida.') from error
    if fecha.tzinfo is None:
        raise ValueError('La fecha de aceptación debe incluir zona horaria.')
    return {
        'version': version,
        'texto_hash': texto_hash,
        'texto': texto,
        'aceptado_en': fecha.astimezone(timezone.utc),
    }


def tiene_consentimiento_vigente(usuario):
    if usuario is None:
        return False
    return ConsentimientoTratamiento.query.filter_by(
        usuario_id=usuario.id,
        taller_id=usuario.taller_id,
        version=VERSION_CONSENTIMIENTO,
        texto_hash=HASH_CONSENTIMIENTO,
    ).first() is not None


def crear_registro_consentimiento(usuario, snapshot, origen):
    if not isinstance(snapshot, dict):
        raise ValueError('La evidencia de aceptación no es válida.')
    texto = snapshot.get('texto')
    version = snapshot.get('version')
    texto_hash = snapshot.get('texto_hash')
    aceptado_en = snapshot.get('aceptado_en')
    if not isinstance(texto, str) or not isinstance(version, str):
        raise ValueError('La evidencia de aceptación no es válida.')
    if snapshot.get('version') == VERSION_CONSENTIMIENTO:
        esperado = HASH_CONSENTIMIENTO
    else:
        esperado = hashlib.sha256(texto.encode('utf-8')).hexdigest()
    if esperado != texto_hash:
        raise ValueError('El texto y la huella de aceptación no coinciden.')
    if isinstance(aceptado_en, str):
        try:
            aceptado_en = datetime.fromisoformat(aceptado_en.replace('Z', '+00:00'))
        except ValueError as error:
            raise ValueError('La fecha de aceptación no es válida.') from error
    if not isinstance(aceptado_en, datetime) or aceptado_en.tzinfo is None:
        raise ValueError('La fecha de aceptación debe incluir zona horaria.')
    registro = ConsentimientoTratamiento(
        usuario_id=usuario.id,
        taller_id=usuario.taller_id,
        version=version,
        texto_hash=texto_hash,
        texto=texto,
        origen=origen,
        aceptado_en=aceptado_en.astimezone(timezone.utc),
    )
    return registro

