// =========================================================================
// PANEL DE ADMINISTRACIÓN DE ASDAR
// =========================================================================
// Habla con la API privada (/api/admin/...). La sesión la maneja Cloudflare
// Access: si vence, la API responde 401 y se pide recargar la página.
//
// Por seguridad, todo el texto que viene de la base de datos se pone con
// textContent (nunca como HTML), para que nadie pueda inyectar código.
// =========================================================================

(function () {
    const $ = (selector, raiz = document) => raiz.querySelector(selector);
    const $$ = (selector, raiz = document) => Array.from(raiz.querySelectorAll(selector));

    const estado = {
        avisos: [],
        documentos: [],
        ajustes: {},
        camposAjustes: {},
        editandoAviso: null,
        editandoDocumento: null
    };


    // ---------- Utilidades ----------

    /** Crea un elemento con clase y texto de forma segura. */
    function crear(etiqueta, { clase, texto, atributos } = {}) {
        const elemento = document.createElement(etiqueta);
        if (clase) elemento.className = clase;
        if (texto !== undefined) elemento.textContent = texto;
        if (atributos) {
            for (const [nombre, valor] of Object.entries(atributos)) elemento.setAttribute(nombre, valor);
        }
        return elemento;
    }

    function formatearFecha(iso) {
        if (!iso) return "";
        return new Date(iso).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" });
    }

    function formatearTamano(bytes) {
        if (!bytes) return "";
        if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
        return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    }

    /** Solo se muestran imágenes y enlaces de nuestro propio sitio. */
    function rutaSegura(ruta) {
        return typeof ruta === "string" && ruta.startsWith("/") && !ruta.startsWith("//") ? ruta : "";
    }

    function notificar(mensaje, tipo = "exito") {
        const caja = $("[data-notificaciones]");
        const nota = crear("div", { clase: `notificacion notificacion-${tipo}`, texto: mensaje });
        caja.appendChild(nota);
        setTimeout(() => nota.classList.add("saliendo"), 3500);
        setTimeout(() => nota.remove(), 4000);
    }

    function mostrarErrorGeneral(mensaje) {
        const caja = $("[data-error-general]");
        caja.textContent = mensaje;
        caja.hidden = false;
    }

    /** Llama a la API y devuelve el JSON, o lanza un Error con el mensaje del servidor. */
    async function api(ruta, opciones = {}) {
        let respuesta;
        try {
            respuesta = await fetch(ruta, { credentials: "same-origin", ...opciones });
        } catch {
            throw new Error("No hay conexión. Revisa tu internet e intenta de nuevo.");
        }

        // Cuando la sesión de Access vence, Cloudflare redirige a la página de inicio de sesión.
        if (respuesta.status === 401 || respuesta.redirected || respuesta.type === "opaqueredirect") {
            mostrarErrorGeneral("Tu sesión venció. Recarga la página para volver a iniciar sesión.");
            throw new Error("Sesión vencida");
        }

        let datos = {};
        try {
            datos = await respuesta.json();
        } catch {
            datos = {};
        }
        if (!respuesta.ok) throw new Error(datos.error || "Ocurrió un error. Intenta de nuevo.");
        return datos;
    }

    function confirmar(texto) {
        const ventana = $("[data-ventana-confirmar]");
        $("[data-texto-confirmar]").textContent = texto;
        ventana.returnValue = "no";
        ventana.showModal();
        return new Promise((resolver) => {
            ventana.addEventListener("close", () => resolver(ventana.returnValue === "si"), { once: true });
        });
    }

    function llenarSelect(select, opciones) {
        select.replaceChildren(...opciones.map((opcion) => crear("option", { texto: opcion, atributos: { value: opcion } })));
    }

    function bloquear(boton, ocupado, textoOcupado = "Guardando…") {
        if (ocupado) {
            boton.dataset.textoOriginal = boton.textContent;
            boton.textContent = textoOcupado;
        } else if (boton.dataset.textoOriginal) {
            boton.textContent = boton.dataset.textoOriginal;
        }
        boton.disabled = ocupado;
    }


    // ---------- Pestañas ----------

    const cargadores = {};

    function abrirPestana(nombre) {
        $$("[data-pestana]").forEach((boton) => {
            const activa = boton.dataset.pestana === nombre;
            boton.setAttribute("aria-selected", String(activa));
            boton.tabIndex = activa ? 0 : -1;
            $(`#panel-${boton.dataset.pestana}`).hidden = !activa;
        });
        if (cargadores[nombre]) cargadores[nombre]();
        try { history.replaceState(null, "", `#${nombre}`); } catch { /* sin historial */ }
    }

    $$("[data-pestana]").forEach((boton, indice, botones) => {
        boton.addEventListener("click", () => abrirPestana(boton.dataset.pestana));
        // Flechas del teclado para moverse entre pestañas (accesibilidad).
        boton.addEventListener("keydown", (evento) => {
            if (evento.key !== "ArrowRight" && evento.key !== "ArrowLeft") return;
            const siguiente = botones[(indice + (evento.key === "ArrowRight" ? 1 : botones.length - 1)) % botones.length];
            siguiente.focus();
            abrirPestana(siguiente.dataset.pestana);
        });
    });


    // ---------- Ventanas ----------

    $$("[data-cerrar-ventana]").forEach((boton) => {
        boton.addEventListener("click", () => boton.closest("dialog").close());
    });


    // =====================================================================
    // AVISOS
    // =====================================================================

    const ventanaAviso = $("[data-ventana-aviso]");
    const formAviso = $("[data-formulario-aviso]");
    const vistaImagen = $("[data-vista-imagen]");

    function insignia(texto, tipo) {
        return crear("span", { clase: `insignia insignia-${tipo}`, texto });
    }

    function dibujarAvisos() {
        const lista = $("[data-lista-avisos]");
        if (estado.avisos.length === 0) {
            lista.replaceChildren(crear("p", { clase: "vacio", texto: "Todavía no hay avisos. Crea el primero con «+ Nuevo aviso»." }));
            return;
        }

        lista.replaceChildren(...estado.avisos.map((aviso) => {
            const tarjeta = crear("article", { clase: `tarjeta elemento${aviso.publicado ? "" : " elemento-oculto"}` });

            const miniatura = crear("div", { clase: "elemento-miniatura" });
            const ruta = rutaSegura(aviso.imagen);
            if (ruta) {
                miniatura.appendChild(crear("img", { atributos: { src: ruta, alt: "", loading: "lazy" } }));
            } else {
                miniatura.appendChild(crear("span", { texto: "Sin imagen" }));
            }

            const cuerpo = crear("div", { clase: "elemento-cuerpo" });
            const insignias = crear("div", { clase: "insignias" });
            insignias.append(insignia(aviso.categoria, "categoria"));
            insignias.append(aviso.publicado ? insignia("Publicado", "publicado") : insignia("Oculto", "oculto"));
            if (aviso.destacado) insignias.append(insignia("En el Inicio", "destacado"));

            cuerpo.append(
                insignias,
                crear("h3", { texto: aviso.titulo }),
                crear("p", { clase: "elemento-texto", texto: aviso.texto }),
                crear("p", { clase: "elemento-meta", texto: `Actualizado ${formatearFecha(aviso.actualizado)}${aviso.actualizadoPor ? ` · ${aviso.actualizadoPor}` : ""}` })
            );

            const acciones = crear("div", { clase: "elemento-acciones" });
            const editar = crear("button", { clase: "boton boton-suave", texto: "Editar", atributos: { type: "button" } });
            const alternar = crear("button", { clase: "boton boton-suave", texto: aviso.publicado ? "Ocultar" : "Publicar", atributos: { type: "button" } });
            const eliminar = crear("button", { clase: "boton boton-texto-peligro", texto: "Eliminar", atributos: { type: "button" } });

            editar.addEventListener("click", () => abrirFormularioAviso(aviso));
            alternar.addEventListener("click", () => cambiarPublicacionAviso(aviso, alternar));
            eliminar.addEventListener("click", () => eliminarAviso(aviso));
            acciones.append(editar, alternar, eliminar);

            tarjeta.append(miniatura, cuerpo, acciones);
            return tarjeta;
        }));
    }

    async function cargarAvisos() {
        try {
            const datos = await api("/api/admin/avisos");
            estado.avisos = datos.avisos;
            llenarSelect($("[data-categorias-aviso]"), datos.categorias);
            dibujarAvisos();
        } catch (err) {
            $("[data-lista-avisos]").replaceChildren(crear("p", { clase: "vacio", texto: err.message }));
        }
    }
    cargadores.avisos = cargarAvisos;

    function actualizarContador(campo) {
        const contador = $(`[data-contador="${campo.name}"]`, formAviso);
        if (contador) contador.textContent = `${campo.value.length} / ${campo.maxLength}`;
    }

    function mostrarCampoFranja() {
        $("[data-campo-franja]").hidden = !$("[data-casilla-destacado]").checked;
    }

    function abrirFormularioAviso(aviso = null) {
        estado.editandoAviso = aviso;
        formAviso.reset();
        $("[data-error-aviso]").hidden = true;
        $("[data-titulo-ventana-aviso]").textContent = aviso ? "Editar aviso" : "Nuevo aviso";

        if (aviso) {
            formAviso.titulo.value = aviso.titulo;
            formAviso.categoria.value = aviso.categoria;
            formAviso.texto.value = aviso.texto;
            formAviso.imagen_alt.value = aviso.imagenAlt || "";
            formAviso.franja.value = aviso.franja || "";
            formAviso.publicado.checked = aviso.publicado;
            formAviso.destacado.checked = aviso.destacado;
        }

        const ruta = aviso ? rutaSegura(aviso.imagen) : "";
        vistaImagen.hidden = !ruta;
        if (ruta) vistaImagen.src = ruta; else vistaImagen.removeAttribute("src");
        $("[data-quitar-imagen-caja]").hidden = !ruta;

        [formAviso.titulo, formAviso.texto].forEach(actualizarContador);
        mostrarCampoFranja();
        ventanaAviso.showModal();
        formAviso.titulo.focus();
    }

    // Vista previa de la imagen elegida antes de subirla.
    $("[data-entrada-imagen]").addEventListener("change", (evento) => {
        const archivo = evento.target.files[0];
        if (!archivo) return;
        if (archivo.size > 5 * 1024 * 1024) {
            $("[data-error-aviso]").textContent = "La imagen pesa más de 5 MB. Elige una más liviana.";
            $("[data-error-aviso]").hidden = false;
            evento.target.value = "";
            return;
        }
        vistaImagen.src = URL.createObjectURL(archivo);
        vistaImagen.hidden = false;
    });

    formAviso.titulo.addEventListener("input", (e) => actualizarContador(e.target));
    formAviso.texto.addEventListener("input", (e) => actualizarContador(e.target));
    $("[data-casilla-destacado]").addEventListener("change", mostrarCampoFranja);
    $("[data-nuevo-aviso]").addEventListener("click", () => abrirFormularioAviso());

    formAviso.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const error = $("[data-error-aviso]");
        error.hidden = true;

        if (!formAviso.titulo.value.trim() || !formAviso.texto.value.trim()) {
            error.textContent = "Escribe el título y el texto del aviso.";
            error.hidden = false;
            return;
        }

        const boton = $("[data-guardar-aviso]");
        bloquear(boton, true);
        try {
            const datos = new FormData(formAviso);
            const aviso = estado.editandoAviso;
            await api(aviso ? `/api/admin/avisos/${aviso.id}` : "/api/admin/avisos", {
                method: aviso ? "PUT" : "POST",
                body: datos
            });
            ventanaAviso.close();
            notificar(aviso ? "Aviso actualizado" : "Aviso publicado");
            await cargarAvisos();
        } catch (err) {
            error.textContent = err.message;
            error.hidden = false;
        } finally {
            bloquear(boton, false);
        }
    });

    /** Arma el formulario completo de un aviso existente (la API pide todos los campos). */
    function formularioDesdeAviso(aviso, cambios = {}) {
        const valores = {
            titulo: aviso.titulo,
            texto: aviso.texto,
            categoria: aviso.categoria,
            franja: aviso.franja || "",
            imagen_alt: aviso.imagenAlt || "",
            publicado: aviso.publicado ? "1" : "0",
            destacado: aviso.destacado ? "1" : "0",
            ...cambios
        };
        const datos = new FormData();
        for (const [clave, valor] of Object.entries(valores)) datos.append(clave, valor);
        return datos;
    }

    async function cambiarPublicacionAviso(aviso, boton) {
        bloquear(boton, true, "…");
        try {
            await api(`/api/admin/avisos/${aviso.id}`, {
                method: "PUT",
                body: formularioDesdeAviso(aviso, { publicado: aviso.publicado ? "0" : "1" })
            });
            notificar(aviso.publicado ? "Aviso oculto" : "Aviso publicado");
            await cargarAvisos();
        } catch (err) {
            notificar(err.message, "error");
            bloquear(boton, false);
        }
    }

    async function eliminarAviso(aviso) {
        if (!(await confirmar(`¿Eliminar el aviso «${aviso.titulo}»?`))) return;
        try {
            await api(`/api/admin/avisos/${aviso.id}`, { method: "DELETE" });
            notificar("Aviso eliminado");
            await cargarAvisos();
        } catch (err) {
            notificar(err.message, "error");
        }
    }


    // =====================================================================
    // DOCUMENTOS
    // =====================================================================

    const ventanaDocumento = $("[data-ventana-documento]");
    const formDocumento = $("[data-formulario-documento]");

    function dibujarDocumentos() {
        const lista = $("[data-lista-documentos]");
        if (estado.documentos.length === 0) {
            lista.replaceChildren(crear("p", { clase: "vacio", texto: "Todavía no hay documentos. Sube el primero con «+ Subir documento»." }));
            return;
        }

        lista.replaceChildren(...estado.documentos.map((documento) => {
            const tarjeta = crear("article", { clase: `tarjeta elemento elemento-documento${documento.publicado ? "" : " elemento-oculto"}` });
            const icono = crear("div", { clase: "elemento-miniatura elemento-pdf", texto: "PDF" });

            const cuerpo = crear("div", { clase: "elemento-cuerpo" });
            const insignias = crear("div", { clase: "insignias" });
            insignias.append(insignia(documento.categoria, "categoria"));
            insignias.append(documento.publicado ? insignia("Publicado", "publicado") : insignia("Oculto", "oculto"));
            cuerpo.append(insignias, crear("h3", { texto: documento.titulo }));
            if (documento.descripcion) cuerpo.append(crear("p", { clase: "elemento-texto", texto: documento.descripcion }));
            cuerpo.append(crear("p", {
                clase: "elemento-meta",
                texto: [formatearTamano(documento.tamano), `Subido ${formatearFecha(documento.fecha)}`].filter(Boolean).join(" · ")
            }));

            const acciones = crear("div", { clase: "elemento-acciones" });
            const ruta = rutaSegura(documento.url);
            if (ruta) {
                acciones.append(crear("a", { clase: "boton boton-suave", texto: "Ver", atributos: { href: ruta, target: "_blank", rel: "noopener" } }));
            }
            const editar = crear("button", { clase: "boton boton-suave", texto: "Editar", atributos: { type: "button" } });
            const eliminar = crear("button", { clase: "boton boton-texto-peligro", texto: "Eliminar", atributos: { type: "button" } });
            editar.addEventListener("click", () => abrirFormularioDocumento(documento));
            eliminar.addEventListener("click", () => eliminarDocumento(documento));
            acciones.append(editar, eliminar);

            tarjeta.append(icono, cuerpo, acciones);
            return tarjeta;
        }));
    }

    async function cargarDocumentos() {
        try {
            const datos = await api("/api/admin/documentos");
            estado.documentos = datos.documentos;
            llenarSelect($("[data-categorias-documento]"), datos.categorias);
            dibujarDocumentos();
        } catch (err) {
            $("[data-lista-documentos]").replaceChildren(crear("p", { clase: "vacio", texto: err.message }));
        }
    }
    cargadores.documentos = cargarDocumentos;

    function abrirFormularioDocumento(documento = null) {
        estado.editandoDocumento = documento;
        formDocumento.reset();
        $("[data-error-documento]").hidden = true;
        $("[data-titulo-ventana-documento]").textContent = documento ? "Editar documento" : "Subir documento";
        $("[data-etiqueta-archivo]").replaceChildren(
            document.createTextNode(documento ? "Reemplazar el PDF (opcional)" : "Archivo PDF "),
            ...(documento ? [] : [crear("b", { texto: "*" })])
        );
        $("[data-ayuda-archivo]").textContent = documento
            ? "Déjalo vacío para conservar el archivo actual. Máximo 15 MB."
            : "Máximo 15 MB.";

        if (documento) {
            formDocumento.titulo.value = documento.titulo;
            formDocumento.categoria.value = documento.categoria;
            formDocumento.descripcion.value = documento.descripcion || "";
            formDocumento.publicado.checked = documento.publicado;
        }
        ventanaDocumento.showModal();
        formDocumento.titulo.focus();
    }

    $("[data-nuevo-documento]").addEventListener("click", () => abrirFormularioDocumento());

    formDocumento.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const error = $("[data-error-documento]");
        error.hidden = true;

        const documento = estado.editandoDocumento;
        const archivo = formDocumento.archivo.files[0];
        if (!formDocumento.titulo.value.trim()) {
            error.textContent = "Escribe el título del documento.";
            error.hidden = false;
            return;
        }
        if (!documento && !archivo) {
            error.textContent = "Elige el archivo PDF.";
            error.hidden = false;
            return;
        }
        if (archivo && archivo.size > 15 * 1024 * 1024) {
            error.textContent = "El PDF pesa más de 15 MB.";
            error.hidden = false;
            return;
        }

        const boton = $("[data-guardar-documento]");
        bloquear(boton, true, archivo ? "Subiendo…" : "Guardando…");
        try {
            await api(documento ? `/api/admin/documentos/${documento.id}` : "/api/admin/documentos", {
                method: documento ? "PUT" : "POST",
                body: new FormData(formDocumento)
            });
            ventanaDocumento.close();
            notificar(documento ? "Documento actualizado" : "Documento publicado");
            await cargarDocumentos();
        } catch (err) {
            error.textContent = err.message;
            error.hidden = false;
        } finally {
            bloquear(boton, false);
        }
    });

    async function eliminarDocumento(documento) {
        if (!(await confirmar(`¿Eliminar el documento «${documento.titulo}»?`))) return;
        try {
            await api(`/api/admin/documentos/${documento.id}`, { method: "DELETE" });
            notificar("Documento eliminado");
            await cargarDocumentos();
        } catch (err) {
            notificar(err.message, "error");
        }
    }


    // =====================================================================
    // HORARIO Y CONTACTO
    // =====================================================================

    const formAjustes = $("[data-formulario-ajustes]");

    function vistaPreviaAjustes() {
        const valor = (clave) => (formAjustes.elements[clave] ? formAjustes.elements[clave].value.trim() : "");
        // Evita el doble punto cuando el horario ya termina en "m."
        const conPunto = (texto) => (texto.endsWith(".") ? texto : `${texto}.`);
        $("[data-vista-ajustes]").textContent =
            `La factura se entrega en ${valor("facturacion")} y el pago se realiza los ${valor("pago_dias")} ` +
            `de ${conPunto(valor("pago_horas"))} Teléfono y WhatsApp: ${valor("telefono")}. ` +
            `Dirección: ${valor("direccion")}, ${conPunto(valor("municipio"))}`;
    }

    async function cargarAjustes() {
        try {
            const datos = await api("/api/admin/ajustes");
            estado.ajustes = datos.ajustes;
            estado.camposAjustes = datos.campos;

            const ejemplos = {
                pago_dias: "sábados y domingos",
                pago_horas: "9:00 a. m. a 4:00 p. m.",
                facturacion: "los primeros 10 días del mes",
                telefono: "311 796 3193",
                direccion: "Cra. 50 #146 Sur-390",
                municipio: "Caldas, Antioquia"
            };

            $("[data-campos-ajustes]").replaceChildren(...Object.entries(datos.campos).map(([clave, campo]) => {
                const etiqueta = crear("label", { clase: "campo" });
                const entrada = crear("input", {
                    atributos: {
                        type: clave === "telefono" ? "tel" : "text",
                        name: clave,
                        maxlength: String(campo.max),
                        required: "",
                        placeholder: `Ej.: ${ejemplos[clave] || ""}`
                    }
                });
                entrada.value = datos.ajustes[clave] || "";
                entrada.addEventListener("input", vistaPreviaAjustes);
                etiqueta.append(crear("span", { texto: campo.etiqueta }), entrada);
                return etiqueta;
            }));
            vistaPreviaAjustes();
        } catch (err) {
            $("[data-campos-ajustes]").replaceChildren(crear("p", { clase: "vacio", texto: err.message }));
        }
    }
    cargadores.ajustes = cargarAjustes;

    formAjustes.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const boton = $("button[type=submit]", formAjustes);
        const ajustes = {};
        for (const clave of Object.keys(estado.camposAjustes)) ajustes[clave] = formAjustes.elements[clave].value;

        bloquear(boton, true);
        try {
            await api("/api/admin/ajustes", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ajustes })
            });
            notificar("Horario y contacto actualizados");
        } catch (err) {
            notificar(err.message, "error");
        } finally {
            bloquear(boton, false);
        }
    });


    // =====================================================================
    // HISTORIAL
    // =====================================================================

    async function cargarRegistro() {
        const cuerpo = $("[data-tabla-registro]");
        try {
            const { registro } = await api("/api/admin/registro");
            if (registro.length === 0) {
                const fila = crear("tr");
                fila.append(crear("td", { texto: "Todavía no hay cambios.", atributos: { colspan: "4" } }));
                cuerpo.replaceChildren(fila);
                return;
            }
            cuerpo.replaceChildren(...registro.map((cambio) => {
                const fila = crear("tr");
                fila.append(
                    crear("td", { texto: formatearFecha(cambio.fecha) }),
                    crear("td", { texto: cambio.correo }),
                    crear("td", { texto: cambio.accion }),
                    crear("td", { texto: cambio.detalle })
                );
                return fila;
            }));
        } catch (err) {
            const fila = crear("tr");
            fila.append(crear("td", { texto: err.message, atributos: { colspan: "4" } }));
            cuerpo.replaceChildren(fila);
        }
    }
    cargadores.registro = cargarRegistro;


    // =====================================================================
    // INICIO
    // =====================================================================

    (async function iniciar() {
        try {
            const { correo } = await api("/api/admin/yo");
            const usuario = $("[data-usuario]");
            usuario.textContent = correo;
            usuario.hidden = false;
        } catch (err) {
            if (err.message !== "Sesión vencida") mostrarErrorGeneral(err.message);
        }

        const inicial = location.hash.slice(1);
        abrirPestana(["avisos", "documentos", "ajustes", "registro"].includes(inicial) ? inicial : "avisos");
    })();
})();
