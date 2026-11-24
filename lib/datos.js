// =========================================================================
// ACCESO A LA BASE DE DATOS (D1) Y A LOS ARCHIVOS (R2)
// =========================================================================
// Todas las consultas usan parámetros (?) para evitar inyección SQL.
//
// Enlaces ("bindings") que se configuran en Cloudflare Pages:
//   DB        Base de datos D1
//   ARCHIVOS  Bucket R2 donde se guardan las fotos y los PDF

import { ErrorDePeticion } from "./http.js";

export function exigirEnlaces(env, { archivos = false } = {}) {
    if (!env.DB) throw new ErrorDePeticion("La base de datos no está conectada", 500);
    if (archivos && !env.ARCHIVOS) throw new ErrorDePeticion("El almacenamiento de archivos no está conectado", 500);
}

export function ahora() {
    return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

// ---------- Avisos ----------

export function avisoPublico(fila) {
    return {
        id: fila.id,
        titulo: fila.titulo,
        texto: fila.texto,
        categoria: fila.categoria,
        franja: fila.franja,
        imagen: fila.imagen_url,
        imagenAlt: fila.imagen_alt,
        destacado: fila.destacado === 1,
        fecha: fila.creado_en,
        actualizado: fila.actualizado_en
    };
}

export function avisoCompleto(fila) {
    return { ...avisoPublico(fila), publicado: fila.publicado === 1, actualizadoPor: fila.actualizado_por };
}

export async function obtenerAviso(env, id) {
    const fila = await env.DB.prepare("SELECT * FROM avisos WHERE id = ?").bind(id).first();
    if (!fila) throw new ErrorDePeticion("Ese aviso no existe", 404);
    return fila;
}

// ---------- Documentos ----------

export function documentoPublico(fila) {
    return {
        id: fila.id,
        titulo: fila.titulo,
        descripcion: fila.descripcion,
        categoria: fila.categoria,
        url: fila.archivo_url,
        tamano: fila.tamano,
        fecha: fila.creado_en
    };
}

export function documentoCompleto(fila) {
    return { ...documentoPublico(fila), publicado: fila.publicado === 1, actualizadoPor: fila.actualizado_por };
}

export async function obtenerDocumento(env, id) {
    const fila = await env.DB.prepare("SELECT * FROM documentos WHERE id = ?").bind(id).first();
    if (!fila) throw new ErrorDePeticion("Ese documento no existe", 404);
    return fila;
}

// ---------- Ajustes ----------

export async function leerAjustes(env) {
    const { results } = await env.DB.prepare("SELECT clave, valor FROM ajustes").all();
    const ajustes = {};
    for (const fila of results) ajustes[fila.clave] = fila.valor;
    return ajustes;
}

// ---------- Archivos en R2 ----------

/** Guarda un archivo validado en R2 y devuelve { clave, url }. */
export async function guardarArchivo(env, carpeta, archivoValidado) {
    const clave = `${carpeta}/${crypto.randomUUID()}.${archivoValidado.extension}`;
    await env.ARCHIVOS.put(clave, archivoValidado.bytes, {
        httpMetadata: { contentType: archivoValidado.tipo }
    });
    return { clave, url: `/api/archivos/${clave}` };
}

export async function borrarArchivo(env, clave) {
    if (clave && env.ARCHIVOS) await env.ARCHIVOS.delete(clave);
}

// ---------- Registro de cambios ----------

export async function registrar(env, correo, accion, detalle = "") {
    await env.DB.prepare("INSERT INTO registro (correo, accion, detalle) VALUES (?, ?, ?)")
        .bind(correo, accion, String(detalle).slice(0, 300))
        .run();
}
