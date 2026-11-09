import { HISTERESIS, RADIO_IMAN, destinoEn, type DestinoMedido } from "@/lib/arrastre-destino";

/* v44 · R1 / R7: a qué ZONA cae el logotipo arrastrado (geometría pura).
 * Correr: `tsx evals/datos/reglas-arrastre-destino.ts`. */

let fallas = 0;
const comprobar = (nombre: string, ok: boolean, detalle = "") => {
  console.log(`${ok ? "ok " : "FALLA"}  ${nombre}${detalle ? ` · ${detalle}` : ""}`);
  if (!ok) fallas++;
};
const punto = (parte: string, cx: number, cy: number, disponible = true): DestinoMedido => ({
  parte,
  nombre: parte,
  tipo: "punto",
  cx,
  cy,
  disponible,
});
const caja = (
  parte: string,
  izq: number,
  arr: number,
  der: number,
  aba: number,
): DestinoMedido => ({
  parte,
  nombre: parte,
  tipo: "caja",
  cx: (izq + der) / 2,
  cy: (arr + aba) / 2,
  izq,
  arr,
  der,
  aba,
  disponible: true,
});
const pechoDer = punto("Pecho derecho", 300, 300);
const pechoIzq = punto("Pecho izquierdo", 400, 300);
const destinos = [pechoDer, pechoIzq, caja("Manga derecha", 0, 0, 100, 40)];

comprobar("sobre el punto → su zona", destinoEn(305, 298, destinos)?.parte === "Pecho derecho");
comprobar(
  "a 59 px del punto → su zona (imán)",
  destinoEn(300 - (RADIO_IMAN - 1), 300, destinos)?.parte === "Pecho derecho",
);
comprobar("lejos de todo → null (regresa)", destinoEn(600, 600, destinos) === null);
comprobar(
  "dentro de una caja (fila de la lista) → esa fila",
  destinoEn(50, 20, destinos)?.parte === "Manga derecha",
);
comprobar(
  "sin parpadeo: a medio camino se queda en la zona actual",
  destinoEn(350 + HISTERESIS / 2, 300, destinos, "Pecho derecho")?.parte === "Pecho derecho",
);
comprobar(
  "pero claramente más cerca de la vecina → cambia",
  destinoEn(390, 300, destinos, "Pecho derecho")?.parte === "Pecho izquierdo",
);
comprobar(
  "la zona no disponible se reporta como tal (R4)",
  destinoEn(300, 300, [punto("Puño derecho", 300, 300, false)])?.disponible === false,
);
comprobar(
  "el orden de los destinos no cambia el resultado",
  destinoEn(330, 300, [...destinos].reverse())?.parte === destinoEn(330, 300, destinos)?.parte,
);

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
