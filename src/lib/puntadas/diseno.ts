/* El diseño bordado: de capas de hilo a la lista de comandos de la máquina.
 *
 * Ensambla lo que entregan los generadores en el orden en que se borda: color
 * por color (el orden del compilador: el fondo grande primero), forma por
 * forma (la más cercana a la aguja primero), bloque por bloque (la variante
 * que arranca más cerca). Entre piezas decide cómo se pasa:
 *
 *   - dentro de la misma forma y por dentro → traslado de corrida, sin cortar
 *     (la cara lo tapa);
 *   - por la orilla, si el rodeo es razonable → traslado por la orilla;
 *   - un paso de menos de `trimDesdeMm` → puntada directa, sin cortar;
 *   - lo demás → corte (trim) y salto.
 *
 * El resultado es lo que Wilcom llama «Stop Sequence» más las estadísticas:
 * puntadas, saltos, cortes, colores, medida y un estimado de tiempo.
 *
 * MÓDULO PURO. */

import type { ConfigDePuntadas } from "@/lib/puntadas/config";
import { CONFIG_POR_OMISION } from "@/lib/puntadas/config";
import {
  areaDeForma,
  dist,
  distanciaAOrilla,
  perimetroAbierto,
  remuestrear,
  rutaInterior,
  segmentoDentro,
  type CapaDeHilo,
  type Forma,
  type Pt,
} from "@/lib/puntadas/geometria";
import {
  generarObjeto,
  type CapaDePuntada,
  type PuntoDeTrazo,
  type TipoDeObjeto,
} from "@/lib/puntadas/generadores";

export type TipoDeComando = "stitch" | "jump" | "trim" | "color" | "end";

export type Comando = {
  x: number;
  y: number;
  tipo: TipoDeComando;
  /** Sólo en `stitch`: qué parte del objeto es. */
  capa?: CapaDePuntada;
  /** Índice en `objetos` (stitch y jump). */
  objeto?: number;
};

export type ObjetoDigitalizado = {
  id: number;
  color: number;
  tipo: TipoDeObjeto;
  anguloGrados: number | null;
  anchoMm: number;
  base: string;
  areaMm2: number;
  puntadas: number;
  forma: Forma;
  /** Viene de una capa de detalle (borde): va encima del relleno. */
  encima?: boolean;
};

export type Parada = {
  parada: number;
  /** 1-based, en el orden de las capas que entraron. */
  color: number;
  hex: string;
  rgb: [number, number, number];
  /** El hilo real no se asigna aquí: los hilos del catálogo no traen RGB
   *  medible (hueco declarado en `post-proceso.ts`). */
  hilo: null;
  puntadas: number;
};

export type Estadisticas = {
  puntadas: number;
  saltos: number;
  trims: number;
  colores: number;
  paradas: number;
  anchoMm: number;
  altoMm: number;
  hiloMetros: number;
  /** Estimado con `puntadasPorMinuto` y tiempos muertos de config: externo. */
  minutosEstimados: number;
  porTipo: Record<TipoDeObjeto, number>;
  /** Piezas diminutas que se juntaron con su vecina (`juntarPiezasDiminutas`). */
  piezasJuntadas: number;
};

export type Diseno = {
  comandos: Comando[];
  objetos: ObjetoDigitalizado[];
  paradas: Parada[];
  estadisticas: Estadisticas;
  config: ConfigDePuntadas;
};

const rgbDeHex = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/(.)/g, "$1$1") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

type Pieza = { tipo: "puntadas"; pts: PuntoDeTrazo[] } | { tipo: "salto"; a: Pt };

/** Dónde ya hay cara bordada, en celdas de medio milímetro. Un traslado por
 *  dentro sólo se esconde si pasa por donde la cara TODAVÍA no se borda: si
 *  cruza cara terminada, queda encima, a la vista, como una raya. */
const CELDA_MM = 0.5;
class Rejilla {
  private readonly x0: number;
  private readonly y0: number;
  private readonly w: number;
  private readonly h: number;
  private readonly celdas: Uint8Array;
  constructor(f: Forma) {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const p of f.exterior) {
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    this.x0 = x0 - 1;
    this.y0 = y0 - 1;
    this.w = Math.max(1, Math.ceil((x1 - x0 + 2) / CELDA_MM));
    this.h = Math.max(1, Math.ceil((y1 - y0 + 2) / CELDA_MM));
    this.celdas = new Uint8Array(this.w * this.h);
  }
  private indice(p: Pt): number {
    const i = Math.floor((p.x - this.x0) / CELDA_MM);
    const j = Math.floor((p.y - this.y0) / CELDA_MM);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i;
  }
  marcar(pts: readonly PuntoDeTrazo[]) {
    for (let k = 1; k < pts.length; k += 1) {
      const a = pts[k - 1]!;
      const b = pts[k]!;
      if (a.capa !== "cara" || b.capa !== "cara") continue;
      for (const q of remuestrear([a, b], CELDA_MM / 2)) {
        const i = this.indice(q);
        if (i >= 0) this.celdas[i] = 1;
      }
    }
  }
  tapado(p: Pt): boolean {
    const i = this.indice(p);
    return i >= 0 && this.celdas[i] === 1;
  }
}

/** Cómo pasar de `de` a `a` dentro de una misma forma. */
function traslado(de: Pt, a: Pt, f: Forma, cfg: ConfigDePuntadas, hecho: Rejilla): Pieza {
  const d = dist(de, a);
  if (d < cfg.puntadaMinimaMm) return { tipo: "puntadas", pts: [] };
  const recto = remuestrear([de, a], cfg.corridaLargoMm).slice(1, -1);
  const aLaVista = (p: Pt) => hecho.tapado(p) && distanciaAOrilla(p, f) > 0.6;
  if (segmentoDentro(de, a, f) && !remuestrear([de, a], CELDA_MM).some(aLaVista))
    return { tipo: "puntadas", pts: recto.map((p) => ({ ...p, capa: "traslado" as const })) };
  /* Por la orilla, si el rodeo es razonable; si no, salto. */
  const camino = rutaInterior(de, a, f);
  if (camino && perimetroAbierto(camino) <= 4 * d + 6)
    return {
      tipo: "puntadas",
      pts: remuestrear(camino, cfg.corridaLargoMm)
        .slice(1, -1)
        .map((p) => ({ ...p, capa: "traslado" as const })),
    };
  return { tipo: "salto", a };
}

/** Recorre los grupos de una forma escogiendo, cada vez, el bloque y la
 *  variante que arrancan más cerca de la aguja. */
function rutearObjeto(
  grupos: ReturnType<typeof generarObjeto>["grupos"],
  f: Forma,
  desde: Pt | null,
  cfg: ConfigDePuntadas,
): Pieza[] {
  const piezas: Pieza[] = [];
  let aguja = desde;
  const hecho = new Rejilla(f);
  for (const grupo of grupos) {
    const quedan = [...grupo];
    while (quedan.length) {
      let iMejor = 0;
      let vMejor = 0;
      let dMejor = Infinity;
      quedan.forEach((b, i) =>
        b.variantes.forEach((v, j) => {
          const d = aguja ? dist(aguja, v[0]!) : 0;
          if (d < dMejor) {
            dMejor = d;
            iMejor = i;
            vMejor = j;
          }
        }),
      );
      const pts = quedan.splice(iMejor, 1)[0]!.variantes[vMejor]!;
      if (aguja && piezas.length > 0) piezas.push(traslado(aguja, pts[0]!, f, cfg, hecho));
      piezas.push({ tipo: "puntadas", pts });
      hecho.marcar(pts);
      aguja = pts[pts.length - 1]!;
    }
  }
  return piezas;
}

type Caja = { x0: number; y0: number; x1: number; y1: number };
const cajaDe = (f: Forma): Caja => {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of f.exterior) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x0, y0, x1, y1 };
};

/** JUNTAR LAS PIEZAS DIMINUTAS (2026-10-28). El trazo de una foto parte la
 *  orilla suavizada entre dos colores en islas de décimas de milímetro; cada
 *  isla era un objeto de corrida con su salto y su corte (BIMBO: 75 corridas
 *  y 94 cortes contra 18 de Wilcom). Una pieza de menos de `piezaMinimaMm2`
 *  que queda a `juntarHastaMm` de otra pieza —del mismo color o de otro— se
 *  junta con ella: la cubren la compensación y el grueso del hilo vecino. Las
 *  aisladas (el punto de una «i») se quedan: son dibujo, no orilla. */
export function juntarPiezasDiminutas(
  capas: readonly CapaDeHilo[],
  cfg: Pick<ConfigDePuntadas, "piezaMinimaMm2" | "juntarHastaMm">,
): { capas: CapaDeHilo[]; juntadas: number } {
  const todas = capas.flatMap((c, ic) =>
    c.formas.map((f) => ({ ic, f, area: areaDeForma(f), caja: cajaDe(f), detalle: !!c.detalle })),
  );
  const m = cfg.juntarHastaMm;
  const fuera = new Set<number>();
  todas.forEach((a, i) => {
    if (a.area >= cfg.piezaMinimaMm2 || a.detalle) return;
    const toca = todas.some((b, j) => {
      if (j === i || fuera.has(j)) return false;
      if (b.area < a.area) return false;
      if (
        b.caja.x0 > a.caja.x1 + m ||
        b.caja.x1 < a.caja.x0 - m ||
        b.caja.y0 > a.caja.y1 + m ||
        b.caja.y1 < a.caja.y0 - m
      )
        return false;
      return a.f.exterior.some((p) => distanciaAOrilla(p, b.f) <= m);
    });
    if (toca) fuera.add(i);
  });
  const salida = capas.map((c) => ({
    hex: c.hex,
    formas: [] as Forma[],
    ...(c.detalle ? { detalle: true } : {}),
  }));
  todas.forEach((t, i) => {
    if (!fuera.has(i)) salida[t.ic]!.formas.push(t.f);
  });
  return { capas: salida, juntadas: fuera.size };
}

export function digitalizar(
  capasDeEntrada: readonly CapaDeHilo[],
  config: Partial<ConfigDePuntadas> = {},
): Diseno {
  const cfg: ConfigDePuntadas = { ...CONFIG_POR_OMISION, ...config };
  const { capas, juntadas } = juntarPiezasDiminutas(capasDeEntrada, cfg);
  const comandos: Comando[] = [];
  const objetos: ObjetoDigitalizado[] = [];
  const paradas: Parada[] = [];
  let aguja = null as Pt | null;
  let ultimo = null as TipoDeComando | null;
  const empujar = (c: Comando) => {
    comandos.push(c);
    ultimo = c.tipo;
  };

  /** Puntada a `p`, partida si pasa del tope y descartada si cae en el mismo
   *  hoyo. */
  const puntada = (p: PuntoDeTrazo, objeto: number) => {
    if (!aguja) {
      empujar({ x: p.x, y: p.y, tipo: "jump", objeto });
      aguja = p;
      return;
    }
    const d = dist(aguja, p);
    if (d < cfg.puntadaMinimaMm) return;
    const pasos = remuestrear([aguja, p], cfg.puntadaMaximaMm).slice(1);
    for (const q of pasos) empujar({ x: q.x, y: q.y, tipo: "stitch", capa: p.capa, objeto });
    aguja = p;
  };
  const saltar = (p: Pt, objeto: number) => {
    if (aguja && dist(aguja, p) < cfg.puntadaMinimaMm) return;
    if (aguja && dist(aguja, p) > cfg.trimDesdeMm && ultimo === "stitch")
      empujar({ x: aguja.x, y: aguja.y, tipo: "trim" });
    if (aguja && dist(aguja, p) <= cfg.trimDesdeMm) {
      puntada({ ...p, capa: "traslado" }, objeto);
      return;
    }
    empujar({ x: p.x, y: p.y, tipo: "jump", objeto });
    aguja = p;
  };

  capas.forEach((capa, iColor) => {
    if (capa.formas.length === 0) return;
    if (paradas.length > 0) {
      if (ultimo === "stitch") empujar({ x: aguja!.x, y: aguja!.y, tipo: "trim" });
      empujar({ x: aguja!.x, y: aguja!.y, tipo: "color" });
    }
    const inicioDeParada = comandos.length;
    const quedan = [...capa.formas];
    while (quedan.length) {
      /* La forma cuya orilla queda más cerca de la aguja. */
      let iMejor = 0;
      let dMejor = Infinity;
      quedan.forEach((f, i) => {
        if (!aguja) return;
        for (const p of f.exterior) {
          const d = dist(aguja, p);
          if (d < dMejor) {
            dMejor = d;
            iMejor = i;
          }
        }
      });
      const forma = quedan.splice(iMejor, 1)[0]!;
      /* Un borde (detalle) de más de un hilo de ancho ya no se recorre con
       * corrida por sus dos orillas —dejaría el centro sin hilo—: va en satín
       * angosto. */
      const gen = generarObjeto(
        forma,
        capa.detalle ? { ...cfg, corridaMaxAnchoMm: cfg.corridaDetalleMm } : cfg,
      );
      const id = objetos.length;
      const antes = comandos.length;
      const piezas = rutearObjeto(gen.grupos, forma, aguja, cfg);
      let primera = true;
      for (const pieza of piezas) {
        if (pieza.tipo === "salto") {
          saltar(pieza.a, id);
          continue;
        }
        pieza.pts.forEach((p, k) => {
          if (primera && k === 0) {
            saltar(p, id);
            primera = false;
          } else puntada(p, id);
        });
      }
      objetos.push({
        id,
        color: iColor + 1,
        tipo: gen.tipo,
        anguloGrados: gen.anguloGrados,
        anchoMm: Number(gen.anchoMm.toFixed(2)),
        base: gen.base,
        areaMm2: Number(areaDeForma(forma).toFixed(2)),
        puntadas: comandos.slice(antes).filter((c) => c.tipo === "stitch").length,
        forma,
        ...(capa.detalle ? { encima: true } : {}),
      });
    }
    paradas.push({
      parada: paradas.length + 1,
      color: iColor + 1,
      hex: capa.hex,
      rgb: rgbDeHex(capa.hex),
      hilo: null,
      puntadas: comandos.slice(inicioDeParada).filter((c) => c.tipo === "stitch").length,
    });
  });
  if (aguja) {
    const a: Pt = aguja;
    if (ultimo === "stitch") empujar({ x: a.x, y: a.y, tipo: "trim" });
    empujar({ x: a.x, y: a.y, tipo: "end" });
  }
  return {
    comandos,
    objetos,
    paradas,
    estadisticas: { ...estadisticasDe(comandos, objetos, cfg), piezasJuntadas: juntadas },
    config: cfg,
  };
}

export function estadisticasDe(
  comandos: readonly Comando[],
  objetos: readonly ObjetoDigitalizado[],
  cfg: ConfigDePuntadas,
): Estadisticas {
  return { ...estadisticasSinJuntar(comandos, objetos, cfg), piezasJuntadas: 0 };
}

function estadisticasSinJuntar(
  comandos: readonly Comando[],
  objetos: readonly ObjetoDigitalizado[],
  cfg: ConfigDePuntadas,
): Omit<Estadisticas, "piezasJuntadas"> {
  let puntadas = 0;
  let saltos = 0;
  let trims = 0;
  let cambios = 0;
  let hilo = 0;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let previo: Comando | null = null;
  for (const c of comandos) {
    if (c.tipo === "stitch") {
      puntadas += 1;
      if (previo) hilo += dist(previo, c);
      x0 = Math.min(x0, c.x);
      y0 = Math.min(y0, c.y);
      x1 = Math.max(x1, c.x);
      y1 = Math.max(y1, c.y);
    } else if (c.tipo === "jump") saltos += 1;
    else if (c.tipo === "trim") trims += 1;
    else if (c.tipo === "color") cambios += 1;
    previo = c;
  }
  const porTipo: Record<TipoDeObjeto, number> = {
    tatami: 0,
    satin: 0,
    "satin-anillo": 0,
    corrida: 0,
  };
  for (const o of objetos) porTipo[o.tipo] += 1;
  const colores = new Set(objetos.map((o) => o.color)).size;
  return {
    puntadas,
    saltos,
    trims,
    colores,
    paradas: comandos.length ? cambios + 1 : 0,
    anchoMm: puntadas ? Number((x1 - x0).toFixed(1)) : 0,
    altoMm: puntadas ? Number((y1 - y0).toFixed(1)) : 0,
    hiloMetros: Number((hilo / 1000).toFixed(2)),
    minutosEstimados: Number(
      (
        puntadas / cfg.puntadasPorMinuto +
        (trims * cfg.segundosPorTrim + cambios * cfg.segundosPorCambioDeHilo) / 60
      ).toFixed(1),
    ),
    porTipo,
  };
}
