// GET /api/ajustes — Horario, teléfono y dirección (público).
import { json, manejarError } from "../../lib/http.js";
import { exigirEnlaces, leerAjustes } from "../../lib/datos.js";

export async function onRequestGet({ env }) {
    try {
        exigirEnlaces(env);
        return json({ ajustes: await leerAjustes(env) }, { cache: 60 });
    } catch (err) {
        return manejarError(err);
    }
}
