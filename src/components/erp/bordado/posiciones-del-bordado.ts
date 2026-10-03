import { buscarPosicion, maximoDe } from "@/lib/ajuste-logo";
import { genericoDeSku } from "@/lib/posiciones-de-la-prenda";
import { claveLogotipo, cmDeTamano, type PosicionPrevia, type TamanoBordado } from "@/lib/bordado";
import type { ArteAjustado, Eleccion } from "@/lib/calculo";

/* VARIAS POSICIONES EN LA MISMA PRENDA · las cuentas del estudio.
 *
 * Con dos, tres o cuatro posiciones marcadas, cada una lleva SU tamaño y SU
 * medida: el pecho no mide lo que la espalda. Estas cuentas son las que usa
 * el estudio para elegir el tamaño de cada posición y para copiar un logotipo
 * a las demás sin pisarles la medida. Siguen siendo aritmética pura: los
 * máximos salen del catálogo de posiciones del ERP, no de aquí. */

/** El máximo de una posición EN ESA TALLA, del catálogo de posiciones del ERP
 *  (`maximoDe`). Si esa talla no tiene medida capturada, se usa el máximo con
 *  el que ya se ofrece la posición en el flujo rápido y se dice (`deLaTalla`
 *  en `false`): no se hereda la de otra talla en silencio. */
export function topeDeLaPosicion(
  pos: PosicionPrevia,
  talla: string,
  /** SKU o genérico de la prenda. La misma clave mide distinto según el tipo
   *  de prenda (08-01-4C: aro 11 en Polo Caballero, 8.5 en Polo Prime Dama),
   *  así que se busca DENTRO del modelo (`buscarPosicion`). */
  modelo?: string | null,
): { cm: number | null; deLaTalla: boolean } {
  const p = buscarPosicion(pos.clave, modelo ? genericoDeSku(modelo) : null);
  const m = p ? maximoDe(p, talla) : null;
  const cm = m ? (m.aroCm ?? m.anchoCm) : null;
  return cm != null && cm > 0 ? { cm, deLaTalla: true } : { cm: pos.maxCm, deLaTalla: false };
}

/** La misma posición con el máximo de esa talla: la que miden los botones de
 *  tamaño, la regla de centímetros y el dibujo sobre la prenda. */
export function posicionEnLaTalla(
  pos: PosicionPrevia,
  talla: string,
  modelo?: string | null,
): PosicionPrevia {
  const t = topeDeLaPosicion(pos, talla, modelo);
  return t.cm === pos.maxCm ? pos : { ...pos, maxCm: t.cm };
}

/** Qué tamaño de mostrador corresponde a una medida en cm, con las MISMAS
 *  bandas que enseñan los botones (`cmDeTamano`): el más chico cuyo cm la
 *  cubre. Por encima del grande sigue siendo grande —la regla no deja pasar
 *  del máximo de la posición—. */
export function tamanoDeCm(
  pos: PosicionPrevia,
  cm: number,
  opciones: readonly TamanoBordado[] = ["chico", "mediano", "grande"],
): TamanoBordado | null {
  let ultimo: TamanoBordado | null = null;
  for (const t of opciones) {
    const c = cmDeTamano(pos, t);
    if (c == null) continue;
    ultimo = t;
    if (cm <= c + 1e-6) return t;
  }
  return ultimo;
}

/** El lado mayor del bordado, en cm: la medida que ya trae el arte o, si no
 *  la trae, la del tamaño elegido en esa posición. */
export function ladoMayorCm(
  pos: PosicionPrevia,
  e: Pick<Eleccion, "arte" | "tamano">,
): number | null {
  const a = e.arte;
  if (a?.anchoCm != null && a.altoCm != null && (a.posicionAjuste || a.medidaFijada)) {
    return Math.max(a.anchoCm, a.altoCm);
  }
  return cmDeTamano(pos, e.tamano);
}

/** Ancho entre alto del arte, de lo que ya se sabe de él: su medida en cm o
 *  su contorno en píxeles. `null` si no se sabe —un logotipo del catálogo sin
 *  medir—: entonces no se escribe ninguna medida, porque el alto sería
 *  inventado. */
export function proporcionDelArte(arte: ArteAjustado | undefined): number | null {
  if (!arte) return null;
  if (arte.anchoCm && arte.altoCm) return arte.anchoCm / arte.altoCm;
  if (arte.anchoPx && arte.altoPx) return arte.anchoPx / arte.altoPx;
  return null;
}

/** El arte con su lado mayor a `cm`, conservando la proporción. Una persona
 *  eligió la medida: queda fijada. */
export function arteConLadoMayor(arte: ArteAjustado, cm: number, proporcion: number): ArteAjustado {
  const r = (v: number) => Math.round(v * 10) / 10;
  return {
    ...arte,
    anchoCm: proporcion >= 1 ? r(cm) : r(cm * proporcion),
    altoCm: proporcion >= 1 ? r(cm / proporcion) : r(cm),
    medidaFijada: true,
  };
}

/** Lo que se copia de un bordado a otra posición cuando va «el mismo logotipo
 *  en todas»: QUÉ va (logotipo o texto, hilos, fondo, técnica), nunca DÓNDE ni
 *  DE QUÉ TAMAÑO. El destino conserva su tamaño y su medida; el contorno del
 *  arte viaja, reescalado al lado mayor del destino, y la posición del ajuste
 *  no, porque era la del origen. `null` si no hay nada que cambiar. */
export function copiaDelBordado(
  origen: Eleccion,
  destino: Eleccion,
  posDestino: PosicionPrevia,
): Partial<Eleccion> | null {
  const mismoContenido =
    origen.modo === destino.modo &&
    origen.logo === destino.logo &&
    origen.logoNombre === destino.logoNombre &&
    origen.arteDelCliente === destino.arteDelCliente &&
    origen.tipo === destino.tipo &&
    JSON.stringify(origen.texto) === JSON.stringify(destino.texto);
  if (mismoContenido) return null;

  const parche: Partial<Eleccion> = {
    modo: origen.modo,
    logo: origen.logo,
    logoNombre: origen.logoNombre,
    arteDelCliente: origen.arteDelCliente,
    tipo: origen.tipo,
    texto: origen.texto,
    fondo: origen.fondo ?? null,
    mapaHilos: origen.mapaHilos ?? null,
  };
  const lado = ladoMayorCm(posDestino, destino);
  const prop = proporcionDelArte(origen.arte);
  if (origen.arte && lado != null && prop != null) {
    const { posicionAjuste: _deOtraPosicion, ...contorno } = origen.arte;
    parche.arte = {
      ...arteConLadoMayor(contorno, lado, prop),
      claveTamano: claveLogotipo(origen.tipo, destino.tamano),
    };
  } else if (destino.arte) {
    /* Sin medida que reescalar, el destino no se queda con el contorno ni la
     * medida de un arte que ya no lleva: vuelve a medirse por su tamaño. */
    const { posicionAjuste: _p, proceso: _q, ...resto } = destino.arte;
    parche.arte = {
      ...resto,
      anchoCm: null,
      altoCm: null,
      vertices: [],
      segmentos: [],
      anchoPx: 0,
      altoPx: 0,
      confianza: 0,
      medidaFijada: false,
      claveTamano: claveLogotipo(origen.tipo, destino.tamano),
    };
  }
  return parche;
}
