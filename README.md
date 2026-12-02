# ASDAR · Acueducto La Rápida

Sitio web de la **Asociación de Suscriptores de Acueducto La Rápida (ASDAR)**, un acueducto comunitario de Caldas, Antioquia (Colombia). Incluye un **panel de administración privado** para que la junta publique avisos, documentos y horarios sin tocar el código.

🌐 **En línea:** [acueducto-asdar.com](https://www.acueducto-asdar.com)

![Página de inicio](docs/capturas/inicio.jpg)

---

## Qué hace

**Sitio público**
- **Inicio** con portada interactiva: hexágonos que hacen ondas de agua al tocarlos, contador automático de años de servicio y una franja con el aviso vigente.
- **El viaje del agua**: una gota baja con el scroll por las 7 etapas reales del acueducto (bocatoma, desarenador, conducción, planta, desinfección, tanques y hogar).
- **Nosotros**: portada que se expande con el scroll, línea de tiempo de la historia (2007–2050) y galerías con visor a pantalla completa y gestos táctiles.
- **Avisos** con una **calculadora de consumo de agua** que estima los litros por hogar y da consejos de ahorro.
- **Documentos** institucionales en PDF y **Contacto** con horario de atención.
- **Gotita**, una mascota que acompaña la navegación y explica cada sección.
- Diseño adaptable a celular, menú móvil y respeto por la preferencia de "movimiento reducido".

**Panel de administración (`/admin`)**
- Inicio de sesión con **código enviado al correo** (Cloudflare Access): sin contraseñas que guardar ni robar.
- Crear, editar, ocultar y eliminar **avisos** con foto; elegir cuál se destaca en el Inicio.
- Subir y administrar **documentos PDF**.
- Cambiar **horario de pagos, teléfono y dirección**; se actualizan en todo el sitio.
- **Historial** de cambios: quién hizo qué y cuándo.

| Viaje del agua | Calculadora | Panel |
|---|---|---|
| ![Viaje del agua](docs/capturas/viaje-del-agua.jpg) | ![Calculadora](docs/capturas/calculadora.jpg) | ![Panel](docs/capturas/panel-avisos.jpg) |

---

## Tecnología

| Parte | Herramienta |
|---|---|
| Interfaz | HTML, CSS y JavaScript sin frameworks |
| Publicación | Cloudflare Workers con archivos estáticos (despliegue automático desde GitHub) |
| API | Funciones en `functions/` compiladas a un Worker (JavaScript en el borde) |
| Base de datos | Cloudflare D1 (SQLite) |
| Archivos | Cloudflare R2 (fotos y PDF) |
| Inicio de sesión | Cloudflare Access (Zero Trust) con código por correo |
| Pruebas | `node:test` |

Todo funciona dentro del plan gratuito de Cloudflare para el tamaño de la asociación.

---

## Seguridad

- **Doble verificación de la sesión**: Cloudflare Access protege `/admin` y `/api/admin`, y además la API valida por su cuenta el token firmado (firma RS256, emisor, audiencia y vencimiento). Ver [`lib/acceso.js`](lib/acceso.js) y sus [pruebas](tests/acceso.test.js).
- **Lista de correos permitidos** como segunda barrera (`ADMIN_CORREOS`).
- **Protección CSRF**: las peticiones que cambian datos deben venir del mismo sitio (encabezado `Origin`).
- **Validación en el servidor**: largo de textos, opciones permitidas y tipo real de los archivos (por sus primeros bytes, no por la extensión).
- **Sin inyección SQL**: todas las consultas usan parámetros.
- **Sin inyección de HTML**: el contenido de la base de datos se muestra con `textContent`.
- **Encabezados de seguridad** ([`public/_headers`](public/_headers)): Content-Security-Policy estricta, HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy` y `Permissions-Policy`.
- **Registro de cambios** con el correo de quien hizo cada acción.

---

## Estructura

```
web-asdar/
├── public/                 Sitio público (lo que se publica)
│   ├── index.html, nosotros.html, avisos.html, documentos.html, contacto.html, 404.html
│   ├── admin/              Panel de administración
│   ├── css/                Estilos del sitio y del panel
│   ├── js/                 Scripts (menú, animaciones, mascota, calculadora, contenido, panel)
│   ├── img/, documentos/   Imágenes y PDF fijos
│   └── _headers, robots.txt, sitemap.xml
├── functions/api/          API (se compila a un Worker)
│   ├── avisos.js, documentos.js, ajustes.js, archivos/   → públicas (solo lectura)
│   └── admin/              → privadas, protegidas por _middleware.js
├── lib/                    Código compartido de la API (acceso, validación, datos)
├── migrations/             Esquema y datos iniciales de la base de datos
├── tests/                  Pruebas automáticas
├── docs/                   Guía de configuración y capturas
└── wrangler.jsonc          Configuración del Worker en Cloudflare
```

---

## Trabajar en tu computador

Requisitos: [Node.js](https://nodejs.org) 20 o superior.

```bash
npm install          # instala Wrangler (la herramienta de Cloudflare)
npm run db:local     # crea la base de datos local con el contenido inicial
npm run dev          # abre el sitio en http://localhost:8788
npm test             # ejecuta las pruebas
```

En modo local el panel (`http://localhost:8788/admin/`) funciona sin iniciar sesión gracias a `MODO_DESARROLLO=si`, que **solo** se activa en `localhost`.

## Publicar

Cada commit en la rama `main` se publica solo en Cloudflare (Worker `asdar`). La configuración inicial de la base de datos, el almacenamiento y el inicio de sesión está en **[docs/CONFIGURACION.md](docs/CONFIGURACION.md)**.

---

Desarrollado por **Sebastian Zapata Alvarez** para ASDAR.
