import { nombreDeLogo } from "@/lib/logos-norte-url";
import type { Partida, RenglonTalla } from "@/lib/calculo";
import type { TamanoBordado } from "@/lib/bordado";

/* Digitalización · R24 y R25, las dos reglas más caras que trajeron las
 * colaboradoras (proceso-02, 2026-09-11).
 *
 * R24 — Sin la línea de servicio "digitalización", el pedido NO RECIBE
 * SEGUIMIENTO aunque todo lo demás esté correcto. En el sistema actual nadie se
 * entera: es un punto de falla silencioso. Aquí es una validación dura, no un
 * recordatorio, porque un sistema nuevo no debería poder repetir ese error.
 *
 * R25 — Se cobra UNA digitalización POR TAMAÑO DE LOGOTIPO, no por prenda. El
 * mismo logo en cinco prendas al mismo tamaño es una sola. Por eso las líneas
 * de digitalización son del PEDIDO y no de la partida: cobrarlas por partida
 * —como se hacía hasta v30— le cobraba cinco veces al cliente lo mismo.
 *
 * El mismo logo en DOS tamaños distintos son DOS digitalizaciones: confirmado
 * por el negocio el 2026-09-29 («tamaño chico cuesta 160 pesos y el mismo
 * logotipo en mediano se cobra como una segunda digitalización»). Era el
 * pendiente #5 de conocimiento/negocio/pendientes.md.
 */

/** Una digitalización a cobrar: un arte del cliente, a un tamaño. */
export type Digitalizacion = {
  /** Clave del logotipo, o cadena vacía si el arte todavía no tiene clave. */
  logo: string;
  logoNombre: string;
  tamano: TamanoBordado;
  /** Cuántas prendas del pedido la comparten. Solo para explicárselo a quien lee. */
  prendas: number;
};

const llave = (logo: string, nombre: string, tamano: TamanoBordado) =>
  `${logo || nombre || "(arte sin clave)"}::${tamano}`;

/** Las digitalizaciones que el pedido REQUIERE, ya deduplicadas por R25.
 *
 * Se recorre el pedido a mano en vez de reusar bordadosDe() para no crear un
 * ciclo de importación con calculo.ts: aquí solo entra el tipo. */
export function digitalizacionesDe(partidas: Partida[]): Digitalizacion[] {
  const porLlave = new Map<string, Digitalizacion>();
  for (const p of partidas) {
    for (const r of p.renglones as RenglonTalla[]) {
      for (const e of Object.values(r.elecciones)) {
        if (!e.arteDelCliente) continue;
        const k = llave(e.logo, e.logoNombre, e.tamano);
        const ya = porLlave.get(k);
        if (ya) ya.prendas += 1;
        else
          porLlave.set(k, {
            logo: e.logo,
            logoNombre: e.logoNombre,
            tamano: e.tamano,
            prendas: 1,
          });
      }
    }
  }
  return [...porLlave.values()];
}

export type FaltaDigitalizacion = {
  /** Clave del catálogo, si la tiene. */
  logo: string;
  /** OJO: cuando el arte lo sube el cliente, esto trae la imagen entera como
   *  data URL, no un nombre. Para mostrarlo se pasa por `nombreDeLogo()`. */
  logoNombre: string;
  tamano: TamanoBordado;
};

/** R24 · La validación dura.
 *
 * Compara lo que el pedido requiere contra las líneas de servicio que
 * efectivamente lleva. Lo que salga de aquí NO es un aviso: mientras tenga algo
 * dentro, el pedido no puede darse por completo. */
export function faltanDigitalizaciones(
  partidas: Partida[],
  lineas: Digitalizacion[],
): FaltaDigitalizacion[] {
  const presentes = new Set(lineas.map((l) => llave(l.logo, l.logoNombre, l.tamano)));
  return digitalizacionesDe(partidas)
    .filter((d) => !presentes.has(llave(d.logo, d.logoNombre, d.tamano)))
    .map((d) => ({ logo: d.logo, logoNombre: d.logoNombre, tamano: d.tamano }));
}

/** El texto que se le muestra a quien atiende cuando la validación muerde.
 * Explica la consecuencia real, no "falta un campo". */
export function motivoDigitalizacion(faltan: FaltaDigitalizacion[]): string {
  if (faltan.length === 0) return "";
  const cuales = faltan
    .map((f) => `${nombreDeLogo(f.logo, f.logoNombre)} (${f.tamano})`)
    .join(", ");
  return (
    `Este pedido lleva arte nuevo del cliente y le falta la línea de digitalización de: ${cuales}. ` +
    `Sin esa línea el pedido no recibe seguimiento y nadie se entera: no se puede cerrar así.`
  );
}
