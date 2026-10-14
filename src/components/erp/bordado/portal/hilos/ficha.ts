import { CATALOGO_PARA_EMPAREJAR } from "@/lib/catalogo-hilos";
import {
  aLab,
  deltaE2000Lab,
  hilosParaElNt,
  type AreaDelLogo,
  type MapaDeHilos,
} from "@/lib/hilos-mapa";
import { HILOS_SUGERIDOS_MAX, leerRgb, type Rgb } from "@/lib/logo-compilador";

/* LA FICHA TÉCNICA DE HILOS (MEJORAS-2026-10-14 §3, orden de Diego).
 *
 * Sólo LEE el mapa de hilos: el mismo `MapaDeHilos` que va al alta del NT, al
 * PDF y al JSON (`hilosParaElNt`). Nada de aquí se manda ni se guarda; las
 * correcciones siguen pasando por `asignarHilo` / `quitarHilo` / `agregarHilo`.
 *
 * Vive en el portal y no en `src/lib/hilos-mapa.ts` porque el motor es de otro
 * dominio: cuando el integrador lo suba al motor, esta capa se vuelve un
 * reexport. */

/** Exacto ΔE00 < 2 · Cercano 2–5 · Revisar > 5. Convive con la `Confianza` del
 *  motor (alta ≤ 2 · media ≤ 10), que sigue decidiendo `areasARevisar` y la
 *  ficha impresa; esta es más estricta y es la que se enseña junto a cada hilo.
 *  PENDIENTE DE CALIBRAR contra `areasCorregidasAMano`, igual que las otras. */
export type NivelDeHilo = "exacto" | "cercano" | "revisar";
export const DELTA_E_EXACTO = 2;
export const DELTA_E_CERCANO = 5;

export function nivelDe(deltaE: number): NivelDeHilo {
  if (deltaE < DELTA_E_EXACTO) return "exacto";
  if (deltaE <= DELTA_E_CERCANO) return "cercano";
  return "revisar";
}

export const ETIQUETA_DEL_NIVEL: Record<NivelDeHilo, string> = {
  exacto: "Exacto",
  cercano: "Cercano",
  revisar: "Revisar",
};

export type HiloCandidato = { clave: string; nombre: string; rgb: string; deltaE: number };

export const ALTERNATIVAS_POR_COLOR = 2;

/** Los hilos más cercanos en ΔE00 a un color, SÓLO de `CATALOGO_PARA_EMPAREJAR`
 *  (carta real con RGB del ERP): los de color estimado nunca se proponen solos
 *  (regla de Diego, 2026-10-07). Sin catálogo, vacío: no se inventa. */
export function hilosMasCercanos(color: Rgb, cuantos: number, excepto?: string): HiloCandidato[] {
  const lab = aLab(color);
  const out: HiloCandidato[] = [];
  for (const h of CATALOGO_PARA_EMPAREJAR) {
    if (h.clave === excepto) continue;
    const rgb = leerRgb(h.rgb);
    if (!rgb) continue;
    out.push({
      clave: h.clave,
      nombre: h.nombre,
      rgb: h.rgb,
      deltaE: deltaE2000Lab(lab, aLab(rgb)),
    });
  }
  return out.sort((a, b) => a.deltaE - b.deltaE).slice(0, cuantos);
}

export type RenglonDeFicha = {
  clave: string;
  nombre: string;
  rgb: string;
  /** Parte del dibujo (0–1) que cubren sus zonas. 0 si es agregado sin zona. */
  cobertura: number;
  /** Nivel del ΔE00 de su zona sugerida más grande; `null` si se puso a mano. */
  nivel: NivelDeHilo | null;
  deltaE: number | null;
  /** Ids de las zonas del arte que lleva: lo que se resalta al tocarlo. */
  zonas: string[];
  /** Dos hilos de la carta cercanos al color de su zona más grande. */
  alternativas: HiloCandidato[];
};

/** Un renglón por hilo, en el MISMO orden que el alta al NT. */
export function fichaDeHilos(mapa: MapaDeHilos): RenglonDeFicha[] {
  const total = mapa.areas.reduce((s, a) => s + a.poblacion, 0);
  return hilosParaElNt(mapa).map((h) => {
    const zonas = mapa.areas
      .filter((a) => a.hiloClave === h.clave && a.poblacion > 0)
      .sort((a, b) => b.poblacion - a.poblacion);
    const sugerida = zonas.find((a) => a.origen === "sugerido" && a.deltaE != null);
    const deltaE = sugerida?.deltaE ?? null;
    const mayor: AreaDelLogo | undefined = zonas[0];
    return {
      clave: h.clave,
      nombre: h.nombre,
      rgb: h.rgb,
      cobertura: total > 0 ? zonas.reduce((s, a) => s + a.poblacion, 0) / total : 0,
      nivel: deltaE != null && Number.isFinite(deltaE) ? nivelDe(deltaE) : null,
      deltaE,
      zonas: zonas.map((a) => a.id),
      alternativas: mayor ? hilosMasCercanos(mayor.color, ALTERNATIVAS_POR_COLOR, h.clave) : [],
    };
  });
}

/** Desde cuántos tonos distintos juntados en un solo hilo se avisa degradado.
 *  3, ELECCIÓN DECLARADA, PENDIENTE DE CALIBRAR. */
export const UMBRAL_DEGRADADO = 3;

export type AvisoMedible = { id: string; que: string };

/** Lo que el motor tendría que anotar para medir los avisos. HOY NO LO ANOTA
 *  (petición al integrador: `tonosDistintos` por área desde
 *  `agruparEnClusters`, y `coloresDelArte` antes del tope de 12 en
 *  `leerColoresDeDatos`). Sin esos campos no se puede medir y no se avisa. */
type AreaMedida = AreaDelLogo & { tonosDistintos?: number };
type MapaMedido = MapaDeHilos & { coloresDelArte?: number };

/** Sólo avisos medibles. El mínimo bordable en mm NO va (decisión D8: no está
 *  en el ERP ni lo ha dado Diego). */
export function avisosMedibles(mapa: MapaDeHilos): AvisoMedible[] {
  const m = mapa as MapaMedido;
  const out: AvisoMedible[] = [];
  const degradados = (m.areas as AreaMedida[]).filter(
    (a) => a.poblacion > 0 && (a.tonosDistintos ?? 1) >= UMBRAL_DEGRADADO,
  );
  if (degradados.length > 0) {
    out.push({
      id: "degradado",
      que: "El logotipo tiene un degradado: varios tonos quedan en un solo hilo.",
    });
  }
  if ((m.coloresDelArte ?? 0) > HILOS_SUGERIDOS_MAX) {
    out.push({
      id: "mas-de-12",
      que: `El arte tiene ${m.coloresDelArte} colores y el ERP admite ${HILOS_SUGERIDOS_MAX} hilos: se propusieron los que más ocupan.`,
    });
  }
  return out;
}
