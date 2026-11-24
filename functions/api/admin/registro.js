// GET /api/admin/registro — Últimos 30 cambios hechos en el panel.
import { json, manejarError } from "../../../lib/http.js";
import { exigirEnlaces } from "../../../lib/datos.js";

export async function onRequestGet({ env }) {
    try {
        exigirEnlaces(env);
        const { results } = await env.DB.prepare(
            "SELECT correo, accion, detalle, fecha FROM registro ORDER BY id DESC LIMIT 30"
        ).all();
        return json({ registro: results });
    } catch (err) {
        return manejarError(err);
    }
}
