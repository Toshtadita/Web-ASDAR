// GET /api/admin/yo — Devuelve el correo de quien inició sesión.
import { json } from "../../../lib/http.js";

export function onRequestGet({ data }) {
    return json({ correo: data.usuario.correo });
}
