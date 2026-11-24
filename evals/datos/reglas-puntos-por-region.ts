/* Un punto verde por REGIÓN del ERP, por vista, según logo o texto (Diego,
 * 2026-11-24). Regla: src/lib/puntos-por-region.ts.
 *
 * Fixture MEDIDO (SELECT al ERP vivo, 2026-11-24, spu_RegionesPrendaPosic_Sel
 * bordado plano): por (tipo, vista, región) cuántas posiciones de logotipo y
 * cuántas de texto tiene. Sin datos personales: sólo regiones y conteos. */
import type { PosicionDelErp } from "../../src/lib/erp/contrato-bridge";
import {
  puntosPorRegion,
  puntosPorVista,
  seisMasUsadas,
  avisoDeRegionesSinLugar,
  type VistaConRegiones,
} from "../../src/lib/puntos-por-region";

let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas++;
}

type Fila = [
  tipo: number,
  clase: string,
  archivo: string,
  reg: number,
  region: string,
  logo: number,
  texto: number,
];
const MEDIDO: Fila[] = [
  [7, "PT_PLAYERA", "vista_espalda_polo", 18, "Cuello Espalda", 1, 0],
  [7, "PT_PLAYERA", "vista_espalda_polo", 19, "Bata Espalda", 7, 2],
  [7, "PT_PLAYERA", "vista_espalda_polo", 21, "Bajo de la Bata Espalda", 10, 0],
  [7, "PT_PLAYERA", "vista_frente_polo", 14, "Manga Izquierda", 7, 3],
  [7, "PT_PLAYERA", "vista_frente_polo", 15, "Manga Derecha", 9, 4],
  [7, "PT_PLAYERA", "vista_frente_polo", 16, "Cuello Izquierdo", 2, 1],
  [7, "PT_PLAYERA", "vista_frente_polo", 17, "Cuello Derecho", 2, 1],
  [7, "PT_PLAYERA", "vista_frente_polo", 20, "Pecho Frente", 4, 0],
  [7, "PT_PLAYERA", "vista_frente_polo", 22, "Bolsa Izquierdo", 3, 0],
  [7, "PT_PLAYERA", "vista_frente_polo", 23, "Bajo de la Bolsa Izquierdo", 3, 0],
  [7, "PT_PLAYERA", "vista_frente_polo", 24, "Arriba de la Bolsa Izquierdo", 8, 4],
  [7, "PT_PLAYERA", "vista_frente_polo", 25, "Arriba de la Bolsa Derecho", 11, 4],
  [7, "PT_PLAYERA", "vista_frente_polo", 26, "Inferior Izquierda", 3, 0],
  [7, "PT_PLAYERA", "vista_frente_polo", 27, "Inferior Derecho", 3, 0],
  [7, "PT_PLAYERA", "vista_frente_polo", 113, "Bolsa Izquierdo", 0, 0],
  [13, "PT_CAMISA", "vista_espalda_camisa", 75, "Cuello espalda", 1, 2],
  [13, "PT_CAMISA", "vista_espalda_camisa", 76, "Bata", 9, 2],
  [13, "PT_CAMISA", "vista_espalda_camisa", 77, "Bajo de la Bata Espalda", 15, 2],
  [13, "PT_CAMISA", "vista_frente_camisa", 61, "Manga Izquierda", 16, 3],
  [13, "PT_CAMISA", "vista_frente_camisa", 62, "Manga Derecha", 17, 2],
  [13, "PT_CAMISA", "vista_frente_camisa", 73, "Cuello Izquierdo", 2, 1],
  [13, "PT_CAMISA", "vista_frente_camisa", 74, "Cuello Derecho", 2, 1],
  [13, "PT_CAMISA", "vista_frente_camisa", 78, "Arriba de la Bolsa Izquierdo", 18, 6],
  [13, "PT_CAMISA", "vista_frente_camisa", 79, "Arriba de la Bolsa Derecho", 14, 6],
  [13, "PT_CAMISA", "vista_frente_camisa", 80, "Puño Izquierdo", 4, 2],
  [13, "PT_CAMISA", "vista_frente_camisa", 81, "Puño Derecho", 8, 1],
  [13, "PT_CAMISA", "vista_frente_camisa", 82, "Bolsa Izquierdo", 8, 1],
  [13, "PT_CAMISA", "vista_frente_camisa", 83, "Bolsa Derecho", 8, 0],
  [13, "PT_CAMISA", "vista_frente_camisa", 84, "Bajo de la Bolsa Izquierdo", 1, 1],
  [13, "PT_CAMISA", "vista_frente_camisa", 86, "Inferior Derecho", 2, 2],
  [29, "PT_GORRA", "vista_derecho_polo", 417, "Derecho", 5, 3],
  [29, "PT_GORRA", "vista_espalda_polo", 419, "Espalda", 1, 2],
  [29, "PT_GORRA", "vista_frente_polo", 414, "Frente Derecho", 2, 1],
  [29, "PT_GORRA", "vista_frente_polo", 415, "Frente Izquierdo", 3, 1],
  [29, "PT_GORRA", "vista_frente_polo", 416, "Frente", 3, 3],
  [29, "PT_GORRA", "vista_izquierdo_polo", 418, "Izquierdo", 4, 3],
  [38, "PT_CHAMARR", "vista_espalda_chamarra_capitoneada_gorro", 148, "Bata", 2, 1],
  [
    38,
    "PT_CHAMARR",
    "vista_espalda_chamarra_capitoneada_gorro",
    149,
    "Bajo de la Bata Espalda",
    5,
    0,
  ],
  [38, "PT_CHAMARR", "vista_espalda_chamarra_capitoneada_gorro", 389, "Gorro", 1, 0],
  [38, "PT_CHAMARR", "vista_frente_chamarra_capitoneada_gorro", 150, "Manga Izquierda", 2, 0],
  [38, "PT_CHAMARR", "vista_frente_chamarra_capitoneada_gorro", 151, "Manga Derecha", 3, 1],
  [
    38,
    "PT_CHAMARR",
    "vista_frente_chamarra_capitoneada_gorro",
    152,
    "Arriba de la Bolsa Izquierdo",
    3,
    2,
  ],
  [38, "PT_CHAMARR", "vista_frente_chamarra_capitoneada_gorro", 560, "Lado Derecho", 2, 1],
  [44, "PT_RESTAUR", "vista_frente_mandil_deluxe", 225, "Pecho Centrado", 1, 0],
  [44, "PT_RESTAUR", "vista_frente_mandil_deluxe", 226, "Inferior Izquierdo", 2, 0],
  [44, "PT_RESTAUR", "vista_frente_mandil_deluxe", 633, "Lado Izquierdo", 1, 0],
  [44, "PT_RESTAUR", "vista_frente_mandil_deluxe", 634, "Lado Derecho", 1, 0],
  [44, "PT_RESTAUR", "vista_frente_mandil_deluxe", 711, "Arriba de la Bolsa Izquierda", 1, 0],
  [44, "PT_RESTAUR", "vista_frente_mandil_deluxe", 712, "Arriba de la Bolsa Derecha", 0, 0],
  [61, "PT_PANTALN", "vista_espalda_casual_ind_caballero", 325, "Bolsa Derecho", 2, 0],
  [61, "PT_PANTALN", "vista_espalda_casual_ind_caballero", 326, "Bolsa Izquierdo", 3, 0],
  [
    61,
    "PT_PANTALN",
    "vista_espalda_casual_ind_caballero",
    331,
    "Arriba de la Bolsa Izquierdo",
    3,
    1,
  ],
  [61, "PT_PANTALN", "vista_espalda_casual_ind_caballero", 332, "Arriba de la Bolsa Derecho", 5, 1],
  [61, "PT_PANTALN", "vista_espalda_casual_ind_caballero", 334, "Pretina Derecho", 2, 0],
  [61, "PT_PANTALN", "vista_frente_casual_ind_caballero", 327, "Lado Derecho", 9, 1],
  [61, "PT_PANTALN", "vista_frente_casual_ind_caballero", 328, "Lado Izquierdo", 5, 1],
  [61, "PT_PANTALN", "vista_frente_casual_ind_caballero", 329, "Costado Izquierdo", 4, 0],
  [61, "PT_PANTALN", "vista_frente_casual_ind_caballero", 330, "Costado Derecho", 2, 0],
  [61, "PT_PANTALN", "vista_frente_casual_ind_caballero", 333, "Pretina Derecho", 0, 1],
];

/** Arma las vistas del SP con N posiciones de logotipo (sublínea 01) y M de
 *  texto («BORDAR TEXTO …», sublínea 07) por región, más una de impreso (05)
 *  en cada región con logo, para probar el filtro por técnica. */
function vistasDe(tipo: number): VistaConRegiones[] {
  const filas = MEDIDO.filter((f) => f[0] === tipo);
  const archivos = [...new Set(filas.map((f) => f[2]))];
  let n = 0;
  const pos = (f: Fila, sub: string, desc: string): PosicionDelErp => ({
    idPosicion: ++n,
    lin: "08",
    subLin: sub,
    clave: `Z${n}`,
    descripcion: desc,
    idRegion: f[3],
    clase: f[1],
    idTipoPrenda: tipo,
    tipoPrenda: null,
    enListado: null,
    girado: null,
  });
  return archivos.map((a) => {
    const fs = filas.filter((f) => f[2] === a);
    return {
      vista: { archivo: a, descripcion: /espalda/.test(a) ? "Vista Espalda" : "Vista Frente" },
      datos: {
        regiones: fs.map((f) => ({ idRegion: f[3], nombre: f[4] })),
        posiciones: fs.flatMap((f) => [
          ...Array.from({ length: f[5] }, () => pos(f, "01", `BORDAR LOGOTIPO ${f[4]}`)),
          ...Array.from({ length: f[6] }, () => pos(f, "07", `BORDAR TEXTO ${f[4]}`)),
          ...(f[5] > 0 ? [pos(f, "05", `LOGOTIPO IMPRESO ${f[4]}`)] : []),
        ]),
      },
    };
  });
}
const bordado = (s: string) => s !== "05" && s !== "09";
const cuenta = (tipo: number, modo: "logo" | "texto") =>
  puntosPorVista(puntosPorRegion(vistasDe(tipo), modo, { deLaTecnica: bordado }));

const esperado: [string, number, string, number, number][] = [
  ["camisa 13 frente", 13, "vista_frente_camisa", 12, 11],
  ["camisa 13 espalda", 13, "vista_espalda_camisa", 3, 3],
  ["polo 7 frente", 7, "vista_frente_polo", 11, 6],
  ["polo 7 espalda", 7, "vista_espalda_polo", 3, 1],
  ["chamarra 38 frente", 38, "vista_frente_chamarra_capitoneada_gorro", 4, 3],
  ["chamarra 38 espalda", 38, "vista_espalda_chamarra_capitoneada_gorro", 3, 1],
  ["gorra 29 frente", 29, "vista_frente_polo", 3, 3],
  ["gorra 29 derecho", 29, "vista_derecho_polo", 1, 1],
  ["pantalón 61 frente", 61, "vista_frente_casual_ind_caballero", 4, 3],
  ["pantalón 61 espalda", 61, "vista_espalda_casual_ind_caballero", 5, 2],
  ["mandil 44 frente", 44, "vista_frente_mandil_deluxe", 5, 0],
];
for (const [que, tipo, vista, logo, texto] of esperado) {
  const l = cuenta(tipo, "logo")[vista] ?? 0;
  const t = cuenta(tipo, "texto")[vista] ?? 0;
  comprobar(
    `${que}: ${logo} puntos con logo (sale ${l}), ${texto} con texto (sale ${t})`,
    l === logo && t === texto,
  );
}

/* No todas las prendas se ven iguales: el número de puntos varía por prenda. */
const totales = [13, 7, 38, 29, 61, 44].map((t) =>
  Object.values(cuenta(t, "logo")).reduce((s, n) => s + n, 0),
);
comprobar(
  `totales con logo distintos por prenda (${totales.join(", ")})`,
  new Set(totales).size >= 5,
);

/* Sin fundir familias: bolsa y pecho son dos puntos en la camisa. */
const camisa = puntosPorRegion(vistasDe(13), "logo", { deLaTecnica: bordado });
comprobar(
  "camisa: «Bolsa Izquierdo» y «Arriba de la Bolsa Izquierdo» son puntos distintos",
  camisa.some((p) => p.idRegion === 82) && camisa.some((p) => p.idRegion === 78),
);
comprobar(
  "camisa: el puño es su propio punto, no se funde en la manga",
  camisa.some((p) => p.idRegion === 80) && camisa.some((p) => p.idRegion === 61),
);
comprobar(
  "filtro de técnica: con bordado ninguna posición impresa (05)",
  camisa.every((p) => p.posiciones.every((x) => x.subLin !== "05")),
);
const impreso = puntosPorRegion(vistasDe(13), "logo", { deLaTecnica: (s) => s === "05" });
comprobar(
  "con impreso sólo quedan las 05",
  impreso.every((p) => p.posiciones.every((x) => x.subLin === "05")),
);
comprobar(
  "filtro de medida: si nada cabe, no hay punto",
  puntosPorRegion(vistasDe(13), "logo", { cabe: () => false }).length === 0,
);
comprobar(
  "mandil con texto: 0 puntos (placeholder honesto en pantalla)",
  puntosPorRegion(vistasDe(44), "texto").length === 0,
);

/* LAS 6 MÁS USADAS (top-posiciones.generado.ts, 12 meses del ERP). */
const cand = (ks: string[]) => ks.map((clave) => ({ clave }));
const s1 = seisMasUsadas(
  cand(["0801TA", "0803O1", "0803O0", "0801Z6", "0801TC", "0801ZZ", "08XXXX", "0805ZP"]),
  {
    tipo: 13,
    idRegion: 78,
    grupo: "PT_CAMISA",
    region: "Arriba de la Bolsa Izquierdo",
    modo: "logo",
  },
);
comprobar(
  `camisa pecho izq. logo: la #1 es 0803O0 (sale ${s1.seis[0]?.clave})`,
  s1.seis[0]?.clave === "0803O0",
);
comprobar("máximo 6 en el menú", s1.seis.length === 6);
comprobar("«Ver todas» las lleva todas", s1.todas.length === 8);
comprobar("fuente = historial del tipo", s1.fuente === "tipo");
const s2 = seisMasUsadas(cand(["0806HQ", "0803O4", "0801DH"]), {
  tipo: 13,
  idRegion: 78,
  grupo: "PT_CAMISA",
  region: "Arriba de la Bolsa Izquierdo",
  modo: "texto",
});
comprobar(
  `camisa pecho izq. texto: la #1 es 0803O4 (sale ${s2.seis[0]?.clave})`,
  s2.seis[0]?.clave === "0803O4",
);
const s3 = seisMasUsadas(cand(["0803O0", "0801TA"]), {
  tipo: 99999,
  idRegion: 1,
  grupo: "PT_CAMISA",
  region: "Arriba de la Bolsa Izquierdo",
  modo: "logo",
});
comprobar(
  `tipo sin historial: respaldo por grupo (fuente ${s3.fuente})`,
  s3.fuente === "grupo" && s3.seis[0]?.clave === "0803O0",
);
const s4 = seisMasUsadas(cand(["0803ZZ", "0801AA"]), { tipo: 99999, idRegion: 1, modo: "logo" });
comprobar(
  "sin ningún historial: orden por clave",
  s4.fuente === "clave" && s4.seis[0]?.clave === "0801AA",
);

comprobar(
  "aviso de regiones sin lugar",
  avisoDeRegionesSinLugar(["Frente", "Frente  Derecho"])?.includes("Frente Derecho") === true,
);
comprobar("sin regiones sin lugar, sin aviso", avisoDeRegionesSinLugar([]) === null);

if (fallas) {
  console.log(`\n${fallas} FALLA(S)`);
  process.exit(1);
}
console.log("\nTodo en orden.");
