"""Identificación del responsable que se publica en las páginas legales.

Los valores se leen del entorno en cada petición para que el operador pueda
completar razón social, NIT, domicilio y correo de privacidad sin tocar código.
Los textos completos para revisión jurídica viven en `docs/legal/`.
"""
import os


def _valor(nombre, por_defecto=''):
    return os.environ.get(nombre, '').strip() or por_defecto


def datos_responsable():
    """Datos del responsable del tratamiento mostrados en /legal/*."""
    partes_domicilio = [
        _valor('MOTOSMART_LEGAL_ADDRESS'),
        _valor('MOTOSMART_LEGAL_CITY'),
    ]
    return {
        'nombre': _valor('MOTOSMART_LEGAL_NAME', 'MotoSmart'),
        'nit': _valor('MOTOSMART_LEGAL_NIT'),
        'domicilio': ', '.join(parte for parte in partes_domicilio if parte),
        'email': _valor('MOTOSMART_LEGAL_EMAIL'),
        'actualizado': _valor('MOTOSMART_LEGAL_UPDATED'),
    }
