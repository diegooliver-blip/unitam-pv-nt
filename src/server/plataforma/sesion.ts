import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";

/* LA SESIÓN DE LA COLABORADORA · login propio, sin Supabase (2026-10-07).
 *
 * Decisión de Diego: LOGIN OBLIGATORIO antes de exponer datos del ERP por el
 * servidor. Supabase no existe en este proyecto, así que el login es propio y
 * mínimo. Este módulo es PURO (sólo `node:crypto`): se prueba sin servidor en
 * `evals/datos/reglas-login.ts`. El almacén vive en `usuarios.ts`, las
 * funciones de servidor en `login.ts`, y quien lee la cookie en cada llamada es
 * `contexto.ts`.
 *
 *  · SECRETO: PIN de 6 dígitos o contraseña de ≥10 caracteres. Se guarda SÓLO
 *    su hash scrypt (N=2^14, r=8, p=1, sal de 16 bytes, 32 bytes de salida).
 *    Nunca en claro, nunca reversible.
 *  · COOKIE: `unitam_sesion=<payload base64url>.<HMAC-SHA256 base64url>`,
 *    firmada con `SESION_SECRETO` (≥32 caracteres). `HttpOnly; Secure;
 *    SameSite=Lax; Path=/`. Vida: un turno, 12 h, y la expiración va DENTRO
 *    de lo firmado, así que alargar `Max-Age` en el navegador no sirve.
 *  · BLOQUEO: 5 intentos fallidos seguidos por usuario Y por IP → 15 min de
 *    bloqueo. Un acierto limpia el contador del usuario y el de la IP.
 *
 * Lo que NO se hace, a propósito: leer o copiar contraseñas del ERP. En el NT,
 * `pvcatusuarios.password` se compara en claro (`spu_AutorizaDescuento_Sel`
 * :12, `where cve_usuario=@pUsuario and password=@pPassword`); copiarlas aquí
 * sería duplicar un secreto sin hash. La colaboradora tiene un PIN propio de la
 * plataforma, y su clave del ERP (`cve_usuario`) es sólo el nombre de usuario.
 */

export const NOMBRE_COOKIE = "unitam_sesion";
export const VIDA_DEL_TURNO_MS = 12 * 60 * 60 * 1000;
export const INTENTOS_ANTES_DE_BLOQUEO = 5;
export const BLOQUEO_MS = 15 * 60 * 1000;

export type RolDePlataforma = "colaboradora" | "supervisora" | "admin";
export const ROLES: readonly RolDePlataforma[] = ["colaboradora", "supervisora", "admin"];

/** Lo que guarda el almacén por usuario. Sin el secreto: sólo su hash. */
export type RegistroDeUsuario = {
  usuario: string;
  /** Clave de sucursal del ERP (p. ej. `PRUEBAS`). Ata la llave del ERP. */
  sucursal: string;
  rol: RolDePlataforma;
  /** `scrypt$<N>$<r>$<p>$<sal b64url>$<hash b64url>` */
  hash: string;
  activo: boolean;
  creado: string;
};

/** Lo que viaja firmado en la cookie. */
export type CargaDeSesion = {
  u: string;
  suc: string;
  rol: RolDePlataforma;
  /** Emitida y vence, en ms epoch. */
  iat: number;
  exp: number;
};

/* ── El nombre y el secreto ─────────────────────────────────────────────── */

export const PATRON_USUARIO = /^[a-z0-9._-]{3,32}$/;

export const normalizarUsuario = (u: string): string => u.trim().toLowerCase();

/** PIN de 6 dígitos exactos, o contraseña de 10 a 128 caracteres. */
export function secretoAceptable(s: string): boolean {
  if (/^\d{6}$/.test(s)) return true;
  return s.length >= 10 && s.length <= 128 && !/^\d+$/.test(s);
}

/* ── scrypt ─────────────────────────────────────────────────────────────── */

const N = 1 << 14;
const R = 8;
const P = 1;
const LARGO = 32;

const b64u = (b: Buffer): string => b.toString("base64url");

function derivar(secreto: string, sal: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((ok, mal) =>
    scryptCb(
      secreto.normalize("NFC"),
      sal,
      LARGO,
      { N: n, r, p, maxmem: 64 * 1024 * 1024 },
      (e, k) => (e ? mal(e) : ok(k)),
    ),
  );
}

export async function hashDeSecreto(secreto: string): Promise<string> {
  const sal = randomBytes(16);
  const k = await derivar(secreto, sal, N, R, P);
  return `scrypt$${N}$${R}$${P}$${b64u(sal)}$${b64u(k)}`;
}

/** Comparación en tiempo constante. Un hash mal formado nunca verifica. */
export async function verificarSecreto(secreto: string, hash: string): Promise<boolean> {
  const partes = hash.split("$");
  if (partes.length !== 6 || partes[0] !== "scrypt") return false;
  const [n, r, p] = partes.slice(1, 4).map(Number) as [number, number, number];
  if (![n, r, p].every((x) => Number.isInteger(x) && x > 0) || n > 1 << 17) return false;
  const sal = Buffer.from(partes[4]!, "base64url");
  const esperado = Buffer.from(partes[5]!, "base64url");
  if (sal.length < 16 || esperado.length !== LARGO) return false;
  const k = await derivar(secreto, sal, n, r, p);
  return timingSafeEqual(k, esperado);
}

/** Para gastar el mismo tiempo cuando el usuario no existe (no se delata
 *  quién existe por lo que tarda la respuesta). */
export const HASH_SEÑUELO = `scrypt$${N}$${R}$${P}$${b64u(Buffer.alloc(16, 7))}$${b64u(Buffer.alloc(LARGO, 1))}`;

/* ── La cookie firmada ──────────────────────────────────────────────────── */

export function secretoDeSesionValido(s: string | undefined): s is string {
  return typeof s === "string" && s.length >= 32;
}

const firma = (datos: string, secreto: string): string =>
  createHmac("sha256", secreto).update(datos).digest("base64url");

export function firmarSesion(c: CargaDeSesion, secreto: string): string {
  const datos = Buffer.from(JSON.stringify(c), "utf8").toString("base64url");
  return `${datos}.${firma(datos, secreto)}`;
}

export type LecturaDeSesion =
  | { ok: true; sesion: CargaDeSesion }
  | { ok: false; motivo: "ausente" | "alterada" | "vencida" | "malformada" };

export function leerSesion(
  valor: string | null | undefined,
  secreto: string,
  ahora = Date.now(),
): LecturaDeSesion {
  if (!valor) return { ok: false, motivo: "ausente" };
  const punto = valor.indexOf(".");
  if (punto < 1 || valor.length > 2048) return { ok: false, motivo: "malformada" };
  const datos = valor.slice(0, punto);
  const dada = Buffer.from(valor.slice(punto + 1), "base64url");
  const buena = Buffer.from(firma(datos, secreto), "base64url");
  if (dada.length !== buena.length || !timingSafeEqual(dada, buena)) {
    return { ok: false, motivo: "alterada" };
  }
  let c: CargaDeSesion;
  try {
    c = JSON.parse(Buffer.from(datos, "base64url").toString("utf8")) as CargaDeSesion;
  } catch {
    return { ok: false, motivo: "malformada" };
  }
  if (
    typeof c?.u !== "string" ||
    typeof c.suc !== "string" ||
    !ROLES.includes(c.rol) ||
    typeof c.exp !== "number" ||
    typeof c.iat !== "number"
  ) {
    return { ok: false, motivo: "malformada" };
  }
  if (c.exp <= ahora || c.iat > ahora + 60_000 || c.exp - c.iat > VIDA_DEL_TURNO_MS) {
    return { ok: false, motivo: "vencida" };
  }
  return { ok: true, sesion: c };
}

export function nuevaSesion(r: RegistroDeUsuario, ahora = Date.now()): CargaDeSesion {
  return { u: r.usuario, suc: r.sucursal, rol: r.rol, iat: ahora, exp: ahora + VIDA_DEL_TURNO_MS };
}

export function cabeceraDeCookie(valor: string, maxAgeS: number): string {
  return `${NOMBRE_COOKIE}=${valor}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeS}`;
}
export const cabeceraParaEntrar = (valor: string): string =>
  cabeceraDeCookie(valor, Math.floor(VIDA_DEL_TURNO_MS / 1000));
export const cabeceraParaSalir = (): string => cabeceraDeCookie("", 0);

export function cookieDe(cabeceraCookie: string | null | undefined): string | null {
  if (!cabeceraCookie) return null;
  for (const trozo of cabeceraCookie.split(";")) {
    const i = trozo.indexOf("=");
    if (i > 0 && trozo.slice(0, i).trim() === NOMBRE_COOKIE)
      return trozo.slice(i + 1).trim() || null;
  }
  return null;
}

/* ── El bloqueo ─────────────────────────────────────────────────────────── */

export type EstadoDeIntentos = { fallidos: number; bloqueadoHasta: number };

/** Dónde se cuentan los fallos. En memoria para pruebas y desarrollo; en
 *  producción, Blob privado (`usuarios.ts`) para que cruce instancias. */
export interface AlmacenDeIntentos {
  leer(clave: string): Promise<EstadoDeIntentos | null>;
  escribir(clave: string, e: EstadoDeIntentos): Promise<void>;
  borrar(clave: string): Promise<void>;
}

export class IntentosEnMemoria implements AlmacenDeIntentos {
  private m = new Map<string, EstadoDeIntentos>();
  async leer(c: string) {
    return this.m.get(c) ?? null;
  }
  async escribir(c: string, e: EstadoDeIntentos) {
    if (this.m.size > 10_000) this.m.clear();
    this.m.set(c, e);
  }
  async borrar(c: string) {
    this.m.delete(c);
  }
}

export const clavesDeIntento = (usuario: string, ip: string): string[] => [
  `u:${normalizarUsuario(usuario)}`,
  `ip:${ip}`,
];

/** ¿Alguna de las claves está bloqueada? Devuelve ms restantes (0 = libre). */
export async function bloqueoVigente(
  a: AlmacenDeIntentos,
  claves: string[],
  ahora = Date.now(),
): Promise<number> {
  let resta = 0;
  for (const c of claves) {
    const e = await a.leer(c);
    if (e && e.bloqueadoHasta > ahora) resta = Math.max(resta, e.bloqueadoHasta - ahora);
  }
  return resta;
}

export async function registrarFallo(
  a: AlmacenDeIntentos,
  claves: string[],
  ahora = Date.now(),
): Promise<void> {
  for (const c of claves) {
    const previo = await a.leer(c);
    /* Un bloqueo ya vencido reinicia la cuenta. */
    const base = previo && previo.bloqueadoHasta && previo.bloqueadoHasta <= ahora ? null : previo;
    const fallidos = (base?.fallidos ?? 0) + 1;
    await a.escribir(c, {
      fallidos,
      bloqueadoHasta: fallidos >= INTENTOS_ANTES_DE_BLOQUEO ? ahora + BLOQUEO_MS : 0,
    });
  }
}

export async function registrarAcierto(a: AlmacenDeIntentos, claves: string[]): Promise<void> {
  for (const c of claves) await a.borrar(c);
}
