# Autorización para el tratamiento de datos personales

- **Versión:** `1.0`
- **Fuente en código:** `services/consentimiento.py` (`VERSION_CONSENTIMIENTO` y
  `TEXTO_CONSENTIMIENTO`). Si el texto cambia, sube la versión y actualiza este
  documento.
- **Dónde se muestra:** registro de cliente (`/register`), creación de taller
  (`/talleres`) y modal de consentimiento para cuentas existentes
  (`/mi-cuenta/consentimiento`).

## Texto de la casilla

```text
Autorización para el tratamiento de datos personales

Al marcar «Acepto» autorizo a MotoSmart y al taller que seleccioné a tratar mis datos personales, bajo responsabilidad compartida, para crear y administrar mi cuenta; identificar mis motocicletas; gestionar citas, diagnósticos, órdenes de servicio, inventario asociado y facturas; enviarme comunicaciones relacionadas con esos servicios; y proteger la plataforma y cumplir obligaciones legales.

Los datos tratados pueden incluir mi nombre, correo electrónico, teléfono, credenciales de la cuenta, información de mis motocicletas, diagnósticos y el historial de servicios. El alojamiento, el envío de correos y otro procesamiento técnico pueden ser prestados por proveedores que actúan por cuenta de MotoSmart o del taller, únicamente para operar el servicio y proteger la información. Mis datos no se usan para publicidad ajena al servicio ni se venden a terceros.

Puedo ejercer mis derechos de conocer, actualizar, rectificar, solicitar prueba de esta autorización, revocar la autorización o pedir la supresión de mis datos, sujeto a los deberes legales de conservación, a través de los canales de atención indicados en la Política de Tratamiento de Datos Personales, disponible en la Plataforma. También puedo descargar mis datos o eliminar mi cuenta desde los ajustes de MotoSmart. Sin los datos necesarios no es posible crear la cuenta ni prestar los servicios solicitados.

La aceptación de esta autorización es libre, previa, expresa e informada. La Plataforma conserva como evidencia la versión del texto aceptado, su huella digital y la fecha de aceptación. La Política de Tratamiento de Datos Personales complementa las finalidades, los derechos y los canales de atención.
```

La casilla es obligatoria (`required`) y el servidor rechaza con `400` cualquier
registro sin `acepto_tratamiento: true`.

## Evidencia que guarda la aplicación

Por cada aceptación se registra en `consentimientos_tratamiento`:

- `usuario_id` y `taller_id`;
- `version` (`1.0`);
- `texto_hash` (SHA-256 del texto mostrado);
- `texto` (copia literal del texto aceptado);
- `origen` (`registro_taller`, `registro_cliente`, `verificacion_taller`,
  `verificacion_cliente`, `aceptacion_cuenta_existente`);
- `aceptado_en` (fecha y hora en UTC).

La aceptación se puede exportar desde **Ajustes de cuenta → Descargar mis datos
(JSON)** y queda incluida en `consentimientos_tratamiento`.
