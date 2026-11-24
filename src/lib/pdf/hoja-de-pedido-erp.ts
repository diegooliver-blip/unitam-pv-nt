import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import type { PedidoDelErp } from "@/lib/erp/contrato-bridge";
import { esPrenda, fechaCorta, resumirPedido } from "@/lib/historial-de-pedidos";
import { pesos } from "./dinero";
import {
  ALTO_PAGINA,
  ANCHO_PAGINA,
  ANCHO_UTIL,
  LINEA,
  MARGEN,
  TENUE,
  TINTA,
  aWinAnsi,
  partirEnRenglones,
} from "./hoja";

/* LA HOJA DE UN PEDIDO DEL HISTORIAL (Diego, 2026-11-24).
 *
 * No hay PDF guardado de ningún pedido: ni el NT lo guarda ni la plataforma
 * (el PDF del cierre se genera y se descarga, no se archiva). Así que la hoja
 * se REGENERA de lo que el ERP tiene del pedido (spu_Pedidos_Sel: encabezado,
 * pvPedMod, pvPedKitLog, pvPedNombre, pvpedobserv) y de la imagen publicada de
 * cada logotipo. Lo que no está se dice en la hoja («Sin …»), no se rellena.
 * Lo que el adaptador del bridge NO copia a propósito (RFC, dirección,
 * correos del encabezado) tampoco sale aquí. */

export type ClienteDeLaHoja = { clave: string; nombre: string };

const ALTO_RENGLON = 13;

class Hoja {
  pagina!: PDFPage;
  y = 0;
  numero = 0;
  constructor(
    readonly doc: PDFDocument,
    readonly f: PDFFont,
    readonly b: PDFFont,
    readonly pie: string,
  ) {
    this.nueva();
  }
  nueva() {
    this.pagina = this.doc.addPage([ANCHO_PAGINA, ALTO_PAGINA]);
    this.numero += 1;
    this.y = ALTO_PAGINA - MARGEN;
    this.pagina.drawText(aWinAnsi(`${this.pie} · hoja ${this.numero}`), {
      x: MARGEN,
      y: MARGEN / 2,
      size: 7,
      font: this.f,
      color: TENUE,
    });
  }
  sitio(alto: number) {
    if (this.y - alto < MARGEN) this.nueva();
  }
  texto(
    s: string,
    o: { x?: number; size?: number; bold?: boolean; color?: typeof TINTA; ancho?: number } = {},
  ) {
    const size = o.size ?? 9;
    const font = o.bold ? this.b : this.f;
    const x = o.x ?? MARGEN;
    for (const r of partirEnRenglones(s, font, size, o.ancho ?? ANCHO_UTIL - (x - MARGEN))) {
      this.sitio(size + 4);
      this.pagina.drawText(r, { x, y: this.y - size, size, font, color: o.color ?? TINTA });
      this.y -= size + 4;
    }
  }
  raya() {
    this.sitio(8);
    this.y -= 4;
    this.pagina.drawLine({
      start: { x: MARGEN, y: this.y },
      end: { x: ANCHO_PAGINA - MARGEN, y: this.y },
      thickness: 0.6,
      color: LINEA,
    });
    this.y -= 6;
  }
}

/** Genera la hoja. `imagenes`: PNG del logotipo por clave (`null` = no se
 *  pudo bajar; la hoja lo declara). */
export async function generarHojaDePedidoErp(
  p: PedidoDelErp,
  cliente: ClienteDeLaHoja,
  imagenes: ReadonlyMap<string, Uint8Array | null>,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Pedido ${p.serie}${p.folio}`);
  doc.setCreator("UNITAM PV-NT");
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const b = await doc.embedFont(StandardFonts.HelveticaBold);
  const folio = `${p.serie}${p.folio}`;
  const h = new Hoja(doc, f, b, `Pedido ${folio} · regenerado de los datos del ERP`);
  const r = resumirPedido(p);

  /* Encabezado. */
  h.texto(`HOJA DE PEDIDO ${folio}`, { size: 16, bold: true });
  h.texto(
    `${fechaCorta(p.fecha)} · Sucursal ${p.sucursal || "sin dato"} · Estatus: ${p.estatus || p.status || "sin dato"}${
      r.fast === true ? " · PEDIDO FAST" : ""
    }`,
    { color: TENUE },
  );
  h.y -= 4;
  h.texto(`Cliente: ${cliente.clave}${cliente.nombre ? ` · ${cliente.nombre}` : ""}`, {
    bold: true,
  });
  h.texto(
    `${r.prendas} ${r.prendas === 1 ? "partida" : "partidas"} de prenda · ${r.piezas} ${r.piezas === 1 ? "pieza" : "piezas"} · Total ${pesos(p.total)}`,
  );
  h.raya();

  /* Logotipos, con su imagen si está publicada. */
  h.texto("LOGOTIPOS", { bold: true, size: 10 });
  if (r.logos.length === 0) h.texto("Este pedido no lleva logotipos.", { color: TENUE });
  for (const l of r.logos) {
    const bytes = l.logo ? imagenes.get(l.logo) : null;
    let img: PDFImage | null = null;
    if (bytes) {
      try {
        img = await doc.embedPng(bytes);
      } catch {
        img = null;
      }
    }
    const lado = 64;
    h.sitio(lado + 8);
    const y0 = h.y;
    if (img) {
      const e = img.scaleToFit(lado, lado);
      h.pagina.drawImage(img, { x: MARGEN, y: y0 - e.height, width: e.width, height: e.height });
    } else {
      h.pagina.drawRectangle({
        x: MARGEN,
        y: y0 - lado,
        width: lado,
        height: lado,
        borderColor: LINEA,
        borderWidth: 0.8,
      });
      h.pagina.drawText("Sin imagen", {
        x: MARGEN + 10,
        y: y0 - lado / 2,
        size: 7,
        font: f,
        color: TENUE,
      });
    }
    const x = MARGEN + lado + 12;
    h.texto(`${l.logo || "Sin clave"} · ${l.descripcion || "sin descripción"}`, { x, bold: true });
    h.texto(`Posiciones: ${l.posiciones.join(", ") || "sin dato"}`, { x });
    h.texto(`En ${l.piezas} ${l.piezas === 1 ? "pieza" : "piezas"}`, { x, color: TENUE });
    h.y = Math.min(h.y, y0 - lado - 8);
  }
  h.raya();

  /* Partidas. */
  h.texto("PARTIDAS", { bold: true, size: 10 });
  const cols = [MARGEN, MARGEN + 30, MARGEN + 120, MARGEN + 330, MARGEN + 380, MARGEN + 430];
  const col = (i: number) => cols[i] ?? ANCHO_PAGINA - MARGEN;
  const tit = ["#", "Modelo", "Descripción", "Talla", "Cant.", "Lista"];
  h.sitio(ALTO_RENGLON);
  tit.forEach((t, i) =>
    h.pagina.drawText(t, { x: col(i), y: h.y - 8, size: 8, font: b, color: TENUE }),
  );
  h.y -= ALTO_RENGLON;
  for (const x of p.partidas) {
    h.sitio(ALTO_RENGLON);
    const celdas = [x.numPart, x.clave, x.descripcion, x.talla, String(x.cantidad), x.lista];
    celdas.forEach((c, i) => {
      const ancho = col(i + 1) - col(i) - 4;
      const [primero = ""] = partirEnRenglones(c || "—", f, 8, ancho);
      h.pagina.drawText(primero, { x: col(i), y: h.y - 8, size: 8, font: f, color: TINTA });
    });
    h.y -= ALTO_RENGLON;
    if (esPrenda(x.clase)) {
      for (const l of x.logos)
        h.texto(
          `Logotipo ${l.logo} en ${l.descripcionPosicion || l.posicion}${l.claveTamano ? ` · tamaño ${l.claveTamano}` : ""}`,
          { x: col(1), size: 7.5, color: TENUE },
        );
      for (const t of x.textos)
        h.texto(
          `Texto: ${t.renglones
            .map((y) => {
              const extra = [y.letra && `letra ${y.letra}`, y.color && `hilo ${y.color}`].filter(
                Boolean,
              );
              return extra.length ? `${y.texto} [${extra.join(", ")}]` : y.texto;
            })
            .join(
              " / ",
            )}${t.cantidad != null ? ` · ${t.cantidad} pz` : ""}${t.mangaCorta ? " · manga corta" : ""}`,
          { x: col(1), size: 7.5, color: TENUE },
        );
      if ((x.piezasMangaCorta ?? 0) > 0 && x.textos.length === 0)
        h.texto(`Manga corta: ${x.piezasMangaCorta} pz`, { x: col(1), size: 7.5, color: TENUE });
    }
  }
  h.raya();

  /* Observaciones. */
  h.texto("OBSERVACIONES", { bold: true, size: 10 });
  if (p.observaciones === undefined) h.texto("Sin dato: no se leyeron.", { color: TENUE });
  else h.texto(p.observaciones?.trim() || "Sin observaciones.", { color: TENUE });
  for (const o of p.observacionesDeLogos ?? [])
    if (o.observaciones.trim()) h.texto(`${o.logo}: ${o.observaciones.trim()}`, { color: TENUE });
  h.y -= 6;
  h.texto(
    "Hoja regenerada de los datos del ERP. No incluye la firma ni la vista del bordado: el ERP no las guarda.",
    { size: 7, color: rgb(0.42, 0.42, 0.46) },
  );
  return doc.save();
}
