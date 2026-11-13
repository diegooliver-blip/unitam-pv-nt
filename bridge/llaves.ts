import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  watch,
  writeFileSync,
  type FSWatcher,
} from "node:fs";
import { basename, dirname, join } from "node:path";

/* API KEYS DEL BRIDGE (api/v1) · contrato en docs/erp/api-v1-contrato.md.
 *
 * Formato del secreto:  unt_<entorno>_<id: 12 car. base32>_<32 bytes en base62>
 * El secreto completo se entrega UNA sola vez (emitir/rotar). En disco sólo vive
 * HMAC-SHA256(ERP_BRIDGE_PEPPER, parte secreta). El almacén es un JSON FUERA del
 * repo (ERP_BRIDGE_LLAVES; por omisión %ProgramData%\unitam-bridge\llaves.json)
 * y se recarga en caliente: fs.watch invalida y, además, cada verificación
 * compara el mtime (por si el watch no dispara en esa carpeta).
 *
 * Nada de este módulo imprime secretos, hashes ni el pepper.
 */

export type Scope =
  | "salud:leer"
  | "clientes:buscar"
  | "clientes:leer"
  | "clientes:historial"
  | "listas:leer"
  | "precios:leer"
  | "catalogo:leer"
  | "existencias:leer"
  | "posiciones:leer"
  | "logotipos:leer"
  | "logotipos:imagen"
  | "sucursales:leer"
  | "hilos:leer"
  | "flete:autorizar"
  /** /erp/ventas-resumen y /erp/ventas-por-modelo: el informe de negocio, no la tablet. */
  | "ventas:leer";

export const SCOPES: readonly Scope[] = [
  "salud:leer",
  "clientes:buscar",
  "clientes:leer",
  "clientes:historial",
  "listas:leer",
  "precios:leer",
  "catalogo:leer",
  "existencias:leer",
  "posiciones:leer",
  "logotipos:leer",
  "logotipos:imagen",
  "sucursales:leer",
  "hilos:leer",
  "flete:autorizar",
  "ventas:leer",
];

export type RegistroDeLlave = {
  id: string;
  nombre: string;
  scopes: Scope[];
  sucursales: string[]; // [] = todas
  creada: string;
  expira: string;
  revocada: boolean;
  rpm: number;
};

/** Lo que se guarda en disco. `hash` nunca sale de este módulo. */
type RegistroAlmacenado = RegistroDeLlave & { hash: string; ultimoUso: string | null };
type Almacen = { version: 1; llaves: RegistroAlmacenado[] };

export type LlaveListada = Omit<RegistroAlmacenado, "hash">;

const DIA_MS = 24 * 60 * 60 * 1000;
export const GRACIA_ROTACION_DIAS = 7;
const BASE32 = "abcdefghijklmnopqrstuvwxyz234567";
const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const FORMATO = /^unt_([a-z0-9]{2,12})_([a-z2-7]{12})_([0-9A-Za-z]{20,64})$/;
/** Intervalo mínimo entre escrituras de `ultimoUso` por llave. */
const ULTIMO_USO_CADA_MS = 60_000;
/** Respaldo del watcher: como mucho un stat del almacén por segundo. */
const REVISAR_MTIME_CADA_MS = 1_000;

/* ── Configuración ─────────────────────────────────────────────────────────── */

export function rutaDelAlmacen(): string {
  const propia = process.env["ERP_BRIDGE_LLAVES"]?.trim();
  if (propia) return propia;
  const base =
    process.env["ProgramData"]?.trim() || process.env["PROGRAMDATA"]?.trim() || "C:\\ProgramData";
  return join(base, "unitam-bridge", "llaves.json");
}

function entorno(): string {
  const e = (process.env["ERP_BRIDGE_ENTORNO"] ?? "prod").trim().toLowerCase();
  if (!/^[a-z0-9]{2,12}$/.test(e))
    throw new Error("ERP_BRIDGE_ENTORNO inválido (a-z0-9, 2 a 12 caracteres).");
  return e;
}

function pepper(): string | null {
  const p = process.env["ERP_BRIDGE_PEPPER"];
  return p && p.length >= 16 ? p : null;
}

function hmac(clave: string, secreto: string): Buffer {
  return createHmac("sha256", clave).update(secreto, "utf8").digest();
}

/* ── Codificación ──────────────────────────────────────────────────────────── */

function base32(bytes: Buffer, largo: number): string {
  let bits = 0;
  let valor = 0;
  let salida = "";
  for (const b of bytes) {
    valor = (valor << 8) | b;
    bits += 8;
    while (bits >= 5 && salida.length < largo) {
      salida += BASE32[(valor >>> (bits - 5)) & 31];
      bits -= 5;
    }
    valor &= (1 << bits) - 1;
  }
  return salida;
}

function base62(bytes: Buffer): string {
  let n = BigInt("0x" + bytes.toString("hex"));
  let salida = "";
  while (n > 0n) {
    salida = BASE62[Number(n % 62n)] + salida;
    n /= 62n;
  }
  return salida.padStart(43, "0");
}

/* ── Almacén con recarga en caliente ───────────────────────────────────────── */

type Cache = {
  ruta: string;
  mtimeMs: number;
  revisado: number;
  almacen: Almacen;
  sucio: boolean;
  watcher: FSWatcher | null;
};
let cache: Cache | null = null;
const ultimaEscrituraDeUso = new Map<string, number>();

function leerDeDisco(ruta: string): Almacen {
  if (!existsSync(ruta)) return { version: 1, llaves: [] };
  const crudo = JSON.parse(readFileSync(ruta, "utf8")) as Partial<Almacen>;
  return { version: 1, llaves: Array.isArray(crudo.llaves) ? crudo.llaves : [] };
}

function mtime(ruta: string): number {
  try {
    return statSync(ruta).mtimeMs;
  } catch {
    return -1;
  }
}

/** Ruta real (resuelve nombres cortos 8.3 como SISTEM~1, que hacen fallar fs.watch en Windows). */
function rutaReal(ruta: string): string {
  try {
    return realpathSync.native(ruta);
  } catch {
    return ruta;
  }
}

/** Vigila la carpeta del almacén. Si fs.watch falla, queda el respaldo por mtime; nunca tumba el proceso. */
function vigilar(ruta: string): FSWatcher | null {
  try {
    const carpeta = rutaReal(dirname(ruta));
    if (!existsSync(carpeta)) return null;
    const archivo = basename(ruta).toLowerCase();
    const w = watch(carpeta, { persistent: false }, (_evento, nombre) => {
      try {
        if (cache && (!nombre || String(nombre).toLowerCase() === archivo)) cache.sucio = true;
      } catch {
        // nada: el respaldo por mtime cubre
      }
    });
    w.on("error", () => {
      try {
        w.close();
      } catch {
        // ya cerrado
      }
      if (cache && cache.watcher === w) cache.watcher = null;
    });
    return w;
  } catch {
    return null;
  }
}

function almacen(): Almacen {
  const ruta = rutaDelAlmacen();
  if (cache && cache.ruta !== ruta) {
    cache.watcher?.close();
    cache = null;
  }
  const ahora = Date.now();
  if (cache && !cache.sucio && ahora - cache.revisado < REVISAR_MTIME_CADA_MS) return cache.almacen;
  const m = mtime(ruta);
  if (cache && !cache.sucio && cache.mtimeMs === m) {
    cache.revisado = ahora;
    return cache.almacen;
  }
  let datos: Almacen;
  try {
    datos = leerDeDisco(ruta);
  } catch {
    // Archivo a medio escribir o corrupto: se conserva lo último bueno.
    if (cache) return cache.almacen;
    datos = { version: 1, llaves: [] };
  }
  const watcher = cache?.watcher ?? vigilar(ruta);
  cache = { ruta, mtimeMs: m, revisado: ahora, almacen: datos, sucio: false, watcher };
  return cache.almacen;
}

function guardar(datos: Almacen): void {
  const ruta = rutaDelAlmacen();
  mkdirSync(dirname(ruta), { recursive: true });
  const temporal = `${ruta}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(temporal, JSON.stringify(datos, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
  renameSync(temporal, ruta);
  if (cache && cache.ruta === ruta) {
    cache.almacen = datos;
    cache.mtimeMs = mtime(ruta);
    cache.revisado = Date.now();
    cache.sucio = false;
  }
}

/** Lee fresco del disco, aplica el cambio y guarda (evita pisar cambios de otro proceso). */
function modificar<T>(cambio: (datos: Almacen) => T): T {
  const datos = leerDeDisco(rutaDelAlmacen());
  const r = cambio(datos);
  guardar(datos);
  return r;
}

function publico(r: RegistroAlmacenado): RegistroDeLlave {
  return {
    id: r.id,
    nombre: r.nombre,
    scopes: [...r.scopes],
    sucursales: [...r.sucursales],
    creada: r.creada,
    expira: r.expira,
    revocada: r.revocada,
    rpm: r.rpm,
  };
}

/* ── API ───────────────────────────────────────────────────────────────────── */

export type SolicitudDeLlave = {
  nombre: string;
  scopes: Scope[];
  sucursales?: string[] | undefined;
  dias?: number | undefined;
  rpm?: number | undefined;
};

function nuevaLlave(s: SolicitudDeLlave, ahora: number, usadas: Set<string>) {
  const clave = pepper();
  if (!clave) throw new Error("Falta ERP_BRIDGE_PEPPER (mínimo 16 caracteres).");
  const nombre = s.nombre?.trim();
  if (!nombre) throw new Error("La llave necesita nombre.");
  if (!s.scopes?.length) throw new Error("La llave necesita al menos un scope.");
  const malos = s.scopes.filter((x) => !SCOPES.includes(x));
  if (malos.length) throw new Error(`Scopes desconocidos: ${malos.join(", ")}`);
  const dias = s.dias ?? 90;
  const rpm = s.rpm ?? 120;
  if (!Number.isFinite(dias) || dias <= 0 || dias > 3650)
    throw new Error("dias fuera de rango (1 a 3650).");
  if (!Number.isInteger(rpm) || rpm <= 0 || rpm > 100_000) throw new Error("rpm fuera de rango.");

  let id = base32(randomBytes(8), 12);
  while (usadas.has(id)) id = base32(randomBytes(8), 12);
  const parteSecreta = base62(randomBytes(32));
  const secreto = `unt_${entorno()}_${id}_${parteSecreta}`;
  const registro: RegistroAlmacenado = {
    id,
    nombre,
    hash: hmac(clave, parteSecreta).toString("hex"),
    scopes: [...new Set(s.scopes)],
    sucursales: [
      ...new Set((s.sucursales ?? []).map((x) => x.trim().toUpperCase()).filter(Boolean)),
    ],
    creada: new Date(ahora).toISOString(),
    expira: new Date(ahora + dias * DIA_MS).toISOString(),
    revocada: false,
    rpm,
    ultimoUso: null,
  };
  return { registro, secreto };
}

/** Emite una llave. El `secreto` se devuelve esta única vez; no se puede recuperar después. */
export function emitirLlave(s: SolicitudDeLlave): { registro: RegistroDeLlave; secreto: string } {
  return modificar((datos) => {
    const { registro, secreto } = nuevaLlave(s, Date.now(), new Set(datos.llaves.map((l) => l.id)));
    datos.llaves.push(registro);
    return { registro: publico(registro), secreto };
  });
}

export function revocarLlave(id: string): boolean {
  return modificar((datos) => {
    const l = datos.llaves.find((x) => x.id === id);
    if (!l) return false;
    l.revocada = true;
    return true;
  });
}

/** Emite una llave nueva con los mismos permisos; la vieja sigue viva 7 días (o menos si ya vencía antes). */
export function rotarLlave(id: string): {
  registro: RegistroDeLlave;
  secreto: string;
  viejaExpira: string;
} {
  return modificar((datos) => {
    const vieja = datos.llaves.find((x) => x.id === id);
    if (!vieja) throw new Error(`No existe la llave ${id}.`);
    if (vieja.revocada) throw new Error(`La llave ${id} está revocada; emite una nueva.`);
    const ahora = Date.now();
    const duracion = Date.parse(vieja.expira) - Date.parse(vieja.creada);
    const dias = Math.max(1, Math.round(duracion / DIA_MS)) || 90;
    const { registro, secreto } = nuevaLlave(
      {
        nombre: vieja.nombre,
        scopes: vieja.scopes,
        sucursales: vieja.sucursales,
        dias,
        rpm: vieja.rpm,
      },
      ahora,
      new Set(datos.llaves.map((l) => l.id)),
    );
    const gracia = ahora + GRACIA_ROTACION_DIAS * DIA_MS;
    if (Date.parse(vieja.expira) > gracia) vieja.expira = new Date(gracia).toISOString();
    datos.llaves.push(registro);
    return { registro: publico(registro), secreto, viejaExpira: vieja.expira };
  });
}

/** Lista las llaves sin hashes. */
export function listarLlaves(): LlaveListada[] {
  return almacen().llaves.map(({ hash: _hash, ...resto }) => ({
    ...resto,
    scopes: [...resto.scopes],
    sucursales: [...resto.sucursales],
  }));
}

/** Saca el token de `Authorization: Bearer x` o de `X-Api-Key: x` (el primero gana). */
export function extraerLlave(
  cabeceras: Record<string, string | string[] | undefined>,
): string | undefined {
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const auth = uno(cabeceras["authorization"] ?? cabeceras["Authorization"]);
  if (auth?.trim()) return auth;
  const api = uno(cabeceras["x-api-key"] ?? cabeceras["X-Api-Key"]);
  return api?.trim() ? api : undefined;
}

const HASH_FALSO = Buffer.alloc(32, 0);

/**
 * Verifica una llave. Acepta `Bearer <token>` (valor de Authorization) o el token
 * a secas (valor de X-Api-Key). Devuelve null si falta, está mal formada, no
 * existe, no coincide, está revocada o vencida — sin distinguir el motivo.
 */
export function verificarLlave(cabecera: string | undefined): RegistroDeLlave | null {
  if (!cabecera) return null;
  const token = cabecera
    .trim()
    .replace(/^bearer\s+/i, "")
    .trim();
  const m = FORMATO.exec(token);
  const clave = pepper();
  if (!m || !clave) return null;
  const [, ent, id, parteSecreta] = m as unknown as [string, string, string, string];

  let registro: RegistroAlmacenado | undefined;
  try {
    registro = almacen().llaves.find((l) => l.id === id);
  } catch {
    registro = undefined;
  }
  // Siempre se calcula y compara un HMAC, exista o no el id: tiempo constante.
  const calculado = hmac(clave, parteSecreta);
  let esperado = HASH_FALSO;
  if (registro && /^[0-9a-f]{64}$/.test(registro.hash))
    esperado = Buffer.from(registro.hash, "hex");
  const coincide = timingSafeEqual(calculado, esperado);
  if (!registro || !coincide || esperado === HASH_FALSO) return null;
  if (ent !== entorno()) return null;
  const ahora = Date.now();
  if (registro.revocada || !(Date.parse(registro.expira) > ahora)) return null;

  anotarUso(registro, ahora);
  return publico(registro);
}

function anotarUso(registro: RegistroAlmacenado, ahora: number): void {
  registro.ultimoUso = new Date(ahora).toISOString();
  const previa = ultimaEscrituraDeUso.get(registro.id) ?? 0;
  if (ahora - previa < ULTIMO_USO_CADA_MS) return;
  ultimaEscrituraDeUso.set(registro.id, ahora);
  try {
    modificar((datos) => {
      const l = datos.llaves.find((x) => x.id === registro.id);
      if (l) l.ultimoUso = registro.ultimoUso;
    });
  } catch {
    // Anotar el uso es de mejor esfuerzo; nunca tumba una petición.
  }
}

/** Sólo para pruebas: olvida la caché y cierra el watcher. */
export function reiniciarCacheDeLlaves(): void {
  cache?.watcher?.close();
  cache = null;
  ultimaEscrituraDeUso.clear();
}
