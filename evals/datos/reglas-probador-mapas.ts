import sharp from "sharp";
import { coloresDelBordado, mapasDelBordado } from "@/lib/probador-telas/mapas";
import { PUNTADA, type MapasDelBordado } from "@/lib/probador-telas/tipos";

/* Probador de telas · pieza 1: de la imagen del logotipo a los mapas del
 * bordado. Casos sintéticos con la respuesta conocida de antemano.
 * Correr: npx tsx evals/datos/reglas-probador-mapas.ts */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

type Rgba = [number, number, number, number];
/** Imagen por cobertura con supermuestreo 4×4 (antialias real). `pintar`
 *  regresa el color en (x, y) continuo o null. `fondo` null = transparente. */
function imagen(
  w: number,
  h: number,
  pintar: (x: number, y: number) => Rgba | null,
  fondo: Rgba | null,
  ss = 4,
) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      let r = 0, g = 0, b = 0, a = 0; // prettier-ignore
      for (let j = 0; j < ss; j += 1)
        for (let i = 0; i < ss; i += 1) {
          const c = pintar(x + (i + 0.5) / ss, y + (j + 0.5) / ss) ?? fondo;
          if (!c) continue;
          r += c[0] * c[3];
          g += c[1] * c[3];
          b += c[2] * c[3];
          a += c[3];
        }
      const o = (y * w + x) * 4;
      if (a > 0) {
        rgba[o] = r / a;
        rgba[o + 1] = g / a;
        rgba[o + 2] = b / a;
      }
      rgba[o + 3] = a / (ss * ss);
    }
  return { ancho: w, alto: h, rgba };
}

const ROJO: Rgba = [200, 20, 30, 255];
const AZUL: Rgba = [20, 40, 160, 255];
const BLANCO: Rgba = [255, 255, 255, 255];

const cuenta = (m: MapasDelBordado, t: number) => m.tipo.reduce((a, v) => a + (v === t ? 1 : 0), 0);
const tinta = (m: MapasDelBordado) => m.tipo.reduce((a, v) => a + (v ? 1 : 0), 0);
/** Diferencia entre dos líneas (sin sentido), en grados 0..90. */
const difLinea = (a: number, b: number) => {
  let d = Math.abs(a - b) % Math.PI;
  if (d > Math.PI / 2) d = Math.PI - d;
  return (d * 180) / Math.PI;
};

/* 1. Anillo delgado: satín, el hilo cruza la columna (radial). */
{
  const W = 400, cx = 200, cy = 200, R = 150, g = 10; // prettier-ignore
  const img = imagen(
    W,
    W,
    (x, y) => (Math.abs(Math.hypot(x - cx, y - cy) - R) < g ? ROJO : null),
    null,
  );
  const m = mapasDelBordado(img, { anchoCm: 8, altoCm: 8 }); // 0.2 mm/px → anillo de 4 mm
  const n = tinta(m);
  const satin = cuenta(m, PUNTADA.satin);
  comprobar(
    "anillo de 4 mm → satín",
    satin / n > 0.97,
    `${((100 * satin) / n).toFixed(1)} % satín`,
  );
  let suma = 0, k = 0, peor = 0; // prettier-ignore
  for (let p = 0; p < m.ancho * m.alto; p += 1) {
    if (m.tipo[p] !== PUNTADA.satin) continue;
    const x = (p % m.ancho) + 0.5;
    const y = Math.floor(p / m.ancho) + 0.5;
    const e = difLinea(m.angulo[p]!, Math.atan2(y - cy, x - cx));
    suma += e;
    k += 1;
    peor = Math.max(peor, e);
  }
  comprobar(
    "satín: ángulo perpendicular a la orilla (radial)",
    suma / k < 5 && peor < 25,
    `error medio ${(suma / k).toFixed(2)}°, peor ${peor.toFixed(1)}°`,
  );
  const cresta = m.altura[cy * m.ancho + cx + R]!;
  comprobar("satín: relieve redondeado, cresta alta", cresta > 0.9, `cresta ${cresta.toFixed(2)}`);
}

/* 2. Letra «L» delgada: satín, ángulo perpendicular en cada brazo. */
{
  const img = imagen(
    300,
    300,
    (x, y) =>
      (x > 50 && x < 70 && y > 40 && y < 260) || (x > 50 && x < 250 && y > 240 && y < 260)
        ? AZUL
        : null,
    null,
  );
  const m = mapasDelBordado(img, { anchoCm: 6, altoCm: 6 }); // 0.2 mm/px → trazo de 4 mm
  const vert = m.angulo[150 * 300 + 60]!;
  const horiz = m.angulo[250 * 300 + 150]!;
  comprobar(
    "letra L: brazo vertical cruza en horizontal, brazo horizontal en vertical",
    m.tipo[150 * 300 + 60] === PUNTADA.satin &&
      difLinea(vert, 0) < 5 &&
      difLinea(horiz, Math.PI / 2) < 5,
    `vertical ${((vert * 180) / Math.PI).toFixed(1)}°, horizontal ${((horiz * 180) / Math.PI).toFixed(1)}°`,
  );
}

/* 3. Cuadro grande → relleno a ±45°, casi plano. */
{
  const img = imagen(
    500,
    500,
    (x, y) => (x > 50 && x < 450 && y > 50 && y < 450 ? ROJO : null),
    null,
  );
  const m = mapasDelBordado(img, { anchoCm: 10, altoCm: 10 }); // cuadro de 8 cm
  const n = tinta(m);
  const rel = cuenta(m, PUNTADA.relleno);
  comprobar(
    "cuadro de 8 cm → relleno",
    rel / n > 0.99,
    `${((100 * rel) / n).toFixed(2)} % relleno`,
  );
  const a = m.angulo[250 * 500 + 250]!;
  const h = m.altura[250 * 500 + 250]!;
  const orilla = m.altura[250 * 500 + 51]!;
  comprobar(
    "relleno: ángulo de 45°",
    difLinea(a, Math.PI / 4) < 0.01,
    `${((a * 180) / Math.PI).toFixed(1)}°`,
  );
  comprobar(
    "relleno: casi plano (0.55–0.7) con bisel en la orilla",
    h >= 0.55 && h <= 0.7 && orilla < h,
    `centro ${h.toFixed(2)}, orilla ${orilla.toFixed(2)}`,
  );
}

/* 4. Línea de 1 px a escala chica → corrida a lo largo del trazo. */
{
  const img = imagen(
    200,
    60,
    (x, y) => (x > 20 && x < 180 && y >= 30 && y < 31 ? AZUL : null),
    null,
    1,
  );
  const m = mapasDelBordado(img, { anchoCm: 4, altoCm: 1.2 }); // 0.2 mm/px → 0.2 mm
  const n = tinta(m);
  const cor = cuenta(m, PUNTADA.corrida);
  const a = m.angulo[30 * 200 + 100]!;
  comprobar("línea de 0.2 mm → corrida", cor === n && n > 0, `${cor}/${n} px corrida`);
  comprobar(
    "corrida: a lo largo del trazo (horizontal)",
    difLinea(a, 0) < 2,
    `${((a * 180) / Math.PI).toFixed(1)}°`,
  );
  const img2 = imagen(
    120,
    120,
    (x, y) => (Math.floor(x) === Math.floor(y) && x > 10 && x < 110 ? AZUL : null),
    null,
    1,
  );
  const m2 = mapasDelBordado(img2, { anchoCm: 2.4, altoCm: 2.4 });
  const a2 = m2.angulo[60 * 120 + 60]!;
  comprobar(
    "corrida diagonal: a lo largo del trazo (45°)",
    m2.tipo[60 * 120 + 60] === PUNTADA.corrida && difLinea(a2, Math.PI / 4) < 5,
    `${((a2 * 180) / Math.PI).toFixed(1)}°`,
  );
}

/* 5. Dos colores pegados → 2 regiones, 2 hilos; rellenos alternan ±45°. */
{
  const img = imagen(
    400,
    200,
    (x, y) => (y > 20 && y < 180 && x > 20 && x < 380 ? (x < 200 ? ROJO : AZUL) : null),
    null,
  );
  const m = mapasDelBordado(img, { anchoCm: 20, altoCm: 10 });
  const regs = new Set(m.region).size - 1;
  comprobar(
    "dos colores → 2 regiones y 2 hilos",
    regs === 2 && m.hilos.length === 2,
    `${regs} regiones, hilos ${m.hilos.map((h) => h.hex).join(" ")}`,
  );
  const izq = m.region[100 * 400 + 100]!;
  comprobar(
    "región i → hilos[i-1] con su color",
    m.hilos[izq - 1]!.hex === "#c8141e",
    m.hilos[izq - 1]!.hex,
  );
  const a1 = m.angulo[100 * 400 + 100]!;
  const a2 = m.angulo[100 * 400 + 300]!;
  comprobar(
    "rellenos vecinos alternan ±45°",
    difLinea(a1, a2) > 89,
    `${((a1 * 180) / Math.PI).toFixed(0)}° / ${((a2 * 180) / Math.PI).toFixed(0)}°`,
  );
}

/* 6. Antialias no agrega hilos: disco rojo sobre transparente, y rojo + azul
 *    tocándose con su franja morada. */
{
  const disco = imagen(
    300,
    300,
    (x, y) => (Math.hypot(x - 150, y - 150) < 120 ? ROJO : null),
    null,
  );
  const m = mapasDelBordado(disco, { anchoCm: 6, altoCm: 6 });
  comprobar(
    "disco con antialias (transparente) → 1 hilo",
    m.hilos.length === 1,
    `${m.hilos.length} hilos`,
  );
  const dos = imagen(
    300,
    300,
    (x, y) => {
      const r = Math.hypot(x - 150, y - 150);
      return r < 60 ? AZUL : r < 130 ? ROJO : null;
    },
    null,
  );
  const m2 = mapasDelBordado(dos, { anchoCm: 6, altoCm: 6 });
  const unicos = new Set(m2.hilos.map((h) => h.hex));
  comprobar(
    "rojo + azul con franja morada → 2 hilos, 2 regiones",
    unicos.size === 2 && m2.hilos.length === 2,
    [...unicos].join(" "),
  );
}

/* 7. Fondo blanco sin alfa: se separa por el color de la orilla. */
{
  const img = imagen(
    300,
    300,
    (x, y) => (Math.hypot(x - 150, y - 150) < 100 ? ROJO : null),
    BLANCO,
  );
  const m = mapasDelBordado(img, { anchoCm: 6, altoCm: 6 });
  const n = tinta(m);
  const esperado = Math.PI * 100 * 100;
  comprobar(
    "fondo blanco sin alfa → el disco, sin el fondo",
    Math.abs(n - esperado) / esperado < 0.03 && m.color[3] === 0,
    `${n} px tinta vs ${esperado.toFixed(0)} esperados`,
  );
  comprobar(
    "fondo blanco: el halo rosa no es hilo",
    m.hilos.length === 1,
    m.hilos.map((h) => h.hex).join(" "),
  );
}

/* 8. Hilos del estudio: cada bloque se encaja al más cercano de la lista. */
{
  const img = imagen(
    300,
    150,
    (x, y) => (y > 20 && y < 130 && x > 20 && x < 280 ? (x < 150 ? ROJO : AZUL) : null),
    null,
  );
  const lista = [
    { hex: "#000000", clave: "1000", nombre: "Negro" },
    { hex: "#d01020", clave: "1018", nombre: "Rojo" },
    { hex: "#102090", clave: "1043", nombre: "Azul" },
  ];
  const m = mapasDelBordado(img, { anchoCm: 15, altoCm: 7.5 }, { hilos: lista });
  const claves = m.hilos
    .map((h) => h.clave)
    .sort()
    .join(",");
  comprobar(
    "encaja a los hilos del estudio",
    claves === "1018,1043" && m.color[(75 * 300 + 60) * 4] === 0xd0,
    claves,
  );
}

/* 9. Determinismo y 10. tiempo (1024 px, varias formas y colores). */
{
  const W = 1024;
  const img = imagen(
    W,
    W,
    (x, y) => {
      if (Math.abs(Math.hypot(x - 300, y - 300) - 200) < 15) return ROJO;
      if (x > 600 && x < 950 && y > 100 && y < 450) return AZUL;
      if (x > 100 && x < 900 && Math.abs(y - 700) < 40) return [240, 200, 20, 255];
      if (x > 100 && x < 900 && y >= 850 && y < 851) return ROJO;
      return null;
    },
    null,
    2,
  );
  const t0 = performance.now();
  const a = mapasDelBordado(img, { anchoCm: 10, altoCm: 10 });
  const ms = performance.now() - t0;
  const b = mapasDelBordado(img, { anchoCm: 10, altoCm: 10 });
  const igual = (x: ArrayLike<number>, y: ArrayLike<number>) =>
    x.length === y.length &&
    Array.prototype.every.call(x, (v: number, i: number) => Object.is(v, y[i]));
  comprobar(
    "determinismo: dos corridas idénticas",
    igual(a.color, b.color) &&
      igual(a.altura, b.altura) &&
      igual(a.angulo, b.angulo) &&
      igual(a.tipo, b.tipo) &&
      igual(a.region, b.region) &&
      JSON.stringify(a.hilos) === JSON.stringify(b.hilos),
  );
  comprobar(
    "tiempo a 1024 px < 1500 ms (presupuesto del navegador medio)",
    ms < 1500,
    `${ms.toFixed(0)} ms`,
  );
  const tipos = [PUNTADA.satin, PUNTADA.relleno, PUNTADA.corrida].map((t) => cuenta(a, t));
  comprobar(
    "logotipo mixto: los tres tipos de puntada",
    tipos.every((v) => v > 0),
    `satín ${tipos[0]}, relleno ${tipos[1]}, corrida ${tipos[2]}; ${a.hilos.length} regiones`,
  );
}

/* 11. Reducción: 2048 px → mapa de 1024 y cm/px de la medida. */
{
  const img = imagen(
    2048,
    1024,
    (x, y) => (x > 100 && x < 1900 && y > 100 && y < 900 ? AZUL : null),
    null,
    1,
  );
  const m = mapasDelBordado(img, { anchoCm: 20, altoCm: 10 });
  comprobar(
    "reduce a 1024 de lado y escala en cm/px",
    m.ancho === 1024 && m.alto === 512 && Math.abs(m.cmPorPx - 20 / 1024) < 1e-9,
    `${m.ancho}×${m.alto}, ${m.cmPorPx.toFixed(5)} cm/px`,
  );
}

/* 12–13. Logotipos reales. */
async function cargar(f: string) {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { ancho: info.width, alto: info.height, rgba: new Uint8ClampedArray(data) };
}
/** Islas: manchas conexas de un tipo dentro de la misma región, rodeadas de
 *  otro tipo, más chicas que 1 mm². */
function islas(m: MapasDelBordado): number {
  const N = m.ancho * m.alto;
  const visto = new Uint8Array(N);
  const pila: number[] = [];
  let n = 0;
  for (let s = 0; s < N; s += 1) {
    if (!m.tipo[s] || visto[s]) continue;
    const r = m.region[s];
    const t = m.tipo[s];
    let area = 0;
    let tocaOtro = false;
    pila.push(s);
    visto[s] = 1;
    while (pila.length) {
      const p = pila.pop()!;
      area += 1;
      const x = p % m.ancho;
      const y = (p - x) / m.ancho;
      for (let dy = -1; dy <= 1; dy += 1)
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= m.ancho || yy >= m.alto) continue;
          const q = yy * m.ancho + xx;
          if (m.region[q] !== r) continue;
          if (m.tipo[q] !== t) tocaOtro = true;
          else if (!visto[q]) {
            visto[q] = 1;
            pila.push(q);
          }
        }
    }
    if (tocaOtro && area * (m.cmPorPx * 10) ** 2 < 1) n += 1;
  }
  return n;
}
{
  const img = await cargar("evals/logos-de-prueba/01-recorte.png");
  const t0 = performance.now();
  const m = mapasDelBordado(img, { anchoCm: 9, altoCm: (9 * img.alto) / img.ancho });
  const ms = performance.now() - t0;
  const colores = coloresDelBordado(m);
  comprobar(
    "01-recorte real: colores de hilo ≤ 12 (son 3: rojo, azul, amarillo)",
    colores.length === 3 && colores.length <= 12,
    `${colores.length} colores (${colores.map((c) => c.hex).join(" ")}); ${m.hilos.length} regiones = las ~30 cuentas de la línea punteada + 6 figuras; ${ms.toFixed(0)} ms`,
  );
  comprobar("01-recorte real: sin islas < 1 mm² de otro tipo", islas(m) === 0, `${islas(m)} islas`);
}
{
  const img = await cargar("public/logo-unitam.png");
  const t0 = performance.now();
  const m = mapasDelBordado(img, { anchoCm: 9, altoCm: (9 * img.alto) / img.ancho });
  const ms = performance.now() - t0;
  const n = tinta(m);
  const [s, r, c] = [PUNTADA.satin, PUNTADA.relleno, PUNTADA.corrida].map(
    (t) => (100 * cuenta(m, t)) / n,
  );
  comprobar(
    "logo-unitam a 9 cm: letras y venado (trazos 1.5–4.5 mm) mayormente satín, sin relleno, corrida sólo en astas y remates",
    s! > 75 && r! < 5 && c! < 20 && coloresDelBordado(m).length === 1,
    `satín ${s!.toFixed(1)} %, relleno ${r!.toFixed(1)} %, corrida ${c!.toFixed(1)} %; ${ms.toFixed(0)} ms`,
  );
  comprobar(
    "logo-unitam a 9 cm: sin islas < 1 mm² de otro tipo",
    islas(m) === 0,
    `${islas(m)} islas`,
  );
}
{
  /* Mancha gruesa que no es columna → relleno: disco de 7 mm. */
  const img = imagen(200, 200, (x, y) => (Math.hypot(x - 100, y - 100) < 35 ? AZUL : null), null);
  const m = mapasDelBordado(img, { anchoCm: 2, altoCm: 2 });
  const rel = (100 * cuenta(m, PUNTADA.relleno)) / tinta(m);
  comprobar(
    "disco de 7 mm (mancha, no columna) → relleno",
    rel > 95,
    `${rel.toFixed(1)} % relleno`,
  );
}

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
