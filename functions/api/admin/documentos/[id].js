// PUT    /api/admin/documentos/:id — Edita título, descripción, categoría o reemplaza el PDF.
// DELETE /api/admin/documentos/:id — Elimina el documento y su archivo.
import { json, manejarError } from "../../../../lib/http.js";
import { identificador } from "../../../../lib/validar.js";
import { formularioDocumento } from "../../../../lib/formularios.js";
import {
    ahora, borrarArchivo, documentoCompleto, exigirEnlaces, guardarArchivo, obtenerDocumento, registrar
} from "../../../../lib/datos.js";

export async function onRequestPut({ request, env, params, data }) {
    let nuevo = null;
    try {
        exigirEnlaces(env, { archivos: true });
        const id = identificador(params.id);
        const anterior = await obtenerDocumento(env, id);
        const documento = await formularioDocumento(request, { archivoObligatorio: false });
        const correo = data.usuario.correo;

        let url = anterior.archivo_url;
        let clave = anterior.archivo_clave;
        let tamano = anterior.tamano;
        if (documento.archivo) {
            nuevo = await guardarArchivo(env, "documentos", documento.archivo);
            url = nuevo.url;
            clave = nuevo.clave;
            tamano = documento.archivo.bytes.length;
        }

        await env.DB.prepare(
            `UPDATE documentos SET titulo = ?, descripcion = ?, categoria = ?, archivo_url = ?, archivo_clave = ?,
                tamano = ?, publicado = ?, actualizado_en = ?, actualizado_por = ? WHERE id = ?`
        ).bind(
            documento.titulo, documento.descripcion, documento.categoria, url, clave,
            tamano, documento.publicado, ahora(), correo, id
        ).run();

        if (anterior.archivo_clave && anterior.archivo_clave !== clave) {
            await borrarArchivo(env, anterior.archivo_clave);
        }

        await registrar(env, correo, "editar documento", documento.titulo);
        return json({ documento: documentoCompleto(await obtenerDocumento(env, id)) });
    } catch (err) {
        if (nuevo) await borrarArchivo(env, nuevo.clave).catch(() => {});
        return manejarError(err);
    }
}

export async function onRequestDelete({ env, params, data }) {
    try {
        exigirEnlaces(env);
        const id = identificador(params.id);
        const anterior = await obtenerDocumento(env, id);

        await env.DB.prepare("DELETE FROM documentos WHERE id = ?").bind(id).run();
        await borrarArchivo(env, anterior.archivo_clave);

        await registrar(env, data.usuario.correo, "eliminar documento", anterior.titulo);
        return json({ eliminado: id });
    } catch (err) {
        return manejarError(err);
    }
}
