/* LA HOJA DEL PEDIDO, RESUMIDA, PARA LLEVÁRSELA DESDE LA FIRMA (5.2).
 *
 * Diego, 21-oct: «hasta arriba agrega la opción de DESCARGAR EL PDF DEL
 * PEDIDO con la hoja del pedido resumida». Es la misma hoja de 5.1 en una
 * página: cliente, partidas (modelo, tallas, cantidades), personalización con
 * la miniatura de cada logotipo y su posición, y los totales.
 *
 * NO ES UN SEGUNDO GENERADOR. Usa el mismo papel que el PDF del pedido
 * (`Hoja`, sus fuentes, `aWinAnsi`) y el mismo formateo de dinero (`pesos`):
 * aquí ningún monto se opera, sólo se escribe lo que calculó el sistema
 * (`calcularTotales`, `importeDe`). Los montos nunca vienen del cliente.
 *
 * SE PUEDE BAJAR ANTES DE FIRMAR, y entonces lo dice en grande: «SIN FIRMAR ·
 * VISTA PREVIA» (placeholder honesto). Con firma, lleva el trazo y las huellas
 * de la evidencia. Descargarla no es consentir ni firmar: este módulo no
 * escribe nada del pedido, sólo lo lee.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Encabezado, Opciones, Partida, Totales } from "@/lib/calculo";
import { bordadosDeRenglon, importeDe, piezasDe } from "@/lib/calculo";
import { partidasPorGrupos } from "@/lib/personalizacion/grupos-de-piezas";
import { nombreDeLogo, esArteIncrustado, urlArteLogo } from "@/lib/logos-norte-url";
import { pesos, tasaEnPorCiento } from "./dinero";
import { ALERTA, ANCHO_PAGINA, ANCHO_UTIL, Hoja, LINEA, MARGEN, TENUE, aWinAnsi } from "./hoja";

export type EntradaHojaResumida = {
  encabezado: Encabezado;
  partidas: Partida[];
  opciones: Opciones;
  totales: Totales;
  /** PNG del trazo. `null` = todavía sin firmar: la hoja lo imprime así. */
  firmaPng: string | null;
  /** Huellas cortas de la evidencia, si ya hay firma. */
  huellas: { posicion: string; params: string } | null;
  emitidoEn: Date;
  /** v44 P7 · Avisos por prenda que se le dieron al cliente
   *  (`lineasParaElCliente`): una línea cada uno, antes de la firma. */
  avisos?: readonly string[] | undefined;
};

export const ROTULO_SIN_FIRMAR = "SIN FIRMAR · VISTA PREVIA";

export const nombreHojaResumida = (cliente: string, firmada: boolean): string => {
  const limpio = (cliente || "cliente").replace(/[^\p{L}\p{N}]+/gu, "_").slice(0, 40);
  return `UNITAM_hoja_del_pedido_${limpio}_${firmada ? "firmada" : "sin_firmar"}.pdf`;
};

/** Los bytes de una imagen: data URL directa o, si es clave del catálogo, su
 *  arte publicado. Si no llega en 4 s, no hay miniatura (se dice, no se
 *  rellena). */
async function bytesDeImagen(fuente: string): Promise<{ bytes: Uint8Array; png: boolean } | null> {
  try {
    if (esArteIncrustado(fuente)) {
      const [cab, datos] = fuente.split(",", 2);
      if (!datos || !/base64/.test(cab ?? "")) return null;
      const bin = atob(datos);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return { bytes, png: /image\/png/.test(cab ?? "") };
    }
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 4000);
    const r = await fetch(fuente, { signal: ctl.signal });
    clearTimeout(t);
    if (!r.ok) return null;
    const bytes = new Uint8Array(await r.arrayBuffer());
    return { bytes, png: bytes[0] === 0x89 };
  } catch {
    return null;
  }
}

function fuenteDeMiniatura(logo: string, logoNombre: string): string | null {
  if (esArteIncrustado(logoNombre)) return logoNombre;
  if (esArteIncrustado(logo)) return logo;
  const clave = logo.trim();
  if (!clave || clave === "ARTE-CLIENTE") return null;
  return urlArteLogo(clave);
}

export async function generarHojaResumida(e: EntradaHojaResumida): Promise<Uint8Array> {
  e = { ...e, partidas: partidasPorGrupos(e.partidas) }; // cada grupo de piezas, su renglón
  const doc = await PDFDocument.create();
  const fuentes = {
    normal: await doc.embedFont(StandardFonts.Helvetica),
    fuerte: await doc.embedFont(StandardFonts.HelveticaBold),
    mono: await doc.embedFont(StandardFonts.Courier),
  };
  const firmada = e.firmaPng != null;
  doc.setTitle(aWinAnsi(`Hoja del pedido · ${e.encabezado.cliente || "cliente"}`));
  doc.setAuthor("Uniformes de Tampico");
  doc.setCreator("UNITAM PV-NT");
  doc.setProducer("UNITAM PV-NT");
  doc.setSubject(firmada ? "Hoja del pedido firmada" : ROTULO_SIN_FIRMAR);
  doc.setCreationDate(e.emitidoEn);

  const hoja = new Hoja(doc, fuentes);
  const { fuerte, normal, mono } = fuentes;

  hoja.texto("UNITAM · UNIFORMES DE TAMPICO", { font: fuerte, tamano: 9, color: TENUE });
  hoja.texto("Hoja del pedido (resumen)", { font: fuerte, tamano: 16 });
  hoja.texto(
    `${e.encabezado.sucursal || "Sucursal pendiente"} · ${e.emitidoEn.toLocaleString("es-MX")}`,
    { tamano: 8.5, color: TENUE },
  );
  if (!firmada) {
    hoja.avanzar(4);
    hoja.texto(ROTULO_SIN_FIRMAR, { font: fuerte, tamano: 13, color: ALERTA });
    hoja.texto(
      "Este documento todavía no lleva la firma del cliente. No es comprobante de conformidad.",
      { tamano: 8.5, color: ALERTA },
    );
  }
  hoja.avanzar(4);
  hoja.regla();

  /* Cliente */
  hoja.texto("Cliente", { font: fuerte, tamano: 10.5 });
  const enc = e.encabezado;
  const datos: [string, string][] = [
    ["Nombre", enc.cliente || "PENDIENTE"],
    ["Clave", enc.clienteClave || "Cliente nuevo"],
    ["RFC", enc.rfc || "—"],
    ["Teléfono", enc.telefono || "—"],
    ["Lista", enc.lista || "—"],
  ];
  for (const [k, v] of datos) hoja.texto(`${k}: ${v}`, { tamano: 9 });
  hoja.avanzar(4);
  hoja.regla();

  /* Partidas */
  hoja.texto("Prendas", { font: fuerte, tamano: 10.5 });
  for (const p of e.partidas) {
    hoja.avanzar(2);
    hoja.texto(`${p.modelo} · ${p.descripcion}${p.color ? ` · ${p.color}` : ""}`, {
      font: fuerte,
      tamano: 9,
    });
    const tallas = p.renglones
      .filter((r) => r.cantidad > 0)
      .map((r) => `${r.talla} × ${r.cantidad}`)
      .join("   ");
    hoja.texto(`Tallas: ${tallas || "—"}   ·   ${piezasDe(p)} pzas`, { tamano: 8.5 });
    hoja.texto(`Importe: ${pesos(importeDe(p, e.opciones))}`, { tamano: 8.5, color: TENUE });

    /* Personalización: una por posición, con su miniatura. */
    const vistas = new Map<string, { logo: string; logoNombre: string; texto: string }>();
    for (const r of p.renglones) {
      for (const [pos, el] of Object.entries(r.elecciones)) {
        if (!bordadosDeRenglon(r).includes(el) || vistas.has(pos)) continue;
        vistas.set(pos, { logo: el.logo, logoNombre: el.logoNombre, texto: el.texto.texto });
      }
    }
    for (const [pos, v] of vistas) {
      const lado = 40;
      hoja.espacio(lado + 6);
      const arriba = hoja.y;
      const x0 = MARGEN + 12;
      const fuente = fuenteDeMiniatura(v.logo, v.logoNombre);
      const img = fuente ? await bytesDeImagen(fuente) : null;
      let dibujada = false;
      if (img) {
        try {
          const emb = img.png ? await doc.embedPng(img.bytes) : await doc.embedJpg(img.bytes);
          const k = Math.min(lado / emb.width, lado / emb.height);
          const w = emb.width * k;
          const h = emb.height * k;
          hoja.page.drawImage(emb, {
            x: x0 + (lado - w) / 2,
            y: arriba - lado + (lado - h) / 2,
            width: w,
            height: h,
          });
          dibujada = true;
        } catch {
          dibujada = false;
        }
      }
      hoja.page.drawRectangle({
        x: x0,
        y: arriba - lado,
        width: lado,
        height: lado,
        borderColor: LINEA,
        borderWidth: 0.5,
      });
      if (!dibujada) {
        hoja.escribir(v.texto.trim() ? "Texto" : "Sin miniatura", x0 + 3, arriba - lado / 2 - 2, {
          tamano: 5.5,
          color: TENUE,
        });
      }
      const nombre = v.texto.trim()
        ? `Texto «${v.texto.trim()}»`
        : nombreDeLogo(v.logo, v.logoNombre);
      hoja.escribir(`${pos}`, x0 + lado + 8, arriba - 12, { font: fuerte, tamano: 8.5 });
      hoja.escribir(nombre, x0 + lado + 8, arriba - 24, { tamano: 8.5, color: TENUE });
      hoja.avanzar(lado + 6);
    }
  }
  hoja.avanzar(4);
  hoja.regla();

  /* Totales: tal como los calculó el sistema. */
  const t = e.totales;
  const renglones: [string, string][] = [
    ["Piezas", String(t.prendas)],
    ["Prendas", pesos(t.subtotalPrendas)],
    ["Bordados", pesos(t.subtotalBordados)],
    ["Cargos", pesos(t.cargos)],
    ["Subtotal", pesos(t.subtotal)],
    [`IVA ${tasaEnPorCiento(t.tasaIva)}`, pesos(t.iva)],
  ];
  for (const [k, v] of renglones) {
    hoja.espacio(12);
    hoja.escribir(k, ANCHO_PAGINA - MARGEN - 200, hoja.y - 9, { tamano: 9, color: TENUE });
    const w = normal.widthOfTextAtSize(aWinAnsi(v), 9);
    hoja.escribir(v, ANCHO_PAGINA - MARGEN - w, hoja.y - 9, { tamano: 9 });
    hoja.avanzar(12);
  }
  hoja.espacio(18);
  hoja.escribir("Total", ANCHO_PAGINA - MARGEN - 200, hoja.y - 12, { font: fuerte, tamano: 12 });
  const tot = pesos(t.total);
  hoja.escribir(
    tot,
    ANCHO_PAGINA - MARGEN - fuerte.widthOfTextAtSize(aWinAnsi(tot), 12),
    hoja.y - 12,
    {
      font: fuerte,
      tamano: 12,
    },
  );
  hoja.avanzar(20);
  hoja.texto("Montos calculados por el sistema.", { tamano: 7.5, color: TENUE });
  hoja.avanzar(6);
  hoja.regla();

  /* v44 P7 · Avisos dados al cliente: lo que se le explicó de su prenda. */
  if (e.avisos && e.avisos.length > 0) {
    hoja.texto("Avisos sobre su prenda", { font: fuerte, tamano: 10.5 });
    hoja.avanzar(2);
    for (const a of e.avisos) hoja.texto(`· ${a}`, { tamano: 8.5 });
    hoja.avanzar(6);
    hoja.regla();
  }

  /* Firma */
  hoja.texto("Firma del cliente", { font: fuerte, tamano: 10.5 });
  const altoFirma = 80;
  hoja.espacio(altoFirma + 10);
  const arriba = hoja.y;
  hoja.page.drawRectangle({
    x: MARGEN,
    y: arriba - altoFirma,
    width: ANCHO_UTIL / 2,
    height: altoFirma,
    borderColor: firmada ? LINEA : ALERTA,
    borderWidth: firmada ? 0.5 : 1,
    color: rgb(1, 1, 1),
  });
  if (e.firmaPng) {
    const img = await bytesDeImagen(e.firmaPng);
    if (img?.png) {
      const emb = await doc.embedPng(img.bytes);
      const k = Math.min((ANCHO_UTIL / 2 - 8) / emb.width, (altoFirma - 8) / emb.height);
      hoja.page.drawImage(emb, {
        x: MARGEN + 4,
        y: arriba - altoFirma + 4,
        width: emb.width * k,
        height: emb.height * k,
      });
    }
  } else {
    hoja.escribir(ROTULO_SIN_FIRMAR, MARGEN + 12, arriba - altoFirma / 2 - 4, {
      font: fuerte,
      tamano: 11,
      color: ALERTA,
    });
  }
  hoja.avanzar(altoFirma + 6);
  if (e.huellas) {
    hoja.texto(
      `Huellas de la evidencia · imagen ${e.huellas.posicion} · pedido ${e.huellas.params}`,
      {
        font: mono,
        tamano: 7.5,
        color: TENUE,
      },
    );
  }

  return doc.save({ useObjectStreams: false });
}
