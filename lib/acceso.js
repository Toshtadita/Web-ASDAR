// =========================================================================
// VALIDACIÓN DEL INICIO DE SESIÓN (Cloudflare Access)
// =========================================================================
//
// Cloudflare Access protege /admin y /api/admin: antes de que una petición
// llegue a nuestro código, Access pide el correo, envía un código y, si la
// persona está autorizada, agrega a la petición un token firmado (JWT) en el
// encabezado "Cf-Access-Jwt-Assertion".
//
// Aun así, la API comprueba ese token por su cuenta ("defensa en
// profundidad"): si alguien llegara a la API por otra dirección (por ejemplo
// el dominio *.workers.dev) o si Access quedara mal configurado, la API sigue
// cerrada. Se comprueba:
//   1. La firma RS256 con las llaves públicas del equipo de Access.
//   2. El emisor (iss): debe ser el dominio del equipo de Access.
//   3. La audiencia (aud): debe ser la aplicación de ASDAR.
//   4. Las fechas: que no haya vencido (exp) ni sea del futuro (nbf).
//   5. Opcional: que el correo esté en la lista ADMIN_CORREOS.
//
// Variables de entorno (ver wrangler.jsonc; ADMIN_CORREOS es un secreto del Worker):
//   ACCESS_TEAM_DOMAIN  https://<equipo>.cloudflareaccess.com
//   ACCESS_AUD          Etiqueta AUD de la aplicación de Access
//   ADMIN_CORREOS       (opcional) correos permitidos separados por comas
//   MODO_DESARROLLO     "si" solo en tu computador, para probar sin Access
// =========================================================================

export class ErrorDeAcceso extends Error {
    constructor(mensaje, estado = 401) {
        super(mensaje);
        this.estado = estado;
    }
}

// Margen para pequeñas diferencias de reloj entre servidores (segundos).
const MARGEN_RELOJ = 60;

// Las llaves públicas se guardan en memoria una hora para no pedirlas siempre.
const DURACION_CACHE_LLAVES = 60 * 60 * 1000;
let cacheLlaves = { dominio: null, llaves: null, hasta: 0 };

export function reiniciarCacheDeLlaves() {
    cacheLlaves = { dominio: null, llaves: null, hasta: 0 };
}

function normalizarDominio(dominio) {
    return String(dominio || "").trim().replace(/\/+$/, "");
}

function base64UrlABytes(texto) {
    const base64 = texto.replace(/-/g, "+").replace(/_/g, "/");
    const relleno = base64.length % 4 === 0 ? "" : "=".repeat(4 - (base64.length % 4));
    const binario = atob(base64 + relleno);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    return bytes;
}

function base64UrlAJson(texto) {
    return JSON.parse(new TextDecoder().decode(base64UrlABytes(texto)));
}

async function obtenerLlaves(dominio, pedir, forzar = false) {
    const ahora = Date.now();
    if (!forzar && cacheLlaves.dominio === dominio && cacheLlaves.hasta > ahora) {
        return cacheLlaves.llaves;
    }

    const respuesta = await pedir(`${dominio}/cdn-cgi/access/certs`);
    if (!respuesta.ok) {
        throw new ErrorDeAcceso("No se pudieron obtener las llaves de Access", 503);
    }

    const datos = await respuesta.json();
    const llaves = Array.isArray(datos.keys) ? datos.keys : [];
    cacheLlaves = { dominio, llaves, hasta: ahora + DURACION_CACHE_LLAVES };
    return llaves;
}

function esDesarrolloLocal(request, env) {
    if (env.MODO_DESARROLLO !== "si") return false;
    const { hostname } = new URL(request.url);
    // El modo de desarrollo solo funciona en tu propio computador, nunca en internet.
    return hostname === "localhost" || hostname === "127.0.0.1";
}

/**
 * Comprueba la sesión de la petición y devuelve { correo }.
 * Lanza ErrorDeAcceso si el token falta o no es válido.
 * `pedir` se puede reemplazar en las pruebas (por defecto, fetch).
 */
export async function verificarAcceso(request, env, pedir = fetch) {
    if (esDesarrolloLocal(request, env)) {
        return { correo: env.CORREO_DESARROLLO || "desarrollo@localhost" };
    }

    const dominio = normalizarDominio(env.ACCESS_TEAM_DOMAIN);
    const audiencia = String(env.ACCESS_AUD || "").trim();
    if (!dominio || !audiencia) {
        throw new ErrorDeAcceso("El inicio de sesión no está configurado", 500);
    }

    const token = request.headers.get("Cf-Access-Jwt-Assertion");
    if (!token) throw new ErrorDeAcceso("Falta iniciar sesión");

    const partes = token.split(".");
    if (partes.length !== 3) throw new ErrorDeAcceso("Token con formato inválido");

    let cabecera, contenido;
    try {
        cabecera = base64UrlAJson(partes[0]);
        contenido = base64UrlAJson(partes[1]);
    } catch {
        throw new ErrorDeAcceso("Token ilegible");
    }

    // Solo se acepta RS256: así nadie puede pedir "alg: none" u otro algoritmo.
    if (cabecera.alg !== "RS256" || !cabecera.kid) {
        throw new ErrorDeAcceso("Algoritmo de token no permitido");
    }

    let llaves = await obtenerLlaves(dominio, pedir);
    let jwk = llaves.find((llave) => llave.kid === cabecera.kid);
    if (!jwk) {
        // Access rota sus llaves cada 6 semanas: si no la tenemos, se piden de nuevo.
        llaves = await obtenerLlaves(dominio, pedir, true);
        jwk = llaves.find((llave) => llave.kid === cabecera.kid);
    }
    if (!jwk) throw new ErrorDeAcceso("Llave del token desconocida");

    const llavePublica = await crypto.subtle.importKey(
        "jwk",
        { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        false,
        ["verify"]
    );

    const firmaValida = await crypto.subtle.verify(
        "RSASSA-PKCS1-v1_5",
        llavePublica,
        base64UrlABytes(partes[2]),
        new TextEncoder().encode(`${partes[0]}.${partes[1]}`)
    );
    if (!firmaValida) throw new ErrorDeAcceso("Firma del token inválida");

    if (normalizarDominio(contenido.iss) !== dominio) {
        throw new ErrorDeAcceso("El token no viene de nuestro Access");
    }

    const audiencias = Array.isArray(contenido.aud) ? contenido.aud : [contenido.aud];
    if (!audiencias.includes(audiencia)) {
        throw new ErrorDeAcceso("El token es de otra aplicación");
    }

    const ahora = Math.floor(Date.now() / 1000);
    if (typeof contenido.exp !== "number" || contenido.exp < ahora - MARGEN_RELOJ) {
        throw new ErrorDeAcceso("La sesión venció, vuelve a iniciar sesión");
    }
    if (typeof contenido.nbf === "number" && contenido.nbf > ahora + MARGEN_RELOJ) {
        throw new ErrorDeAcceso("Token todavía no válido");
    }

    const correo = String(contenido.email || "").toLowerCase();
    if (!correo) throw new ErrorDeAcceso("El token no trae correo");

    // Segunda lista de permitidos, por si Access se configura con una regla muy amplia.
    const permitidos = String(env.ADMIN_CORREOS || "")
        .split(",")
        .map((c) => c.trim().toLowerCase())
        .filter(Boolean);
    if (permitidos.length > 0 && !permitidos.includes(correo)) {
        throw new ErrorDeAcceso("Este correo no tiene permiso para administrar", 403);
    }

    return { correo };
}
