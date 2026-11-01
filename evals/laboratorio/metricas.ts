/* LABORATORIO · la DEFINICIÓN de cada métrica, en un solo lugar.
 *
 * El corredor (`correr-banco.ts --resumir`) y el juez (`juez.ts`) recalculan
 * todo desde los datos crudos por caso + `banco.json`: si una definición
 * cambia aquí, cualquier corrida vieja se re-mide sin volver a correr el
 * pipeline (mientras sus filas traigan lo que la métrica necesita).
 *
 * Reglas de denominador (v38 · T3): un caso que la métrica debía medir y no se
 * pudo medir CUENTA COMO FALLO; nunca se cae del denominador.
 *  - fallo del pipeline (excepción) → mal en hayLogo, caja, máscara, colores,
 *    determinismo.
 *  - máscara: «sin contorno» (el pipeline vio logo y no dio vector) → IoU 0;
 *    «el pre-análisis deformó la foto» → fallo también, pero se cuenta aparte
 *    como «no medible por el laboratorio» para que se lea.
 *  - nColores: sin vector (null) → fallo; se desglosa sobra / falta / sin vector.
 *
 * Caja (por qué cambió): en rotadas y en perspectiva la referencia vieja era la
 * envolvente de la caja deformada, que es sólo COTA SUPERIOR (un logo redondo
 * girado 45° llena ~70 % de ella; el techo de IoU quedaba en ~0.65 aunque el
 * pipeline acertara exacto, p. ej. var-06-rotada-1). Ahora la referencia es el
 * intervalo [cajaMin, caja] y el caso se juzga contra la caja ADMISIBLE más
 * cercana a la del pipeline (`cajaAdmisible`). En casos ajustados cajaMin =
 * caja y esto es el IoU de siempre.
 *
 * Varios logos (por qué cambió): antes se comparaba la caja ÚNICA del pipeline
 * contra la envolvente de 2–3 logotipos separados: 0 % por construcción. Ahora:
 *  - caja (varios): IoU de la caja principal contra el logotipo de referencia
 *    con el que mejor empata (el pipeline toma UNO; doc 10 §«Varias marcas»).
 *  - recall de logos: fracción de logotipos de referencia que alguna caja del
 *    pipeline cubre con IoU ≥ IOU_EMPAREJAR. Necesita `cajas` por caso; filas
 *    viejas sólo traen la principal → el recall sale como COTA INFERIOR y se dice.
 *  - nLogos exacto: nLogos del pipeline == nLogos de referencia. */

import { type Caja4, type CasoDelBanco, iouCaja } from "./comun";
import * as M from "./metas";
import { deltaE2000 } from "@/lib/hilos-mapa";

/* ── I1 · colores contra la verdad, precisión de «listo» y «útil para bordar» ──
 *
 * colores exacto: nº de capas == referencia y, si el caso trae su paleta
 *   verdadera (`paletaVerdad`, sólo sintéticos con PNG verdadero), cada color
 *   verdadero tiene una capa a ΔE00 ≤ DELTA_E_A_UN_HILO.
 * colores a un hilo: lo mismo con |capas − referencia| ≤ HILOS_DE_HOLGURA.
 *   Ambos exigen que la caja haya tocado el logotipo (IOU_DE_DETECCION).
 * bien de verdad (por caso con logo): caja ≥ IOU_CAJA_ACIERTO, máscara ≥
 *   IOU_MASCARA_ACIERTO cuando se mide, colores a un hilo cuando se conocen.
 *   Un caso SIN logo nunca está bien si sale «listo».
 * precisión de «listo»: bien de verdad / casos que salen «listo» (lo que el
 *   mostrador ofrece). Se reporta con cuántos se ofrecen (cobertura).
 * útil para bordar (casos con logo): sale «listo» Y está bien de verdad Y el
 *   vector es razonable: no es un rectángulo, nodos ≤ MAX_NODOS, y silueta y
 *   orilla contra la verdad pasan cuando el caso la trae. */
const hexARgb = (h: string) => ({
  r: parseInt(h.slice(1, 3), 16),
  g: parseInt(h.slice(3, 5), 16),
  b: parseInt(h.slice(5, 7), 16),
});
export function paletaCubreLaVerdad(r: Resultado): boolean | null {
  if (!r.paletaVerdad?.length) return null;
  if (!r.paleta?.length) return false;
  return r.paletaVerdad.every((v) =>
    r.paleta!.some((p) => deltaE2000(hexARgb(v), hexARgb(p)) <= M.DELTA_E_A_UN_HILO),
  );
}
export function coloresDelCaso(r: Resultado, c: CasoDelBanco, holgura: number): boolean | null {
  if (c.ref.nColores === null) return null;
  const iou = iouDelCaso(r, c);
  if (r.fallo || r.nColores === null || (iou !== null && iou < M.IOU_DE_DETECCION)) return false;
  if (Math.abs(r.nColores - c.ref.nColores) > holgura) return false;
  return paletaCubreLaVerdad(r) !== false;
}
export function bienDeVerdad(r: Resultado, c: CasoDelBanco): boolean {
  if (!c.ref.hayLogo || r.fallo) return false;
  const k = chequeos(r, c);
  return (
    k.caja !== false && k.mascara !== false && coloresDelCaso(r, c, M.HILOS_DE_HOLGURA) !== false
  );
}
export function utilParaBordar(r: Resultado, c: CasoDelBanco): boolean | null {
  if (!c.ref.hayLogo) return null;
  if (r.estado !== "listo" || !bienDeVerdad(r, c)) return false;
  const v = chequeosVector(r, c);
  return v.nodos === true && !v.rectangulo && v.silueta !== false && v.orilla !== false;
}

export type Resultado = {
  id: string;
  split: string;
  categoria: string;
  tipo: string;
  hayLogoRef: boolean;
  nLogosRef: number;
  nColoresRef: number | null;
  hayLogo: boolean;
  nLogos: number;
  caja: Caja4 | null;
  /** Todas las cajas que propone el pipeline (las que guían). Ausente en corridas viejas. */
  cajas?: Caja4[] | null;
  iouCaja: number | null;
  iouMascara: number | null;
  motivoSinIouMascara: string | null;
  nColores: number | null;
  estado: string;
  detector: string;
  ms: number;
  sha256: string[];
  determinista: boolean;
  fallo: string | null;
  /** El vector entregado (null = no hubo SVG). Ausente en corridas viejas. */
  vector?: VectorDelCaso | null;
  /* ── I1 (ausentes en corridas viejas) ── */
  /** ms por etapa: `detector` y `localizar` medidos por el corredor; el resto, `etapas[].ms` del pipeline. */
  etapasMs?: Record<string, number>;
  /** Motivos de «volver a tomar» que dio el pipeline (vacío si no lo pidió). */
  motivosVolverATomar?: string[];
  volverATomar?: string[];
  /** ids de los problemas del pre-análisis. */
  problemas?: string[];
  /** hex de las capas entregadas y de la verdad (sólo casos con `verdad`). */
  paleta?: string[] | null;
  paletaVerdad?: string[] | null;
};

type Geo = {
  iouSilueta: number | null;
  orillaP95: number | null;
  orillaP95Max: number;
  huecos: number;
  huecosOriginal: number;
  huecosVector: number;
};
export type VectorDelCaso = {
  /** estado «listo»: el mostrador lo ofrece. */
  ofrecido: boolean;
  veredicto: string | null;
  nodos: number | null;
  /** contra el raster limpio (lo que ve la compuerta) */
  compuerta: Geo | null;
  /** contra la forma VERDADERA del caso (sólo casos con `verdad`) */
  verdad: (Geo & { orillaMedia: number | null }) | null;
  motivoSinVerdad: string | null;
};

/* ── El vector entregado ──────────────────────────────────────────────────
 * Denominador: casos CON logo que traen verdad (hoy, baja-resolucion). Sin
 * vector, o con vector que no se pudo medir contra la verdad, CUENTA COMO
 * FALLO (regla T3). Nodos: sobre los casos con logo que entregan vector.
 * «Ofrecido no fiel»: todo vector en «listo» cuya compuerta no dijo «fiel».
 * «Fiel sin logo»: vector «fiel» en un caso sin logo (en la referencia o según
 * el propio pipeline) — el rectángulo de
 * NODOS_DE_RECTANGULO nodos que la compuerta aprueba (bug reportado). */
export type ChequeosVector = {
  silueta: boolean | null;
  orilla: boolean | null;
  huecos: boolean | null;
  nodos: boolean | null;
  ofrecidoNoFiel: boolean;
  fielSinLogo: boolean;
  rectangulo: boolean;
};
export function chequeosVector(r: Resultado, c: CasoDelBanco): ChequeosVector {
  const v = r.vector ?? null,
    g = v?.verdad ?? null,
    conVerdad = c.ref.hayLogo && !!c.verdad;
  return {
    silueta: conVerdad ? !r.fallo && !!g && (g.iouSilueta ?? 0) >= M.META_IOU_SILUETA : null,
    orilla: conVerdad
      ? !r.fallo && !!g && g.orillaP95 !== null && g.orillaP95 <= g.orillaP95Max
      : null,
    huecos: conVerdad
      ? !r.fallo && !!g && g.huecosVector === g.huecosOriginal && g.huecos >= 1
      : null,
    /* Un rectángulo trivial (≤ NODOS_DE_RECTANGULO) NO es un vector con pocos
     * nodos: es la falla de no haber encontrado el logotipo, y cuenta como
     * falla. Antes contaba como acierto de «nodos ≤ 300» y quitar ese defecto
     * hacía bajar la métrica (2026-10-04, candidato v11). */
    nodos:
      c.ref.hayLogo && v
        ? v.nodos !== null && v.nodos > M.NODOS_DE_RECTANGULO && v.nodos <= M.MAX_NODOS
        : null,
    ofrecidoNoFiel: !!v && v.ofrecido && v.veredicto !== "fiel",
    /* sin logo en la referencia O sin logo según el propio pipeline, y aun así
     * un vector «fiel»: reproducido en baja-48-roga-placa y baja-48-bar-negro
     * (hayLogo=no, SVG de 4 nodos, compuerta «fiel»). */
    fielSinLogo: (!c.ref.hayLogo || !r.hayLogo) && !!v && v.veredicto === "fiel",
    rectangulo: !!v && v.nodos !== null && v.nodos <= M.NODOS_DE_RECTANGULO,
  };
}
export type GrupoVector = {
  n: number;
  conVector: number;
  silueta: Tasa;
  orilla: Tasa;
  huecos: Tasa;
  nodos: Tasa;
  ofrecidoNoFiel: number;
  fielSinLogo: number;
  rectangulos: number;
  medidos: number;
};
function grupoVector(par: { r: Resultado; c: CasoDelBanco }[]): GrupoVector {
  const k = par.map((p) => chequeosVector(p.r, p.c));
  return {
    n: par.length,
    /** filas que traen el campo `vector` (corridas viejas no lo traen) */
    medidos: par.filter((p) => p.r.vector !== undefined).length,
    conVector: par.filter((p) => p.r.vector).length,
    silueta: tasa(k.map((x) => x.silueta)),
    orilla: tasa(k.map((x) => x.orilla)),
    huecos: tasa(k.map((x) => x.huecos)),
    nodos: tasa(k.map((x) => x.nodos)),
    ofrecidoNoFiel: k.filter((x) => x.ofrecidoNoFiel).length,
    fielSinLogo: k.filter((x) => x.fielSinLogo).length,
    rectangulos: k.filter((x) => x.rectangulo).length,
  };
}

/** La caja dentro de [L, U] más parecida a B: cada borde de B se acota a su
 *  intervalo admisible (x0 ∈ [U.x0, L.x0], x1 ∈ [L.x1, U.x1], igual en y). */
export function cajaAdmisible(B: Caja4, U: Caja4, L: Caja4 | null | undefined): Caja4 {
  if (!L) return U;
  const cl = (v: number, a: number, b: number) =>
    Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b));
  return [
    cl(B[0], U[0], Math.min(L[0], U[2])),
    cl(B[1], U[1], Math.min(L[1], U[3])),
    cl(B[2], Math.max(L[2], U[0]), U[2]),
    cl(B[3], Math.max(L[3], U[1]), U[3]),
  ];
}

/** IoU de caja de UN caso con la definición vigente; null si el caso no tiene caja de referencia. */
export function iouDelCaso(r: Resultado, c: CasoDelBanco): number | null {
  if (!c.ref.hayLogo || !c.ref.caja) return null;
  if (r.fallo || !r.hayLogo || !r.caja) return 0;
  if (c.categoria === "varios") return Math.max(0, ...c.ref.cajas.map((k) => iouCaja(r.caja!, k)));
  return iouCaja(r.caja, cajaAdmisible(r.caja, c.ref.caja, c.ref.cajaMin));
}
/** Logotipos de referencia cubiertos (IoU ≥ IOU_EMPAREJAR) por alguna caja del pipeline. */
export function logosEmparejados(
  r: Resultado,
  c: CasoDelBanco,
): { hechos: number; de: number; completo: boolean } {
  const de = c.ref.cajas.length;
  const mias = r.fallo || !r.hayLogo ? [] : (r.cajas ?? (r.caja ? [r.caja] : []));
  const usadas = new Set<number>();
  let hechos = 0;
  for (const k of c.ref.cajas) {
    let mejor = -1,
      iou = M.IOU_EMPAREJAR;
    mias.forEach((b, i) => {
      const v = iouCaja(b, k);
      if (!usadas.has(i) && v >= iou) {
        iou = v;
        mejor = i;
      }
    });
    if (mejor >= 0) {
      usadas.add(mejor);
      hechos += 1;
    }
  }
  return { hechos, de, completo: r.cajas !== undefined && r.cajas !== null };
}

export type Chequeos = {
  hayLogo: boolean;
  caja: boolean | null;
  mascara: boolean | null;
  nColores: boolean | null;
};
/** Qué pasa y qué no en un caso: lo que el juez compara caso por caso en validación. */
export function chequeos(r: Resultado, c: CasoDelBanco): Chequeos {
  const iou = iouDelCaso(r, c);
  return {
    /* Con logo, «sí hay» solo acierta si la caja lo tocó (IOU_DE_DETECCION):
     * señalar otra cosa y darlo por «listo» es peor que pedir otra foto. */
    hayLogo:
      !r.fallo &&
      r.hayLogo === c.ref.hayLogo &&
      (!c.ref.hayLogo || iou === null || iou >= M.IOU_DE_DETECCION),
    caja: iou === null ? null : iou >= M.IOU_CAJA_ACIERTO,
    /* varios: la máscara de referencia es la UNIÓN de 2–3 logotipos y el pipeline
     * toma uno → 0 por construcción. No se mide aquí (lo cubren caja y recall);
     * la máscara por logotipo pide guardar la máscara del pipeline: PENDIENTE. */
    mascara:
      c.mascara && c.categoria !== "varios"
        ? !r.fallo && r.iouMascara !== null && r.iouMascara >= M.IOU_MASCARA_ACIERTO
        : null,
    /* Los colores son «del logotipo» solo si se leyeron sobre él: con la caja
     * fuera (IoU < IOU_DE_DETECCION), atinar el número es casualidad y
     * cuenta como fallo. Antes de esta regla val-03 «acertaba» 4 colores
     * leídos de media mochila (IoU 0.08). */
    nColores:
      c.ref.nColores === null
        ? null
        : !r.fallo && r.nColores === c.ref.nColores && (iou === null || iou >= M.IOU_DE_DETECCION),
  };
}

const tasa = (xs: (boolean | null)[]) => {
  const v = xs.filter((x): x is boolean => x !== null);
  return { tasa: v.length ? v.filter(Boolean).length / v.length : NaN, n: v.length };
};
export type Tasa = ReturnType<typeof tasa>;
export type Grupo = {
  n: number;
  hayLogo: Tasa;
  caja: Tasa;
  mascara: Tasa;
  nColores: Tasa;
  precisionListo: Tasa;
  utilParaBordar: Tasa;
  coloresAUnHilo: Tasa;
};

function grupo(par: { r: Resultado; c: CasoDelBanco; k: Chequeos }[]): Grupo {
  return {
    n: par.length,
    hayLogo: tasa(par.map((p) => p.k.hayLogo)),
    caja: tasa(par.map((p) => p.k.caja)),
    mascara: tasa(par.map((p) => p.k.mascara)),
    nColores: tasa(par.map((p) => p.k.nColores)),
    precisionListo: tasa(
      par.filter((p) => p.r.estado === "listo").map((p) => bienDeVerdad(p.r, p.c)),
    ),
    utilParaBordar: tasa(par.map((p) => utilParaBordar(p.r, p.c))),
    coloresAUnHilo: tasa(par.map((p) => coloresDelCaso(p.r, p.c, M.HILOS_DE_HOLGURA))),
  };
}

/** Tiempos por etapa (I1): mediana y p95 de cada etapa sobre las filas que la traen. */
function tiemposPorEtapa(filas: Resultado[]) {
  const por: Record<string, number[]> = {};
  for (const r of filas)
    for (const [k, v] of Object.entries(r.etapasMs ?? {})) (por[k] ??= []).push(v);
  return Object.fromEntries(
    Object.entries(por).map(([k, xs]) => {
      xs.sort((a, b) => a - b);
      const q = (p: number) => xs[Math.min(xs.length - 1, Math.floor(xs.length * p))]!;
      return [
        k,
        {
          n: xs.length,
          mediana: q(0.5),
          p95: q(0.95),
          max: xs[xs.length - 1]!,
          total: xs.reduce((a, b) => a + b, 0),
        },
      ];
    }),
  );
}

export function calcular(filas: Resultado[], casos: CasoDelBanco[]) {
  const porId = new Map(casos.map((c) => [c.id, c]));
  const par = filas
    .filter((r) => porId.has(r.id))
    .map((r) => ({ r, c: porId.get(r.id)!, k: chequeos(r, porId.get(r.id)!) }));
  const ok = par.filter((p) => !p.r.fallo);
  const sinLogo = par.filter((p) => !p.c.ref.hayLogo);
  const conLogo = par.filter((p) => p.c.ref.hayLogo);
  const varios = par.filter((p) => p.c.categoria === "varios");
  const emp = varios.map((p) => logosEmparejados(p.r, p.c));
  const conCol = par.filter((p) => p.c.ref.nColores !== null);
  const conMasc = par.filter((p) => p.c.mascara && p.c.categoria !== "varios");
  const tiempos = ok.map((p) => p.r.ms).sort((a, b) => a - b);
  const pc = (q: number) =>
    tiempos.length ? tiempos[Math.min(tiempos.length - 1, Math.floor(tiempos.length * q))]! : NaN;
  const global = grupo(par);
  const agrupar = (f: (p: (typeof par)[number]) => string) =>
    Object.fromEntries(
      [...new Set(par.map(f))].sort().map((g) => [g, grupo(par.filter((p) => f(p) === g))]),
    );
  return {
    medidos: par.length,
    fallos: par.length - ok.length,
    hayLogo: global.hayLogo,
    inventadosEnSinLogo: {
      n: sinLogo.filter((p) => p.r.hayLogo).length,
      de: sinLogo.length,
      /** de ésos, cuántos el pipeline llevó hasta «listo» (vector entregado) */
      hastaListo: sinLogo.filter((p) => p.r.hayLogo && p.r.estado === "listo").length,
      enFondoSolo: sinLogo.filter((p) => p.r.hayLogo && /^fondo solo/.test(p.c.que)).length,
      enTextoSuelto: sinLogo.filter((p) => p.r.hayLogo && /^texto suelto/.test(p.c.que)).length,
    },
    iouCaja: global.caja,
    /** Sólo informativo: la métrica VIEJA (envolvente, sin cotas) para leer el cambio. */
    iouCajaEnvolvente: tasa(
      par
        .filter((p) => p.c.ref.caja)
        .map(
          (p) =>
            !p.r.fallo &&
            p.r.hayLogo &&
            !!p.r.caja &&
            iouCaja(p.r.caja, p.c.ref.caja!) >= M.IOU_CAJA_ACIERTO,
        ),
    ),
    recallLogos: {
      tasa:
        emp.reduce((a, e) => a + e.hechos, 0) /
        Math.max(
          1,
          emp.reduce((a, e) => a + e.de, 0),
        ),
      n: emp.reduce((a, e) => a + e.de, 0),
      cotaInferior: emp.some((e) => !e.completo),
    },
    nLogosExacto: tasa(
      conLogo.map((p) => !p.r.fallo && p.r.hayLogo && p.r.nLogos === p.c.ref.nLogos),
    ),
    nLogosExactoVarios: tasa(varios.map((p) => !p.r.fallo && p.r.nLogos === p.c.ref.nLogos)),
    iouMascara: global.mascara,
    mascaraSinMedir: Object.entries(
      conMasc
        .filter((p) => p.r.iouMascara === null)
        .reduce<Record<string, number>>((a, p) => {
          const m = p.r.fallo ? "falló" : (p.r.motivoSinIouMascara ?? "?");
          a[m] = (a[m] ?? 0) + 1;
          return a;
        }, {}),
    ),
    nColores: global.nColores,
    nColoresDesglose: {
      exacto: conCol.filter((p) => p.k.nColores).length,
      sobra: conCol.filter(
        (p) => !p.r.fallo && p.r.nColores !== null && p.r.nColores > p.c.ref.nColores!,
      ).length,
      falta: conCol.filter(
        (p) => !p.r.fallo && p.r.nColores !== null && p.r.nColores < p.c.ref.nColores!,
      ).length,
      sinVector: conCol.filter((p) => p.r.fallo || p.r.nColores === null).length,
    },
    determinismo: tasa(par.map((p) => !p.r.fallo && p.r.determinista)),
    /* ── I1 ── */
    precisionListo: global.precisionListo,
    /** cuántos se ofrecen («listo») de los casos con logo y en sin-logo */
    ofrecidos: {
      conLogo: conLogo.filter((p) => p.r.estado === "listo").length,
      deConLogo: conLogo.length,
      sinLogo: sinLogo.filter((p) => p.r.estado === "listo").length,
    },
    utilParaBordar: global.utilParaBordar,
    coloresExacto: tasa(par.map((p) => coloresDelCaso(p.r, p.c, 0))),
    coloresAUnHilo: global.coloresAUnHilo,
    /** de los casos que traen paleta verdadera: ¿cada color verdadero tiene una capa a ΔE00 ≤ DELTA_E_A_UN_HILO? */
    paletaCubre: tasa(par.filter((p) => p.c.ref.hayLogo).map((p) => paletaCubreLaVerdad(p.r))),
    /** motivo de «volver a tomar» por caso, contado (corridas viejas no lo traen) */
    motivosVolverATomar: par
      .filter((p) => p.r.estado === "volver-a-tomar")
      .reduce<Record<string, number>>((a, p) => {
        const ms =
          p.r.motivosVolverATomar === undefined
            ? ["corrida vieja"]
            : p.r.motivosVolverATomar.length
              ? p.r.motivosVolverATomar
              : ["sin motivo"];
        for (const m of ms) a[m] = (a[m] ?? 0) + 1;
        return a;
      }, {}),
    tiemposPorEtapa: tiemposPorEtapa(ok.map((p) => p.r)),
    porSplit: agrupar((p) => p.c.split),
    p95Ms: pc(0.95),
    medianaMs: pc(0.5),
    vector: grupoVector(par),
    vectorPorCategoria: Object.fromEntries(
      [...new Set(par.map((p) => p.c.categoria))]
        .sort()
        .map((g) => [g, grupoVector(par.filter((p) => p.c.categoria === g))]),
    ),
    /** baja-resolucion por lado del logotipo (sale del id: baja-<lado>-…) */
    vectorPorLado: Object.fromEntries(
      [
        ...new Set(
          par.filter((p) => p.c.categoria === "baja-resolucion").map((p) => p.c.id.split("-")[1]!),
        ),
      ]
        .sort((a, b) => Number(a) - Number(b) || a.localeCompare(b))
        .map((l) => [
          l,
          grupoVector(
            par.filter((p) => p.c.categoria === "baja-resolucion" && p.c.id.split("-")[1] === l),
          ),
        ]),
    ),
    porCategoria: agrupar((p) => p.c.categoria),
    porTipo: agrupar((p) => p.c.tipo),
    validacion: Object.fromEntries(
      par.filter((p) => p.c.split === "validacion").map((p) => [p.r.id, p.k]),
    ),
  };
}
export type Metricas = ReturnType<typeof calcular>;

/** Las métricas globales que el juez compara, con su sentido. «tasa» = 0–1. */
export const METRICAS_GLOBALES = {
  hayLogo: (m: Metricas) => m.hayLogo.tasa,
  iouCaja: (m: Metricas) => m.iouCaja.tasa,
  recallLogos: (m: Metricas) => m.recallLogos.tasa,
  nLogos: (m: Metricas) => m.nLogosExacto.tasa,
  iouMascara: (m: Metricas) => m.iouMascara.tasa,
  nColores: (m: Metricas) => m.nColores.tasa,
  determinismo: (m: Metricas) => m.determinismo.tasa,
  precisionListo: (m: Metricas) => m.precisionListo.tasa,
  utilParaBordar: (m: Metricas) => m.utilParaBordar.tasa,
  coloresExacto: (m: Metricas) => m.coloresExacto.tasa,
  coloresAUnHilo: (m: Metricas) => m.coloresAUnHilo.tasa,
  vectorSilueta: (m: Metricas) => m.vector.silueta.tasa,
  vectorOrilla: (m: Metricas) => m.vector.orilla.tasa,
  vectorHuecos: (m: Metricas) => m.vector.huecos.tasa,
  vectorNodos: (m: Metricas) => m.vector.nodos.tasa,
} as const;

/** Tabla del vector por grupo (la usan el resumen y el juez). */
export function tablaVector(titulo: string, g: Record<string, GrupoVector>) {
  return [
    `| ${titulo} | n | con vector | silueta ≥ ${M.META_IOU_SILUETA} | orilla p95 en tol. | huecos exactos | nodos ≤ ${M.MAX_NODOS} | ofrecido no fiel | fiel sin logo | ≤${M.NODOS_DE_RECTANGULO} nodos |`,
    "|---|---|---|---|---|---|---|---|---|---|",
    ...Object.entries(g).map(
      ([k, v]) =>
        `| ${k} | ${v.n}${v.medidos < v.n ? ` (${v.medidos} con campo)` : ""} | ${v.conVector} | ${ft(v.silueta)} | ${ft(v.orilla)} | ${ft(v.huecos)} | ${ft(v.nodos)} | ${v.ofrecidoNoFiel} | ${v.fielSinLogo} | ${v.rectangulos} |`,
    ),
  ];
}
export const METRICAS_DE_GRUPO = [
  "hayLogo",
  "caja",
  "mascara",
  "nColores",
  "precisionListo",
  "utilParaBordar",
  "coloresAUnHilo",
] as const;

const f = (x: number) => (Number.isNaN(x) ? "—" : `${(x * 100).toFixed(1)} %`);
const ft = (t: Tasa) => `${f(t.tasa)} (n=${t.n})`;

export function resumenMd(etiqueta: string, m: Metricas, total: number) {
  const c = m.nColoresDesglose,
    inv = m.inventadosEnSinLogo;
  const filas = [
    [
      "hayLogo correcto",
      ft(m.hayLogo),
      `≥ ${M.META_HAY_LOGO * 100} %`,
      m.hayLogo.tasa >= M.META_HAY_LOGO,
    ],
    [
      "inventados en sin-logo",
      `${inv.n} de ${inv.de} (fondo solo ${inv.enFondoSolo}, texto suelto ${inv.enTextoSuelto}; hasta «listo» ${inv.hastaListo})`,
      `${M.META_INVENTADOS_EN_SIN_LOGO}`,
      inv.n <= M.META_INVENTADOS_EN_SIN_LOGO,
    ],
    [
      `IoU caja ≥ ${M.IOU_CAJA_ACIERTO} (cotas; varios = mejor empate)`,
      `${ft(m.iouCaja)} · métrica vieja (envolvente): ${f(m.iouCajaEnvolvente.tasa)}`,
      `≥ ${M.META_IOU_CAJA * 100} %`,
      m.iouCaja.tasa >= M.META_IOU_CAJA,
    ],
    [
      `recall de logos (varios, IoU ≥ ${M.IOU_EMPAREJAR})`,
      `${f(m.recallLogos.tasa)} (n=${m.recallLogos.n} logos)${m.recallLogos.cotaInferior ? " COTA INFERIOR: corrida sin cajas[]" : ""}`,
      "—",
      null,
    ],
    ["nLogos exacto", `${ft(m.nLogosExacto)} · en varios ${ft(m.nLogosExactoVarios)}`, "—", null],
    [
      `IoU máscara ≥ ${M.IOU_MASCARA_ACIERTO} (sin medir = fallo)`,
      ft(m.iouMascara),
      `≥ ${M.META_IOU_MASCARA * 100} %`,
      m.iouMascara.tasa >= M.META_IOU_MASCARA,
    ],
    [
      "nColores exacto (sin vector = fallo)",
      `${ft(m.nColores)} · sobra ${c.sobra}, falta ${c.falta}, sin vector ${c.sinVector}`,
      `≥ ${M.META_N_COLORES * 100} %`,
      m.nColores.tasa >= M.META_N_COLORES,
    ],
    ["determinismo", ft(m.determinismo), "100 %", m.determinismo.tasa >= M.META_DETERMINISMO],
    [
      "precisión de «listo» (bien de verdad / ofrecidos)",
      `${ft(m.precisionListo)} · ofrecidos ${m.ofrecidos.conLogo} de ${m.ofrecidos.deConLogo} con logo, ${m.ofrecidos.sinLogo} en sin-logo`,
      `≥ ${M.META_PRECISION_LISTO * 100} %`,
      m.precisionListo.n ? m.precisionListo.tasa >= M.META_PRECISION_LISTO : null,
    ],
    ["útil para bordar (casos con logo)", ft(m.utilParaBordar), "—", null],
    [
      `colores exacto / a un hilo (±${M.HILOS_DE_HOLGURA}; paleta ΔE00 ≤ ${M.DELTA_E_A_UN_HILO} cuando hay verdad)`,
      `${ft(m.coloresExacto)} / ${ft(m.coloresAUnHilo)} · paleta cubre la verdad ${ft(m.paletaCubre)}`,
      "—",
      null,
    ],
    [
      "p95 por caso",
      `${(m.p95Ms / 1000).toFixed(1)} s (mediana ${(m.medianaMs / 1000).toFixed(1)} s)`,
      `≤ ${M.META_P95_MS / 1000} s`,
      m.p95Ms <= M.META_P95_MS,
    ],
    ["texto", "HUECO DECLARADO: sin OCR en el repo", "—", null],
    [
      `vector · silueta vs VERDAD ≥ ${M.META_IOU_SILUETA} (sin vector = fallo)`,
      ft(m.vector.silueta),
      `≥ ${M.META_IOU_SILUETA * 100} %`,
      m.vector.silueta.n ? m.vector.silueta.tasa >= M.META_IOU_SILUETA : null,
    ],
    [
      "vector · orilla p95 vs VERDAD en tolerancia",
      ft(m.vector.orilla),
      `≥ ${M.META_ORILLA_P95 * 100} %`,
      m.vector.orilla.n ? m.vector.orilla.tasa >= M.META_ORILLA_P95 : null,
    ],
    [
      "vector · huecos exactos vs VERDAD",
      ft(m.vector.huecos),
      `≥ ${M.META_HUECOS_EXACTOS * 100} %`,
      m.vector.huecos.n ? m.vector.huecos.tasa >= M.META_HUECOS_EXACTOS : null,
    ],
    [
      `vector · nodos ≤ ${M.MAX_NODOS}`,
      ft(m.vector.nodos),
      `≥ ${M.META_NODOS * 100} %`,
      m.vector.nodos.n ? m.vector.nodos.tasa >= M.META_NODOS : null,
    ],
    [
      "vector ofrecido («listo») con veredicto ≠ fiel",
      `${m.vector.ofrecidoNoFiel}`,
      `${M.META_OFRECIDO_NO_FIEL}`,
      m.vector.ofrecidoNoFiel <= M.META_OFRECIDO_NO_FIEL,
    ],
    [
      `vector «fiel» en caso sin logo (bug del rectángulo; ≤${M.NODOS_DE_RECTANGULO} nodos en todo el banco: ${m.vector.rectangulos})`,
      `${m.vector.fielSinLogo}`,
      `${M.META_FIEL_SIN_LOGO}`,
      m.vector.fielSinLogo <= M.META_FIEL_SIN_LOGO,
    ],
  ] as const;
  const tabla = (titulo: string, g: Record<string, Grupo>) => [
    `| ${titulo} | n | hayLogo | caja | máscara | nColores | colores a un hilo | precisión listo | útil para bordar |`,
    "|---|---|---|---|---|---|---|---|---|",
    ...Object.entries(g).map(
      ([k, v]) =>
        `| ${k} | ${v.n} | ${ft(v.hayLogo)} | ${ft(v.caja)} | ${ft(v.mascara)} | ${ft(v.nColores)} | ${ft(v.coloresAUnHilo)} | ${ft(v.precisionListo)} | ${ft(v.utilParaBordar)} |`,
    ),
  ];
  const s = (b: boolean | null) => (b === null ? "—" : b ? "pasa" : "NO");
  return [
    `# Laboratorio · ${etiqueta}`,
    "",
    `Casos medidos: ${m.medidos} de ${total}${m.medidos < total ? " (CORRIDA PARCIAL)" : ""}; fallos del pipeline: ${m.fallos} (cuentan como fallo en cada métrica).`,
    "Definiciones: `evals/laboratorio/metricas.ts` (cabecera).",
    "",
    "| métrica | medido | meta | cumple |",
    "|---|---|---|---|",
    ...filas.map(
      ([a, b, cc, d]) => `| ${a} | ${b} | ${cc} | ${d === null ? "—" : d ? "sí" : "NO"} |`,
    ),
    "",
    "Por split (validacion-variantes = degradaciones de las 7 fotos del negocio: se reporta aparte y NUNCA se calibra con ellas):",
    "",
    ...tabla("split", m.porSplit),
    "",
    ...tabla("categoría", m.porCategoria),
    "",
    ...tabla("tipo", m.porTipo),
    "",
    "Vector entregado, por familia (silueta/orilla/huecos contra la VERDAD; sólo casos que la traen):",
    "",
    ...tablaVector("familia", m.vectorPorCategoria),
    "",
    ...(Object.keys(m.vectorPorLado).length
      ? [...tablaVector("baja-resolucion · lado px", m.vectorPorLado), ""]
      : []),
    "| validación | hayLogo | caja | nColores |",
    "|---|---|---|---|",
    ...Object.entries(m.validacion).map(
      ([id, k]) => `| ${id} | ${s(k.hayLogo)} | ${s(k.caja)} | ${s(k.nColores)} |`,
    ),
    "",
    "| etapa | n | mediana ms | p95 ms | máx ms |",
    "|---|---|---|---|---|",
    ...Object.entries(m.tiemposPorEtapa).map(
      ([k, t]) => `| ${k} | ${t.n} | ${t.mediana} | ${t.p95} | ${t.max} |`,
    ),
    "",
    `Motivos de «volver a tomar»: ${
      Object.entries(m.motivosVolverATomar)
        .map(([k, v]) => `${k}: ${v}`)
        .join("; ") || "ninguno"
    }`,
    "",
    `Máscara sin medir (cuenta como fallo): ${m.mascaraSinMedir.map(([k, v]) => `${k}: ${v}`).join("; ") || "ninguna"}`,
  ].join("\n");
}
