// Pruebas de la validación del inicio de sesión (Cloudflare Access).
// Se crea una llave RSA de prueba, se firman tokens y se comprueba que
// solo los válidos pasen. Ejecutar con: npm test
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { verificarAcceso, reiniciarCacheDeLlaves, ErrorDeAcceso } from "../lib/acceso.js";

const EQUIPO = "https://asdar.cloudflareaccess.com";
const AUD = "aud-de-prueba-123";
const ENV = { ACCESS_TEAM_DOMAIN: EQUIPO, ACCESS_AUD: AUD };

const par = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"]
);
const jwkPublica = { ...(await crypto.subtle.exportKey("jwk", par.publicKey)), kid: "llave-1", alg: "RS256", use: "sig" };

let pedidos = 0;
function pedirLlaves(llaves = [jwkPublica]) {
    return async (url) => {
        pedidos++;
        assert.equal(url, `${EQUIPO}/cdn-cgi/access/certs`);
        return new Response(JSON.stringify({ keys: llaves }), { status: 200 });
    };
}

const b64 = (obj) => Buffer.from(typeof obj === "string" ? obj : JSON.stringify(obj)).toString("base64url");

async function firmar(contenido, cabecera = { alg: "RS256", kid: "llave-1", typ: "JWT" }, llave = par.privateKey) {
    const datos = `${b64(cabecera)}.${b64(contenido)}`;
    const firma = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", llave, new TextEncoder().encode(datos));
    return `${datos}.${Buffer.from(firma).toString("base64url")}`;
}

const ahora = () => Math.floor(Date.now() / 1000);
const contenidoValido = (extra = {}) => ({
    iss: EQUIPO, aud: [AUD], email: "Junta@ASDAR.com", exp: ahora() + 600, nbf: ahora() - 10, ...extra
});

function peticion(token, url = "https://www.acueducto-asdar.com/api/admin/yo") {
    const headers = token ? { "Cf-Access-Jwt-Assertion": token } : {};
    return new Request(url, { headers });
}

async function rechaza(promesa, texto) {
    await assert.rejects(promesa, (err) => err instanceof ErrorDeAcceso && (!texto || err.message.includes(texto)));
}

beforeEach(() => {
    reiniciarCacheDeLlaves();
    pedidos = 0;
});

test("acepta un token válido y devuelve el correo en minúsculas", async () => {
    const token = await firmar(contenidoValido());
    const usuario = await verificarAcceso(peticion(token), ENV, pedirLlaves());
    assert.deepEqual(usuario, { correo: "junta@asdar.com" });
});

test("rechaza si no hay token", async () => {
    await rechaza(verificarAcceso(peticion(null), ENV, pedirLlaves()), "Falta iniciar sesión");
});

test("rechaza si falta la configuración", async () => {
    const token = await firmar(contenidoValido());
    await rechaza(verificarAcceso(peticion(token), {}, pedirLlaves()), "no está configurado");
});

test("rechaza un token de otra aplicación (aud)", async () => {
    const token = await firmar(contenidoValido({ aud: ["otra-app"] }));
    await rechaza(verificarAcceso(peticion(token), ENV, pedirLlaves()), "otra aplicación");
});

test("rechaza un token de otro equipo (iss)", async () => {
    const token = await firmar(contenidoValido({ iss: "https://malo.cloudflareaccess.com" }));
    await rechaza(verificarAcceso(peticion(token), ENV, pedirLlaves()), "no viene de nuestro Access");
});

test("rechaza un token vencido", async () => {
    const token = await firmar(contenidoValido({ exp: ahora() - 3600 }));
    await rechaza(verificarAcceso(peticion(token), ENV, pedirLlaves()), "venció");
});

test("rechaza un token que todavía no es válido (nbf)", async () => {
    const token = await firmar(contenidoValido({ nbf: ahora() + 3600 }));
    await rechaza(verificarAcceso(peticion(token), ENV, pedirLlaves()), "todavía no válido");
});

test("rechaza el truco de alg: none", async () => {
    const token = `${b64({ alg: "none", kid: "llave-1" })}.${b64(contenidoValido())}.`;
    await rechaza(verificarAcceso(peticion(token), ENV, pedirLlaves()), "Algoritmo");
});

test("rechaza un token modificado después de firmado", async () => {
    const token = await firmar(contenidoValido());
    const [cab, , firma] = token.split(".");
    const alterado = `${cab}.${b64(contenidoValido({ email: "intruso@malo.com" }))}.${firma}`;
    await rechaza(verificarAcceso(peticion(alterado), ENV, pedirLlaves()), "Firma");
});

test("rechaza un token firmado con otra llave", async () => {
    const otra = await crypto.subtle.generateKey(
        { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
        true, ["sign", "verify"]
    );
    const token = await firmar(contenidoValido(), undefined, otra.privateKey);
    await rechaza(verificarAcceso(peticion(token), ENV, pedirLlaves()), "Firma");
});

test("vuelve a pedir las llaves cuando Access las rota", async () => {
    const token = await firmar(contenidoValido(), { alg: "RS256", kid: "llave-nueva" });
    let llaves = [jwkPublica];
    const pedir = async () => {
        pedidos++;
        return new Response(JSON.stringify({ keys: llaves }), { status: 200 });
    };
    // Primera vez: la llave no existe todavía.
    await rechaza(verificarAcceso(peticion(token), ENV, pedir), "desconocida");
    // Access rotó: ahora publica la llave nueva.
    llaves = [{ ...jwkPublica, kid: "llave-nueva" }];
    const usuario = await verificarAcceso(peticion(token), ENV, pedir);
    assert.equal(usuario.correo, "junta@asdar.com");
});

test("guarda las llaves en caché (no las pide en cada petición)", async () => {
    const token = await firmar(contenidoValido());
    const pedir = pedirLlaves();
    await verificarAcceso(peticion(token), ENV, pedir);
    await verificarAcceso(peticion(token), ENV, pedir);
    assert.equal(pedidos, 1);
});

test("respeta la lista ADMIN_CORREOS", async () => {
    const token = await firmar(contenidoValido({ email: "vecino@gmail.com" }));
    const env = { ...ENV, ADMIN_CORREOS: "junta@asdar.com, tesorera@asdar.com" };
    await rechaza(verificarAcceso(peticion(token), env, pedirLlaves()), "no tiene permiso");
});

test("el modo de desarrollo solo funciona en localhost", async () => {
    const env = { ...ENV, MODO_DESARROLLO: "si" };
    const local = await verificarAcceso(peticion(null, "http://localhost:8788/api/admin/yo"), env, pedirLlaves());
    assert.equal(local.correo, "desarrollo@localhost");
    // En el dominio real el modo de desarrollo no abre la puerta.
    await rechaza(verificarAcceso(peticion(null), env, pedirLlaves()), "Falta iniciar sesión");
});
