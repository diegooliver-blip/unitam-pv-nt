/* EL ALMACÉN DE LAS CARACTERÍSTICAS PUBLICADAS (v44 P7).
 *
 * Dónde vive lo que se publica en /interno/caracteristicas, en este orden:
 *
 *  1. REDIS (Upstash, `KV_REST_API_*`): el mismo almacén compartido del relevo
 *     del QR, el buzón al PV y el puente (`plataforma/redis.ts`). Sin Supabase
 *     (orden de Diego, 16-oct). Claves:
 *       caracpren:version    INCR → versión global de cada publicación
 *       caracpren:vigentes   HASH id → JSON de la última versión (sin TTL)
 *       caracpren:historial  LIST, LPUSH del renglón, LTRIM a 2000
 *  2. DISCO, fuera de Vercel (IIS, `npm run dev`): un JSON en
 *     `CARACTERISTICAS_DIR` (por omisión `<cwd>/.datos-servidor/`), escrito a
 *     un temporal y renombrado; las escrituras de la instancia van en fila.
 *  3. MEMORIA de la instancia: Vercel sin Redis. Se pierde al reciclar y lo
 *     dice (`aviso`). Nunca en silencio.
 *
 * Sólo servidor: se importa dinámicamente desde las funciones. */
import {
  aplicarPublicacion,
  estadoVacio,
  LIMITES_DE_CARACTERISTICA,
  type AccionDePublicacion,
  type CaracteristicaPublicada,
  type EstadoDelAlmacen,
  type RegistroDeHistorial,
} from "@/lib/avisos-prenda/publicadas";
import type { Caracteristica } from "@/lib/avisos-prenda/motor";
import { clienteRedis, conTope, credencialesRedis } from "@/server/plataforma/redis";

export type TipoDeAlmacen = "redis" | "disco" | "memoria";

const K_VERSION = "caracpren:version";
const K_VIGENTES = "caracpren:vigentes";
const K_HISTORIAL = "caracpren:historial";

const enVercel = () => typeof process !== "undefined" && Boolean(process.env?.["VERCEL"]);

export function tipoDeAlmacen(): TipoDeAlmacen {
  if (credencialesRedis()) return "redis";
  return enVercel() ? "memoria" : "disco";
}

export function avisoDelAlmacen(t: TipoDeAlmacen): string | null {
  return t === "memoria"
    ? "Sin Redis (KV_REST_API_URL/TOKEN) en Vercel: lo publicado vive en la memoria de esta instancia y se pierde al reciclarla."
    : null;
}

/* ── MEMORIA Y DISCO (mismo estado completo) ────────────────────────────── */

let enMemoria: EstadoDelAlmacen = estadoVacio();
let fila: Promise<unknown> = Promise.resolve();

async function rutaDelArchivo(): Promise<string> {
  const path = await import("node:path");
  const dir =
    process.env["CARACTERISTICAS_DIR"]?.trim() || path.join(process.cwd(), ".datos-servidor");
  return path.join(dir, "caracteristicas-de-prenda.json");
}

async function leerDisco(): Promise<EstadoDelAlmacen> {
  const fs = await import("node:fs/promises");
  try {
    const j = JSON.parse(await fs.readFile(await rutaDelArchivo(), "utf8")) as EstadoDelAlmacen;
    return j && typeof j.version === "number" && j.vigentes && Array.isArray(j.historial)
      ? j
      : estadoVacio();
  } catch (e) {
    if ((e as NodeJS.ErrnoException)?.code === "ENOENT") return estadoVacio();
    throw e;
  }
}

async function escribirDisco(s: EstadoDelAlmacen): Promise<void> {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const ruta = await rutaDelArchivo();
  await fs.mkdir(path.dirname(ruta), { recursive: true });
  const tmp = `${ruta}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(s), "utf8");
  await fs.rename(tmp, ruta);
}

async function leerLocal(t: "disco" | "memoria"): Promise<EstadoDelAlmacen> {
  return t === "disco" ? leerDisco() : enMemoria;
}

/** Aplica varias publicaciones en fila (una escritura por lote). */
function publicarLocal(
  t: "disco" | "memoria",
  lote: readonly Caracteristica[],
  publicadoPor: string,
  accion: AccionDePublicacion,
): Promise<RegistroDeHistorial[]> {
  const trabajo = fila.then(async () => {
    let s = await leerLocal(t);
    const registros: RegistroDeHistorial[] = [];
    const publicadoEn = new Date().toISOString();
    for (const c of lote) {
      const r = aplicarPublicacion(s, c, { publicadoPor, publicadoEn }, accion);
      s = r.estado;
      registros.push(r.registro);
    }
    if (t === "disco") await escribirDisco(s);
    else enMemoria = s;
    return registros;
  });
  fila = trabajo.catch(() => undefined);
  return trabajo;
}

/* ── REDIS ──────────────────────────────────────────────────────────────── */

const parsear = <T>(s: unknown): T | null => {
  if (typeof s !== "string") return (s as T) ?? null;
  try {
    return JSON.parse(s) as T;
  } catch {
    return null;
  }
};

/** `hgetall` con `automaticDeserialization:false` puede dar lista plana. */
function valoresDelHash(h: unknown): unknown[] {
  if (!h) return [];
  if (Array.isArray(h)) return h.filter((_, i) => i % 2 === 1);
  return Object.values(h as Record<string, unknown>);
}

async function publicarRedis(
  lote: readonly Caracteristica[],
  publicadoPor: string,
  accion: AccionDePublicacion,
): Promise<RegistroDeHistorial[]> {
  const r = await clienteRedis(credencialesRedis()!);
  const registros: RegistroDeHistorial[] = [];
  for (const c of lote) {
    const version = Number(await conTope(r.incr(K_VERSION), "incr"));
    /* `aplicarPublicacion` sobre un estado de una sola versión previa: misma
     * forma que disco y memoria, con la versión que dio INCR. */
    const { registro } = aplicarPublicacion(
      { version: version - 1, vigentes: {}, historial: [] },
      c,
      { publicadoPor, publicadoEn: new Date().toISOString() },
      accion,
    );
    /* Si otra publicación del mismo id ya dejó una versión mayor, no se pisa. */
    const previa = parsear<CaracteristicaPublicada>(
      await conTope(r.hget(K_VIGENTES, c.id), "hget"),
    );
    if (!previa || previa.version < version)
      await conTope(
        r.hset(K_VIGENTES, { [c.id]: JSON.stringify(registro.caracteristica) }),
        "hset",
      );
    await conTope(r.lpush(K_HISTORIAL, JSON.stringify(registro)), "lpush");
    registros.push(registro);
  }
  await conTope(r.ltrim(K_HISTORIAL, 0, LIMITES_DE_CARACTERISTICA.historialMax - 1), "ltrim");
  return registros;
}

/* ── LA INTERFAZ ────────────────────────────────────────────────────────── */

export async function leerVigentes(): Promise<{
  tipo: TipoDeAlmacen;
  version: number;
  publicadas: CaracteristicaPublicada[];
}> {
  const tipo = tipoDeAlmacen();
  if (tipo === "redis") {
    const r = await clienteRedis(credencialesRedis()!);
    const [v, h] = await Promise.all([
      conTope(r.get<string>(K_VERSION), "get version"),
      conTope(r.hgetall(K_VIGENTES), "hgetall"),
    ]);
    const publicadas = valoresDelHash(h)
      .map((x) => parsear<CaracteristicaPublicada>(x))
      .filter((x): x is CaracteristicaPublicada => !!x)
      .sort((a, b) => a.version - b.version);
    return { tipo, version: Number(v ?? 0) || 0, publicadas };
  }
  const s = await leerLocal(tipo);
  return {
    tipo,
    version: s.version,
    publicadas: Object.values(s.vigentes).sort((a, b) => a.version - b.version),
  };
}

export async function publicar(
  lote: readonly Caracteristica[],
  publicadoPor: string,
  accion: AccionDePublicacion = "publicar",
): Promise<{ tipo: TipoDeAlmacen; registros: RegistroDeHistorial[] }> {
  const tipo = tipoDeAlmacen();
  const registros =
    tipo === "redis"
      ? await publicarRedis(lote, publicadoPor, accion)
      : await publicarLocal(tipo, lote, publicadoPor, accion);
  return { tipo, registros };
}

/** Lo más nuevo primero. */
export async function leerHistorial(
  limite = 200,
  modelo?: string | null,
): Promise<RegistroDeHistorial[]> {
  const tipo = tipoDeAlmacen();
  let lista: RegistroDeHistorial[];
  if (tipo === "redis") {
    const r = await clienteRedis(credencialesRedis()!);
    const crudos = await conTope(
      r.lrange<string>(K_HISTORIAL, 0, LIMITES_DE_CARACTERISTICA.historialMax - 1),
      "lrange",
    );
    lista = crudos
      .map((x) => parsear<RegistroDeHistorial>(x))
      .filter((x): x is RegistroDeHistorial => !!x);
  } else {
    lista = [...(await leerLocal(tipo)).historial].reverse();
  }
  const m = modelo?.trim().toUpperCase();
  return (m ? lista.filter((x) => x.modelo.startsWith(m.slice(0, 10))) : lista).slice(0, limite);
}

/** Sólo para la eval: vacía la memoria. */
export function _reiniciarMemoria(): void {
  enMemoria = estadoVacio();
}
