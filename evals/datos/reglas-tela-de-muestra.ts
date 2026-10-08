/* La sugerencia de la tela de muestra del alta (Diego, 2026-10-08).
 * Casos reales de erp-tela-por-sku.json × erp-telas-de-muestra.json. */
import { parValido } from "@/lib/erp/telas-de-muestra";
import { sugerirTelaDeMuestra } from "@/lib/erp/sugerir-tela-de-muestra";
import { entradaDesdeEleccion } from "@/lib/alta-nt/armar";
import { ELECCION_INICIAL, type ArteAjustado } from "@/lib/calculo";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "OK  " : "FALLA"} ${que}${detalle ? ` · ${detalle}` : ""}`);
  if (!ok) fallas++;
}

/* BLCG00DA27 se fabrica en varias telas (sin color no hay UNA): todas son
 * gabardina, así que se sugiere por tejido. */
{
  const s = sugerirTelaDeMuestra(1, { sku: "BLCG00DA27" });
  comprobar(
    "BLCG00DA27 (varias telas, todas gabardina) → mismo tejido",
    s?.por === "mismo-tejido" && /GAB/.test(s.tela.descripcion),
    s ? `${s.tela.clave}+${s.tela.art}` : "null",
  );
}
const casos: [string, string][] = [
  ["BLCG2APA24", "TEALG100MZ75AMNO"], // mezclilla Kingston 7.5 oz marino
  ["BLCG2BTA19", "TEALG100LONDBEI"], // London 100 % alg. beige
];
for (const [sku, clave] of casos) {
  const s = sugerirTelaDeMuestra(1, { sku });
  comprobar(
    `${sku} → misma tela ${clave}`,
    s?.tela.clave === clave && s.por === "misma-tela",
    s ? `${s.tela.clave}+${s.tela.art}` : "null",
  );
  comprobar(
    `${sku} → el par cve+art es válido para el NT`,
    !!s && parValido(1, s.tela.art, s.tela.clave),
  );
}
comprobar(
  "sin coincidencia (BLCGMC0Q60, raya 80/20) → vacío",
  sugerirTelaDeMuestra(1, { sku: "BLCGMC0Q60" }) === null,
);
comprobar("sku vacío → vacío", sugerirTelaDeMuestra(1, { sku: "" }) === null);

const arte = {
  aro: null,
  anchoCm: null,
  altoCm: null,
  vertices: [],
  segmentos: [],
  claveTamano: "",
  confianza: 0,
  anchoPx: 0,
  altoPx: 0,
  telaMuestra: { cve_tipotela: "TEALG100I300AMB", art: "OVIMLRCA2730C" },
} as ArteAjustado;
const ent = entradaDesdeEleccion(
  { ...ELECCION_INICIAL, arte },
  {
    cliente: { clave: "X", esMostrador: false },
    sucursal: "PRUEBAS",
    usuario: "U",
    imagen: null,
    tipo: 1,
    descripcion: "ZYRTEC",
  },
);
comprobar(
  "la tela elegida viaja a EntradaDelAlta.tela",
  ent.tela?.cve_tipotela === "TEALG100I300AMB" && ent.tela.art === "OVIMLRCA2730C",
);
comprobar("la descripción viaja a EntradaDelAlta.descripcion", ent.descripcion === "ZYRTEC");

console.log(fallas ? `${fallas} falla(s)` : "todo bien");
process.exit(fallas ? 1 : 0);
