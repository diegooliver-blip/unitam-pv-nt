import { readFileSync, readdirSync } from "node:fs";

import {
  AVISO_SIN_ALMACEN_COMPARTIDO,
  decidirPublicacion,
  destinoDeSubida,
  ID_LEGACY,
  idDesdeRuta,
  idParaGuardar,
  masVieja,
  MAX_EN_COLA,
  MENSAJE_COLA_LLENA,
  nuevoIdDeImagen,
  PATRON_ID_DE_IMAGEN,
  relevoEsCompartido,
  tituloDeEnviados,
  TRATAMIENTO_POR_OMISION,
  TRATAMIENTOS,
  tratamientoDelRelevo,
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
  /return \{ ok: true, error: null, almacen: estado(, id)? \}/.test(sinComentarios),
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

/* ═══════════════════════════════════════════════════════════════════════════
 * LA COLA POR SESIÓN (F1) Y EL CELULAR CON VARIAS (F2)
 * `docs/AUDITORIA-VARIOS-LOGOTIPOS.md` §5. Antes una sesión guardaba UNA
 * imagen: la segunda pisaba a la primera, o se perdía y el celular decía
 * «ya llegó». Ahora cada imagen es un objeto con su `id`.
 * ═══════════════════════════════════════════════════════════════════════════ */

const TTL = 10 * 60 * 1000;
const T0 = 1_700_000_000_000;

console.log("\nEl id de la imagen no puede salirse de su carpeta");
for (const malo of [
  "../x1234567",
  "a/b12345678",
  "..",
  "abc",
  "x".repeat(41),
  "con espacio1",
  "ñandú12345",
]) {
  comprobar(
    `rechaza «${malo.slice(0, 20)}»`,
    !PATRON_ID_DE_IMAGEN.test(malo) && idParaGuardar(malo) === null,
  );
}
for (const bueno of ["abcdEFGH", "a_b-c_d-1234", "x".repeat(40)]) {
  comprobar(`acepta «${bueno.slice(0, 20)}»`, idParaGuardar(bueno) === bueno);
}
comprobar(
  "sin id cae en legacy",
  idParaGuardar(undefined) === ID_LEGACY && idParaGuardar("") === ID_LEGACY,
);
{
  const ids = new Set(Array.from({ length: 50 }, () => nuevoIdDeImagen()));
  comprobar(
    "el id que genera el celular cumple el patrón y no se repite",
    [...ids].every((i) => PATRON_ID_DE_IMAGEN.test(i)) && ids.size === 50,
  );
}
comprobar(
  "una ruta de Blob de otra sesión o con id raro no se lee como de esta",
  idDesdeRuta("relevo/abc123def456ghij/abcdEFGH.json", "relevo/", "abc123def456ghij") ===
    "abcdEFGH" &&
    idDesdeRuta("relevo/otra000000000000/abcdEFGH.json", "relevo/", "abc123def456ghij") === null &&
    idDesdeRuta("relevo/abc123def456ghij/a/b.json", "relevo/", "abc123def456ghij") === null &&
    idDesdeRuta("relevo/abc123def456ghij.json", "relevo/", "abc123def456ghij") === null,
);

console.log("\nSale la más vieja, y siempre la misma");
{
  const cola = [
    { id: "cccccccc", en: T0 + 2000 },
    { id: "bbbbbbbb", en: T0 + 1000 },
    { id: "aaaaaaaa", en: T0 + 1000 },
    { id: "vencidaa", en: T0 - TTL - 1 },
  ];
  const ahora = T0 + 5000;
  comprobar("la más vieja viva, desempate por id", masVieja(cola, ahora, TTL)?.id === "aaaaaaaa");
  comprobar(
    "el orden de la lista no cambia la respuesta",
    masVieja([...cola].reverse(), ahora, TTL)?.id === "aaaaaaaa",
  );
  comprobar("lo vencido no sale", masVieja([cola[3]!], ahora, TTL) === null);
}

console.log(`\nTope de ${MAX_EN_COLA} por sesión, con mensaje claro`);
{
  comprobar("el tope es 8", MAX_EN_COLA === 8);
  const llena = Array.from({ length: MAX_EN_COLA }, (_, i) => ({ id: `img0000${i}`, en: T0 }));
  const d = decidirPublicacion(llena, "nuevaimg1", T0 + 1, TTL);
  comprobar("la novena se rechaza", !d.ok && d.error === MENSAJE_COLA_LLENA);
  comprobar(
    "y el mensaje dice qué hacer, sin hablar del servidor",
    /espera/i.test(MENSAJE_COLA_LLENA) && !/supabase|blob|almac/i.test(MENSAJE_COLA_LLENA),
  );
  comprobar(
    "un reintento con el mismo id reemplaza aunque esté llena",
    (() => {
      const r = decidirPublicacion(llena, "img00003", T0 + 1, TTL);
      return r.ok && r.reemplaza;
    })(),
  );
  comprobar(
    "lo vencido no ocupa lugar",
    decidirPublicacion(llena, "nuevaimg1", T0 + TTL + 10, TTL).ok,
  );
  const legacy = decidirPublicacion([{ id: ID_LEGACY, en: T0 }], ID_LEGACY, T0 + 1, TTL);
  comprobar("legacy reemplaza la anterior mientras no se recoja", legacy.ok && legacy.reemplaza);
}

console.log("\nEl servidor guarda una imagen por objeto y entrega UNA por respuesta");
comprobar(
  "Blob: relevo/<sesion>/<id>.json",
  /\$\{PREFIJO_BLOB\}\$\{sesion\}\/\$\{id\}\.json/.test(sinComentarios) &&
    /list\(\{ prefix: `\$\{PREFIJO_BLOB\}\$\{sesion\}\/`/.test(sinComentarios),
);
comprobar(
  "Map: llave <sesion>/<id>",
  /almacen\.set\(llaveDeCola\(sesion, g\.id\), g\)/.test(sinComentarios),
);
comprobar("Supabase: upsert por (sesion,id)", /onConflict: "sesion,id"/.test(sinComentarios));
comprobar(
  "si la tabla no tiene la llave nueva, cae al siguiente almacén con aviso en el log",
  /console\.warn\(`\[relevo\] \$\{motivoSinTabla\(detalleDe\(e\)\)\}`\);\s*return guardarSinSupabase\(sesion, g\)/.test(
    sinComentarios,
  ) &&
    /console\.warn\(`\[relevo\] \$\{motivoSinTabla\(detalleDe\(e\)\)\}`\);\s*return recogerSinSupabase\(sesion(, conservar)?\)/.test(
      sinComentarios,
    ),
);
comprobar(
  "consultarLogo devuelve una sola imagen, con id y pendientes",
  /listo: true as const,\s*id: guardado\.id,\s*dataUrl: guardado\.dataUrl,/.test(sinComentarios) &&
    /pendientes: recogido\.pendientes/.test(sinComentarios) &&
    !/dataUrls|imagenes:/.test(sinComentarios),
);
comprobar(
  "publicarLogo acepta id y lote opcionales",
  /id: z\.string\(\)\.max\(64\)\.optional\(\)/.test(sinComentarios) &&
    /lote: z\.string\(\)\.max\(64\)\.optional\(\)/.test(sinComentarios),
);
for (const nombre of [
  "publicarLogo",
  "consultarLogo",
  "estadoDelRelevo",
  "MAX_BYTES_DEL_RELEVO",
  "MAX_DATA_URL_DEL_RELEVO",
  "nuevaSesion",
  "sesionValida",
  "PATRON_SESION",
  "destinoDeSubida",
]) {
  comprobar(`el nombre exportado ${nombre} sigue`, new RegExp(`\\b${nombre}\\b`).test(relay));
}
comprobar(
  "ningún texto de la cola menciona Supabase",
  !/supabase/i.test(MENSAJE_COLA_LLENA) &&
    !/supabase/i.test(tituloDeEnviados(1)) &&
    !/supabase/i.test(tituloDeEnviados(3)),
);
{
  const sqlCola = migraciones
    .map((f) => readFileSync(`supabase/migrations/${f}`, "utf8"))
    .join("\n")
    .replace(/^\s*--.*$/gm, "");
  comprobar(
    "la migración de la cola pone la llave (sesion, id)",
    /PRIMARY KEY \(sesion, id\)/i.test(sqlCola) &&
      /ADD COLUMN IF NOT EXISTS id TEXT NOT NULL DEFAULT 'legacy'/i.test(sqlCola),
  );
}

console.log("\nEl celular sube varias, en serie, y no promete lo que no sabe");
comprobar("el input acepta varias", /\bmultiple\b/.test(celular));
comprobar(
  "cada archivo lleva su id",
  /id: nuevoIdDeImagen\(\)/.test(celular) && /id: a\.id/.test(celular),
);
comprobar(
  "en serie: un trabajador toma la siguiente al soltar el turno",
  /ocupado\.current/.test(celular) && !/Promise\.all/.test(celular),
);
comprobar(
  "hay «Reintentar» y «Agregar más»",
  /Reintentar/.test(celular) && /Agregar más/.test(celular),
);
comprobar(
  "el título dice «Enviamos», no «ya llegó»",
  tituloDeEnviados(1) === "Enviamos tu logotipo a la tablet" &&
    tituloDeEnviados(3) === "Enviamos 3 logotipos a la tablet" &&
    !/ya llegó/.test(celular),
);

console.log("\n¿La limpiamos o así? La elección del cliente viaja con la imagen (2026-11-06)");
comprobar("son dos, y nada más", TRATAMIENTOS.length === 2);
comprobar("«tal-cual» viaja como «tal-cual»", tratamientoDelRelevo("tal-cual") === "tal-cual");
comprobar(
  "«automatico» viaja como «automatico»",
  tratamientoDelRelevo("automatico") === "automatico",
);
comprobar(
  "sin elección (celular anterior, imagen ya guardada) = automático, el de hoy",
  TRATAMIENTO_POR_OMISION === "automatico" &&
    tratamientoDelRelevo(undefined) === "automatico" &&
    tratamientoDelRelevo(null) === "automatico",
);
comprobar(
  "lo que no se entiende no cuenta como «así»",
  ["TAL-CUAL", "tal cual", "", 1, {}, "<script>"].every(
    (x) => tratamientoDelRelevo(x) === "automatico",
  ),
);
{
  /* Redis, Blob y memoria guardan el `Guardado` en JSON: un viaje de ida y
   * vuelta conserva la elección, y uno viejo (sin el campo) da automático. */
  const ida = JSON.parse(JSON.stringify({ id: "a", tratamiento: "tal-cual" })) as {
    tratamiento?: unknown;
  };
  const vieja = JSON.parse(JSON.stringify({ id: "b" })) as { tratamiento?: unknown };
  comprobar(
    "el JSON del almacén conserva la elección y lo viejo cae en automático",
    tratamientoDelRelevo(ida.tratamiento) === "tal-cual" &&
      tratamientoDelRelevo(vieja.tratamiento) === "automatico",
  );
}
comprobar(
  "el servidor la acepta opcional, la normaliza al guardar y al entregar",
  /tratamiento: z\.string\(\)\.max\(16\)\.optional\(\)/.test(relay) &&
    /tratamiento: tratamientoDelRelevo\(data\.tratamiento\)/.test(relay) &&
    /tratamiento: tratamientoDelRelevo\(guardado\.tratamiento\)/.test(relay),
);
/* LA PREGUNTA PASÓ A LA TABLET (Diego, 2026-12-04: «no quiero que el cliente lo
 * tenga que hacer desde su celular, quiero que solo escoja la foto que va a
 * subir y ya»). El celular ya no pregunta ni manda la elección; la contesta la
 * colaboradora al llegar la imagen. El viaje de `tratamiento` se conserva (lo
 * de arriba) para imágenes ya guardadas y celulares con la página anterior. */
comprobar(
  "el celular sólo elige la foto: ni pregunta ni manda tratamiento",
  !/"eligiendo"/.test(celular) &&
    !/tratamiento/.test(celular) &&
    !/Que UNITAM la limpie y recorte/.test(celular) &&
    !/ventanita-de-tratamiento/.test(celular),
);
{
  const tablet = readFileSync("src/components/flujo/paso3/ComoUsamosLaImagen.tsx", "utf8");
  const logo = readFileSync("src/components/flujo/paso3/Logo.tsx", "utf8");
  comprobar(
    "la tablet pregunta con las dos opciones y ninguna va preseleccionada",
    /Que UNITAM la limpie y recorte/.test(tablet) &&
      /Usarla así, como la subió/.test(tablet) &&
      /tratamiento-automatico/.test(tablet) &&
      /tratamiento-tal-cual/.test(tablet) &&
      !/autoFocus/.test(tablet),
  );
  comprobar(
    "lo que llega del celular espera la respuesta antes de trabajarse",
    /<ComoUsamosLaImagen/.test(logo) &&
      /onAutomatico=\{\(\) => elegirTratamiento\(false\)\}/.test(logo) &&
      /onTalCual=\{\(\) => elegirTratamiento\(true\)\}/.test(logo),
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
