// =========================================================================
// VALIDACIÓN DE DATOS QUE LLEGAN DEL PANEL
// =========================================================================
// Nunca se confía en lo que envía el navegador: se revisa el largo de los
// textos, las opciones permitidas y el contenido real de los archivos.

import { ErrorDePeticion } from "./http.js";

export const CATEGORIAS_AVISO = [
    "General",
    "Mantenimiento",
    "Reunión",
    "Pago",
    "Emergencia",
    "Ahorro de agua"
];

export const CATEGORIAS_DOCUMENTO = [
    "Estatutos",
    "Reglamentos",
    "Informes",
    "Actas",
    "Otros"
];

/** Ajustes que se pueden cambiar desde el panel, con su largo máximo. */
export const AJUSTES_PERMITIDOS = {
    pago_dias: { etiqueta: "Días de atención y pago", max: 60 },
    pago_horas: { etiqueta: "Horario de atención y pago", max: 60 },
    facturacion: { etiqueta: "Entrega de la factura", max: 80 },
    telefono: { etiqueta: "Teléfono y WhatsApp", max: 20 },
    direccion: { etiqueta: "Dirección", max: 80 },
    municipio: { etiqueta: "Municipio", max: 60 }
};

export const MAX_IMAGEN = 5 * 1024 * 1024;      // 5 MB
export const MAX_PDF = 15 * 1024 * 1024;        // 15 MB

/** Limpia un texto: quita espacios sobrantes y caracteres de control. */
export function texto(valor, campo, { requerido = false, max = 200, multilinea = false } = {}) {
    let limpio = String(valor ?? "")
        .replace(/\r\n?/g, "\n")
        // Se quitan caracteres de control invisibles (se conservan saltos de línea si se permiten).
        .replace(multilinea ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, "")
        .trim();

    if (multilinea) limpio = limpio.replace(/\n{3,}/g, "\n\n");

    if (requerido && !limpio) throw new ErrorDePeticion(`El campo «${campo}» es obligatorio`);
    if (limpio.length > max) {
        throw new ErrorDePeticion(`El campo «${campo}» puede tener máximo ${max} caracteres`);
    }
    return limpio;
}

export function opcion(valor, opciones, campo) {
    const limpio = String(valor ?? "").trim();
    if (!opciones.includes(limpio)) throw new ErrorDePeticion(`Elige una opción válida en «${campo}»`);
    return limpio;
}

export function siNo(valor) {
    return valor === true || valor === "1" || valor === "true" || valor === "on" ? 1 : 0;
}

export function identificador(valor) {
    const numero = Number(valor);
    if (!Number.isInteger(numero) || numero < 1) throw new ErrorDePeticion("Identificador inválido", 404);
    return numero;
}

/**
 * Revisa los primeros bytes del archivo para saber qué es de verdad,
 * sin creerle a la extensión ni al tipo que dice el navegador.
 */
function tipoReal(bytes) {
    const b = bytes;
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { tipo: "image/jpeg", extension: "jpg" };
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { tipo: "image/png", extension: "png" };
    if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
        b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { tipo: "image/webp", extension: "webp" };
    if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return { tipo: "application/pdf", extension: "pdf" };
    return null;
}

/**
 * Valida un archivo subido. `clase` es "imagen" o "pdf".
 * Devuelve { bytes, tipo, extension } o null si no se envió archivo.
 */
export async function archivo(valor, clase) {
    if (!valor || typeof valor === "string" || valor.size === 0) return null;

    const maximo = clase === "pdf" ? MAX_PDF : MAX_IMAGEN;
    if (valor.size > maximo) {
        const mb = Math.round(maximo / 1024 / 1024);
        throw new ErrorDePeticion(`El archivo pesa más de ${mb} MB`);
    }

    const bytes = new Uint8Array(await valor.arrayBuffer());
    const real = tipoReal(bytes);
    const esperado = clase === "pdf" ? ["application/pdf"] : ["image/jpeg", "image/png", "image/webp"];
    if (!real || !esperado.includes(real.tipo)) {
        throw new ErrorDePeticion(
            clase === "pdf" ? "El archivo debe ser un PDF" : "La imagen debe ser JPG, PNG o WEBP"
        );
    }
    return { bytes, ...real };
}
