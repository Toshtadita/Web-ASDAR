// GET /api/avisos — Avisos publicados (público). El destacado va primero.
import { json, manejarError } from "../../lib/http.js";
import { avisoPublico, exigirEnlaces } from "../../lib/datos.js";

export async function onRequestGet({ env }) {
    try {
        exigirEnlaces(env);
        const { results } = await env.DB.prepare(
            "SELECT * FROM avisos WHERE publicado = 1 ORDER BY destacado DESC, creado_en DESC, id DESC LIMIT 30"
        ).all();
        return json({ avisos: results.map(avisoPublico) }, { cache: 60 });
    } catch (err) {
        return manejarError(err);
    }
}
