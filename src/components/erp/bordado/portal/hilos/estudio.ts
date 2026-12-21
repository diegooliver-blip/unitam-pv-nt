import {
  asignarHilo,
  conPaso,
  deltaE2000,
  deshacer,
  hayQueDeshacer,
  hilosParaElNt,
  mapaActual,
  type AreaDelLogo,
  type HistorialDeMapa,
  type MapaDeHilos,
} from "@/lib/hilos-mapa";
import {
  DELTA_E_SE_PIERDE,
  hilosQueSePierden,
  type PrendaParaHilo,
} from "@/lib/bordado/hilo-contra-prenda";
import { leerRgb, type Rgb } from "@/lib/logo-compilador";
import { ETIQUETA_DEL_NIVEL, hilosMasCercanos, nivelDe, type HiloCandidato } from "./ficha";

/* EL ESTUDIO DE HILOS, LÓGICA PURA (comentario 23, tanda 2 de sucursal,
 * 2026-12-21: «estudio de hilos fácil, dinámico y animado»).
 *
 * Aquí sólo vive CÓMO SE ESCOGE: el orden del selector, los usados
 * recientemente, «usar en todas las zonas de este color», Deshacer, la alerta
 * de tono contra la tela y la previa con lo sugerido pintado. La detección y
 * el cálculo de sugerencias siguen en `hilos-mapa.ts` / `ficha.ts` (P23-R6) y
 * el mapa se escribe con las mismas `asignarHilo` de siempre (P23-R7). */

/* ── 1 · El selector: los más parecidos primero ─────────────────────────── */

/** Cuántos parecidos enseña el selector antes del buscador. */
export const PARECIDOS_EN_SELECTOR = 5;

export type OpcionDelSelector = HiloCandidato & {
  /** Sólo el primero: «el más parecido». */
  masParecido: boolean;
  /** ΔE en palabras (Exacto / Cercano / Revisar): el número va en `title`. */
  enPalabras: string;
};

/** Ordena por ΔE00 ascendente y marca el primero como «el más parecido». */
export function ordenarParaElSelector(candidatos: readonly HiloCandidato[]): OpcionDelSelector[] {
  return [...candidatos]
    .sort((a, b) => a.deltaE - b.deltaE)
    .map((c, i) => ({
      ...c,
      masParecido: i === 0,
      enPalabras: ETIQUETA_DEL_NIVEL[nivelDe(c.deltaE)],
    }));
}

/** Los parecidos al color DETECTADO de la zona (no al hilo que ya trae). */
export function opcionesDelSelector(
  area: Pick<AreaDelLogo, "color">,
  cuantos: number = PARECIDOS_EN_SELECTOR,
): OpcionDelSelector[] {
  return ordenarParaElSelector(hilosMasCercanos(area.color, cuantos));
}

/** «Ver uno que contraste»: los más parecidos a la zona que SÍ se leen sobre
 *  la tela (ΔE00 contra el tono de la tela ≥ `DELTA_E_SE_PIERDE`). */
export function opcionesQueContrastan(
  area: Pick<AreaDelLogo, "color">,
  tonoTela: Rgb,
  cuantos: number = PARECIDOS_EN_SELECTOR,
): OpcionDelSelector[] {
  const lejos = hilosMasCercanos(area.color, 400).filter((h) => {
    const rgb = leerRgb(h.rgb);
    return rgb != null && deltaE2000(rgb, tonoTela) >= DELTA_E_SE_PIERDE;
  });
  return ordenarParaElSelector(lejos.slice(0, cuantos));
}

/* ── 2 · Usados recientemente (del equipo, sin datos personales) ─────────── */

/** Sólo claves IRIS: nada del cliente ni de la persona. */
export const LLAVE_RECIENTES = "unitam.estudio-hilos.recientes.v1";
export const MAX_RECIENTES = 6;

type Almacen = Pick<Storage, "getItem" | "setItem">;

/** La clave usada va al frente, sin repetir, con tope. */
export function conReciente(lista: readonly string[], clave: string, max = MAX_RECIENTES): string[] {
  const c = clave.trim();
  if (!c) return [...lista];
  return [c, ...lista.filter((x) => x !== c)].slice(0, max);
}

export function leerRecientes(almacen: Almacen | null | undefined): string[] {
  try {
    const crudo = almacen?.getItem(LLAVE_RECIENTES);
    const v: unknown = crudo ? JSON.parse(crudo) : [];
    return Array.isArray(v)
      ? v.filter((x): x is string => typeof x === "string").slice(0, MAX_RECIENTES)
      : [];
  } catch {
    return [];
  }
}

export function guardarReciente(almacen: Almacen | null | undefined, clave: string): string[] {
  const nueva = conReciente(leerRecientes(almacen), clave);
  try {
    almacen?.setItem(LLAVE_RECIENTES, JSON.stringify(nueva));
  } catch {
    /* almacenamiento lleno o bloqueado: los recientes son comodidad */
  }
  return nueva;
}

/* ── 3 · Usar este hilo en todas las zonas de este color ─────────────────── */

type Hilo = { clave: string; nombre: string; rgb: string };

/** Las zonas visibles que hoy llevan el mismo hilo que `areaId` (ella incluida). */
export function zonasDelMismoColor(mapa: MapaDeHilos, areaId: string): string[] {
  const area = mapa.areas.find((a) => a.id === areaId);
  if (!area) return [];
  if (!area.hiloClave) return [area.id];
  return mapa.areas
    .filter((a) => a.poblacion > 0 && a.hiloClave === area.hiloClave)
    .map((a) => a.id);
}

/** Pone `hilo` en todas las zonas indicadas con `asignarHilo` (la misma que
 *  `cambiarPor` de la ficha): el mapa resultante es el de siempre. */
export function usarEnTodas(mapa: MapaDeHilos, zonas: readonly string[], hilo: Hilo): MapaDeHilos {
  return zonas.reduce((acc, id) => asignarHilo(acc, id, hilo), mapa);
}

/* ── 4 · Deshacer: el historial de `hilos-mapa` ─────────────────────────── */

export { conPaso, deshacer, hayQueDeshacer, mapaActual };
export type { HistorialDeMapa };

/* ── 5 · Lo sugerido también se pinta en la previa ───────────────────────── */

/** EL MAPA CON QUE SE PINTA LA PREVIA DEL ESTUDIO. Las zonas sugeridas con
 *  RGB de catálogo se marcan como elegidas SÓLO para recolorear la vista: así
 *  se ve lo que se va a bordar desde el inicio. El mapa del pedido no se toca
 *  (lo que viaja al NT, PDF y resumen sigue siendo `mapa`). */
export function mapaParaLaPrevia(mapa: MapaDeHilos): MapaDeHilos {
  let cambio = false;
  const areas = mapa.areas.map((a) => {
    if (a.origen !== "sugerido" || !a.hiloClave || !a.hiloRgb || !leerRgb(a.hiloRgb)) return a;
    cambio = true;
    return { ...a, origen: "manual" as const };
  });
  return cambio ? { ...mapa, areas } : mapa;
}

/* ── 6 · La alerta de tono contra la tela ────────────────────────────────── */

export type AlertaDeTono = { clave: string; nombre: string; texto: string; salida: string };

/** «Este hilo casi no se ve sobre la tela azul marino · Ver uno que contraste».
 *  Sin prenda (el estudio de /logotipo no la tiene): sin alerta. */
export function alertasDeTono(
  mapa: MapaDeHilos,
  prenda: PrendaParaHilo | null | undefined,
): AlertaDeTono[] {
  if (!prenda) return [];
  const hilos = hilosParaElNt(mapa).map((h) => ({
    clave: h.clave,
    nombre: h.nombre,
    rgb: leerRgb(h.rgb),
  }));
  const tela = prenda.color.trim().toLowerCase();
  return hilosQueSePierden(hilos, prenda).map((c) => ({
    clave: c.clave,
    nombre: c.nombre,
    texto: `Este hilo casi no se ve sobre la tela${tela ? ` ${tela}` : ""}`,
    salida: "Ver uno que contraste",
  }));
}
