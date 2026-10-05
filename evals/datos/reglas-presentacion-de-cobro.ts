import { ELECCION_INICIAL, calcularTotales, type Eleccion, type Partida } from "@/lib/calculo";
import { cargosDeDigitalizacion, conOrigenDeLaClave } from "@/lib/digitalizacion";
import { CLAVE_ARTE_DEL_CLIENTE } from "@/lib/logos-norte-url";
import { formatoMXN } from "@/lib/datos-reales";
import {
  CLAVE_CRUDA,
  TITULO_DIGITALIZACION,
  detalleDeBordado,
  presentacionDeCobro,
  sumarLineas,
  textosDelCliente,
} from "@/lib/presentacion-de-cobro";

/* La nota de cobro que lee el cliente (cierre y PDF).
 *  1. Lo que enseña suma el subtotal del servidor, y el total es el del servidor.
 *  2. El texto del cliente no lleva claves crudas del ERP.
 *  3. Cada bordado dice precio c/u × piezas = importe; cada digitalización
 *     dice si se cobra una vez o si ya está digitalizada. */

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

const catalogo = (logo: string, nombre: string, tipo: string, tamano: Eleccion["tamano"]) =>
  conOrigenDeLaClave(undefined, {
    ...ELECCION_INICIAL,
    modo: "imagen",
    logo,
    logoNombre: nombre,
    arteDelCliente: false,
    tipo,
    tamano,
  });
const cambiada = (e: Eleccion, tipo: string) => conOrigenDeLaClave(e, { ...e, tipo });
const arte = (tipo: string, tamano: Eleccion["tamano"]) =>
  conOrigenDeLaClave(undefined, {
    ...ELECCION_INICIAL,
    modo: "imagen",
    logo: CLAVE_ARTE_DEL_CLIENTE,
    logoNombre: "data:image/png;base64,AAAA",
    arteDelCliente: true,
    tipo,
    tamano,
  });

/* 2 prendas, 3 bordados, 2 digitalizaciones que se cobran + 1 ya digitalizada. */
const acme = catalogo("LN25336", "ACME", "Bordado", "chico");
const partidas = [
  partida(
    "p1",
    "CAMISA OXFORD MANGA LARGA",
    "BLANCO",
    [
      ["CH", 2, 350],
      ["M", 3, 350],
    ],
    { U4: cambiada(acme, "Bordado dry action"), 98: arte("Bordado", "mediano") },
  ),
  partida(
    "p2",
    "POLO PIQUE",
    "MARINO",
    [
      ["M", 2, 280],
      ["2XL", 1, 310],
    ],
    { U4: catalogo("LN25337", "Hospital Norte", "Bordado", "chico") },
  ),
];

const totales = calcularTotales(partidas, OPC, "TAMPICO");
const digi = cargosDeDigitalizacion(partidas);
const nota = presentacionDeCobro({
  partidas,
  opciones: OPC,
  totales,
  digitalizaciones: digi,
  anticipo: 1000,
});

comprobar(
  "la suma de los renglones mostrados = subtotal del servidor",
  Math.abs(sumarLineas(nota.prendas, nota.digitalizaciones) - totales.subtotal) < 0.005,
  `${sumarLineas(nota.prendas, nota.digitalizaciones)} vs ${totales.subtotal}`,
);
comprobar("sin «otros cargos» de relleno cuando todo tiene renglón", nota.otros.length === 0);
comprobar(
  "subtotal, IVA y total son los del servidor",
  nota.subtotal === totales.subtotal && nota.iva === totales.iva && nota.total === totales.total,
);
comprobar(
  "el IVA se rotula con la tasa de la sucursal",
  nota.etiquetaIva === `IVA ${(totales.tasaIva * 100).toFixed(0)} %`,
);
comprobar(
  "anticipo y saldo",
  nota.anticipo?.monto === 1000 && Math.abs(nota.anticipo.saldo - (totales.total - 1000)) < 0.005,
);

const crudas = textosDelCliente(nota).filter((t) => CLAVE_CRUDA.test(t));
comprobar("ninguna clave cruda en el texto del cliente", crudas.length === 0, crudas.join(" | "));

const bordados = nota.prendas.flatMap((p) => p.bordados);
comprobar(
  "3 bordados (tallas agrupadas por posición y logo)",
  bordados.length === 3,
  String(bordados.length),
);
comprobar(
  "cada bordado: c/u × piezas = importe",
  bordados.every((b) => Math.abs(b.unitario * b.piezas - b.importe) < 0.005),
);
comprobar("un bordado suma las piezas de todas sus tallas", bordados[0]?.piezas === 5);
comprobar(
  "bordados del motor = subtotal de bordados del servidor",
  Math.abs(bordados.reduce((a, b) => a + b.importe, 0) - totales.subtotalBordados) < 0.005,
);
comprobar(
  "la prenda con precios distintos por talla no inventa un unitario",
  nota.prendas[1]?.unitario === null,
);

const cobra = nota.digitalizaciones.filter((d) => d.estado === "cobro");
const ya = nota.digitalizaciones.filter((d) => d.estado === "ya-digitalizado");
comprobar("2 digitalizaciones que se cobran", cobra.length === 2, String(cobra.length));
comprobar(
  "la que ya existe se dice «ya digitalizado, sin costo»",
  ya.length === 1 && ya[0]!.nota.includes("sin costo") && ya[0]!.importe === 0,
);
comprobar(
  "la digitalización cobrada dice que se paga una sola vez",
  cobra.every((d) => d.nota.includes("una sola vez")),
);

/* Con cintas cobradas (sin renglón propio), la diferencia entra como «otros»
 * y la nota sigue cuadrando. */
const conCinta = partidas.map((p) => ({ ...p, costoCintas: 55 }));
const tc = calcularTotales(conCinta, { ...OPC, incluirCinta: true }, "TAMPICO");
const nc = presentacionDeCobro({
  partidas: conCinta,
  opciones: OPC,
  totales: tc,
  digitalizaciones: digi,
});
comprobar(
  "lo que no tiene renglón entra como «otros» y la nota cuadra",
  nc.otros.length === 1 &&
    Math.abs(sumarLineas(nc.prendas, nc.digitalizaciones) + nc.otros[0]!.importe - tc.subtotal) <
      0.005,
);

/* El ejemplo, como lo lee el cliente. */
console.log("\n  ── Nota de cobro (ejemplo) ──");
for (const p of nota.prendas) {
  console.log(
    `  ${p.titulo} · ${p.tallas} · ${p.piezas} pzas${p.unitario != null ? ` · ${formatoMXN(p.unitario)} c/u` : ""} — ${formatoMXN(p.subtotal)}`,
  );
  for (const b of p.bordados)
    console.log(`      ${b.texto} — ${detalleDeBordado(b, formatoMXN)} = ${formatoMXN(b.importe)}`);
}
console.log(`  ${TITULO_DIGITALIZACION}`);
for (const d of nota.digitalizaciones)
  console.log(
    `      ${d.texto} — ${d.nota} — ${d.importe ? `${formatoMXN(d.importe)} + IVA` : "$0.00"}`,
  );
console.log(
  `  Subtotal ${formatoMXN(nota.subtotal)} · ${nota.etiquetaIva} ${formatoMXN(nota.iva)} · Total ${formatoMXN(nota.total)}`,
);
if (nota.anticipo)
  console.log(
    `  Anticipo ${formatoMXN(nota.anticipo.monto)} · Saldo ${formatoMXN(nota.anticipo.saldo)}`,
  );

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
if (fallas > 0) process.exit(1);
