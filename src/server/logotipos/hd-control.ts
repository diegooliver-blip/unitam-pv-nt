import { createHash } from "node:crypto";

import type { BlancoInterno } from "./hd-contrato";

/* CONTROL DEL USO DE REPLICATE · orden de Diego del 2026-10-07: «Controla su
 * uso por favor». Cada corrida del nivel 1 son dos predicciones pagadas. Antes
 * del nivel 1 de `hd-servicio.ts`, en este orden:
 *
 *  1. CACHÉ POR HUELLA · sha256(bytes del recorte + modelos + escala). Si ya
 *     se procesó, se devuelve lo guardado sin llamar a Replicate. Vercel Blob
 *     PRIVADO (`logo-hd/cache/<sha>.png` + `.json`) si hay
 *     BLOB_READ_WRITE_TOKEN; si no, memoria de la instancia (LRU 50), y la
 *     bitácora lo dice (`almacen: "memoria"`).
 *  2. INTERRUPTOR · `LOGO_HD_PROVEEDOR=apagado` (ya lo resuelve
 *     `configHDDelEntorno`, que se lee en cada petición).
 *  3. TOPE DIARIO Y MENSUAL · REPLICATE_MAX_DIARIO (40) y REPLICATE_MAX_MENSUAL
 *     (600), días de America/Mexico_City. La corrida se RESERVA (se cuenta)
 *     antes de llamar, con escritura condicional (ETag, `ifMatch`) y
 *     reintento optimista: dos tabletas a la vez no pasan el tope. Una corrida
 *     que falla también cuenta (Replicate pudo cobrarla).
 *  4. SEMÁFORO · máximo 2 corridas (cada una es UNA predicción viva a la vez,
 *     escala y fondo van en serie) por instancia; la tercera espera ≤ 10 s o
 *     delega a la vía local.
 *  5. BITÁCORA · sin imágenes ni PII: {al, sha8, tamañoEntrada, pasos, segundos
 *     de predicción (`metrics.predict_time`), costo estimado}.
 *
 * COSTO ESTIMADO · predict_time × precio por segundo del hardware que publica
 * Replicate (https://replicate.com/pricing, leído el 2026-10-07):
 * Nvidia T4 $0.000225/s, Nvidia L40S $0.000975/s. Hardware de cada modelo,
 * de su página oficial el mismo día: xinntao/realesrgan «runs on Nvidia T4 GPU
 * hardware»; cjwbw/rembg «runs on Nvidia L40S GPU hardware». Un modelo que no
 * esté en la tabla guarda sólo sus segundos y costo null. */

export const PRECIO_POR_SEGUNDO_USD: Readonly<Record<string, number>> = {
  "xinntao/realesrgan": 0.000225, // Nvidia T4
  "xinntao/real-esrgan": 0.000225, // la versión de Diego; misma familia (T4) — declarado, no medido
  "cjwbw/rembg": 0.000975, // Nvidia L40S
};

export const ZONA = "America/Mexico_City";
export const MAX_DIARIO_POR_OMISION = 40;
export const MAX_MENSUAL_POR_OMISION = 600;
export const MAX_CONCURRENTES = 2;
export const ESPERA_SEMAFORO_MS = 10_000;
export const VERSION_DE_CACHE = 1;
export const AVISO_REUTILIZADO = "Resultado reutilizado";
export const MENSAJE_TOPE_DIARIO =
  "Se alcanzó el límite diario de la IA en la nube; se usa la versión local";
export const MENSAJE_TOPE_MENSUAL =
  "Se alcanzó el límite mensual de la IA en la nube; se usa la versión local";

/* ═══ HUELLA Y FECHAS ═════════════════════════════════════════════════════ */

export function huellaHD(img: Buffer, params: Record<string, unknown>): string {
  return createHash("sha256")
    .update(img)
    .update(JSON.stringify({ v: VERSION_DE_CACHE, ...params }))
    .digest("hex");
}

/** AAAA-MM-DD en la zona de México. */
export function diaMx(ms: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(ms));
}

export function costoDePaso(modelo: string, segundos: number | null): number | null {
  if (segundos == null) return null;
  const precio = PRECIO_POR_SEGUNDO_USD[modelo.split(":")[0]!];
  return precio == null ? null : segundos * precio;
}

/* ═══ ALMACÉN (Blob privado o memoria) ════════════════════════════════════ */

export type Leido<T> = { datos: T; etag: string | null } | null;

export type AlmacenHD = {
  tipo: "blob-privado" | "memoria";
  leerJson<T>(ruta: string): Promise<Leido<T>>;
  /** false si otro escribió primero (ETag distinto). `etag` null = crear. */
  escribirJson(ruta: string, datos: unknown, etag: string | null): Promise<boolean>;
  leerPng(ruta: string): Promise<Buffer | null>;
  escribirPng(ruta: string, png: Buffer): Promise<void>;
};

const LRU_MAX = 50;

/** Memoria de la instancia. Las PNG van en LRU de 50; los JSON de uso no. */
export function almacenEnMemoria(): AlmacenHD {
  const json = new Map<string, { datos: string; etag: string }>();
  const pngs = new Map<string, Buffer>();
  let n = 0;
  return {
    tipo: "memoria",
    async leerJson<T>(ruta: string) {
      const j = json.get(ruta);
      return j ? { datos: JSON.parse(j.datos) as T, etag: j.etag } : null;
    },
    async escribirJson(ruta, datos, etag) {
      const actual = json.get(ruta);
      if ((actual?.etag ?? null) !== etag) return false;
      json.set(ruta, { datos: JSON.stringify(datos), etag: `m${++n}` });
      return true;
    },
    async leerPng(ruta) {
      const b = pngs.get(ruta);
      if (!b) return null;
      pngs.delete(ruta);
      pngs.set(ruta, b); // al final = más reciente
      return b;
    },
    async escribirPng(ruta, png) {
      pngs.delete(ruta);
      pngs.set(ruta, png);
      while (pngs.size > LRU_MAX) pngs.delete(pngs.keys().next().value!);
      // Los metadatos de una PNG expulsada no sirven sin ella.
      for (const k of [...json.keys()])
        if (k.startsWith("logo-hd/cache/") && !pngs.has(k.replace(/\.json$/, ".png")))
          json.delete(k);
    },
  };
}

export function almacenEnBlob(): AlmacenHD {
  const leerCrudo = async (ruta: string) => {
    const { get } = await import("@vercel/blob");
    try {
      const g = await get(ruta, { access: "private", useCache: false });
      if (!g || g.statusCode !== 200) return null;
      return { bytes: Buffer.from(await new Response(g.stream).arrayBuffer()), etag: g.blob.etag };
    } catch (e) {
      if ((e as Error)?.name === "BlobNotFoundError") return null;
      throw e;
    }
  };
  return {
    tipo: "blob-privado",
    async leerJson<T>(ruta: string) {
      const r = await leerCrudo(ruta);
      return r ? { datos: JSON.parse(r.bytes.toString("utf8")) as T, etag: r.etag } : null;
    },
    async escribirJson(ruta, datos, etag) {
      const { put } = await import("@vercel/blob");
      try {
        await put(ruta, JSON.stringify(datos), {
          access: "private",
          addRandomSuffix: false,
          contentType: "application/json",
          allowOverwrite: etag != null,
          ...(etag ? { ifMatch: etag } : {}),
        });
        return true;
      } catch (e) {
        const nombre = `${(e as Error)?.name ?? ""} ${(e as Error)?.constructor?.name ?? ""}`;
        if (
          /PreconditionFailed|AlreadyExists/i.test(nombre) ||
          /precondition|already exists/i.test(String((e as Error)?.message))
        )
          return false;
        throw e;
      }
    },
    async leerPng(ruta) {
      return (await leerCrudo(ruta))?.bytes ?? null;
    },
    async escribirPng(ruta, png) {
      const { put } = await import("@vercel/blob");
      await put(ruta, png, {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "image/png",
      });
    },
  };
}

/** Lee-modifica-escribe con reintento optimista (ETag). */
export async function actualizarJson<T>(
  a: AlmacenHD,
  ruta: string,
  vacio: () => T,
  f: (actual: T) => T | null,
  intentos = 6,
): Promise<T | null> {
  for (let i = 0; i < intentos; i++) {
    const leido = await a.leerJson<T>(ruta);
    const nuevo = f(leido?.datos ?? vacio());
    if (nuevo === null) return null;
    if (await a.escribirJson(ruta, nuevo, leido?.etag ?? null)) return nuevo;
  }
  throw new Error(`No se pudo actualizar ${ruta} tras ${intentos} intentos.`);
}

/* ═══ CACHÉ ═══════════════════════════════════════════════════════════════ */

export type MetaDeCache = {
  ancho: number;
  alto: number;
  blancoInterno: BlancoInterno | null;
  avisos: string[];
  al: string;
};

export async function leerDeCache(a: AlmacenHD, sha: string) {
  const meta = await a.leerJson<MetaDeCache>(`logo-hd/cache/${sha}.json`);
  if (!meta) return null;
  const png = await a.leerPng(`logo-hd/cache/${sha}.png`);
  return png ? { png, meta: meta.datos } : null;
}

export async function guardarEnCache(a: AlmacenHD, sha: string, png: Buffer, meta: MetaDeCache) {
  await a.escribirPng(`logo-hd/cache/${sha}.png`, png);
  await a.escribirJson(`logo-hd/cache/${sha}.json`, meta, null).then(async (ok) => {
    if (!ok) {
      const l = await a.leerJson(`logo-hd/cache/${sha}.json`);
      await a.escribirJson(`logo-hd/cache/${sha}.json`, meta, l?.etag ?? null);
    }
  });
}

/* ═══ USO: CONTADORES Y BITÁCORA ══════════════════════════════════════════ */

export type PasoDeUso = {
  modelo: string;
  ms: number;
  estado: string;
  segundosDePrediccion: number | null;
};
export type CorridaDeUso = {
  al: string;
  sha8: string;
  tamañoEntrada: number;
  pasos: PasoDeUso[];
  segundosDePrediccion: number;
  costoEstimadoUsd: number | null;
  resultado: string;
};
export type UsoDelDia = {
  dia: string;
  corridas: number;
  reutilizadas: number;
  segundos: number;
  costoEstimadoUsd: number;
  /** Corridas con algún paso sin precio conocido (sólo segundos). */
  sinPrecio: number;
  bitacora: CorridaDeUso[];
};
export type UsoDelMes = Omit<UsoDelDia, "dia" | "bitacora"> & { mes: string };

const rutaDia = (dia: string) => `logo-hd/uso/${dia}.json`;
const rutaMes = (mes: string) => `logo-hd/uso/${mes}.json`;
const diaVacio = (dia: string): UsoDelDia => ({
  dia,
  corridas: 0,
  reutilizadas: 0,
  segundos: 0,
  costoEstimadoUsd: 0,
  sinPrecio: 0,
  bitacora: [],
});
const mesVacio = (mes: string): UsoDelMes => ({
  mes,
  corridas: 0,
  reutilizadas: 0,
  segundos: 0,
  costoEstimadoUsd: 0,
  sinPrecio: 0,
});
const BITACORA_MAX = 500;

export type Topes = { diario: number; mensual: number };

export function topesDelEntorno(env: Record<string, string | undefined> = process.env): Topes {
  const n = (k: string, d: number) => {
    const v = Number(env[k]?.trim());
    return Number.isFinite(v) && v >= 0 && env[k]?.trim() ? Math.floor(v) : d;
  };
  return {
    diario: n("REPLICATE_MAX_DIARIO", MAX_DIARIO_POR_OMISION),
    mensual: n("REPLICATE_MAX_MENSUAL", MAX_MENSUAL_POR_OMISION),
  };
}

/** Reserva una corrida si cabe en los topes. null = cabe; si no, cuál se llenó. */
export async function reservarCorrida(
  a: AlmacenHD,
  ahora: number,
  topes: Topes,
): Promise<"diario" | "mensual" | null> {
  const dia = diaMx(ahora);
  const mes = dia.slice(0, 7);
  const m = await a.leerJson<UsoDelMes>(rutaMes(mes));
  if ((m?.datos.corridas ?? 0) >= topes.mensual) return "mensual";
  const d = await actualizarJson(
    a,
    rutaDia(dia),
    () => diaVacio(dia),
    (u) => (u.corridas >= topes.diario ? null : { ...u, corridas: u.corridas + 1 }),
  );
  if (!d) return "diario";
  const mm = await actualizarJson(
    a,
    rutaMes(mes),
    () => mesVacio(mes),
    (u) => (u.corridas >= topes.mensual ? null : { ...u, corridas: u.corridas + 1 }),
  );
  if (!mm) {
    // Se devuelve la reserva del día.
    await actualizarJson(
      a,
      rutaDia(dia),
      () => diaVacio(dia),
      (u) => ({
        ...u,
        corridas: Math.max(0, u.corridas - 1),
      }),
    );
    return "mensual";
  }
  return null;
}

/** Anota la corrida ya reservada (o una reutilizada) en la bitácora. */
export async function anotarCorrida(
  a: AlmacenHD,
  ahora: number,
  c: CorridaDeUso | { reutilizada: true },
) {
  const dia = diaMx(ahora);
  const mes = dia.slice(0, 7);
  const sumar = <T extends Omit<UsoDelMes, "mes">>(u: T): T =>
    "reutilizada" in c
      ? { ...u, reutilizadas: u.reutilizadas + 1 }
      : {
          ...u,
          segundos: +(u.segundos + c.segundosDePrediccion).toFixed(3),
          costoEstimadoUsd: +(u.costoEstimadoUsd + (c.costoEstimadoUsd ?? 0)).toFixed(6),
          sinPrecio: u.sinPrecio + (c.costoEstimadoUsd == null ? 1 : 0),
        };
  await actualizarJson(
    a,
    rutaDia(dia),
    () => diaVacio(dia),
    (u) => {
      const s = sumar(u);
      if (!("reutilizada" in c)) s.bitacora = [...u.bitacora, c].slice(-BITACORA_MAX);
      return s;
    },
  );
  await actualizarJson(a, rutaMes(mes), () => mesVacio(mes), sumar);
}

export async function resumenDeUso(a: AlmacenHD, ahora: number, topes: Topes) {
  const dia = diaMx(ahora);
  const mes = dia.slice(0, 7);
  const [d, m] = await Promise.all([
    a.leerJson<UsoDelDia>(rutaDia(dia)),
    a.leerJson<UsoDelMes>(rutaMes(mes)),
  ]);
  const quita = ({ bitacora: _b, ...r }: UsoDelDia) => r;
  return {
    almacen: a.tipo,
    hoy: { ...quita(d?.datos ?? diaVacio(dia)), tope: topes.diario },
    mes: { ...(m?.datos ?? mesVacio(mes)), tope: topes.mensual },
    precioPorSegundoUsd: PRECIO_POR_SEGUNDO_USD,
    fuenteDelPrecio: "https://replicate.com/pricing (2026-10-07): T4 $0.000225/s, L40S $0.000975/s",
  };
}

/* ═══ SEMÁFORO ════════════════════════════════════════════════════════════ */

export class Semaforo {
  private libres: number;
  private cola: ((ok: boolean) => void)[] = [];
  constructor(max: number) {
    this.libres = max;
  }
  get ocupados() {
    return this.cola.length;
  }
  /** Devuelve la función para soltar, o null si venció la espera. */
  async adquirir(esperaMs: number): Promise<(() => void) | null> {
    const soltar = () => {
      const sig = this.cola.shift();
      if (sig) sig(true);
      else this.libres++;
    };
    if (this.libres > 0) {
      this.libres--;
      return soltar;
    }
    const ok = await new Promise<boolean>((resolver) => {
      const t = setTimeout(() => {
        const i = this.cola.indexOf(despertar);
        if (i >= 0) this.cola.splice(i, 1);
        resolver(false);
      }, esperaMs);
      const despertar = (v: boolean) => {
        clearTimeout(t);
        resolver(v);
      };
      this.cola.push(despertar);
    });
    return ok ? soltar : null;
  }
}

/* ═══ LO QUE RECIBE EL SERVICIO ═══════════════════════════════════════════ */

export type ControlHD = {
  almacen: AlmacenHD;
  topes: Topes;
  semaforo: Semaforo;
  esperaSemaforoMs: number;
};

let almacenDeInstancia: AlmacenHD | null = null;
const semaforoDeInstancia = new Semaforo(MAX_CONCURRENTES);

export function controlDelEntorno(
  env: Record<string, string | undefined> = process.env,
): ControlHD {
  const hayBlob = Boolean(env["BLOB_READ_WRITE_TOKEN"]?.trim());
  if (!almacenDeInstancia || (almacenDeInstancia.tipo === "blob-privado") !== hayBlob)
    almacenDeInstancia = hayBlob ? almacenEnBlob() : almacenEnMemoria();
  return {
    almacen: almacenDeInstancia,
    topes: topesDelEntorno(env),
    semaforo: semaforoDeInstancia,
    esperaSemaforoMs: ESPERA_SEMAFORO_MS,
  };
}
