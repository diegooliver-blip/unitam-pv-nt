/* SINTÉTICOS DE LA FAMILIA «BURGER KING» · arte digital como el que se sube
 * desde internet (Diego, 2026-11-13). NO es la marca: formas y letras propias,
 * con las dificultades del caso 06 de `10-logica-de-tratamiento-de-fotos.md`:
 * pan CLARO sobre blanco (con brillo casi blanco), letras rojas con contorno
 * blanco que toca el blanco del fondo, arco azul abierto y ™ chico y suelto.
 * La caja verdadera sale del alfa del dibujo, no se escribe a mano. */

import sharp from "sharp";

export type VarianteBurger = {
  id: string;
  /** El archivo como llega (PNG o JPEG). */
  buffer: Buffer;
  /** Caja de la tinta [x0, y0, x1, y1] (x1/y1 exclusivos). */
  caja: [number, number, number, number];
  /** ¿El fondo es transparente en el archivo? */
  transparente: boolean;
};

const W = 640;
const H = 520;

/** Estilo clásico: arco azul, pan claro con brillo, letras con contorno blanco, ™. */
function svgClasico(fondo: string | null) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  ${fondo ? `<rect width="${W}" height="${H}" fill="${fondo}"/>` : ""}
  <path d="M 150 400 A 190 190 0 1 1 505 330" fill="none" stroke="#1f4e9a" stroke-width="30" stroke-linecap="round"/>
  <path d="M 175 235 Q 320 95 465 235 Z" fill="#f2bf5e"/>
  <ellipse cx="270" cy="185" rx="38" ry="12" fill="#fbe9c0"/>
  <path d="M 185 330 L 455 330 Q 450 385 320 392 Q 190 385 185 330 Z" fill="#f2bf5e"/>
  <ellipse cx="300" cy="372" rx="60" ry="7" fill="#fbe9c0"/>
  <g font-family="Arial Black, Arial, sans-serif" font-weight="900" text-anchor="middle"
     fill="#c8102e" stroke="#ffffff" stroke-width="9" paint-order="stroke">
    <text x="320" y="282" font-size="58">BURGER</text>
    <text x="320" y="330" font-size="58">KING</text>
  </g>
  <text x="530" y="120" font-family="Arial, sans-serif" font-size="22" fill="#1f4e9a">TM</text>
</svg>`;
}

/** Estilo plano: dos medias hogazas naranjas y letras rojas, sin contorno. */
function svgPlano(fondo: string | null) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  ${fondo ? `<rect width="${W}" height="${H}" fill="${fondo}"/>` : ""}
  <path d="M 150 230 Q 320 60 490 230 Z" fill="#ff8732"/>
  <path d="M 150 340 L 490 340 Q 480 430 320 440 Q 160 430 150 340 Z" fill="#ff8732"/>
  <g font-family="Arial Black, Arial, sans-serif" font-weight="900" text-anchor="middle" fill="#d62300">
    <text x="320" y="282" font-size="54">BURGER</text>
    <text x="320" y="332" font-size="54">KING</text>
  </g>
</svg>`;
}

async function cajaDelAlfa(svg: string): Promise<[number, number, number, number]> {
  const { data, info } = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let x0 = info.width;
  let y0 = info.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < info.height; y += 1)
    for (let x = 0; x < info.width; x += 1) {
      if (data[(y * info.width + x) * 4 + 3]! < 128) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  return [x0, y0, x1 + 1, y1 + 1];
}

export async function variantesBurger(): Promise<VarianteBurger[]> {
  const cajaC = await cajaDelAlfa(svgClasico(null));
  const cajaP = await cajaDelAlfa(svgPlano(null));
  const blancoC = sharp(Buffer.from(svgClasico("#ffffff")));
  const blancoP = sharp(Buffer.from(svgPlano("#ffffff")));
  return [
    {
      id: "clasico-png",
      buffer: await blancoC.clone().png().toBuffer(),
      caja: cajaC,
      transparente: false,
    },
    {
      id: "clasico-jpg",
      buffer: await blancoC.clone().jpeg({ quality: 78 }).toBuffer(),
      caja: cajaC,
      transparente: false,
    },
    {
      id: "clasico-transparente",
      buffer: await sharp(Buffer.from(svgClasico(null)))
        .png()
        .toBuffer(),
      caja: cajaC,
      transparente: true,
    },
    {
      id: "plano-png",
      buffer: await blancoP.clone().png().toBuffer(),
      caja: cajaP,
      transparente: false,
    },
    {
      id: "plano-crema-jpg",
      buffer: await sharp(Buffer.from(svgPlano("#f5ebdc")))
        .jpeg({ quality: 80 })
        .toBuffer(),
      caja: cajaP,
      transparente: false,
    },
  ];
}
