import { TEXTO_INICIAL, type TextoBordado } from "@/lib/bordado";
import type { Eleccion } from "@/lib/calculo";
import { escenaDePrenda } from "@/lib/escena-de-prenda";
import {
  bordadosDelRenglon,
  cuentaDeBordados,
  escenasDelRenglon,
  textoABordarDelPdf,
} from "@/lib/pdf/escena-del-pdf";
import { medirBloquePorRenglon } from "@/lib/texto-junto-al-logo";

/* EL PDF DIBUJA EN LAS CAJAS DE LA ESCENA · `src/lib/pdf/escena-del-pdf.ts`
 * (P5, 2026-11-23). Lo puro de `render-prenda.ts`: las elecciones de un
 * renglón dan los mismos bordados y la MISMA caja que la pantalla pide a
 * `escenaDePrenda`; el texto lleva letra, hilo y medida ERP por renglón; la
 * cuenta no llama logotipo a un texto. Polo real PLCSTPCJ6316C. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  if (!ok) fallas++;
  console.log(`${ok ? "ok   " : "FALLA"} ${que}${detalle ? ` — ${detalle}` : ""}`);
}

const SKU = "PLCSTPCJ6316C";
const logo = (clave: string): Eleccion =>
  ({
    modo: "imagen",
    logo: "LOGO1",
    logoNombre: "LOGO1",
    arteDelCliente: false,
    arte: { anchoCm: 8, altoCm: 4 },
    tamano: "Mediano",
    tipo: "Bordado",
    texto: TEXTO_INICIAL,
  }) as unknown as Eleccion;
const texto = (t: Partial<TextoBordado> & { lado?: "arriba" | "abajo"; separacionCm?: number }) =>
  ({
    modo: "texto",
    logo: "",
    logoNombre: "",
    arteDelCliente: false,
    tamano: "Mediano",
    tipo: "Bordado",
    texto: { ...TEXTO_INICIAL, colorHex: "#1a2b3c", ...t },
  }) as unknown as Eleccion;

const elecciones: Record<string, Eleccion> = {
  "0803A0": logo("0803A0"),
  "0808D6": texto({ texto: "JUAN PEREZ\nVENTAS" }),
  "0808D1": texto({ texto: "UNITAM" }),
};
const b = bordadosDelRenglon(elecciones, SKU);
comprobar(
  "1 · las tres elecciones del polo son bordados de escena (1 logo, 2 textos)",
  b.filter((x) => x.tipo === "logo").length === 1 &&
    b.filter((x) => x.tipo === "texto").length === 2,
  JSON.stringify(b.map((x) => [x.clave, x.tipo])),
);
comprobar(
  "2 · la cuenta dice «1 logotipo · 2 textos»",
  cuentaDeBordados(b) === "1 logotipo · 2 textos",
  cuentaDeBordados(b),
);
comprobar("3 · sin bordados: «Sin bordado»", cuentaDeBordados([]) === "Sin bordado");

/* Posición = escena: la caja del PDF es la que la pantalla pide. */
const pdf = escenasDelRenglon({ sku: SKU, talla: "M", elecciones }).Frente;
const pantalla = escenaDePrenda({ sku: SKU, talla: "M", vista: "Frente", bordados: b });
comprobar(
  "4 · el PDF y la pantalla: mismas cajas, mismo z, mismo giro",
  JSON.stringify(pdf.items) === JSON.stringify(pantalla.items),
);
const l = pdf.items.find((i) => i.clave === "0803A0");
const t1 = pdf.items.find((i) => i.clave === "0808D6");
comprobar(
  "5 · el texto de 2 renglones queda ARRIBA de su logotipo, anclado a él",
  !!l && !!t1 && t1.cajaPct.cy < l.cajaPct.cy && t1.anclaje?.a === "0803A0",
  JSON.stringify({ l: l?.cajaPct, t: t1?.cajaPct }),
);
comprobar(
  "6 · logo 8×4 cm: caja con su proporción real (no cuadrada)",
  !!l && Math.abs(l.cajaCm.alto / l.cajaCm.ancho - 0.5) < 1e-6,
  JSON.stringify(l?.cajaCm),
);

/* Lado y separación de la colaboradora (D3) llegan al motor. */
const conLado = {
  ...elecciones,
  "0808D6": texto({ texto: "JUAN PEREZ\nVENTAS", lado: "abajo", separacionCm: 5 }),
};
const bl = bordadosDelRenglon(conLado, SKU).find((x) => x.clave === "0808D6");
comprobar(
  "7 · `lado`/`separacionCm` del texto viajan a la escena",
  bl?.tipo === "texto" && bl.lado === "abajo" && bl.separacionCm === 5,
);
const e2 = escenasDelRenglon({ sku: SKU, talla: "M", elecciones: conLado }).Frente;
const t2 = e2.items.find((i) => i.clave === "0808D6");
const l2 = e2.items.find((i) => i.clave === "0803A0");
comprobar(
  "8 · «abajo a 5 cm»: el texto baja y la colaboradora queda declarada",
  !!t2 &&
    !!l2 &&
    t2.cajaPct.cy > l2.cajaPct.cy &&
    t2.anclaje?.deLaColaboradora === true &&
    t2.anclaje.separacionCm === 5,
  JSON.stringify(t2?.anclaje),
);
comprobar(
  "9 · el logotipo NO se mueve por el lado del texto",
  !!l && !!l2 && JSON.stringify(l.cajaPct) === JSON.stringify(l2.cajaPct),
);

/* Texto: letra, hilo y medida ERP por renglón. */
const tb: TextoBordado = {
  ...TEXTO_INICIAL,
  texto: "JUAN PEREZ\nVENTAS",
  colorHex: "#112233",
};
const a = textoABordarDelPdf(tb);
const m = medirBloquePorRenglon(tb, ["JUAN PEREZ", "VENTAS"]);
comprobar(
  "10 · dos renglones con la medida ERP de su letra (ancho y alto del bloque)",
  !!a &&
    a.renglones.length === 2 &&
    a.anchoCm === m.anchoCm &&
    a.altoCm === m.altoCm &&
    a.renglones.every((r, i) => r.anchoCm === m.renglones[i]!.anchoCm),
);
comprobar(
  "11 · el hilo del renglón es el del texto",
  !!a && a.renglones.every((r) => r.colorHex === "#112233"),
);
comprobar(
  "12 · el bloque mide lo mismo que la caja de la escena",
  !!t1 && !!a && Math.abs(t1.cajaCm.ancho - a.anchoCm) < 1e-9,
);
comprobar(
  "13 · texto vacío: nada que bordar",
  textoABordarDelPdf({ ...TEXTO_INICIAL, texto: "  " }) === null,
);

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
