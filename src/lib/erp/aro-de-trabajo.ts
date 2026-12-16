/* EL ARO DE TRABAJO DEL CONTORNO · una sola fuente, funciones puras.
 *
 * DEFECTO QUE CIERRA (reporte del Ing. Matías, 2026-12-14; orden de Diego:
 * replicar el Manual de Medidas). El contorno que viaja al NT se armaba con un
 * aro elegido por el TAMAÑO del logotipo (o por una tabla estática de claves de
 * 2 letras) y, peor, `aro` se sobrescribía sin reescalar los segmentos. En el
 * NT el aro es el de la POSICIÓN —tipo de prenda × clave completa × talla, el
 * más chico entre las tallas y entre las posiciones del logotipo— y cada aro
 * tiene su escala: los mismos pixeles declarados en otro aro miden otra cosa.
 *
 * QUÉ HACE ESTE MÓDULO (`conocimiento/negocio/manual-de-medidas.md` §12):
 *  1. `aroDeTrabajoDe`      el aro y el tope del logotipo en TODOS sus usos
 *                           (`aroYLimiteEnLasTallas` de `aro-del-nt.ts`).
 *  2. `contornoAlAro`       el contorno a la escala de ESE aro, con la caja
 *                           exacta de la medida declarada.
 *  3. `arteAlAroDeTrabajo`  cambia `aro` y `segmentos` JUNTOS. Es la única forma
 *                           permitida de cambiar el aro de un arte.
 *  4. `revisarContornoParaElNt`  el invariante antes de enviar: lo que el NT
 *                           mediría = lo declarado, y cabe.
 *
 * DEPURAR: `evals/datos/reglas-aro-de-trabajo.ts`. */

import {
  aroYLimiteDelLogotipo,
  contornoCabe,
  esAroDelNt,
  limiteDeLaMedida,
  medidaNtDe,
  medidaQueLeeElNt,
  pxPorCmDelAro,
  type AroDelNt,
  type FilaDeMedidaDeLaApp,
  type LimiteDeLaMedida,
} from "@/lib/erp/aro-del-nt";
import { CENTRO_DEL_NT, segmentosDelNt, type SegmentoNt } from "@/lib/erp/contorno-nt";

type Punto = { x: number; y: number };
type Segmento = { ini: Punto; fin: Punto };

/* ── Decisiones que NO toma este módulo ──────────────────────────────────── */

/** Una talla de la partida SIN fila de medida en el ERP. El NT bloquea al
 *  guardar el pedido (UPE:2874-2880); la plataforma hoy la deja pasar (Diego,
 *  2026-10-07: «posiciones sin medida en talla SÍ seleccionables»). Lo decide
 *  Diego: mientras sea `false` sólo se avisa y el aro sale de las tallas que sí
 *  tienen fila. */
export const BLOQUEAR_TALLA_SIN_MEDIDA = false;

/** Con C_Diametro = N el pedido del NT NO prueba los puntos contra el aro
 *  (MME:584-594); el Manual sí («…sobresalen del area de trabajo», UMM:655-659).
 *  Como la plataforma entra por el pedido, en rectángulo libre sólo se exige la
 *  caja. En `true` se exigiría además el círculo del aro de trabajo. */
export const EXIGIR_ARO_EN_RECTANGULO_LIBRE = false;

/** Tolerancia entre lo declarado y lo que el NT lee, por el truncado a 1 decimal. */
export const TOLERANCIA_DE_MEDIDA_CM = 0.1;

/* ── 1. El aro de trabajo ────────────────────────────────────────────────── */

/** Un uso del logotipo: una posición (clave completa) en las tallas de un
 *  renglón (o de un grupo de piezas), con la medida por talla de ESA prenda
 *  —la misma función que usa el estudio: ERP vivo, y si no contesta la copia. */
export type UsoDelLogotipo = {
  clave: string;
  tallas: readonly string[];
  medidaEnTalla: (talla: string) => FilaDeMedidaDeLaApp | null | undefined;
  /** Cómo nombrar la posición en un aviso; si falta, la clave. */
  nombre?: string;
};

export type AroDeTrabajo = {
  /** El aro del NT con el que se arma el contorno. `null` = no hay ninguno
   *  válido (sin medida en ninguna talla, o sólo valores fuera de catálogo). */
  aroCm: AroDelNt | null;
  /** El tope más restrictivo entre todos los usos; `null` sin medida. */
  limite: LimiteDeLaMedida | null;
  /** Tallas (con su posición) sin fila de medida en el ERP. */
  tallasSinMedida: { clave: string; talla: string }[];
  /** Filas «S» cuyo valor no es un aro del catálogo (7, 8, 9, 0.1…): el NT
   *  rechaza cualquier logotipo ahí (MME:529-538 + :1359-1367). */
  fueraDeCatalogo: { clave: string; talla: string; aroCm: number }[];
  /** Si no es `null`, NO se envía: mensaje para la colaboradora. */
  bloqueo: string | null;
  /** Lo que se declara en pantalla sin detener. */
  aviso: string | null;
};

/** La medida como la DECLARA el alta (`cmDelErp`, alta-nt/armar.ts): un decimal,
 *  TRUNCADO. El contorno y su revisión usan la misma cuenta: con redondeo, 12.98
 *  se declaraba «12.9» y el contorno medía 13.0 en el NT (2026-12-15). */
const d1 = (cm: number) => Math.trunc(cm * 10 + 1e-9) / 10;

const cm1 = (n: number) => `${Math.round(n * 10) / 10}`;
const tallasEnClaro = (t: readonly string[]) => [...new Set(t)].join(", ");

export function avisoDeAroFueraDeCatalogo(aroCm: number): string {
  return `El ERP tiene una medida que el punto de venta no acepta en esta posición (aro de ${cm1(aroCm)} cm): avísale a Bordados.`;
}

export function avisoDeTallaSinMedida(tallas: readonly string[]): string {
  const u = [...new Set(tallas)];
  return u.length === 1
    ? `La talla ${u[0]} no tiene medida en el ERP para esta posición.`
    : `Las tallas ${tallasEnClaro(u)} no tienen medida en el ERP para esta posición.`;
}

/** El aro y el tope de UN logotipo en todos sus usos. Con varias tallas o
 *  varias posiciones manda el aro MÁS CHICO (MME:804-840, :899-916).
 *
 *  `bloquearSinMedida` existe para probar los dos valores de
 *  `BLOQUEAR_TALLA_SIN_MEDIDA`; producción no lo pasa. */
export function aroDeTrabajoDe(
  usos: readonly UsoDelLogotipo[],
  bloquearSinMedida: boolean = BLOQUEAR_TALLA_SIN_MEDIDA,
): AroDeTrabajo {
  const tallasSinMedida: AroDeTrabajo["tallasSinMedida"] = [];
  const fueraDeCatalogo: AroDeTrabajo["fueraDeCatalogo"] = [];
  const validas: { talla: string; medida: NonNullable<ReturnType<typeof medidaNtDe>> }[] = [];
  for (const uso of usos) {
    const tallas = [...new Set(uso.tallas.map((t) => t.trim().toUpperCase()).filter(Boolean))];
    for (const talla of tallas) {
      const medida = medidaNtDe(uso.medidaEnTalla(talla));
      const l = medida ? limiteDeLaMedida(medida) : null;
      if (!medida || !l) tallasSinMedida.push({ clave: uso.clave, talla });
      else if (!esAroDelNt(l.aroCm))
        fueraDeCatalogo.push({ clave: uso.clave, talla, aroCm: l.aroCm });
      else validas.push({ talla: `${uso.clave}|${talla}`, medida });
    }
  }
  const junto = aroYLimiteDelLogotipo(validas);
  const aroCm = junto && esAroDelNt(junto.aroCm) ? junto.aroCm : null;
  const limite: LimiteDeLaMedida | null = junto
    ? {
        aroCm: junto.aroCm,
        anchoMaxCm: junto.anchoMaxCm,
        altoMaxCm: junto.altoMaxCm,
        circular: junto.circular,
      }
    : null;
  const sinMedida = tallasSinMedida.length
    ? avisoDeTallaSinMedida(tallasSinMedida.map((t) => t.talla))
    : null;
  let bloqueo: string | null = null;
  if (fueraDeCatalogo.length) bloqueo = avisoDeAroFueraDeCatalogo(fueraDeCatalogo[0]!.aroCm);
  else if (sinMedida && bloquearSinMedida)
    bloqueo = `${sinMedida} Escoge otra posición o avísale a Bordados.`;
  return {
    aroCm,
    limite,
    tallasSinMedida,
    fueraDeCatalogo,
    bloqueo,
    aviso: bloqueo ? null : sinMedida,
  };
}

/* ── 2. El contorno a la escala del aro ──────────────────────────────────── */

const cajaDe = (p: readonly Punto[]) => {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const q of p) {
    x0 = Math.min(x0, q.x);
    x1 = Math.max(x1, q.x);
    y0 = Math.min(y0, q.y);
    y1 = Math.max(y1, q.y);
  }
  return { x0, x1, y0, y1, ancho: x1 - x0, alto: y1 - y0 };
};

/** Los px que hacen falta para que el NT lea exactamente `cm` en ese aro: el
 *  entero más chico ≥ cm × px/cm. Como 1 px < 0.1 cm en los cinco aros
 *  (el peor es 1/17 ≈ 0.06), truncar(px ÷ escala) devuelve `cm`. */
export function pxDeLaMedida(cm: number, aroCm: number): number {
  const p = pxPorCmDelAro(aroCm);
  return p === 0 ? 0 : Math.ceil(d1(cm) * p - 1e-6);
}

/** EL CONTORNO EN EL LIENZO DEL NT, A LA ESCALA DE `aroCm`.
 *
 *  Toma la FORMA del contorno (en la escala que venga: sólo importa su
 *  proporción) y la lleva a una caja de exactamente `anchoCm × altoCm` medidos
 *  con `PX_POR_CM_DEL_ARO[aroCm]`, centrada en (250, 250), en enteros. Así
 *  `medidaQueLeeElNt(caja, aroCm)` = lo declarado, por construcción.
 *
 *  Los dos ejes se escalan por separado: la medida declarada ya viene
 *  redondeada a 1 decimal y un escalado uniforme dejaría el lado menor hasta
 *  0.2 cm lejos de lo declarado. La deformación es la del redondeo (< 1 px).
 *
 *  `[]` si el aro no es del NT, faltan puntos o la medida no es positiva. */
export function contornoAlAro(
  forma: readonly Punto[],
  medida: { anchoCm: number; altoCm: number },
  aroCm: number,
): SegmentoNt[] {
  if (!esAroDelNt(aroCm) || forma.length < 3) return [];
  if (!(medida.anchoCm > 0) || !(medida.altoCm > 0)) return [];
  const c = cajaDe(forma);
  if (!(c.ancho > 0) || !(c.alto > 0)) return [];
  const W = pxDeLaMedida(medida.anchoCm, aroCm);
  const H = pxDeLaMedida(medida.altoCm, aroCm);
  const dx = CENTRO_DEL_NT - Math.round(W / 2);
  const dy = CENTRO_DEL_NT - Math.round(H / 2);
  const puntos: Punto[] = [];
  for (const p of forma) {
    const q = {
      x: dx + Math.round(((p.x - c.x0) * W) / c.ancho),
      y: dy + Math.round(((p.y - c.y0) * H) / c.alto),
    };
    const ultimo = puntos[puntos.length - 1];
    if (!ultimo || ultimo.x !== q.x || ultimo.y !== q.y) puntos.push(q);
  }
  const primero = puntos[0];
  const ultimo = puntos[puntos.length - 1];
  if (puntos.length > 1 && primero && ultimo && primero.x === ultimo.x && primero.y === ultimo.y)
    puntos.pop();
  return segmentosDelNt(puntos, aroCm);
}

/** La forma de un arte: los puntos de sus segmentos (ya en el lienzo del NT) o,
 *  si no los hay, los vértices del lienzo de trabajo. */
export function formaDelArte(a: {
  vertices: readonly Punto[];
  segmentos: readonly Segmento[];
}): Punto[] {
  /* Un borrador viejo puede traer el arte sin `segmentos` o sin `vertices`. */
  const segmentos = (a.segmentos as readonly Segmento[] | undefined) ?? [];
  const vertices = (a.vertices as readonly Punto[] | undefined) ?? [];
  return segmentos.length >= 3 ? segmentos.map((s) => ({ ...s.ini })) : [...vertices];
}

type ArteConContorno = {
  aro: number | null;
  anchoCm: number | null;
  altoCm: number | null;
  vertices: readonly Punto[];
  segmentos: readonly Segmento[];
};

/** CAMBIAR EL ARO DE UN ARTE = REESCALAR SU CONTORNO. Devuelve el arte con
 *  `aro` y `segmentos` hechos a `aroCm` y a su medida declarada. Sin medida o
 *  sin contorno sólo queda el aro (no hay segmentos que desmentir). Con un aro
 *  que no es del NT no toca nada. */
export function arteAlAroDeTrabajo<T extends ArteConContorno>(arte: T, aroCm: number | null): T {
  if (aroCm == null || !esAroDelNt(aroCm)) return arte;
  const forma = formaDelArte(arte);
  if (forma.length < 3 || arte.anchoCm == null || arte.altoCm == null)
    return arte.segmentos?.length
      ? { ...arte, aro: aroCm, segmentos: [] }
      : { ...arte, aro: aroCm };
  const filas = contornoAlAro(forma, { anchoCm: arte.anchoCm, altoCm: arte.altoCm }, aroCm);
  return {
    ...arte,
    aro: aroCm,
    segmentos: filas.map((f) => ({
      ini: { x: f.LinIniX, y: f.LinIniY },
      fin: { x: f.LinFinX, y: f.LinFinY },
    })),
  };
}

/* ── 3. El invariante antes de enviar ────────────────────────────────────── */

export type RevisionDelContorno =
  | { ok: true; medidaDelNt: { anchoCm: number; altoCm: number } }
  | {
      ok: false;
      id: "aro-no-es-del-nt" | "aro-no-es-el-de-la-posicion" | "medida-distinta" | "no-cabe";
      /** Para la colaboradora: qué pasa y a dónde ir. */
      que: string;
      medidaDelNt: { anchoCm: number; altoCm: number } | null;
    };

const A_DONDE = "Abre «Tamaño e hilos» de esa prenda y ajusta la medida.";

/** ¿Lo que el NT leería de este contorno es lo que el pedido declara, y cabe?
 *
 *  · el aro declarado es uno de los cinco y —si se conoce— es el de trabajo;
 *  · `medidaQueLeeElNt(caja, aro)` = `anchoCm`/`altoCm` (± 0.1 por el truncado);
 *  · `contornoCabe` contra el tope de la posición (caja y, con aro, cada punto
 *    dentro del círculo: MME:515-598).
 *
 *  `trabajo` en `null` = no se conoce la posición (alta suelta): sólo se revisa
 *  que el contorno diga lo mismo que la medida. */
export function revisarContornoParaElNt(
  arte: {
    aro: number | null;
    anchoCm: number | null;
    altoCm: number | null;
    segmentos: readonly Segmento[];
  },
  trabajo: Pick<AroDeTrabajo, "aroCm" | "limite"> | null,
): RevisionDelContorno {
  const aro = arte.aro;
  if (aro == null || !esAroDelNt(aro))
    return {
      ok: false,
      id: "aro-no-es-del-nt",
      que: `El contorno del logotipo no tiene un aro del punto de venta (5.5, 8.5, 11, 13 o 28). ${A_DONDE}`,
      medidaDelNt: null,
    };
  const puntos = arte.segmentos.map((s) => s.ini);
  const c = cajaDe(puntos);
  const medidaDelNt =
    puntos.length >= 3
      ? medidaQueLeeElNt({ ancho: c.ancho, alto: c.alto }, aro)
      : { anchoCm: 0, altoCm: 0 };
  if (trabajo?.aroCm != null && trabajo.aroCm !== aro)
    return {
      ok: false,
      id: "aro-no-es-el-de-la-posicion",
      que: `El contorno del logotipo está hecho para el aro de ${cm1(aro)} cm y esta posición lleva el de ${cm1(trabajo.aroCm)} cm. ${A_DONDE}`,
      medidaDelNt,
    };
  const dif = (a: number, b: number | null) => (b == null ? Infinity : Math.abs(a - d1(b)));
  if (
    dif(medidaDelNt.anchoCm, arte.anchoCm) > TOLERANCIA_DE_MEDIDA_CM + 1e-9 ||
    dif(medidaDelNt.altoCm, arte.altoCm) > TOLERANCIA_DE_MEDIDA_CM + 1e-9
  )
    return {
      ok: false,
      id: "medida-distinta",
      que: `El punto de venta mediría este logotipo en ${cm1(medidaDelNt.anchoCm)} × ${cm1(medidaDelNt.altoCm)} cm y el pedido dice ${arte.anchoCm == null ? "—" : cm1(arte.anchoCm)} × ${arte.altoCm == null ? "—" : cm1(arte.altoCm)} cm. ${A_DONDE}`,
      medidaDelNt,
    };
  const limite = trabajo?.limite ?? null;
  if (limite) {
    const escala = pxPorCmDelAro(aro);
    const enCm = puntos.map((p) => ({
      x: (p.x - CENTRO_DEL_NT) / escala,
      y: (p.y - CENTRO_DEL_NT) / escala,
    }));
    const soloLaCaja = !limite.circular && !EXIGIR_ARO_EN_RECTANGULO_LIBRE;
    const r = soloLaCaja
      ? medidaDelNt.anchoCm > limite.anchoMaxCm || medidaDelNt.altoCm > limite.altoMaxCm
        ? {
            cabe: false,
            motivo: `El logotipo mide ${cm1(medidaDelNt.anchoCm)} × ${cm1(medidaDelNt.altoCm)} cm y aquí lo más que cabe es ${cm1(limite.anchoMaxCm)} × ${cm1(limite.altoMaxCm)} cm.`,
          }
        : { cabe: true as const, motivo: undefined }
      : contornoCabe(enCm, limite);
    if (!r.cabe)
      return {
        ok: false,
        id: "no-cabe",
        que: `${r.motivo ?? "El logotipo no cabe en esta posición."} ${A_DONDE}`,
        medidaDelNt,
      };
  }
  return { ok: true, medidaDelNt };
}

/* ── 4. La misma revisión, para el ESTUDIO ───────────────────────────────── */

const CUADRO_LLENO: readonly Punto[] = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

/** LO QUE EL CIERRE DIRÍA DE ESTA MEDIDA EN ESTA FILA (posición × talla), para
 *  que el estudio lo sepa ANTES: arma el contorno a la escala del aro de la
 *  fila, centrado como viaja, y lo pasa por `revisarContornoParaElNt`.
 *
 *  `forma` es el contorno real del logotipo (en cualquier escala); sin él se
 *  supone el cuadro LLENO —las cuatro esquinas de la caja—, que es lo más
 *  estricto: lo que cabe así cabe con cualquier contorno dentro de esa caja.
 *
 *  `null` = la fila no da un tope completo o su aro no es del NT: quien llama
 *  se queda con la comparación de caja de siempre. */
export function revisarMedidaEnLaFila(
  medida: { anchoCm: number; altoCm: number },
  fila: FilaDeMedidaDeLaApp | null | undefined,
  forma?: readonly Punto[] | null,
): RevisionDelContorno | null {
  const m = medidaNtDe(fila);
  const limite = m ? limiteDeLaMedida(m) : null;
  if (!limite || !esAroDelNt(limite.aroCm)) return null;
  if (!(medida.anchoCm > 0) || !(medida.altoCm > 0)) return null;
  const arte = arteAlAroDeTrabajo(
    {
      aro: null,
      anchoCm: d1(medida.anchoCm),
      altoCm: d1(medida.altoCm),
      vertices: forma && forma.length >= 3 ? forma : CUADRO_LLENO,
      segmentos: [],
    },
    limite.aroCm,
  );
  if (arte.segmentos.length < 3) return null;
  return revisarContornoParaElNt(arte, { aroCm: limite.aroCm, limite });
}

/* ── 5. La red de seguridad: ajustar en vez de bloquear ──────────────────── */

export type AjusteAlAroDeTrabajo = {
  antes: { anchoCm: number; altoCm: number };
  despues: { anchoCm: number; altoCm: number };
  aroCm: number;
  aviso: string;
};

export const avisoDeAjusteAlAro = (m: { anchoCm: number; altoCm: number }, aroCm: number) =>
  `Se ajustó a ${cm1(m.anchoCm)} × ${cm1(m.altoCm)} cm para caber en el aro de ${cm1(aroCm)} cm.`;

/** LA MEDIDA MÁS GRANDE QUE CABE, bajando desde la que trae el arte y con su
 *  misma proporción, revisada con la MISMA función del cierre. `null` si ya
 *  cabe, si no hay aro de trabajo o si ni 0.1 cm cabe (eso no tiene arreglo
 *  automático y sí bloquea). */
export function ajusteAlAroDeTrabajo(
  arte: ArteConContorno,
  trabajo: Pick<AroDeTrabajo, "aroCm" | "limite">,
): AjusteAlAroDeTrabajo | null {
  const aro = trabajo.aroCm;
  if (aro == null || arte.anchoCm == null || arte.altoCm == null) return null;
  const antes = { anchoCm: arte.anchoCm, altoCm: arte.altoCm };
  const cabe = (m: { anchoCm: number; altoCm: number }) => {
    const a = arteAlAroDeTrabajo({ ...arte, ...m }, aro);
    return a.segmentos.length >= 3 && revisarContornoParaElNt(a, trabajo).ok;
  };
  if (formaDelArte(arte).length < 3 || cabe(antes)) return null;
  const prop = antes.anchoCm / antes.altoCm;
  const r1 = (v: number) => Math.max(0.1, Math.round(v * 10) / 10);
  for (let d = Math.round(Math.max(antes.anchoCm, antes.altoCm) * 10) - 1; d >= 1; d -= 1) {
    const mayor = d / 10;
    const m =
      prop >= 1
        ? { anchoCm: mayor, altoCm: r1(mayor / prop) }
        : { anchoCm: r1(mayor * prop), altoCm: mayor };
    if (cabe(m)) return { antes, despues: m, aroCm: aro, aviso: avisoDeAjusteAlAro(m, aro) };
  }
  return null;
}
