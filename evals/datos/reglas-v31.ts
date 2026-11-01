import { buscarLogos, LOGOS_NORTE } from "@/server/logotipos/indice.server";
import {
  digitalizacionesDe,
  faltanDigitalizaciones,
  motivoDigitalizacion,
} from "@/lib/digitalizacion";
import { anticipoDe, UMBRAL_ANTICIPO_MXN } from "@/lib/anticipo";
import { serviciosDe, type Partida, type RenglonTalla } from "@/lib/calculo";
import { cargoDigitalizacionConIva, TEXTO_INICIAL } from "@/lib/bordado";
import { ivaDeSucursal, SUCURSALES } from "@/lib/datos-reales";

const SUCURSAL_16 = SUCURSALES.find((x) => ivaDeSucursal(x.clave) === 0.16)!.clave;

/* Pruebas de las reglas que v31 volvió código.
 *
 * Corren contra los datos REALES (26 859 logotipos del índice de Sucursal
 * Norte), no contra fixtures: una regla que solo pasa con datos de juguete no
 * prueba nada.
 *
 *   npm run datos:probar
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── R14 · búsqueda tolerante ──────────────────────────────────────────
 * El caso real que falló en proceso-02: la colaboradora escribió
 * "mantenimiento" y el sistema del ERP cargaba de más; solo funcionó con el
 * nombre completo. */
console.log("\nR14 · búsqueda tolerante de logotipo");
const sinAcentos = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const objetivo = LOGOS_NORTE.find(
  (f) =>
    /* Solo la descripción: el nombre del cliente ya no es campo de búsqueda. */
    sinAcentos(f[1]).includes("mantenimiento") && sinAcentos(f[1]).includes("montaje"),
);
comprobar("el índice real trae el logotipo del caso documentado", Boolean(objetivo), objetivo?.[1]);
if (objetivo) {
  for (const q of [
    "mantenimiento",
    "MANTENIMIENTO",
    "Mantenimiento y",
    "montaje",
    "MANTENIMIENTO   MONTAJE",
  ]) {
    const r = buscarLogos(q, 200);
    comprobar(
      `"${q}" encuentra ${objetivo[0]}`,
      r.some((f) => f[0] === objetivo[0]),
      `${r.length} resultados`,
    );
  }
}
comprobar("una consulta de una letra no devuelve nada", buscarLogos("a", 10).length === 0);

/* ── R24 y R25 · digitalización ────────────────────────────────────────── */
console.log("\nR24 y R25 · digitalización");

const renglon = (talla: string, logo: string, tamano: "chico" | "grande"): RenglonTalla => ({
  sku: `SKU-${talla}`,
  talla,
  cantidad: 2,
  precio: 100,
  manga: "Original",
  recorte: false,
  elecciones: {
    "Pecho izquierdo": {
      modo: "imagen",
      logo,
      logoNombre: logo,
      arteDelCliente: true,
      tamano,
      tipo: "Bordado",
      texto: TEXTO_INICIAL,
      generado: true,
    },
  },
});

const partida = (id: string, r: RenglonTalla[]): Partida => ({
  id,
  grupo: "G",
  modelo: "M",
  descripcion: "D",
  color: "BLANCO",
  genero: "CABALLERO",
  material: "",
  mangaBase: "Corta",
  lista: "MENUDEO",
  mc: false,
  renglones: r,
  express: false,
  costoCintas: 0,
});

// El mismo logo, mismo tamaño, en cinco prendas repartidas en tres partidas.
const mismoLogo = [
  partida("p1", [renglon("CH", "LOGO-A", "chico"), renglon("M", "LOGO-A", "chico")]),
  partida("p2", [renglon("G", "LOGO-A", "chico")]),
  partida("p3", [renglon("XL", "LOGO-A", "chico"), renglon("2XL", "LOGO-A", "chico")]),
];
const unaSola = digitalizacionesDe(mismoLogo);
comprobar(
  "R25 · el mismo logo al mismo tamaño en 5 prendas es UNA digitalización",
  unaSola.length === 1,
  `salieron ${unaSola.length}`,
);
/* Desde v40 (23942f310, motor de cobro de digitalización) «prendas» cuenta
 * prendas × posición, no tallas: la misma posición en otra talla de la misma
 * prenda no es otro lugar (digitalizacion.ts, cargosDeDigitalizacion). Las
 * cinco tallas de arriba viven en TRES partidas, así que son tres prendas;
 * reglas-digitalizacion-v40.ts fija lo mismo (5 prendas × 4 tallas → 5). */
comprobar(
  "y se sabe cuántas prendas la comparten (una por partida, no por talla)",
  unaSola[0]?.prendas === 3,
  `${unaSola[0]?.prendas}`,
);

const dosTamanos = [
  partida("p1", [renglon("CH", "LOGO-A", "chico"), renglon("M", "LOGO-A", "grande")]),
];
comprobar(
  "el mismo logo en dos tamaños son dos (confirmado por el negocio 2026-09-29, ex PENDIENTE #5)",
  digitalizacionesDe(dosTamanos).length === 2,
);
/* Confirmado por Diego (2026-09-29): «digitalizar un logotipo tamaño chico
 * cuesta 160 pesos y si busca digitalizar el mismo logotipo pero tamaño
 * mediano, se cobra como una segunda digitalización por el tamaño». */
const chicoYMediano = [
  partida("p1", [renglon("CH", "LOGO-A", "chico"), renglon("M", "LOGO-A", "mediano")]),
];
comprobar(
  "chico + mediano del mismo logo: dos líneas de digitalización",
  serviciosDe(chicoYMediano).length === 2,
);
comprobar(
  "cada una a $160.00 con IVA 16 % en menudeo ($137.93 + IVA)",
  cargoDigitalizacionConIva(SUCURSAL_16) === 160,
  `${cargoDigitalizacionConIva(SUCURSAL_16)}`,
);
comprobar(
  "y el mismo logo chico en cinco prendas sigue siendo UNA sola",
  serviciosDe(mismoLogo).length === 1,
);

const servicios = serviciosDe(mismoLogo);
comprobar(
  "R24 · la digitalización es una LÍNEA del pedido",
  servicios.length === 1,
  servicios[0]?.concepto,
);
comprobar(
  "R24 · con la línea presente el pedido no tiene faltantes",
  faltanDigitalizaciones(
    mismoLogo,
    servicios.map((x) => x.detalle),
  ).length === 0,
);
const faltan = faltanDigitalizaciones(mismoLogo, []);
comprobar("R24 · sin la línea, la validación muerde", faltan.length === 1);
comprobar(
  "R24 · y explica la consecuencia real, no un campo faltante",
  motivoDigitalizacion(faltan).includes("no recibe seguimiento"),
);
comprobar(
  "un pedido sin arte del cliente no exige digitalización",
  digitalizacionesDe([partida("p", [{ ...renglon("CH", "LOGO-B", "chico"), elecciones: {} }])])
    .length === 0,
);

/* ── R26 · umbral de anticipo ───────────────────────────────────────────── */
console.log("\nR26 · umbral de anticipo");
comprobar("el umbral sale del JSON de datos, no del código", UMBRAL_ANTICIPO_MXN === 3000);
comprobar("3 000 exactos se cobran completos", anticipoDe(3000).admiteAnticipo === false);
comprobar("3 000 exactos → monto total", anticipoDe(3000).montoMinimo === 3000);
comprobar("3 000.01 ya admite anticipo", anticipoDe(3000.01).admiteAnticipo === true);
comprobar("10 000 → 5 000 de anticipo", anticipoDe(10000).montoMinimo === 5000);

console.log(fallas === 0 ? "\nTodas las reglas de v31 pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
