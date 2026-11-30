/* CARACTERÍSTICAS PUBLICADAS · lo que se carga en el panel interno
 * (/interno/caracteristicas, v44 P7; Diego/Roberto 2026-11-30: «avisar a la
 * colaboradora cuando el bordado cae sobre un doblez»).
 *
 * Puro: lo usan el servidor (almacén), el cliente (`vigentes.ts`), el panel y
 * la eval. Tres piezas:
 *
 *  1. VALIDAR una característica que llega del panel o de un JSON importado:
 *     catálogo cerrado de tipos, polígono 0–1 de la foto 3:4 de la vista,
 *     REAL sólo con quién la validó y su fuente.
 *  2. PUBLICAR (versionado): cada publicación recibe una versión global
 *     creciente y guarda quién la publicó y cuándo; el historial es de sólo
 *     agregar. Retirar es otra publicación (`retirada: true`), no un borrado.
 *  3. COMBINAR la semilla (el JSON del repo) con lo publicado: por id, lo
 *     publicado gana; entre publicaciones del mismo id gana la versión más
 *     alta; una retirada esconde el id también de la semilla. */
import type { VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import {
  TIPOS_DE_CARACTERISTICA,
  type Caracteristica,
  type EstadoDeCaracteristica,
  type Severidad,
  type TipoDeCaracteristica,
} from "./motor";
import type { Punto } from "./geometria";

/* ── TIPOS ──────────────────────────────────────────────────────────────── */

/** Una característica tal como queda vigente tras publicarse. */
export type CaracteristicaPublicada = Caracteristica & {
  /** Versión global de la publicación que la dejó así. */
  version: number;
  /** Nombre capturado en el panel (quien la publicó, no necesariamente quien
   *  la validó: ése va en `quien`). */
  publicadoPor: string;
  /** ISO 8601 del servidor. */
  publicadoEn: string;
  /** `true`: se retiró; esconde el id (también el de la semilla). */
  retirada?: boolean;
};

export type AccionDePublicacion = "publicar" | "retirar" | "importar";

/** Un renglón del historial (sólo se agrega). */
export type RegistroDeHistorial = {
  version: number;
  accion: AccionDePublicacion;
  id: string;
  modelo: string;
  publicadoPor: string;
  publicadoEn: string;
  caracteristica: CaracteristicaPublicada;
};

/** El estado completo del almacén (disco o memoria; Redis lo guarda partido). */
export type EstadoDelAlmacen = {
  version: number;
  vigentes: Record<string, CaracteristicaPublicada>;
  historial: RegistroDeHistorial[];
};

export const estadoVacio = (): EstadoDelAlmacen => ({ version: 0, vigentes: {}, historial: [] });

/** Lo que exporta el panel y lo que acepta al importar. */
export type ArchivoDeCaracteristicas = {
  formato: "unitam-caracteristicas-de-prenda";
  exportadoEn: string;
  version: number;
  caracteristicas: CaracteristicaPublicada[];
};
export const FORMATO_DEL_ARCHIVO = "unitam-caracteristicas-de-prenda" as const;

/* ── LÍMITES ────────────────────────────────────────────────────────────── */

export const LIMITES_DE_CARACTERISTICA = {
  puntosMax: 64,
  textoMax: 500,
  nombreMax: 80,
  importarMax: 500,
  /** Renglones del historial que se conservan (los más nuevos). */
  historialMax: 2000,
} as const;

export const VISTAS: readonly VistaDeLaPrenda[] = [
  "Frente",
  "Espalda",
  "Lateral derecho",
  "Lateral izquierdo",
];
const SEVERIDADES: readonly Severidad[] = ["informativo", "importante", "impide"];
const ESTADOS: readonly EstadoDeCaracteristica[] = ["REAL", "PROPUESTO", "PENDIENTE"];
const REGIONES = ["pecho", "espalda", "manga", "cuello", "bajo-frente", "costado", "puno"] as const;
const TIPOS = new Set<string>(TIPOS_DE_CARACTERISTICA.map((t) => t.id));

/* ── VALIDAR ────────────────────────────────────────────────────────────── */

const texto = (v: unknown, max: number): string | undefined => {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t ? t.slice(0, max) : undefined;
};

/** Valida y normaliza lo que llega del panel o de un archivo. Devuelve la
 *  característica limpia (sin campos de publicación) o la lista de errores. */
export function validarCaracteristica(
  entrada: unknown,
): { ok: true; caracteristica: Caracteristica } | { ok: false; errores: string[] } {
  const e = (entrada ?? {}) as Record<string, unknown>;
  const errores: string[] = [];
  const L = LIMITES_DE_CARACTERISTICA;

  const id = texto(e["id"], 120);
  if (!id || !/^[A-Za-z0-9:._-]+$/.test(id)) errores.push("id: letras, números y : . _ -");

  const modelo = texto(e["modelo"], 13)?.toUpperCase();
  if (!modelo || !/^[A-Z0-9]+$/.test(modelo) || (modelo.length !== 10 && modelo.length !== 13))
    errores.push("modelo: SKU sin talla (13) o genérico (10)");

  const tipo = e["tipo"];
  if (typeof tipo !== "string" || !TIPOS.has(tipo)) errores.push("tipo: fuera del catálogo");

  const vista = e["vista"];
  if (!VISTAS.includes(vista as VistaDeLaPrenda)) errores.push("vista inválida");

  let poligono: Punto[] | null = null;
  if (e["poligono"] != null) {
    const p = e["poligono"];
    if (!Array.isArray(p) || p.length < 3 || p.length > L.puntosMax)
      errores.push(`polígono: de 3 a ${L.puntosMax} puntos`);
    else if (
      !p.every(
        (q) =>
          Array.isArray(q) &&
          q.length === 2 &&
          q.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1),
      )
    )
      errores.push("polígono: cada punto [u, v] entre 0 y 1");
    else
      poligono = (p as number[][]).map(
        (q) => [Math.round(q[0]! * 1e4) / 1e4, Math.round(q[1]! * 1e4) / 1e4] as const,
      );
  }
  const region = e["region"] == null ? null : e["region"];
  if (region !== null && !REGIONES.includes(region as (typeof REGIONES)[number]))
    errores.push("región inválida");
  if (!poligono && !region) errores.push("falta el polígono (o la región completa)");

  const severidad = e["severidad"];
  if (severidad != null && !SEVERIDADES.includes(severidad as Severidad))
    errores.push("severidad inválida");

  const estado = e["estado"];
  if (!ESTADOS.includes(estado as EstadoDeCaracteristica)) errores.push("estado inválido");

  const quien = texto(e["quien"], L.nombreMax);
  const fuente = texto(e["fuente"], L.textoMax);
  /* REAL detiene pedidos: sin quién la validó y de dónde, no es REAL. */
  if (estado === "REAL" && !quien) errores.push("REAL: falta quién la validó");
  if (estado === "REAL" && !fuente) errores.push("REAL: falta la fuente");

  const nombre = texto(e["nombre"], L.nombreMax);
  if (tipo === "otra" && !nombre) errores.push("tipo «otra»: falta cómo se llama el detalle");

  const tallas = Array.isArray(e["tallas"])
    ? (e["tallas"] as unknown[])
        .map((t) => texto(t, 12)?.toUpperCase())
        .filter((t): t is string => !!t)
        .slice(0, 40)
    : [];
  const alternativas = Array.isArray(e["alternativas"])
    ? (e["alternativas"] as unknown[])
        .map((t) => texto(t, 20))
        .filter((t): t is string => !!t)
        .slice(0, 20)
    : [];
  const m = (e["mensaje"] ?? null) as Record<string, unknown> | null;
  const colaboradora = m ? texto(m["colaboradora"], L.textoMax) : undefined;
  const cliente =
    m && m["cliente"] === null ? null : m ? texto(m["cliente"], L.textoMax) : undefined;

  const cuando = texto(e["cuando"], 10);
  if (cuando && !/^\d{4}-\d{2}-\d{2}$/.test(cuando)) errores.push("cuándo: AAAA-MM-DD");

  if (errores.length) return { ok: false, errores };
  const c: Caracteristica = {
    id: id!,
    modelo: modelo!,
    tipo: tipo as TipoDeCaracteristica,
    vista: vista as VistaDeLaPrenda,
    poligono,
    estado: estado as EstadoDeCaracteristica,
  };
  if (region) c.region = region as NonNullable<Caracteristica["region"]>;
  if (tipo === "otra" && nombre) c.nombre = nombre;
  const parte = texto(e["parte"], L.nombreMax);
  if (parte) c.parte = parte;
  if (tallas.length) c.tallas = tallas;
  if (severidad) c.severidad = severidad as Severidad;
  if (colaboradora || cliente !== undefined)
    c.mensaje = {
      ...(colaboradora ? { colaboradora } : {}),
      ...(cliente !== undefined ? { cliente } : {}),
    };
  if (alternativas.length) c.alternativas = alternativas;
  if (quien) c.quien = quien;
  if (cuando) c.cuando = cuando;
  if (fuente) c.fuente = fuente;
  return { ok: true, caracteristica: c };
}

/* ── PUBLICAR (versionado) ──────────────────────────────────────────────── */

/** Aplica una publicación al estado (no lo muta: devuelve otro). Retirar
 *  conserva la última forma conocida con `retirada: true`. */
export function aplicarPublicacion(
  estado: EstadoDelAlmacen,
  c: Caracteristica,
  quien: { publicadoPor: string; publicadoEn: string },
  accion: AccionDePublicacion = "publicar",
): { estado: EstadoDelAlmacen; registro: RegistroDeHistorial } {
  const version = estado.version + 1;
  const publicada: CaracteristicaPublicada = {
    ...c,
    version,
    publicadoPor: quien.publicadoPor,
    publicadoEn: quien.publicadoEn,
    ...(accion === "retirar" ? { retirada: true } : {}),
  };
  const registro: RegistroDeHistorial = {
    version,
    accion,
    id: c.id,
    modelo: c.modelo,
    publicadoPor: quien.publicadoPor,
    publicadoEn: quien.publicadoEn,
    caracteristica: publicada,
  };
  const historial = [...estado.historial, registro];
  return {
    estado: {
      version,
      vigentes: { ...estado.vigentes, [c.id]: publicada },
      historial: historial.slice(-LIMITES_DE_CARACTERISTICA.historialMax),
    },
    registro,
  };
}

/* ── COMBINAR semilla + publicado ───────────────────────────────────────── */

/** La colección vigente: la semilla del repo, encima lo publicado. Por id gana
 *  lo publicado y, entre publicaciones, la versión más alta. Las retiradas
 *  desaparecen (también de la semilla). El orden: semilla primero, luego las
 *  nuevas por versión. */
export function combinarCaracteristicas(
  semilla: readonly Caracteristica[],
  publicadas: readonly CaracteristicaPublicada[],
): (Caracteristica | CaracteristicaPublicada)[] {
  const ganadoras = new Map<string, CaracteristicaPublicada>();
  for (const p of publicadas) {
    if (!p || typeof p.id !== "string" || !Number.isFinite(p.version)) continue;
    const previa = ganadoras.get(p.id);
    if (!previa || p.version > previa.version) ganadoras.set(p.id, p);
  }
  const out: (Caracteristica | CaracteristicaPublicada)[] = [];
  const usados = new Set<string>();
  for (const s of semilla) {
    const g = ganadoras.get(s.id);
    usados.add(s.id);
    if (!g) out.push(s);
    else if (!g.retirada) out.push(g);
  }
  [...ganadoras.values()]
    .filter((g) => !usados.has(g.id) && !g.retirada)
    .sort((a, b) => a.version - b.version)
    .forEach((g) => out.push(g));
  return out;
}

/** Lee un archivo exportado (o una lista suelta) y devuelve las
 *  características válidas y los errores por renglón. */
export function leerArchivoDeCaracteristicas(json: unknown): {
  validas: Caracteristica[];
  errores: string[];
} {
  const lista = Array.isArray(json)
    ? json
    : json &&
        typeof json === "object" &&
        Array.isArray((json as { caracteristicas?: unknown }).caracteristicas)
      ? (json as { caracteristicas: unknown[] }).caracteristicas
      : null;
  if (!lista) return { validas: [], errores: ["El archivo no trae una lista de características."] };
  if (lista.length > LIMITES_DE_CARACTERISTICA.importarMax)
    return {
      validas: [],
      errores: [`Máximo ${LIMITES_DE_CARACTERISTICA.importarMax} características por archivo.`],
    };
  const validas: Caracteristica[] = [];
  const errores: string[] = [];
  lista.forEach((x, i) => {
    /* Una retirada exportada se importa retirada, no viva. */
    if (x && typeof x === "object" && (x as { retirada?: unknown }).retirada === true) return;
    const r = validarCaracteristica(x);
    if (r.ok) validas.push(r.caracteristica);
    else errores.push(`#${i + 1}: ${r.errores.join("; ")}`);
  });
  return { validas, errores };
}

/** Un id estable y legible para una característica nueva. */
export function idNuevo(
  modelo: string,
  vista: VistaDeLaPrenda,
  tipo: TipoDeCaracteristica,
  ahora = Date.now(),
): string {
  const v = vista.toLowerCase().replace(/\s+/g, "-");
  return `${modelo.toUpperCase()}:${v}:${tipo}:${ahora.toString(36)}`;
}
