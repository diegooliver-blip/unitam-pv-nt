import { readFileSync, readdirSync } from "node:fs";

import {
  AVISO_SIN_ALMACEN_COMPARTIDO,
  destinoDeSubida,
  relevoEsCompartido,
} from "@/lib/destino-de-subida";

/* EL RELEVO COMPARTIDO · que el logotipo que sube el celular llegue a la
 * tablet TAMBIÉN cuando no son la misma máquina.
 *
 * ── LAS DOS FALLAS, QUE SON DOS Y NINGUNA TAPA A LA OTRA ───────────────────
 *
 * 1. El almacén no se compartía. `relay-logo.ts` guardaba la imagen en un
 *    `Map` de la memoria del proceso. En desarrollo hay un proceso y funciona;
 *    en producción el POST del celular y el GET de la tablet pueden caer en
 *    instancias distintas, y las instancias se reciclan.
 * 2. Sin las variables de Supabase, `attachSupabaseAuth` —middleware GLOBAL de
 *    funciones de servidor— lanzaba, y ninguna función de servidor llegaba a
 *    ejecutarse: ni `publicarLogo` ni `consultarLogo`. Eso ya está cerrado en
 *    `integrations/supabase/auth-attacher.ts`, pero lo que lo hacía CARO no
 *    era el fallo: era que moría callado. El celular contestaba «No se pudo
 *    leer la imagen. Intenta con otra.» —culpando al archivo del cliente— y el
 *    sondeo de la tablet se tragaba el error con un `.catch` vacío.
 *
 * Por eso aquí no se comprueba solo que el almacén funcione: se comprueba que
 * cuando NO puede funcionar, las dos pantallas lo digan.
 *
 * ── POR QUÉ ALGUNAS REGLAS SE LEEN DEL CÓDIGO FUENTE ───────────────────────
 *
 * `relay-logo.ts` abre funciones de servidor con `createServerFn`, y un eval
 * de `evals/datos/` corre con `tsx` sobre Node pelado, donde
 * `@tanstack/react-start` ni siquiera resuelve. Lo que se deja importar
 * —`destino-de-subida.ts`— se prueba llamándolo; lo que no, se comprueba sobre
 * su texto. Es menos que una aserción de comportamiento y es MUCHÍSIMO más que
 * nada: el día que alguien vuelva a poner la lista de MIME a mano, o suba el
 * import de la clave de servicio al principio del archivo, esto se pone rojo.
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const SESION = "abc123def456";
const PUBLICA = "https://unitam-pv-nt.vercel.app";
const EN_LA_TABLET = "http://localhost:8080";
const EN_LA_RED = "http://192.168.1.50:8080";

/* ═══════════════════════════════════════════════════════════════════════════
 * LO QUE EL NAVEGADOR PUEDE SABER, Y LO QUE NO
 * ═══════════════════════════════════════════════════════════════════════════ */

console.log("\nSobre Node pelado NO se inventa un estado del relevo");
/* Un eval no tiene entorno de compilación del cual hablar. Si esto devolviera
 * `false` en lugar de «no se sabe», TODOS los avisos de este archivo llegarían
 * heredados de la máquina donde corre la prueba en vez de dichos por ella —y
 * `reglas-destino-de-subida.ts`, que llama sin tercer argumento, se pondría
 * roja por una variable de entorno ausente y no por un defecto. */
comprobar(
  "sin `import.meta.env` la respuesta es «no-se-sabe»",
  relevoEsCompartido() === "no-se-sabe",
  String(relevoEsCompartido()),
);
comprobar(
  "y el valor por defecto de `destinoDeSubida` no inventa un aviso",
  destinoDeSubida(SESION, PUBLICA).aviso === null,
  String(destinoDeSubida(SESION, PUBLICA).aviso),
);

/* ═══════════════════════════════════════════════════════════════════════════
 * CON ALMACÉN COMPARTIDO NO SE ADVIERTE DE NADA QUE NO SEA CIERTO
 * ═══════════════════════════════════════════════════════════════════════════ */

console.log("\nCon almacen compartido, cada alcance dice exactamente lo de siempre");
for (const [origen, alcance] of [
  [PUBLICA, "publica"],
  [EN_LA_RED, "red-local"],
  [EN_LA_TABLET, "no-sale-de-la-tablet"],
  ["", "sin-direccion"],
] as const) {
  const conAlmacen = destinoDeSubida(SESION, origen, true);
  const sinSaber = destinoDeSubida(SESION, origen, "no-se-sabe");
  comprobar(`${origen || "(vacia)"} sigue siendo ${alcance}`, conAlmacen.alcance === alcance);
  comprobar(
    `  y su aviso es el mismo que sin preguntar por el almacen`,
    conAlmacen.aviso === sinSaber.aviso,
  );
  comprobar(
    `  sin rastro del almacen en el texto`,
    !(conAlmacen.aviso ?? "").includes("SUPABASE_URL"),
  );
}
comprobar(
  "una direccion publica con almacen compartido no arrastra aviso",
  destinoDeSubida(SESION, PUBLICA, true).aviso === null,
);

/* ═══════════════════════════════════════════════════════════════════════════
 * SIN ALMACÉN COMPARTIDO SE DICE, Y SE DICE DONDE YA SE MIRA
 * ═══════════════════════════════════════════════════════════════════════════ */

console.log("\nSin almacen compartido se advierte en LOS CUATRO alcances");
for (const [origen, alcance] of [
  [PUBLICA, "publica"],
  [EN_LA_RED, "red-local"],
  [EN_LA_TABLET, "no-sale-de-la-tablet"],
  ["", "sin-direccion"],
] as const) {
  const d = destinoDeSubida(SESION, origen, false);
  comprobar(`${origen || "(vacia)"}: el alcance NO se toca`, d.alcance === alcance, d.alcance);
  comprobar(`  pero hay aviso`, d.aviso !== null);
  comprobar(`  y el aviso trae lo del almacen`, (d.aviso ?? "").includes("no va a llegar"));
}

/* EL CASO QUE MÁS ENGAÑA, y por el que existe todo esto: la dirección es
 * pública, el QR es perfecto, el celular dice «listo» — y la tablet espera
 * para siempre. Sin este aviso no hay NADA en pantalla que lo delate. */
const publicaSinAlmacen = destinoDeSubida(SESION, PUBLICA, false);
comprobar(
  "una direccion publica sin almacen ya no se pinta como si funcionara",
  publicaSinAlmacen.alcance === "publica" && publicaSinAlmacen.aviso !== null,
);

console.log("\nEl aviso nombra las variables que faltan, no «configura Supabase»");
/* Quien lee esto en mostrador le va a pasar la foto de la pantalla a quien
 * configura el servidor. Un aviso que no nombra la variable obliga a una
 * conversación de más, y esa conversación es media hora. */
for (const variable of [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
]) {
  comprobar(`  nombra ${variable}`, AVISO_SIN_ALMACEN_COMPARTIDO.includes(variable));
}
comprobar(
  "y recuerda que el build ya avisaba de lo mismo",
  AVISO_SIN_ALMACEN_COMPARTIDO.includes("[seguridad] Sin SUPABASE_URL/VITE_SUPABASE_URL") &&
    AVISO_SIN_ALMACEN_COMPARTIDO.includes("connect-src"),
);
comprobar(
  "dice que en desarrollo SI funciona: no se exagera",
  AVISO_SIN_ALMACEN_COMPARTIDO.includes("esta misma máquina"),
);

console.log("\nLos dos avisos conviven: son ciertos a la vez");
const dobleFalla = destinoDeSubida(SESION, EN_LA_TABLET, false);
comprobar(
  "el de la direccion va primero — es el que se arregla primero",
  dobleFalla.aviso!.indexOf("página en blanco") < dobleFalla.aviso!.indexOf("SUPABASE_URL"),
);
comprobar(
  "y el del almacen va despues, no en su lugar",
  dobleFalla.aviso!.includes("Y hay algo más"),
);
comprobar(
  "ningun aviso se pierde",
  dobleFalla.aviso!.includes("VITE_URL_PUBLICA") && dobleFalla.aviso!.includes("SUPABASE_URL"),
);

console.log("\nEl estado del almacen NO cambia a donde apunta el codigo");
for (const relevo of [true, false, "no-se-sabe"] as const) {
  comprobar(
    `con relevo=${String(relevo)} la direccion es la misma`,
    destinoDeSubida(SESION, PUBLICA, relevo).url === `${PUBLICA}/subir/${SESION}`,
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * EL CONTRATO DEL RELEVO, LEÍDO DE SU CÓDIGO
 * ═══════════════════════════════════════════════════════════════════════════ */

const relay = readFileSync("src/lib/relay-logo.ts", "utf8");
const sinComentarios = relay.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

console.log("\nEl contrato de siempre sigue en pie");
comprobar("diez minutos de TTL", /TTL_MS\s*=\s*10\s*\*\s*60\s*\*\s*1000/.test(sinComentarios));
/* Vercel corta el cuerpo de una función en ~4.5 MB (413) antes de zod. El tope
 * es sobre el data URL (4 000 000 caracteres), y el celular codifica contra el
 * MISMO número importado, no contra una copia. */
const topeTexto = /MAX_DATA_URL_DEL_RELEVO\s*=\s*([\d_]+)/.exec(sinComentarios);
const topeTextoN = topeTexto ? Number(topeTexto[1]!.replace(/_/g, "")) : NaN;
comprobar(
  "el data URL no pasa de 4.0 MB (cabe en los ~4.5 MB de Vercel con margen)",
  topeTextoN > 0 && topeTextoN <= 4_000_000,
);
comprobar(
  "zod corta con ese mismo tope",
  /MAX_DATA_URL\s*=\s*MAX_DATA_URL_DEL_RELEVO/.test(sinComentarios) &&
    /dataUrl:\s*z\.string\(\)\.max\(MAX_DATA_URL\)/.test(sinComentarios),
);
comprobar(
  "el tope de bytes se deriva del de texto (base64 4/3)",
  /MAX_BYTES_DEL_RELEVO\s*=\s*Math\.floor\(\(\(MAX_DATA_URL_DEL_RELEVO\s*-\s*64\)\s*\*\s*3\)\s*\/\s*4\)/.test(
    sinComentarios,
  ),
);
comprobar(
  "el tope se revalida en el servidor, no solo en el celular",
  /bytes\s*>\s*MAX_BYTES/.test(sinComentarios),
);
comprobar(
  "la sesion se valida antes de guardar nada",
  /sesionValida\(data\.sesion\)/.test(sinComentarios),
);

console.log("\nLa lista de formatos sigue siendo UNA");
/* Tres copias de la misma respuesta es como se cuela un HEIC que después nadie
 * puede abrir. Aceptar cualquier `data:` permitiría colar un SVG con script:
 * la lista blanca se queda, pero se queda en un solo sitio. */
comprobar(
  "se importa de formato-para-el-erp",
  /import\s*\{[^}]*FORMATOS_QUE_VIAJAN[^}]*\}\s*from\s*"\.\/formato-para-el-erp"/.test(relay),
);
comprobar(
  "y no se vuelve a escribir a mano",
  !/["']image\/(png|jpeg|webp)["']/.test(sinComentarios),
);

console.log("\nEl almacen es compartido, con respaldo declarado");
comprobar("usa la tabla del relevo", /TABLA\s*=\s*"relevo_logo"/.test(sinComentarios));
comprobar(
  "la clave de servicio se importa DENTRO del handler, no arriba",
  /await import\("@\/integrations\/supabase\/client\.server"\)/.test(sinComentarios) &&
    !/^import .*client\.server/m.test(sinComentarios),
);
comprobar(
  "el respaldo en memoria sigue existiendo para desarrollo",
  /new Map<string, Guardado>\(\)/.test(sinComentarios),
);
comprobar(
  "lo vencido no se entrega aunque el barrido haya fallado",
  /gte\("creado_en", corteDelTtl\(\)\)/.test(sinComentarios),
);

console.log("\nEn produccion el almacen compartido es un Blob privado de Vercel");
comprobar(
  "orden: Supabase, luego Blob, luego Map",
  /if \(!cliente\) return guardarSinSupabase/.test(sinComentarios) &&
    /if \(hayBlob\(\)\)/.test(sinComentarios),
);
comprobar(
  "privado, un objeto por sesion, sobrescribe y sin sufijo",
  /access: "private"/.test(sinComentarios) &&
    /addRandomSuffix: false/.test(sinComentarios) &&
    /allowOverwrite: true/.test(sinComentarios),
);
comprobar(
  "la ruta del Blob solo se arma con una sesion valida",
  /function rutaEnBlob[\s\S]*?sesionValida\(sesion\)/.test(sinComentarios),
);
comprobar(
  "el SDK se importa DENTRO del handler, no arriba",
  /await import\("@vercel\/blob"\)/.test(sinComentarios) &&
    !/^import .*@vercel\/blob/m.test(sinComentarios),
);
comprobar(
  "recoger lee y BORRA, y lo vencido no se entrega",
  /function recogerDeBlob[\s\S]*?await del\(r\.blob\.url\)[\s\S]*?TTL_MS/.test(sinComentarios),
);
comprobar(
  "el motivo va al log del servidor, no a la respuesta",
  /console\.warn\(`\[relevo\] \$\{estado\.motivo\}`\)/.test(sinComentarios) &&
    /motivo: null/.test(sinComentarios),
);

console.log("\nNinguna respuesta del servidor se calla en que almacen uso");
for (const fn of ["publicarLogo", "consultarLogo", "estadoDelRelevo"]) {
  comprobar(`${fn} existe`, new RegExp(`export const ${fn} = createServerFn`).test(sinComentarios));
}
comprobar(
  "publicar dice el estado del almacen",
  /return \{ ok: true, error: null, almacen: estado \}/.test(sinComentarios),
);
comprobar(
  "consultar lo dice tambien",
  /listo: false as const, almacen: estado/.test(sinComentarios),
);

/* ═══════════════════════════════════════════════════════════════════════════
 * LA MIGRACIÓN
 * ═══════════════════════════════════════════════════════════════════════════ */

const migraciones = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql"));
const delRelevo = migraciones.filter((f) =>
  readFileSync(`supabase/migrations/${f}`, "utf8").includes("public.relevo_logo"),
);
const sql = delRelevo.map((f) => readFileSync(`supabase/migrations/${f}`, "utf8")).join("\n");
const sqlSinComentarios = sql.replace(/^\s*--.*$/gm, "");

console.log("\nLa tabla del relevo existe y esta cerrada");
comprobar("hay una migracion que la crea", delRelevo.length > 0, delRelevo.join(", "));
comprobar(
  "con la sesion como clave primaria: volver a subir REEMPLAZA",
  /sesion TEXT NOT NULL PRIMARY KEY/i.test(sqlSinComentarios),
);
comprobar("guarda la hora para el TTL", /creado_en TIMESTAMP/i.test(sqlSinComentarios));
comprobar(
  "y un indice por esa hora, que es por donde barre",
  /CREATE INDEX[\s\S]*relevo_logo \(creado_en\)/i.test(sqlSinComentarios),
);
comprobar(
  "RLS encendida",
  /ALTER TABLE public\.relevo_logo ENABLE ROW LEVEL SECURITY/i.test(sqlSinComentarios),
);
/* CERO POLÍTICAS NO ES UN OLVIDO. La clave publicable viaja en el paquete del
 * navegador: si esta tabla aceptara `anon`, cualquiera con esa clave podría
 * leerse el arte de todas las sucursales o llenarla de basura de 4 MB. */
comprobar(
  "y CERO politicas: nadie entra por la clave publicable",
  !/CREATE POLICY/i.test(sqlSinComentarios),
);
comprobar(
  "solo service_role tiene permisos",
  /GRANT ALL ON public\.relevo_logo TO service_role/i.test(sqlSinComentarios) &&
    /REVOKE ALL ON public\.relevo_logo FROM anon, authenticated/i.test(sqlSinComentarios),
);
comprobar(
  "el patron de la sesion NO se copia a un CHECK",
  !/\[a-z0-9\]/.test(sqlSinComentarios),
  "una segunda copia de PATRON_SESION seria un rechazo silencioso el dia que cambie",
);

/* ═══════════════════════════════════════════════════════════════════════════
 * LA PANTALLA DEL CELULAR YA NO CULPA AL CLIENTE
 * ═══════════════════════════════════════════════════════════════════════════ */

const celular = readFileSync("src/routes/subir.$sesion.tsx", "utf8");

console.log("\nEl celular codifica contra el tope del servidor");
comprobar(
  "importa MAX_BYTES_DEL_RELEVO de relay-logo",
  /MAX_BYTES_DEL_RELEVO[\s\S]*?from\s*"@\/lib\/relay-logo"/.test(celular),
);
comprobar(
  "y no escribe un tope a mano",
  /TOPE_DEL_RELEVO\s*=\s*Math\.floor\(MAX_BYTES_DEL_RELEVO\s*\*\s*0\.9\d\)/.test(celular) &&
    !/4\s*\*\s*1024\s*\*\s*1024/.test(celular),
);

console.log("\nEl celular distingue su imagen de un fallo del servidor");
comprobar(
  "pregunta si el servidor arranca ANTES de pedir la foto",
  /estadoDelRelevo\(\)/.test(celular),
);
comprobar(
  "un fallo de la subida ya no dice «intenta con otra»",
  /Tu imagen está bien/.test(celular),
);
comprobar(
  "y «intenta con otra» se reserva para la imagen que de verdad no se pudo leer",
  /No se pudo leer esta imagen\. Intenta con otra\./.test(celular),
);
comprobar(
  "si el servidor no contesta, lo dice sin culpar al celular",
  /No es tu celular ni tu imagen/.test(celular),
);
comprobar(
  "y no le habla al cliente de Supabase ni del almacen (DEFINIDO-POR-DIEGO 2026-10-05)",
  !/relevo-no-compartido|almacen\.motivo|SUPABASE/.test(celular),
);
{
  const tablet = readFileSync("src/components/erp/bordado/LlegaDelCelular.tsx", "utf8");
  const estudio = readFileSync("src/routes/logotipo.tsx", "utf8");
  comprobar(
    "la tablet tampoco ensena el motivo del almacen",
    !/almacen\.motivo/.test(tablet) && !/almacen\.motivo/.test(estudio),
  );
}

console.log("\nDel celular a la pantalla en 5 s o menos");
/* El cuello medido era el celular: un PNG de 12 MP para tirarlo, re-codificado
 * a JPEG de 4 000 px (5.7 s con CPU de celular emulada) y 2.8 MB por datos
 * móviles. Viaja lo que el pipeline lee, ni un píxel más. */
{
  const lado = (ruta: string, nombre: string) =>
    Number(new RegExp(`export const ${nombre} = (\\d+)`).exec(readFileSync(ruta, "utf8"))?.[1]);
  const delRelevo = lado("src/lib/entrada-de-imagen.ts", "LADO_DEL_RELEVO");
  const entrada = lado("src/lib/vector/pre-analisis-navegador.ts", "LADO_MAXIMO_DE_ENTRADA");
  const salida = lado("src/lib/vector/pre-analisis.ts", "LADO_MAXIMO_DE_SALIDA");
  comprobar(
    "lo que viaja mide lo que el pipeline lee (pre-analisis entrada y salida)",
    delRelevo > 0 && delRelevo === entrada && delRelevo === salida,
    `${delRelevo} / ${entrada} / ${salida}`,
  );
  comprobar("el celular prepara en una sola pasada", /prepararParaElRelevo\(/.test(celular));
  const tablet = readFileSync("src/components/erp/bordado/LlegaDelCelular.tsx", "utf8");
  const sondeo = Number(/const SONDEO_MS = (\d+)/.exec(tablet)?.[1]);
  comprobar("la tablet pregunta cada segundo o menos", sondeo > 0 && sondeo <= 1000, `${sondeo}`);
  comprobar(
    "y el sondeo no se encima (setTimeout encadenado, no setInterval)",
    !/setInterval\(\(\) => \{\s*consultarLogo/.test(tablet),
  );
  const limites = readFileSync("src/server/plataforma/limites.ts", "utf8");
  const limite = Number(/consultarLogo: \{ maximo: (\d+)/.exec(limites)?.[1]);
  comprobar(
    "el limite por IP aguanta ocho tablets sondeando a ese ritmo",
    limite >= Math.ceil((8 * 60_000) / sondeo),
    `${limite}/min`,
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
