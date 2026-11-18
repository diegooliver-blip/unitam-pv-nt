import { readFileSync } from "node:fs";
import {
  clasificarPosicion,
  cmAlCentroDelLogo,
  mismoNivel,
  normalizarTextoErp,
  UMBRAL_CANESU_CM,
  type EntradaPosicion,
  type NivelDeLaPosicion,
} from "@/lib/erp/nivel-de-la-posicion";

/* NIVEL DE LA POSICIÓN (plan de calibración v2 §3.5, D1 de Diego 2026-11-18).
 * Casos REALES del ERP (pvcatloxlin + pvuRegionPrenda, ERP vivo 2026-11-18):
 * el nivel de espalda sale del texto y los cm, no del nombre de la región; y
 * la tabla generada cubre toda clave vigente (o la declara sin clasificar).
 * Uso: npx tsx evals/datos/reglas-nivel-de-la-posicion.ts */

let fallas = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) {
    fallas++;
    console.log(`  FALLA  ${msg}`);
  } else console.log(`  ok     ${msg}`);
};
const caso = (e: EntradaPosicion, esperado: Partial<NivelDeLaPosicion>) => {
  const c = clasificarPosicion(e);
  for (const [k, v] of Object.entries(esperado)) {
    const real = (c as Record<string, unknown>)[k];
    ok(real === v, `${e.clase} ${e.cve} ${k}: ${String(real)} (esperado ${String(v)})`);
  }
  return c;
};
const V_ESP = ["vista_espalda"];
const V_FRE = ["vista_frente"];

console.log(
  "1 · Espalda: cm desde el cuello → nivel (umbral canesú/centro",
  UMBRAL_CANESU_CM,
  "cm)",
);
const a5 = caso(
  {
    clase: "PT_OVEROL",
    cve: "0803G4",
    descr: "LOGOTIPO  CENTRADO 5 CMS. CUELLO",
    obs: "OVEROL:  BORDAR LOGOTIPO A 5 CMS. DEL CUELLO, DE AHÍ PARA ABAJO CENTRADO (BATA DEL OVEROL)",
    regiones: ["Bata"],
    vistas: V_ESP,
  },
  { parte: "espalda", nivel: "canesu", ancla: "cuello", cm: 5, direccion: "abajo" },
);
const a10 = caso(
  {
    clase: "PT_PLAYERA",
    cve: "0803B7",
    descr: "BORDAR LOGOTIPO EN ESPALDA A 10 CM DEL CUELLO DE AHI PARA ABAJO",
    obs: "PLAYERA :BORDAR LOGOTIPO EN ESPALDA A 10 CM DEL CUELLO DE AHI PARA ABAJO",
    regiones: ["Bajo de la Bata Espalda"],
    vistas: V_ESP,
  },
  { parte: "espalda", nivel: "centro", ancla: "cuello", cm: 10, direccion: "abajo" },
);
// La región dice «Bata» pero el texto dice 15 cm: manda el texto.
const a15 = caso(
  {
    clase: "PT_PLAYERA",
    cve: "0805B9",
    descr: "LOGOTIPO IMPRESO ESPALDA CENTRADO A 15CM DEL CUELLO.",
    obs: "PLAYERA:   LOGOTIPO IMPRESO ESPALDA CENTRADO A 15CM DEL CUELLO.",
    regiones: ["Bata"],
    vistas: V_ESP,
  },
  { parte: "espalda", nivel: "centro", cm: 15, lado: "centro", tecnica: "dtf" },
);
caso(
  {
    clase: "PT_CHAMARR",
    cve: "0803X7",
    descr: "BORDAR LOGO EN ESPALDA A 20 CM DEL CUELLO HACIA ABAJO",
    obs: "CHAMARRA CAPITONEADA: BORDAR LOGO EN ESPALDA A 20 CM DEL CUELLO HACIA ABAJO",
    regiones: ["Bata"],
    vistas: V_ESP,
  },
  { parte: "espalda", nivel: "centro", cm: 20 },
);
ok(!mismoNivel(a5, a10), "5 cm (canesú) y 10 cm (centro) NO son del mismo nivel");
ok(
  mismoNivel(a10, a15),
  "10 cm y 15 cm del cuello SÍ son del mismo nivel (centro; lado nulo ≡ centrado)",
);

console.log("2 · «En la bata» = canesú; «de la bata hacia abajo» = centro; espalda baja");
caso(
  {
    clase: "PT_PLAYERA",
    cve: "0803V7",
    descr: "LOGOTIPO LADO DERECHO BATA PLAYERA",
    obs: "PLAYERA CUELLO REDONDO:  LADO DERECHO BORDAR LOGOTIPO   (EN LA BATA DE LA PLAYERA).",
    regiones: ["Bata"],
    vistas: V_ESP,
  },
  { parte: "espalda", nivel: "canesu", lado: "der" },
);
caso(
  {
    clase: "PT_CAMISA",
    cve: "0803WG",
    descr: "BORDAR LOGOTIPO ESPLADA  LADO DERECHO   A 1.5CM DE LA COSTURA DE LA BATA  HACIA ABAJO",
    obs: "CAMISA:  BORDAR LOGOTIPO ESPALDA  LADO DERECHO   A 1.5 CM DE LA COSTURA DE LA BATA  HACIA ABAJO",
    regiones: ["Bajo de la Bata Espalda"],
    vistas: V_ESP,
  },
  { parte: "espalda", nivel: "centro", ancla: "bata", cm: 1.5, lado: "der" },
);
const baja = caso(
  {
    clase: "PT_BLUSA",
    cve: "0803R8",
    descr: "LOGO EN ESPALDA BAJA A 10CMS DE LA BASTILLA P/ARRIBA",
    obs: "BORDAR LOGOTIPO EN LA PARTE BAJA DE LA ESPALDA, TOMANDO COMO REFERENICA 10 CEMS. DE LA BASTILLA HACIA ARRIBA.",
    regiones: ["Debajo de la Bata"],
    vistas: V_ESP,
  },
  { parte: "espalda", nivel: "baja", ancla: "bastilla", cm: 10, direccion: "arriba" },
);
ok(!mismoNivel(baja, a10), "espalda baja y centro NO son del mismo nivel");
caso(
  {
    clase: "PT_PLAYERA",
    cve: "0805B6",
    descr: "LOGOTIPO IMPRESO EN TODO LO LARGO DEL CUELLO   A 1/2 CM DE LA ORILLA HACIA ARRIBA",
    obs: "PLAYERA:  LOGOTIPO IMPRESO EN TODO LO LARGO DEL CUELLO   A 1/2 CM DE LA ORILLA HACIA ARRIBA",
    regiones: ["Cuello Espalda"],
    vistas: V_ESP,
  },
  { parte: "cuello-atras", nivel: "cuello", cm: 0.5 },
);

console.log("3 · Mangas a 5 cm del puño son MANGA (aunque la región diga «Puño»)");
const md = caso(
  {
    clase: "PT_BLUSA",
    cve: "0801I9",
    descr: "BORDAR LOGOTIPO EN MANGA DERECHA  A 5CM DE LA COSTURA DEL PUÑO HACIA ARRIBA",
    obs: "BLUSA: BORDAR LOGOTIPO EN MANGA DERECHA  A 5CM DE LA COSTURA DEL PUÑO HACIA ARRIBA",
    regiones: ["Manga Derecha Puño"],
    vistas: V_FRE,
  },
  { parte: "manga", lado: "der", ancla: "puno", cm: 5, direccion: "arriba", grupo: "principal" },
);
const mi = caso(
  {
    clase: "PT_BLUSA",
    cve: "0801K3",
    descr: "BORDAR LOGOTIPO EN MANGA IZQUIERDA A 5CM DE LA COSTURA DEL PUÑO HACIA ARRIBA",
    obs: "BLUSA:BORDAR LOGOTIPO EN MANGA IZQUIERDA A 5CM DE LA COSTURA DEL PUÑO HACIA ARRIBA",
    regiones: ["Manga Izquierda Puño"],
    vistas: V_FRE,
  },
  { parte: "manga", lado: "izq", ancla: "puno", cm: 5 },
);
ok(!mismoNivel(md, mi), "manga derecha e izquierda NO son del mismo nivel (lado distinto)");
caso(
  {
    clase: "PT_CAMISA",
    cve: "08037I",
    descr: "LOGOTIPO  EN PUÑO DER A 6CM DEL OJAL",
    obs: "CAMISA: BORDAR LOGOTIPO LADO DER. EN EL PUÑO A 6 CM DEL FINAL DEL OJAL, DE AHÍ HACIA EL CENTRO.",
    regiones: ["Puño Derecho"],
    vistas: V_FRE,
  },
  { parte: "puno", lado: "der", cm: 6, direccion: "adentro" },
);
caso(
  {
    clase: "PT_BLUSA",
    cve: "0801M0",
    descr: "BORDAR LOGOTIPO MANGA IZQUIERDA A 10 CM DEL HOMBRO HACIA ABAJO",
    obs: "",
    regiones: ["Manga Izquierda"],
    vistas: V_FRE,
  },
  { parte: "manga", lado: "izq", ancla: "hombro", cm: 10, direccion: "abajo" },
);

console.log("4 · Pecho izquierdo/derecho con bolsa; texto 080607; erratas del ERP");
const pi = caso(
  {
    clase: "PT_CAMISA",
    cve: "0801MZ",
    descr: "LOGOTIPO LADO IZQ  3 CM ARRIBA DE LA BOLSA",
    obs: "CAMISA: BORDAR LADO IZQUIERDO LOGOTIPO 3  CM ARRIBA DE LA BOLSA",
    regiones: ["Arriba de la Bolsa Izquierdo"],
    vistas: V_FRE,
  },
  {
    vista: "frente",
    parte: "pecho",
    lado: "izq",
    ancla: "bolsa",
    cm: 3,
    direccion: "arriba",
    grupo: "principal",
  },
);
const pi2 = caso(
  {
    clase: "PT_OVEROL",
    cve: "0803BL",
    descr: "LOGOTIPO LADO IZQ A 5 CM DE LA BOLSA",
    obs: "OVEROL: LADO IZQ. LOGOTIPO  BORDADO A 5CM ARRIBA DE LA BOLSA",
    regiones: ["Arriba de la Bolsa Izquierdo"],
    vistas: V_FRE,
  },
  { parte: "pecho", lado: "izq", ancla: "bolsa", cm: 5 },
);
ok(mismoNivel(pi, pi2), "pecho izquierdo de camisa y de overol SÍ son del mismo nivel");
caso(
  {
    clase: "PT_BLUSA",
    cve: "080607",
    descr: "BORDAR TEXTO 1 Y TEXTO2  LADO DERECHO",
    obs: "",
    regiones: ["Pecho Lado Derecho"],
    vistas: V_FRE,
  },
  { parte: "pecho", lado: "der", tipoMarca: "texto" },
);
ok(normalizarTextoErp("LADO IZQUIERO") === "LADO IZQUIERDO", "errata IZQUIERO → IZQUIERDO");
ok(normalizarTextoErp("ESPLADA") === "ESPALDA", "errata ESPLADA → ESPALDA");
ok(normalizarTextoErp("PUÑO") === "PUNO", "Ñ → N sin acento");
caso(
  {
    clase: "PT_PLAYERA",
    cve: "0803B3",
    descr: "LOGOTIPO EN CUELLO LADO IZQUIERO",
    obs: "",
    regiones: ["Cuello Izquierdo"],
    vistas: V_FRE,
  },
  { parte: "cuello", lado: "izq" },
);
ok(cmAlCentroDelLogo(10, 8) === 14, "CM_AL_BORDE: 10 cm al borde + logo de 8 cm → centro a 14 cm");

console.log("5 · Tabla generada: toda clave vigente tiene nivel o está en sinClasificar");
type Fila = NivelDeLaPosicion & {
  clase: string;
  cve: string;
  descr: string;
  obs: string;
  regiones: string[];
  vistasArchivo: string[];
};
const T = JSON.parse(readFileSync("datos-reales/derivados/nivel-de-la-posicion.json", "utf8")) as {
  posiciones: Fila[];
  sinClasificar: { clase: string; cve: string; falta: string[] }[];
};
const declaradas = new Set(T.sinClasificar.map((s) => `${s.clase}|${s.cve}`));
const huerfanas = T.posiciones.filter(
  (p) =>
    (!p.parte || (p.parte === "espalda" && !p.nivel) || p.sinClasificar.length > 0) &&
    !declaradas.has(`${p.clase}|${p.cve}`),
);
ok(T.posiciones.length > 2500, `la tabla trae ${T.posiciones.length} claves vigentes`);
ok(huerfanas.length === 0, `sin huecos callados (${huerfanas.length} fuera de sinClasificar)`);
const espaldas = T.posiciones.filter((p) => p.parte === "espalda");
const conNivel = espaldas.filter((p) => p.nivel).length;
ok(conNivel / espaldas.length >= 0.9, `espaldas con nivel: ${conNivel}/${espaldas.length}`);
// La tabla está al día con el clasificador (si cambia una regla, hay que regenerar).
const desfasadas = T.posiciones.filter((p) => {
  const c = clasificarPosicion({
    clase: p.clase,
    cve: p.cve,
    descr: p.descr,
    obs: p.obs,
    regiones: p.regiones,
    vistas: p.vistasArchivo,
  });
  return c.parte !== p.parte || c.nivel !== p.nivel || c.lado !== p.lado || c.cm !== p.cm;
});
ok(
  desfasadas.length === 0,
  `tabla al día con el clasificador (${desfasadas.length} desfasadas; regenerar con datos-reales/derivados/exportar-nivel-de-la-posicion.ts)`,
);
console.log(`  sinClasificar declaradas: ${T.sinClasificar.length}`);

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
