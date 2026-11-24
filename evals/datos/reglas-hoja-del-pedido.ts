import { ELECCION_INICIAL, calcularTotales, type Eleccion, type Partida } from "@/lib/calculo";
import { cargosDeDigitalizacion, conOrigenDeLaClave } from "@/lib/digitalizacion";
import { CLAVE_ARTE_DEL_CLIENTE } from "@/lib/logos-norte-url";
import { presentacionDeCobro } from "@/lib/presentacion-de-cobro";
import { cuadraElResumen, hojaDelPedido, importesDelResumen } from "@/lib/hoja-del-pedido";
import { sumar } from "@/lib/centavos";

/* La hoja del pedido (formato de la hoja digital de Antonio, 2026-10-19).
 *  1. Agrupa por producto (misma descripción) y cada partida es una variante.
 *  2. Las cifras son las de la nota de cobro: el resumen suma el subtotal del
 *     servidor y el total es el del servidor.
 *  3. Cada personalización trae su logotipo (clave, estado, imagen, hilos). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const OPC = {
  surtirParcial: false,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};

function partida(
  id: string,
  descripcion: string,
  color: string,
  tallas: [string, number, number][],
  elecciones: Record<string, Eleccion>,
): Partida {
  return {
    id,
    grupo: id,
    modelo: "PLCSTPCJ6316C",
    descripcion,
    color,
    genero: "",
    material: "",
    mangaBase: "",
    lista: "MENUDEO",
    mc: false,
    express: false,
    costoCintas: 0,
    renglones: tallas.map(([talla, cantidad, precio]) => ({
      sku: `SKU-${id}-${talla}`,
      talla,
      cantidad,
      precio,
      manga: "Original",
      recorte: false,
      elecciones,
    })),
  } as Partida;
}

const catalogo = (logo: string, nombre: string) =>
  conOrigenDeLaClave(undefined, {
    ...ELECCION_INICIAL,
    modo: "imagen",
    logo,
    logoNombre: nombre,
    arteDelCliente: false,
    tipo: "Bordado",
    tamano: "chico",
  });
const arte = conOrigenDeLaClave(undefined, {
  ...ELECCION_INICIAL,
  modo: "imagen",
  logo: CLAVE_ARTE_DEL_CLIENTE,
  logoNombre: "data:image/png;base64,AAAA",
  arteDelCliente: true,
  tipo: "Bordado",
  tamano: "mediano",
});
const texto: Eleccion = {
  ...ELECCION_INICIAL,
  modo: "texto",
  texto: { ...ELECCION_INICIAL.texto, texto: "Juan" },
};

const partidas = [
  partida(
    "p1",
    "POLO PIQUE",
    "MARINO",
    [
      ["CH", 2, 280],
      ["M", 3, 280],
    ],
    { U4: catalogo("LN25336", "ACME"), 98: arte },
  ),
  partida("p2", "POLO PIQUE", "ROJO", [["L", 4, 280]], { U4: catalogo("LN25336", "ACME") }),
  partida("p3", "CAMISA OXFORD", "BLANCO", [["XL", 1, 350]], { U4: texto }),
];
const totales = calcularTotales(partidas, OPC, "PRUEBAS");
const nota = presentacionDeCobro({
  partidas,
  opciones: OPC,
  totales,
  digitalizaciones: cargosDeDigitalizacion(partidas),
});
const { productos, resumen } = hojaDelPedido(partidas, nota);

comprobar("dos productos: polo (2 colores) y camisa", productos.length === 2);
comprobar(
  "la polo junta marino y rojo como variantes",
  productos[0]?.variantes.map((v) => v.color).join(",") === "Marino,Rojo",
);
comprobar("piezas del producto", productos[0]?.piezas === 9, String(productos[0]?.piezas));
comprobar(
  "tallas con su precio, cantidad y subtotal",
  JSON.stringify(
    productos[0]?.variantes[0]?.tallas.map((t) => [t.talla, t.cantidad, t.subtotal]),
  ) ===
    JSON.stringify([
      ["CH", 2, 560],
      ["M", 3, 840],
    ]),
);
const v1 = productos[0]!.variantes[0]!;
const logo = v1.personalizaciones.find((f) => f.logo?.clave === "LN25336");
comprobar(
  "el logotipo del catálogo trae clave e imagen",
  !!logo?.logo?.arteSrc?.includes("LN25336"),
);
const nuevo = v1.personalizaciones.find((f) => f.logo && f.logo.clave === null);
comprobar(
  "el arte del cliente es «Logotipo nuevo» con su data URL",
  !!nuevo &&
    nuevo.logo!.estado.startsWith("Logotipo nuevo") &&
    !!nuevo.logo!.arteSrc?.startsWith("data:"),
);
comprobar(
  "posición en palabras",
  !!logo?.posicion && !/^U4$/.test(logo.posicion),
  logo?.posicion ?? "",
);
const t = productos[1]!.variantes[0]!.personalizaciones[0];
comprobar("el texto es fila de texto", t?.tipo === "texto" && /Juan/.test(t.titulo));
comprobar(
  "total del producto = prendas + personalizaciones",
  Math.abs(productos[0]!.total - (productos[0]!.prendas + productos[0]!.personalizaciones)) < 0.01,
);
comprobar("el resumen suma el subtotal del servidor", cuadraElResumen(resumen));
comprobar("el total es el del servidor", resumen.total === totales.total);
comprobar("piezas totales", resumen.prendas.piezas === 10, String(resumen.prendas.piezas));
comprobar("logos y textos por separado", resumen.logos.piezas > 0 && resumen.textos.piezas === 1);
comprobar("cintas sin piezas inventadas", resumen.cintas.piezas === null);

/* 4. «Con IVA / Sin IVA» (2026-11-24): con IVA cada renglón va con IVA y los
 *    renglones suman EXACTO el total; sin IVA el resumen queda igual. */
const conIva = importesDelResumen(resumen, true);
const sumaCon = (r: typeof resumen) =>
  sumar(
    r.prendas.importe,
    r.personalizaciones,
    r.cargosDePrenda.importe,
    r.digitalizaciones.importe,
    ...r.otros.map((o) => o.importe),
  );
comprobar("sin IVA el resumen no cambia", importesDelResumen(resumen, false) === resumen);
comprobar(
  "con IVA los renglones suman el total",
  sumaCon(conIva) === resumen.total,
  `${sumaCon(conIva)} vs ${resumen.total}`,
);
comprobar(
  "con IVA las prendas llevan el 16 %",
  Math.abs(conIva.prendas.importe - resumen.prendas.importe * 1.16) <= 0.02,
  `${resumen.prendas.importe} → ${conIva.prendas.importe}`,
);
comprobar(
  "personalizaciones = logos + textos con IVA",
  conIva.personalizaciones === sumar(conIva.logos.importe, conIva.textos.importe),
);
comprobar(
  "subtotal, IVA y total no se tocan",
  conIva.subtotal === resumen.subtotal &&
    conIva.iva === resumen.iva &&
    conIva.total === resumen.total,
);
/* El caso de la captura del 24-nov: 1 digitalización $137.93 sin IVA → $160.00. */
const caso = importesDelResumen(
  {
    ...resumen,
    prendas: { piezas: 25, importe: 8383.5 },
    personalizaciones: 969.75,
    logos: { piezas: 25, importe: 969.75 },
    textos: { piezas: 0, importe: 0 },
    cintas: { piezas: null, importe: 0 },
    cargosDePrenda: { importe: 0 },
    digitalizaciones: { cantidad: 1, importe: 137.93, porConfirmar: 0 },
    otros: [],
    subtotal: 9491.18,
    iva: 1518.59,
    total: 11009.77,
  },
  true,
);
comprobar(
  "digitalización $137.93 sin IVA se ve $160.00 con IVA",
  caso.digitalizaciones.importe === 160,
  String(caso.digitalizaciones.importe),
);
comprobar("el caso del 24-nov suma $11,009.77", sumaCon(caso) === 11009.77, String(sumaCon(caso)));

/* PEDIDO FAST (vuelta 2, 24-nov, reproducido en producción): 1 polo con 1
 * logotipo y Fast → el total sube $40 con IVA y el desglose lo enseña en su
 * renglón «Pedido Fast · 1 logotipo», dentro de las personalizaciones. */
const conFast = [
  {
    ...partida("pf", "POLO PIQUE", "MARINO", [["M", 1, 280]], { U4: catalogo("LN25336", "ACME") }),
    express: true,
  },
];
const sinFastP = conFast.map((p) => ({ ...p, express: false }));
const resumenDe = (ps: Partida[]) =>
  hojaDelPedido(
    ps,
    presentacionDeCobro({
      partidas: ps,
      opciones: OPC,
      totales: calcularTotales(ps, OPC, "PRUEBAS"),
      digitalizaciones: cargosDeDigitalizacion(ps),
    }),
  ).resumen;
const rFast = resumenDe(conFast);
const rFastIva = importesDelResumen(rFast, true);
const sinFast = resumenDe(sinFastP);
comprobar(
  "Fast: su propio renglón con 1 logotipo y 0 digitalizaciones",
  rFast.fast?.logotipos === 1 && rFast.fast.digitalizaciones === 0,
  JSON.stringify(rFast.fast),
);
comprobar("Fast: ya no va escondido en «otros»", !rFast.otros.some((o) => /Fast/.test(o.texto)));
comprobar("Fast sin IVA $34.48", rFast.fast?.importe === 34.48, String(rFast.fast?.importe));
comprobar("Fast con IVA +$40.00", rFastIva.fast?.importe === 40, String(rFastIva.fast?.importe));
comprobar(
  "Fast: personalizaciones = logos + textos + Fast (con IVA)",
  rFastIva.personalizaciones ===
    sumar(rFastIva.logos.importe, rFastIva.textos.importe, rFastIva.fast!.importe),
);
comprobar("Fast: el resumen sin IVA cuadra con el subtotal", cuadraElResumen(rFast));
comprobar(
  "Fast: con IVA los renglones suman el total",
  sumaCon(rFastIva) === rFast.total,
  `${sumaCon(rFastIva)} vs ${rFast.total}`,
);
comprobar("sin Fast no hay renglón", sinFast.fast === null);
comprobar(
  /* ±1 centavo: el IVA se redondea sobre el subtotal (34.48 × 1.16 = 39.9968). */
  "con Fast el total sube $40.00 (±1 centavo del redondeo del IVA)",
  Math.abs(sumar(rFast.total, -sinFast.total) - 40) <= 0.01,
  String(sumar(rFast.total, -sinFast.total)),
);
/* Producción (v91): 2 logotipos + 1 digitalización con Fast = 112.06 sin IVA;
 * con IVA el renglón dice $130.00 (2 × $40 + $50), no $129.99, y los renglones
 * siguen sumando el total. */
const caso130 = importesDelResumen(
  {
    ...rFast,
    prendas: { piezas: 2, importe: 777.58 },
    personalizaciones: sumar(90, 112.06),
    logos: { piezas: 2, importe: 90 },
    textos: { piezas: 0, importe: 0 },
    cintas: { piezas: null, importe: 0 },
    cargosDePrenda: { importe: 0 },
    digitalizaciones: { cantidad: 1, importe: 137.93, porConfirmar: 0 },
    fast: { logotipos: 2, digitalizaciones: 1, importe: 112.06 },
    otros: [],
    subtotal: 1117.57,
    iva: 178.81,
    total: 1296.38,
  },
  true,
);
comprobar(
  "Fast 2 logotipos + 1 digitalización se ve $130.00",
  caso130.fast?.importe === 130,
  String(caso130.fast?.importe),
);
comprobar(
  "…y los renglones suman el total",
  sumaCon(caso130) === 1296.38,
  String(sumaCon(caso130)),
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo bien.");
process.exit(fallas ? 1 : 0);
