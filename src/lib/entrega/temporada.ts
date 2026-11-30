import tabla from "@/../datos-reales/negocio/temporadas-de-entrega.json";

/* LA TEMPORADA COMO DATO (v44 · Proyecto 8A, C35/C36).
 *
 * El NT calcula la fecha de entrega sin temporada (Diego, 30-nov-2026: «muchas
 * colaboradoras nuevas NO revisan y les dicen a los clientes la fecha del NT
 * que está MAL»). Aquí vive la ÚNICA regla que la corrige; ninguna pantalla
 * suma días por su cuenta.
 *
 * Reglas (defaults del prompt v44, anotados en docs/decisiones-producto.md):
 *  - Activación conservadora: aplica si el pedido se levanta dentro de la
 *    temporada O si la fecha base cae dentro de ella (un pedido del 30-nov que
 *    se entregaría el 3-dic también recibe los 5 días).
 *  - Unidad: la misma que el cálculo del ERP. El plazo del NT cuenta días
 *    HÁBILES (EditorPedido.cs:1387-1402, `fechaDiasHabiles`), así que los días
 *    extra se cuentan hábiles: sábado y domingo no cuentan, y la fecha final
 *    nunca cae en fin de semana. El ERP no tiene calendario de días inhábiles
 *    en el código leído: NO verificado si existe en la base.
 *  - Traslape: gana la temporada de más días; no se acumulan.
 *  - Aplica a Super Fast y a normal (Diego: «aunque sea SUPER FAST»).
 * Puro: sin reloj, sin red. */

export type Modalidad = "super-fast" | "normal";

export type Temporada = {
  id: string;
  nombre: string;
  /** "MM-DD", inclusive. Si `desde` > `hasta`, la temporada cruza el año. */
  desde: string;
  hasta: string;
  diasExtra: number;
  unidad: "habiles" | "naturales";
  aplicaA: Modalidad[];
  vigente: boolean;
  procedencia: { tipo: "REAL" | "PENDIENTE" | "DEMO"; quien: string; fecha: string; cita: string };
};

export const TEMPORADAS: readonly Temporada[] = (tabla as { temporadas: Temporada[] }).temporadas;

/** Un ajuste a la fecha base, con su regla citada: se muestra tal cual. */
export type AjusteDeEntrega = {
  /** «festivo» y «traspaso» los agrega la revisión en vivo (v44 · P8B,
   *  `entrega/en-vivo.ts`); aquí sólo nace «temporada». */
  regla: "temporada" | "festivo" | "traspaso";
  id: string;
  /** `null` = no se sabe cuántos (el traspaso: lo confirma la tienda). */
  dias: number | null;
  unidad: Temporada["unidad"];
  /** «+5 días hábiles por temporada de diciembre». */
  texto: string;
  /** Por qué entró: «se levanta en temporada» o «la entrega cae en temporada». */
  porque: string;
  procedencia: Temporada["procedencia"];
};

export type FechaConTemporada = {
  /** yyyymmdd, la que viene del plazo del ERP. */
  fechaBase: string;
  /** yyyymmdd, la que se le dice al cliente. */
  fechaFinal: string;
  ajustes: AjusteDeEntrega[];
};

const mmdd = (yyyymmdd: string) => `${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;

export function dentroDe(t: Pick<Temporada, "desde" | "hasta">, yyyymmdd: string): boolean {
  const d = mmdd(yyyymmdd);
  return t.desde <= t.hasta ? d >= t.desde && d <= t.hasta : d >= t.desde || d <= t.hasta;
}

const aUtc = (s: string) =>
  new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8))));
const aTexto = (d: Date) => d.toISOString().slice(0, 10).replaceAll("-", "");

/** Suma días a una fecha yyyymmdd. Hábiles: salta sábado y domingo. */
export function sumarDias(yyyymmdd: string, dias: number, unidad: Temporada["unidad"]): string {
  const d = aUtc(yyyymmdd);
  if (unidad === "naturales") {
    d.setUTCDate(d.getUTCDate() + dias);
    return aTexto(d);
  }
  let cont = 0;
  while (cont < dias) {
    d.setUTCDate(d.getUTCDate() + 1);
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) cont++;
  }
  return aTexto(d);
}

/** La fecha final con la temporada aplicada. `levantadoEl` y `fechaBase` en
 *  yyyymmdd, ya en la hora de la sucursal. */
export function aplicarTemporada(e: {
  fechaBase: string;
  levantadoEl: string;
  modalidad: Modalidad;
  temporadas?: readonly Temporada[];
}): FechaConTemporada {
  const candidatas = (e.temporadas ?? TEMPORADAS)
    .filter((t) => t.vigente && t.diasExtra > 0 && t.aplicaA.includes(e.modalidad))
    .flatMap((t) => {
      const porLevantar = dentroDe(t, e.levantadoEl);
      const porEntrega = dentroDe(t, e.fechaBase);
      if (!porLevantar && !porEntrega) return [];
      return [
        { t, porque: porLevantar ? "se levanta en temporada" : "la entrega cae en temporada" },
      ];
    })
    .sort((a, b) => b.t.diasExtra - a.t.diasExtra);
  const gana = candidatas[0];
  if (!gana) return { fechaBase: e.fechaBase, fechaFinal: e.fechaBase, ajustes: [] };
  const { t, porque } = gana;
  return {
    fechaBase: e.fechaBase,
    fechaFinal: sumarDias(e.fechaBase, t.diasExtra, t.unidad),
    ajustes: [
      {
        regla: "temporada",
        id: t.id,
        dias: t.diasExtra,
        unidad: t.unidad,
        texto: `+${t.diasExtra} días ${t.unidad === "habiles" ? "hábiles " : ""}por ${t.nombre}`,
        porque,
        procedencia: t.procedencia,
      },
    ],
  };
}

/** «martes 8 de diciembre» desde yyyymmdd. */
export function fechaEnPalabras(yyyymmdd: string): string {
  return aUtc(yyyymmdd).toLocaleDateString("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}
