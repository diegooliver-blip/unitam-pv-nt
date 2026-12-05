import * as XLSX from "xlsx";

import { PRENDAS, tallasQueSeOfrecen } from "@/lib/catalogo-oficial";
import {
  emparejarRenglon,
  leerPedidoDeTexto,
  leerRenglonDeTexto,
  normalizarTalla,
  tipoDeTallaDeClase,
  vocabularioDeTallas,
} from "@/lib/pedido-desde-archivo/emparejar";
import { sanearExtraidos } from "@/lib/pedido-desde-archivo/modelo";
import { textoDeHoja } from "@/lib/pedido-desde-archivo/hoja";

/* v49 · Leer un pedido de un archivo (foto, PDF, Word, Excel) y prellenar el
 * carrito. Aquí se prueba lo determinista: el vocabulario de tallas medido
 * sobre el catálogo, el lector de renglones, el emparejado con modelos reales
 * y que nada se invente. El modelo de lenguaje no se llama en esta prueba;
 * se prueba el saneado de lo que devuelve. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nVocabulario de tallas, medido sobre el catálogo");
comprobar("«grande» es 0L", normalizarTalla("grande") === "0L");
comprobar("«mediana» es 0M", normalizarTalla("Mediana") === "0M");
comprobar("«chica» es CH", normalizarTalla("chica") === "CH");
comprobar("«extra grande» es XL", normalizarTalla("extra grande") === "XL");
comprobar("«XXL» es 2L", normalizarTalla("XXL") === "2L");
comprobar("«G» es 0L y «M» es 0M", normalizarTalla("G") === "0L" && normalizarTalla("M") === "0M");
comprobar("38 existe como talla", normalizarTalla("38") === "38");
comprobar("37 no existe como talla", normalizarTalla("37") === null);
const voc = vocabularioDeTallas();
comprobar(
  "playeras: letras para Dama y para Caballero (no es por género)",
  (voc["Dama|PT_PLAYERA"]?.numeros ?? 1) === 0 && (voc["Caballero|PT_PLAYERA"]?.numeros ?? 1) === 0,
  JSON.stringify([voc["Dama|PT_PLAYERA"], voc["Caballero|PT_PLAYERA"]]),
);
comprobar(
  "pantalón: números para Dama y para Caballero",
  (voc["Dama|PT_PANTALN"]?.letras ?? 1) === 0 && (voc["Caballero|PT_PANTALN"]?.letras ?? 1) === 0,
);
comprobar("blusas en letras", tipoDeTallaDeClase("PT_BLUSA") === "letras");
comprobar("camisas en números", tipoDeTallaDeClase("PT_CAMISA") === "numeros");
/* 2026-12-04 · PRE-01: con la corrida del ERP entraron 5L, 6L y los códigos
 * A1, A3, N1 y N4 de PLCSCR0A3747U. Faltaban en el vocabulario; ya están. */
comprobar(
  "«5XL» es 5L y «6L» es 6L",
  normalizarTalla("5XL") === "5L" && normalizarTalla("6L") === "6L",
);
comprobar(
  "«blusa azul marino 5L 3 piezas» se lee con talla 5L",
  leerRenglonDeTexto("BLUSA AZUL MARINO 5L 3 PIEZAS").talla === "5L",
);
comprobar("un código que no es talla del catálogo no pasa", normalizarTalla("Z9") === null);
comprobar(
  "toda talla de letra del catálogo está en el vocabulario",
  PRENDAS.flatMap((p) => tallasQueSeOfrecen(p))
    .filter((t) => !/^\d+$/.test(t))
    .every((t) => normalizarTalla(t) === t),
);

console.log("\nServilleta: «CAMISAS BLANCAS 5 TALLA GRANDE»");
{
  const e = leerRenglonDeTexto("CAMISAS BLANCAS 5 TALLA GRANDE");
  comprobar("piezas 5", e.piezas === 5);
  comprobar("talla 0L", e.talla === "0L");
  comprobar("color BLANCO", e.color === "BLANCO");
  const r = emparejarRenglon(e, "r1");
  comprobar("hay candidatos de camisa", r.candidatos.length > 0, `${r.candidatos.length}`);
  /* 2026-12-04 · PRE-01: el color ya viene de IV00101 en las 606 tarjetas, y
   * trae combinados reales («BLANCO CUADRO AZUL REY», «BLANCO RAYA AZUL REY»).
   * Una camisa de base blanca es candidata «parecida»; una de otro color, o con
   * el blanco de segundo («NEGRO BLANCO»), no. Y la lisa va siempre primero. */
  comprobar(
    "ningún candidato de otro color conocido: blanco liso o de base blanca",
    r.candidatos.every(
      (c) => c.color === "" || c.color === "BLANCO" || c.color.startsWith("BLANCO "),
    ),
    r.candidatos.map((c) => c.color).join(" | "),
  );
  comprobar(
    "las blancas lisas van antes que las combinadas, y con más confianza",
    (() => {
      const lisas = r.candidatos.filter((c) => c.color === "BLANCO" && c.confianza >= 0.85);
      const combinadas = r.candidatos.filter((c) => c.color.startsWith("BLANCO "));
      return (
        lisas.length > 0 &&
        combinadas.every((c) => c.confianza < Math.min(...lisas.map((l) => l.confianza)))
      );
    })(),
    r.candidatos.map((c) => `${c.color}:${c.confianza}`).join(" | "),
  );
  comprobar("sin elegido si no es claro, con motivo", r.elegido !== null || r.dudas.length > 0);
}

console.log("\n«BLUSA BLANCA MEDIANA 8»");
{
  const [r] = leerPedidoDeTexto("BLUSA BLANCA MEDIANA 8");
  comprobar("talla 0M", r?.talla === "0M");
  comprobar("piezas 8", r?.piezas === 8);
  comprobar("género dama por ser blusa", r?.genero === "dama");
  comprobar("candidatos de blusa ordenados", (r?.candidatos.length ?? 0) > 1);
  comprobar(
    "ordenados de mayor a menor",
    (r?.candidatos ?? []).every((c, i, a) => i === 0 || a[i - 1].confianza >= c.confianza),
  );
  comprobar(
    "no se elige solo: no se sabe el modelo exacto",
    r?.elegido === null && (r?.dudas.length ?? 0) > 0,
    r?.dudas.join(" / "),
  );
}

console.log("\nTabla con modelos exactos (Excel/CSV)");
{
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    libro,
    XLSX.utils.aoa_to_sheet([
      ["MODELO", "COLOR", "TALLA", "PIEZAS"],
      ["PLCSTPCJ6301C", "NEGRO", "M", 10],
      ["PLCSTPCJ6302C", "BLANCO", "XL", 4],
    ]),
    "Pedido",
  );
  const buf = XLSX.write(libro, { type: "buffer", bookType: "xlsx" }) as Buffer;
  const texto = textoDeHoja(new Uint8Array(buf));
  const rs = leerPedidoDeTexto(texto);
  comprobar("dos renglones (el encabezado se descarta)", rs.length === 2, `${rs.length}`);
  comprobar("PLCSTPCJ6301C elegido directo", rs[0]?.elegido === "PLCSTPCJ6301C");
  comprobar("talla 0M y 10 piezas", rs[0]?.talla === "0M" && rs[0]?.piezas === 10);
  comprobar("segundo: XL, 4 piezas", rs[1]?.talla === "XL" && rs[1]?.piezas === 4);
  const [mala] = leerPedidoDeTexto("PLCSTPCJ6301C 4L 3");
  comprobar(
    "modelo exacto en talla que no tiene: sin elegido y lo dice",
    mala?.elegido === null && mala.dudas.some((d) => d.includes("no viene en talla")),
  );
}

console.log("\nCaballero en tallas numéricas");
{
  const [r] = leerPedidoDeTexto("12 pantalones caballero talla 34");
  comprobar("talla 34, 12 piezas", r?.talla === "34" && r?.piezas === 12);
  comprobar("género caballero", r?.genero === "caballero");
  comprobar(
    "ningún candidato de dama",
    (r?.candidatos ?? []).every((c) => !/DAMA/.test(c.descripcion)),
  );
  comprobar(
    "todos los candidatos con talla 34 primero",
    (r?.candidatos[0]?.tallasDisponibles ?? []).includes("34"),
  );
  const [amb] = leerPedidoDeTexto("CAMISA BLANCA 38");
  comprobar(
    "«CAMISA BLANCA 38»: no adivina si 38 es talla o piezas",
    amb?.talla === null && amb?.piezas === null && amb.dudas.some((d) => d.includes("38")),
  );
}

console.log("\nPrenda desconocida y nada inventado");
{
  const r = emparejarRenglon(
    {
      textoOriginal: "3 sombreros vaqueros",
      descripcion: "sombrero vaquero",
      color: null,
      talla: null,
      piezas: 3,
      genero: null,
    },
    "r1",
  );
  comprobar(
    "sin candidatos, con duda",
    r.candidatos.length === 0 && r.elegido === null && r.dudas.length > 0,
  );
  comprobar("lo que no vino queda null", r.color === null && r.talla === null && r.genero === null);
  const [s] = leerPedidoDeTexto("camisas azules");
  comprobar("sin piezas ni talla: null y lo pide", s?.piezas === null && s?.talla === null);
  comprobar("pide la talla y las piezas", (s?.dudas ?? []).length >= 2, s?.dudas.join(" / "));
  const ex = sanearExtraidos(
    {
      renglones: [
        {
          textoOriginal: "camisas blancas talla grande",
          descripcion: "camisa",
          color: "blanco",
          talla: "G",
          piezas: 50,
          genero: null,
        },
        { textoOriginal: "5 blusas", descripcion: "blusa", piezas: 5.5, talla: 7 },
        "basura",
      ],
    },
    true,
  );
  comprobar("piezas que no están en el texto se descartan", ex[0]?.piezas === null);
  comprobar("piezas no enteras se descartan", ex[1]?.piezas === null);
  comprobar("talla no texto se descarta", ex[1]?.talla === null);
  comprobar("basura se ignora", ex.length === 2);
}

console.log("\nDocumentos de punta a punta, sin llave (lector determinista)");
{
  delete process.env.OPENAI_API_KEY;
  const { leerArchivo } = await import("@/server/pedido-desde-archivo/leer.server");
  const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
  const csv = await leerArchivo({
    nombre: "p.csv",
    mime: "text/csv",
    base64: b64("modelo,color,talla,piezas\nPLCSTPCJ6301C,NEGRO,G,6\n"),
  });
  comprobar(
    "CSV: un renglón elegido, con aviso de que fue sin IA",
    csv.fuente === "excel" && csv.renglones[0]?.elegido === "PLCSTPCJ6301C" && !!csv.aviso,
  );
  const foto = await leerArchivo({ nombre: "f.jpg", mime: "image/jpeg", base64: b64("x") });
  comprobar(
    "foto sin llave: nada inventado y lo avisa",
    foto.renglones.length === 0 && !!foto.aviso?.includes("OPENAI_API_KEY"),
  );
  const { PDFDocument, StandardFonts } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const pag = doc.addPage();
  const fuente = await doc.embedFont(StandardFonts.Helvetica);
  pag.drawText("PEDIDO", { x: 50, y: 700, font: fuente, size: 12 });
  pag.drawText("CAMISAS BLANCAS 5 TALLA GRANDE", { x: 50, y: 680, font: fuente, size: 12 });
  const pdf = await leerArchivo({
    nombre: "p.pdf",
    mime: "application/pdf",
    base64: Buffer.from(await doc.save()).toString("base64"),
  });
  comprobar(
    "PDF con texto: lee el renglón de la servilleta",
    pdf.renglones.length === 1 && pdf.renglones[0].piezas === 5 && pdf.renglones[0].talla === "0L",
    JSON.stringify(pdf.renglones.map((r) => [r.textoOriginal, r.talla, r.piezas])),
  );
  const vacio = await leerArchivo({
    nombre: "v.pdf",
    mime: "application/pdf",
    base64: Buffer.from(await (await PDFDocument.create()).save()).toString("base64"),
  }).catch(() => null);
  comprobar("PDF sin texto: avisa que se tome foto", !!vacio?.aviso, vacio?.aviso ?? "");
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
