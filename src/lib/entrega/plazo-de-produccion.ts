import tabla from "@/../datos-reales/negocio/plazos-de-produccion.json";

/* EL PLAZO REAL DE PRODUCCIÓN (Diego, 30-nov-2026).
 *
 * El plazo del NT (pvCatRelSucFecEnt: «01 ENTREGA INMEDIATA, 2 d») no es lo
 * que tarda un pedido. Diego dio los plazos reales:
 *   Super Fast con bordado 3 días · normal con bordado 8 ·
 *   Super Fast de puras prendas 2 · normal de puras prendas 5-6 (se toma 6).
 * Días HÁBILES (sin sábado, domingo ni festivos del ERP), contados después del
 * día en que el pedido entra a producción. Un Super Fast entra HOY si hay cupo
 * en pvTopeSF y es antes de las 16:00 (Spu_SuperFastInfo.sql:15); si no, el
 * siguiente día hábil. La temporada se suma encima (temporada.ts). Puro. */

export type Modalidad = "super-fast" | "normal";
type Fila = { modalidad: Modalidad; personalizado: boolean; dias: number };

export const PLAZOS_DE_PRODUCCION: readonly Fila[] = (tabla as { plazos: Fila[] }).plazos;

export const HORA_DE_CORTE = 16;

const aUtc = (s: string) =>
  new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8))));
const aTexto = (d: Date) => d.toISOString().slice(0, 10).replaceAll("-", "");
const habil = (d: Date, festivos: ReadonlySet<string>) =>
  d.getUTCDay() !== 0 && d.getUTCDay() !== 6 && !festivos.has(aTexto(d));

/** El siguiente día hábil DESPUÉS de `dia` (yyyymmdd). */
export function siguienteHabil(dia: string, festivos: ReadonlySet<string> = new Set()): string {
  const d = aUtc(dia);
  do d.setUTCDate(d.getUTCDate() + 1);
  while (!habil(d, festivos));
  return aTexto(d);
}

/** `n` días hábiles después de `desde`. */
export function masHabiles(
  desde: string,
  n: number,
  festivos: ReadonlySet<string> = new Set(),
): string {
  let d = desde;
  for (let i = 0; i < n; i++) d = siguienteHabil(d, festivos);
  return d;
}

export function diasDeProduccion(modalidad: Modalidad, personalizado: boolean): number {
  const f = PLAZOS_DE_PRODUCCION.find(
    (p) => p.modalidad === modalidad && p.personalizado === personalizado,
  );
  if (!f) throw new Error(`Sin plazo de producción para ${modalidad}/${personalizado}`);
  return f.dias;
}

export type BaseDeProduccion = {
  /** yyyymmdd: el día en que el pedido entra a producción. */
  entra: string;
  dias: number;
  /** yyyymmdd: entra + días hábiles. */
  fechaBase: string;
  /** «Super Fast con bordado: 3 días hábiles desde hoy». */
  procedimiento: string;
  avisos: string[];
};

export function baseDeProduccion(e: {
  hoy: string;
  hora: number;
  modalidad: Modalidad;
  personalizado: boolean;
  festivos?: ReadonlySet<string>;
  /** Super Fast: ¿cabe hoy en el cupo de pvTopeSF? `null` = no se pudo revisar. */
  cupoHoy?: boolean | null;
}): BaseDeProduccion {
  const festivos = e.festivos ?? new Set<string>();
  const dias = diasDeProduccion(e.modalidad, e.personalizado);
  const avisos: string[] = [];
  let entra = habil(aUtc(e.hoy), festivos) ? e.hoy : siguienteHabil(e.hoy, festivos);
  let cuando = entra === e.hoy ? "hoy" : "el siguiente día hábil";
  if (e.modalidad === "super-fast" && entra === e.hoy) {
    if (e.hora >= HORA_DE_CORTE) {
      entra = siguienteHabil(e.hoy, festivos);
      cuando = "el siguiente día hábil (pasadas las 16:00)";
    } else if (e.cupoHoy === false) {
      entra = siguienteHabil(e.hoy, festivos);
      cuando = "el siguiente día hábil (sin cupo Super Fast hoy)";
    } else if (e.cupoHoy == null) {
      avisos.push(
        "No se pudo revisar el cupo Super Fast de hoy en el ERP: se supone que entra hoy.",
      );
    }
  }
  const que =
    (e.modalidad === "super-fast" ? "Super Fast" : "Pedido normal") +
    (e.personalizado ? " con bordado" : " de puras prendas");
  return {
    entra,
    dias,
    fechaBase: masHabiles(entra, dias, festivos),
    procedimiento: `${que}: ${dias} días hábiles; entra a producción ${cuando}.`,
    avisos,
  };
}
