/* LA PRENDA CON SUS LOGOTIPOS, RASTERIZADA PARA EL PDF.
 *
 * ES LA MISMA COMPOSICIÓN QUE `BordadoCompuesto` (las 4 vistas, el editor):
 * la foto de la vista y, encima, cada logotipo centrado en `encuadreEnVista`
 * con el ancho de `anchoDelBordadoPct` (o `anchoTextoPct` para un texto) y su
 * giro. Las dos leen el arte con `arteDelCompuesto`, que vive aquí y que
 * `BordadoCompuesto` también usa: si un día cambia qué imagen se pinta, cambia
 * en la pantalla y en el papel a la vez.
 *
 * SÓLO NAVEGADOR: necesita `<canvas>` e `Image`. Lo llama `DescargaPdf` antes
 * de generar y le pasa el resultado al generador por `rendersDePrenda`.
 *
 * LO QUE NO SE PUEDE DIBUJAR SE DICE. Sin foto del modelo, con una foto o un
 * arte que el navegador no deja copiar (CORS del blob de logotipos), la vista
 * sale con `png: null` y su motivo, y el PDF la marca PENDIENTE. No se pinta
 * una prenda genérica en su lugar. */
import { encuadreEnVista, type PosicionPrevia } from "@/lib/bordado";
import { bordadosDeRenglon, type Eleccion, type Partida } from "@/lib/calculo";
import { fotoDe } from "@/lib/fotos";
import { urlArteLogo } from "@/lib/logos-norte-url";
import { vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { anchoDelBordadoPct, VISTAS_ORDEN } from "@/components/flujo/paso3/vistas";
import { anchoTextoPct } from "@/components/erp/TextoEnLaPrenda";
import type { RenderDePrenda, VistaRasterizada } from "@/lib/pdf/entrada";

/** El arte que se pinta de una posición en la composición: el del cliente
 *  (data URL) o el del índice de UNITAM. `null` para texto o posición vacía. */
export function arteDelCompuesto(e: Eleccion): string | null {
  if (e.modo !== "imagen" || !e.logo) return null;
  if (e.arteDelCliente) return e.logoNombre.startsWith("data:") ? e.logoNombre : null;
  return urlArteLogo(e.logo);
}

type Renglon = Partida["renglones"][number];

/** Las tallas agrupadas por lo que llevan bordado (como las 4 vistas). */
export function gruposPorBordado(p: Partida): { tallas: string[]; renglon: Renglon }[] {
  const grupos = new Map<string, { tallas: string[]; renglon: Renglon }>();
  for (const r of p.renglones) {
    if (bordadosDeRenglon(r).length === 0) continue;
    const llave = JSON.stringify(
      Object.entries(r.elecciones)
        .map(([pos, e]) => [pos, e.modo, e.logo, e.logoNombre, e.tamano, e.texto])
        .sort(),
    );
    const g = grupos.get(llave);
    if (g) g.tallas.push(r.talla);
    else grupos.set(llave, { tallas: [r.talla], renglon: r });
  }
  return [...grupos.values()];
}

const ANCHO = 600;
const ALTO = 800;

function cargar(src: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => {
    const img = new Image();
    if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => ok(null);
    img.src = src;
  });
}

/** Las vistas que se dibujan de un renglón: siempre el frente, y además cada
 *  vista donde haya una posición (la espalda, cuando la lleva). */
function vistasDe(renglon: Renglon): string[] {
  const usadas = new Set(
    posicionesParaDibujar(renglon.elecciones, renglon.sku).map((p) => vistaDeLaPosicion(p)),
  );
  return VISTAS_ORDEN.filter((v) => v === "Frente" || usadas.has(v));
}

async function componer(
  fotoSrc: string,
  vista: string,
  vistaMostrada: string,
  renglon: Renglon,
): Promise<VistaRasterizada> {
  const foto = await cargar(fotoSrc);
  if (!foto) return { vista, png: null, motivo: "La foto de la prenda no se pudo cargar." };
  const lienzo = document.createElement("canvas");
  lienzo.width = ANCHO;
  lienzo.height = ALTO;
  const ctx = lienzo.getContext("2d");
  if (!ctx) return { vista, png: null, motivo: "El navegador no dio un lienzo para dibujar." };

  /* object-cover, como el <img> de BordadoCompuesto. */
  const escala = Math.max(ANCHO / foto.naturalWidth, ALTO / foto.naturalHeight);
  const fw = foto.naturalWidth * escala;
  const fh = foto.naturalHeight * escala;
  ctx.drawImage(foto, (ANCHO - fw) / 2, (ALTO - fh) / 2, fw, fh);

  const faltas: string[] = [];
  const enEstaVista: PosicionPrevia[] = posicionesParaDibujar(
    renglon.elecciones,
    renglon.sku,
  ).filter((p) => vistaDeLaPosicion(p) === vista);
  for (const pos of enEstaVista) {
    const e = renglon.elecciones[pos.clave];
    if (!e) continue;
    const enc = encuadreEnVista(pos, vistaMostrada);
    /* El PDF dibuja el texto base (abajo), así que se mide el texto base: sin
     * `piezaEnVista`, que sólo enfoca la previa de la pantalla. */
    const anchoTexto =
      e.modo === "texto"
        ? anchoTextoPct(pos, { ...e.texto, piezaEnVista: undefined }, vistaMostrada)
        : null;
    const w = ((anchoTexto ?? anchoDelBordadoPct(pos, e, vistaMostrada)) / 100) * ANCHO;
    ctx.save();
    ctx.translate((enc.xPct / 100) * ANCHO, (enc.yPct / 100) * ALTO);
    ctx.rotate((enc.giroGrados * Math.PI) / 180);
    const src = arteDelCompuesto(e);
    if (src) {
      const arte = await cargar(src);
      if (arte && arte.naturalWidth > 0) {
        const h = (arte.naturalHeight / arte.naturalWidth) * w;
        /* El mismo relieve de puntada que la pantalla (Safari lo ignora). */
        ctx.filter = "saturate(1.25) contrast(1.08) drop-shadow(0 2px 3px rgba(0,0,0,0.35))";
        ctx.drawImage(arte, -w / 2, -h / 2, w, h);
      } else {
        faltas.push(`el arte de ${pos.nombre} no se pudo copiar al documento`);
      }
    } else if (e.modo === "texto" && e.texto.texto.trim()) {
      const renglones = e.texto.texto.split("\n").filter((l) => l.trim());
      const familia = e.texto.fuente === "Cursiva" ? "cursive" : "sans-serif";
      ctx.fillStyle = e.texto.colorHex;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      let t = 40;
      ctx.font = `bold ${t}px ${familia}`;
      const mas = Math.max(...renglones.map((l) => ctx.measureText(l).width), 1);
      t = Math.max(6, Math.floor((t * w) / mas));
      ctx.font = `bold ${t}px ${familia}`;
      renglones.forEach((l, i) => {
        ctx.fillText(l, 0, (i - (renglones.length - 1) / 2) * t * 1.15);
      });
    }
    ctx.restore();
  }

  try {
    const png = lienzo.toDataURL("image/png");
    return faltas.length > 0
      ? { vista, png, motivo: `Incompleta: ${faltas.join("; ")}.` }
      : { vista, png };
  } catch {
    return {
      vista,
      png: null,
      motivo: "El navegador no deja copiar una de las imágenes al documento.",
    };
  }
}

/** Una composición por partida y por combinación de bordados, con el frente y
 *  cada vista que lleve posiciones. Las partidas sin bordado no se componen. */
export async function rasterizarPrendas(partidas: readonly Partida[]): Promise<RenderDePrenda[]> {
  const salida: RenderDePrenda[] = [];
  for (const [i, p] of partidas.entries()) {
    const foto = fotoDe(p.modelo);
    for (const g of gruposPorBordado(p)) {
      const vistas: VistaRasterizada[] = [];
      for (const v of vistasDe(g.renglon)) {
        if (!foto) {
          vistas.push({ vista: v, png: null, motivo: "Foto real del modelo pendiente." });
          continue;
        }
        const propia = foto.vistas.find((x) => x[0] === v)?.[1];
        vistas.push(await componer(propia ?? foto.principal, v, propia ? v : "Frente", g.renglon));
      }
      salida.push({ partida: i, tallas: g.tallas, vistas });
    }
  }
  return salida;
}
