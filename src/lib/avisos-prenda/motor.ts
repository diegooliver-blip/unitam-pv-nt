/* AVISOS DE PRENDA · el motor (v44 P7; propuesta de Roberto, Diego 2026-11-30).
 *
 * «Si quiero bordar un logotipo en espalda centrado PERO la prenda tiene un
 * doblez o corte o algo específico de esa prenda… que el mismo sistema le diga
 * a la colaboradora: "AVISO: Debes mencionarle al cliente…"».
 *
 * Puro: mismo código en cliente y servidor. Entra la prenda (SKU + talla), la
 * posición (su punto en la foto de la vista), la medida del logo en cm y la
 * escala cm→vista; sale una lista de avisos con severidad, mensaje, la zona que
 * choca y alternativas (posiciones que no chocan y la medida que deja de chocar).
 *
 * ── EL SISTEMA DE COORDENADAS ──────────────────────────────────────────────
 * (u, v) = fracción del ANCHO y del ALTO de la foto 3:4 de la vista. Es
 * `xPct/100, yPct/100` de `PosicionDeEscena` (escena-de-prenda.ts:104-107) y
 * las cajas `obstaculos` de calibracion-por-modelo.ts:64 divididas entre 100.
 *
 * ── LA ESCALA cm → vista ───────────────────────────────────────────────────
 * La que ya usa el estudio: `escalaDeLaPosicion()` (escena-de-prenda.ts:210)
 * devuelve `pctPorCm` = % del ANCHO de la foto por cm, isótropa (en y vale
 * pctPorCm × 3/4 del alto, escena-de-prenda.ts:403). Base: PCT_POR_CM_FRENTE =
 * 15/13 (mapa-de-posiciones.ts:109). Aquí se RECIBE como parámetro para no
 * cargar la escena; sin escala, las reglas por polígono no se evalúan y el
 * resultado lo declara (`sinEscala`).
 *
 * ── QUIÉN PUEDE DETENER ────────────────────────────────────────────────────
 * Sólo una característica REAL bloquea («impide») o pide confirmación
 * («importante»). PROPUESTO da un aviso ligero «sin validar». PENDIENTE no
 * entra al motor: se sabe que existe, no dónde. */
import datos from "@/../datos-reales/negocio/caracteristicas-de-prenda.json";
import type { VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import type { IdRegion } from "@/lib/regiones-de-bordado";
import type { Obstaculo } from "@/lib/obstaculos-de-la-prenda";
import { aIsotropo, deIsotropo, rectanguloGirado, seEncima, type Punto } from "./geometria";

/* ── TIPOS ──────────────────────────────────────────────────────────────── */

export type Severidad = "informativo" | "importante" | "impide";
export type EstadoDeCaracteristica = "REAL" | "PROPUESTO" | "PENDIENTE";
export type TipoDeCaracteristica =
  | "doblez"
  | "pliegue"
  | "tablon"
  | "costura-union"
  | "canesu"
  | "costura-central"
  | "costura-hombro"
  | "bolsa"
  | "cierre"
  | "botonadura"
  | "cinta-reflejante"
  | "ojillos"
  | "etiqueta"
  | "resorte"
  | "refuerzo"
  | "tela-con-relieve"
  | "otra";

export type DefinicionDeTipo = {
  id: TipoDeCaracteristica;
  nombre: string;
  genero: "m" | "f";
  severidadPorOmision: Severidad;
};

/** Una entrada de `caracteristicas-de-prenda.json` (o un fixture). */
export type Caracteristica = {
  id: string;
  /** SKU sin talla (13) o genérico (10, todos los colores). */
  modelo: string;
  tipo: TipoDeCaracteristica;
  /** Sólo para «otra». */
  nombre?: string;
  vista: VistaDeLaPrenda;
  /** (u, v) 0–1 de la foto de la vista. `null` = regla por región completa. */
  poligono?: readonly Punto[] | null;
  region?: Exclude<IdRegion, "sin-region"> | null;
  parte?: string;
  tallas?: readonly string[];
  severidad?: Severidad;
  mensaje?: { colaboradora?: string; cliente?: string | null };
  /** Claves de posición que UNITAM sugiere en su lugar. */
  alternativas?: readonly string[];
  estado: EstadoDeCaracteristica;
  quien?: string;
  cuando?: string;
  fuente?: string;
};

/** La posición donde va el logo, ya resuelta por la escena. */
export type PosicionDelLogo = {
  /** Clave ERP (`08032U`) o la de la escena. */
  clave: string;
  nombre?: string;
  vista: VistaDeLaPrenda;
  region?: IdRegion | null;
  /** Centro del logo, 0–1 de la foto de la vista. */
  u: number;
  v: number;
  giroGrados?: number;
  /** Máximo de la posición en la talla (cm), para descartar alternativas. */
  maxCm?: number | null;
  /** `pvcatloxlin.obs` de la posición: lo que la posición pisa a propósito. */
  especificacion?: string | null;
};

/** `EscalaDeLaVista` de escena-de-prenda.ts (`pctPorCm`, `estimada`). */
export type EscalaCmAVista = { pctPorCm: number; estimada?: boolean };

export type EntradaDeAvisos = {
  sku: string;
  talla?: string | null;
  posicion: PosicionDelLogo;
  logo: { anchoCm: number; altoCm: number };
  escala: EscalaCmAVista | null;
  /** Por omisión, las registradas en el JSON. Las de obstáculos se suman con
   *  `caracteristicasDeObstaculos()`. */
  caracteristicas?: readonly Caracteristica[];
  /** Las demás posiciones de la prenda, para sugerir las que no chocan. */
  otrasPosiciones?: readonly PosicionDelLogo[];
  /** Holgura alrededor del logo, en cm. Por omisión 0.5. */
  margenCm?: number;
};

export type AvisoDePrenda = {
  /** `${caracteristica}@${posicion}`: estable para deduplicar y confirmar. */
  id: string;
  caracteristicaId: string;
  tipo: TipoDeCaracteristica;
  severidad: Severidad;
  /** `true` sólo si la característica es REAL. */
  validado: boolean;
  /** Detiene el pedido (REAL + impide, con escala medida). */
  bloquea: boolean;
  /** La colaboradora tiene que confirmar que se lo dijo al cliente. */
  requiereConfirmacion: boolean;
  mensaje: string;
  /** La línea para el cliente y el PDF; `null` si no se le dice nada. */
  lineaCliente: string | null;
  posicion: { clave: string; nombre: string };
  zona: {
    vista: VistaDeLaPrenda;
    /** El detalle de la prenda (0–1), `null` en regla por región. */
    poligono: readonly Punto[] | null;
    /** El rectángulo del logo con su margen (0–1), `null` sin escala. */
    logo: readonly Punto[] | null;
  };
  alternativas: {
    /** Posiciones de la prenda donde el mismo logo no choca con nada. */
    posiciones: { clave: string; nombre: string }[];
    /** Las que UNITAM escribió en la característica. */
    sugeridas: readonly string[];
    /** La medida (misma proporción) que deja de chocar; `null` si ninguna. */
    medidaMaxima: { anchoCm: number; altoCm: number } | null;
  };
  escalaEstimada: boolean;
  procedencia: { estado: EstadoDeCaracteristica; quien: string | null; cuando: string | null };
};

export type ResultadoDeAvisos = {
  avisos: AvisoDePrenda[];
  /** Hubo polígonos que no se pudieron medir porque no llegó escala. */
  sinEscala: boolean;
  /** Lo que la pantalla tiene que declarar (escala pendiente…). */
  notas: string[];
};

/* ── DATOS ──────────────────────────────────────────────────────────────── */

export type Plantilla = { colaboradora: string; cliente: string | null };
type Json = {
  tiposDeCaracteristica: DefinicionDeTipo[];
  plantillas: {
    canonicaDeRoberto: { texto: string };
    importante: Plantilla;
    informativo: Plantilla;
    impide: Plantilla;
    sinValidar: Plantilla;
  };
  caracteristicasDePrenda: Caracteristica[];
};
const JSON_ = datos as unknown as Json;

export const TIPOS_DE_CARACTERISTICA: readonly DefinicionDeTipo[] = JSON_.tiposDeCaracteristica;
export const CARACTERISTICAS_REGISTRADAS: readonly Caracteristica[] = JSON_.caracteristicasDePrenda;
export const PLANTILLA_CANONICA_ROBERTO: string = JSON_.plantillas.canonicaDeRoberto.texto;
export const MARGEN_CM = 0.5;

const TIPO = new Map(TIPOS_DE_CARACTERISTICA.map((t) => [t.id, t]));
export const definicionDe = (t: TipoDeCaracteristica): DefinicionDeTipo =>
  TIPO.get(t) ?? TIPO.get("otra")!;

const PARTE_DE_VISTA: Record<VistaDeLaPrenda, string> = {
  Frente: "el frente",
  Espalda: "la espalda",
  "Lateral derecho": "el costado derecho",
  "Lateral izquierdo": "el costado izquierdo",
};

/* ── MENSAJES ───────────────────────────────────────────────────────────── */

/** Llena una plantilla con las variables de la característica. */
export function llenarPlantilla(
  plantilla: string,
  c: Pick<Caracteristica, "tipo" | "nombre" | "parte" | "vista">,
  extra: { posicion?: string; medidaMaxCm?: number | null } = {},
): string {
  const def = definicionDe(c.tipo);
  const nombre = c.tipo === "otra" && c.nombre ? c.nombre : def.nombre;
  const f = def.genero === "f";
  const vars: Record<string, string> = {
    "{un_tipo}": `${f ? "una" : "un"} ${nombre}`,
    "{el_tipo}": `${f ? "la" : "el"} ${nombre}`,
    "{al_tipo}": `${f ? "a la" : "al"} ${nombre}`,
    "{parte}": c.parte ?? PARTE_DE_VISTA[c.vista],
    "{posicion}": extra.posicion ?? "",
    "{medida_max}":
      extra.medidaMaxCm != null ? String(Math.round(extra.medidaMaxCm * 10) / 10) : "",
  };
  return plantilla.replace(/\{[a-z_]+\}/g, (k) => vars[k] ?? k);
}

function mensajesDe(
  c: Caracteristica,
  severidad: Severidad,
  validado: boolean,
  extra: { posicion: string; medidaMaxCm: number | null },
): { mensaje: string; lineaCliente: string | null } {
  const p = validado ? JSON_.plantillas[severidad] : JSON_.plantillas.sinValidar;
  const colaboradora = (validado && c.mensaje?.colaboradora) || p.colaboradora;
  const cliente =
    validado && c.mensaje && c.mensaje.cliente !== undefined ? c.mensaje.cliente : p.cliente;
  return {
    mensaje: llenarPlantilla(colaboradora, c, extra),
    lineaCliente: cliente == null ? null : llenarPlantilla(cliente, c, extra),
  };
}

/** La plantilla que usaría el motor (panel interno: el texto de partida). */
export function plantillaDe(severidad: Severidad, validado: boolean): Plantilla {
  return validado ? JSON_.plantillas[severidad] : JSON_.plantillas.sinValidar;
}

/** El texto final que verá la colaboradora (y el cliente) con esta
 *  característica, con la MISMA lógica del motor. Para la vista previa del
 *  panel interno (/interno/caracteristicas). */
export function vistaPreviaDelMensaje(
  c: Caracteristica,
  posicion = "",
): { severidad: Severidad; mensaje: string; lineaCliente: string | null } {
  const validado = c.estado === "REAL";
  const severidad: Severidad = validado
    ? (c.severidad ?? definicionDe(c.tipo).severidadPorOmision)
    : "informativo";
  return { severidad, ...mensajesDe(c, severidad, validado, { posicion, medidaMaxCm: null }) };
}

/* ── LO QUE EL ERP YA DICE DE LA POSICIÓN ───────────────────────────────── */

/** Tipos que la posición pisa A PROPÓSITO según su instrucción de taller
 *  (`pvcatloxlin.obs`): «SELLAR BOLSA» va sobre la bolsa, «SOBRE LA COSTURA DE
 *  BATA» sobre el canesú. Ahí el detalle no es sorpresa y no se avisa.
 *  Evidencia: caracteristicas-de-prenda.json → evidenciaDelErp. */
export function tiposQueLaPosicionPisa(
  especificacion: string | null | undefined,
): TipoDeCaracteristica[] {
  const t = (especificacion ?? "").toUpperCase();
  const out = new Set<TipoDeCaracteristica>();
  if (
    /SELLA(R|NDO)(LA)?\s*(LA\s+)?BOLSA|SELLANDOLA|EN LA BOLSA|DENTRO DE (LA )?BOLSA|BASTILLA DE (LA )?BOLSA/.test(
      t,
    )
  )
    out.add("bolsa");
  if (/(SOBRE|EN) LA COSTURA|QUEDARA SOBRE LA COSTURA/.test(t)) out.add("costura-union");
  if (
    /COSTURA\s+(DE\s*)?(LA\s+)?BATA|COSTURA D\s?E\s?LA BATA|COSTURA\s+ENTRE LA BATA/.test(t) &&
    /SOBRE|CENTRADO EN/.test(t)
  )
    out.add("canesu");
  if (/EN LA X DE LA CINTA|SOBRE LA CINTA/.test(t)) out.add("cinta-reflejante");
  return [...out];
}

/* ── LAS CARACTERÍSTICAS DE UN MODELO ───────────────────────────────────── */

/** Las de este SKU: por SKU sin talla (13) o por genérico (10). */
export function caracteristicasDelModelo(
  sku: string,
  lista: readonly Caracteristica[] = CARACTERISTICAS_REGISTRADAS,
): Caracteristica[] {
  const s = sku.trim().toUpperCase();
  return lista.filter((c) => {
    const m = c.modelo.trim().toUpperCase();
    return m.length === 10 ? s.startsWith(m) : s.slice(0, 13) === m;
  });
}

const TIPO_DE_OBSTACULO: Record<Obstaculo["tipo"], TipoDeCaracteristica> = {
  bolsa: "bolsa",
  botones: "botonadura",
  cierre: "cierre",
  reflejante: "cinta-reflejante",
  costura: "costura-union",
  etiqueta: "etiqueta",
  visera: "otra",
};

/** Las cajas de obstáculos de la calibración por foto (medidas a ojo sobre
 *  rejilla al 1 %, scripts/calibrar-modelos/generar.ts:4) como características
 *  PROPUESTO: avisan «sin validar» y nunca detienen. La pantalla las pasa con
 *  `medidasDeLaVista(sku, vista)?.obstaculos`. */
export function caracteristicasDeObstaculos(
  modelo: string,
  vista: VistaDeLaPrenda,
  obstaculos: readonly Obstaculo[] | null | undefined,
): Caracteristica[] {
  return (obstaculos ?? []).map((o, i) => ({
    id: `obstaculo:${modelo}:${vista}:${i}`,
    modelo,
    tipo: TIPO_DE_OBSTACULO[o.tipo],
    ...(o.tipo === "visera" ? { nombre: "visera" } : {}),
    vista,
    poligono: [
      [o.x0 / 100, o.y0 / 100],
      [o.x1 / 100, o.y0 / 100],
      [o.x1 / 100, o.y1 / 100],
      [o.x0 / 100, o.y1 / 100],
    ],
    estado: "PROPUESTO" as const,
    quien: "calibración de fotos (medida a ojo sobre rejilla al 1 %)",
    cuando: "2026-10-26",
  }));
}

/* ── GEOMETRÍA DEL LOGO ─────────────────────────────────────────────────── */

/** El rectángulo del logo con su margen, girado, en el espacio isótropo
 *  (anchos de foto). `null` sin escala válida. */
function rectanguloIso(
  p: PosicionDelLogo,
  anchoCm: number,
  altoCm: number,
  escala: EscalaCmAVista | null,
  margenCm: number,
): Punto[] | null {
  if (!escala || !(escala.pctPorCm > 0)) return null;
  const k = escala.pctPorCm / 100; // anchos de foto por cm, en x y en y
  const [cx, cy] = aIsotropo([p.u, p.v]);
  return rectanguloGirado(
    cx,
    cy,
    (anchoCm + 2 * margenCm) * k,
    (altoCm + 2 * margenCm) * k,
    p.giroGrados ?? 0,
  );
}

/** El rectángulo del logo (con margen) en 0–1 de la foto, para dibujarlo. */
export function rectanguloDelLogo(
  p: PosicionDelLogo,
  logo: { anchoCm: number; altoCm: number },
  escala: EscalaCmAVista | null,
  margenCm = MARGEN_CM,
): Punto[] | null {
  return rectanguloIso(p, logo.anchoCm, logo.altoCm, escala, margenCm)?.map(deIsotropo) ?? null;
}

const usable = (c: Caracteristica) => c.estado === "REAL" || c.estado === "PROPUESTO";

/** ¿Este logo en esta posición choca con la característica? */
function choca(
  c: Caracteristica,
  p: PosicionDelLogo,
  rect: Punto[] | null,
): boolean | "sin-escala" {
  if (c.poligono && c.poligono.length >= 3) {
    if (c.vista !== p.vista) return false;
    if (!rect) return "sin-escala";
    return seEncima(rect, c.poligono.map(aIsotropo));
  }
  if (c.region) return p.region === c.region;
  return false;
}

/** La medida (misma proporción) más grande que ya no choca, por bisección.
 *  `null` si ni un logo mínimo libra (el centro cae sobre el detalle). */
export function medidaMaximaSinChoque(
  c: Caracteristica,
  p: PosicionDelLogo,
  logo: { anchoCm: number; altoCm: number },
  escala: EscalaCmAVista | null,
  margenCm = MARGEN_CM,
): { anchoCm: number; altoCm: number } | null {
  if (!c.poligono || !escala) return null;
  const chocaCon = (s: number) =>
    choca(c, p, rectanguloIso(p, logo.anchoCm * s, logo.altoCm * s, escala, margenCm)) === true;
  if (chocaCon(1e-6)) return null;
  let lo = 1e-6;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (chocaCon(m)) hi = m;
    else lo = m;
  }
  /* Se redondea HACIA ABAJO al milímetro: la medida que se promete no choca. */
  const abajo = (n: number) => Math.floor(n * 10) / 10;
  const r = { anchoCm: abajo(logo.anchoCm * lo), altoCm: abajo(logo.altoCm * lo) };
  return r.anchoCm > 0 && r.altoCm > 0 ? r : null;
}

/* ── EL MOTOR ───────────────────────────────────────────────────────────── */

export function avisosDeLaPrenda(e: EntradaDeAvisos): ResultadoDeAvisos {
  const margen = e.margenCm ?? MARGEN_CM;
  const talla = (e.talla ?? "").trim().toUpperCase();
  const todas = caracteristicasDelModelo(e.sku, e.caracteristicas ?? CARACTERISTICAS_REGISTRADAS);
  const aplican = todas.filter(
    (c) =>
      usable(c) &&
      (!c.tallas?.length || !talla || c.tallas.map((t) => t.toUpperCase()).includes(talla)),
  );
  const notas: string[] = [];
  const pendientes = todas.filter((c) => c.estado === "PENDIENTE").length;
  if (pendientes > 0)
    notas.push(
      `${pendientes} detalle(s) de esta prenda están PENDIENTES de ubicar en la foto: no se revisaron.`,
    );

  const pisa = new Set(tiposQueLaPosicionPisa(e.posicion.especificacion));
  const rect = rectanguloIso(e.posicion, e.logo.anchoCm, e.logo.altoCm, e.escala, margen);
  const rect01 = rect?.map(deIsotropo) ?? null;
  const estimada = !!e.escala?.estimada;
  let sinEscala = false;

  /* Posiciones alternativas: las que no chocan con NADA usable del modelo. */
  const libres = (actual: string) =>
    (e.otrasPosiciones ?? [])
      .filter((o) => o.clave !== actual)
      .filter((o) => o.maxCm == null || Math.max(e.logo.anchoCm, e.logo.altoCm) <= o.maxCm + 0.05)
      .filter((o) => {
        const r = rectanguloIso(o, e.logo.anchoCm, e.logo.altoCm, e.escala, margen);
        const pisaO = new Set(tiposQueLaPosicionPisa(o.especificacion));
        return aplican.every((c) => pisaO.has(c.tipo) || choca(c, o, r) === false);
      })
      .map((o) => ({ clave: o.clave, nombre: o.nombre ?? o.clave }));

  const avisos: AvisoDePrenda[] = [];
  const vistos = new Set<string>();
  for (const c of aplican) {
    if (pisa.has(c.tipo)) continue;
    const r = choca(c, e.posicion, rect);
    if (r === "sin-escala") {
      sinEscala = true;
      continue;
    }
    if (!r) continue;
    const id = `${c.id}@${e.posicion.clave}`;
    if (vistos.has(id)) continue;
    vistos.add(id);

    const validado = c.estado === "REAL";
    const base = c.severidad ?? definicionDe(c.tipo).severidadPorOmision;
    const severidad: Severidad = validado ? base : "informativo";
    /* Una escala ESTIMADA no detiene un pedido: el choque puede ser de la
     * escala. «impide» pasa a pedir confirmación (decisión v44). */
    const porPoligono = !!c.poligono && c.poligono.length >= 3;
    const bloquea = validado && severidad === "impide" && !(porPoligono && estimada);
    const requiereConfirmacion =
      validado && (severidad === "importante" || (severidad === "impide" && !bloquea));
    const medidaMaxima = medidaMaximaSinChoque(c, e.posicion, e.logo, e.escala, margen);
    const nombre = e.posicion.nombre ?? e.posicion.clave;
    const { mensaje, lineaCliente } = mensajesDe(c, severidad, validado, {
      posicion: nombre,
      medidaMaxCm: medidaMaxima?.anchoCm ?? null,
    });
    avisos.push({
      id,
      caracteristicaId: c.id,
      tipo: c.tipo,
      severidad,
      validado,
      bloquea,
      requiereConfirmacion,
      mensaje:
        estimada && validado && porPoligono ? `${mensaje} (Escala de la foto estimada.)` : mensaje,
      lineaCliente,
      posicion: { clave: e.posicion.clave, nombre },
      zona: { vista: c.vista, poligono: c.poligono ?? null, logo: rect01 },
      alternativas: {
        posiciones: libres(e.posicion.clave),
        sugeridas: c.alternativas ?? [],
        medidaMaxima,
      },
      escalaEstimada: estimada && porPoligono,
      procedencia: { estado: c.estado, quien: c.quien ?? null, cuando: c.cuando ?? null },
    });
  }
  if (sinEscala)
    notas.push(
      "PENDIENTE: sin escala cm→foto para esta posición; los detalles dibujados de la prenda no se pudieron revisar.",
    );

  const rango: Record<Severidad, number> = { impide: 0, importante: 1, informativo: 2 };
  avisos.sort(
    (a, b) => rango[a.severidad] - rango[b.severidad] || Number(b.validado) - Number(a.validado),
  );
  return { avisos, sinEscala, notas };
}
