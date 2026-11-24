/* La clave del texto sigue a su lado del logotipo (ola 24-nov, vuelta 2).
 * src/lib/texto-lado-del-logo.ts. Descripciones REALES del catálogo de
 * posiciones del ERP (datos-reales/derivados/erp-posiciones-por-prenda.json,
 * SELECT 2026-11-18), filtradas como en pantalla por `posicionesDeTextoPermitidas`.
 *   npx tsx evals/datos/reglas-texto-lado-del-logo.ts */
import { readFileSync } from "node:fs";
import { avisoDelLado, claveDelLado, ladoQueNombraElLogo } from "@/lib/texto-lado-del-logo";
import { posicionesDeTextoPermitidas, type ClaveDeTexto } from "@/lib/texto-reparto";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

type Pos = { claveCompleta: string; descr: number };
type Json = {
  textos: string[];
  tiposPrenda: {
    clase: string;
    skusPadre: string[];
    vistas: { regiones: { nombre: string; posiciones: Pos[] }[] }[];
  }[];
};
const j = JSON.parse(
  readFileSync("datos-reales/derivados/erp-posiciones-por-prenda.json", "utf8"),
) as Json;

/** Las zonas de UN pecho para una prenda y una clave, como las ve la pantalla. */
function zonasDe(skuPadre: string, pecho: "izquierdo" | "derecho", clave: ClaveDeTexto) {
  const tp = j.tiposPrenda.find((t) => t.skusPadre.some((s) => skuPadre.startsWith(s)))!;
  const cand = tp.vistas.flatMap((v) =>
    v.regiones.flatMap((r) =>
      r.posiciones.map((p) => ({
        clave: p.claveCompleta,
        descripcion: j.textos[p.descr] ?? "",
        /* El pecho de la camisa es la región «Arriba de la Bolsa …» del ERP. */
        fila: !/^(Arriba de la Bolsa|Pecho)/i.test(r.nombre)
          ? r.nombre
          : /izq/i.test(r.nombre)
            ? "Pecho izquierdo"
            : "Pecho derecho",
      })),
    ),
  );
  return posicionesDeTextoPermitidas(
    cand.filter((c) => /Pecho/.test(c.fila)),
    clave,
  )
    .filter((p) => p.lado === pecho)
    .map((p) => ({ ...p, relacion: p.relacionConLogo, ocupada: false }));
}

console.log("— Camisa CACSML0A2203C, pecho izquierdo —");
const cam7 = zonasDe("CACSML0A2203C", "izquierdo", "LG007A");
comprobar(
  "LG007A: las de 2 textos son 0806LF y 0806HQ",
  cam7
    .map((z) => z.clave)
    .sort()
    .join() === "0806HQ,0806LF",
  cam7.map((z) => z.clave).join(),
);
const a7 = claveDelLado(cam7, "arriba");
const b7 = claveDelLado(cam7, "abajo");
comprobar("LG007A arriba → 0806LF (exacta)", a7?.zona.clave === "0806LF" && a7.exacta);
comprobar(
  "LG007A abajo → 0806HQ genérica (el ERP no tiene «abajo del logo» de 2 textos)",
  b7?.zona.clave === "0806HQ" && !b7.exacta,
);
comprobar("abajo NUNCA es la clave «arriba del logo»", b7?.zona.clave !== "0806LF");
comprobar(
  "la pantalla lo dice",
  /no tiene posición «abajo del logotipo».*0806HQ/.test(avisoDelLado("abajo", b7) ?? ""),
  avisoDelLado("abajo", b7) ?? "",
);
const cam6 = zonasDe("CACSML0A2203C", "izquierdo", "LG006A");
const b6 = claveDelLado(cam6, "abajo");
comprobar(
  "LG006A abajo → clave exacta «abajo del logotipo» (0801DH o 080701)",
  ["0801DH", "080701"].includes(b6?.zona.clave ?? "") && !!b6?.exacta,
  b6?.zona.clave,
);
comprobar("LG006A abajo exacta: sin aviso", avisoDelLado("abajo", b6) === null);
const a6 = claveDelLado(cam6, "arriba");
comprobar(
  "LG006A arriba → 0803O5 «TEXTO LADO IZQUIERDO ARRIBA» (no una de abajo)",
  a6?.zona.clave === "0803O5" && ladoQueNombraElLogo(a6.zona) !== "abajo",
  a6?.zona.clave,
);
comprobar(
  "la actual gana el empate",
  claveDelLado(cam7, "abajo", "0806HQ")?.zona.clave === "0806HQ",
);
comprobar(
  "una ocupada no se elige (salvo la actual)",
  claveDelLado(
    cam7.map((z) => (z.clave === "0806HQ" ? { ...z, ocupada: true } : z)),
    "abajo",
  ) === null,
);
comprobar(
  "sin clave para el lado: aviso, no clave inventada",
  /no tiene posición de texto abajo/.test(avisoDelLado("abajo", null) ?? ""),
);

console.log("— Camisa, pecho derecho —");
const der6 = zonasDe("CACSML0A2203C", "derecho", "LG006A");
comprobar(
  "LG006A abajo → 0803O6 (A 0.5 CM ABAJO DEL LOGOTIPO)",
  claveDelLado(der6, "abajo")?.zona.clave === "0803O6",
);
comprobar(
  "LG006A arriba → 080702 (ARRIBA DEL LOGOTIPO)",
  claveDelLado(der6, "arriba")?.zona.clave === "080702",
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo bien.");
process.exit(fallas ? 1 : 0);
