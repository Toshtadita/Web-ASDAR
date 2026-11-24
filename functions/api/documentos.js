// GET /api/documentos — Documentos publicados (público).
import { json, manejarError } from "../../lib/http.js";
import { documentoPublico, exigirEnlaces } from "../../lib/datos.js";

export async function onRequestGet({ env }) {
    try {
        exigirEnlaces(env);
        const { results } = await env.DB.prepare(
            "SELECT * FROM documentos WHERE publicado = 1 ORDER BY creado_en DESC, id DESC"
        ).all();
        return json({ documentos: results.map(documentoPublico) }, { cache: 60 });
    } catch (err) {
        return manejarError(err);
    }
}
