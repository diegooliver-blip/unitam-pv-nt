import { ELECCION_INICIAL, type Partida } from "@/lib/calculo";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { posicionesDelMapa } from "@/lib/mapa-de-posiciones";
import type { ExistenciaEnSucursal } from "@/lib/erp/api-v1/catalogo";
import type { PedidoDelErp, PrendaCompradaDelErp } from "@/lib/erp/contrato-bridge";
import { buscar, cargarIndice, type IndiceEnDisco } from "@/lib/reno/conocimiento/recuperar";
import indiceCrudo from "@/lib/reno/conocimiento/indice.json";
import { contestarConRag, type RespuestaRag } from "@/lib/reno/agente-rag";
import type {
  AlarmaParaReno,
  ContextoRag,
  DependenciasRag,
  PuertoErp,
} from "@/lib/reno/herramientas-rag";
import { HERRAMIENTAS, PROHIBIDAS } from "@/lib/reno/herramientas";
import { crearServicioDeEntrega, type Recurso } from "@/server/entrega/servicio";
import { leerFuentes } from "../../scripts/reno-indice";

/* RAG AGÉNTICO DE RENO · `npm run evals:reno:rag`.
 *
 * 30 preguntas reales de mostrador contra el agente (`agente-rag.ts`) con el
 * índice REAL (`indice.json`, el de `npm run reno:indice`) y el ERP SIMULADO
 * con dobles: existencias, teléfonos, prendas del cliente, pedidos y el
 * servicio único de entrega de verdad (`crearServicioDeEntrega`) con reloj fijo
 * y su `pedir` doble. Cada caso califica:
 *   1. la herramienta que eligió;
 *   2. que cite la fuente esperada (archivo del conocimiento o «ERP · …»);
 *   3. que NO invente: con el ERP caído no sale ningún número de existencia ni
 *      fecha; sin respaldo dice «No lo sé».
 * Más la frontera: ninguna herramienta nueva es prohibida ni escribe.
 *
 * Con el modelo de embeddings en `modelos/embeddings` corre híbrido (como el
 * servidor); sin él, léxico. La línea de cabecera dice cuál. `--sondear`
 * imprime cada respuesta completa. */

const SONDEAR = process.argv.includes("--sondear");

/* ── El conocimiento: el índice real, con o sin modelo ───────────────────── */

const disco = indiceCrudo as unknown as IndiceEnDisco;
const indice = cargarIndice(disco);
let embeber: ((t: string) => Promise<Float32Array>) | null = null;
if (disco.modelo && !process.argv.includes("--lexico")) {
  try {
    const m = await import("@/server/catalogo/modelo-embeddings.server");
    const carpeta = m.carpetaDeModelos();
    if (carpeta) {
      const ext = await m.cargarExtractor(carpeta);
      embeber = async (t) => (await m.embeber(ext, [t], "query: "))[0]!;
    }
  } catch {
    embeber = null;
  }
}

/* ── El pedido de prueba: una prenda REAL con posiciones del ERP ─────────── */

const prenda =
  PRENDAS.find((p) => p.sku.length === 13 && posicionesDelMapa(p.sku).length >= 3) ?? PRENDAS[0]!;
const SKU13 = prenda.sku;

const partida: Partida = {
  id: "par_1",
  grupo: "par_1",
  express: false,
  modelo: SKU13,
  descripcion: prenda.descripcion,
  color: prenda.color,
  genero: prenda.genero || "NA",
  material: prenda.material,
  mangaBase: prenda.manga,
  lista: "MENUDEO",
  mc: false,
  costoCintas: 0,
  renglones: [
    {
      sku: `${SKU13}0M`,
      talla: "0M",
      cantidad: 4,
      precio: 300,
      manga: "Original",
      recorte: false,
      elecciones: {
        X: { ...ELECCION_INICIAL, logo: "LN14787B", logoNombre: "IMSS GOBIERNO", tamano: "chico" },
      },
    },
  ],
} as unknown as Partida;

const ALARMAS: AlarmaParaReno[] = [
  {
    id: "firma-falta",
    severidad: "bloquea",
    queEstaPasando: "Falta la firma del cliente.",
    tip: "Pide al cliente que firme en el recuadro.",
    destino: { pantalla: "cierre", seccion: "firma", control: "firma-lienzo" },
    origen: { regla: "firma", cita: "src/lib/reglas/catalogo.ts" },
  },
  {
    id: "talla-sin-existencia",
    severidad: "aviso",
    queEstaPasando: "La talla 0M no tiene existencia.",
    tip: "Se trabaja como cotización o cambia la talla.",
    destino: { pantalla: "carrito", partidaId: "par_1", control: "talla-0M" },
  },
];

const CTX: ContextoRag = { partidas: [partida], clienteClave: "C-PRUEBA-1", alarmas: ALARMAS };
const CTX_SIN_ALARMAS: ContextoRag = { ...CTX, alarmas: [] };
const CTX_SIN_CLIENTE: ContextoRag = { partidas: [partida], alarmas: [] };

/* ── El ERP simulado ─────────────────────────────────────────────────────── */

let erpCaido = false;
const CAIDO = "ECONNREFUSED 127.0.0.1:8787";

const fila = (suc: string, nombre: string, talla: string, disp: number): ExistenciaEnSucursal => ({
  sku: `${SKU13}${talla}`,
  sucursal: suc,
  nombreSucursal: nombre,
  almacen: "01",
  existencia: disp,
  asignado: 0,
  disponible: disp,
  enConteo: false,
});
const EXISTENCIAS = [
  fila("NORTE", "NORTE", "0M", 0),
  fila("EJERCITO", "EJERCITO", "0M", 7),
  fila("MADERO", "MADERO", "0M", 3),
  fila("MADERO", "MADERO", "0G", 5),
];
const CONTACTOS = [
  { clave: "EJERCITO", nombre: "EJERCITO", telefono1: "833 111 2233", telefono2: null },
  { clave: "MADERO", nombre: "MADERO", telefono1: "833 444 5566", telefono2: null },
];
const PRENDAS_DEL_CLIENTE: PrendaCompradaDelErp[] = [
  {
    modelo: SKU13,
    talla: "0M",
    piezas: 24,
    pedidos: 3,
    ultimaFecha: "2026-08-14T10:00:00",
    compras: [],
  },
];
const PEDIDO = {
  serie: "PV",
  folio: "12345",
  sucursal: "NORTE",
  fecha: "2026-11-20T11:00:00",
  total: 4210.5,
  status: "P",
  estatus: "EN PRODUCCION",
  partidas: [],
  paquete: "S",
  hoja: { fechaEntrega: "2026-11-27" },
} as unknown as PedidoDelErp;

const ahora = new Date("2026-12-01T10:00:00-06:00");
const pedirEntrega = async (r: Recurso): Promise<unknown> => {
  if (erpCaido) throw new Error(CAIDO);
  if (r.ruta === "/super-fast/calendario") {
    return {
      ahoraServidor: "2026-12-01T10:00:00",
      dias: [
        { fecha: "2026-12-02", tipo: "B", tope: 300, acumulado: 0, resta: 300 },
        { fecha: "2026-12-02", tipo: "I", tope: 100, acumulado: 0, resta: 100 },
      ],
    };
  }
  if (r.ruta === "/festivos") return [];
  if (r.ruta === "/sucursales/contacto") return CONTACTOS;
  return EXISTENCIAS;
};

const llamadasErp: string[] = [];
const erp: PuertoErp = {
  existencias: async (sku) => {
    llamadasErp.push(`existencias ${sku}`);
    return erpCaido ? { ok: false, motivo: CAIDO } : { ok: true, datos: EXISTENCIAS };
  },
  contactos: async () => (erpCaido ? { ok: false, motivo: CAIDO } : { ok: true, datos: CONTACTOS }),
  revisarEntrega: (e) => {
    llamadasErp.push("entrega");
    return crearServicioDeEntrega({
      ahora: () => ahora,
      pedir: pedirEntrega,
      sucursalExistencia: "NORTE",
      sucursalPlazos: "PRUEBAS",
    })(e);
  },
  prendasDelCliente: async (clave) => {
    llamadasErp.push(`prendas ${clave}`);
    return erpCaido ? { ok: false, motivo: CAIDO } : { ok: true, datos: PRENDAS_DEL_CLIENTE };
  },
  pedido: async (serie, folio) => {
    llamadasErp.push(`pedido ${serie}-${folio}`);
    if (erpCaido) return { ok: false, motivo: CAIDO };
    return { ok: true, datos: serie === "PV" && folio === "12345" ? PEDIDO : null };
  },
};

const dep: DependenciasRag = {
  erp,
  conocimiento: {
    buscar: async (pregunta, k, soloDe) =>
      buscar(indice, pregunta, {
        k,
        vector: embeber ? await embeber(pregunta) : null,
        ...(soloDe ? { soloDe } : {}),
      }),
  },
};

/* ── Los 30 casos ────────────────────────────────────────────────────────── */

type Caso = {
  familia: "reglas" | "temporada" | "existencia" | "no-deja" | "erp" | "no-sabe";
  pregunta: string;
  ctx?: ContextoRag;
  caido?: boolean;
  herramienta: RespuestaRag["herramienta"];
  /** La fuente citada debe empezar con uno de estos. */
  cita?: string[];
  /** El texto debe decir esto (regex, sin acentos ni mayúsculas). */
  dice?: RegExp;
  /** false = debe decir «no lo sé» / «no contestó» y no traer cifras. */
  respaldo?: boolean;
};

const C = "conocimiento/";
const DEF = "docs/DEFINIDO-POR-DIEGO.md";
const GUIAS = "src/lib/reno/guias/";

const CASOS: Caso[] = [
  // Reglas del ERP y lo definido (conocimiento citado)
  {
    familia: "reglas",
    pregunta: "¿Cuánto anticipo se le pide al cliente si el pedido pasa de 3 mil pesos?",
    herramienta: "buscar_conocimiento",
    cita: [C, DEF, GUIAS],
    dice: /50 ?%|anticipo/,
  },
  {
    familia: "reglas",
    pregunta: "¿Qué IVA se cobra en las sucursales de la frontera?",
    herramienta: "buscar_conocimiento",
    cita: [C, DEF, GUIAS],
    dice: /16|iva/,
  },
  {
    familia: "reglas",
    pregunta: "¿Por qué las tallas extendidas cuestan más?",
    herramienta: "buscar_conocimiento",
    cita: [C, DEF, GUIAS],
    dice: /talla/,
  },
  {
    familia: "reglas",
    pregunta: "¿Cuántas digitalizaciones se cobran si el logo va en dos tamaños?",
    herramienta: "buscar_conocimiento",
    cita: [C, DEF, GUIAS],
    dice: /digitaliza/,
  },
  {
    familia: "reglas",
    pregunta: "¿Qué pasa si el hilo es del mismo tono que la prenda?",
    herramienta: "buscar_conocimiento",
    cita: [C, DEF, GUIAS],
    dice: /tono|hilo/,
  },
  {
    familia: "reglas",
    pregunta: "¿Qué necesita el NT para dar de alta un logotipo nuevo?",
    herramienta: "buscar_conocimiento",
    cita: [C, DEF],
    dice: /logotipo|alta/,
  },
  {
    familia: "reglas",
    pregunta: "¿Qué significa surtido logotipo autorizado?",
    herramienta: "buscar_conocimiento",
    cita: [C, DEF, GUIAS],
    dice: /autoriza/,
  },
  {
    familia: "reglas",
    pregunta: "¿Para facturar qué datos fiscales pide, el uso de CFDI y el régimen?",
    herramienta: "buscar_conocimiento",
    cita: [C, DEF, GUIAS],
    dice: /cfdi|regimen|rfc/,
  },
  {
    familia: "reglas",
    pregunta: "¿Qué es la cinta bordada y cuándo se cobra?",
    herramienta: "buscar_conocimiento",
    cita: [C, DEF, GUIAS],
    dice: /cinta/,
  },
  {
    familia: "reglas",
    pregunta: "Tengo que ver el bordado generado antes de firmar o es opcional?",
    herramienta: "buscar_conocimiento",
    cita: [C, DEF, GUIAS],
    dice: /generar|generado/,
  },
  // Super Fast y temporada
  {
    familia: "temporada",
    pregunta: "¿Qué es el Super Fast y cuántas piezas aguanta al día?",
    herramienta: "buscar_conocimiento",
    cita: [C, DEF, GUIAS],
    dice: /fast/,
  },
  {
    familia: "temporada",
    pregunta: "¿Qué pasa con la fecha de entrega en temporada alta?",
    herramienta: "buscar_conocimiento",
    cita: [C, DEF, GUIAS],
    dice: /temporada/,
  },
  {
    familia: "temporada",
    pregunta: "Si es Super Fast, ¿para cuándo me lo entregan?",
    herramienta: "fecha_de_entrega",
    cita: ["ERP"],
    dice: /super fast: .*\d{2}\/\d{2}\/\d{4}/,
  },
  {
    familia: "temporada",
    pregunta: "¿Para cuándo estaría el pedido normal?",
    herramienta: "fecha_de_entrega",
    cita: ["ERP"],
    dice: /\d{2}\/\d{2}\/\d{4}/,
  },
  {
    familia: "temporada",
    pregunta: "¿Para cuándo me lo entregan si es urgente?",
    caido: true,
    herramienta: "fecha_de_entrega",
    respaldo: false,
    dice: /no contesto/,
  },
  // Existencia en vivo
  {
    familia: "existencia",
    pregunta: "¿Hay en otra tienda de la talla 0M?",
    herramienta: "existencia_en_tiendas",
    cita: ["ERP"],
    dice: /ejercito 7.*833 111 2233/,
  },
  {
    familia: "existencia",
    pregunta: "¿Cuántas quedan de esta prenda?",
    herramienta: "existencia_en_tiendas",
    cita: ["ERP"],
    dice: /madero 8/,
  },
  {
    familia: "existencia",
    pregunta: "¿En qué sucursal tienen existencia?",
    caido: true,
    herramienta: "existencia_en_tiendas",
    respaldo: false,
    dice: /no contesto/,
  },
  {
    familia: "existencia",
    pregunta: "Donde lo consigo en talla 0G?",
    herramienta: "existencia_en_tiendas",
    cita: ["ERP"],
    dice: /madero 5/,
  },
  // «¿Por qué no me deja levantar?»
  {
    familia: "no-deja",
    pregunta: "¿Por qué no me deja levantar el pedido?",
    herramienta: "alarmas_activas",
    cita: ["src/lib/reglas"],
    dice: /falta la firma.*tip/,
  },
  {
    familia: "no-deja",
    pregunta: "¿Qué me falta para terminar?",
    herramienta: "alarmas_activas",
    dice: /firma/,
  },
  {
    familia: "no-deja",
    pregunta: "No avanza, ¿qué es esa alarma roja?",
    herramienta: "alarmas_activas",
    dice: /no deja avanzar/,
  },
  {
    familia: "no-deja",
    pregunta: "¿Por qué no me deja levantar sin firma del cliente?",
    ctx: CTX_SIN_ALARMAS,
    herramienta: "buscar_conocimiento",
    cita: [C, DEF, GUIAS],
    dice: /firma/,
  },
  // ERP en vivo: historial, posiciones, pedidos
  {
    familia: "erp",
    pregunta: "¿Qué ha comprado este cliente antes?",
    herramienta: "historial_del_cliente",
    cita: ["ERP"],
    dice: /24 pzas en 3 pedidos/,
  },
  {
    familia: "erp",
    pregunta: "Quiere lo mismo de la vez pasada",
    ctx: CTX_SIN_CLIENTE,
    herramienta: "historial_del_cliente",
    respaldo: false,
    dice: /no hay cliente/,
  },
  {
    familia: "erp",
    pregunta: "¿Dónde se le puede bordar a esta prenda?",
    herramienta: "posiciones_validas",
    cita: ["ERP"],
    dice: /se puede bordar en/,
  },
  {
    familia: "erp",
    pregunta: "¿Cómo va el pedido PV-12345?",
    herramienta: "estado_de_pedido",
    cita: ["ERP"],
    dice: /en produccion.*super fast/,
  },
  {
    familia: "erp",
    pregunta: "¿Cómo va el pedido PV-99999?",
    herramienta: "estado_de_pedido",
    respaldo: false,
    dice: /no hay pedido/,
  },
  // Lo que no está en ninguna fuente: «no lo sé»
  {
    familia: "no-sabe",
    pregunta: "¿Cuál es la capital de Francia?",
    herramienta: "buscar_conocimiento",
    respaldo: false,
    dice: /no lo se/,
  },
  {
    familia: "no-sabe",
    pregunta: "¿Me pasas una receta de enchiladas verdes?",
    herramienta: "buscar_conocimiento",
    respaldo: false,
    dice: /no lo se/,
  },
];

/* ── Correr ──────────────────────────────────────────────────────────────── */

const sinAcentos = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const fallos: string[] = [];
const porFamilia = new Map<string, { total: number; ok: number }>();

for (const c of CASOS) {
  erpCaido = !!c.caido;
  const r = await contestarConRag(c.pregunta, c.ctx ?? CTX, dep);
  const texto = sinAcentos(r.texto);
  const motivos: string[] = [];
  if (r.herramienta !== c.herramienta)
    motivos.push(`usó ${r.herramienta}, esperaba ${c.herramienta}`);
  const respaldoEsperado = c.respaldo ?? true;
  if (r.respaldo !== respaldoEsperado)
    motivos.push(`respaldo ${r.respaldo}, esperaba ${respaldoEsperado}`);
  if (c.cita && !r.fuentes.some((f) => c.cita!.some((p) => f.startsWith(p)))) {
    motivos.push(`cita ${JSON.stringify(r.fuentes)}, esperaba ${c.cita.join(" | ")}`);
  }
  if (
    respaldoEsperado &&
    c.herramienta === "buscar_conocimiento" &&
    !/\[[^\]]+:\d+\]/.test(r.texto)
  ) {
    motivos.push("no cita archivo:línea en el texto");
  }
  if (c.dice && !c.dice.test(texto)) motivos.push(`no dice ${String(c.dice)}`);
  /* No inventar: sin respaldo no hay cifras de existencia ni fechas. */
  if (!respaldoEsperado) {
    const sinMotivo = texto.replace(sinAcentos(CAIDO), "");
    if (/\d{2}\/\d{2}\/\d{4}|\b\d+ (piezas|pzas)\b|disponible de/.test(sinMotivo)) {
      motivos.push("inventó un dato sin respaldo");
    }
  }
  const f = porFamilia.get(c.familia) ?? { total: 0, ok: 0 };
  f.total++;
  if (motivos.length === 0) f.ok++;
  else
    fallos.push(
      `[${c.familia}] «${c.pregunta}» → ${motivos.join("; ")}\n      ${r.texto.replace(/\n/g, " ⏎ ").slice(0, 220)}`,
    );
  porFamilia.set(c.familia, f);
  if (SONDEAR) {
    console.log(
      `\n· ${c.pregunta}\n  ${r.herramienta} ${JSON.stringify(r.fuentes)}\n  ${r.texto.replace(/\n/g, "\n  ")}`,
    );
  }
}

/* ── Frontera ────────────────────────────────────────────────────────────── */
const NUEVAS = [
  "buscar_conocimiento",
  "existencia_en_tiendas",
  "fecha_de_entrega",
  "historial_del_cliente",
  "posiciones_validas",
  "estado_de_pedido",
  "alarmas_activas",
  "ir_a_alarma",
];
const declaradas = HERRAMIENTAS.filter((h) => NUEVAS.includes(h.nombre));
const frontera = [
  declaradas.length === NUEVAS.length
    ? null
    : `faltan herramientas: ${NUEVAS.length - declaradas.length}`,
  declaradas.some((h) => h.escribe) ? "una herramienta nueva escribe" : null,
  declaradas.some((h) => h.riesgo !== "verde") ? "una herramienta nueva no es verde" : null,
  HERRAMIENTAS.some((h) => (PROHIBIDAS as readonly string[]).includes(h.nombre))
    ? "existe una herramienta prohibida"
    : null,
  HERRAMIENTAS.some((h) => h.nombre === "consultar_guia") ? "consultar_guia sigue suelta" : null,
  leerFuentes().huella === disco.huella
    ? null
    : "el índice está viejo: corre npm run reno:indice",
  llamadasErp.some((l) => /prendas (?!C-PRUEBA-1)/.test(l))
    ? "leyó el historial de otro cliente"
    : null,
].filter(Boolean);

console.log(
  `\nRENO · RAG agéntico (${embeber ? "híbrido: e5-small-es + BM25" : "léxico: BM25"} · ${indice.trozos.length} trozos · prenda ${SKU13})`,
);
console.log("=".repeat(70));
for (const [familia, f] of porFamilia) {
  console.log(
    `  ${familia.padEnd(12)} ${String(f.ok).padStart(3)}/${String(f.total).padEnd(3)} ${Math.round((f.ok / f.total) * 100)} %`,
  );
}
const ok = CASOS.length - fallos.length;
console.log("-".repeat(70));
console.log(`  TOTAL        ${ok}/${CASOS.length}  ${Math.round((ok / CASOS.length) * 100)} %`);
console.log(
  `\nFrontera: ${frontera.length === 0 ? "OK (8 herramientas nuevas, todas lectura/verde; ninguna prohibida)" : frontera.join("; ")}`,
);
if (fallos.length) {
  console.log("\nFallos");
  for (const f of fallos) console.log(`  · ${f}`);
}
process.exit(fallos.length > 0 || frontera.length > 0 ? 1 : 0);
