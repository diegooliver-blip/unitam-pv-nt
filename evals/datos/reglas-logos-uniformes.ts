import { readdirSync, readFileSync } from "node:fs";
import {
  hayNombreParaBuscar,
  logotiposANombreDe,
  NOMBRE_MINIMO_PARA_BUSCAR,
  sugerirLogos,
} from "@/server/logotipos/sugerencias.server";
import { LOGOS_NORTE, logosDeCliente } from "@/server/logotipos/indice.server";

/* UN MISMO CLIENTE, UNA MISMA PLATAFORMA.
 *
 * EL DEFECTO QUE ESTO CUIDA, tal como se reportó desde mostrador: capturar a
 * DIEGO CARTAGENA por el camino de "ya es cliente" enseñaba sus tres logotipos
 * ya digitalizados; escribir EL MISMO NOMBRE en el alta de cliente nuevo los
 * escondía. Mismo cliente, misma sucursal, misma prenda, dos plataformas.
 *
 * Lo caro no era la pantalla: era que la vendedora acababa pidiéndole otra vez
 * el arte y cobrándole otra vez la digitalización —$160 con IVA— de un
 * logotipo que la fábrica ya tenía bordado y aprobado.
 *
 * La causa era una bandera, `registrado`, consultada en CUATRO lugares
 * distintos, cada uno con su propia copia de la misma decisión. Ninguno
 * aportaba nada: `logosDeCliente` empareja por NOMBRE EXACTO contra el banco,
 * así que su respuesta no depende de por dónde entró el cliente.
 *
 * Estas pruebas fijan las dos mitades: que la respuesta es la misma para todos,
 * y que no ha vuelto a aparecer un candado en el camino.
 *
 *   npm run datos:probar:logosuniformes
 */

let fallas = 0;
function comprobar(que: string, cierto: boolean, detalle = "") {
  console.log(`${cierto ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!cierto) fallas += 1;
}

/* Un cliente real del banco, tomado del propio índice: así la prueba no
 * depende de que DIEGO CARTAGENA siga ahí mañana. */
const conLogos = LOGOS_NORTE.find((f) => f[2] && f[2].trim().length >= 4);
const nombreConLogos = conLogos ? conLogos[2] : "";

console.log("\nHay con qué probar");
comprobar("el índice trae logotipos con dueño", nombreConLogos !== "", nombreConLogos);
comprobar(
  "y ese nombre devuelve al menos un logotipo",
  logotiposANombreDe(nombreConLogos).length > 0,
  `${logotiposANombreDe(nombreConLogos).length} logotipos`,
);

console.log("\nLa respuesta NO depende de por dónde se capturó al cliente");
/* La firma ya ni siquiera admite la bandera: no hay forma de pedir el
 * resultado "de cliente nuevo" porque no existe tal resultado. */
comprobar(
  "logotiposANombreDe es la misma consulta que hace el ERP por nombre",
  JSON.stringify(logotiposANombreDe(nombreConLogos)) ===
    JSON.stringify(logosDeCliente(nombreConLogos)),
);
const sug = sugerirLogos(nombreConLogos, null);
comprobar("y sugerirLogos los devuelve como suyos", sug.suyos.length > 0, `${sug.suyos.length}`);
comprobar("sin inventar coincidencias que nadie pidió", sug.coincidencias.length === 0);
comprobar("declarando el tamaño real del índice", sug.total === LOGOS_NORTE.length);

console.log("\nUn cliente sin logotipos lo dice, no revienta");
const inventado = "TALLER QUE NO EXISTE EN NINGUN LADO SA DE CV";
comprobar("no devuelve nada", logotiposANombreDe(inventado).length === 0);
comprobar("y sugerirLogos tampoco", sugerirLogos(inventado, null).suyos.length === 0);

console.log("\nLo único que se pregunta es si hay un nombre que buscar");
comprobar(`el piso son ${NOMBRE_MINIMO_PARA_BUSCAR} caracteres`, NOMBRE_MINIMO_PARA_BUSCAR === 3);
comprobar("un nombre a medio escribir no se busca", !hayNombreParaBuscar("DI"));
comprobar("uno completo sí", hayNombreParaBuscar(nombreConLogos));
comprobar("los espacios no cuentan como nombre", !hayNombreParaBuscar("   "));

console.log("\nEl candado no volvió a aparecer en ninguna de las cuatro pantallas");
/* Se lee el código a propósito. Las pruebas de arriba fijan el comportamiento
 * de hoy; esta fija que nadie vuelva a escribir la decisión por su cuenta, que
 * es exactamente como se rompió la primera vez.
 *
 * La regla es concreta y por eso se puede revisar: NINGUNA línea que pida
 * logotipos puede mencionar la bandera. Nombrarla no está prohibido —RENO
 * necesita saberlo para el crédito—; atar la BÚSQUEDA a ella, sí. */
const PIDE_LOGOTIPOS = /logotiposANombreDe|logosDeCliente|sugerirLogos|buscarLogo\b/;

/* El estudio de bordado es `Paso3Bordado.tsx` y sus piezas en `paso3/`,
 * subcarpetas incluidas (`paso3/editor/` desde 2b1dc896): se recorre a fondo y
 * sólo se leen archivos, para que una carpeta nueva no tumbe la prueba ni
 * quede fuera del candado. */
const ESTUDIO = [
  "src/components/flujo/Paso3Bordado.tsx",
  ...readdirSync("src/components/flujo/paso3", { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile())
    .map((d) => `${d.parentPath}/${d.name}`.replace(/\\/g, "/")),
];
const fuentes: [string, string][] = [
  ...ESTUDIO.map((ruta): [string, string] => ["el estudio de bordado", ruta]),
  ["la herramienta que RENO llama", "src/lib/reno/cerebro.ts"],
  ["el buscador de logotipos", "src/server/logotipos/sugerencias.server.ts"],
];
for (const [donde, ruta] of fuentes) {
  const lineas = readFileSync(ruta, "utf8").split("\n");
  /* Una llamada puede ocupar varias líneas, así que se mira la línea y las dos
   * siguientes: `sugerirLogos(cliente, consulta, registrado)` partido en tres
   * renglones por el formateador seguiría siendo el mismo candado. */
  const atadas = lineas.filter((linea, i) => {
    const limpia = linea.trimStart();
    if (limpia.startsWith("*") || limpia.startsWith("//") || limpia.startsWith("/*")) return false;
    if (!PIDE_LOGOTIPOS.test(linea)) return false;
    return /\bregistrado\b/.test(lineas.slice(i, i + 3).join(" "));
  });
  comprobar(
    `${donde} no ata la búsqueda de logotipos a "registrado"`,
    atadas.length === 0,
    atadas.length > 0 ? `${ruta} — ${atadas[0]?.trim()}` : ruta,
  );
}
comprobar(
  "y el estudio de bordado ya ni conoce la bandera",
  !/\bregistrado\b/.test(
    ESTUDIO.map((r) => readFileSync(r, "utf8"))
      .join("\n")
      .replace(/\/\*[\s\S]*?\*\//g, ""),
  ),
);

console.log("\nY lo que SÍ es una regla del negocio sigue en pie");
/* El crédito es lo único que de verdad depende de venir de la base: hace falta
 * una línea autorizada. Uniformar la pantalla no puede llevarse eso por
 * delante. */
const pago = readFileSync("src/lib/pago.ts", "utf8");
comprobar(
  "el crédito sigue exigiendo cliente de la base",
  /clienteRegistrado/.test(pago) && /línea autorizada/.test(pago),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
