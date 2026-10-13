import {
  coloresMaximosDeLaTela,
  esTelaDry,
  pideTelaDeMuestra,
  telaDelPar,
  telasDelTipo,
  telasPermitidas,
  validarTelaDeMuestra,
} from "@/lib/erp/telas-de-muestra";
import { sugerirTelaDeMuestra } from "@/lib/erp/sugerir-tela-de-muestra";

/* LAS REGLAS DEL NT SOBRE LA TELA DE MUESTRA, POR TIPO DE BORDADO (2026-10-13).
 * Una comprobación por regla de conocimiento/logotipo/08-tela-de-muestra.md.
 * Telas reales del catálogo (erp-telas-de-muestra.json = Spu_SolLogObtineTelaMuestra). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}

const BORDADO = 1;
const IMPRESO = 3;
const PIN = 6;
const DRY_ACTION = 7;
const VINIL = 8;

const PANT = { cve_tipotela: "TEALE982P385KAK", art: "PACSCREU0130D" }; // no dry
const POLO_DRY = { cve_tipotela: "TEPOL100DEPDBCO", art: "PLCSCTPD0304C" }; // dry
const NON_WOVEN = { cve_tipotela: "", art: "CLISMCRD0311U" };

/* R1 · Pin no lleva tela (AccionesLogotipos.cs:981-985, :1755). */
comprobar("R1 Pin no pide tela", !pideTelaDeMuestra(PIN));
comprobar("R1 Pin sin tela pasa", validarTelaDeMuestra(PIN, null).ok);
comprobar("R1 Pin: ninguna tela que ofrecer", telasPermitidas(PIN).length === 0);
/* R2 · Todos los demás la piden (:1759-1763). */
for (const t of [BORDADO, 2, IMPRESO, 4, 5, DRY_ACTION, VINIL])
  comprobar(`R2 tipo ${t} pide tela`, pideTelaDeMuestra(t) && !validarTelaDeMuestra(t, null).ok);
/* R3 · Clave de 13 caracteres o más (:1406-1410). */
{
  const v = validarTelaDeMuestra(BORDADO, { cve_tipotela: PANT.cve_tipotela, art: "PACSCR" });
  comprobar("R3 artículo corto se rechaza", !v.ok && v.regla.includes("1406"), JSON.stringify(v));
}
/* R4 · El par (art, clave) tiene que estar en la lista DEL TIPO (:1766-1772). */
comprobar("R4 par del bordado pasa en bordado", validarTelaDeMuestra(BORDADO, PANT).ok);
{
  const v = validarTelaDeMuestra(DRY_ACTION, PANT);
  comprobar("R4 la misma tela no vale en dry action (otra lista)", !v.ok, JSON.stringify(v));
}
{
  const v = validarTelaDeMuestra(BORDADO, { cve_tipotela: "TEPOL100DEPDBCO", art: PANT.art });
  comprobar("R4 artículo con otra clave de tela se rechaza", !v.ok);
}
/* R5 · Impreso: colores máximos por tela (:1580-1595, LogosModel.cs:305-320). */
comprobar(
  "R5 la polo dry es DRY",
  esTelaDry(telaDelPar(IMPRESO, POLO_DRY.art, POLO_DRY.cve_tipotela)!),
);
comprobar(
  "R5 tela dry: 5 con blanco / 4 sin blanco",
  JSON.stringify(coloresMaximosDeLaTela(IMPRESO, { descripcion: "PLAYERA DRY ACTION" })) ===
    JSON.stringify({ conBlanco: 5, sinBlanco: 4 }),
);
comprobar(
  "R5 otra tela: 6 / 5",
  JSON.stringify(coloresMaximosDeLaTela(IMPRESO, { descripcion: "PANT CASUAL" })) ===
    JSON.stringify({ conBlanco: 6, sinBlanco: 5 }),
);
comprobar("R5 «DRY» al inicio no cuenta (IndexOf > 0)", !esTelaDry({ descripcion: "DRY TELA" }));
comprobar(
  "R5 el tope sólo es del impreso",
  coloresMaximosDeLaTela(BORDADO, { descripcion: "DRY" }) === null,
);
comprobar(
  "R5 dry con 5 colores sin blanco: se rechaza",
  !validarTelaDeMuestra(IMPRESO, POLO_DRY, { hilos: ["02", "03", "04", "05", "06"] }).ok,
);
comprobar(
  "R5 dry con 5 colores con blanco: pasa",
  validarTelaDeMuestra(IMPRESO, POLO_DRY, { hilos: ["01", "02", "03", "04", "05"] }).ok,
);
comprobar(
  "R5 no dry con 5 sin blanco: pasa",
  validarTelaDeMuestra(IMPRESO, PANT, { hilos: ["02", "03", "04", "05", "06"] }).ok,
);
comprobar(
  "R5 en bordado no hay tope por tela",
  validarTelaDeMuestra(BORDADO, PANT, { hilos: ["02", "03", "04", "05", "06", "07", "08"] }).ok,
);
/* R6 · Impreso NON WOVEN (:1462-1480, :1599-1606). */
comprobar(
  "R6 tela non woven con tintas B4/B5: pasa",
  validarTelaDeMuestra(IMPRESO, NON_WOVEN, { hilos: ["B4"] }).ok,
);
comprobar(
  "R6 tela non woven con color normal: se rechaza",
  !validarTelaDeMuestra(IMPRESO, NON_WOVEN, { hilos: ["01"] }).ok,
);
comprobar(
  "R6 tinta non woven en otra tela: se rechaza",
  !validarTelaDeMuestra(IMPRESO, PANT, { hilos: ["B5"] }).ok,
);
comprobar(
  "R6 no se mezclan B4/B5 con otros colores",
  !validarTelaDeMuestra(IMPRESO, NON_WOVEN, { hilos: ["B4", "01"] }).ok,
);
/* telasPermitidas y la sugerencia respetan R5/R6. */
{
  const conNw = telasPermitidas(IMPRESO, { hilos: ["B4"] });
  comprobar(
    "R6 con tintas non woven sólo se ofrecen las 3 telas non woven",
    conNw.length > 0 && conNw.every((t) => t.art.startsWith("CLISMCRD")),
    String(conNw.length),
  );
  const seis = telasPermitidas(IMPRESO, { hilos: ["01", "02", "03", "04", "05", "06"] });
  comprobar(
    "R5 con 6 colores (con blanco) no se ofrece ninguna tela dry",
    seis.length > 0 && !seis.some(esTelaDry),
  );
  comprobar(
    "sin hilos se ofrece toda la lista del tipo",
    telasPermitidas(IMPRESO).length === telasDelTipo(IMPRESO).length,
  );
  const s = sugerirTelaDeMuestra(IMPRESO, { sku: "PLCSCTPD0304C" }, ["B4"]);
  comprobar(
    "la sugerencia no propone una tela que las reglas rechazarían",
    !s || s.tela.art.startsWith("CLISMCRD"),
    JSON.stringify(s?.tela),
  );
}
/* R7 · Vinil pide tela aunque no lleve hilos (:987-995, :1751). */
comprobar("R7 vinil pide tela", pideTelaDeMuestra(VINIL) && telasDelTipo(VINIL).length > 0);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden.");
if (fallas) process.exit(1);
