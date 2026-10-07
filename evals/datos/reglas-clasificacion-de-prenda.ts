import {
  clasificacionDePrenda,
  lineaDeClasificacion,
  telaPendiente,
} from "@/lib/clasificacion-de-prenda";
import { CLAVE_CRUDA } from "@/lib/presentacion-de-cobro";

/* La clasificación de la prenda sale del ERP (`erp-tela-por-sku.json`):
 *  1. Tela única del SKU padre, o la que lleva el color; si no, por confirmar.
 *  2. Género del catálogo, o el del tipo de prenda del ERP con su fuente.
 *  3. La clave cruda de la tela no va en la línea del cliente. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

// BLVSMC0F43: dos telas (ambass blanco, royal cielo); el color BLANCO elige.
const blusa = clasificacionDePrenda({ sku: "BLVSMC0F4301", color: "BLANCO", genero: "Dama" });
comprobar(
  "BLVSMC0F4301 blanco → ambass 70/30 por color",
  !telaPendiente(blusa.tela) &&
    blusa.tela.nombre === "ambass 70/30 pol/alg. blanco" &&
    blusa.tela.clave === "TEPAL7030AMBBCO" &&
    blusa.tela.por === "color",
  JSON.stringify(blusa.tela),
);
comprobar("BLVSMC0F4301 → Línea de oro", blusa.tipoPrenda?.descripcion === "Línea de oro");
comprobar("BLVSMC0F4301 → familia BLUSA", blusa.familia === "BLUSA");
comprobar(
  "BLVSMC0F4301 → Dama del catálogo",
  blusa.genero?.valor === "Dama" && blusa.genero.fuente === "catalogo",
);
const linea = lineaDeClasificacion(blusa);
comprobar(
  "línea: «Tela: ambass … · Dama · Modelo: Línea de oro»",
  linea === "Tela: ambass 70/30 pol/alg. blanco · Dama · Modelo: Línea de oro",
  linea,
);
comprobar("la línea no lleva la clave cruda de la tela", !CLAVE_CRUDA.test(linea), linea);

// Sin color no se elige entre dos telas.
const sinColor = clasificacionDePrenda({ sku: "BLVSMC0F4301" });
comprobar(
  "BLVSMC0F4301 sin color → tela por confirmar con 2 candidatas",
  telaPendiente(sinColor.tela) && sinColor.tela.candidatas.length === 2,
);

// PLCGDSBD1002C: dos telas, ninguna con color dado; género sólo del ERP.
const polo = clasificacionDePrenda({ sku: "PLCGDSBD1002C" });
comprobar("PLCGDSBD1002C → tela por confirmar", telaPendiente(polo.tela));
comprobar(
  "PLCGDSBD1002C → Dama del ERP",
  polo.genero?.valor === "Dama" && polo.genero.fuente === "erp",
);
comprobar(
  "PLCGDSBD1002C → línea dice «Tela por confirmar»",
  lineaDeClasificacion(polo).startsWith("Tela por confirmar"),
  lineaDeClasificacion(polo),
);
comprobar(
  "«NA» del catálogo no cuenta como género",
  clasificacionDePrenda({ sku: "PLCGDSBD1002C", genero: "NA" }).genero?.fuente === "erp",
);

// BLCG2APA24: una sola tela.
const casual = clasificacionDePrenda({ sku: "BLCG2APA24" });
comprobar(
  "BLCG2APA24 → única tela (mezclilla)",
  !telaPendiente(casual.tela) &&
    casual.tela.por === "unica" &&
    casual.tela.nombre === "mezclilla kingston 7.5 oz azul marino",
  JSON.stringify(casual.tela),
);

// PLCGTPMA44 en dos tipos (5 Polo Dama, 7 Polo Caballero): decide el género.
const pmD = clasificacionDePrenda({ sku: "PLCGTPMA44", genero: "Dama" });
const pmC = clasificacionDePrenda({ sku: "PLCGTPMA44", genero: "Caballero" });
const pm = clasificacionDePrenda({ sku: "PLCGTPMA44" });
comprobar("PLCGTPMA44 Dama → tipo 5", pmD.tipoPrenda?.id === 5);
comprobar("PLCGTPMA44 Caballero → tipo 7", pmC.tipoPrenda?.id === 7);
comprobar("PLCGTPMA44 sin género → tipo sin decir", pm.tipoPrenda === null && pm.genero === null);

// Un SKU fuera del ERP: nada inventado.
const fuera = clasificacionDePrenda({ sku: "ZZZZZZZZZZ01" });
comprobar(
  "SKU desconocido → sin tipo, tela por confirmar",
  fuera.tipoPrenda === null && telaPendiente(fuera.tela),
);

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
if (fallas > 0) process.exit(1);
