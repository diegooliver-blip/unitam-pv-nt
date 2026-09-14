import {
  cabeOtroEvento,
  cantidadDeEvento,
  columnasVisibles,
  columnaVisible,
  COLUMNAS_TOTALES,
  cupoDeEventos,
  entregaCompleta,
  entregadoPorSku,
  faltaLeyendaApartado,
  firmaDisponible,
  HAY_ALTA_DE_ENTREGAS_EN_EL_ERP,
  LEYENDA_APARTADO,
  motivoFirmaDeEntrega,
  motivoVerFirma,
  observacionesDeApartado,
  pedidoPorSku,
  piezasDeEntrega,
  piezasEntregadas,
  puedeVerFirma,
  resumenDeEntregas,
  saldoDeEntrega,
  TIPOS_DE_EVENTO,
  TOPE_EVENTOS,
  type EntregaParcial,
  type RenglonSurtido,
  type TipoEvento,
} from "@/lib/entrega-parcial";
import type { Partida, RenglonTalla } from "@/lib/calculo";

/* Entrega en exhibiciones, tope de 10 eventos, columnas, leyenda del apartado y
 * "Ver Firma" · EntregaPedidos del ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── Andamios ────────────────────────────────────────────────────────────── */

function renglon(sku: string, cantidad: number): RenglonTalla {
  return {
    sku,
    talla: "M",
    cantidad,
    precio: 0,
    manga: "Original",
    recorte: false,
    elecciones: {},
  } as RenglonTalla;
}

function partida(sku: string, cantidad: number, descripcion: string): Partida {
  return {
    id: sku,
    grupo: "",
    modelo: sku,
    descripcion,
    color: "",
    genero: "",
    material: "",
    mangaBase: "",
    lista: "",
    mc: false,
    renglones: [renglon(sku, cantidad)],
    express: false,
    costoCintas: 0,
  };
}

function entrega(id: string, fecha: string, prendas: [string, number][]): EntregaParcial {
  return {
    id,
    sucursal: "01",
    serie: "A",
    folio: "100",
    fecha,
    nombreRecibe: "Marisol",
    usuarioEntrego: "vendedora1",
    urlFirma: `https://firmas/${id}.png`,
    prendas: prendas.map(([sku, cantidad]) => ({ sku, cantidad, descripcion: `Prenda ${sku}` })),
  };
}

const PEDIDO_200 = [partida("CAM-BLA", 120, "Camisa blanca"), partida("PAN-AZU", 80, "Pantalón")];
const MARTES = entrega("e1", "2026-09-08", [["CAM-BLA", 60]]);
const VIERNES = entrega("e2", "2026-09-11", [
  ["CAM-BLA", 60],
  ["PAN-AZU", 20],
]);

/* ── 1. Un pedido se entrega en varias exhibiciones ──────────────────────── */

console.log("\nUn pedido de 200 uniformes no sale de una vez");
comprobar("una entrega suma sus prendas", piezasDeEntrega(VIERNES) === 80);
comprobar("dos entregas se acumulan", piezasEntregadas([MARTES, VIERNES]) === 140);
comprobar("sin entregas no ha salido nada", piezasEntregadas([]) === 0);

comprobar("lo pedido se cuenta por SKU", pedidoPorSku(PEDIDO_200)["CAM-BLA"] === 120);
comprobar(
  "lo entregado se suma entre exhibiciones",
  entregadoPorSku([MARTES, VIERNES])["CAM-BLA"] === 120,
);

const saldo = saldoDeEntrega(PEDIDO_200, [MARTES, VIERNES]);
const camisa = saldo.find((s) => s.sku === "CAM-BLA")!;
const pantalon = saldo.find((s) => s.sku === "PAN-AZU")!;
comprobar("la camisa ya salio completa", camisa.faltan === 0 && camisa.entregadas === 120);
comprobar("del pantalon faltan 60", pantalon.faltan === 60, `faltan ${pantalon.faltan}`);
comprobar(
  "nunca hay faltantes negativos",
  saldo.every((s) => s.faltan >= 0),
);
comprobar("el saldo trae la descripcion", camisa.descripcion === "Camisa blanca");

console.log("\nLo que se entrego de mas tambien se ve");
const DE_MAS = saldoDeEntrega(PEDIDO_200, [entrega("e9", "2026-09-12", [["CAM-BLA", 130]])]);
comprobar("sobran 10 camisas", DE_MAS.find((s) => s.sku === "CAM-BLA")!.sobran === 10);
const NO_PEDIDO = saldoDeEntrega(PEDIDO_200, [entrega("e8", "2026-09-12", [["GOR-ROJ", 5]])]);
comprobar(
  "un SKU entregado que no se pidio aparece",
  NO_PEDIDO.some((s) => s.sku === "GOR-ROJ" && s.sobran === 5),
);

console.log("\nEl pedido completo es el que no debe ninguna pieza");
const TODO = [MARTES, VIERNES, entrega("e3", "2026-09-15", [["PAN-AZU", 60]])];
comprobar("con todo entregado, completo", entregaCompleta(PEDIDO_200, TODO));
comprobar("a medias, no completo", !entregaCompleta(PEDIDO_200, [MARTES, VIERNES]));
comprobar("sin ninguna entrega, no completo", !entregaCompleta(PEDIDO_200, []));

console.log("\nEl resumen se lee sin descifrar");
comprobar(
  "sin entregas lo dice claro",
  resumenDeEntregas(PEDIDO_200, []) === "Todavía no sale nada de este pedido.",
);
const R_PARCIAL = resumenDeEntregas(PEDIDO_200, [MARTES, VIERNES]);
comprobar("a medias nombra las piezas que faltan", R_PARCIAL.includes("Faltan 60 piezas"));
comprobar("y cuenta las salidas", R_PARCIAL.includes("2 salidas"));
comprobar(
  "completo dice que no queda nada",
  resumenDeEntregas(PEDIDO_200, TODO).includes("No queda nada pendiente"),
);
comprobar(
  "una sola salida se dice en singular",
  resumenDeEntregas(PEDIDO_200, [MARTES]).includes("en una salida"),
);

console.log("\nBrecha declarada: el ERP no da de alta entregas, solo las consulta");
comprobar("queda declarado en codigo", HAY_ALTA_DE_ENTREGAS_EN_EL_ERP === false);

/* ── 2. El tope de 10 eventos de cada tipo ───────────────────────────────── */

console.log("\nEl tope de 10 es del ERP, no del negocio: 4 tipos x 10");
comprobar("son cuatro tipos", TIPOS_DE_EVENTO.length === 4);
comprobar("el tope es 10", TOPE_EVENTOS === 10);
comprobar("cuarenta columnas reservadas", COLUMNAS_TOTALES === 40);

for (const tipo of TIPOS_DE_EVENTO) {
  comprobar(`${tipo}: con 0 registrados caben 10`, cupoDeEventos(tipo, 0).quedan === 10);
  comprobar(`${tipo}: con 10 ya no cabe otro`, !cabeOtroEvento(tipo, 10));
}

console.log("\nLos bordes exactos: 9, 10 y 11");
const NUEVE = cupoDeEventos("PARCIAL", 9);
comprobar("con 9 registrados queda 1", NUEVE.quedan === 1);
comprobar("con 9 todavia cabe otro", NUEVE.cabeUnoMas);
comprobar("con 9 se avisa que es el ultimo", NUEVE.aviso.includes("último registro"));

const OCHO = cupoDeEventos("PARCIAL", 8);
comprobar("con 8 quedan 2", OCHO.quedan === 2);
comprobar("con 8 no se avisa nada", OCHO.aviso === "");

const DIEZ = cupoDeEventos("PARCIAL", 10);
comprobar("con 10 no quedan huecos", DIEZ.quedan === 0);
comprobar("con 10 ya no cabe otro", !DIEZ.cabeUnoMas);
comprobar("con 10 se dice que el siguiente no queda", DIEZ.aviso.includes("no queda"));
comprobar("y se dice que hacer", DIEZ.aviso.includes("levanta uno nuevo"));

const ONCE = cupoDeEventos("PARCIAL", 11);
comprobar("con 11 sigue sin caber", !ONCE.cabeUnoMas && ONCE.quedan === 0);
comprobar("con 11 tambien avisa", ONCE.aviso !== "");

comprobar("un negativo se trata como cero", cupoDeEventos("RECEPCION", -3).quedan === 10);
comprobar(
  "el aviso nombra el tipo de evento",
  cupoDeEventos("ENTREGA_CLIENTE", 10).aviso.includes("entrega al cliente"),
);

/* ── 3. Columnas: se muestran las que tienen algo, se ocultan las demas ──── */

function renglonSurtido(
  sku: string,
  cantidad: number,
  eventos: Partial<Record<TipoEvento, number[]>>,
): RenglonSurtido {
  return { sku, descripcion: `Prenda ${sku}`, cantidad, eventos };
}

const SIN_NADA = [renglonSurtido("CAM-BLA", 120, {})];
const DOS_PARCIALES = [
  renglonSurtido("CAM-BLA", 120, { PARCIAL: [60, 60], ENTREGA_CLIENTE: [120] }),
  renglonSurtido("PAN-AZU", 80, { PARCIAL: [0, 0] }),
];

console.log("\nLa pantalla nunca ensena casillas de entregas vacias");
comprobar("sin eventos no se muestra ninguna columna", columnasVisibles(SIN_NADA).length === 0);
comprobar("sin renglones tampoco", columnasVisibles([]).length === 0);
comprobar("se ocultan las 40", columnasVisibles(SIN_NADA).length === 0);

const VISIBLES = columnasVisibles(DOS_PARCIALES);
comprobar(
  "con dos parciales y una entrega se muestran 3 columnas",
  VISIBLES.length === 3,
  VISIBLES.map((c) => c.columna).join(","),
);
comprobar(
  "y en el orden del ERP: Parc1, Parc2, EntC1",
  VISIBLES.map((c) => c.columna).join(",") === "Parc1,Parc2,EntC1",
);
comprobar("Parc3 se oculta", !columnaVisible(DOS_PARCIALES, "PARCIAL", 3));
comprobar("Parc1 se muestra", columnaVisible(DOS_PARCIALES, "PARCIAL", 1));
comprobar("ninguna recepcion se muestra", !columnaVisible(DOS_PARCIALES, "RECEPCION", 1));

console.log("\nUn cero no enciende la columna; un numero distinto de cero si");
comprobar(
  "solo ceros no la enciende",
  !columnaVisible([renglonSurtido("X", 1, { PARCIAL: [0, 0, 0] })], "PARCIAL", 2),
);
comprobar(
  "basta un renglon con cantidad",
  columnaVisible(
    [renglonSurtido("X", 1, { PARCIAL: [0, 0] }), renglonSurtido("Y", 1, { PARCIAL: [0, 7] })],
    "PARCIAL",
    2,
  ),
);
comprobar(
  "un negativo tambien la enciende, como en el ERP",
  columnaVisible([renglonSurtido("X", 1, { RECEPCION: [-4] })], "RECEPCION", 1),
);

console.log("\nLos bordes de la columna: 9, 10 y 11");
const HASTA_ONCE = [renglonSurtido("X", 11, { PARCIAL: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] })];
comprobar("la 9 se muestra", columnaVisible(HASTA_ONCE, "PARCIAL", 9));
comprobar("la 10 se muestra", columnaVisible(HASTA_ONCE, "PARCIAL", 10));
comprobar("la 11 no existe, no se muestra", !columnaVisible(HASTA_ONCE, "PARCIAL", 11));
comprobar("la 0 tampoco", !columnaVisible(HASTA_ONCE, "PARCIAL", 0));
comprobar(
  "aunque haya 11 capturados solo se ven 10 columnas",
  columnasVisibles(HASTA_ONCE).length === 10,
);
comprobar("el evento 11 no se lee", cantidadDeEvento(HASTA_ONCE[0], "PARCIAL", 11) === 0);
comprobar("el evento 10 si se lee", cantidadDeEvento(HASTA_ONCE[0], "PARCIAL", 10) === 1);

const TODAS = [
  renglonSurtido("X", 1, {
    PARCIAL: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    RECEPCION: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    ENTREGA_VENDEDORA: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    ENTREGA_CLIENTE: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  }),
];
comprobar("con todo lleno se ven las 40", columnasVisibles(TODAS).length === COLUMNAS_TOTALES);
comprobar(
  "la etiqueta se lee en castellano",
  columnasVisibles(TODAS)[0].etiqueta === "surtido parcial 1",
);

/* ── 4. La leyenda del pedido apartado ───────────────────────────────────── */

console.log("\nEl apartado nunca se imprime sin su leyenda");
comprobar(
  "la leyenda exige el comprobante firmado",
  LEYENDA_APARTADO.includes("Es obligatorio presentar este comprobante"),
);
comprobar("y pide firmar de conformidad", LEYENDA_APARTADO.includes("firmar de conformidad"));
comprobar("vacio devuelve la leyenda", observacionesDeApartado("") === LEYENDA_APARTADO);
comprobar("solo espacios tambien", observacionesDeApartado("   \n  ") === LEYENDA_APARTADO);
comprobar(
  "lo que escribio la vendedora se respeta",
  observacionesDeApartado("Entregar al gerente") === "Entregar al gerente",
);
comprobar("con texto propio no falta leyenda", !faltaLeyendaApartado(""));
comprobar(
  "si lo borro y escribio otra cosa, se avisa",
  faltaLeyendaApartado("Entregar al gerente"),
);
comprobar("con la leyenda puesta no se avisa", !faltaLeyendaApartado(LEYENDA_APARTADO));

/* ── 5. "Ver Firma" solo cuando hay al menos una entrega ─────────────────── */

console.log("\nVer Firma arranca apagado y se enciende con la primera entrega");
comprobar("sin entregas, apagado", !puedeVerFirma([]));
comprobar("con una entrega, encendido", puedeVerFirma([MARTES]));
comprobar("con varias, encendido", puedeVerFirma([MARTES, VIERNES]));
comprobar(
  "apagado dice por que",
  motivoVerFirma([]).includes("no hay firma que mostrar"),
  motivoVerFirma([]),
);
comprobar("encendido no dice nada", motivoVerFirma([MARTES]) === "");

console.log("\nUna entrega sin imagen de firma se dice, no se finge");
const SIN_FIRMA: EntregaParcial = { ...MARTES, urlFirma: "" };
comprobar("con URL, hay firma", firmaDisponible(MARTES));
comprobar("sin URL, no hay firma", !firmaDisponible(SIN_FIRMA));
comprobar("solo espacios tampoco es firma", !firmaDisponible({ ...MARTES, urlFirma: "  " }));
comprobar("con firma no se avisa nada", motivoFirmaDeEntrega(MARTES) === "");
comprobar(
  "sin firma se avisa y se prohibe volver a pedirla",
  motivoFirmaDeEntrega(SIN_FIRMA).includes("No se la vuelvas a pedir"),
);
comprobar(
  "el aviso nombra la fecha de la entrega",
  motivoFirmaDeEntrega(SIN_FIRMA).includes("2026-09-08"),
);
comprobar(
  "el boton sigue encendido aunque falte la imagen: son dos cosas distintas",
  puedeVerFirma([SIN_FIRMA]) && !firmaDisponible(SIN_FIRMA),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
