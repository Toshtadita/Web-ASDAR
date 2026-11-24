# Configuración en Cloudflare (una sola vez)

Esta guía activa el panel de administración en `acueducto-asdar.com`. Hazla **en este orden** y **antes de aceptar el Pull Request**: mientras `wrangler.toml` tenga los textos `PEGA-AQUI-…`, Cloudflare no publica la versión nueva y deja la anterior en línea, así que el sitio nunca se cae.

> Los nombres de los menús de Cloudflare cambian de vez en cuando. Si no encuentras uno exactamente igual, búscalo con la barra de búsqueda del panel de Cloudflare.

---

## 0. Revisar el nombre del proyecto

En **Workers & Pages** busca tu proyecto de Pages y mira su nombre exacto. Debe ser igual al de la línea `name = "web-asdar"` en `wrangler.toml`; si es otro, cámbialo ahí.

## 1. Crear la base de datos (D1)

1. En el panel de Cloudflare: **Storage & Databases → D1 SQL Database → Create**.
2. Nombre: `asdar`. Crear.
3. Copia el **Database ID** y pégalo en `wrangler.toml`, en `database_id`.
4. Abre la base de datos → pestaña **Console**, pega todo el contenido de [`migrations/0001_inicial.sql`](../migrations/0001_inicial.sql) y ejecútalo.
   Esto crea las tablas y carga el aviso, el documento y el horario que ya tenía la página.

   *Alternativa por consola:* `npx wrangler login` y luego `npm run db:remota`.

## 2. Crear el almacenamiento de archivos (R2)

1. **Storage & Databases → R2 Object Storage**. La primera vez Cloudflare pide activar R2 con un método de pago: el plan gratis incluye 10 GB al mes y no cobra si no los pasas.
2. **Create bucket** → nombre: `asdar-archivos`. Déjalo **privado**: no actives el acceso público, porque los archivos se entregan a través de la API.

## 3. Configurar el inicio de sesión (Cloudflare Access)

1. Entra a **Zero Trust**. Si es la primera vez:
   - Elige un **nombre de equipo**, por ejemplo `asdar`. Tu dominio de equipo será `https://asdar.cloudflareaccess.com`.
   - Selecciona el plan **Free**, que es gratis hasta 50 usuarios.
2. **Access → Applications → Add an application → Self-hosted**.
   - **Nombre:** `Panel ASDAR`. **Duración de la sesión:** 24 horas.
   - **Destinos (Public hostnames)**, uno por línea:
     - `acueducto-asdar.com/admin`
     - `acueducto-asdar.com/api/admin`
     - `www.acueducto-asdar.com/admin`
     - `www.acueducto-asdar.com/api/admin`
     - `<tu-proyecto>.pages.dev/admin` y `<tu-proyecto>.pages.dev/api/admin` (el dominio gratuito de Pages)
   - **Política:** Action **Allow**. En *Include* elige **Emails** y escribe los correos de las personas de la junta que podrán entrar.
   - **Método de inicio de sesión:** deja **One-time PIN**, que envía el código al correo.
3. Guarda la aplicación y copia dos datos en `wrangler.toml`:
   - `ACCESS_TEAM_DOMAIN`: tu dominio de equipo, por ejemplo `https://asdar.cloudflareaccess.com`.
   - `ACCESS_AUD`: la **Application Audience (AUD) Tag**, en la aplicación → *Additional settings* / *Overview*.

## 4. Lista de correos permitidos (secreto)

Es una segunda barrera, por si la política de Access queda mal configurada.

1. **Workers & Pages →** tu proyecto **→ Settings → Variables and Secrets → Add**.
2. Tipo **Secret**, nombre `ADMIN_CORREOS`, valor: los mismos correos separados por comas, por ejemplo `junta@gmail.com,tesoreria@gmail.com`.
3. Hazlo para **Production**.

## 5. Proteger las vistas previas

En **Settings → General** del proyecto de Pages, activa **Access policy** para las *preview deployments*, para que nadie vea las versiones de prueba.

## 6. Publicar

1. Haz commit de `wrangler.toml` con los datos de los pasos 1 y 3, en la misma rama del Pull Request.
2. Acepta el Pull Request (**Merge**). Cloudflare publica solo en uno o dos minutos.
3. Prueba:
   - Abre `https://www.acueducto-asdar.com/avisos`: debe verse igual que antes.
   - Abre `https://www.acueducto-asdar.com/admin`: Cloudflare pide tu correo, te envía un código y entras al panel.

---

## Agregar o quitar personas

Cambia el correo en **dos lugares**:

- La política de la aplicación **Panel ASDAR** en Zero Trust.
- El secreto `ADMIN_CORREOS`.

## Si algo falla

| Mensaje | Causa probable |
|---|---|
| «La base de datos no está conectada» | Falta el `database_id` correcto en `wrangler.toml`. |
| «El almacenamiento de archivos no está conectado» | El bucket no se llama `asdar-archivos` o no existe. |
| «El inicio de sesión no está configurado» | Faltan `ACCESS_TEAM_DOMAIN` o `ACCESS_AUD` en `wrangler.toml`. |
| «El token es de otra aplicación» | La etiqueta AUD copiada no es la de la aplicación *Panel ASDAR*. |
| «Este correo no tiene permiso para administrar» | El correo no está en el secreto `ADMIN_CORREOS`. |
| Algo de la página deja de funcionar después de activar una opción de Cloudflare | Opciones como **Rocket Loader** insertan scripts que la política de seguridad bloquea; desactívala en *Speed → Optimization*. |
