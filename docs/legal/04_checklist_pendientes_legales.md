# Checklist legal antes de salir a producción

Marca cada punto solo cuando esté verificado. Los tres primeros bloques son
bloqueantes para abrir la plataforma a usuarios reales.

## A. Identificación y revisión (bloqueante)

- [ ] Definir la razón social, NIT, domicilio y ciudad del responsable.
- [ ] Crear y monitorear el correo de privacidad (la bandeja debe revisarse para
      cumplir los plazos de 10 y 15 días hábiles).
- [ ] Revisión y aprobación de los textos por un abogado colombiano:
      - [ ] `01_politica_tratamiento_datos_personales.md`
      - [ ] `02_terminos_y_condiciones.md`
      - [ ] `03_autorizacion_tratamiento_datos.md`
- [ ] Si el abogado cambia el texto de la autorización: actualizar
      `TEXTO_CONSENTIMIENTO`, subir `VERSION_CONSENTIMIENTO`, actualizar
      `03_autorizacion_tratamiento_datos.md` y correr las pruebas.

## B. Publicación en la aplicación (bloqueante)

- [ ] Configurar en producción las variables de entorno:
      `MOTOSMART_LEGAL_NAME`, `MOTOSMART_LEGAL_NIT`,
      `MOTOSMART_LEGAL_ADDRESS`, `MOTOSMART_LEGAL_CITY`,
      `MOTOSMART_LEGAL_EMAIL`, `MOTOSMART_LEGAL_UPDATED`.
- [ ] Verificar en el dominio real que `/legal/privacidad` y `/legal/terminos`
      ya no muestran «Por publicar».
- [ ] Verificar que el pie de la portada, el registro, la creación de taller, el
      modal de consentimiento y los ajustes de cuenta enlazan a ambas páginas.
- [ ] Confirmar que el texto vigente mostrado en la casilla dice «versión 1.0»
      (o la versión aprobada) y no aparece ninguna mención a «borrador».

## C. Proveedores y operación (bloqueante)

- [ ] Identificar los encargados que tratarán datos personales: proveedor de
      nube (AWS), correo (SES u otro), respaldos (S3) y cualquier otro.
- [ ] Aceptar los términos de tratamiento de datos (DPA) de cada proveedor y
      registrar la transferencia internacional en la política.
- [ ] Definir un responsable interno de seguridad y un procedimiento básico para
      incidentes de seguridad y solicitudes de titulares.
- [ ] Confirmar que el cifrado en tránsito (HTTPS), las contraseñas con hash, la
      separación por taller y los respaldos están activos en producción.
- [ ] Rotar credenciales que hayan estado en archivos compartidos (por ejemplo,
      la contraseña de aplicación de Gmail).

## D. Según el caso (revisar con el abogado)

- [ ] Evaluar la inscripción y actualización en el Registro Nacional de Bases de
      Datos (RNBD) ante la Superintendencia de Industria y Comercio.
- [ ] Definir si MotoSmart cobrará suscripción a los talleres; si aplica,
      publicar condiciones comerciales, medios de pago y política de
      devoluciones.
- [ ] Confirmar el tratamiento de facturación electrónica ante la DIAN para los
      talleres que la requieran (hoy la factura de la app es un comprobante
      interno del taller).
- [ ] Registrar la marca y los términos de licencia del software.
- [ ] Revisar el tratamiento de datos de menores y el régimen de cookies si en el
      futuro se agregan analítica o publicidad.

## E. Mantenimiento

- [ ] Revisar esta documentación al menos una vez al año o cuando cambie la ley.
- [ ] Cada cambio de texto legal actualiza la versión correspondiente y queda en
      el historial de Git.
- [ ] Conservar las evidencias de aceptación (ya se guardan por usuario, versión
      y hash) y exportarlas si un titular lo solicita.
