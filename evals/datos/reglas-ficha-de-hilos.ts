import { CATALOGO_PARA_BUSCAR, CATALOGO_PARA_EMPAREJAR } from "@/lib/catalogo-hilos";
import {
  aLab,
  asignarHilo,
  deltaE2000,
  deltaE2000Lab,
  hilosParaElNt,
  type Lab,
} from "@/lib/hilos-mapa";
import { avisosMedibles, fichaDeHilos, nivelDe } from "@/components/erp/bordado/portal/hilos/ficha";
import { leerColoresDeDatos } from "@/lib/leer-colores";
import { leerRgb, type Rgb } from "@/lib/logo-compilador";

/* LA FICHA TÉCNICA DE HILOS (MEJORAS-2026-10-14 §3). Logotipos sintéticos de
 * colores planos con RGB de la carta IRIS real → todos Exacto; nada fuera de
 * la carta; corregir llega al mapa del NT; sin avisos inventados. */

let fallas = 0;
function comprobar(que: string, cierto: boolean, detalle = "") {
  console.log(`${cierto ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!cierto) fallas += 1;
}

const EN_LA_CARTA = new Set(CATALOGO_PARA_BUSCAR.map((h) => h.clave));
const EMPAREJABLES = new Set(CATALOGO_PARA_EMPAREJAR.map((h) => h.clave));
const ESTIMADOS = new Set(CATALOGO_PARA_BUSCAR.filter((h) => h.colorEstimado).map((h) => h.clave));

comprobar("ΔE00 1.99 es Exacto", nivelDe(1.99) === "exacto");
comprobar("ΔE00 2 es Cercano", nivelDe(2) === "cercano");
comprobar("ΔE00 5 es Cercano", nivelDe(5) === "cercano");
comprobar("ΔE00 5.01 es Revisar", nivelDe(5.01) === "revisar");
comprobar(
  "emparejar no trae estimados",
  [...EMPAREJABLES].every((c) => !ESTIMADOS.has(c)),
);
comprobar("hay carta con RGB", EMPAREJABLES.size > 0, `${EMPAREJABLES.size} hilos`);

const conLab = CATALOGO_PARA_EMPAREJAR.map((h) => ({ h, rgb: leerRgb(h.rgb) }))
  .filter((x): x is { h: (typeof CATALOGO_PARA_EMPAREJAR)[number]; rgb: Rgb } => x.rgb != null)
  .map((x) => ({ ...x, lab: aLab(x.rgb) as Lab }));
function distintos(n: number, desde: number) {
  const out: typeof conLab = [];
  for (let k = 0; k < conLab.length && out.length < n; k += 1) {
    const c = conLab[(desde + k * 37) % conLab.length]!;
    if (out.every((o) => deltaE2000Lab(o.lab, c.lab) > 30)) out.push(c);
  }
  return out;
}

function logoPlano(colores: readonly Rgb[], ancho = 360, alto = 200) {
  const data = new Uint8ClampedArray(ancho * alto * 4);
  const margen = 20;
  const franja = Math.floor((ancho - 2 * margen) / colores.length);
  for (let y = margen; y < alto - margen; y += 1)
    for (let x = margen; x < margen + franja * colores.length; x += 1) {
      const c = colores[Math.floor((x - margen) / franja)]!;
      const o = (y * ancho + x) * 4;
      data[o] = c.r;
      data[o + 1] = c.g;
      data[o + 2] = c.b;
      data[o + 3] = 255;
    }
  return { data, width: ancho, height: alto, colorSpace: "srgb" } as unknown as ImageData;
}

for (const [n, desde] of [
  [1, 3],
  [2, 11],
  [3, 40],
  [4, 77],
  [6, 5],
] as const) {
  const elegidos = distintos(n, desde);
  const mapa = leerColoresDeDatos(logoPlano(elegidos.map((e) => e.rgb)));
  const ficha = mapa ? fichaDeHilos(mapa) : [];
  const tag = `${n} planos (${elegidos.map((e) => e.h.clave).join(" ")})`;
  comprobar(`${tag}: ${n} hilos`, ficha.length === n, `salieron ${ficha.length}`);
  comprobar(
    `${tag}: todos Exacto`,
    ficha.length > 0 && ficha.every((r) => r.nivel === "exacto"),
    ficha.map((r) => `${r.clave}:${r.nivel}:${r.deltaE?.toFixed(2)}`).join(" "),
  );
  comprobar(
    `${tag}: cada color tiene hilo a ΔE00 < 2`,
    elegidos.every((e) =>
      ficha.some((r) => {
        const rgb = leerRgb(r.rgb);
        return rgb != null && deltaE2000(rgb, e.rgb) < 2;
      }),
    ),
  );
  const ensenados = ficha.flatMap((r) => [r.clave, ...r.alternativas.map((a) => a.clave)]);
  comprobar(
    `${tag}: nada fuera de la carta`,
    ensenados.every((c) => EN_LA_CARTA.has(c)),
  );
  comprobar(
    `${tag}: sugeridos y alternativas sin estimados`,
    ensenados.every((c) => EMPAREJABLES.has(c) && !ESTIMADOS.has(c)),
  );
  comprobar(
    `${tag}: 2 alternativas distintas del sugerido`,
    ficha.every(
      (r) => r.alternativas.length === 2 && r.alternativas.every((a) => a.clave !== r.clave),
    ),
  );
  const suma = ficha.reduce((s, r) => s + r.cobertura, 0);
  comprobar(`${tag}: cobertura suma 100 %`, Math.abs(suma - 1) < 1e-9, suma.toFixed(4));
  comprobar(
    `${tag}: cobertura pareja`,
    ficha.every((r) => Math.abs(r.cobertura - 1 / n) < 0.05),
    ficha.map((r) => r.cobertura.toFixed(3)).join(" "),
  );
  comprobar(`${tag}: sin avisos`, mapa != null && avisosMedibles(mapa).length === 0);
  if (mapa && ficha.length > 0) {
    const r = ficha[0]!;
    const alt = CATALOGO_PARA_BUSCAR.find((h) => h.clave === r.alternativas[0]?.clave)!;
    const corregido = r.zonas.reduce((m, id) => asignarHilo(m, id, alt), mapa);
    const alNt = hilosParaElNt(corregido).map((h) => h.clave);
    comprobar(
      `${tag}: la alternativa llega al alta del NT y la original sale`,
      alNt.includes(alt.clave) && !alNt.includes(r.clave),
    );
    comprobar(
      `${tag}: el corregido no presume confianza`,
      fichaDeHilos(corregido).find((x) => x.clave === alt.clave)?.nivel === null,
    );
  }
}

console.log(fallas === 0 ? "\nFicha técnica de hilos: todo bien." : `\n${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
