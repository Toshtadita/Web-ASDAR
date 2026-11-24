// =========================================================================
// CONTENIDO QUE VIENE DEL PANEL DE ADMINISTRACIÓN
// =========================================================================
// Carga desde la API los avisos, los documentos y el horario/contacto, y
// los pone en la página. Si la API no responde (por ejemplo, al abrir el
// archivo en tu computador sin servidor), se deja el contenido que ya trae
// el HTML como respaldo.
//
// Seguridad: todo se escribe con textContent y solo se aceptan rutas de
// nuestro propio sitio para imágenes y enlaces.
// =========================================================================

(function () {
    // Sin servidor (archivo abierto con doble clic) no hay API: se deja el respaldo.
    if (location.protocol === "file:") return;

    const $ = (selector, raiz = document) => raiz.querySelector(selector);
    const $$ = (selector, raiz = document) => Array.from(raiz.querySelectorAll(selector));

    function crear(etiqueta, clase, texto) {
        const elemento = document.createElement(etiqueta);
        if (clase) elemento.className = clase;
        if (texto !== undefined) elemento.textContent = texto;
        return elemento;
    }

    function rutaSegura(ruta) {
        return typeof ruta === "string" && ruta.startsWith("/") && !ruta.startsWith("//") ? ruta : "";
    }

    function formatearFecha(iso) {
        if (!iso) return "";
        return new Date(iso).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
    }

    /** Convierte un texto con párrafos separados por líneas en blanco en elementos <p>. */
    function parrafos(texto, clase) {
        return String(texto || "")
            .split(/\n\s*\n/)
            .map((bloque) => bloque.trim())
            .filter(Boolean)
            .map((bloque) => {
                const p = crear("p", clase);
                // Los saltos de línea simples se respetan sin usar HTML.
                p.style.whiteSpace = "pre-line";
                p.textContent = bloque;
                return p;
            });
    }

    function resumen(texto, maximo = 260) {
        const limpio = String(texto || "").replace(/\s+/g, " ").trim();
        if (limpio.length <= maximo) return limpio;
        return limpio.slice(0, limpio.lastIndexOf(" ", maximo)) + "…";
    }

    async function pedir(ruta) {
        const respuesta = await fetch(ruta, { headers: { Accept: "application/json" } });
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
        return respuesta.json();
    }


    // =====================================================================
    // HORARIO Y CONTACTO
    // =====================================================================

    function aplicarAjustes(ajustes) {
        $$("[data-ajuste]").forEach((elemento) => {
            let valor = ajustes[elemento.dataset.ajuste];
            if (!valor) return;
            if (elemento.hasAttribute("data-mayuscula")) valor = valor.charAt(0).toUpperCase() + valor.slice(1);
            elemento.textContent = valor;
        });

        const digitos = String(ajustes.telefono || "").replace(/\D/g, "");
        $$("[data-ajuste-enlace]").forEach((enlace) => {
            const tipo = enlace.dataset.ajusteEnlace;
            if (tipo === "telefono" && digitos.length === 10) enlace.href = `tel:+57${digitos}`;
            if (tipo === "whatsapp" && digitos.length === 10) enlace.href = `https://wa.me/57${digitos}`;
            if (tipo === "mapa" && ajustes.direccion) {
                const consulta = encodeURIComponent(`${ajustes.direccion}, ${ajustes.municipio || ""}`);
                enlace.href = `https://www.google.com/maps/search/?api=1&query=${consulta}`;
            }
        });
    }


    // =====================================================================
    // AVISOS: FRANJA E INICIO
    // =====================================================================

    function actualizarFranja(destacado) {
        const franja = $("[data-franja]");
        if (!franja) return;

        if (!destacado) {
            franja.remove();
            return;
        }

        // La clave cambia con cada aviso: si la persona cerró una franja anterior,
        // la del aviso nuevo sí le vuelve a aparecer.
        franja.dataset.franja = `aviso-${destacado.id}-${destacado.actualizado}`;
        try {
            if (localStorage.getItem(`asdar-franja-${franja.dataset.franja}`) === "cerrada") {
                franja.remove();
                return;
            }
        } catch {
            // Sin almacenamiento: se muestra igual.
        }

        const contenedor = $("[data-franja-texto]", franja);
        if (!contenedor) return;
        const frase = destacado.franja || destacado.titulo;
        const separador = frase.indexOf(":");
        contenedor.replaceChildren();
        if (separador > 0 && separador < 40) {
            // "Corte de agua: sábado..." → la parte antes de los dos puntos va en negrita.
            contenedor.append(crear("strong", "", frase.slice(0, separador + 1)), document.createTextNode(frase.slice(separador + 1)));
        } else {
            contenedor.textContent = frase;
        }
    }

    function actualizarDestacadoInicio(aviso) {
        const seccion = $("[data-destacado]");
        if (!seccion) return;

        const titulo = $("[data-destacado-titulo]", seccion);
        const texto = $("[data-destacado-texto]", seccion);
        const enlace = $("[data-destacado-enlace]", seccion);
        const estado = $("[data-destacado-estado]", seccion);
        const figura = $("[data-destacado-figura]", seccion);
        const imagen = $("[data-destacado-imagen]", seccion);

        if (!aviso) {
            // Sin avisos: la sección queda como consejos generales de ahorro.
            if (estado) estado.hidden = true;
            if (titulo) titulo.textContent = "Cuidemos juntos el agua";
            if (texto) texto.hidden = true;
            if (enlace) enlace.hidden = true;
            if (figura) figura.hidden = true;
            return;
        }

        if (titulo) titulo.textContent = aviso.titulo;
        if (texto) {
            texto.textContent = resumen(aviso.texto);
            texto.hidden = false;
        }
        if (enlace) enlace.hidden = false;

        const ruta = rutaSegura(aviso.imagen);
        if (figura && imagen) {
            figura.hidden = !ruta;
            if (ruta) {
                imagen.src = ruta;
                imagen.alt = aviso.imagenAlt || aviso.titulo;
            }
        }
    }


    // =====================================================================
    // AVISOS: PÁGINA DE AVISOS
    // =====================================================================

    const ICONOS = {
        "Reunión": '<rect x="3" y="5" width="18" height="16" rx="2"></rect><path d="M7 2V8"></path><path d="M17 2V8"></path><path d="M3 10H21"></path>',
        "Mantenimiento": '<path d="M14.7 6.3A4 4 0 0 0 9.3 11.7L3.5 17.5A2.1 2.1 0 0 0 6.5 20.5L12.3 14.7A4 4 0 0 0 17.7 9.3L15 12L12 9L14.7 6.3Z"></path>',
        "Emergencia": '<path d="M12 3L22 20H2L12 3Z"></path><path d="M12 10V14"></path><path d="M12 17H12.01"></path>',
        "Pago": '<rect x="2.5" y="5.5" width="19" height="13" rx="2"></rect><path d="M2.5 10H21.5"></path><path d="M6.5 15H10"></path>',
        "Ahorro de agua": '<path d="M12 2.5C12 2.5 6.5 9 6.5 14A5.5 5.5 0 0 0 17.5 14C17.5 9 12 2.5 12 2.5Z"></path>',
        "General": '<path d="M4 13V9L16 4V18L4 13Z"></path><path d="M16 8H19"></path><path d="M16 14H19"></path><path d="M6 14L7.5 20H11L9.5 15"></path>'
    };

    /** Íconos fijos (definidos arriba, no vienen de la base de datos). */
    function icono(categoria) {
        const plantilla = document.createElement("template");
        plantilla.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONOS[categoria] || ICONOS.General}</svg>`;
        return plantilla.content.firstChild;
    }

    function dibujarAvisoPrincipal(contenedor, aviso) {
        // Se conserva el párrafo del recordatorio de pago (usa los ajustes del panel).
        const recordatorio = $$("p.aviso-texto", contenedor).find((p) => p.querySelector("[data-ajuste]"));
        const firma = $(".aviso-firma", contenedor);

        const ruta = rutaSegura(aviso.imagen);
        const figura = crear("figure", "aviso-principal-imagen");
        if (ruta) {
            const img = crear("img");
            img.src = ruta;
            img.alt = aviso.imagenAlt || aviso.titulo;
            figura.append(img);
        }

        const cuerpo = crear("div", "aviso-principal-contenido");
        const estado = crear("div", "aviso-estado");
        estado.append(crear("span", "aviso-estado-punto"), document.createTextNode(` ${aviso.categoria}`));
        cuerpo.append(
            estado,
            crear("p", "aviso-fecha", `Publicado el ${formatearFecha(aviso.fecha)}`),
            crear("h3", "", aviso.titulo),
            ...parrafos(aviso.texto, "aviso-texto")
        );
        if (recordatorio) cuerpo.append(recordatorio);
        if (firma) cuerpo.append(firma);

        contenedor.classList.toggle("aviso-sin-imagen", !ruta);
        contenedor.replaceChildren(...(ruta ? [figura] : []), cuerpo);
    }

    function dibujarAvisosSecundarios(contenedor, avisos) {
        contenedor.replaceChildren(...avisos.map((aviso) => {
            const tarjeta = crear("article", "aviso-secundario");
            const caja = crear("div", `aviso-secundario-icono${aviso.categoria === "Ahorro de agua" || aviso.categoria === "Mantenimiento" ? " aviso-icono-verde" : ""}`);
            caja.append(icono(aviso.categoria));

            const cuerpo = crear("div");
            cuerpo.append(
                crear("p", "aviso-tipo", `${aviso.categoria} · ${formatearFecha(aviso.fecha)}`),
                crear("h3", "", aviso.titulo),
                ...parrafos(aviso.texto)
            );
            const ruta = rutaSegura(aviso.imagen);
            if (ruta) {
                const enlace = crear("a", "aviso-secundario-imagen", "Ver imagen");
                enlace.href = ruta;
                enlace.target = "_blank";
                enlace.rel = "noopener";
                cuerpo.append(enlace);
            }
            tarjeta.append(caja, cuerpo);
            return tarjeta;
        }));
    }

    function aplicarAvisos(avisos) {
        const destacado = avisos.find((aviso) => aviso.destacado) || null;
        actualizarFranja(destacado);
        actualizarDestacadoInicio(destacado || avisos[0] || null);

        const principal = $("[data-aviso-principal]");
        const secundarios = $("[data-avisos-secundarios]");
        if (!principal) return;

        if (avisos.length === 0) {
            principal.replaceChildren(crear("div", "aviso-principal-contenido"));
            principal.firstChild.append(
                crear("h3", "", "No hay avisos nuevos"),
                crear("p", "aviso-texto", "Cuando ASDAR publique un aviso, lo verás aquí.")
            );
            principal.classList.add("aviso-sin-imagen");
            return;
        }

        // El primero de la lista ya viene ordenado: el destacado y luego el más reciente.
        dibujarAvisoPrincipal(principal, avisos[0]);
        if (secundarios && avisos.length > 1) dibujarAvisosSecundarios(secundarios, avisos.slice(1));
    }


    // =====================================================================
    // DOCUMENTOS
    // =====================================================================

    const ICONO_DOCUMENTO = '<path d="M6 2.5H14L19 7.5V21.5H6V2.5Z"></path><path d="M14 2.5V7.5H19"></path><path d="M9 12H16"></path><path d="M9 16H16"></path>';
    const ICONO_FLECHA = '<path d="M5 12H19"></path><path d="M14 7L19 12L14 17"></path>';

    function svg(contenido) {
        const plantilla = document.createElement("template");
        plantilla.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${contenido}</svg>`;
        return plantilla.content.firstChild;
    }

    function formatearTamano(bytes) {
        if (!bytes) return "";
        if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
        return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    }

    function aplicarDocumentos(documentos) {
        const lista = $("[data-documentos-lista]");
        if (!lista || documentos.length === 0) return;

        lista.replaceChildren(...documentos.map((documento, indice) => {
            const tarjeta = crear("article", "documento-tarjeta documento-disponible");

            const superior = crear("div", "documento-superior");
            const caja = crear("div", `documento-icono${indice % 2 ? " documento-icono-verde" : ""}`);
            caja.append(svg(ICONO_DOCUMENTO));
            superior.append(caja, crear("span", "documento-estado disponible", "Disponible"));

            const detalles = ["Documento PDF", documento.categoria, formatearTamano(documento.tamano)].filter(Boolean).join(" · ");
            tarjeta.append(superior, crear("p", "documento-tipo", detalles), crear("h3", "", documento.titulo));
            if (documento.descripcion) tarjeta.append(crear("p", "", documento.descripcion));

            const ruta = rutaSegura(documento.url);
            if (ruta) {
                const enlace = crear("a", "documento-boton", "Ver documento ");
                enlace.href = ruta;
                enlace.target = "_blank";
                enlace.rel = "noopener noreferrer";
                enlace.append(svg(ICONO_FLECHA));
                tarjeta.append(enlace);
            }
            return tarjeta;
        }));
    }


    // =====================================================================
    // CARGA
    // =====================================================================

    const necesita = {
        avisos: Boolean($("[data-franja], [data-destacado], [data-aviso-principal]")),
        documentos: Boolean($("[data-documentos-lista]")),
        ajustes: Boolean($("[data-ajuste], [data-ajuste-enlace]"))
    };

    if (necesita.ajustes) {
        pedir("/api/ajustes").then((datos) => aplicarAjustes(datos.ajustes || {})).catch(() => {});
    }
    if (necesita.avisos) {
        pedir("/api/avisos").then((datos) => aplicarAvisos(Array.isArray(datos.avisos) ? datos.avisos : [])).catch(() => {});
    }
    if (necesita.documentos) {
        pedir("/api/documentos").then((datos) => aplicarDocumentos(Array.isArray(datos.documentos) ? datos.documentos : [])).catch(() => {});
    }
})();
