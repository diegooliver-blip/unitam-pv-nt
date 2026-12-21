import { readFileSync } from "node:fs";

/* C38 · «LO CAPTURADO NO SE PIERDE» (comentario 16, 2026-12-21).
 *
 *  1. Serializar y leer el borrador ×10 da SIEMPRE el mismo pedido (hash).
 *  2. La vista con puntada de «Así se va a bordar» sobrevive a la recarga.
 *  3. Un borrador y un pedido levantado escritos por la LÍNEA BASE
 *     (`fixture-linea-base-c16.json`, serializado antes de este cambio) abren
 *     idénticos.
 *  4. El lugar del camino del logotipo: campos opcionales, se toman una vez.
 *  5. El guardado DICE cómo quedó; lo de los estudios y las combinaciones va
 *     y vuelve en el borrador sin subir la versión.
 *   npx tsx evals/datos/reglas-lo-capturado-no-se-pierde.ts */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

let cuota = Number.POSITIVE_INFINITY;
const datos = new Map<string, string>();
const almacen = {
  getItem: (k: string) => datos.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (v.length > cuota) throw new Error("QuotaExceededError");
    datos.set(k, v);
  },
  removeItem: (k: string) => void datos.delete(k),
};
const sesion = new Map<string, string>();
const g = globalThis as Record<string, unknown>;
g.localStorage = almacen;
g.window = {
  sessionStorage: {
    getItem: (k: string) => sesion.get(k) ?? null,
    setItem: (k: string, v: string) => void sesion.set(k, v),
    removeItem: (k: string) => void sesion.delete(k),
  },
};
/* El registro de ANTES (sólo momento, modo y bloque) ya está en la pestaña
 * cuando se evalúa el módulo del lugar. */
sesion.set("unitam:lugar", JSON.stringify({ momento: "armar", modo: "nuevo", bloque: "bordado" }));

const {
  guardarBorrador,
  guardarBorradorConResultado,
  leerBorrador,
  partidasDeDisco,
  VERSION_BORRADOR,
} = await import("@/lib/borrador");
const { huellaCorta } = await import("@/lib/personalizacion/grupos-de-piezas");
const lugar = await import("@/lib/lugar-del-camino");

type Fixture = {
  partidas: unknown[];
  borradorEnDisco: string;
  levantadoEnDisco: { partidas: unknown; artes?: unknown };
};
const fixture = JSON.parse(
  readFileSync("evals/datos/fixture-linea-base-c16.json", "utf8"),
) as Fixture;
const hash = (x: unknown) => huellaCorta(JSON.stringify(x));
type B = Parameters<typeof guardarBorrador>[0];
const pedido = (partidas: unknown, extra: object = {}): B =>
  ({
    encabezado: { cliente: "CLIENTE DE PRUEBA" },
    opciones: { incluirLogo: true },
    partidas,
    entrega: { tipo: "TIENDA" },
    observaciones: "obs",
    pagos: [],
    ...extra,
  }) as unknown as B;

/* ── 3 · La línea base abre idéntica ─────────────────────────────────── */
comprobar("la versión del borrador NO subió (subirla descarta borradores)", VERSION_BORRADOR === 2);
const sinProceso = (x: unknown): unknown =>
  Array.isArray(x)
    ? x.map(sinProceso)
    : x && typeof x === "object"
      ? Object.fromEntries(
          Object.entries(x as object)
            .filter(([k]) => k !== "proceso")
            .map(([k, v]) => [k, sinProceso(v)]),
        )
      : x;
datos.set(
  "unitam:borrador",
  JSON.stringify({ ...JSON.parse(fixture.borradorEnDisco), en: Date.now() }),
);
const deLaBase = leerBorrador();
comprobar("el borrador de la línea base se lee", deLaBase !== null);
comprobar(
  "y sus partidas son las que la línea base guardó (grupos, hilos, arte)",
  JSON.stringify(deLaBase?.partidas) === JSON.stringify(sinProceso(fixture.partidas)),
);
comprobar(
  "sin campos nuevos inventados al leerlo",
  deLaBase?.estudios === undefined && deLaBase?.combinaciones === undefined,
);
const levantado = partidasDeDisco(
  fixture.levantadoEnDisco.partidas,
  fixture.levantadoEnDisco.artes,
);
comprobar(
  "el pedido levantado de la línea base abre idéntico",
  JSON.stringify(levantado) === JSON.stringify(fixture.partidas),
);
/* Y volver a guardarlo con el código de hoy no lo cambia. */
await guardarBorrador(pedido(deLaBase!.partidas));
comprobar(
  "guardado de nuevo y vuelto a leer: el mismo pedido",
  hash(leerBorrador()?.partidas) === hash(sinProceso(fixture.partidas)),
);

/* ── 1 y 2 · Ida y vuelta ×10, con la vista con puntada ───────────────── */
const vivo = structuredClone(fixture.partidas) as unknown[];
const estudios = {
  "recorte:abc": { x: 10, y: 20, w: 300, h: 200 },
  "medida:abc": { ancho: "8.5", alto: "4.2" },
};
const combinaciones = { L001: [{ id: "c1", nombre: "Marino", mapaHilos: { "1": "1900" } }] };
await guardarBorrador(pedido(vivo, { estudios, combinaciones }));
const primero = leerBorrador();
const h0 = hash([primero?.partidas, primero?.estudios, primero?.combinaciones]);
comprobar(
  "con «Así se va a bordar» la vista con puntada SÍ vuelve",
  JSON.stringify(primero?.partidas).includes("PUNTADA0"),
);
comprobar("y la primera vuelta ya es el pedido entero", hash(primero?.partidas) === hash(vivo));
let iguales = true;
let actual = primero!;
for (let i = 0; i < 10; i += 1) {
  await guardarBorrador(
    pedido(actual.partidas, { estudios: actual.estudios, combinaciones: actual.combinaciones }),
  );
  actual = leerBorrador()!;
  if (hash([actual.partidas, actual.estudios, actual.combinaciones]) !== h0) iguales = false;
}
comprobar("serializar y leer ×10: el hash no se mueve", iguales, h0);
comprobar(
  "lo de los estudios (recorte sin aplicar, medida escrita) va y vuelve",
  JSON.stringify(actual.estudios) === JSON.stringify(estudios),
);
comprobar(
  "las combinaciones de hilo van y vuelven",
  JSON.stringify(actual.combinaciones) === JSON.stringify(combinaciones),
);
/* Sin «bordar», el proceso sigue sin guardarse (pesa y no viaja). */
const sinBordar = JSON.parse(
  JSON.stringify(vivo).replaceAll('"imagenAlNt":"bordar"', '"imagenAlNt":"arte"'),
);
await guardarBorrador(pedido(sinBordar));
comprobar(
  "sin «Así se va a bordar» el proceso NO se guarda (como antes)",
  !JSON.stringify(leerBorrador()?.partidas).includes("PUNTADA0"),
);
comprobar("la firma no está en el borrador", !("firma" in (leerBorrador() as object)));

/* ── 5 · El guardado dice cómo quedó ──────────────────────────────────── */
comprobar(
  "un guardado normal contesta «guardado»",
  (await guardarBorradorConResultado(pedido(vivo))) === "guardado",
);
const FOTO = `data:image/png;base64,${"F".repeat(4000)}`;
const conFoto = JSON.parse(JSON.stringify(vivo)) as {
  renglones: { elecciones: Record<string, { arte?: Record<string, unknown> }> }[];
}[];
conFoto[0]!.renglones[0]!.elecciones.ESP!.arte!.recibidaDelCliente = FOTO;
cuota = 6000; // cabe el JSON chico, no la tabla de imágenes (sin IndexedDB)
comprobar(
  "si las imágenes no caben, lo dice («sin-imagenes») y el pedido sí queda",
  (await guardarBorradorConResultado(pedido(conFoto))) === "sin-imagenes" &&
    datos.has("unitam:borrador"),
);
cuota = 10;
comprobar(
  "si nada cabe contesta «fallo» y no deja un borrador viejo",
  (await guardarBorradorConResultado(pedido(vivo))) === "fallo" && !datos.has("unitam:borrador"),
);
cuota = Number.POSITIVE_INFINITY;
const fuente = readFileSync("src/lib/pedido-erp.tsx", "utf8");
comprobar(
  "el store expone estadoDeGuardado, guardarAhora y el borrador de los estudios",
  [
    "estadoDeGuardado,",
    "guardarAhora: guardarBorradorPendiente",
    "borradorDeEstudio,",
    "setBorradorDeEstudio,",
  ].every((t) => fuente.includes(t)),
);
comprobar(
  "«Deshacer» guarda también digitalizaciones y combinaciones",
  fuente.includes(
    "setRespaldo({ partidas, digitalizaciones, combinaciones, que, en: Date.now() })",
  ),
);
const borradorTs = readFileSync("src/lib/borrador.ts", "utf8");
comprobar(
  "el reintento sin la foto original existe en el guardado",
  /armarDisco\(b, sinRecibidaDelCliente\(b\.partidas\)\)/.test(borradorTs),
);

/* ── 4 · El lugar del camino ──────────────────────────────────────────── */
comprobar(
  "un lugar de antes (sin camino) se lee vacío",
  JSON.stringify(lugar.leerLugarDelCamino()) === "{}",
);
comprobar("y no entrega nada", lugar.tomarDelLugar("partidaId") === undefined);
lugar.anotarLugarDelCamino({ partidaId: "p1", posicion: "PIF", subpaso: "hilos", seccion: "que" });
const guardado = JSON.parse(sesion.get("unitam:lugar")!);
comprobar(
  "anotar el camino conserva momento, modo y bloque",
  guardado.momento === "armar" && guardado.modo === "nuevo" && guardado.bloque === "bordado",
);
comprobar(
  "y guarda prenda, posición, sub-paso y sección",
  guardado.partidaId === "p1" &&
    guardado.posicion === "PIF" &&
    guardado.subpaso === "hilos" &&
    guardado.seccion === "que",
);
comprobar(
  "en la misma carga NO se entrega (sólo retoma tras recargar)",
  lugar.tomarDelLugar("subpaso") === undefined,
);
lugar.olvidarLugarAlCargar(); // la página se recarga
comprobar("tras recargar, la prenda se entrega", lugar.tomarDelLugar("partidaId") === "p1");
comprobar("una sola vez", lugar.tomarDelLugar("partidaId") === undefined);
comprobar(
  "el estudio de OTRA prenda no recibe nada",
  JSON.stringify(lugar.tomarLugarDelEstudio("p2")) === "{}",
);
const est = lugar.tomarLugarDelEstudio("p1");
comprobar(
  "el de la misma prenda recibe posición, sub-paso y sección",
  est.posicion === "PIF" && est.subpaso === "hilos" && est.seccion === "que",
);
comprobar("una sola vez también", JSON.stringify(lugar.tomarLugarDelEstudio("p1")) === "{}");
sesion.set(
  "unitam:lugar",
  JSON.stringify({ momento: "armar", subpaso: "inventado", posicion: 7, seccion: "x" }),
);
comprobar(
  "un dato que no se entiende se ignora",
  JSON.stringify(lugar.leerLugarDelCamino()) === "{}",
);
lugar.anotarLugarDelCamino({ subpaso: undefined, posicion: "ESP" });
comprobar(
  "`undefined` borra el campo",
  JSON.parse(sesion.get("unitam:lugar")!).subpaso === undefined &&
    JSON.parse(sesion.get("unitam:lugar")!).posicion === "ESP",
);
sesion.clear();
lugar.anotarLugarDelCamino({ partidaId: "p1" });
comprobar("sin lugar del flujo no se crea un registro", !sesion.has("unitam:lugar"));
const ruta = readFileSync("src/routes/index.tsx", "utf8");
comprobar(
  "la ruta conserva el camino al reescribir el lugar",
  ruta.includes("leerLugarDelCamino()"),
);

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
