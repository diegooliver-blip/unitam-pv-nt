import {
  avisosDeHiloDeLaPartida,
  DELTA_E_SE_PIERDE,
  familiaDeColor,
  hilosDeLaEleccion,
  hilosQueSePierden,
  leerTono,
  mensajeDeChoque,
  type HiloPuesto,
} from "@/lib/bordado/hilo-contra-prenda";
import { ELECCION_INICIAL, type Eleccion, type Partida } from "@/lib/calculo";
import { CATALOGO_PARA_BUSCAR, nombreDelHilo } from "@/lib/catalogo-hilos";
import { leerRgb } from "@/lib/logo-compilador";
import type { AreaDelLogo } from "@/lib/hilos-mapa";

/* HILO CONTRA PRENDA (orden de Diego, 9-dic-2026): el hilo que se pierde sobre
 * la tela sólo AVISA. Corre con `npx tsx evals/datos/reglas-hilo-contra-prenda.ts`. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* Hilos REALES del catálogo (pvcatcolor), por clave IRIS. */
const real = (clave: string): HiloPuesto => {
  const h = CATALOGO_PARA_BUSCAR.find((x) => x.clave === clave);
  if (!h) throw new Error(`El catálogo ya no trae el hilo ${clave}`);
  return { clave, nombre: nombreDelHilo(h), rgb: leerRgb(h.rgb) };
};
const NEGRO = real("1152");
const BLANCO = real("1160");
const MARINO = real("1047");
const MARINO_VIVO = real("1046");
const ROJO = real("1018");

/* Tonos como los entrega la foto de una prenda (mediana del pecho): ejemplos
 * de prueba, no datos del catálogo. */
const FOTO_NEGRA = { r: 32, g: 32, b: 36 };
const FOTO_BLANCA = { r: 240, g: 240, b: 240 };
const FOTO_MARINO = { r: 30, g: 38, b: 66 };

const claves = (hilos: HiloPuesto[], color: string, tono: typeof FOTO_NEGRA | null) =>
  hilosQueSePierden(hilos, { color, tono })
    .map((c) => c.clave)
    .join(",");

console.log(`\nPor color medido (ΔE2000 < ${DELTA_E_SE_PIERDE})`);
comprobar("negro sobre negro avisa", claves([NEGRO], "NEGRO", FOTO_NEGRA) === "1152");
comprobar("negro sobre blanco no avisa", claves([NEGRO], "BLANCO", FOTO_BLANCA) === "");
comprobar("blanco sobre blanco avisa", claves([BLANCO], "BLANCO", FOTO_BLANCA) === "1160");
comprobar("marino sobre marino avisa", claves([MARINO], "AZUL MARINO", FOTO_MARINO) === "1047");
comprobar(
  "marino casi negro (1047) sobre negro avisa",
  claves([MARINO], "NEGRO", FOTO_NEGRA) === "1047",
);
comprobar(
  "marino vivo (1046) sobre negro NO avisa: pasa el umbral",
  claves([MARINO_VIVO], "NEGRO", FOTO_NEGRA) === "",
);
comprobar("rojo sobre negro no avisa", claves([ROJO], "NEGRO", FOTO_NEGRA) === "");
const varios = hilosQueSePierden([NEGRO, ROJO, BLANCO, NEGRO], { color: "NEGRO", tono: FOTO_NEGRA });
comprobar(
  "varios hilos: nombra sólo el que choca, una vez",
  varios.length === 1 && varios[0]!.clave === "1152" && varios[0]!.motivo === "tono",
);
comprobar(
  "con color medido el nombre no decide (hilo NEGRO sobre foto blanca mal nombrada «NEGRO»)",
  claves([NEGRO], "NEGRO", FOTO_BLANCA) === "",
);

console.log("\nPor nombre (sin foto de la prenda o sin RGB del hilo)");
comprobar("negro sobre NEGRO sin foto avisa", claves([NEGRO], "NEGRO", null) === "1152");
comprobar("marino sobre «MARINO GDE» sin foto avisa", claves([MARINO], "MARINO GDE", null) === "1047");
comprobar("negro sobre BLANCO sin foto no avisa", claves([NEGRO], "BLANCO", null) === "");
comprobar("prenda sin color declarado y sin foto: no avisa", claves([NEGRO], "", null) === "");
comprobar(
  "hilo sin RGB: se compara por nombre",
  claves([{ clave: "X", nombre: "NEGRO 9999", rgb: null }], "NEGRO", FOTO_NEGRA) === "X",
);
comprobar(
  "familias",
  familiaDeColor("AZUL MARINO 1047") === "MARINO" &&
    familiaDeColor("MARINO XXG") === "MARINO" &&
    familiaDeColor("AZUL REY JASPE") === "REY" &&
    familiaDeColor("AZUL") === "AZUL" &&
    familiaDeColor("GRIS OSCURO") !== familiaDeColor("GRIS 1192"),
);

console.log("\nHilos conocidos de un bordado");
const area = (id: string, h: HiloPuesto | null, poblacion = 0.3): AreaDelLogo => ({
  id,
  color: { r: 10, g: 10, b: 10 },
  poblacion,
  hiloClave: h?.clave ?? null,
  hiloNombre: h?.nombre ?? null,
  hiloRgb: h ? `rgb(${h.rgb!.r}, ${h.rgb!.g}, ${h.rgb!.b})` : null,
  origen: "sugerido",
  confianza: null,
  deltaE: null,
});
const logo = (areas: AreaDelLogo[] | null): Eleccion => ({
  ...ELECCION_INICIAL,
  modo: "imagen",
  logo: "arte-de-prueba",
  logoNombre: "Logotipo de prueba",
  mapaHilos: areas ? { areas, confirmado: true, catalogoDemo: false } : null,
});
const texto = (hiloClave: string | null, porRenglon?: (string | null)[]): Eleccion => ({
  ...ELECCION_INICIAL,
  modo: "texto",
  texto: {
    ...ELECCION_INICIAL.texto,
    texto: "NOMBRE",
    hiloClave,
    porRenglon: porRenglon?.map((k) => ({ hiloClave: k, tipoLetra: null })),
  },
});
const partida = (color: string, elecciones: Record<string, Eleccion>, cantidad = 2): Partida =>
  ({
    id: "p1",
    modelo: "MODELO-DE-PRUEBA",
    color,
    renglones: [
      { sku: "S1", talla: "M", cantidad, precio: 0, manga: "Original", recorte: false, elecciones },
      { sku: "S2", talla: "G", cantidad, precio: 0, manga: "Original", recorte: false, elecciones },
    ],
  }) as unknown as Partida;

comprobar("logotipo sin mapa de hilos: no se conocen", hilosDeLaEleccion(logo(null)).length === 0);
comprobar(
  "área huérfana o sin población no cuenta",
  hilosDeLaEleccion(logo([area("a", null), area("b", NEGRO, 0), area("c", ROJO)]))
    .map((h) => h.clave)
    .join(",") === "1018",
);
comprobar(
  "texto: hilo general y por renglón, con nombre del catálogo",
  hilosDeLaEleccion(texto("1152", ["1018", null]))
    .map((h) => h.nombre)
    .join("|") === `${NEGRO.nombre}|${ROJO.nombre}`,
);
comprobar("texto sin hilo elegido: no se conocen", hilosDeLaEleccion(texto(null)).length === 0);

console.log("\nAvisos de la prenda");
const sinHilos = avisosDeHiloDeLaPartida(partida("NEGRO", { "0101PI": logo(null) }), FOTO_NEGRA);
comprobar("sin hilos conocidos NO avisa (no adivina por el arte)", sinHilos.length === 0);
const a1 = avisosDeHiloDeLaPartida(
  partida("NEGRO", {
    "0101PI": logo([area("a", NEGRO), area("b", ROJO), area("c", BLANCO)]),
    "0102PD": texto("1160"),
  }),
  FOTO_NEGRA,
);
comprobar(
  "un aviso por posición que choca, no por talla",
  a1.length === 1 && a1[0]!.posicion === "0101PI" && a1[0]!.que === "logotipo",
  JSON.stringify(a1.map((a) => a.posicion)),
);
comprobar(
  "el mensaje nombra el hilo y la prenda, y manda a bordado",
  a1[0]?.mensaje ===
    `El hilo ${NEGRO.nombre} de este logotipo casi no se va a ver sobre la prenda NEGRO. ` +
      "Avísale al cliente para que se gestione con el departamento de bordado.",
  a1[0]?.mensaje,
);
comprobar(
  "cambia el color de la prenda: avisa el texto blanco, ya no el logotipo",
  avisosDeHiloDeLaPartida(
    partida("BLANCO", {
      "0101PI": logo([area("a", NEGRO), area("b", ROJO)]),
      "0102PD": texto("1160"),
    }),
    FOTO_BLANCA,
  )
    .map((a) => `${a.posicion}:${a.que}`)
    .join() === "0102PD:texto",
);
comprobar(
  "cambia el hilo: deja de avisar",
  avisosDeHiloDeLaPartida(partida("NEGRO", { "0101PI": logo([area("a", ROJO)]) }), FOTO_NEGRA)
    .length === 0,
);
comprobar(
  "talla sin piezas no avisa",
  avisosDeHiloDeLaPartida(partida("NEGRO", { "0101PI": logo([area("a", NEGRO)]) }, 0), FOTO_NEGRA)
    .length === 0,
);
comprobar(
  "estacionado sin posición no avisa",
  avisosDeHiloDeLaPartida(
    partida("NEGRO", { "0101PI": { ...logo([area("a", NEGRO)]), sinPosicion: true } }),
    FOTO_NEGRA,
  ).length === 0,
);
comprobar(
  "plural y prenda sin color declarado",
  mensajeDeChoque(
    [
      { clave: "1", nombre: "NEGRO 1152", motivo: "tono", deltaE: 8 },
      { clave: "2", nombre: "NEGRO 1194", motivo: "tono", deltaE: 9 },
    ],
    "texto",
    "",
  ).startsWith("Los hilos NEGRO 1152 y NEGRO 1194 de este texto casi no se van a ver sobre esta prenda."),
);
comprobar(
  "tono de la foto: con espacios o comas; otra cosa, null",
  leerTono("rgb(12 34 56)")?.b === 56 && leerTono("rgb(1, 2, 3)")?.r === 1 && leerTono("#000") === null,
);

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
