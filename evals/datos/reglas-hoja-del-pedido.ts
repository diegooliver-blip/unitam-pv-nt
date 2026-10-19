import { ELECCION_INICIAL, calcularTotales, type Eleccion, type Partida } from "@/lib/calculo";
import { cargosDeDigitalizacion, conOrigenDeLaClave } from "@/lib/digitalizacion";
import { CLAVE_ARTE_DEL_CLIENTE } from "@/lib/logos-norte-url";
import { presentacionDeCobro } from "@/lib/presentacion-de-cobro";
import { cuadraElResumen, hojaDelPedido } from "@/lib/hoja-del-pedido";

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

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo bien.");
process.exit(fallas ? 1 : 0);
