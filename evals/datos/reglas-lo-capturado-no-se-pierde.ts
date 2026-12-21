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
    "export function useEstadoDeGuardado()",
    "clavesDeEstudio,",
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


/* ── C16 pantalla: la barra de pasos, salir con algo a medias, la ficha ── */
const pasos = await import("@/lib/pasos-del-logo");
const nada = { arte: false, recorte: false, hilos: false, colocado: false, generado: false };
const b0 = pasos.estadoDeLosPasos("subir", nada);
comprobar(
  "la barra es Subir · Recortar · Hilos · Bordado · Listo",
  b0.map((x) => x.rotulo).join(" · ") === "Subir · Recortar · Hilos · Bordado · Listo",
);
comprobar(
  "sin arte sólo «Subir» se toca, y es el actual",
  b0[0]!.estado === "actual" && b0.filter((x) => x.tocable).length === 1,
);
const b1 = pasos.estadoDeLosPasos("hilos", { ...nada, arte: true, recorte: true });
comprobar(
  "con arte: un actual, lo hecho sale del pedido y todo se toca",
  b1.map((x) => x.estado).join(",") === "hecho,hecho,actual,pendiente,pendiente" &&
    b1.every((x) => x.tocable),
);
comprobar(
  "nunca hay dos pasos actuales",
  pasos.PASOS_DEL_LOGO.every(
    (p) =>
      pasos
        .estadoDeLosPasos(p, { arte: true, recorte: true, hilos: true, colocado: true, generado: true })
        .filter((x) => x.estado === "actual").length === 1,
  ),
);
const en = { subpaso: "logotipo", vista: "editor", enHilos: false, recortando: false, hayArte: true } as const;
comprobar(
  "el paso actual sale de la pantalla: recorte > hilos > estudio > arte",
  pasos.pasoActualDelLogo({ ...en, hayArte: false }) === "subir" &&
    pasos.pasoActualDelLogo(en) === "recortar" &&
    pasos.pasoActualDelLogo({ ...en, enHilos: true }) === "hilos" &&
    pasos.pasoActualDelLogo({ ...en, enHilos: true, recortando: true }) === "recortar" &&
    pasos.pasoActualDelLogo({ ...en, subpaso: "tamano" }) === "bordado" &&
    pasos.pasoActualDelLogo({ ...en, vista: "modelado" }) === "listo",
);
comprobar(
  "«Continuar» va al siguiente y en «Listo» no hay siguiente",
  pasos.siguientePaso("subir") === "recortar" &&
    pasos.siguientePaso("bordado") === "listo" &&
    pasos.siguientePaso("listo") === null,
);
comprobar(
  "salir pregunta sólo con un recorte o una medida a medias",
  !pasos.preguntaAlSalir([]) &&
    !pasos.preguntaAlSalir(["otra:cosa"]) &&
    pasos.preguntaAlSalir(["recorte:abc"]) &&
    pasos.preguntaAlSalir(["otra:cosa", "medida:abc"]),
);
comprobar(
  "la hoja dice qué quedó a medias",
  pasos.detalleDeLoAMedias(["recorte:a"]).includes("un recorte sin aplicar") &&
    pasos.detalleDeLoAMedias(["medida:a"]).includes("una medida escrita sin confirmar") &&
    pasos.detalleDeLoAMedias(["recorte:a", "medida:b"]).includes("y una medida"),
);
const atendidos: string[] = [];
const quitarOyente = pasos.alPedirPaso((p) => (atendidos.push(p), p === "hilos"));
pasos.pedirPaso("hilos", 1000);
quitarOyente();
pasos.pedirPaso("recortar", 1000);
const tarde: string[] = [];
pasos.alPedirPaso((p) => (tarde.push(p), true), 1500)();
pasos.alPedirPaso((p) => (tarde.push(p), true), 1600)();
pasos.pedirPaso("recortar", 1000);
pasos.alPedirPaso((p) => (tarde.push(p), true), 9000)();
comprobar(
  "el paso pedido sin quien lo atienda espera al estudio que se monta, una vez y pronto",
  atendidos.join() === "hilos" && tarde.join() === "recortar",
);
pasos.marcarRecorteAbierto(true);
const abierto = pasos.hayRecorteAbierto();
pasos.marcarRecorteAbierto(false);
pasos.marcarRecorteAbierto(false);
comprobar("el recorte avisa si está abierto", abierto && !pasos.hayRecorteAbierto());

sesion.set("unitam:lugar", JSON.stringify({ momento: "armar" }));
lugar.anotarLugarDelCamino({ partidaId: "p1", logoAbierto: "hilos", logoEn: "PIF" });
lugar.olvidarLugarAlCargar();
comprobar(
  "los hilos abiertos de un logotipo se retoman sólo en ESE logotipo, una vez",
  lugar.tomarEstudioDelLogo("ESP") === undefined &&
    lugar.tomarEstudioDelLogo("PIF") === "hilos" &&
    lugar.tomarEstudioDelLogo("PIF") === undefined,
);
lugar.olvidarLugarAlCargar();
comprobar(
  "y no se cuelan en lo que recibe el Editor",
  !("logoAbierto" in lugar.tomarLugarDelEstudio("p1")),
);

const ficha = await import("@/components/flujo/ficha-del-pedido");
ficha.olvidarDecisionesEnMemoria();
ficha.recordarEleccionDelArte("p1", "PIF", { cual: "vector" } as never);
ficha.recordarArteVectorial("p1", "PIF", { svg: "<svg/>", anchoMm: 80 } as never);
ficha.recordarSalidaDelPortal("p2", "ESP", { svg: "<svg/>", anchoMm: 1, altoMm: 2 } as never);
const antesDeRecargar = JSON.stringify([
  ficha.decisionesDe("p1", "PIF"),
  ficha.decisionesDe("p2", "ESP"),
]);
const enDisco = structuredClone(ficha.decisionesAGuardar());
ficha.olvidarDecisionesEnMemoria();
comprobar(
  "la ficha: lo decidido vuelve idéntico tras recargar",
  ficha.restaurarDecisiones(enDisco) === 2 &&
    JSON.stringify([ficha.decisionesDe("p1", "PIF"), ficha.decisionesDe("p2", "ESP")]) ===
      antesDeRecargar,
);
ficha.recordarEleccionDelArte("p1", "PIF", { cual: "png" } as never);
comprobar(
  "la ficha: lo decidido en esta carga manda sobre el disco, y la basura se ignora",
  ficha.restaurarDecisiones(enDisco) === 0 &&
    ficha.restaurarDecisiones("x") === 0 &&
    ficha.restaurarDecisiones([["solo"], [1, {}], ["k", null]]) === 0 &&
    JSON.stringify(ficha.decisionesDe("p1", "PIF").eleccion) === '{"cual":"png"}',
);
const fichaTs = readFileSync("src/components/flujo/ficha-del-pedido.ts", "utf8");
comprobar(
  "la ficha no toca el borrador ni su versión",
  !fichaTs.includes("VERSION_BORRADOR") && !fichaTs.includes("localStorage"),
);
const paso3 = readFileSync("src/components/flujo/Paso3Bordado.tsx", "utf8");
comprobar(
  "«Guardar cambios» está en el bordado, el arreglo y el recorte; la barra, en el paso",
  paso3.includes("<GuardarCambios />") &&
    paso3.includes("<PasosDelLogo") &&
    readFileSync("src/components/flujo/paso3/ArregloDelLogotipo.tsx", "utf8").includes("<GuardarCambios") &&
    readFileSync("src/components/flujo/paso3/RecorteDelLogotipo.tsx", "utf8").includes("<GuardarCambios"),
);
comprobar(
  "«Continuar» guarda antes de pasar al siguiente",
  /await guardarAhora\(\);\s+irAlPasoDelLogo\(siguiente\)/.test(paso3),
);
comprobar(
  "«Reiniciar asignación al cambiar de prenda» sigue en su sitio",
  paso3.includes("if (reiniciar) reiniciarAsignacion(p);"),
);

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
