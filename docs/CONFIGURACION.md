# Configuración en Cloudflare

El sitio se publica como el **Worker `asdar`** (Workers con archivos estáticos), conectado a este
repositorio de GitHub. Cada commit en `main` se compila y publica solo. Toda la configuración del
Worker vive en [`wrangler.jsonc`](../wrangler.jsonc): carpeta publicada, base de datos, almacenamiento
y variables. Por eso **no** se agregan vinculaciones ni variables desde el panel de Cloudflare
(el panel no lo permite y el siguiente despliegue las reemplazaría).

> Los nombres de los menús de Cloudflare cambian de vez en cuando. Si no encuentras uno, usa la
> búsqueda del panel.

## Lo que ya está creado (diciembre de 2026)

| Pieza | Nombre | Dónde se usa |
|---|---|---|
| Base de datos D1 | `asdar` (id `8798bdd8-3c4b-445e-bd0b-c4632d00cd75`) | `wrangler.jsonc` → `d1_databases` |
| Almacenamiento R2 (privado) | `asdar-archivos` | `wrangler.jsonc` → `r2_buckets` |
| Zero Trust (plan gratis, hasta 50 personas) | equipo `acueducto-asdar` | `ACCESS_TEAM_DOMAIN` |
| Aplicación de Access | `Panel ASDAR` | `ACCESS_AUD` |
| Secreto del Worker | `ADMIN_CORREOS` | lista de correos permitidos |

La base de datos ya tiene las tablas y el contenido inicial de [`migrations/0001_inicial.sql`](../migrations/0001_inicial.sql).

## Cómo funciona el inicio de sesión

1. **Cloudflare Access** protege `acueducto-asdar.com/admin`, `/api/admin` y lo mismo en `www.`:
   pide el correo y envía un código (*One-time PIN*). Solo entran los correos de la política.
2. La API vuelve a comprobar por su cuenta el token firmado de Access (firma, emisor, audiencia y
   vencimiento) en [`lib/acceso.js`](../lib/acceso.js).
3. Además, el correo debe estar en el secreto `ADMIN_CORREOS`.
4. Las direcciones `*.workers.dev` y las vistas previas están desactivadas (`workers_dev` y
   `preview_urls` en `wrangler.jsonc`), así que no hay otra entrada al sitio.

## Agregar o quitar personas

Cambia el correo en **dos lugares**:

- **Zero Trust → Controles de Access → Aplicaciones → Panel ASDAR → Políticas**: la lista de correos.
- **Workers y Pages → asdar → Configuración → Variables y secretos → `ADMIN_CORREOS`**: los mismos
  correos separados por comas.

## Probar en el computador

```
npm ci
npm run db:local
npm run dev
```

Abre `http://localhost:8787/admin`. En tu computador el panel entra sin código porque `npm run dev`
activa `MODO_DESARROLLO` (solo funciona en `localhost`).

## Si algo falla

| Mensaje | Causa probable |
|---|---|
| «La base de datos no está conectada» | El `database_id` de `wrangler.jsonc` no es el de la base `asdar`. |
| «El almacenamiento de archivos no está conectado» | El bucket no se llama `asdar-archivos` o no existe. |
| «El inicio de sesión no está configurado» | Faltan `ACCESS_TEAM_DOMAIN` o `ACCESS_AUD` en `wrangler.jsonc`. |
| «El token es de otra aplicación» | La etiqueta AUD no es la de la aplicación *Panel ASDAR*. |
| «Este correo no tiene permiso para administrar» | El correo no está en el secreto `ADMIN_CORREOS`. |
| La compilación falla en Cloudflare | Revisa *Workers y Pages → asdar → Implementaciones*; el registro dice qué paso falló. |
| Algo deja de funcionar después de activar una opción de Cloudflare | Opciones como **Rocket Loader** insertan scripts que la política de seguridad bloquea. |
