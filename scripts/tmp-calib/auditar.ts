import sharp from "sharp";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { fotoDe } from "@/lib/fotos";
import { posicionDeClave, vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import { dibujarEnSuFamilia } from "@/lib/calibracion-de-dibujo";
import { encuadreEnVista } from "@/lib/bordado";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { normalizarClase } from "@/lib/erp/familia";
import { writeFileSync } from "node:fs";

const cache = new Map<string, (x: number, y: number) => boolean>();
async function tela(src: string) {
  if (cache.has(src)) return cache.get(src)!;
  const { data, info } = await sharp(`public${src}`).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const f = [data[0]!, data[1]!, data[2]!];
  const altoCaja = (W * 4) / 3;
  const fn = (xPct: number, yCaja: number) => {
    const x = Math.round((xPct / 100) * W);
    const y = Math.round((H - altoCaja) / 2 + (yCaja / 100) * altoCaja);
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    const i = (y * W + x) * 4;
    const d = Math.abs(data[i]! - f[0]!) + Math.abs(data[i + 1]! - f[1]!) + Math.abs(data[i + 2]! - f[2]!);
    return data[i + 3]! > 30 && d > 40;
  };
  cache.set(src, fn);
  return fn;
}
const tipo = (n: string) => /Manga/i.test(n) ? "manga" : /Puño/i.test(n) ? "puño" : /Cuello/i.test(n) ? "cuello" : "otra";
async function main() {
  const res: Record<string, { ok: number; mal: number; ej: string[] }> = {};
  const filas: string[] = [];
  for (const p of PRENDAS) {
    const foto = p.foto ? fotoDe(p.foto) : null;
    if (!foto) continue;
    const clase = normalizarClase(p.clase);
    for (const x of posicionesDeLaPrenda(p.sku, { soloBordado: true }).posiciones) {
      const clave = `${x.linea}${x.sublinea}${x.clave}`;
      const base = posicionDeClave(clave, p.sku);
      if (!base) continue;
      const pos = dibujarEnSuFamilia(base, p.sku);
      const nombre = (pos as { calibradaPara?: string }).calibradaPara ?? pos.nombre;
      const t = tipo(nombre);
      if (t === "otra") continue;
      const vista = vistaDeLaPosicion(pos);
      const propia = foto.vistas.find((v) => v[0] === vista)?.[1];
      const mostrada = propia ? vista : "Frente";
      const src = propia ?? foto.principal;
      const e = encuadreEnVista(pos, mostrada);
      const tl = await tela(src);
      const m = Math.min(e.anchoMaxPct, 8) / 2;
      const pts: [number, number][] = [[e.xPct, e.yPct], [e.xPct - m, e.yPct - m * 0.5], [e.xPct + m, e.yPct - m * 0.5], [e.xPct - m, e.yPct + m * 0.5], [e.xPct + m, e.yPct + m * 0.5]];
      const fuera = pts.filter(([a, b]) => !tl(a, b)).length;
      const k = `${clase} · ${t}`;
      res[k] ??= { ok: 0, mal: 0, ej: [] };
      if (fuera === 0) res[k].ok++; else { res[k].mal++; if (res[k].ej.length < 4) res[k].ej.push(`${p.sku} ${nombre} ${mostrada} ${e.xPct}/${e.yPct} fuera=${fuera}`); }
      filas.push([p.sku, clase, clave, nombre, mostrada, e.xPct, e.yPct, e.anchoMaxPct, fuera].join("\t"));
    }
  }
  for (const [k, v] of Object.entries(res).sort()) console.log(k.padEnd(28), "ok", v.ok, "mal", v.mal, v.ej.join(" | "));
  writeFileSync(process.argv[2] ?? "auditoria.tsv", filas.join("\n"));
}
void main();
