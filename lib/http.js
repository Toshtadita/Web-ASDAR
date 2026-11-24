// =========================================================================
// RESPUESTAS Y PROTECCIONES COMUNES DE LA API
// =========================================================================

const ENCABEZADOS_SEGUROS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin"
};

export class ErrorDePeticion extends Error {
    constructor(mensaje, estado = 400) {
        super(mensaje);
        this.estado = estado;
    }
}

/** Respuesta JSON. `cache` en segundos (0 = no guardar en caché). */
export function json(datos, { estado = 200, cache = 0 } = {}) {
    return new Response(JSON.stringify(datos), {
        status: estado,
        headers: {
            ...ENCABEZADOS_SEGUROS,
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": cache > 0 ? `public, max-age=${cache}` : "no-store"
        }
    });
}

export function error(mensaje, estado = 400) {
    return json({ error: mensaje }, { estado });
}

/**
 * Protección CSRF: las peticiones que cambian datos (POST, PUT, DELETE)
 * deben venir de una página de nuestro mismo sitio. El navegador siempre
 * envía el encabezado Origin en estas peticiones, y una página ajena no
 * puede falsificarlo.
 */
export function verificarOrigen(request) {
    const metodo = request.method.toUpperCase();
    if (metodo === "GET" || metodo === "HEAD" || metodo === "OPTIONS") return;

    const origen = request.headers.get("Origin");
    const propio = new URL(request.url).origin;
    if (!origen || origen !== propio) {
        throw new ErrorDePeticion("Origen de la petición no permitido", 403);
    }
}

/** Convierte cualquier error en una respuesta, sin mostrar detalles internos. */
export function manejarError(err) {
    if (err && typeof err.estado === "number") {
        return error(err.message, err.estado);
    }
    console.error(err);
    return error("Ocurrió un error inesperado. Intenta de nuevo.", 500);
}
