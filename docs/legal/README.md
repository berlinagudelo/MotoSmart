# Documentos legales de MotoSmart

Base operativa de la documentación legal de MotoSmart para Colombia (Ley 1581 de
2012, Decreto 1377 de 2013 y normas concordantes). **No es asesoría jurídica:**
antes de abrir al público, un abogado debe revisar los textos y el operador debe
completar los datos del responsable.

## Contenido

| Archivo | Uso | Dónde se publica |
| --- | --- | --- |
| `01_politica_tratamiento_datos_personales.md` | Política completa para revisión jurídica | `/legal/privacidad` (`templates/legal/privacidad.html`) |
| `02_terminos_y_condiciones.md` | Términos de uso para revisión jurídica | `/legal/terminos` (`templates/legal/terminos.html`) |
| `03_autorizacion_tratamiento_datos.md` | Texto exacto de la casilla de aceptación | `services/consentimiento.py` |
| `04_checklist_pendientes_legales.md` | Pendientes antes de abrir y mantenimiento | — |

Las páginas HTML y estos documentos Markdown deben decir lo mismo. Si cambias
una página, actualiza el documento equivalente (y viceversa).

## Cómo está conectado en la aplicación

- La autorización que se muestra en registro, creación de taller y el modal de
  consentimiento vive en `services/consentimiento.py` (`VERSION_CONSENTIMIENTO`
  y `TEXTO_CONSENTIMIENTO`). Su huella SHA-256 y su versión quedan guardadas
  como evidencia en `consentimientos_tratamiento`.
- `/legal/privacidad` y `/legal/terminos` son páginas públicas sin sesión.
- La identidad del responsable se configura por variables de entorno y se lee en
  cada petición (`services/legal.py`). Si falta un dato, la página muestra
  «Por publicar».

| Variable | Ejemplo | Dónde aparece |
| --- | --- | --- |
| `MOTOSMART_LEGAL_NAME` | `MotoSmart S.A.S.` | Encabezados de ambas páginas |
| `MOTOSMART_LEGAL_NIT` | `900.123.456-7` | Sección 1 |
| `MOTOSMART_LEGAL_ADDRESS` | `Calle 10 # 20-30` | Sección 1 (domicilio) |
| `MOTOSMART_LEGAL_CITY` | `Medellín` | Sección 1 (domicilio) |
| `MOTOSMART_LEGAL_EMAIL` | `privacidad@tu-dominio.com` | Sección 1 y pie de página |
| `MOTOSMART_LEGAL_UPDATED` | `diciembre de 2026` | Fecha de última actualización |

## Si cambia el texto de la autorización

1. Edita `TEXTO_CONSENTIMIENTO` en `services/consentimiento.py`.
2. Sube `VERSION_CONSENTIMIENTO` (por ejemplo de `1.0` a `1.1`).
3. Copia el texto nuevo en `03_autorizacion_tratamiento_datos.md` y actualiza la
   página legal que corresponda.
4. Ejecuta las pruebas: las cuentas existentes deberán aceptar la versión nueva
   la próxima vez que entren, porque la vigencia se valida por versión y hash.
