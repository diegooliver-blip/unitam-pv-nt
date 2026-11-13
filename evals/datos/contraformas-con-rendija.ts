/* CONTRAFORMAS CON RENDIJA vs FRANJA EMPAREDADA (2026-11-13, tercera vuelta
 * del Burger King). Llama directo a `conInteriorLleno` con el predicado del
 * color del fondo, como lo hace el pipeline sobre fondo liso. Lo que el
 * revisor demostró: la regla del fondo emparedado (4ac819cb) borraba la
 * contraforma de un anillo con rendija de 3 px (7 885 px → 0). */
import sharp from "sharp";
import { conInteriorLleno, predicadoColorDelFondo } from "@/lib/vector/interior-lleno";

const W = 400;
const H = 400;

export type CasoRendija = {
  id: string;
  svg: string;
  /** true = lo encerrado por la rendija SE CONSERVA (contraforma); false = se va (franja). */
  seConserva: boolean;
};

const lienzo = (cuerpo: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#ffffff"/>${cuerpo}</svg>`;
const letra = (c: string, color: string) =>
  `<text x="200" y="290" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="260" text-anchor="middle" fill="${color}">${c}</text>`;

export const CASOS_RENDIJA: CasoRendija[] = [
  {
    id: "anillo-rendija-3px",
    svg: lienzo(
      `<circle cx="200" cy="200" r="120" fill="none" stroke="#c8102e" stroke-width="24"/><rect x="198" y="60" width="3" height="60" fill="#ffffff"/>`,
    ),
    seConserva: true,
  },
  {
    id: "O-hueco-antialias",
    svg: lienzo(
      letra("O", "#1f4e9a") + `<rect x="60" y="150" width="140" height="2" fill="#ffffff"/>`,
    ),
    seConserva: true,
  },
  {
    id: "e-hueco-antialias",
    svg: lienzo(
      letra("e", "#c8102e") + `<rect x="190" y="60" width="2" height="120" fill="#ffffff"/>`,
    ),
    seConserva: true,
  },
  {
    id: "B-hueco-antialias",
    svg: lienzo(
      letra("B", "#000000") + `<rect x="60" y="120" width="140" height="2" fill="#ffffff"/>`,
    ),
    seConserva: true,
  },
  {
    /* Dos panes que casi se tocan por los dos lados: la franja blanca entre
     * ellos entra por una puerta y sale por la otra. */
    id: "franja-entre-panes",
    svg: lienzo(
      `<rect x="40" y="140" width="320" height="38" fill="#ff8732"/><rect x="40" y="222" width="320" height="38" fill="#ff8732"/>` +
        `<rect x="36" y="140" width="8" height="58" fill="#ff8732"/><rect x="36" y="202" width="8" height="58" fill="#ff8732"/>` +
        `<rect x="356" y="140" width="8" height="58" fill="#ff8732"/><rect x="356" y="202" width="8" height="58" fill="#ff8732"/>`,
    ),
    seConserva: false,
  },
];

/** Corre un caso: blancos encerrados (no tinta, no alcanzados) y cuántos se llenaron. */
export async function medirRendija(c: CasoRendija) {
  const { data, info } = await sharp(Buffer.from(c.svg))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const img = { data: new Uint8ClampedArray(data), width: info.width, height: info.height };
  const n = info.width * info.height;
  const m: boolean[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    m[i] = 765 - data[k]! - data[k + 1]! - data[k + 2]! > 45;
  }
  const sinRegla = conInteriorLleno(m, info.width, info.height, undefined, undefined, true);
  const pred = predicadoColorDelFondo(img, m) ?? undefined;
  const conRegla = conInteriorLleno(m, info.width, info.height, undefined, undefined, true, pred);
  return { sinRegla: sinRegla.llenados, conRegla: conRegla.llenados };
}
