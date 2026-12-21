import { esTrazoDeFirma } from "@/lib/evidencia-preview";

/* ═══ LA FIRMA DE VARIOS TRAZOS (sucursal, 2026-12-21 · comentario 10) ═══════
 *
 * Una firma real se hace levantando el dedo: nombre, apellido, rúbrica, el
 * punto de la i. Antes cada dedo levantado «terminaba» la firma. Ahora los
 * trazos se juntan aquí y la firma sólo existe cuando se toca «Listo».
 *
 * Todo lo de este archivo es lógica pura (sin lienzo ni React) para poder
 * probarla: `evals/datos/reglas-firma-varios-trazos.ts`.
 *
 * LAS COORDENADAS VAN NORMALIZADAS contra el recuadro en el que se empezó a
 * firmar (`base`, en px de CSS): 0–1 dentro de él. Así se puede redibujar a
 * cualquier tamaño —girar el iPad, cambiar el zoom— sin borrar ni deformar. */

export type PuntoDeFirma = { x: number; y: number };
export type TrazoDeFirma = PuntoDeFirma[];
export type Caja = { ancho: number; alto: number };

/** Cómo cabe el recuadro original en el lienzo de ahora: una sola escala para
 *  los dos ejes (no deforma) y centrado. */
export type Encaje = { escala: number; dx: number; dy: number };

export function encajeDe(base: Caja, lienzo: Caja): Encaje {
  if (base.ancho <= 0 || base.alto <= 0) return { escala: 1, dx: 0, dy: 0 };
  const escala = Math.min(lienzo.ancho / base.ancho, lienzo.alto / base.alto);
  return {
    escala,
    dx: (lienzo.ancho - base.ancho * escala) / 2,
    dy: (lienzo.alto - base.alto * escala) / 2,
  };
}

/** De px del lienzo de ahora a coordenada normalizada del recuadro original. */
export function aNormalizado(px: PuntoDeFirma, base: Caja, lienzo: Caja): PuntoDeFirma {
  const e = encajeDe(base, lienzo);
  return {
    x: (px.x - e.dx) / (base.ancho * e.escala),
    y: (px.y - e.dy) / (base.alto * e.escala),
  };
}

/** De coordenada normalizada a px del lienzo de ahora. */
export function aLienzo(p: PuntoDeFirma, base: Caja, lienzo: Caja): PuntoDeFirma {
  const e = encajeDe(base, lienzo);
  return { x: e.dx + p.x * base.ancho * e.escala, y: e.dy + p.y * base.alto * e.escala };
}

/** Cuánto se trazó EN TOTAL, en la misma moneda que `esTrazoDeFirma`:
 *  movimientos (los puntos después del primero de cada trazo) y px recorridos
 *  en el recuadro original. */
export function medidaDeTrazos(
  trazos: readonly TrazoDeFirma[],
  base: Caja,
): { puntos: number; recorridoPx: number } {
  let puntos = 0;
  let recorridoPx = 0;
  for (const t of trazos) {
    for (let i = 1; i < t.length; i += 1) {
      puntos += 1;
      recorridoPx += Math.hypot(
        (t[i]!.x - t[i - 1]!.x) * base.ancho,
        (t[i]!.y - t[i - 1]!.y) * base.alto,
      );
    }
  }
  return { puntos, recorridoPx };
}

/** ¿Lo trazado ya es una firma? Se juzga el TOTAL, no cada trazo: el punto de
 *  una i no es firma solo, pero tampoco la invalida. */
export function esFirmaDeVariosTrazos(trazos: readonly TrazoDeFirma[], base: Caja): boolean {
  const m = medidaDeTrazos(trazos, base);
  return esTrazoDeFirma(m.puntos, m.recorridoPx);
}

/** Quita el último trazo. No toca el arreglo que recibe. */
export function deshacerUltimoTrazo(trazos: readonly TrazoDeFirma[]): TrazoDeFirma[] {
  return trazos.slice(0, -1);
}

/* ── Un solo dedo firma ────────────────────────────────────────────────────
 * La palma apoyada o un segundo dedo llegan como punteros NO primarios, o con
 * otro `pointerId` mientras el primero sigue abajo. Ninguno traza. */

/** ¿Este `pointerdown` puede empezar un trazo? */
export function puedeEmpezarTrazo(
  activo: number | null,
  e: { pointerId: number; isPrimary: boolean; pointerType?: string; button?: number },
): boolean {
  if (activo !== null) return false;
  if (!e.isPrimary) return false;
  if (e.pointerType === "mouse" && (e.button ?? 0) !== 0) return false;
  return true;
}

/** ¿Este movimiento / fin es del dedo que está trazando? */
export function esDelTrazoActivo(activo: number | null, pointerId: number): boolean {
  return activo !== null && activo === pointerId;
}

/* ── El cuaderno de trazos: lo que el lienzo guarda en un ref ──────────────
 * Mutable a propósito (nada de setState por punto). `enCurso` es el trazo del
 * dedo que está abajo; sólo entra a `trazos` cuando se levanta. Un
 * `pointercancel` lo tira: no cuenta. */

export type Cuaderno = {
  base: Caja | null;
  trazos: TrazoDeFirma[];
  enCurso: TrazoDeFirma | null;
  activo: number | null;
};

export function cuadernoVacio(): Cuaderno {
  return { base: null, trazos: [], enCurso: null, activo: null };
}

export function empezarTrazo(
  c: Cuaderno,
  e: { pointerId: number; isPrimary: boolean; pointerType?: string; button?: number },
  px: PuntoDeFirma,
  lienzo: Caja,
): boolean {
  if (!puedeEmpezarTrazo(c.activo, e)) return false;
  if (lienzo.ancho <= 0 || lienzo.alto <= 0) return false;
  if (!c.base) c.base = { ...lienzo };
  c.activo = e.pointerId;
  c.enCurso = [aNormalizado(px, c.base, lienzo)];
  return true;
}

/** Devuelve el punto agregado (normalizado), o null si ese puntero no traza. */
export function seguirTrazo(
  c: Cuaderno,
  pointerId: number,
  px: PuntoDeFirma,
  lienzo: Caja,
): PuntoDeFirma | null {
  if (!esDelTrazoActivo(c.activo, pointerId) || !c.enCurso || !c.base) return null;
  const p = aNormalizado(px, c.base, lienzo);
  c.enCurso.push(p);
  return p;
}

/** El dedo se levantó: el trazo se guarda. La firma NO termina aquí. */
export function soltarTrazo(c: Cuaderno, pointerId: number): boolean {
  if (!esDelTrazoActivo(c.activo, pointerId) || !c.enCurso) return false;
  c.trazos.push(c.enCurso);
  c.enCurso = null;
  c.activo = null;
  return true;
}

/** El sistema canceló el toque (palma, gesto del sistema): el trazo en curso
 *  se descarta y no cuenta como firma. */
export function cancelarTrazo(c: Cuaderno, pointerId: number): boolean {
  if (!esDelTrazoActivo(c.activo, pointerId)) return false;
  c.enCurso = null;
  c.activo = null;
  return true;
}

export function deshacerEnCuaderno(c: Cuaderno): void {
  c.trazos = deshacerUltimoTrazo(c.trazos);
  if (c.trazos.length === 0 && !c.enCurso) c.base = null;
}

/** Borrar: trazos, trazo en curso, dedo activo y recuadro base, en un paso. */
export function borrarCuaderno(c: Cuaderno): void {
  c.base = null;
  c.trazos = [];
  c.enCurso = null;
  c.activo = null;
}

export function cuadernoEsFirma(c: Cuaderno): boolean {
  return c.base !== null && esFirmaDeVariosTrazos(c.trazos, c.base);
}

/* ═══ FIRMAR → BORRAR → FIRMAR, SIN QUEDAR NUNCA FIRMA SIN EVIDENCIA ═════════
 *
 * El defecto: quitar el trazo tira la evidencia (`pedido-erp.tsx`, a
 * propósito), pero el recuadro seguía abierto; al volver a firmar quedaba
 * firma con evidencia `null` y `cierre.ts` bloqueaba para siempre.
 *
 * La regla: LA EVIDENCIA SE ARMA ANTES DEL TRAZO. Al tocar «Listo» se decide:
 *  - `lista`     · la evidencia armada sigue en el pedido: se firma;
 *  - `restaurar` · el pedido la tiró al borrar, pero es la que se armó al
 *                  tocar «Firmar el pedido» y el pedido NO cambió: se repone
 *                  la misma, junto con el trazo;
 *  - `rearmar`   · no hay copia o el pedido cambió: se arma otra ANTES de
 *                  aceptar el trazo; si no se puede, no hay firma. */

export type DecisionAlConfirmar = "lista" | "restaurar" | "rearmar";

export function decisionAlConfirmar(e: {
  hayEvidenciaEnElPedido: boolean;
  hayCopiaArmada: boolean;
  pedidoCambio: boolean;
}): DecisionAlConfirmar {
  if (e.pedidoCambio) return "rearmar";
  if (e.hayEvidenciaEnElPedido) return "lista";
  return e.hayCopiaArmada ? "restaurar" : "rearmar";
}

/** El flujo completo en chico, para probar el invariante. `P` son los
 *  parámetros del pedido y `E` la evidencia; aquí basta con que se comparen. */
export type EstadoDeFirma = {
  /** El recuadro está abierto (ya se tocó «Firmar el pedido»). */
  firmando: boolean;
  firma: string | null;
  /** La evidencia que lleva el PEDIDO (la que viaja). */
  evidencia: string | null;
  /** La que se armó al abrir, guardada junto al recuadro, y de qué pedido. */
  copia: { evidencia: string; params: string } | null;
};

export type EventoDeFirma =
  | { tipo: "firmar-el-pedido"; params: string; armar: (params: string) => string | null }
  | { tipo: "listo"; png: string; params: string; armar: (params: string) => string | null }
  | { tipo: "borrar" }
  /** El pedido cambió con la firma ya hecha: `revisarFirma` la tira. */
  | { tipo: "pedido-cambio" };

export const FIRMA_INICIAL: EstadoDeFirma = {
  firmando: false,
  firma: null,
  evidencia: null,
  copia: null,
};

export function pasoDeFirma(s: EstadoDeFirma, ev: EventoDeFirma): EstadoDeFirma {
  switch (ev.tipo) {
    case "firmar-el-pedido": {
      const armada = ev.armar(ev.params);
      if (armada === null) return s; // no se abre el recuadro sin evidencia
      return {
        firmando: true,
        firma: null,
        evidencia: armada,
        copia: { evidencia: armada, params: ev.params },
      };
    }
    case "listo": {
      if (!s.firmando) return s;
      const d = decisionAlConfirmar({
        hayEvidenciaEnElPedido: s.evidencia !== null,
        hayCopiaArmada: s.copia !== null,
        pedidoCambio: s.copia !== null && s.copia.params !== ev.params,
      });
      if (d === "lista") return { ...s, firma: ev.png };
      if (d === "restaurar") return { ...s, firma: ev.png, evidencia: s.copia!.evidencia };
      const armada = ev.armar(ev.params);
      if (armada === null) return { ...s, firma: null, evidencia: null };
      return {
        ...s,
        firma: ev.png,
        evidencia: armada,
        copia: { evidencia: armada, params: ev.params },
      };
    }
    case "borrar":
      /* Quitar el trazo tira la evidencia DEL PEDIDO (regla de `pedido-erp`);
       * la copia armada se queda junto al recuadro, que sigue abierto. */
      return { ...s, firma: null, evidencia: null };
    case "pedido-cambio":
      return { firmando: false, firma: null, evidencia: null, copia: null };
  }
}

/** El invariante: nunca firma con evidencia `null`. */
export function firmaSinEvidencia(s: EstadoDeFirma): boolean {
  return s.firma !== null && s.evidencia === null;
}
