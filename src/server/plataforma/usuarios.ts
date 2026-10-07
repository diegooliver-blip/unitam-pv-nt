import { createHash } from "node:crypto";

import {
  IntentosEnMemoria,
  normalizarUsuario,
  ROLES,
  type AlmacenDeIntentos,
  type EstadoDeIntentos,
  type RegistroDeUsuario,
} from "./sesion";

/* EL ALMACÉN DE USUARIOS DE LA PLATAFORMA · Vercel Blob privado.
 *
 * Por qué Blob y no una variable de entorno con el JSON: dar de alta a una
 * colaboradora con la variable obliga a editar Vercel y REDESPLEGAR; con Blob
 * es `npm run usuarios -- crear …` y entra al momento. El store privado ya
 * existe (el relevo del QR, `src/lib/relay-logo.ts`) y su token
 * (`BLOB_READ_WRITE_TOKEN`) sólo vive en el servidor. Cada registro guarda el
 * HASH scrypt, nunca el PIN.
 *
 *   plataforma/usuarios/<usuario>.json   → RegistroDeUsuario
 *   plataforma/intentos/<sha256(clave)>.json → EstadoDeIntentos (bloqueo; la
 *       IP va hasheada para no dejar IPs legibles en el store)
 *
 * Respaldo declarado: `PLATAFORMA_USUARIOS` (arreglo JSON de
 * RegistroDeUsuario, hashes incluidos) para desarrollo y pruebas sin Blob. Si
 * existe, se consulta primero. Sin Blob, los intentos se cuentan en memoria
 * del proceso (no cruzan instancias: aceptable sólo en desarrollo).
 */

const PREFIJO_USUARIOS = "plataforma/usuarios/";
const PREFIJO_INTENTOS = "plataforma/intentos/";

const hayBlob = (): boolean => Boolean(process.env["BLOB_READ_WRITE_TOKEN"]?.trim());

export function esRegistroValido(x: unknown): x is RegistroDeUsuario {
  const r = x as RegistroDeUsuario;
  return (
    !!r &&
    typeof r.usuario === "string" &&
    typeof r.sucursal === "string" &&
    r.sucursal.length > 0 &&
    ROLES.includes(r.rol) &&
    typeof r.hash === "string" &&
    r.hash.startsWith("scrypt$") &&
    typeof r.activo === "boolean"
  );
}

function deEntorno(usuario: string): RegistroDeUsuario | null {
  const crudo = process.env["PLATAFORMA_USUARIOS"]?.trim();
  if (!crudo) return null;
  try {
    const lista = JSON.parse(crudo) as unknown;
    if (!Array.isArray(lista)) return null;
    const r = lista.find((x) => esRegistroValido(x) && x.usuario === usuario);
    return r ?? null;
  } catch {
    console.error("[login] PLATAFORMA_USUARIOS no es un JSON válido; se ignora.");
    return null;
  }
}

async function leerJsonDeBlob(ruta: string): Promise<unknown> {
  const { get } = await import("@vercel/blob");
  const r = await get(ruta, { access: "private", useCache: false }).catch(() => null);
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  return JSON.parse(await new Response(r.stream).text()) as unknown;
}

async function escribirJsonEnBlob(ruta: string, datos: unknown): Promise<void> {
  const { put } = await import("@vercel/blob");
  await put(ruta, JSON.stringify(datos), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
  });
}

export async function buscarUsuario(usuarioCrudo: string): Promise<RegistroDeUsuario | null> {
  const usuario = normalizarUsuario(usuarioCrudo);
  const env = deEntorno(usuario);
  if (env) return env;
  if (!hayBlob()) return null;
  const r = await leerJsonDeBlob(`${PREFIJO_USUARIOS}${usuario}.json`);
  return esRegistroValido(r) ? r : null;
}

/** Sólo la CLI (`scripts/usuarios.ts`) escribe usuarios. */
export async function guardarUsuario(r: RegistroDeUsuario): Promise<void> {
  if (!hayBlob()) throw new Error("Sin BLOB_READ_WRITE_TOKEN no hay dónde guardar el usuario.");
  await escribirJsonEnBlob(`${PREFIJO_USUARIOS}${r.usuario}.json`, r);
}

export async function listarUsuarios(): Promise<string[]> {
  if (!hayBlob()) return [];
  const { list } = await import("@vercel/blob");
  const { blobs } = await list({ prefix: PREFIJO_USUARIOS, limit: 1000 });
  return blobs.map((b) => b.pathname.slice(PREFIJO_USUARIOS.length).replace(/\.json$/, ""));
}

/* ── Intentos ───────────────────────────────────────────────────────────── */

const rutaDeIntento = (clave: string): string =>
  `${PREFIJO_INTENTOS}${createHash("sha256").update(clave).digest("hex").slice(0, 40)}.json`;

class IntentosEnBlob implements AlmacenDeIntentos {
  async leer(c: string): Promise<EstadoDeIntentos | null> {
    const r = (await leerJsonDeBlob(rutaDeIntento(c)).catch(() => null)) as EstadoDeIntentos | null;
    return r && typeof r.fallidos === "number" ? r : null;
  }
  async escribir(c: string, e: EstadoDeIntentos): Promise<void> {
    await escribirJsonEnBlob(rutaDeIntento(c), e);
  }
  async borrar(c: string): Promise<void> {
    const { del } = await import("@vercel/blob");
    await del(rutaDeIntento(c)).catch(() => undefined);
  }
}

let intentos: AlmacenDeIntentos | null = null;
export function almacenDeIntentos(): AlmacenDeIntentos {
  if (!intentos) intentos = hayBlob() ? new IntentosEnBlob() : new IntentosEnMemoria();
  return intentos;
}
