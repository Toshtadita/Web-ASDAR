// GET /api/admin/ajustes — Ajustes actuales con sus etiquetas.
// PUT /api/admin/ajustes — Guarda los ajustes enviados como JSON: { ajustes: { clave: valor } }.
import { ErrorDePeticion, json, manejarError } from "../../../lib/http.js";
import { ahora, exigirEnlaces, leerAjustes, registrar } from "../../../lib/datos.js";
import { AJUSTES_PERMITIDOS, texto } from "../../../lib/validar.js";

export async function onRequestGet({ env }) {
    try {
        exigirEnlaces(env);
        return json({ ajustes: await leerAjustes(env), campos: AJUSTES_PERMITIDOS });
    } catch (err) {
        return manejarError(err);
    }
}

export async function onRequestPut({ request, env, data }) {
    try {
        exigirEnlaces(env);
        let cuerpo;
        try {
            cuerpo = await request.json();
        } catch {
            throw new ErrorDePeticion("Datos inválidos");
        }
        const entrada = cuerpo && typeof cuerpo.ajustes === "object" ? cuerpo.ajustes : {};

        const cambios = [];
        for (const [clave, definicion] of Object.entries(AJUSTES_PERMITIDOS)) {
            if (!(clave in entrada)) continue;
            const valor = texto(entrada[clave], definicion.etiqueta, { requerido: true, max: definicion.max });
            if (clave === "telefono") {
                const digitos = valor.replace(/\D/g, "");
                if (digitos.length !== 10) throw new ErrorDePeticion("El teléfono debe tener 10 dígitos");
            }
            cambios.push([clave, valor]);
        }
        if (cambios.length === 0) throw new ErrorDePeticion("No hay cambios para guardar");

        const momento = ahora();
        const correo = data.usuario.correo;
        await env.DB.batch(
            cambios.map(([clave, valor]) =>
                env.DB.prepare(
                    "INSERT INTO ajustes (clave, valor, actualizado_en, actualizado_por) VALUES (?, ?, ?, ?) " +
                    "ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor, actualizado_en = excluded.actualizado_en, actualizado_por = excluded.actualizado_por"
                ).bind(clave, valor, momento, correo)
            )
        );
        await registrar(env, correo, "ajustes", cambios.map(([c]) => c).join(", "));

        return json({ ajustes: await leerAjustes(env) });
    } catch (err) {
        return manejarError(err);
    }
}
