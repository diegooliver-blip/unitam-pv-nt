import { estadoDeError } from "@/lib/voz/escucha";
import { vozEnEspanol } from "@/lib/voz/narrador";
import { narrar, enVoz, noEntendi } from "@/lib/voz/narracion";
import { proponer, limpiarTelefono, limpiarNombre, curvaDeTallas } from "@/lib/voz/propuesta";
import type { Hueco } from "@/lib/momentos";

/* La capa de voz de RENO: que oír y hablar no cambien las reglas del pedido.
 *
 * QUÉ SE PRUEBA AQUÍ. Cuatro cosas que en mostrador cuestan dinero si fallan:
 *
 *  1. Que el micrófono negado se distinga del silencio. Es el defecto que
 *     arrastraba `Reno.tsx` (`onerror = () => setDictando(false)`): el permiso
 *     denegado apagaba el botón sin decir nada y la trabajadora lo tocaba tres
 *     veces creyendo que la tablet iba lenta.
 *  2. Que una frase dictada de corrido llene VARIOS renglones de la ficha, que
 *     es lo único que la voz aporta sobre el tacto.
 *  3. Que nada de lo dictado entre al pedido sin un toque (R4).
 *  4. Que RENO diga los tres tiempos —acuse, estado, petición con motivo— y que
 *     cuando no falta nada NO se invente una petición para tener qué decir.
 *
 *   npm run datos:probar:voz
 */

let fallas = 0;
function comprobar(que: string, cierto: boolean, detalle = "") {
  console.log(`${cierto ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!cierto) fallas += 1;
}

/* ── El error del micrófono se lee, no se traga ──────────────────────────── */

console.log("\nEl micrófono negado no es lo mismo que el silencio");
comprobar("negar el permiso deja el estado en negada", estadoDeError("not-allowed") === "negada");
comprobar(
  "la política del sitio también",
  estadoDeError("service-not-allowed") === "negada",
  estadoDeError("service-not-allowed"),
);
comprobar("no haber hablado vuelve al reposo", estadoDeError("no-speech") === "inactiva");
comprobar("el micrófono ocupado también", estadoDeError("audio-capture") === "inactiva");
comprobar("y una caída de red también", estadoDeError("network") === "inactiva");
comprobar("un error sin código no se toma como negación", estadoDeError(undefined) === "inactiva");

/* ── La voz que habla ────────────────────────────────────────────────────── */

console.log("\nLa voz de salida");
comprobar(
  "entre varias voces manda la de México",
  vozEnEspanol([{ lang: "en-US" }, { lang: "es-ES" }, { lang: "es-MX" }]) === 2,
);

/* RENO HABLA CON VOZ DE MUJER, y el orden de preferencia importa.
 *
 * El navegador no dice el género de una voz —`SpeechSynthesisVoice` expone
 * `name`, `lang`, `voiceURI`, `localService` y `default`, y nada más—, así que
 * se elige por nombre contra los que usan de verdad los sistemas: Paulina y
 * Mónica en Apple, Sabina y Helena en Microsoft, "Female" en Google.
 *
 * Y se cede en este orden: primero se suelta el acento, después el género, y
 * nunca la voz. En un mostrador con ruido pesa más entenderla a la primera. */
comprobar(
  "entre dos mexicanas, gana la de mujer",
  vozEnEspanol([
    { lang: "es-MX", name: "Juan" },
    { lang: "es-MX", name: "Paulina" },
  ]) === 1,
);
comprobar(
  "sin mujer mexicana, se cede el acento antes que el género",
  vozEnEspanol([
    { lang: "es-MX", name: "Jorge" },
    { lang: "es-ES", name: "Mónica" },
  ]) === 1,
);
comprobar(
  "sin ninguna mujer, se queda con la mexicana: mejor con voz que sin ella",
  vozEnEspanol([
    { lang: "es-ES", name: "Diego" },
    { lang: "es-MX", name: "Jorge" },
  ]) === 1,
);
comprobar(
  "y sin nombres, sigue funcionando como antes",
  vozEnEspanol([{ lang: "en-US" }, { lang: "es-MX" }]) === 1,
);
comprobar(
  "sin mexicana, cualquiera en español",
  vozEnEspanol([{ lang: "en-US" }, { lang: "es-ES" }]) === 1,
);
comprobar("sin español, ninguna", vozEnEspanol([{ lang: "en-US" }, { lang: "fr-FR" }]) === -1);

/* ── Una frase, varios renglones de la ficha ─────────────────────────────── */

console.log("\nUna frase compuesta llena varios renglones");
const compuesta = proponer(
  "doce polos azules, seis medianas y seis grandes, con el logo en el pecho izquierdo",
);
const ids = compuesta.campos.map((c) => c.id);
comprobar("llena más de un renglón de una sola vez", compuesta.campos.length > 1, ids.join(", "));
comprobar("uno es el de prendas", ids.includes("prendas"));
comprobar("y el otro el de bordado", ids.includes("bordado"));
const prendas = compuesta.campos.find((c) => c.id === "prendas")?.valor ?? "";
comprobar("trae las doce piezas", prendas.includes("12"), prendas);
comprobar("trae el color dicho", prendas.toLowerCase().includes("azul"), prendas);
comprobar(
  "y la curva completa, no una sola talla",
  /0M/.test(prendas) && /0L/.test(prendas),
  prendas,
);
comprobar(
  "la posición del bordado va en su renglón",
  (compuesta.campos.find((c) => c.id === "bordado")?.valor ?? "").includes("pecho izquierdo"),
);
comprobar("nada de la frase queda sin entender", compuesta.sobra === "", compuesta.sobra);
comprobar(
  "los títulos son los de la ficha, no nombres de campo",
  compuesta.campos.every((c) => ["Prendas", "Bordado"].includes(c.titulo)),
  compuesta.campos.map((c) => c.titulo).join(", "),
);
comprobar(
  "la curva se lee talla por talla",
  JSON.stringify(curvaDeTallas("seis medianas y seis grandes")) ===
    JSON.stringify([
      { talla: "0M", cantidad: 6 },
      { talla: "0L", cantidad: 6 },
    ]),
  JSON.stringify(curvaDeTallas("seis medianas y seis grandes")),
);
comprobar(
  "«grande» pegado al logotipo es tamaño de bordado, no talla de prenda",
  !(
    proponer("camisa manga larga blanca con logo de PEMEX en la espalda, grande").campos.find(
      (c) => c.id === "prendas",
    )?.valor ?? ""
  ).includes("talla"),
);

/* ── R4 · proponer no es confirmar ───────────────────────────────────────── */

console.log("\nR4 · lo dictado se propone, nunca se da por hecho");
const llaves = new Set(compuesta.campos.flatMap((c) => Object.keys(c)));
comprobar(
  "un campo propuesto solo trae id, título y valor",
  [...llaves].sort().join(",") === "id,titulo,valor",
  [...llaves].join(", "),
);
comprobar(
  "ni una propuesta se marca como confirmada",
  !JSON.stringify(compuesta).toLowerCase().includes("confirmad"),
);
comprobar(
  "ni trae estado de hueco de ningún tipo",
  !llaves.has("estado") && !llaves.has("propuesto"),
);

/* ── El teléfono dictado ─────────────────────────────────────────────────── */

console.log("\nEl teléfono dictado llega con espacios, y eso no es culpa del cliente");
comprobar(
  "el dictado con espacios queda a diez dígitos",
  limpiarTelefono("833 123 45 67") === "833 123 4567",
  limpiarTelefono("833 123 45 67"),
);
comprobar(
  "dictado dígito por dígito, también",
  limpiarTelefono("ocho tres tres uno dos tres cuatro cinco seis siete") === "833 123 4567",
  limpiarTelefono("ocho tres tres uno dos tres cuatro cinco seis siete"),
);
comprobar("la lada de país se cae", limpiarTelefono("+52 833 123 4567") === "833 123 4567");
comprobar("un teléfono incompleto no se propone", limpiarTelefono("833 12") === "");
const telCorto = proponer("833 12", "cliente.telefono");
comprobar("y con el hueco vivo en el teléfono, no llena el renglón", telCorto.campos.length === 0);
comprobar(
  "pero lo dicho no se tira: queda a la vista",
  telCorto.sobra === "833 12",
  telCorto.sobra,
);
const telBien = proponer("833 123 45 67", "cliente.telefono");
comprobar(
  "con diez dígitos sí llena el renglón del WhatsApp",
  telBien.campos[0]?.id === "cliente.telefono" && telBien.campos[0]?.valor === "833 123 4567",
);
comprobar(
  "sin ese hueco vivo, un número suelto no se toma por teléfono",
  proponer("833 123 45 67").campos.every((c) => c.id !== "cliente.telefono"),
);

/* ── El nombre dictado ───────────────────────────────────────────────────── */

console.log("\nEl nombre dictado llega con mayúsculas raras");
comprobar(
  "las muletillas del dictado se caen",
  limpiarNombre("se llama juan de la cruz") === "Juan de la Cruz",
);
comprobar(
  "el grito del reconocedor se baja",
  limpiarNombre("MARÍA GUADALUPE LÓPEZ") === "María Guadalupe López",
  limpiarNombre("MARÍA GUADALUPE LÓPEZ"),
);
comprobar(
  "las partículas se quedan en minúscula",
  limpiarNombre("a nombre de ferretería del norte") === "Ferretería del Norte",
  limpiarNombre("a nombre de ferretería del norte"),
);
comprobar(
  "con el hueco vivo en el nombre, no se busca prenda",
  proponer("se llama juan de la cruz", "cliente.nombre").campos[0]?.id === "cliente.nombre",
);

/* ── Lo que no se entendió no se tira ────────────────────────────────────── */

console.log("\nLo que no se entendió se enseña, no se calla");
const conRuido = proponer("doce polos azules para la cuadrilla de mantenimiento");
comprobar(
  "lo entendido llena su renglón",
  conRuido.campos.some((c) => c.id === "prendas"),
);
comprobar(
  "y lo demás queda a la vista",
  conRuido.sobra.includes("cuadrilla") && conRuido.sobra.includes("mantenimiento"),
  conRuido.sobra,
);
comprobar("una frase vacía no propone nada", proponer("   ").campos.length === 0);

/* ── Los tres tiempos de la narración ────────────────────────────────────── */

const h = (o: Partial<Hueco> & { id: string }): Hueco => ({
  bloque: "Cliente",
  momento: "armar",
  titulo: "X",
  estado: "pendiente",
  patron: "P3.texto",
  ...o,
});

const MOTIVO_TEL = "Es para mandarle el logo a autorizar antes de bordarlo.";
const ficha: Hueco[] = [
  h({
    id: "sucursal",
    bloque: "Sucursal",
    titulo: "Sucursal",
    estado: "confirmado",
    valor: "EJERCITO",
    patron: "P5.default",
    motivo: "Sale de esta tablet.",
  }),
  h({
    id: "cliente.nombre",
    titulo: "A nombre de",
    estado: "confirmado",
    valor: "Juan de la Cruz",
  }),
  h({
    id: "cliente.telefono",
    titulo: "WhatsApp",
    patron: "P3.telefono",
    detalle: "Falta el WhatsApp, diez dígitos.",
    motivo: MOTIVO_TEL,
  }),
  h({
    id: "prendas",
    bloque: "Prendas",
    titulo: "Prendas",
    estado: "confirmado",
    valor: "12 piezas en 1 partida",
    patron: "P4.compuesta",
  }),
];

console.log("\nLos tres tiempos: acuse, estado, petición con motivo");
const n = narrar(ficha, { titulo: "Prendas", valor: "12 polos azules" });
comprobar(
  "el acuse dice qué acaba de pasar",
  (n.acuse ?? "").startsWith("Listo"),
  n.acuse ?? "sin acuse",
);
comprobar("y nombra lo que se anotó", (n.acuse ?? "").includes("12 polos azules"));
comprobar("el estado dice dónde va la ficha", n.estado.includes("las prendas"), n.estado);
comprobar("la petición sale del hueco vivo", n.peticion.includes("WhatsApp"), n.peticion);
comprobar("el motivo es el del hueco, textual", n.motivo === MOTIVO_TEL, n.motivo);
comprobar("y nunca viene vacío cuando el hueco lo trae", n.motivo.length > 0);
comprobar("sin nada que acusar, no hay acuse inventado", narrar(ficha).acuse === undefined);
comprobar(
  "la sucursal no se cuenta como logro: la trae la tablet",
  !n.estado.toLowerCase().includes("sucursal"),
  n.estado,
);
comprobar(
  "los tres tiempos salen en orden en una sola frase",
  enVoz(n).indexOf("Listo") < enVoz(n).indexOf("Ya tengo") &&
    enVoz(n).indexOf("Ya tengo") < enVoz(n).indexOf("Me falta"),
  enVoz(n),
);

console.log("\nSin huecos pendientes, RENO no inventa una petición");
const completa = ficha.map((x) => ({ ...x, estado: "confirmado" as const }));
const nc = narrar(completa);
comprobar("no pide nada", nc.peticion === "", nc.peticion);
comprobar("ni inventa un motivo para pedirlo", nc.motivo === "", nc.motivo);
comprobar("y dice que la ficha está completa", nc.estado.includes("completa"), nc.estado);
const nv = narrar([]);
comprobar("con la ficha en blanco tampoco pide de más", nv.peticion === "" && nv.motivo === "");

console.log("\nR4 · un dato propuesto pide el toque, no se da por puesto");
const conPropuesta = narrar([
  ficha[0]!,
  { ...ficha[2]!, estado: "propuesto", valor: "833 123 4567" },
]);
comprobar(
  "enseña lo entendido",
  conPropuesta.peticion.includes("833 123 4567"),
  conPropuesta.peticion,
);
comprobar("y pide el toque", /tócalo/i.test(conPropuesta.peticion), conPropuesta.peticion);
comprobar("con su motivo intacto", conPropuesta.motivo === MOTIVO_TEL);

console.log("\nCómo se habla en el mostrador");
const todo = [enVoz(n), enVoz(nc), noEntendi("el número")].join(" ");
comprobar(
  "sin jerga de sistema",
  !/procesand|validand|cargando datos|sincroniz/i.test(todo),
  todo.slice(0, 60),
);
comprobar("sin signos de admiración", !todo.includes("!") && !todo.includes("¡"));
comprobar(
  "cuando no entiende lo dice sin disculparse",
  !/perd[oó]n|disculp|lo siento/i.test(noEntendi("el número")),
  noEntendi("el número"),
);
comprobar(
  "y ofrece las dos salidas: dictarlo o escribirlo",
  /dictas/.test(noEntendi("el número")) && /escribes/.test(noEntendi("el número")),
);
comprobar("aunque no se sepa qué falló", noEntendi("").includes("lo último"), noEntendi(""));

console.log(fallas === 0 ? "\nLa capa de voz: todas pasan.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
