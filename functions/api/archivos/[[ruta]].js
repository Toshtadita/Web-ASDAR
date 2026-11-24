// GET /api/archivos/<carpeta>/<nombre> — Entrega fotos y PDF guardados en R2.
// Solo acepta nombres con el formato que crea el panel, así nadie puede
// pedir rutas inventadas ni otros archivos del bucket.
import { error, manejarError } from "../../../lib/http.js";

const FORMATO = /^(avisos|documentos)\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/;

export async function onRequestGet({ env, params }) {
    try {
        const clave = Array.isArray(params.ruta) ? params.ruta.join("/") : String(params.ruta || "");
        if (!FORMATO.test(clave) || !env.ARCHIVOS) return error("Archivo no encontrado", 404);

        const objeto = await env.ARCHIVOS.get(clave);
        if (!objeto) return error("Archivo no encontrado", 404);

        const headers = new Headers();
        objeto.writeHttpMetadata(headers);
        headers.set("ETag", objeto.httpEtag);
        // El nombre es único (UUID): el archivo nunca cambia, se puede guardar en caché un año.
        headers.set("Cache-Control", "public, max-age=31536000, immutable");
        headers.set("X-Content-Type-Options", "nosniff");
        if (clave.endsWith(".pdf")) headers.set("Content-Disposition", "inline");

        return new Response(objeto.body, { headers });
    } catch (err) {
        return manejarError(err);
    }
}
