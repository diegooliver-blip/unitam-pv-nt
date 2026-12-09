/* LA PRENDA CON SUS LOGOTIPOS Y TEXTOS, RASTERIZADA PARA EL PDF.
 *
 * D1 de la previa (2026-11-23): cada logotipo y cada texto se dibuja en SU
 * caja de `escenaDePrenda` (`escena-del-pdf.ts`), la misma fuente que la
 * pantalla: mismo punto, misma escala cm→% con la talla, el texto anclado a
 * su logo con el lado/separación de la colaboradora. El texto pasa por el
 * satín del motor (`texto-a-bordado*.ts`) con la letra, el hilo y la medida
 * ERP de cada renglón; el logotipo usa la vista HD ya calculada en pantalla
 * si existe y, si no, el arte de `arteDelCompuesto` (el que también usa
 * `BordadoCompuesto`).
 *
 * SÓLO NAVEGADOR: necesita `<canvas>` e `Image`. Lo llama `DescargaPdf` antes
 * de generar y le pasa el resultado al generador por `rendersDePrenda`.
 *
 * LO QUE NO SE PUEDE DIBUJAR SE DICE. Sin foto del modelo, con una foto o un
 * arte que el navegador no deja copiar (CORS del blob de logotipos), la vista
 * sale con `png: null` y su motivo, y el PDF la marca PENDIENTE. No se pinta
 * una prenda genérica en su lugar. */
import { bordadosDeRenglon, type Eleccion, type Partida } from "@/lib/calculo";
import { fotoDe } from "@/lib/fotos";
import { urlArteLogo } from "@/lib/logos-norte-url";
import { vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { VISTAS_ORDEN } from "@/components/flujo/paso3/vistas";
import type { Escena } from "@/lib/escena-de-prenda";
import type { VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import { cuentaDeBordados, escenasDelRenglon, textoABordarDelPdf } from "@/lib/pdf/escena-del-pdf";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import { lienzoDelTexto, type TextoABordar } from "@/lib/texto-a-bordado";
import { textoABordado, urlDelTexto } from "@/lib/texto-a-bordado-navegador";
import { mejorVistaBordadaLista } from "@/lib/bordado/vista-bordada";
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
  /* Cada grupo de piezas de la talla (2026-12-09), no sólo el activo. */
  for (const r of renglonesPorGrupo(p.renglones)) {
    if (bordadosDeRenglon(r).length === 0) continue;
    const llave = JSON.stringify(
      Object.entries(r.elecciones)
        .map(([pos, e]) => [pos, e.modo, e.logo, e.logoNombre, e.tamano, e.texto])
        .sort(),
    );
    const g = grupos.get(llave);
    if (g) {
      if (!g.tallas.includes(r.talla)) g.tallas.push(r.talla);
    }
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
function vistasDe(renglon: Renglon): VistaDeLaPrenda[] {
  const usadas = new Set(
    posicionesParaDibujar(renglon.elecciones, renglon.sku).map((p) => vistaDeLaPosicion(p)),
  );
  return VISTAS_ORDEN.filter((v) => v === "Frente" || usadas.has(v));
}

/** Una capa RGBA del motor a un lienzo (para `drawImage`). */
function capa(data: Uint8ClampedArray, w: number, h: number): HTMLCanvasElement | null {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  if (!x) return null;
  const d = x.createImageData(w, h);
  d.data.set(data);
  x.putImageData(d, 0, 0);
  return c;
}

/** El texto bordado (satín del motor, como la pantalla) dentro de su caja de
 *  la escena. `anchoPx` = ancho de la caja en el lienzo; el bloque mide
 *  `anchoCm`, así que px/cm sale de ahí y el aire de acentos queda fuera de
 *  la caja (arriba y abajo), igual que en `TextoEnLaPrenda`. Sin satín (el
 *  motor falló), el texto plano con la letra, el hilo y la medida de cada
 *  renglón (`urlDelTexto`). Devuelve qué se dibujó. */
async function dibujarTexto(
  ctx: CanvasRenderingContext2D,
  t: TextoABordar,
  anchoPx: number,
): Promise<"satin" | "plano" | null> {
  const k = anchoPx / t.anchoCm;
  const arriba = -(t.altoCm / 2 + t.aireArribaCm) * k;
  const altoTotal = (t.altoCm + t.aireArribaCm + t.aireAbajoCm) * k;
  const b = await textoABordado(t).catch(() => null);
  const l = lienzoDelTexto(t);
  if (b && l) {
    const s = anchoPx / l.anchoPx;
    const ent = capa(b.entorno, b.anchoEntorno, b.altoEntorno);
    const hilo = capa(b.hilo, l.anchoPx, l.altoPx);
    if (hilo) {
      if (ent)
        ctx.drawImage(
          ent,
          -anchoPx / 2 - b.margen * s,
          arriba - b.margen * s,
          b.anchoEntorno * s,
          b.altoEntorno * s,
        );
      ctx.drawImage(hilo, -anchoPx / 2, arriba, anchoPx, altoTotal);
      return "satin";
    }
  }
  const url = await urlDelTexto(t);
  const img = url ? await cargar(url) : null;
  if (!img) return null;
  ctx.drawImage(img, -anchoPx / 2, arriba, anchoPx, altoTotal);
  return "plano";
}

/** `w×h` del arte dentro de la caja, sin deformar (object-contain). */
function contener(nw: number, nh: number, cw: number, ch: number): [number, number] {
  if (!(nw > 0) || !(nh > 0)) return [cw, ch];
  const s = Math.min(cw / nw, ch / nh);
  return [nw * s, nh * s];
}

async function componer(
  fotoSrc: string,
  vista: VistaDeLaPrenda,
  escena: Escena,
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

  const faltas: string[] = escena.avisos.filter((a) => /no tiene lugar/.test(a));
  /* D1: cada caja sale de la escena (la misma de la pantalla), en su z-orden:
   * logotipos abajo, textos encima. */
  for (const it of [...escena.items].sort((a, b) => a.z - b.z)) {
    const e = renglon.elecciones[it.clave];
    if (!e) continue;
    const w = (it.cajaPct.ancho / 100) * ANCHO;
    const h = (it.cajaPct.alto / 100) * ALTO;
    ctx.save();
    ctx.translate((it.cajaPct.cx / 100) * ANCHO, (it.cajaPct.cy / 100) * ALTO);
    ctx.rotate((it.giroGrados * Math.PI) / 180);
    if (it.tipo === "texto") {
      const t = textoABordarDelPdf({ ...e.texto, piezaEnVista: undefined });
      const hecho = t ? await dibujarTexto(ctx, t, w) : null;
      if (!hecho) faltas.push(`el texto de ${it.clave} no se pudo dibujar`);
      else if (hecho === "plano") faltas.push(`el texto de ${it.clave} va plano (sin satín)`);
    } else {
      const src = arteDelCompuesto(e);
      /* La vista HD ya calculada en pantalla, si la hay; si no, el arte. */
      const hd = src ? mejorVistaBordadaLista(src) : null;
      const arte = (hd ? await cargar(hd.url) : null) ?? (src ? await cargar(src) : null);
      if (arte && arte.naturalWidth > 0) {
        const [aw, ah] = contener(arte.naturalWidth, arte.naturalHeight, w, h);
        /* El mismo relieve de puntada que la pantalla (Safari lo ignora). */
        if (!hd)
          ctx.filter = "saturate(1.25) contrast(1.08) drop-shadow(0 2px 3px rgba(0,0,0,0.35))";
        ctx.drawImage(arte, -aw / 2, -ah / 2, aw, ah);
      } else if (src) {
        faltas.push(`el arte de ${it.clave} no se pudo copiar al documento`);
      }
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
      const escenas = escenasDelRenglon({ ...g.renglon, modelo: p.modelo });
      for (const v of vistasDe(g.renglon)) {
        if (!foto) {
          vistas.push({ vista: v, png: null, motivo: "Foto real del modelo pendiente." });
          continue;
        }
        const propia = foto.vistas.find((x) => x[0] === v)?.[1];
        vistas.push(await componer(propia ?? foto.principal, v, escenas[v], g.renglon));
      }
      const cuenta = cuentaDeBordados(
        VISTAS_ORDEN.flatMap((v) => escenas[v].items.map((it) => ({ tipo: it.tipo }))),
      );
      salida.push({ partida: i, tallas: g.tallas, vistas, cuenta });
    }
  }
  return salida;
}
