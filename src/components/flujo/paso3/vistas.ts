import { anchoPreviaPct, cmDeTamano, encuadreEnVista } from "@/lib/bordado";
import { type Eleccion } from "@/lib/pedido-erp";
import { PCT_POR_CM_FRENTE } from "@/lib/mapa-de-posiciones";
import { urlArteLogo, nombreDeLogo } from "@/lib/logos-norte-url";
import { arteAlNtDe } from "@/lib/imagen-al-nt";
import { arteConAjuste, medidaDelAjuste } from "@/components/flujo/ficha-del-pedido";
import type { PosicionPrevia } from "@/lib/bordado";
import { Texto } from "./TextoBordado";

export const VISTAS_ORDEN = ["Frente", "Espalda", "Lateral derecho", "Lateral izquierdo"] as const;

export function vistaDePosicion(nombre: string): string {
  if (nombre === "Espalda") return "Espalda";
  if (nombre === "Manga") return "Lateral derecho";
  return "Frente";
}

/** El arte que se dibuja de un bordado: el del cliente (data URL) o el del
 *  índice de UNITAM. `null` para un texto o una posición todavía vacía. */
export function arteDeEleccion(e: Eleccion): string | null {
  if (e.modo !== "imagen" || !e.logo) return null;
  /* LA ELEGIDA (Diego, 2026-10-07): con «Así se va a bordar» la prenda enseña
   * la vista con puntada; con «Así lo dejamos», el arte tal cual. */
  const alNt = arteAlNtDe(e);
  if (alNt.imagen === "bordar" && alNt.png) return alNt.png;
  if (e.arteDelCliente) return e.logoNombre.startsWith("data:") ? e.logoNombre : null;
  return urlArteLogo(e.logo);
}

/** Qué lleva una posición, en palabras de mostrador. */
export function queLlevaDe(e: Eleccion): string {
  if (e.modo === "texto") {
    const t = e.texto.texto.trim();
    return t ? `Texto: “${t}”` : "Texto todavía vacío";
  }
  if (!e.logo) return "Todavía sin logotipo";
  return e.arteDelCliente ? "Arte del cliente" : nombreDeLogo(e.logo, e.logoNombre);
}

/** La medida que se enseña de un bordado: ancho × alto cuando se conoce la
 *  proporción real del arte, si no el cm del tamaño. Nunca un alto inventado. */
export function medidaEnTexto(pos: PosicionPrevia, e: Eleccion): string {
  const a = e.arte;
  if (a?.anchoCm != null && a.altoCm != null && (a.posicionAjuste || a.medidaFijada)) {
    return `${a.anchoCm.toFixed(1)} × ${a.altoCm.toFixed(1)} cm`;
  }
  const cm = cmDeTamano(pos, e.tamano);
  return cm != null ? `${cm} cm` : "sin medida";
}

/** Lo que mide en la prenda el ancho de la caja del bordado, en mm: la misma
 *  medida que `anchoDelBordadoPct` convierte a % (la del ajuste si existe; si
 *  no, la del tamaño elegido), topada al máximo de la posición. `null` si la
 *  posición no tiene medida capturada: entonces no hay mm reales que bordar
 *  y se queda la vista de siempre. Lo usa el TrueView del motor de puntadas. */
export function anchoDelBordadoMm(pos: PosicionPrevia, e: Eleccion): number | null {
  const a = arteConAjuste(e);
  const cm =
    medidaDelAjuste(e)?.anchoCm ??
    (a?.medidaFijada ? a.anchoCm : null) ??
    cmDeTamano(pos, e.tamano);
  if (cm == null || !(cm > 0)) return null;
  return 10 * (pos.maxCm != null && pos.maxCm > 0 ? Math.min(cm, pos.maxCm) : cm);
}

/** Qué tanto del encuadre de la posición ocupa el bordado sobre la foto.
 *
 *  LA MEDIDA DEL AJUSTE MANDA cuando existe: el encuadre mide el máximo de la
 *  posición, y el bordado ocupa de él lo que su medida ocupa del máximo en
 *  centímetros. Sin ajuste, el factor del tamaño elegido, como siempre. */
export function anchoDelBordadoPct(
  pos: PosicionPrevia,
  e: Eleccion,
  vistaMostrada: string,
): number {
  /* Sin posición del catálogo el ajuste no resuelve, pero la medida que una
   * persona fijó sí se dibuja: sin validar, y el ajuste lo dice. */
  const a = arteConAjuste(e);
  const cm = medidaDelAjuste(e)?.anchoCm ?? (a?.medidaFijada ? a.anchoCm : null);
  if (cm != null && pos.maxCm != null && pos.maxCm > 0) {
    /* A ESCALA DE LA FOTO (2026-10-27). El encuadre NO es una regla: la
     * espalda pone 28 cm en 26 % (0.93 %/cm) y el pecho, topado a la tela del
     * modelo, 13 cm en 10.8 % (0.83 %/cm), cuando la foto mide 1.15 %/cm (el
     * torso de la polo, 59 % del ancho ≈ 52 cm). Un 23 cm salía a 21 % y no a
     * 26.5 %. En frente y espalda de las prendas medidas sobre la polo (sin
     * calibración de familia: gorra, pantalón… traen la suya) manda el cm. */
    const deFamilia = (pos as { calibradaPara?: string }).calibradaPara != null;
    if (!deFamilia && (vistaMostrada === "Frente" || vistaMostrada === "Espalda")) {
      return Math.min(cm, pos.maxCm) * PCT_POR_CM_FRENTE;
    }
    return encuadreEnVista(pos, vistaMostrada).anchoMaxPct * Math.min(1, cm / pos.maxCm);
  }
  return anchoPreviaPct(pos, e.tamano, vistaMostrada);
}
