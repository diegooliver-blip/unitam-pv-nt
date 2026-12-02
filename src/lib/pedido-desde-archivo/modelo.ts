import type { RenglonExtraido } from "./tipos";

/* v49 · El paso con modelo de lenguaje: leer la foto (o el texto de un
 * documento) y devolver los renglones en JSON estricto. Mismo proveedor y
 * misma llave que RENO (`OPENAI_API_KEY`, `RENO_MODEL`; ver cerebro.ts). El
 * modelo NO recibe el catálogo ni precios: sólo transcribe. El emparejado con
 * modelos reales lo hace `emparejar.ts`, determinista.
 *
 * Lo que devuelve el modelo se sanea (`sanearExtraidos`): un número que no
 * aparece en el texto del renglón no se acepta como piezas — el modelo no
 * puede inventar cantidades. */

const URL_OPENAI = "https://api.openai.com/v1/chat/completions";
export const MODELO_DEFAULT = "gpt-5.5";

const INSTRUCCIONES = `Eres quien lee pedidos de uniformes en el mostrador de UNITAM (México).
Te pasan una foto (puede ser una servilleta escrita a mano) o el texto de un documento con el pedido de un cliente.
Transcribe CADA renglón de prenda pedida. No inventes nada: si un dato no está escrito, pon null.
Devuelve SOLO JSON: {"renglones":[{"textoOriginal":"el renglón tal como está escrito","descripcion":"la prenda y lo que diga de ella (o el código de modelo si lo hay)","color":"color escrito o null","talla":"talla tal como está escrita (CH, M, G, XL, 38, grande...) o null","piezas":número entero o null,"genero":"dama"|"caballero"|"unisex"|null}]}
- «talla grande», «G», «mediana», «M», «38» son tallas; el número suelto de cantidad son piezas.
- Si no sabes si un número es talla o piezas, pon ese campo en null.
- genero sólo si el texto lo dice (dama, mujer, caballero, hombre) o la prenda es blusa (dama).
- Ignora encabezados, totales, precios, nombres, teléfonos y direcciones: no los transcribas.`;

const texto = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : null;

/** Lo que devolvió el modelo → renglones válidos; lo dudoso queda null. */
export function sanearExtraidos(json: unknown, exigirPiezasEnTexto: boolean): RenglonExtraido[] {
  const lista =
    json && typeof json === "object" && Array.isArray((json as { renglones?: unknown }).renglones)
      ? ((json as { renglones: unknown[] }).renglones ?? [])
      : [];
  const r: RenglonExtraido[] = [];
  for (const x of lista.slice(0, 200)) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const original = texto(o["textoOriginal"]) ?? texto(o["descripcion"]);
    if (!original) continue;
    let piezas =
      typeof o["piezas"] === "number" &&
      Number.isInteger(o["piezas"]) &&
      o["piezas"] > 0 &&
      o["piezas"] <= 9999
        ? o["piezas"]
        : null;
    if (piezas !== null && exigirPiezasEnTexto && !new RegExp(`\\b${piezas}\\b`).test(original))
      piezas = null;
    const g = o["genero"];
    r.push({
      textoOriginal: original,
      descripcion: texto(o["descripcion"]) ?? original,
      color: texto(o["color"]),
      talla: texto(o["talla"]),
      piezas,
      genero: g === "dama" || g === "caballero" || g === "unisex" ? g : null,
    });
  }
  return r;
}

export type EntradaModelo = { texto: string } | { imagenDataUrl: string };

/** Llama al modelo. Nunca lanza: devuelve los renglones o el motivo. */
export async function extraerConModelo(
  entrada: EntradaModelo,
  llave: string,
  modelo: string = MODELO_DEFAULT,
): Promise<{ renglones: RenglonExtraido[] } | { error: string }> {
  const contenido =
    "texto" in entrada
      ? [{ type: "text", text: `Pedido:\n${entrada.texto.slice(0, 20_000)}` }]
      : [
          { type: "text", text: "Lee el pedido de esta imagen." },
          { type: "image_url", image_url: { url: entrada.imagenDataUrl, detail: "high" } },
        ];
  let r: Response;
  try {
    r = await fetch(URL_OPENAI, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${llave}` },
      body: JSON.stringify({
        model: modelo,
        messages: [
          { role: "system", content: INSTRUCCIONES },
          { role: "user", content: contenido },
        ],
        response_format: { type: "json_object" },
        max_completion_tokens: 4000,
      }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch (e) {
    return { error: `sin red hacia el proveedor: ${String(e)}` };
  }
  if (!r.ok) return { error: `el proveedor respondió ${r.status}` };
  try {
    const cuerpo = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const crudo = cuerpo.choices?.[0]?.message?.content ?? "";
    // Una foto no trae texto propio contra el cual comprobar: el renglón que
    // transcribe el modelo es la única evidencia, y contra él se comprueba.
    return { renglones: sanearExtraidos(JSON.parse(crudo), true) };
  } catch {
    return { error: "el proveedor no devolvió JSON válido" };
  }
}
