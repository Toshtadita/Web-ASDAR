// =========================================================================
// LECTURA DE LOS FORMULARIOS DEL PANEL
// =========================================================================
import { ErrorDePeticion } from "./http.js";
import {
    CATEGORIAS_AVISO,
    CATEGORIAS_DOCUMENTO,
    archivo,
    opcion,
    siNo,
    texto
} from "./validar.js";

async function leerFormulario(request) {
    const tipo = request.headers.get("Content-Type") || "";
    if (!tipo.includes("multipart/form-data")) throw new ErrorDePeticion("Formato de envío inválido");
    try {
        return await request.formData();
    } catch {
        throw new ErrorDePeticion("No se pudo leer el formulario");
    }
}

export async function formularioAviso(request) {
    const form = await leerFormulario(request);
    return {
        titulo: texto(form.get("titulo"), "Título", { requerido: true, max: 120 }),
        texto: texto(form.get("texto"), "Texto del aviso", { requerido: true, max: 2000, multilinea: true }),
        categoria: opcion(form.get("categoria"), CATEGORIAS_AVISO, "Categoría"),
        franja: texto(form.get("franja"), "Frase para la franja", { max: 90 }),
        imagenAlt: texto(form.get("imagen_alt"), "Descripción de la imagen", { max: 160 }),
        publicado: siNo(form.get("publicado")),
        destacado: siNo(form.get("destacado")),
        quitarImagen: siNo(form.get("quitar_imagen")),
        imagen: await archivo(form.get("imagen"), "imagen")
    };
}

export async function formularioDocumento(request, { archivoObligatorio }) {
    const form = await leerFormulario(request);
    const pdf = await archivo(form.get("archivo"), "pdf");
    if (archivoObligatorio && !pdf) throw new ErrorDePeticion("Adjunta el archivo PDF");
    return {
        titulo: texto(form.get("titulo"), "Título", { requerido: true, max: 120 }),
        descripcion: texto(form.get("descripcion"), "Descripción", { max: 400, multilinea: true }),
        categoria: opcion(form.get("categoria"), CATEGORIAS_DOCUMENTO, "Categoría"),
        publicado: siNo(form.get("publicado")),
        archivo: pdf
    };
}
