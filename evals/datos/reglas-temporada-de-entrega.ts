/* v44 · 8A · La temporada como dato: diciembre +5 días hábiles, aun en Super
 * Fast, con activación conservadora. Reloj inyectado: nada depende de hoy. */
import {
  aplicarTemporada,
  dentroDe,
  sumarDias,
  TEMPORADAS,
  type Temporada,
} from "../../src/lib/entrega/temporada";
import { diaEnTampico, fechaDiasHabiles } from "../../src/lib/erp/pedido-pv/armar";

let fallos = 0;
const caso = (nombre: string, ok: boolean, detalle = "") => {
  if (!ok) fallos++;
  console.log(`${ok ? "OK " : "XX "} ${nombre}${ok ? "" : ` — ${detalle}`}`);
};

const dic = TEMPORADAS.find((t) => t.id === "diciembre");
caso(
  "semilla diciembre REAL, +5, vigente",
  !!dic && dic.diasExtra === 5 && dic.procedencia.tipo === "REAL" && dic.vigente,
);

// Caso 1 · 15-nov, entrega en noviembre → sin ajuste.
let r = aplicarTemporada({
  fechaBase: "20261117",
  levantadoEl: "20261115",
  modalidad: "super-fast",
});
caso(
  "1 · noviembre sin ajuste",
  r.fechaFinal === "20261117" && r.ajustes.length === 0,
  JSON.stringify(r),
);

// Caso 2 · 1-dic Super Fast → base + 5 hábiles. Base mié 2-dic → mié 9-dic.
r = aplicarTemporada({ fechaBase: "20261202", levantadoEl: "20261201", modalidad: "super-fast" });
caso(
  "2 · 1-dic Super Fast +5 hábiles",
  r.fechaFinal === "20261209" && r.ajustes[0]?.porque === "se levanta en temporada",
  JSON.stringify(r),
);

// Caso 3 · normal en diciembre → +5.
r = aplicarTemporada({ fechaBase: "20261214", levantadoEl: "20261210", modalidad: "normal" });
caso("3 · normal en diciembre +5", r.fechaFinal === "20261221", r.fechaFinal);

// Caso 4 · 30-nov con base 3-dic → +5, «la entrega cae en temporada».
r = aplicarTemporada({ fechaBase: "20261203", levantadoEl: "20261130", modalidad: "super-fast" });
caso(
  "4 · 30-nov, entrega 3-dic → +5",
  r.fechaFinal === "20261210" && r.ajustes[0]?.porque === "la entrega cae en temporada",
  JSON.stringify(r),
);

// 31-dic → 1-ene: se levanta en temporada aunque la entrega caiga en enero.
r = aplicarTemporada({ fechaBase: "20270104", levantadoEl: "20261231", modalidad: "normal" });
caso("31-dic → entrega en enero también suma", r.fechaFinal === "20270111", r.fechaFinal);

// Caso 10 · una temporada nueva en la tabla aplica sin tocar código; traslape: la de más días.
const extra: Temporada = {
  ...dic!,
  id: "regreso",
  nombre: "regreso a clases",
  desde: "08-01",
  hasta: "08-31",
  diasExtra: 3,
};
r = aplicarTemporada({
  fechaBase: "20270812",
  levantadoEl: "20270810",
  modalidad: "normal",
  temporadas: [...TEMPORADAS, extra],
});
caso(
  "10 · temporada nueva aplica",
  r.fechaFinal === "20270817" && r.ajustes[0]?.id === "regreso",
  JSON.stringify(r),
);
const largo: Temporada = { ...dic!, id: "pico", desde: "12-20", hasta: "12-31", diasExtra: 8 };
r = aplicarTemporada({
  fechaBase: "20261222",
  levantadoEl: "20261221",
  modalidad: "normal",
  temporadas: [dic!, largo],
});
caso(
  "traslape: gana la de más días, no se acumulan",
  r.ajustes.length === 1 && r.ajustes[0]!.dias === 8,
  JSON.stringify(r),
);

// Temporada que cruza el año.
caso(
  "temporada que cruza el año",
  dentroDe({ desde: "12-15", hasta: "01-10" }, "20270105") &&
    !dentroDe({ desde: "12-15", hasta: "01-10" }, "20270111"),
);

// Hábiles: nunca cae en fin de semana.
caso("hábiles saltan el fin de semana", sumarDias("20261204", 1, "habiles") === "20261207");

// Reloj en el borde: 30-nov 23:59 y 1-dic 00:01 en Tampico.
caso(
  "30-nov 23:59 Tampico es 30-nov",
  diaEnTampico(new Date("2026-12-01T05:59:00Z")) === "20261130",
);
caso("1-dic 00:01 Tampico es 1-dic", diaEnTampico(new Date("2026-12-01T06:01:00Z")) === "20261201");

// Plazo del ERP (01 · 2 días hábiles) levantado el lunes 30-nov → base mar 1-dic → +5 → mar 8-dic.
const hoy = new Date("2026-11-30T17:00:00Z");
const base = fechaDiasHabiles(hoy, 2);
r = aplicarTemporada({ fechaBase: base, levantadoEl: diaEnTampico(hoy), modalidad: "super-fast" });
caso(
  "plazo 01 el 30-nov → base y final",
  base === "20261201" && r.fechaFinal === "20261208",
  `${base} → ${r.fechaFinal}`,
);

console.log(fallos ? `\n${fallos} fallo(s)` : "\nTodo en verde");
process.exit(fallos ? 1 : 0);
