import { POSICIONES as CATALOGO, clavePosicion } from "@/lib/ajuste-logo";

/* EL FIXTURE. El análisis manual de abajo se hizo sobre las 131 posiciones de
 * Polo Caballero del volcado parcial. El volcado completo (2026-10-02) trae 142
 * para ese tipo: las mismas 131 —con la misma descripción— más 11 claves
 * nuevas. Las cifras verificadas a mano se conservan sobre esas 131, y las 11
 * nuevas se prueban aparte, abajo, para que no se cuelen en silencio. */
const NUEVAS_DEL_VOLCADO_COMPLETO = new Set([
  "0803B5",
  "0803B9",
  "080619",
  "080615",
  "08039E",
  "0808DD",
  "080714",
  "080787",
  "08057A",
  "0805IO",
  "0803PH",
]);
const POLO_CABALLERO = CATALOGO.filter((p) => p.tipoPrenda === "Polo Caballero");
const POSICIONES = POLO_CABALLERO.filter((p) => !NUEVAS_DEL_VOLCADO_COMPLETO.has(clavePosicion(p)));
import {
  clasificar,
  ladoDe,
  NOMBRE_DE_REGION,
  ORDEN_DE_REGIONES,
  regionDe,
  vistaDe,
  zonaDe,
  type IdRegion,
} from "@/lib/regiones-de-bordado";

/* En qué parte de la prenda va · `regiones-de-bordado.ts`.
 *
 * ── LO QUE ESTA BATERÍA DEFIENDE ───────────────────────────────────────────
 *
 * Que la región se DERIVE del texto del ERP y no de una tabla escrita a mano.
 * Hoy el catálogo cubre un tipo de prenda; cuando lleguen las otras siete
 * familias, una tabla habría que reescribirla entera y una derivación las
 * clasifica solas. El precio de esa decisión es que las reglas tienen que
 * estar fijadas, y eso es esto.
 *
 * ── LA TRAMPA QUE ESTAS ASERCIONES EVITAN ──────────────────────────────────
 *
 * Contar menciones da un mapa falso. CUELLO aparece 29 veces en las 131
 * descripciones y solo 10 son posiciones de cuello: las otras 19 son «a N cm
 * del cuello hacia abajo», que es de dónde se MIDE, no dónde va. PLAQUETA sale
 * 26 veces y BASTILLA 34, y ninguna de las dos es jamás una región.
 *
 * ── DE DÓNDE SALEN ESTOS NÚMEROS ───────────────────────────────────────────
 *
 * De correr la derivación sobre las 131 posiciones reales. Un análisis manual
 * caso por caso dio un reparto ligeramente distinto —pecho 53, manga 28,
 * puño 3 y laterales 32 coinciden; espalda, cuello, costado y parte baja
 * difieren en nueve posiciones (7 %)—. Las dos lecturas son defendibles y la diferencia está en frases
 * ambiguas del propio ERP («LADO DERECHO … AL COSTADO IZQUIERDO»). Se fija la
 * derivada porque es la que corre en producción y es reproducible; si un día
 * alguien zanja esos nueve casos con bordado, estos números cambian A
 * PROPÓSITO y esta nota explica por qué.
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nLa REFERENCIA DE MEDIDA no es el lugar del bordado");
comprobar(
  "«a 15 cm DEL CUELLO hacia abajo» es PECHO, no cuello",
  regionDe("LOGOTIPO IMPRESO A 15CM DEL CUELLO HACIA ABAJO").region === "pecho",
  regionDe("LOGOTIPO IMPRESO A 15CM DEL CUELLO HACIA ABAJO").region,
);
comprobar(
  "«manga derecha a 2cm de la BASTILLA» es MANGA",
  regionDe("BORDAR LOGOTIPO MANGA DERECHA A 2CM DE COSTURA DE BASTILLA PARA ARRIBA").region ===
    "manga",
);
comprobar(
  "«manga izquierda a 6cm de la costura del HOMBRO» es MANGA",
  regionDe("MANGA IZQUIERDA A 6CM DE LA COSTURA DEL HOMBRO").region === "manga",
);
comprobar(
  "la PLAQUETA nunca es region: es de donde se mide",
  regionDe("BORDAR LOGOTIPO LADO IZQUIERDO DE LA PLAQUETA HACIA ABAJO").region === "pecho",
);

console.log("\nLos dos typos reales del catalogo se leen bien");
comprobar(
  "«ESPLADA» (typo del ERP en 09-IO) se lee como espalda",
  regionDe("VINIL REFLEJANTE TIRA EN ESPLADA A 13CM").region === "espalda",
);
comprobar(
  "«LADO IZQ» abreviado conserva el lado",
  ladoDe("BORDAR LOGO LADO IZQ EN EL PICO DEL CUELLO").lado === "izquierdo",
);
comprobar(
  "y esa misma es de CUELLO, no de frente centrado",
  regionDe("BORDAR LOGO LADO IZQ EN EL PICO DEL CUELLO").region === "cuello",
);

console.log("\nEl PUÑO existe, y no se llama puño en el ERP");
/* La palabra «PUÑO» no aparece ni una vez en las 131 descripciones. Lo que hay
 * es «CONTORNO DE LA MANGA SOBRE EL ELASTICO», y su medida lo confirma: 35-38
 * cm de ancho contra los 6-13 del resto de manga. Es una tira que da la vuelta. */
comprobar(
  "«contorno de la manga sobre el elastico» es PUÑO",
  regionDe("LOGOTIPO IMPRESO EN EL CONTORNO DE LA MANGA IZQUIERDA SOBRE EL ELASTICO").region ===
    "puno",
);
comprobar(
  "y gana sobre MANGA, que tambien esta en la frase",
  regionDe("LOGOTIPO IMPRESO TIRA EN EL CONTORNO DE LA MANGA DERECHA SOBRE EL ELASTICO").region ===
    "puno",
);

console.log("\n«AL COSTADO» es alineacion; «EN EL COSTADO» es lugar");
comprobar(
  "alineado al costado sigue siendo pecho",
  regionDe("BORDAR LOGOTIPO LADO DERECHO ALINEADO AL COSTADO IZQUIERDO ARRIBA").region === "pecho",
);
comprobar(
  "en el costado si es costado",
  regionDe("BORDAR LOGOTIPO EN EL COSTADO IZQUIERDO").region === "costado",
);

console.log("\nUna manga cargada a la espalda SIGUE SIENDO MANGA");
/* El bastidor se monta en la manga; que se vea por detras es cosa de la VISTA. */
const cargada = "BORDADO EN MANGA IZQUIERDA CARGADO A LA ESPALDA";
comprobar("su region es manga", regionDe(cargada).region === "manga");
comprobar("y su vista es «ambas»", vistaDe(cargada).vista === "ambas");

console.log("\nLa VISTA no es binaria, y ese es el desfase con limites-bordado.json");
const porVista = new Map<string, number>();
for (const p of POSICIONES as readonly { descripcion: string; especificacion?: string }[]) {
  const v = vistaDe(p.descripcion, p.especificacion ?? "").vista;
  porVista.set(v, (porVista.get(v) ?? 0) + 1);
}
comprobar(
  "32 posiciones son LATERALES",
  porVista.get("lateral") === 32,
  String(porVista.get("lateral")),
);
comprobar("3 envuelven (ambas)", porVista.get("ambas") === 3, String(porVista.get("ambas")));
comprobar(
  "o sea 35 de 131 no caben en frente|espalda",
  (porVista.get("lateral") ?? 0) + (porVista.get("ambas") ?? 0) === 35,
);
comprobar("25 son de espalda", porVista.get("espalda") === 25, String(porVista.get("espalda")));

console.log("\nEL REPARTO COMPLETO, sobre las 131 posiciones reales");
const cuenta = new Map<IdRegion, number>();
for (const p of POSICIONES as readonly { descripcion: string; especificacion?: string }[]) {
  const c = clasificar(p.descripcion, p.especificacion ?? "");
  cuenta.set(c.region, (cuenta.get(c.region) ?? 0) + 1);
}
const esperado: Record<IdRegion, number> = {
  pecho: 53,
  manga: 28,
  espalda: 26,
  "bajo-frente": 5,
  cuello: 10,
  costado: 3,
  puno: 3,
  "sin-region": 3,
};
for (const r of ORDEN_DE_REGIONES) {
  comprobar(
    `${NOMBRE_DE_REGION[r]}: ${esperado[r]}`,
    (cuenta.get(r) ?? 0) === esperado[r],
    String(cuenta.get(r) ?? 0),
  );
}
comprobar(
  "y las 131 quedan clasificadas, ninguna se pierde",
  [...cuenta.values()].reduce((a, b) => a + b, 0) === 131,
);

console.log("\nEl volcado completo: Polo Caballero tiene 142, no 131");
comprobar(
  "Polo Caballero trae 142 posiciones en el ERP",
  POLO_CABALLERO.length === 142,
  String(POLO_CABALLERO.length),
);
comprobar("el fixture son las 131 del análisis manual", POSICIONES.length === 131);
const cuentaNuevas = new Map<IdRegion, number>();
for (const p of POLO_CABALLERO.filter((x) => NUEVAS_DEL_VOLCADO_COMPLETO.has(clavePosicion(x)))) {
  const c = clasificar(p.descripcion, p.especificacion ?? "");
  cuentaNuevas.set(c.region, (cuentaNuevas.get(c.region) ?? 0) + 1);
}
/* Las 11 nuevas, leídas de su descripción en el volcado: 4 pecho, 4 espalda,
 * 1 parte baja del frente y 2 sin lugar declarado. 03-PH «BORDAR TEXTO 1 ABAJO
 * DEL LOGOTIPO» NO es cuello: el «CUELLO» venía del encabezado de la prenda en
 * su especificación («PLAYERA CUELLO REDONDO: …»), que no es lugar
 * (`sinPrendaDelEncabezado`, regiones-de-bordado.ts). */
const esperadoNuevas: Partial<Record<IdRegion, number>> = {
  pecho: 4,
  espalda: 4,
  "bajo-frente": 1,
  "sin-region": 2,
};
comprobar(
  "las 11 nuevas se reparten como dice su descripción",
  ORDEN_DE_REGIONES.every((r) => (cuentaNuevas.get(r) ?? 0) === (esperadoNuevas[r] ?? 0)),
  JSON.stringify(Object.fromEntries(cuentaNuevas)),
);

console.log("\nLo que el ERP no dice, no se inventa");
comprobar(
  "una descripcion que es solo un punto no tiene region",
  regionDe(".").region === "sin-region",
);
comprobar("y se marca sin-dato", regionDe(".").procedencia === "sin-dato");
comprobar("una descripcion vacia tampoco", regionDe("").region === "sin-region");

console.log("\nLa que va pegada a OTRO logotipo se marca aparte");
const segundo = clasificar("BORDAR SEGUNDO LOGOTIPO A 1 CM DEBAJO DEL PRIMER LOGO");
comprobar("se detecta que es relativa", segundo.relativaAOtroLogotipo);
comprobar(
  "una normal no lo es",
  !clasificar("BORDAR LOGOTIPO LADO IZQUIERDO").relativaAOtroLogotipo,
);

console.log("\nLo inferido viaja marcado, y no se confunde con lo leido");
const leida = regionDe("BORDAR LOGOTIPO EN LA MANGA DERECHA");
comprobar("una region leida es «literal»", leida.procedencia === "literal");
const deducida = regionDe("BORDAR LOGOTIPO CENTRADO A 20 CM DEL CUELLO HACIA ABAJO");
comprobar("una deducida por familia se marca", deducida.procedencia === "inferido-familia");
comprobar("y aun asi resuelve a pecho", deducida.region === "pecho");

console.log("\nLado y zona, los otros dos ejes");
comprobar(
  "el PRIMER lado del texto es el que manda",
  ladoDe("LADO IZQUIERDO AL COSTADO DERECHO").lado === "izquierdo",
);
comprobar(
  "centrado es un lado propio",
  ladoDe("BORDAR LOGOTIPO CENTRADO EN LA ESPALDA").lado === "centro",
);
comprobar("sin lado se dice", ladoDe("BORDAR LOGOTIPO").lado === "sin-lado");
comprobar("«parte baja» es zona baja", zonaDe("ESPALDA PARTE BAJA") === "baja");
comprobar("«arriba» es zona alta", zonaDe("LOGOTIPO LADO IZQUIERDO ARRIBA") === "alta");
comprobar("lo demas es centro", zonaDe("BORDAR LOGOTIPO LADO IZQUIERDO") === "centro");

console.log("\nEl encabezado de la prenda en la especificacion no es lugar");
/* Volcado real 2026-10-02: «PLAYERA CUELLO REDONDO:» / «FILIPINA MANGA CORTA:»
 * abren la especificacion de 115 posiciones y se leian como cuello o manga. */
comprobar(
  "«PLAYERA CUELLO REDONDO:» no vuelve cuello un logo de pecho",
  regionDe("LOGOTIPO BORDADO PECHO.", "PLAYERA CUELLO REDONDO: LOGOTIPO BORDADO PECHO").region ===
    "pecho",
);
comprobar(
  "«FILIPINA MANGA CORTA:» no vuelve manga una espalda",
  regionDe("LOGOTIPO EN ESPALDA", "FILIPINA MANGA CORTA: LOGOTIPO EN ESPALDA").region ===
    "espalda",
);
comprobar(
  "pero un cuello que lo dice despues de los dos puntos sigue siendo cuello",
  regionDe("BORDAR LOGO", "PLAYERA: BORDAR LOGO EN EL CUELLO").region === "cuello",
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
