import { planDelEnvio } from "@/lib/erp/plan-json";
import { SERVICIOS, ID_DE_LISTA_EN_ERP, type Lista } from "@/lib/precios";
import {
  costoLogoDelRenglon,
  FILAS_PRECIO_LOGOTIPO,
  precioDeLogotipoEnErp,
} from "@/lib/erp/precios-de-logotipo";
import { gramosDe, pesoDelPedido } from "@/lib/erp/peso-por-sku";
import { CANDIDATO_CVE_ENTREGA, PLAZOS, plazosDeSucursal } from "@/lib/erp/plazos-de-entrega";
import { faltasDigit, xmlDeDigitalizaciones } from "@/lib/erp/digitalizacion-xml";
import { parValido, telasDelTipo, TELAS_DE_MUESTRA } from "@/lib/erp/telas-de-muestra";
import { POSICIONES_POR_TIPO, posicionesDelTipo } from "@/lib/erp/posiciones-por-tipo-prenda";
import { entradaDelPlan } from "./fixture-plan-al-nt";

/* LOS CATÁLOGOS QUE EL SP EXIGÍA (bajados de la base viva el 2026-10-06) y lo
 * que el plan al NT hace con ellos. Sale 1 si algo falla. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\n— Precios LG: la plataforma cobra lo mismo que IV00108 —");
const difs: string[] = [];
let comparados = 0;
for (const s of SERVICIOS.filter((x) => /^LG/.test(x.sku)))
  for (const [lista, precio] of Object.entries(s.tramos[0]?.precios ?? {})) {
    const iv = precioDeLogotipoEnErp(s.sku, ID_DE_LISTA_EN_ERP[lista as Lista]);
    if (iv == null || precio == null) continue;
    comparados += 1;
    if (Math.abs(iv - precio) > 0.005) difs.push(`${s.sku} ${lista}: ${precio} vs ${iv}`);
  }
comprobar(
  `precios.ts = IV00108 en ${comparados} pares (SKU, lista)`,
  comparados >= 89 && difs.length === 0,
  difs.slice(0, 5).join("; "),
);
comprobar("244 filas de IV00108", FILAS_PRECIO_LOGOTIPO.length === 244);
comprobar("LG001A MENUDEO = 38.79", precioDeLogotipoEnErp("LG001A", "MENUDEO") === 38.79);
comprobar("par inexistente → null", precioDeLogotipoEnErp("LG001A", "NO-EXISTE") === null);
comprobar("CostoLogo = suma", costoLogoDelRenglon([38.79, 31.9], true) === 70.69);
comprobar(
  "CostoLogo con IncluirCostoLogo='N' → 0 (SP :1221)",
  costoLogoDelRenglon([38.79], false) === 0,
);

console.log("\n— Peso por SKU —");
comprobar("BAISTCBA6830U 44 = 610 g", gramosDe("BAISTCBA6830U", "44") === 610);
const p3 = pesoDelPedido([{ modelo: "BAISTCBA6830U", talla: "44", almacen: 3 }], 3);
comprobar(
  "Entrega Local (3): Σ kg × almacén, sin factor (PedidoItem.cs:396)",
  p3.ok && p3.kg === 1.83,
);
comprobar(
  "Estafeta (1): pendiente, no se replica el factor",
  !pesoDelPedido([{ modelo: "BAISTCBA6830U", talla: "44", almacen: 1 }], 1).ok,
);
const sin = pesoDelPedido([{ modelo: "NO-EXISTE0000", talla: "32", almacen: 1 }], 3);
comprobar(
  "SKU sin peso → pendiente por renglón",
  !sin.ok && /NO-EXISTE0000 talla 32/.test(sin.motivo),
);

console.log("\n— Plazos de entrega —");
comprobar("6 plazos en el catálogo", PLAZOS.length === 6);
comprobar(
  "candidato «01» ENTREGA INMEDIATA",
  CANDIDATO_CVE_ENTREGA === "01" && PLAZOS[0]!.descripcion === "ENTREGA INMEDIATA",
);
comprobar(
  "plazos de una sucursal real con días",
  plazosDeSucursal("2CANCUN").some((p) => p.clave === "04" && p.dias === 28),
);

console.log("\n— Digitalización —");
comprobar(
  "XML Digit, sin repetir y en mayúsculas",
  xmlDeDigitalizaciones(["ab1", "AB1", "x2"]) ===
    '<Digit><Item logo="AB1" /><Item logo="X2" /></Digit>',
);
comprobar(
  "regla precio ≠ 0",
  faltasDigit([{ sku: "DIGITALIZACION", precio: 0, cantidad: 1 }], ["A"]).some((f) =>
    /Precio en 0/.test(f),
  ),
);
comprobar(
  "regla al menos un logo",
  faltasDigit([{ sku: "DIGITALIZACION", precio: 137.93, cantidad: 1 }], []).some((f) =>
    /logos relacionados/.test(f),
  ),
);
comprobar(
  "regla conteo = suma de cantidades",
  faltasDigit([{ sku: "DIGITALIZACION", precio: 137.93, cantidad: 2 }], ["A", "B"]).length === 0 &&
    faltasDigit([{ sku: "DIGITALIZACION", precio: 137.93, cantidad: 2 }], ["A"]).length === 1,
);

console.log("\n— Telas de muestra y posiciones —");
comprobar("1689 telas de muestra", TELAS_DE_MUESTRA.length === 1689);
const t1 = telasDelTipo(1)[0]!;
comprobar("par (art, clave) del catálogo es válido", parValido(1, t1.art, t1.clave));
comprobar("par inventado se rechaza", !parValido(1, "XXX", "YYY"));
comprobar("Pin (6) no pide artículo", parValido(6, "", ""));
comprobar("5518 posiciones activas", POSICIONES_POR_TIPO.length === 5518);
comprobar("tipo 1 tiene posiciones", posicionesDelTipo(1).length > 0);

console.log("\n— El plan al NT con los catálogos —");
const plan = planDelEnvio(entradaDelPlan());
const ped = plan.transacciones.find((t) => t.sp === "spu_Pedidos_Ins_Upd")!.parametros;
const partidas = String(ped.pPartidas);
comprobar(
  "pPartidas ya no es pendiente",
  typeof ped.pPartidas === "string" && !partidas.startsWith("PENDIENTE"),
);
comprobar(
  "CostoLogo MENUDEO Bordado mediano = 54.31 (LG001C)",
  partidas.includes('CostoLogo="54.31"'),
);
comprobar(
  "CostoLogo MED MAYORE Bordado chico = 34.48 (LG001A)",
  partidas.includes('CostoLogo="34.48"'),
);
const logos = ped.pLogotipos as { PENDIENTE: string; candidato: string };
comprobar(
  "pvPedKitLog trae PrecioUnitario e Importe del servidor",
  /PrecioUnitario="54.31" Importe="108.62"/.test(logos.candidato),
);
comprobar(
  "pvPedKitLog: el precio ya no es motivo de pendiente",
  !/precio de cada bordado/.test(logos.PENDIENTE),
);
const ent = ped.pCve_Entrega as { PENDIENTE: string; candidato: string };
comprobar(
  "pCve_Entrega: PENDIENTE con candidato 01 y motivo",
  ent.candidato === "01" && /lo decide Diego/.test(ent.PENDIENTE),
);
const dig = ped.pDigitalizaciones as { PENDIENTE: string; candidato: string };
comprobar(
  "pDigitalizaciones: candidato <Digit> con el marcador ‹cve_logo›",
  /^<Digit><Item logo="‹CVE_LOGO›/.test(dig.candidato),
);
comprobar("pMangaCorta 'N' sin cortes", ped.pMangaCorta === "N");

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
