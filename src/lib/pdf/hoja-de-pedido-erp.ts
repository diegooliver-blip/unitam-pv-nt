import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import type { PartidaDelPedidoErp, PedidoDelErp } from "@/lib/erp/contrato-bridge";
import { pesos } from "./dinero";
import { aWinAnsi, partirEnRenglones } from "./hoja";

/* LA HOJA OFICIAL DE UN PEDIDO DEL HISTORIAL (Diego, 2026-11-24: «muéstrame el
 * PDF OFICIAL de esos pedidos»).
 *
 * En el NT la hoja del pedido es el reporte DevExpress `RptPedido`
 * (SVN UnitamCode, Unitam.UI/Reportes/Pedidos/RptPedido.cs:103-112): se arma EN
 * LA PC del mostrador con `ExportToPdf` a partir de spu_Pedidos_Rpt
 * (ReportePedidoRepository.cs:16-35) y no se guarda en ningún servidor; no hay
 * URL por folio que lo devuelva. Por eso aquí se REPRODUCE esa plantilla —
 * mismas bandas, rótulos, columnas y textos legales, en las coordenadas de
 * RptPedido.Designer.cs (centésimas de pulgada, carta vertical, márgenes
 * 23/26/26/26) — con los datos del pedido leídos en solo lectura (el SP no se
 * llama: al final INSERTA en HistCotPedImp, spu_Pedidos_Rpt.sql:426).
 *
 * Lo que la plantilla trae y aquí NO sale (hueco declarado en la hoja): RFC,
 * domicilio, teléfono y correos del cliente (el adaptador no los copia a
 * propósito), dirección de entrega, la imagen de la posición (archivo aparte en el
 * servidor del ERP), el código de barras y el QR de rastreo,
 * y la subhoja de cuentas bancarias. */

export type ClienteDeLaHoja = { clave: string; nombre: string };

/* Centésimas de pulgada del diseñador → puntos PDF. */
const U = 0.72;
const ANCHO = 850 * U;
const ALTO = 1100 * U;
const SALTO = String.fromCharCode(10);
const IZQ = 23 * U;
const ARRIBA = 26 * U;
const ABAJO = 26 * U;
const TINTA = rgb(0, 0, 0);
const GRIS = rgb(0.45, 0.45, 0.45);
const FONDO = rgb(0.86, 0.86, 0.86);

/** Columnas del detalle (RptPedido.Designer.cs:162-278 y 339-475). */
const COL = {
  modelo: [0, 110.4],
  descripcion: [110.4, 379.3],
  talla: [489.75, 34],
  ped: [523.75, 28],
  sur: [551.75, 30],
  xsur: [581.75, 35.4],
  precio: [617.2, 54.2],
  bruto: [671.3, 61.8],
  neto: [733.2, 67.8],
} as const;

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** `dd-MMM-yyyy` como lo formatea el reporte. */
function fechaErp(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getUTCDate()).padStart(2, "0")}-${MESES[d.getUTCMonth()]}-${d.getUTCFullYear()}`;
}
function horaErp(d: Date): string {
  const h = d.getHours() % 12 || 12;
  return `${String(h).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() < 12 ? "a. m." : "p. m."}`;
}

/* Importe con letra (Framework.NumeroLetra.ConvertirALetra no está en el SVN
 * descargado: se escribe en el formato usual de pesos M.N.). */
const UNI = [
  "",
  "UN",
  "DOS",
  "TRES",
  "CUATRO",
  "CINCO",
  "SEIS",
  "SIETE",
  "OCHO",
  "NUEVE",
  "DIEZ",
  "ONCE",
  "DOCE",
  "TRECE",
  "CATORCE",
  "QUINCE",
  "DIECISEIS",
  "DIECISIETE",
  "DIECIOCHO",
  "DIECINUEVE",
  "VEINTE",
  "VEINTIUN",
  "VEINTIDOS",
  "VEINTITRES",
  "VEINTICUATRO",
  "VEINTICINCO",
  "VEINTISEIS",
  "VEINTISIETE",
  "VEINTIOCHO",
  "VEINTINUEVE",
];
const DEC = [
  "",
  "",
  "",
  "TREINTA",
  "CUARENTA",
  "CINCUENTA",
  "SESENTA",
  "SETENTA",
  "OCHENTA",
  "NOVENTA",
];
const CEN = [
  "",
  "CIENTO",
  "DOSCIENTOS",
  "TRESCIENTOS",
  "CUATROCIENTOS",
  "QUINIENTOS",
  "SEISCIENTOS",
  "SETECIENTOS",
  "OCHOCIENTOS",
  "NOVECIENTOS",
];
function menorDeMil(n: number): string {
  if (n === 100) return "CIEN";
  const c = Math.floor(n / 100);
  const r = n % 100;
  const resto = r < 30 ? UNI[r] : `${DEC[Math.floor(r / 10)]}${r % 10 ? ` Y ${UNI[r % 10]}` : ""}`;
  return [CEN[c], resto].filter(Boolean).join(" ");
}
function enteroALetra(n: number): string {
  if (n === 0) return "CERO";
  const mill = Math.floor(n / 1_000_000);
  const mil = Math.floor((n % 1_000_000) / 1000);
  const r = n % 1000;
  return [
    mill ? (mill === 1 ? "UN MILLON" : `${enteroALetra(mill)} MILLONES`) : "",
    mil ? (mil === 1 ? "MIL" : `${menorDeMil(mil)} MIL`) : "",
    r ? menorDeMil(r) : "",
  ]
    .filter(Boolean)
    .join(" ");
}
export function importeConLetra(v: number): string {
  const centavos = Math.round(Math.abs(v) * 100);
  const ent = Math.floor(centavos / 100);
  return `${enteroALetra(ent)} ${ent === 1 ? "PESO" : "PESOS"} ${String(centavos % 100).padStart(2, "0")}/100 M.N.`;
}

/* Textos legales del pie, literales de RptPedido.resx y Designer.cs:1012-1034. */
const AVISO_PAGO =
  "AVISO: Todo pago realizado por el cliente a través de depósitos, transferencias bancarias, o cualquier otra forma de pago deberá efectuarse en favor de la persona moral denominada UNIFORMES DE TAMPICO, S.A. DE C.V., en caso de que el mismo se realice a una cuenta cuyo titular no sea la persona moral antes mencionada, no será reconocido y por tanto la empresa se deslinda de cualquier obligación relacionada con dicho pago.";
const CONVALIDACION =
  "Por medio del presente, hago constar que he leído y revisado todos y cada uno de los conceptos que se describen y amparan el presente pedido tales como: modelos, tallas, cantidades y datos personalizados (textos) así como logotipos y cintillas (colores, medidas, posiciones) entre otros y en razón de ello; toda vez que se satisfacen los requerimientos y estándares deseados, para todos los efectos legales convalido el mismo y otorgo mi autorización para que UNIFORMES DE TAMPICO, S.A. DE C.V., proceda a procesarlo, entendiendo que posterior a la presente convalidación y autorización la persona moral antes citada no aceptará ningún tipo de modificación, devolución o cancelación, por este motivo.";

/** Una personalización del reporte (GroupHeader1 agrupa por IdPersonalizacion):
 *  partidas seguidas con el mismo juego de logotipos. */
type Grupo = { logos: PartidaDelPedidoErp["logos"]; partidas: PartidaDelPedidoErp[] };
function agrupar(partidas: readonly PartidaDelPedidoErp[]): Grupo[] {
  const firma = (p: PartidaDelPedidoErp) =>
    p.logos.map((l) => `${l.logo}|${l.posicion}|${l.claveTamano}`).join(";");
  const grupos: Grupo[] = [];
  let ultima: string | null = null;
  for (const p of partidas) {
    const f = firma(p);
    const g = grupos[grupos.length - 1];
    if (g && f === ultima) g.partidas.push(p);
    else grupos.push({ logos: p.logos, partidas: [p] });
    ultima = f;
  }
  return grupos;
}

class Reporte {
  paginas: PDFPage[] = [];
  pagina!: PDFPage;
  /** Cursor en centésimas de pulgada desde el margen de arriba. */
  y = 0;
  constructor(
    readonly doc: PDFDocument,
    readonly f: PDFFont,
    readonly b: PDFFont,
    readonly encabezado: (r: Reporte) => void,
  ) {}
  nueva() {
    this.pagina = this.doc.addPage([ANCHO, ALTO]);
    this.paginas.push(this.pagina);
    this.y = 0;
    this.encabezado(this);
    this.y = 178.8;
  }
  /** Cabe una banda de `alto` centésimas, o salta de hoja. */
  sitio(alto: number) {
    if (!this.paginas.length || ARRIBA + (this.y + alto) * U > ALTO - ABAJO) this.nueva();
  }
  t(
    s: string,
    x: number,
    y: number,
    o: {
      ancho?: number;
      size?: number;
      bold?: boolean;
      color?: typeof TINTA;
      der?: boolean;
      centro?: boolean;
    } = {},
  ): number {
    const size = o.size ?? 7;
    const font = o.bold ? this.b : this.f;
    const ancho = (o.ancho ?? 800 - x) * U;
    const renglones = aWinAnsi(String(s ?? ""))
      .split(/\r?\n/)
      .flatMap((r) => partirEnRenglones(r, font, size, ancho));
    renglones.forEach((r, i) => {
      const w = font.widthOfTextAtSize(r, size);
      const dx = o.der ? ancho - w - 2 : o.centro ? (ancho - w) / 2 : 1;
      this.pagina.drawText(r, {
        x: IZQ + x * U + dx,
        y: ALTO - ARRIBA - y * U - size - i * (size + 1.5) - 1,
        size,
        font,
        color: o.color ?? TINTA,
      });
    });
    return renglones.length * (size + 1.5);
  }
  caja(x: number, y: number, w: number, h: number, relleno = false) {
    this.pagina.drawRectangle({
      x: IZQ + x * U,
      y: ALTO - ARRIBA - (y + h) * U,
      width: w * U,
      height: h * U,
      borderColor: TINTA,
      borderWidth: 0.5,
      ...(relleno ? { color: FONDO } : {}),
    });
  }
  linea(y: number, x0 = 1, x1 = 801) {
    this.pagina.drawLine({
      start: { x: IZQ + x0 * U, y: ALTO - ARRIBA - y * U },
      end: { x: IZQ + x1 * U, y: ALTO - ARRIBA - y * U },
      thickness: 0.6,
      color: TINTA,
    });
  }
  imagen(img: PDFImage, x: number, y: number, w: number, h: number) {
    const e = img.scaleToFit(w * U, h * U);
    this.pagina.drawImage(img, {
      x: IZQ + x * U + (w * U - e.width) / 2,
      y: ALTO - ARRIBA - y * U - (h * U + e.height) / 2,
      width: e.width,
      height: e.height,
    });
  }
}

/** Genera la hoja. `imagenes`: PNG del logotipo por clave (`null` = no se
 *  pudo bajar; la hoja lo declara). */
export async function generarHojaDePedidoErp(
  p: PedidoDelErp,
  cliente: ClienteDeLaHoja,
  imagenes: ReadonlyMap<string, Uint8Array | null>,
  ahora: Date = new Date(),
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const folio = `${p.serie}${p.folio}`;
  doc.setTitle(`Pedido ${folio}`);
  doc.setCreator("UNITAM PV-NT");
  const f = await doc.embedFont(StandardFonts.Helvetica);
  const b = await doc.embedFont(StandardFonts.HelveticaBold);
  const h = p.hoja;
  const sd = "Sin dato";
  const fast = (p.paquete ?? "").trim().toUpperCase() === "S";

  /* PageHeader (RptPedido.Designer.cs:311-924), en cada hoja. */
  const encabezado = (r: Reporte) => {
    // xrPanel1: el logotipo de la empresa (o el de SuperFast, RptPedido.cs:146-156).
    r.t(fast ? "SUPER FAST" : "UNITAM", 10, 25, { ancho: 180, size: 20, bold: true, centro: true });
    r.t("UNIFORMES DE TAMPICO", 10, 55, { ancho: 180, size: 6, color: GRIS, centro: true });
    r.t("Vendedor", 0, 80.3, { ancho: 100, bold: true });
    r.t(h?.vendedor ?? sd, 0, 95.3, { ancho: 200 });
    r.t("Enviado por", 1, 115.3, { ancho: 64.6, bold: true });
    r.t(h?.paqueteria ?? "", 65.6, 115.3, { ancho: 134.4, bold: true });
    r.t(h?.sucursalEnvio ?? "", 65.6, 133, { ancho: 134.4 });
    // xrPanel2: empresa, sucursal y cliente.
    r.t("UNIFORMES DE TAMPICO, S.A DE C.V.", 200, 0, { ancho: 303, bold: true, size: 8 });
    r.t(`Sucursal ${h?.sucursal ?? p.sucursal}`, 200, 19, { ancho: 303 });
    r.t(`Teléfono ${h?.telefonos ?? ""}`, 200, 34, { ancho: 303 });
    r.t("Cliente", 200, 54, { ancho: 303, bold: true });
    r.t(`${cliente.clave}${cliente.nombre ? `  ${cliente.nombre}` : ""}`, 200, 69, { ancho: 303 });
    r.t("RFC, domicilio y correos: no se copian del ERP", 200, 84, {
      ancho: 303,
      size: 6,
      color: GRIS,
    });
    // xrPanel3: folio, fechas, página.
    const X = 503.1;
    const fila = (rot: string, val: string, y: number, bold = false) => {
      r.t(rot, X, y, { ancho: 91.7, bold: true });
      r.t(val, X + 91.7, y, { ancho: 206.2, bold });
    };
    fila("Pedido", folio, 0, true);
    fila("Fecha de Captura", fechaErp(h?.fechaCaptura ?? p.fecha), 16);
    fila("Fecha de Entrega", fechaErp(h?.fechaEntrega), 32);
    r.t("Fecha de Impresión", X, 48, { ancho: 91.7, bold: true });
    r.t(fechaErp(ahora.toISOString()), X + 91.7, 48, { ancho: 138.4 });
    r.t(horaErp(ahora), X + 230.1, 48, { ancho: 67.8 });
    fila("Vigencia al", fechaErp(h?.fechaVigencia), 64);
    r.t("SURTIR PARCIAL", X, 80.3, { ancho: 91.7, bold: true });
    const sp = (h?.surtirParcial ?? "").toUpperCase();
    r.t(sp === "S" ? "SI" : sp === "N" ? "NO" : sp, X + 91.7, 80.3, { ancho: 52.3 });
    r.t("Página", X + 168.2, 80.3, { ancho: 79.7, der: true });
    fila("Orden de Compra", h?.ordenCompra ?? "", 94.3);
    fila("Código de Rastreo:", h?.rastreo ?? "", 112);
    r.t(h?.produccion ?? "", X, 128, { ancho: 132.9, bold: true });
    r.t(h?.prendasDaniadas ?? "", X + 132.9, 128, { ancho: 165, bold: true });
    // Encabezado de columnas (149.3, alto 28).
    const tit: [keyof typeof COL, string][] = [
      ["modelo", "MODELO"],
      ["descripcion", "DESCRIPCION"],
      ["talla", "TALLA"],
      ["ped", "CTD PED"],
      ["sur", "CTD SUR"],
      ["xsur", "CTD XSUR"],
      ["precio", "PRECIO"],
      ["bruto", "IMP. BRUTO"],
      ["neto", "IMP. NETO"],
    ];
    for (const [k, s] of tit) {
      const [x, w] = COL[k];
      r.caja(x, 149.3, w, 28, true);
      r.t(s, x, 155, { ancho: w, bold: true, size: 6.5, centro: true });
    }
  };

  const r = new Reporte(doc, f, b, encabezado);
  r.nueva();

  const imgs = new Map<string, PDFImage | null>();
  for (const [clave, bytes] of imagenes) {
    try {
      imgs.set(clave, bytes ? await doc.embedPng(bytes) : null);
    } catch {
      imgs.set(clave, null);
    }
  }

  let prendas = 0;
  for (const g of agrupar(p.partidas)) {
    /* GroupHeader1 + subreporte RptPedidoPersonalizacion (148.6 por renglón). */
    r.sitio(10);
    r.linea(r.y + 5);
    r.y += 10;
    if (g.logos.length) {
      for (const l of g.logos) {
        r.sitio(150);
        const y = r.y;
        r.t(l.logo, 0, y, { ancho: 69.7, bold: true });
        r.t(l.descripcionPosicion || l.posicion, 110.4, y, { ancho: 392.7 });
        const piezas = g.partidas.reduce((s, x) => s + x.cantidad, 0);
        r.t(String(piezas), 545.75, y, { ancho: 30, der: true });
        /* Precio del logotipo (pvPedKitLog) e Importe = Precio × Cantidad
         * (PersonalizacionDetalle.cs:31-34), en IMP. BRUTO e IMP. NETO. */
        const pl = h?.logos?.find(
          (k) =>
            k.numPart === g.partidas[0]?.numPart &&
            k.logo === l.logo &&
            k.claveTamano === l.claveTamano,
        );
        r.t(pl ? pesos(pl.precio) : sd, 611.2, y, { ancho: 54.2, der: true });
        r.t(pl ? pesos(pl.precio * piezas) : sd, 665.3, y, { ancho: 67.8, der: true });
        r.t(pl ? pesos(pl.precio * piezas) : sd, 733.2, y, { ancho: 67.8, der: true });
        if (l.claveTamano)
          r.t(`Tamaño ${l.claveTamano}`, 435.2, y + 18, { ancho: 110, color: GRIS });
        r.caja(0, y + 18, 188.5, 126.4);
        r.t("Imagen de la posición: el ERP la guarda aparte (no se lee)", 0, y + 75, {
          ancho: 188.5,
          size: 6,
          color: GRIS,
          centro: true,
        });
        const img = imgs.get(l.logo);
        if (img) r.imagen(img, 215.5, y + 30, 188.5, 114.4);
        else
          r.t("Sin imagen del logotipo", 215.5, y + 80, {
            ancho: 188.5,
            size: 6,
            color: GRIS,
            centro: true,
          });
        const obs = p.observacionesDeLogos?.find((o) => o.logo === l.logo)?.observaciones.trim();
        if (obs) r.t(obs, 435.2, y + 45.7, { ancho: 365 });
        r.y += 148.6;
      }
    }
    /* Detail: una por partida (19.2) + DetailReport «Nombres» (15 c/u). */
    for (const x of g.partidas) {
      r.sitio(19.2);
      const y = r.y + 4.2;
      const c = (k: keyof typeof COL, s: string, der = false) =>
        r.t(s, COL[k][0], y, { ancho: COL[k][1], der });
      c("modelo", x.clave);
      c("descripcion", x.descripcion);
      c("talla", x.talla);
      /* Como spu_Pedidos_Rpt.sql:290-292: la partida personalizada deja CTD PED
       * en blanco y SUR en 0; las demás, pedida/surtida/por surtir. */
      const d = h?.partidas?.find((q) => q.numPart === x.numPart);
      c("ped", d ? (d.personalizada ? "" : String(x.cantidad)) : String(x.cantidad), true);
      c("sur", d ? String(d.personalizada ? 0 : d.surtida) : "", true);
      c("xsur", d ? String(d.personalizada ? x.cantidad : d.porSurtir) : "", true);
      c("precio", d ? pesos(d.precio) : sd, true);
      c("bruto", d ? pesos(d.importe) : sd, true);
      c("neto", d ? pesos(d.importe) : sd, true);
      prendas += x.cantidad;
      r.y += 19.2;
      for (const t of x.textos) {
        const alto = 15 * Math.max(1, t.renglones.length);
        r.sitio(alto);
        t.renglones.forEach((rg, i) => {
          const yy = r.y + i * 15;
          r.t(rg.texto, 10, yy, { ancho: 271 });
          r.t(rg.color, 281.1, yy, { ancho: 118.3 });
          r.t(rg.letra, 399.4, yy, { ancho: 118.3 });
          r.t(t.mangaCorta ? "MC" : "", 517.75, yy, { ancho: 28 });
          r.t(t.cantidad != null ? String(t.cantidad) : "", 545.75, yy, { ancho: 30, der: true });
        });
        r.y += alto;
      }
    }
  }

  /* ReportFooter (447.1, KeepTogether; Designer.cs:959-1271). */
  /* Comentarios y observaciones crecen hacia abajo (CanGrow) y empujan lo demás. */
  const altoDe = (s: string, ancho: number) =>
    s.trim() === ""
      ? 0
      : (aWinAnsi(s)
          .split(SALTO)
          .flatMap((x) => partirEnRenglones(x.trim(), f, 7, ancho * U)).length *
          8.5) /
        U;
  const comentarios = h?.comentarios ?? "";
  const observaciones = p.observaciones?.trim() ?? "";
  const altoCom = Math.max(16, altoDe(comentarios, 706.4));
  const crece = Math.max(0, altoCom + altoDe(observaciones, 706.4) - 26);
  r.sitio(447.1 + crece);
  const y = r.y;
  const total = h?.total ?? p.total;
  r.t("TOTAL PRENDAS", 0, y + 10, { ancho: 172, bold: true });
  r.t(String(prendas), 172.1, y + 10, { ancho: 78.6, der: true });
  r.t("IMPORTE DEL APARTADO", 0, y + 26, { ancho: 172, bold: true });
  r.t(h?.apartado != null ? pesos(h.apartado) : sd, 172.1, y + 26, { ancho: 78.6, der: true });
  r.t(h?.apartado != null ? importeConLetra(h.apartado) : "", 0, y + 42, { ancho: 611.5 });
  r.t("IMPORTE TOTAL DEL PEDIDO", 0, y + 58, { ancho: 172, bold: true });
  r.t(importeConLetra(total), 172.1, y + 58, { ancho: 628.9 });
  r.t("SUBTOTAL", 611.5, y + 10, { ancho: 78.6, bold: true });
  r.t(h?.subtotal != null ? pesos(h.subtotal) : sd, 722.4, y + 10, { ancho: 78.6, der: true });
  r.t("IVA", 611.5, y + 26, { ancho: 38.2, bold: true });
  r.t(h?.pctIva != null ? `${h.pctIva}%` : "", 649.7, y + 26, { ancho: 40.4 });
  r.t(h?.iva != null ? pesos(h.iva) : sd, 722.4, y + 26, { ancho: 78.6, der: true });
  r.t("TOTAL", 611.5, y + 42, { ancho: 78.6, bold: true });
  r.t(pesos(total), 722.4, y + 42, { ancho: 78.6, der: true, bold: true });
  r.t("Observaciones", 1, y + 95.5, { ancho: 83.6, bold: true });
  r.t(comentarios, 84.6, y + 95.5, { ancho: 706.4 });
  r.t(observaciones, 84.6, y + 95.5 + altoCom, { ancho: 706.4 });
  const z = y + crece;
  r.caja(1, z + 127.5, 790, 27.1);
  r.t("Dir. Entrega", 1, z + 133.5, { ancho: 83.6, bold: true });
  r.t("No se copia del ERP", 84.6, z + 133.5, { ancho: 706, color: GRIS });
  r.t("Pedido:", 10, z + 166, { ancho: 40.2, bold: true });
  r.caja(65.6, z + 166, 89.4, 76);
  r.t(folio, 65.6, z + 196, { ancho: 89.4, bold: true, size: 6, centro: true });
  r.t("Rastrea el avance del envío de tu pedido en", 408.9, z + 180.9, { ancho: 202.3 });
  r.t("www.unitam.com o escanea el código QR", 408.9, z + 196.9, { ancho: 202.3 });
  r.caja(627.5, z + 166, 163.5, 144.2);
  r.t("QR de rastreo: no se copia del ERP", 627.5, z + 232, {
    ancho: 163.5,
    size: 6,
    color: GRIS,
    centro: true,
  });
  r.t(AVISO_PAGO, 10, z + 263.9, { ancho: 601.2, size: 6.5 });
  r.t(CONVALIDACION, 10, z + 321.2, { ancho: 781, size: 6.5 });
  r.linea(z + 429, 281, 483.4);
  r.t("Nombre y firma de la persona que autoriza.", 281.1, z + 431.1, {
    ancho: 202.3,
    centro: true,
  });

  /* xrPageInfo3: «Página {0} de {1}». */
  const n = r.paginas.length;
  r.paginas.forEach((pg, i) => {
    const s = aWinAnsi(`${i + 1} de ${n}`);
    pg.drawText(s, {
      x: IZQ + (503.1 + 247.9) * U + 1,
      y: ALTO - ARRIBA - 80.3 * U - 8,
      size: 7,
      font: f,
    });
  });
  return doc.save();
}
