// GET  /api/admin/documentos — Todos los documentos, también los ocultos.
// POST /api/admin/documentos — Sube un documento PDF.
import { json, manejarError } from "../../../../lib/http.js";
import { CATEGORIAS_DOCUMENTO } from "../../../../lib/validar.js";
import { formularioDocumento } from "../../../../lib/formularios.js";
import {
    ahora, borrarArchivo, documentoCompleto, exigirEnlaces, guardarArchivo, obtenerDocumento, registrar
} from "../../../../lib/datos.js";

export async function onRequestGet({ env }) {
    try {
        exigirEnlaces(env);
        const { results } = await env.DB.prepare(
            "SELECT * FROM documentos ORDER BY creado_en DESC, id DESC"
        ).all();
        return json({ documentos: results.map(documentoCompleto), categorias: CATEGORIAS_DOCUMENTO });
    } catch (err) {
        return manejarError(err);
    }
}

export async function onRequestPost({ request, env, data }) {
    let guardado = null;
    try {
        exigirEnlaces(env, { archivos: true });
        const documento = await formularioDocumento(request, { archivoObligatorio: true });
        const correo = data.usuario.correo;
        const momento = ahora();

        guardado = await guardarArchivo(env, "documentos", documento.archivo);
        const fila = await env.DB.prepare(
            `INSERT INTO documentos (titulo, descripcion, categoria, archivo_url, archivo_clave, tamano,
                publicado, creado_en, actualizado_en, actualizado_por)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
        ).bind(
            documento.titulo, documento.descripcion, documento.categoria, guardado.url, guardado.clave,
            documento.archivo.bytes.length, documento.publicado, momento, momento, correo
        ).first();

        await registrar(env, correo, "subir documento", documento.titulo);
        return json({ documento: documentoCompleto(await obtenerDocumento(env, fila.id)) }, { estado: 201 });
    } catch (err) {
        if (guardado) await borrarArchivo(env, guardado.clave).catch(() => {});
        return manejarError(err);
    }
}
