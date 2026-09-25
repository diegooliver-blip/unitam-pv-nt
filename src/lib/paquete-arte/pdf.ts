/* Un escritor de PDF del tamaño justo.
 *
 * POR QUÉ A MANO. El paquete necesita dos PDF —el vector del logotipo y la hoja
 * de arte— y en esta máquina no hay Ghostscript ni Inkscape que los produzca.
 * Un PDF es texto plano con una tabla de posiciones al final; lo que hace falta
 * para esto —rellenos de color, polígonos, líneas, texto en una fuente base y
 * una imagen— cabe en un archivo y no arrastra una dependencia nueva a un
 * proyecto que no la tenía.
 *
 * EL `.ai` NO SE FINGE. Illustrator moderno guarda PDF por dentro; entregar un
 * archivo con extensión `.ai` que en realidad es otra cosa es exactamente la
 * clase de mentira pequeña que quema la confianza de Diseño. Se entrega el PDF
 * y se dice que es PDF.
 *
 * COORDENADAS EN MILÍMETROS Y DESDE ARRIBA. Quien maqueta piensa «a 20 mm del
 * borde de arriba», no en puntos desde abajo. La conversión vive aquí. */

import { desinflar } from "@/lib/paquete-arte/png";
import type { ImagenRgba } from "@/lib/paquete-arte/lienzo";
import type { LecturaDeSvg } from "@/lib/paquete-arte/raster";

export const PT_POR_MM = 72 / 25.4;

/* ── Texto: WinAnsi, porque el acento tiene que salir ────────────────────── */

const WINANSI_ALTOS: Readonly<Record<string, number>> = {
  "€": 0x80,
  "‚": 0x82,
  ƒ: 0x83,
  "„": 0x84,
  "…": 0x85,
  "†": 0x86,
  "‡": 0x87,
  "‰": 0x89,
  "‹": 0x8b,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "•": 0x95,
  "–": 0x96,
  "—": 0x97,
  "›": 0x9b,
};

const aWinAnsi = (texto: string): string => {
  let salida = "";
  for (const ch of texto) {
    const alto = WINANSI_ALTOS[ch];
    const codigo = alto ?? ch.codePointAt(0) ?? 63;
    salida += String.fromCharCode(codigo <= 0xff ? codigo : 63);
  }
  return salida;
};

const escapar = (texto: string): string => texto.replace(/([\\()])/g, "\\$1");

/* Anchos de Helvetica, en milésimas de em, para los códigos 32–126. Sirven para
 * centrar y para recortar un renglón que no cabe; sin ellos la hoja se
 * desalinea y una columna se come a la otra. */
const ANCHOS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667,
  611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
  667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
  222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

export function anchoDeTextoMm(texto: string, tamPt: number, negrita = false): number {
  let milesimas = 0;
  for (const ch of aWinAnsi(texto)) {
    const c = ch.charCodeAt(0);
    milesimas += c >= 32 && c <= 126 ? (ANCHOS[c - 32] ?? 556) : 556;
  }
  return ((milesimas / 1000) * tamPt * (negrita ? 1.06 : 1)) / PT_POR_MM;
}

/** Recorta con puntos suspensivos. Un dato cortado a la mitad sin avisar se lee
 *  como si fuera el dato entero. */
export function recortarA(texto: string, anchoMm: number, tamPt: number, negrita = false): string {
  if (anchoDeTextoMm(texto, tamPt, negrita) <= anchoMm) return texto;
  let corte = texto;
  while (corte.length > 1 && anchoDeTextoMm(`${corte}…`, tamPt, negrita) > anchoMm) {
    corte = corte.slice(0, -1);
  }
  return `${corte}…`;
}

/* ── La página ───────────────────────────────────────────────────────────── */

const hex = (h: string): [number, number, number] => {
  const c = h.replace("#", "");
  const n = parseInt(c.length === 3 ? c.replace(/(.)/g, "$1$1") : c, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const n3 = (x: number): string => (Math.round(x * 1000) / 1000).toString();

export type OpcionesDeTexto = {
  tamPt?: number;
  negrita?: boolean;
  color?: string;
  /** Ancho disponible; de pasarse, el renglón se recorta con puntos. */
  maxMm?: number;
  alinear?: "izquierda" | "centro" | "derecha";
};

export class PaginaPdf {
  readonly anchoMm: number;
  readonly altoMm: number;
  private ops: string[] = [];
  readonly imagenes: { nombre: string; img: ImagenRgba }[] = [];

  constructor(anchoMm: number, altoMm: number) {
    this.anchoMm = anchoMm;
    this.altoMm = altoMm;
  }

  private x(mm: number): number {
    return mm * PT_POR_MM;
  }
  private y(mm: number): number {
    return (this.altoMm - mm) * PT_POR_MM;
  }

  rect(
    xMm: number,
    yMm: number,
    anchoMm: number,
    altoMm: number,
    estilo: { relleno?: string; borde?: string; grosorMm?: number } = {},
  ): this {
    const r = `${n3(this.x(xMm))} ${n3(this.y(yMm + altoMm))} ${n3(anchoMm * PT_POR_MM)} ${n3(altoMm * PT_POR_MM)} re`;
    if (estilo.relleno) {
      const [r1, g1, b1] = hex(estilo.relleno);
      this.ops.push(`${n3(r1)} ${n3(g1)} ${n3(b1)} rg`);
    }
    if (estilo.borde) {
      const [r2, g2, b2] = hex(estilo.borde);
      this.ops.push(
        `${n3(r2)} ${n3(g2)} ${n3(b2)} RG`,
        `${n3((estilo.grosorMm ?? 0.2) * PT_POR_MM)} w`,
      );
    }
    this.ops.push(r, estilo.relleno && estilo.borde ? "B" : estilo.borde ? "S" : "f");
    return this;
  }

  linea(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    estilo: { color?: string; grosorMm?: number } = {},
  ): this {
    const [r, g, b] = hex(estilo.color ?? "#111111");
    this.ops.push(
      `${n3(r)} ${n3(g)} ${n3(b)} RG`,
      `${n3((estilo.grosorMm ?? 0.2) * PT_POR_MM)} w`,
      `${n3(this.x(x1))} ${n3(this.y(y1))} m ${n3(this.x(x2))} ${n3(this.y(y2))} l S`,
    );
    return this;
  }

  texto(xMm: number, yMm: number, texto: string, o: OpcionesDeTexto = {}): this {
    const tam = o.tamPt ?? 9;
    const cuerpo = o.maxMm ? recortarA(texto, o.maxMm, tam, o.negrita) : texto;
    const ancho = anchoDeTextoMm(cuerpo, tam, o.negrita);
    const x =
      o.alinear === "centro" ? xMm - ancho / 2 : o.alinear === "derecha" ? xMm - ancho : xMm;
    const [r, g, b] = hex(o.color ?? "#111111");
    this.ops.push(
      "BT",
      `/${o.negrita ? "F2" : "F1"} ${n3(tam)} Tf`,
      `${n3(r)} ${n3(g)} ${n3(b)} rg`,
      `1 0 0 1 ${n3(this.x(x))} ${n3(this.y(yMm))} Tm`,
      `(${escapar(aWinAnsi(cuerpo))}) Tj`,
      "ET",
    );
    return this;
  }

  /** El vector del logotipo, dibujado como vector dentro del PDF: quien abra la
   *  hoja puede acercarse cuanto quiera y sigue sin haber un solo píxel. */
  figuras(lectura: LecturaDeSvg, xMm: number, yMm: number, escala = 1): this {
    for (const figura of lectura.figuras) {
      const [r, g, b] = hex(figura.hex);
      this.ops.push(`${n3(r)} ${n3(g)} ${n3(b)} rg`);
      const trozos: string[] = [];
      const xy = (p: { x: number; y: number }) =>
        `${n3(this.x(xMm + p.x * escala))} ${n3(this.y(yMm + p.y * escala))}`;
      /* LAS CÚBICAS VAN COMO CÚBICAS (`c`), no muestreadas: a 3000 % un
       * polígono de 16 lados se ve facetado y una curva no. */
      for (const anillo of figura.trazos) {
        trozos.push(`${xy(anillo.inicio)} m`);
        for (const t of anillo.tramos) {
          trozos.push(t.tipo === "L" ? `${xy(t.a)} l` : `${xy(t.c1)} ${xy(t.c2)} ${xy(t.a)} c`);
        }
        trozos.push("h");
      }
      /* `f*` es relleno par-impar, el mismo `fill-rule="evenodd"` del SVG: sin
       * él los huecos de una letra se rellenarían de color. */
      this.ops.push(...trozos, "f*");
    }
    return this;
  }

  imagen(img: ImagenRgba, xMm: number, yMm: number, anchoMm: number, altoMm: number): this {
    const nombre = `Im${this.imagenes.length + 1}`;
    this.imagenes.push({ nombre, img });
    this.ops.push(
      "q",
      `${n3(anchoMm * PT_POR_MM)} 0 0 ${n3(altoMm * PT_POR_MM)} ${n3(this.x(xMm))} ${n3(this.y(yMm + altoMm))} cm`,
      `/${nombre} Do`,
      "Q",
    );
    return this;
  }

  contenido(): string {
    return this.ops.join("\n");
  }
}

/* ── El documento ────────────────────────────────────────────────────────── */

const latin1 = (s: string): Uint8Array => {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) b[i] = s.charCodeAt(i) & 0xff;
  return b;
};

export type MetadatosPdf = { titulo: string; autor?: string; asunto?: string };

export class DocumentoPdf {
  readonly paginas: PaginaPdf[] = [];
  constructor(private readonly meta: MetadatosPdf) {}

  pagina(anchoMm = 210, altoMm = 297): PaginaPdf {
    const p = new PaginaPdf(anchoMm, altoMm);
    this.paginas.push(p);
    return p;
  }

  async bytes(): Promise<Uint8Array> {
    const objetos: (string | Uint8Array)[][] = [];
    const nuevo = (partes: (string | Uint8Array)[]): number => {
      objetos.push(partes);
      return objetos.length;
    };

    const fuente = nuevo([
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    ]);
    const negrita = nuevo([
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    ]);

    const idPaginas = nuevo(["<< >>"]);
    const idsPagina: number[] = [];

    for (const p of this.paginas) {
      const recursos: string[] = [];
      for (const { nombre, img } of p.imagenes) {
        /* El alfa se aplana contra blanco: el PDF de una hoja se imprime en
         * papel blanco, y una máscara suave aquí sólo agregaría peso. */
        const rgb = new Uint8Array(img.width * img.height * 3);
        for (let i = 0; i < img.width * img.height; i += 1) {
          const a = (img.data[i * 4 + 3] ?? 255) / 255;
          for (let c = 0; c < 3; c += 1) {
            rgb[i * 3 + c] = Math.round((img.data[i * 4 + c] ?? 0) * a + 255 * (1 - a));
          }
        }
        const datos = await desinflar(rgb);
        const id = nuevo([
          `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${datos.length} >>\nstream\n`,
          datos,
          "\nendstream",
        ]);
        recursos.push(`/${nombre} ${id} 0 R`);
      }

      const cuerpo = await desinflar(latin1(p.contenido()));
      const idContenido = nuevo([
        `<< /Length ${cuerpo.length} /Filter /FlateDecode >>\nstream\n`,
        cuerpo,
        "\nendstream",
      ]);
      const idPagina = nuevo([
        `<< /Type /Page /Parent ${idPaginas} 0 R /MediaBox [0 0 ${n3(p.anchoMm * PT_POR_MM)} ${n3(p.altoMm * PT_POR_MM)}]` +
          ` /Resources << /Font << /F1 ${fuente} 0 R /F2 ${negrita} 0 R >>` +
          (recursos.length > 0 ? ` /XObject << ${recursos.join(" ")} >>` : "") +
          ` >> /Contents ${idContenido} 0 R >>`,
      ]);
      idsPagina.push(idPagina);
    }

    objetos[idPaginas - 1] = [
      `<< /Type /Pages /Count ${idsPagina.length} /Kids [${idsPagina.map((i) => `${i} 0 R`).join(" ")}] >>`,
    ];

    const idInfo = nuevo([
      `<< /Title (${escapar(aWinAnsi(this.meta.titulo))}) /Producer (UNITAM PV-NT)` +
        (this.meta.autor ? ` /Author (${escapar(aWinAnsi(this.meta.autor))})` : "") +
        (this.meta.asunto ? ` /Subject (${escapar(aWinAnsi(this.meta.asunto))})` : "") +
        " >>",
    ]);
    const idCatalogo = nuevo([`<< /Type /Catalog /Pages ${idPaginas} 0 R >>`]);

    const partes: Uint8Array[] = [];
    let largo = 0;
    const empujar = (p: string | Uint8Array) => {
      const b = typeof p === "string" ? latin1(p) : p;
      partes.push(b);
      largo += b.length;
    };

    empujar("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n");
    const posiciones: number[] = [];
    for (let i = 0; i < objetos.length; i += 1) {
      posiciones.push(largo);
      empujar(`${i + 1} 0 obj\n`);
      for (const parte of objetos[i] ?? []) empujar(parte);
      empujar("\nendobj\n");
    }

    const inicioXref = largo;
    let xref = `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
    for (const pos of posiciones) xref += `${String(pos).padStart(10, "0")} 00000 n \n`;
    empujar(xref);
    empujar(
      `trailer\n<< /Size ${objetos.length + 1} /Root ${idCatalogo} 0 R /Info ${idInfo} 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`,
    );

    const salida = new Uint8Array(largo);
    let o = 0;
    for (const p of partes) {
      salida.set(p, o);
      o += p.length;
    }
    return salida;
  }
}
