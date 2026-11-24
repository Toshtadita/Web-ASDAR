// PUT    /api/admin/avisos/:id — Edita un aviso (formulario con imagen opcional).
// DELETE /api/admin/avisos/:id — Elimina un aviso y su imagen.
import { json, manejarError } from "../../../../lib/http.js";
import { identificador } from "../../../../lib/validar.js";
import { formularioAviso } from "../../../../lib/formularios.js";
import {
    ahora, avisoCompleto, borrarArchivo, exigirEnlaces, guardarArchivo, obtenerAviso, registrar
} from "../../../../lib/datos.js";

export async function onRequestPut({ request, env, params, data }) {
    let imagenNueva = null;
    try {
        exigirEnlaces(env, { archivos: true });
        const id = identificador(params.id);
        const anterior = await obtenerAviso(env, id);
        const aviso = await formularioAviso(request);
        const correo = data.usuario.correo;

        let imagenUrl = anterior.imagen_url;
        let imagenClave = anterior.imagen_clave;
        if (aviso.imagen) {
            imagenNueva = await guardarArchivo(env, "avisos", aviso.imagen);
            imagenUrl = imagenNueva.url;
            imagenClave = imagenNueva.clave;
        } else if (aviso.quitarImagen) {
            imagenUrl = "";
            imagenClave = "";
        }

        const consultas = [];
        if (aviso.destacado) {
            consultas.push(env.DB.prepare("UPDATE avisos SET destacado = 0 WHERE destacado = 1 AND id <> ?").bind(id));
        }
        consultas.push(
            env.DB.prepare(
                `UPDATE avisos SET titulo = ?, texto = ?, categoria = ?, franja = ?, imagen_url = ?, imagen_clave = ?,
                    imagen_alt = ?, publicado = ?, destacado = ?, actualizado_en = ?, actualizado_por = ?
                 WHERE id = ?`
            ).bind(
                aviso.titulo, aviso.texto, aviso.categoria, aviso.franja, imagenUrl, imagenClave,
                aviso.imagenAlt, aviso.publicado, aviso.destacado, ahora(), correo, id
            )
        );
        await env.DB.batch(consultas);

        // La imagen anterior se borra solo cuando el cambio ya quedó guardado.
        if (anterior.imagen_clave && anterior.imagen_clave !== imagenClave) {
            await borrarArchivo(env, anterior.imagen_clave);
        }

        await registrar(env, correo, "editar aviso", aviso.titulo);
        return json({ aviso: avisoCompleto(await obtenerAviso(env, id)) });
    } catch (err) {
        if (imagenNueva) await borrarArchivo(env, imagenNueva.clave).catch(() => {});
        return manejarError(err);
    }
}

export async function onRequestDelete({ env, params, data }) {
    try {
        exigirEnlaces(env);
        const id = identificador(params.id);
        const anterior = await obtenerAviso(env, id);

        await env.DB.prepare("DELETE FROM avisos WHERE id = ?").bind(id).run();
        await borrarArchivo(env, anterior.imagen_clave);

        await registrar(env, data.usuario.correo, "eliminar aviso", anterior.titulo);
        return json({ eliminado: id });
    } catch (err) {
        return manejarError(err);
    }
}
