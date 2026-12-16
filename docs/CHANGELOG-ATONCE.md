# Changelog At-Once — Trudesk Custom

Este documento registra exclusivamente las modificaciones propias del fork **HelpDesk At-Once-AI**. `CHANGELOG.md` conserva el historial upstream de Trudesk y no representa por sí solo la evolución del fork.

---

## 2026-12-16 — Cache-bust de JS para el arranque del panel

### Problema

Tras publicar 1.2.36, Chrome en modo normal podía dejar `/dashboard` en pantalla vacía. El HTML seguía pidiendo `/js/vendor.js`, `/js/trudesk.min.js` y chunks `3.js`–`6.js` con el mismo nombre. El navegador mezclaba copias viejas y nuevas; React no montaba topbar, sidebar ni dashboard.

### Cambio

- Webpack emite `nombre.[contenthash:8].js` y `asset-manifest.json`.
- Las vistas piden esos archivos con el helper `assetJs`.
- Los JS hashed se cachean largo; HTML y el manifest no se almacenan.
- Se conservan alias sin hash para no romper un deploy intermedio.

### Despliegue

Código en `master` (`1.2.37`, `d87dedb`). Al 2026-12-16 el arreglo **no está activo** en producción: GHCR `latest` sigue en `1.2.36`, el HTML sigue pidiendo `/js/vendor.js` y `/js/trudesk.min.js`, y `/js/asset-manifest.json` responde 404. El workflow GHCR de `1.2.37` falló tres veces al preparar Buildx: Docker Hub `429` y un intento con error de autenticación al bajar `moby/buildkit`. El código de cache-bust no llegó a compilarse. `1.2.36` se había publicado el mismo día con el mismo workflow.

Corrección del workflow: bajar BuildKit con reintentos, arrancar Buildx antes del login a GHCR, y disparar el publish si cambia `publish-base.yml`. Después hace falta redeploy de `trudesk`. Workaround vigente: `Ctrl+Shift+R`.

---

## 2026-12-16 — Hotfix NoticeBanner `activeDate`

### Problema

En producción, el banner global de Notices mostraba la fecha/hora del momento de renderizado en lugar de la `activeDate` almacenada del Notice. Al recargar la página, la hora cambiaba.

### Causa

En `src/client/components/NoticeBanner/index.jsx`, la lectura era `notice.get('activeDate,')`. La coma forma parte del nombre de la propiedad, por lo que Immutable devolvía `undefined`. `helpers.formatDate` pasaba ese valor a `moment(date)`, que interpreta una fecha ausente como el instante actual.

### Alcance verificado

- El defecto está limitado a `NoticeBanner`. Otras lecturas (`NoticeAlertModal`, `TopbarContainer`, Handlebars del notice, modelo) usan `activeDate` sin la coma.
- El componente pertenece a `src/client` y se compila a `public/js`. `Dockerfile.ui` no copia esa capa: el cambio llega a producción solo después de republicar la imagen base GHCR y redeployar `trudesk`.

### Cambio

- Corrección puntual: `notice.get('activeDate')`.
- Sin cambios de modelo, persistencia, timezone ni formato global de fechas.

### Despliegue

No desplegado a producción en este registro. Requiere autorización de Miguel: `publish-base` (webpack de `src/client`) y luego redeploy de `trudesk`.

---

## 2026-12-16 — Prioridad en la grilla de tickets

### Objetivo

Mostrar la prioridad en la vista de tickets, permitir cambiarla fila por fila, filtrarla desde el botón Filtro y ordenar el listado por prioridad.

### Cambio

- Columna **Priority** con nombre y color.
- Selector por fila para usuarios con `tickets:update` en tickets no resueltos; el clic en el selector no abre el ticket.
- Filtro múltiple de prioridad en `FilterTicketsModal`, usando el parámetro `pr` que el backend ya soportaba.
- Orden de servidor al pulsar el encabezado Priority, por `migrationNum` y nombre, compatible con paginación.

### Despliegue

El cambio toca `src/client`, `src/models/ticket.js` y `src/controllers/api/v2/tickets.js`. Quedó visible en producción tras el deploy de `1.2.36` (GHCR `latest` de esa versión). En Chrome normal de Miguel la grilla, incluida Priority, cargó después de `Ctrl+Shift+R`.

---

## 2026-07-13 — Evolución UI, CAPTCHA y correo

Versión final del día documentada: **1.2.34**.

### Resumen funcional

Durante la jornada se trabajó en cuatro frentes:

1. correcciones de visualización móvil y tamaño de las vistas públicas;
2. consistencia del badge `VERSION@hash`;
3. legibilidad y generación del CAPTCHA;
4. correo de confirmación al creador del ticket y plantillas At-Once.

---

## CAPTCHA

### Problema

El CAPTCHA heredado presentaba bajo contraste o podía quedar visualmente oculto según la vista, el tema almacenado, la caché CSS y el dispositivo. Las primeras correcciones se aplicaron en signup y `/newissue`, pero el resultado aún dependía del CSS o de manipulación del SVG en el navegador.

### Evolución de la solución

| Versión | Commit | Cambio | Resultado |
|---:|---|---|---|
| 1.2.27 | `fdf42a5` | Se corrige la visibilidad del CAPTCHA en signup | El control vuelve a mostrarse correctamente en la vista de registro |
| 1.2.28 | `c7d4830` | Se agrega contraste y gradiente de marca en `/newissue` | Mejora visual inicial basada en el contenedor CSS |
| 1.2.29 | `95fd115` | El gradiente se aplica inline | Se evita depender exclusivamente de CSS cacheado |
| 1.2.30 | `203947d` | El fondo se mueve al SVG generado por `/captcha` | Solución final independiente del CSS del navegador |
| 1.2.31 | `334c397` | Redeploy de UI después de publicar la base con el cambio de origen | Producción consume la lógica actualizada |

### Estado final aprobado

El endpoint `GET /captcha`, implementado en `src/routes/index.js`, usa:

```js
svgCaptcha.create({
  size: 6,
  noise: 2,
  color: false,
  background: '#26c6da'
})
```

Decisiones:

- fondo cyan corporativo generado dentro del SVG;
- caracteres oscuros para contraste;
- seis caracteres;
- dos líneas de ruido;
- almacenamiento del texto esperado en la sesión existente;
- respuesta `image/svg+xml`;
- sin cambio al mecanismo de validación funcional del CAPTCHA.

Se retiró la manipulación temporal que recorría `rect`, `path` y `text` desde JavaScript para cambiar colores. La vista únicamente inserta el SVG recibido desde `/captcha`.

### Archivos involucrados

```text
src/routes/index.js
src/views/pub_createTicket.hbs
public/css/atonce-branding.css
```

### Consideración de despliegue

Como `src/routes/index.js` pertenece a lógica de servidor, el cambio requiere imagen base actualizada o build monolítico. Un deploy puramente UI no basta para modificar el SVG generado en origen.

---

## Mailer y confirmación al creador

### Configuración productiva del remitente

El remitente visible configurado en Mailer es:

```text
HelpDesk AT-Once-AI <mcandia@at-once.cl>
```

Objetivos:

- identificar claramente el producto ante el usuario;
- evitar un remitente técnico o genérico;
- usar una dirección del dominio corporativo At-Once.

La configuración SMTP y sus credenciales permanecen en el ambiente. No deben registrarse passwords, tokens ni secretos en Git.

### Correo al creador del ticket

En la versión 1.2.32 se modificó `parseMemberEmails` dentro de `src/emitter/events/event_ticket_created.js`.

Antes, el propietario podía quedar excluido de los destinatarios. Ahora:

- se conservan miembros del grupo, equipo y direcciones `sendMailTo`;
- se agrega `ticket.owner.email` cuando existe;
- se evita duplicar direcciones;
- el propietario recibe confirmación incluso si no pertenece al grupo o equipo.

### Plantillas At-Once

Se rediseñaron las plantillas de creación y actualización de tickets con:

- nombre HelpDesk At-Once-AI;
- logo At-Once;
- fondo oscuro y tarjeta central;
- metadatos del ticket;
- contenido del problema o comentarios;
- botón de acceso directo;
- texto explicativo para el destinatario.

### Corrección de enlaces

En la versión 1.2.33 se normalizó `gen:siteurl`:

```js
String(siteUrl || '').replace(/\/+$/, '')
```

Esto impide formar URLs como:

```text
https://ticket.at-once.cl//tickets/123
```

El resultado esperado es:

```text
https://ticket.at-once.cl/tickets/123
```

### Despliegue mediante capa UI

En la versión 1.2.34 se agregó temporalmente a `Dockerfile.ui`:

```dockerfile
COPY src/emitter/events/event_ticket_created.js ./src/emitter/events/event_ticket_created.js
```

Motivo: desplegar inmediatamente la inclusión del creador sin reconstruir toda la imagen base.

Esta copia es un hotfix y una excepción arquitectónica. Después de republicar una base que ya contenga el cambio, debe revisarse si corresponde eliminarla.

---

## Otros commits del día

| Versión | Commit | Cambio documentado |
|---:|---|---|
| 1.2.21 | `1e4f307` | Limpieza de clases Modernizr en HTML |
| 1.2.22 | `ce8c09b` | Ampliación de la vista móvil |
| 1.2.23 | `a088871` | Ampliación de login y `/newissue` en móvil |
| 1.2.24 | `945f209` | Inclusión de archivos mobile en el deploy |
| 1.2.25 | `dbf713b` | Ajuste de tamaño de login y `/newissue` |
| 1.2.26 | `b903044` | Inclusión de mobile en el build UI |
| 1.2.26 | `db6e881` | Meta viewport en `login-otp.hbs` |
| 1.2.26 | `a2d650e` | Reaplicación/corrección del meta viewport móvil |
| 1.2.26 | `1806f89` | Badge lee el hash de `HEAD` |
| 1.2.26 | `1bdfc75` | Actualización de `.git-commit` para reflejar el deploy |
| 1.2.27 | `fdf42a5` | CAPTCHA visible en signup |
| 1.2.28 | `c7d4830` | CAPTCHA legible con gradiente de marca |
| 1.2.29 | `95fd115` | Gradiente inline para evitar caché CSS |
| 1.2.30 | `203947d` | Fondo de marca generado en `/captcha` |
| 1.2.31 | `dc79065` | Eliminación del BOM de `VERSION` que rompía el tag GHCR |
| 1.2.31 | `334c397` | Redeploy UI tras publicar la base del CAPTCHA |
| 1.2.32 | `3e24e1b` | Confirmación por correo al creador y plantillas At-Once |
| 1.2.33 | `5ba4bfa` | Corrección del doble slash en enlaces de correo |
| 1.2.34 | `3425f94` | Hotfix de correo al creador incluido en `Dockerfile.ui` |

---

## Validaciones operativas recomendadas

### CAPTCHA

- abrir `/newissue` en escritorio y móvil;
- confirmar fondo cyan y caracteres oscuros;
- refrescar el CAPTCHA varias veces;
- validar que un valor incorrecto sea rechazado;
- validar que el valor correcto permita continuar;
- revisar signup si está habilitado.

### Correo

- crear un ticket público con una dirección controlada;
- verificar que el creador reciba exactamente un correo;
- verificar el remitente `HelpDesk AT-Once-AI <mcandia@at-once.cl>`;
- comprobar logo, formato y contenido;
- abrir el botón del ticket y confirmar que no exista doble slash;
- confirmar que agentes y destinatarios configurados continúen recibiendo el correo.

### Despliegue

- confirmar versión visible `1.2.34@HASH`;
- verificar que GHCR tenga una base válida;
- confirmar que `trudesk` usa `Dockerfile.ui`;
- registrar cuándo el hotfix de `event_ticket_created.js` quede incorporado definitivamente en la base.
