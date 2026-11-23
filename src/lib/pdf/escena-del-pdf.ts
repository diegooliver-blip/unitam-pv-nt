/* LO PURO DEL DIBUJO DE LA PRENDA EN EL PDF (P5, 2026-11-23).
 *
 * D1 de la previa: el PDF pide sus cajas a `escenaDePrenda`, la MISMA fuente
 * que la pantalla, en vez de su propio `encuadreEnVista` + ancho en %. Aquí,
 * sin DOM (lo prueba `evals/datos/reglas-pdf-escena.ts`):
 *  - `bordadosDelRenglon`: las elecciones de un renglón → bordados de escena
 *    (logo con su medida/proporción/tamaño; texto con `lado`/`separacionCm`
 *    si la colaboradora los eligió).
 *  - `escenaDelRenglon`: la escena de una vista para ese renglón.
 *  - `textoABordarDelPdf`: el bloque de texto con la letra (familia aproximada
 *    de la previa), el hilo real y la medida del ERP de CADA renglón: lo que
 *    el satín de `texto-a-bordado*.ts` rasteriza.
 *  - `cuentaDeBordados`: «1 logotipo · 2 textos» (un texto no es logotipo). */
import { renglonEfectivo, type TextoBordado } from "@/lib/bordado";
import type { Eleccion } from "@/lib/calculo";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { HILOS_DISPONIBLES } from "@/lib/catalogo-hilos";
import { escenaDeLasVistas, type BordadoDeEscena, type Escena } from "@/lib/escena-de-prenda";
import type { VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import type { TextoABordar } from "@/lib/texto-a-bordado";
import { fuenteDeTexto, renglonesDeTexto } from "@/lib/texto-bordado";
import { familiaDeLaPrevia, medirBloquePorRenglon } from "@/lib/texto-junto-al-logo";

/** Lo que el texto puede traer de la colaboradora (D3). Opcional: si otro
 *  paquete aún no lo guarda, manda la descripción ERP. */
type ConLado = { lado?: "arriba" | "abajo" | null; separacionCm?: number | null };

/** Las elecciones que se DIBUJAN (la misma criba que la pantalla,
 *  `posicionesParaDibujar`) como bordados de la escena. */
export function bordadosDelRenglon(
  elecciones: Readonly<Record<string, Eleccion>>,
  sku: string,
): BordadoDeEscena[] {
  const claves = [...new Set(posicionesParaDibujar(elecciones, sku).map((p) => p.clave))];
  const out: BordadoDeEscena[] = [];
  for (const clave of claves) {
    const e = elecciones[clave];
    if (!e) continue;
    if (e.modo === "texto") {
      if (!e.texto.texto.trim()) continue;
      const t = e.texto as TextoBordado & ConLado;
      out.push({
        tipo: "texto",
        clave,
        texto: { ...e.texto, piezaEnVista: undefined },
        lado: t.lado ?? null,
        separacionCm: t.separacionCm ?? null,
      });
    } else if (e.modo === "imagen" && e.logo) {
      const a = e.arte;
      out.push({
        tipo: "logo",
        clave,
        anchoCm: a?.anchoCm ?? null,
        altoCm: a?.altoCm ?? null,
        proporcion: a?.anchoCm && a.altoCm ? a.altoCm / a.anchoCm : null,
        tamano: e.tamano,
      });
    }
  }
  return out;
}

/** Las cuatro escenas del renglón (una sola resolución para todas). */
export function escenasDelRenglon(r: {
  sku: string;
  talla: string;
  modelo?: string | null;
  elecciones: Readonly<Record<string, Eleccion>>;
}): Record<VistaDeLaPrenda, Escena> {
  return escenaDeLasVistas({
    sku: r.sku,
    modelo: r.modelo ?? null,
    talla: r.talla,
    bordados: bordadosDelRenglon(r.elecciones, r.sku),
  });
}

/** «#rrggbb» de un color del catálogo («rgb(247,214,231)» o hex); `null` si no
 *  se deja leer. Mismo arreglo que `TextoEnLaPrenda.colorDelRenglon` (el hilo
 *  rosa salía blanco: `colorHex` no lo actualiza el selector de hilo). */
function hexDelColor(c: string | null | undefined): string | null {
  const v = (c ?? "").trim();
  if (/^#?[0-9a-f]{6}$/i.test(v)) return v.startsWith("#") ? v : `#${v}`;
  const m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(v);
  if (!m) return null;
  return `#${[m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("")}`;
}

function colorDelRenglon(t: TextoBordado, i: number): string {
  const clave = renglonEfectivo(t, i).hiloClave;
  const rgb = clave ? HILOS_DISPONIBLES.find((h) => h.clave === clave)?.rgb : null;
  return hexDelColor(rgb) ?? hexDelColor(t.colorHex) ?? t.colorHex;
}

/** El bloque a bordar del PDF: cada renglón con su letra, su hilo y su medida
 *  del ERP; la caja con el mismo aire de acentos que la pantalla. `null` sin
 *  texto o sin medida. */
export function textoABordarDelPdf(texto: TextoBordado): TextoABordar | null {
  const lineas = renglonesDeTexto(texto.texto);
  if (lineas.length === 0) return null;
  const m = medirBloquePorRenglon(texto, lineas);
  if (!(m.anchoCm > 0) || !(m.altoCm > 0) || m.renglones.length === 0) return null;
  return {
    anchoCm: m.anchoCm,
    altoCm: m.altoCm,
    aireArribaCm: m.renglones[0]!.altoCm * 0.45,
    aireAbajoCm: m.renglones[m.renglones.length - 1]!.altoCm * 0.3,
    renglones: m.renglones.map((r) => ({
      linea: r.linea,
      familia: familiaDeLaPrevia(
        fuenteDeTexto(renglonEfectivo(texto, r.indice).tipoLetra)?.nombre,
        texto.fuente,
      ),
      colorHex: colorDelRenglon(texto, r.indice),
      altoCm: r.altoCm,
      anchoCm: r.anchoCm,
      arribaCm: r.arribaCm,
    })),
  };
}

/** «1 logotipo · 2 textos»: un texto NO es un logotipo. */
export function cuentaDeBordados(bordados: readonly { tipo: "logo" | "texto" }[]): string {
  const l = bordados.filter((b) => b.tipo === "logo").length;
  const t = bordados.filter((b) => b.tipo === "texto").length;
  const partes = [
    l > 0 ? `${l} ${l === 1 ? "logotipo" : "logotipos"}` : "",
    t > 0 ? `${t} ${t === 1 ? "texto" : "textos"}` : "",
  ].filter(Boolean);
  return partes.length ? partes.join(" · ") : "Sin bordado";
}
