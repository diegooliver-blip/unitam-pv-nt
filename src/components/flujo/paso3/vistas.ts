import { anchoPreviaPct, cmQueSePinta as cmDeTamano, encuadreEnVista } from "@/lib/bordado";
import { type Eleccion } from "@/lib/pedido-erp";
import { medidaEnTexto as medidaCm } from "@/lib/medida-del-logotipo-cm";
import { PCT_POR_CM_FRENTE } from "@/lib/mapa-de-posiciones";
import { urlArteLogo, nombreDeLogo } from "@/lib/logos-norte-url";
import { arteAlNtDe } from "@/lib/imagen-al-nt";
import { arteConAjuste, medidaDelAjuste } from "@/components/flujo/ficha-del-pedido";
import type { PosicionPrevia } from "@/lib/bordado";
import { Texto } from "./TextoBordado";
import { escalaDeLaPosicion } from "@/lib/escena-de-prenda";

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
    return medidaCm({ ancho: a.anchoCm, largo: a.altoCm });
  }
  const cm = cmDeTamano(pos, e.tamano);
  return cm != null ? `${cm} cm` : "sin medida";
}

/** El ancho en cm que da el TAMAÑO elegido cuando no hay medida del ajuste.
 *  El cm del tamaño es el LADO MAYOR del bordado: el NT clasifica el tamaño
 *  con `tamanoMayor = max(Ancho, Alto)` (`ManualMedidasEditor.cs:1831`,
 *  `conocimiento/logotipo/03-dimensiones-y-clave.md` §2.2). Un arte más alto
 *  que ancho (proporción conocida) lo ocupa con el alto, nunca lo rebasa. */
function delTamano(pos: PosicionPrevia, e: Eleccion): number | null {
  const cm = cmDeTamano(pos, e.tamano);
  if (cm == null) return null;
  const a = e.arte;
  if (a?.anchoCm != null && a.altoCm != null && a.altoCm > a.anchoCm && a.anchoCm > 0) {
    return cm * (a.anchoCm / a.altoCm);
  }
  return cm;
}

/** %/cm con que se pinta la posición en frente/espalda, o `null` si trae su
 *  propia escala de familia (gorra, pantalón, manga, cuello, familias sin
 *  medir). Sin calibración de familia es la polo (`PCT_POR_CM_FRENTE`); las
 *  zonas del torso de familias MEDIDAS llevan su factor (`escalaDelTorso`). */
export function escalaDelCm(
  pos: PosicionPrevia,
  vistaMostrada: string,
  /** Con el SKU, la escala sale del motor de escena (`escalaDeLaPosicion`,
   *  D1 2026-11-23): el torso de la familia aunque el punto venga del NT (I1).
   *  `null` cuando el motor cae a la regla de tres del encuadre. */
  sku?: string,
): number | null {
  if (vistaMostrada !== "Frente" && vistaMostrada !== "Espalda") return null;
  if (sku) {
    const e = escalaDeLaPosicion(
      pos as Parameters<typeof escalaDeLaPosicion>[0],
      sku,
      vistaMostrada as "Frente" | "Espalda",
    );
    return e.origen === "encuadre" ? null : e.pctPorCm;
  }
  const p = pos as { calibradaPara?: string; escalaDelTorso?: number | null };
  if (p.calibradaPara == null) return PCT_POR_CM_FRENTE;
  return p.escalaDelTorso != null ? PCT_POR_CM_FRENTE * p.escalaDelTorso : null;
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
  /* SIN AJUSTE, EL CM DEL TAMAÑO (Diego, 2026-11-13: «se ven excesivamente
   * chiquitos»). Antes, sin medida del ajuste, se pintaba el ENCUADRE × factor
   * del tamaño, y el encuadre del frente está topado a la tela: pecho chico
   * 8.5 cm salía a 6.1 cm (−28 %) y frente centrado chico 17.6 cm a 10.1 cm
   * (−43 %). El tamaño ya trae su cm real (`cmDeTamano`): ése se pinta, a la
   * misma escala de la foto. Fijado en `reglas-escala-del-bordado.ts`. */
  const cm =
    medidaDelAjuste(e)?.anchoCm ?? (a?.medidaFijada ? a.anchoCm : null) ?? delTamano(pos, e);
  if (cm != null && pos.maxCm != null && pos.maxCm > 0) {
    /* A ESCALA DE LA FOTO (2026-10-27). El encuadre NO es una regla: la
     * espalda pone 28 cm en 26 % (0.93 %/cm) y el pecho, topado a la tela del
     * modelo, 13 cm en 10.8 % (0.83 %/cm), cuando la foto mide 1.15 %/cm (el
     * torso de la polo, 59 % del ancho ≈ 52 cm). Un 23 cm salía a 21 % y no a
     * 26.5 %. En frente y espalda de las prendas medidas sobre la polo (sin
     * calibración de familia: gorra, pantalón… traen la suya) manda el cm. */
    const k = escalaDelCm(pos, vistaMostrada);
    if (k != null) return Math.min(cm, pos.maxCm) * k;
    return encuadreEnVista(pos, vistaMostrada).anchoMaxPct * Math.min(1, cm / pos.maxCm);
  }
  return anchoPreviaPct(pos, e.tamano, vistaMostrada);
}

/** % del ancho de la caja de coordenadas (cqw) por cm, con la MISMA escala de
 *  `anchoDelBordadoPct`; null si la posición no trae maxCm. Lo usa el contorno
 *  del aro de 4.3 (Diego, 2026-11-06). */
export function pctPorCm(pos: PosicionPrevia, vistaMostrada: string): number | null {
  if (pos.maxCm == null || pos.maxCm <= 0) return null;
  const k = escalaDelCm(pos, vistaMostrada);
  if (k != null) return k;
  return encuadreEnVista(pos, vistaMostrada).anchoMaxPct / pos.maxCm;
}

/** Ancho real del bordado en mm, para el grosor del hilo de la vista bordada:
 *  la medida del ajuste si existe, luego el cm del tamaño en la posición, y
 *  al último lo que mide en la foto (1.15 %/cm del frente). Sólo visual. */
export function anchoRealMm(pos: PosicionPrevia, e: Eleccion, vistaMostrada: string): number {
  const a = arteConAjuste(e);
  const cm =
    medidaDelAjuste(e)?.anchoCm ??
    (a?.medidaFijada ? a.anchoCm : null) ??
    cmDeTamano(pos, e.tamano) ??
    anchoDelBordadoPct(pos, e, vistaMostrada) / PCT_POR_CM_FRENTE;
  return Math.max(10, cm * 10);
}
