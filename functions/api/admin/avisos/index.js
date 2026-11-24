// GET  /api/admin/avisos — Todos los avisos, también los ocultos.
// POST /api/admin/avisos — Crea un aviso (formulario con imagen opcional).
import { json, manejarError } from "../../../../lib/http.js";
import { CATEGORIAS_AVISO } from "../../../../lib/validar.js";
import { formularioAviso } from "../../../../lib/formularios.js";
import {
    ahora, avisoCompleto, borrarArchivo, exigirEnlaces, guardarArchivo, obtenerAviso, registrar
} from "../../../../lib/datos.js";

export async function onRequestGet({ env }) {
    try {
        exigirEnlaces(env);
        const { results } = await env.DB.prepare(
            "SELECT * FROM avisos ORDER BY destacado DESC, creado_en DESC, id DESC"
        ).all();
        return json({ avisos: results.map(avisoCompleto), categorias: CATEGORIAS_AVISO });
    } catch (err) {
        return manejarError(err);
    }
}

export async function onRequestPost({ request, env, data }) {
    let imagen = null;
    try {
        exigirEnlaces(env, { archivos: true });
        const aviso = await formularioAviso(request);
        const correo = data.usuario.correo;
        const momento = ahora();

        if (aviso.imagen) imagen = await guardarArchivo(env, "avisos", aviso.imagen);

        const consultas = [];
        // Solo un aviso puede estar destacado en el Inicio a la vez.
        if (aviso.destacado) consultas.push(env.DB.prepare("UPDATE avisos SET destacado = 0 WHERE destacado = 1"));
        consultas.push(
            env.DB.prepare(
                `INSERT INTO avisos (titulo, texto, categoria, franja, imagen_url, imagen_clave, imagen_alt,
                    publicado, destacado, creado_en, actualizado_en, actualizado_por)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
            ).bind(
                aviso.titulo, aviso.texto, aviso.categoria, aviso.franja,
                imagen ? imagen.url : "", imagen ? imagen.clave : "", aviso.imagenAlt,
                aviso.publicado, aviso.destacado, momento, momento, correo
            )
        );
        const resultados = await env.DB.batch(consultas);
        const id = resultados[resultados.length - 1].results[0].id;

        await registrar(env, correo, "crear aviso", aviso.titulo);
        return json({ aviso: avisoCompleto(await obtenerAviso(env, id)) }, { estado: 201 });
    } catch (err) {
        // Si la base de datos falló después de subir la imagen, se borra para no dejar basura.
        if (imagen) await borrarArchivo(env, imagen.clave).catch(() => {});
        return manejarError(err);
    }
}
