import { cuentaComoBordado, type Partida } from "@/lib/calculo";
import { huellaDeLogotipo } from "@/lib/banco-de-logotipos";
import { nombreDePosicion } from "@/lib/mapa-de-posiciones";
import { renglonesPorGrupo, tieneGrupos } from "@/lib/personalizacion/grupos-de-piezas";

/* UNA SOLA VERDAD (v46 · A1, recorrido del 1-dic en producción).
 *
 * Un logotipo «sin posición» se estaciona en una clave REAL del ERP
 * (`Eleccion.sinPosicion`, `logo-sin-posicion.ts`), y los cajones libres
 * salen en el orden del mapa: con 3 logotipos agregados seguidos, los tres
 * cajones caen en claves de la MISMA parte (Pecho izquierdo). Mientras la
 * marca siga, nada se cobra ni se pinta. Pero si la marca se quita en su
 * lugar (tocar la parte donde espera → `soltarProvisional`) quedan dos
 * logotipos cobrables en la misma parte: la hoja cobra los dos y la previa
 * dibuja uno encima del otro (o sólo uno). Eso es lo que este módulo detecta.
 *
 * Los TEXTOS quedan fuera: logotipo + texto en el mismo pecho es una
 * excepción definida por Diego (2026-11-23). */

export type LogosEncimados = {
  partida: string;
  descripcion: string;
  parte: string;
  /** Los nombres de los logotipos que comparten la parte. */
  nombres: string[];
};

/** Logotipos DISTINTOS que se cobran en la misma parte de la prenda. */
export function logosEncimados(partidas: readonly Partida[]): LogosEncimados[] {
  const out: LogosEncimados[] = [];
  for (const p of partidas) {
    /* GRUPOS DE PIEZAS (2026-12-09): dos logotipos distintos en la misma parte
     * NO están encimados si van en grupos distintos (son piezas distintas). Se
     * revisa cada grupo por separado; sin grupos, todas las tallas juntas, como
     * siempre. */
    const conGrupos = p.renglones.some(tieneGrupos);
    const tandas = conGrupos
      ? renglonesPorGrupo(p.renglones).map((r) => [r])
      : [p.renglones];
    const dichas = new Set<string>();
    for (const tanda of tandas) {
    const porParte = new Map<string, Map<string, string>>();
    for (const r of tanda) {
      if (r.cantidad <= 0) continue;
      for (const [clave, e] of Object.entries(r.elecciones)) {
        if (!cuentaComoBordado(e) || e.modo !== "imagen") continue;
        const parte = nombreDePosicion(clave, r.sku);
        const logos = porParte.get(parte) ?? new Map<string, string>();
        logos.set(huellaDeLogotipo(e), e.logoNombre?.trim() || e.logo?.trim() || clave);
        porParte.set(parte, logos);
      }
    }
    for (const [parte, logos] of porParte)
      if (logos.size > 1 && !dichas.has(parte)) {
        dichas.add(parte);
        out.push({
          partida: p.id,
          descripcion: p.descripcion,
          parte,
          nombres: [...logos.values()],
        });
      }
    }
  }
  return out;
}

/** Lo que dice el cierre: cuál y dónde, y que se arregla en «Dónde va». */
export function motivoEncimados(l: LogosEncimados): string {
  return `Falta ponerle lugar a ${l.nombres.slice(1).join(" y ")}: comparte ${l.parte} con ${l.nombres[0]} (${l.descripcion}). En el estudio, «Dónde va».`;
}
