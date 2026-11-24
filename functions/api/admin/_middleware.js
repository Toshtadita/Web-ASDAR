// Protege TODO lo que está bajo /api/admin: primero se comprueba la sesión
// de Cloudflare Access y el origen de la petición; solo entonces se ejecuta
// la función pedida. El correo de quien inició sesión queda en data.usuario.
import { verificarAcceso } from "../../../lib/acceso.js";
import { manejarError, verificarOrigen } from "../../../lib/http.js";

export async function onRequest({ request, env, next, data }) {
    try {
        data.usuario = await verificarAcceso(request, env);
        verificarOrigen(request);
        return await next();
    } catch (err) {
        return manejarError(err);
    }
}
