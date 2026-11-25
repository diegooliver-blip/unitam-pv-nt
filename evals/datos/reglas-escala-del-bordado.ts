/* El bordado se pinta a la escala de la foto: cm × % por cm, no por el
 * encuadre de la posición. Caso real (2026-10-27): polo PLCSTPCJ6310C, pecho
 * izquierdo 8.5 cm y espalda 23 cm salían al 72 % y 80 % de su medida. */
import { posicionesDelMapa, PCT_POR_CM_FRENTE } from "@/lib/mapa-de-posiciones";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { posicionEnLaTalla } from "@/components/erp/bordado/posiciones-del-bordado";
import { anchoDelBordadoPct } from "@/components/flujo/paso3/vistas";
import type { Eleccion } from "@/lib/pedido-erp";
import { cmDeTamano } from "@/lib/bordado";
import sharp from "sharp";

/* MEDIDA INDEPENDIENTE DE LA FÓRMULA: el ancho del torso de CADA modelo, medido
 * sobre su foto de frente (silueta bajo las axilas, media de las filas 45–55 %).
 * El torso real se toma de 51.4 cm, el de la polo de referencia (no hay medida
 * de prenda en cm en datos-reales/: hueco declarado). %/cm esperado =
 * torso % / 51.4. Si alguien cambia la foto o la escala, esto lo ve. */
const TORSO_CM = 51.4;
/* Manga larga: a la altura de la cintura (filas 66–76 %) la fila trae brazo,
 * torso y brazo separados por fondo blanco; se toma el bloque del centro. */
async function torsoEntreBrazos(sku: string): Promise<number> {
  const { data, info } = await sharp(`public/prendas/${sku}-frente.webp`)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const W = info.width;
  const vals: number[] = [];
  for (const yp of [0.66, 0.68, 0.7, 0.72, 0.74, 0.76]) {
    const y = Math.round(info.height * yp);
    const tela: boolean[] = [];
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      tela.push(data[i + 3]! > 20 && !(data[i]! > 245 && data[i + 1]! > 245 && data[i + 2]! > 245));
    }
    const bloques: [number, number][] = [];
    for (let x = 0; x < W; x++) {
      if (!tela[x]) continue;
      const ultimo = bloques[bloques.length - 1];
      if (ultimo && x - ultimo[1] < W * 0.02) ultimo[1] = x;
      else bloques.push([x, x]);
    }
    const c = bloques.find(([a, b]) => a <= W / 2 && b >= W / 2);
    if (c && bloques.length >= 3) vals.push(((c[1] - c[0]) / W) * 100);
  }
  vals.sort((a, b) => a - b);
  return vals[Math.floor(vals.length / 2)]!;
}
async function torsoPct(sku: string): Promise<number> {
  const { data, info } = await sharp(`public/prendas/${sku}-frente.webp`)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const filas = [0.45, 0.5, 0.55].map((yp) => {
    const b = Math.round(info.height * yp) * info.width * 4;
    let t0 = -1;
    let t1 = -1;
    for (let x = 0; x < info.width; x++) {
      const i = b + x * 4;
      const d =
        Math.abs(data[i]! - data[b]!) +
        Math.abs(data[i + 1]! - data[b + 1]!) +
        Math.abs(data[i + 2]! - data[b + 2]!);
      if (d > 30 && data[i + 3]! > 40) {
        if (t0 < 0) t0 = x;
        t1 = x;
      }
    }
    return ((t1 - t0 + 1) / info.width) * 100;
  });
  return Math.min(...filas);
}

const sku = "PLCSTPCJ6310C";
const casos: Record<string, { cm: number; vista: string }> = {
  "Pecho izquierdo": { cm: 8.5, vista: "Frente" },
  Espalda: { cm: 23, vista: "Espalda" },
};
let fallas = 0;
for (const f of posicionesDelMapa(sku).filter((x) => x.nombre in casos)) {
  const { cm, vista } = casos[f.nombre]!;
  const e = {
    modo: "imagen",
    logo: "X",
    arte: { anchoCm: cm, altoCm: 2, medidaFijada: true },
  } as unknown as Eleccion;
  for (const p of posicionesParaDibujar({ [f.clave]: e }, sku)) {
    for (const talla of ["CH", "0M", "2L"]) {
      const pct = anchoDelBordadoPct(posicionEnLaTalla(p, talla, sku), e, vista);
      const esperado = cm * ((await torsoPct(sku)) / TORSO_CM);
      const ok = Math.abs(pct - esperado) < 0.05;
      if (!ok) fallas++;
      console.log(
        `${ok ? "ok  " : "FALLA"} ${f.nombre} ${talla} ${cm} cm → ${pct.toFixed(2)} % (esperado ${esperado.toFixed(2)} %)`,
      );
    }
  }
}
/* SIN AJUSTE TAMBIÉN A ESCALA REAL (Diego, 2026-11-13: «se ven excesivamente
 * chiquitos»). Antes se pintaba el encuadre × factor: pecho chico 8.5 cm salía a
 * 6.1 cm en la polo y a 5.1 cm en la camisa. Proporción logo/prenda real, ±10 %. */
const sinAjuste: {
  sku: string;
  pos: string;
  tam: "chico" | "mediano" | "grande";
  vista: string;
  /** Manga larga: los brazos cuelgan junto al torso (ver `torsoEntreBrazos`). */
  brazos?: boolean;
}[] = [
  /* Tres medidas (Diego, 2026-11-25 noche): en pecho (aro 13) sólo existe
   * Chico; los casos que medían el Mediano de pecho ahora miden su Chico. */
  { sku: "PLCSTPCJ6310C", pos: "Pecho izquierdo", tam: "chico", vista: "Frente" },
  { sku: "PLCSTPCJ6310C", pos: "Frente centrado", tam: "chico", vista: "Frente" },
  { sku: "PLCSTPCJ6310C", pos: "Espalda", tam: "grande", vista: "Espalda" },
  { sku: "CACSMC0A2203C", pos: "Pecho izquierdo", tam: "chico", vista: "Frente" },
  { sku: "CACSMC0A2203C", pos: "Pecho derecho", tam: "chico", vista: "Frente" },
  /* LAS FAMILIAS QUE SE PINTABAN CON EL ENCUADRE (Diego, 2026-11-16: «en la
   * camisa se ve más chico el logotipo»): camisa ejecutiva y CAVSML de manga
   * larga, filipina y chaleco salían 28–35 % chicos contra su torso. */
  { sku: "CAEJSMCO0101C", pos: "Pecho izquierdo", tam: "chico", vista: "Frente" },
  { sku: "CAVSML0F4301C", pos: "Pecho izquierdo", tam: "chico", vista: "Frente", brazos: true },
  { sku: "FICSMCUB5501U", pos: "Pecho izquierdo", tam: "chico", vista: "Frente" },
  { sku: "JCCSCC0D0319D", pos: "Pecho izquierdo", tam: "chico", vista: "Frente" },
];
for (const c of sinAjuste) {
  const f = posicionesDelMapa(c.sku).find((x) => x.nombre === c.pos);
  if (!f) {
    fallas++;
    console.log(`FALLA ${c.sku} sin ${c.pos}`);
    continue;
  }
  const e = { modo: "imagen", logo: "X", tamano: c.tam } as unknown as Eleccion;
  for (const p of posicionesParaDibujar({ [f.clave]: e }, c.sku)) {
    const pt = posicionEnLaTalla(p, "0M", c.sku);
    const cm = cmDeTamano(pt, c.tam)!;
    const pct = anchoDelBordadoPct(pt, e, c.vista);
    const torso = c.brazos ? await torsoEntreBrazos(c.sku) : await torsoPct(c.sku);
    const esperado = cm * (torso / TORSO_CM);
    const ok = Math.abs(pct / esperado - 1) <= 0.1;
    if (!ok) fallas++;
    console.log(
      `${ok ? "ok  " : "FALLA"} sin ajuste ${c.sku} ${c.pos} ${c.tam} ${cm} cm → ${pct.toFixed(2)} % (foto ${esperado.toFixed(2)} % ±10 %)`,
    );
  }
}
/* La foto lo respalda: el torso de la polo mide 59 % del ancho (silueta de
 * PLCSTPCJ6310C-frente.webp a y=45–70 %) ≈ 52 cm → 1.13 %/cm ≈ 15/13. */
console.log(fallas ? `${fallas} falla(s)` : "escala del bordado: todo ok");
process.exit(fallas ? 1 : 0);
