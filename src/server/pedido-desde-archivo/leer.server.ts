import { entornoServidor } from "@/lib/entorno-servidor";
import {
  emparejarRenglon,
  leerPedidoDeTexto,
  leerRenglonDeTexto,
  normalizarTalla,
} from "@/lib/pedido-desde-archivo/emparejar";
import { textoDeHoja } from "@/lib/pedido-desde-archivo/hoja";
import { extraerConModelo, MODELO_DEFAULT } from "@/lib/pedido-desde-archivo/modelo";
import type {
  ArchivoParaLeer,
  RenglonExtraido,
  RenglonLeido,
  ResultadoLectura,
} from "@/lib/pedido-desde-archivo/tipos";

/* v49 · Del archivo al resultado. Vive aparte del server function para que
 * xlsx, mammoth y pdfjs nunca lleguen al paquete del navegador.
 *
 * Camino: archivo → texto (o imagen) → modelo de lenguaje (sólo transcribe)
 * → emparejar con el catálogo real (determinista). Sin llave o sin red, los
 * documentos se leen con el lector determinista y la foto no se lee: se
 * dice en `aviso`, nunca se rellena a ojo. */

export const MIMES = {
  imagen: ["image/jpeg", "image/png", "image/webp", "image/gif"],
  pdf: ["application/pdf"],
  word: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  excel: [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-excel",
    "text/csv",
  ],
  texto: ["text/plain"],
} as const;

type Fuente = ResultadoLectura["fuente"];

export const fuenteDe = (mime: string): Fuente | null => {
  for (const [f, ms] of Object.entries(MIMES))
    if ((ms as readonly string[]).includes(mime)) return f as Fuente;
  return null;
};

const MAX_PAGINAS_PDF = 10;

async function textoDePdf(bytes: Uint8Array): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const tarea = pdfjs.getDocument({ data: bytes.slice() });
  const doc = await tarea.promise;
  const lineas: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, MAX_PAGINAS_PDF); i++) {
    const pagina = await doc.getPage(i);
    const contenido = await pagina.getTextContent();
    // Reagrupa por renglón (misma altura) para no pegar celdas de filas distintas.
    const porY = new Map<number, string[]>();
    for (const it of contenido.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      const y = Math.round(it.transform[5]);
      porY.set(y, [...(porY.get(y) ?? []), it.str.trim()]);
    }
    for (const y of [...porY.keys()].sort((a, b) => b - a)) lineas.push(porY.get(y)!.join(" | "));
  }
  await tarea.destroy();
  return lineas.join("\n");
}

async function textoDeWord(bytes: Uint8Array): Promise<string> {
  const mammoth = await import("mammoth");
  const r = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
  return r.value;
}

/** Contrasta lo del modelo con el lector determinista sobre el MISMO
 * renglón: si los dos leen piezas o talla distintas, ninguna se toma. */
function contrastar(e: RenglonExtraido): { e: RenglonExtraido; dudas: string[] } {
  const d = leerRenglonDeTexto(e.textoOriginal);
  const dudas: string[] = [];
  let { piezas, talla } = e;
  if (piezas !== null && d.piezas !== null && piezas !== d.piezas) {
    dudas.push(`La cantidad no está clara (${piezas} o ${d.piezas}); confírmala.`);
    piezas = null;
  }
  const tm = normalizarTalla(talla);
  if (tm && d.talla && tm !== d.talla) {
    dudas.push(`La talla no está clara (${tm} o ${d.talla}); confírmala.`);
    talla = null;
  }
  return { e: { ...e, piezas, talla }, dudas };
}

const emparejarTodos = (es: RenglonExtraido[]): RenglonLeido[] =>
  es.map((x, i) => {
    const { e, dudas } = contrastar(x);
    return emparejarRenglon(e, `r${i + 1}`, dudas);
  });

export async function leerArchivo(archivo: ArchivoParaLeer): Promise<ResultadoLectura> {
  const t0 = Date.now();
  const fuente = fuenteDe(archivo.mime);
  if (!fuente)
    return { renglones: [], aviso: "Ese tipo de archivo no se puede leer.", fuente: "texto" };
  const bytes = new Uint8Array(Buffer.from(archivo.base64, "base64"));
  const openai = entornoServidor().openai;
  const modelo = openai?.modelo ?? MODELO_DEFAULT;

  let resultado: ResultadoLectura;
  let conModelo = false;

  if (fuente === "imagen") {
    if (!openai) {
      resultado = {
        renglones: [],
        aviso:
          "Para leer fotos falta configurar el lector (OPENAI_API_KEY). Captura el pedido a mano o sube el documento.",
        fuente,
      };
    } else {
      const r = await extraerConModelo(
        { imagenDataUrl: `data:${archivo.mime};base64,${archivo.base64}` },
        openai.llave,
        modelo,
      );
      conModelo = "renglones" in r;
      resultado =
        "renglones" in r
          ? {
              renglones: emparejarTodos(r.renglones),
              aviso: r.renglones.length ? null : "No encontré prendas en la foto.",
              fuente,
            }
          : {
              renglones: [],
              aviso: `No se pudo leer la foto ahora (${r.error}). Inténtalo otra vez o captúralo a mano.`,
              fuente,
            };
    }
  } else {
    let texto = "";
    try {
      texto =
        fuente === "pdf"
          ? await textoDePdf(bytes)
          : fuente === "word"
            ? await textoDeWord(bytes)
            : fuente === "excel"
              ? textoDeHoja(bytes)
              : new TextDecoder().decode(bytes);
    } catch {
      return {
        renglones: [],
        aviso: "El archivo está dañado o protegido; no se pudo abrir.",
        fuente,
      };
    }
    if (!texto.trim()) {
      resultado = {
        renglones: [],
        aviso:
          fuente === "pdf"
            ? "El PDF no trae texto (parece escaneado). Tómale foto a la hoja y súbela como imagen."
            : "El archivo no trae texto.",
        fuente,
      };
    } else {
      const deterministas = leerPedidoDeTexto(texto);
      const r = openai ? await extraerConModelo({ texto }, openai.llave, modelo) : null;
      if (r && "renglones" in r && r.renglones.length) {
        conModelo = true;
        resultado = { renglones: emparejarTodos(r.renglones), aviso: null, fuente };
      } else {
        const motivo = !openai
          ? "sin lector con IA configurado"
          : r && "error" in r
            ? r.error
            : "el lector con IA no encontró prendas";
        resultado = {
          renglones: deterministas,
          aviso: deterministas.length
            ? `Leído sin IA (${motivo}): revisa cada renglón.`
            : `No encontré prendas en el archivo (${motivo}).`,
          fuente,
        };
      }
    }
  }

  // Sin datos del cliente: sólo forma y conteos.
  console.log(
    JSON.stringify({
      evento: "leer-pedido-de-archivo",
      fuente,
      bytes: bytes.length,
      conModelo,
      renglones: resultado.renglones.length,
      elegidos: resultado.renglones.filter((x) => x.elegido).length,
      ms: Date.now() - t0,
    }),
  );
  return resultado;
}
