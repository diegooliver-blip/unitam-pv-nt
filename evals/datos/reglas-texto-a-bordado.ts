import {
  CacheAcotada,
  hexARgb,
  LADO_MAX_TEXTO_PX,
  lienzoDelTexto,
  limpiarAlfa,
  llaveDelTexto,
  paletaDelTexto,
  PASO_HILO_TEXTO_MM,
  PX_POR_MM_TEXTO,
  type TextoABordar,
} from "@/lib/texto-a-bordado";
import { bordadoRealista } from "@/components/erp/bordado/portal/realista/bordado-realista";

/* EL TEXTO POR EL MOTOR DE BORDADO · `src/lib/texto-a-bordado.ts` (2026-11-23).
 * Lo puro: el lienzo mide la caja física de siempre (no se agranda el texto),
 * la llave distingue texto/letra/hilo/tamaño, la caché se acota, el alfa sale
 * limpio con el color exacto del hilo, y el motor le pone satín a las letras. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  if (!ok) fallas++;
  console.log(`${ok ? "ok   " : "FALLA"} ${que}${detalle ? ` — ${detalle}` : ""}`);
}
const cerca = (a: number, b: number, e = 1e-9) => Math.abs(a - b) < e;

const BASE: TextoABordar = {
  anchoCm: 8.4,
  altoCm: 1 + 0.25 + 0.7,
  aireArribaCm: 0.45,
  aireAbajoCm: 0.21,
  renglones: [
    {
      linea: "JUAN PEREZ",
      familia: "inherit",
      colorHex: "#1b2a4a",
      altoCm: 1,
      anchoCm: 8.4,
      arribaCm: 0,
    },
    {
      linea: "VENTAS",
      familia: "inherit",
      colorHex: "#c8a24a",
      altoCm: 0.7,
      anchoCm: 4.2,
      arribaCm: 1.25,
    },
  ],
};

console.log("medidas: la escala física no se toca");
{
  const l = lienzoDelTexto(BASE)!;
  comprobar("ancho en mm = anchoCm × 10", cerca(l.anchoMm, 84));
  comprobar("alto en mm = (alto + aire) × 10", cerca(l.altoMm, (1.95 + 0.45 + 0.21) * 10));
  comprobar("px × mmPorPx = mm exactos (ancho)", cerca(l.anchoPx * l.mmPorPx, l.anchoMm));
  comprobar(
    "alto en px coincide con la caja (±1 px)",
    Math.abs(l.altoPx - l.altoMm * l.pxPorMm) <= 1,
  );
  comprobar("densidad = PX_POR_MM_TEXTO", cerca(l.pxPorMm, PX_POR_MM_TEXTO, 0.02), `${l.pxPorMm}`);
  const r0 = l.renglones[0]!;
  const r1 = l.renglones[1]!;
  comprobar("renglón 1 mide su ancho del ERP", cerca(r0.anchoPx, 84 * l.pxPorMm, 1e-6));
  comprobar("renglón 2 mide su ancho del ERP", cerca(r1.anchoPx, 42 * l.pxPorMm, 1e-6));
  comprobar("base del renglón 1 = (aire + alto) en px", cerca(r0.base, 14.5 * l.pxPorMm, 1e-6));
  comprobar("mayúscula del renglón 1 = 10 mm", cerca(r0.fuentePx * 0.72, 10 * l.pxPorMm, 1e-6));
  comprobar("todo dentro del lienzo", r1.base < l.altoPx && r0.anchoPx <= l.anchoPx + 1e-6);
}
{
  const largo = { ...BASE, anchoCm: 30, renglones: [{ ...BASE.renglones[0]!, anchoCm: 30 }] };
  const l = lienzoDelTexto(largo)!;
  comprobar("texto largo: lado ≤ tope", Math.max(l.anchoPx, l.altoPx) <= LADO_MAX_TEXTO_PX);
  comprobar(
    "texto largo: baja la densidad, NO la medida",
    cerca(l.anchoMm, 300) && l.pxPorMm < PX_POR_MM_TEXTO,
  );
  comprobar("sin medida → null", lienzoDelTexto({ ...BASE, anchoCm: 0 }) === null);
  comprobar("sin renglones → null", lienzoDelTexto({ ...BASE, renglones: [] }) === null);
}

console.log("llave de caché: texto, letra, hilo y tamaño");
{
  const k = llaveDelTexto(BASE);
  const otra = (cambio: (t: TextoABordar) => TextoABordar) =>
    llaveDelTexto(cambio(structuredClone(BASE)));
  comprobar("misma entrada → misma llave", k === llaveDelTexto(structuredClone(BASE)));
  comprobar("otro texto → otra llave", k !== otra((t) => ((t.renglones[1]!.linea = "COMPRAS"), t)));
  comprobar(
    "otra letra → otra llave",
    k !== otra((t) => ((t.renglones[0]!.familia = "cursive"), t)),
  );
  comprobar(
    "otro hilo → otra llave",
    k !== otra((t) => ((t.renglones[0]!.colorHex = "#ff0000"), t)),
  );
  comprobar("otro tamaño → otra llave", k !== otra((t) => ((t.renglones[0]!.altoCm = 1.2), t)));
  comprobar(
    "hex en mayúsculas = misma llave",
    k === otra((t) => ((t.renglones[0]!.colorHex = "#1B2A4A"), t)),
  );
}
{
  const c = new CacheAcotada<number>(2);
  c.set("a", 1);
  c.set("b", 2);
  c.get("a");
  c.set("c", 3);
  comprobar(
    "caché acotada: sale la menos usada",
    c.size === 2 && c.get("b") === undefined && c.get("a") === 1,
  );
}

console.log("paleta y alfa limpio");
{
  comprobar(
    "hex de 3 dígitos",
    JSON.stringify(hexARgb("#fa0")) === JSON.stringify({ r: 255, g: 170, b: 0 }),
  );
  comprobar("hex inválido → null (no se inventa color)", hexARgb("azul") === null);
  const dup = {
    ...BASE,
    renglones: [BASE.renglones[0]!, { ...BASE.renglones[1]!, colorHex: "#1b2a4a" }],
  };
  comprobar(
    "paleta sin repetidos",
    paletaDelTexto(BASE).length === 2 && paletaDelTexto(dup).length === 1,
  );
  const d = new Uint8ClampedArray([30, 40, 70, 200, 9, 9, 9, 60, 190, 160, 80, 255]);
  limpiarAlfa(d, paletaDelTexto(BASE));
  comprobar(
    "dentro → color exacto del hilo, opaco",
    d[0] === 0x1b && d[1] === 0x2a && d[2] === 0x4a && d[3] === 255,
  );
  comprobar("fuera → transparente", d[4] === 0 && d[7] === 0);
  comprobar("cada píxel toma SU hilo", d[8] === 0xc8 && d[9] === 0xa2 && d[10] === 0x4a);
}

console.log("el motor: letras en satín de columna");
{
  comprobar("densidad del texto ≥ 20 px/mm", PX_POR_MM_TEXTO >= 20);
  comprobar(
    "separación de puntada 0.35–0.45 mm",
    PASO_HILO_TEXTO_MM >= 0.35 && PASO_HILO_TEXTO_MM <= 0.45,
  );
  /* Una «I» de 10 mm × 1.6 mm a la densidad del texto. */
  const mmPx = 1 / PX_POR_MM_TEXTO;
  const w = Math.round(6 / mmPx);
  const h = Math.round(14 / mmPx);
  const x0 = Math.round(2.2 / mmPx);
  const x1 = Math.round(3.8 / mmPx);
  const y0 = Math.round(2 / mmPx);
  const y1 = Math.round(12 / mmPx);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) data.set([0x1b, 0x2a, 0x4a, 255], (y * w + x) * 4);
  const t0 = performance.now();
  const r = bordadoRealista(
    { data, width: w, height: h },
    {
      tecnica: "bordado",
      paleta: [{ r: 0x1b, g: 0x2a, b: 0x4a }],
      mmPorPx: mmPx,
      pasoHiloMm: PASO_HILO_TEXTO_MM,
    },
  );
  const ms = performance.now() - t0;
  const p = r.preparado;
  comprobar("trazo de letra → satín", p.enSatin >= 1 && p.regiones === 1);
  /* En el tramo recto de la «I» (lejos de las puntas) la puntada va de orilla
   * a orilla: horizontal, perpendicular al eje vertical del trazo. */
  let cruzan = 0;
  let total = 0;
  for (let y = y0 + 40; y < y1 - 40; y++)
    for (let x = x0 + 2; x < x1 - 2; x++) {
      const i = y * w + x;
      total++;
      if (Math.abs(p.hiloX[i]!) > 0.95) cruzan++;
    }
  comprobar(
    "la puntada cruza el trazo (⊥ al eje)",
    cruzan / total > 0.95,
    `${((100 * cruzan) / total).toFixed(1)} %`,
  );
  /* La cresta del hilo cambia A LO LARGO del eje (una puntada tras otra) y es
   * continua A LO ANCHO (cada puntada es una sola franja de orilla a orilla). */
  const xc = Math.round((x0 + x1) / 2);
  let aLoLargo = 0;
  for (let y = y0 + 40; y < y1 - 40; y++)
    aLoLargo = Math.max(aLoLargo, Math.abs(p.cresta[(y + 1) * w + xc]! - p.cresta[y * w + xc]!));
  let aLoAncho = 0;
  const ym = Math.round((y0 + y1) / 2);
  for (let x = x0 + 4; x < x1 - 5; x++)
    aLoAncho = Math.max(aLoAncho, Math.abs(p.cresta[ym * w + x + 1]! - p.cresta[ym * w + x]!));
  comprobar(
    "puntada continua de lado a lado, no cuentas",
    aLoLargo > 0.05 && aLoAncho < aLoLargo / 3,
    `Δ largo ${aLoLargo.toFixed(3)} · Δ ancho ${aLoAncho.toFixed(3)}`,
  );
  comprobar("la capa del hilo mide lo mismo que la letra", r.hilo.length === data.length);
  let fueraOpaco = 0;
  for (let i = 0; i < data.length; i += 4)
    if (data[i + 3] === 0 && r.hilo[i + 3]! > 0) fueraOpaco++;
  comprobar(
    "el bordado no se sale de la letra (escala intacta)",
    fueraOpaco === 0,
    `${fueraOpaco} px`,
  );
  console.log(`     (motor: ${ms.toFixed(1)} ms para ${w}×${h})`);
}

/* EL HILO CONSERVA SU COLOR (2026-11-23, defecto reproducido en producción:
 * el 1000 SPECIAL PINK rgb(247,214,231) se veía blanco/gris). Tres letras «I»
 * por el camino puro completo —paleta del texto, alfa limpio, motor— y el tono
 * MEDIO de los píxeles de hilo debe quedar cerca del hilo (ΔE76 en Lab) y con
 * la misma dominante de canal. Un claro, un oscuro y uno saturado. */
console.log("el hilo conserva su color en el motor");
{
  const lab = (c: { r: number; g: number; b: number }) => {
    const lin = (v: number) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const [R, G, B] = [lin(c.r), lin(c.g), lin(c.b)];
    const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
    const X = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
    const Y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
    const Z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
    return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)] as const;
  };
  const dE = (a: readonly number[], b: readonly number[]) =>
    Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
  const hilos = [
    { que: "1000 SPECIAL PINK", hex: "#f7d6e7" },
    { que: "azul marino", hex: "#1b2a4a" },
    { que: "rojo", hex: "#c8141e" },
  ];
  for (const h of hilos) {
    const t: TextoABordar = { ...BASE, renglones: [{ ...BASE.renglones[0]!, colorHex: h.hex }] };
    const paleta = paletaDelTexto(t);
    const col = hexARgb(h.hex)!;
    const mmPx = 1 / PX_POR_MM_TEXTO;
    const w = Math.round(20 / mmPx);
    const hh = Math.round(14 / mmPx);
    const data = new Uint8ClampedArray(w * hh * 4);
    for (let y = Math.round(2 / mmPx); y < Math.round(12 / mmPx); y++)
      for (let x = 0; x < w; x++)
        if (x % Math.round(6 / mmPx) < Math.round(1.6 / mmPx))
          data.set([col.r + 3, col.g - 2, col.b + 1, 255], (y * w + x) * 4);
    limpiarAlfa(data, paleta);
    const r = bordadoRealista(
      { data, width: w, height: hh },
      { tecnica: "bordado", paleta, mmPorPx: mmPx, pasoHiloMm: PASO_HILO_TEXTO_MM },
    );
    const s = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < r.hilo.length; i += 4) {
      if (r.hilo[i + 3]! < 128) continue;
      s[0] += r.hilo[i]!;
      s[1] += r.hilo[i + 1]!;
      s[2] += r.hilo[i + 2]!;
      n++;
    }
    const media = { r: s[0]! / n, g: s[1]! / n, b: s[2]! / n };
    const d = dE(lab(media), lab(col));
    const dom = (c: { r: number; g: number; b: number }) =>
      [c.r, c.g, c.b].indexOf(Math.max(c.r, c.g, c.b));
    comprobar(
      `${h.que}: tono medio cerca del hilo (ΔE < 10) y misma dominante`,
      d < 10 && dom(media) === dom(col),
      `media rgb(${Math.round(media.r)},${Math.round(media.g)},${Math.round(media.b)}) · ΔE ${d.toFixed(1)}`,
    );
  }
}

/* LETRA CHICA, NÍTIDA Y DE SU COLOR (2026-11-23, defecto en producción: en
 * el estudio acercado el rosa 1000 de una letra de 7 mm salía gris-malva con
 * orilla oscura gruesa). Una «E» de 7 mm con trazo de 1.05 mm (negrita) por
 * el motor a baja resolución (3 px/mm, lo que pide la pantalla sin acercar) y
 * a alta (24 px/mm): (1) la media del hilo —sin el anillo de 1 px de la
 * orilla— queda a ΔE < 12 del hilo, y (2) la orilla oscura (hilo con L* 20
 * bajo el del hilo, más la sombra de contacto con alfa ≥ 0.4 pegada a la
 * letra) no pasa del 35 % del área de la letra. La sombra y el oscurecido de
 * orilla son proporcionales al grosor del trazo en mm, no fijos. */
console.log("letra chica: nítida y de su color a baja y alta resolución");
{
  const lab = (c: { r: number; g: number; b: number }) => {
    const lin = (v: number) => {
      const t = v / 255;
      return t <= 0.04045 ? t / 12.92 : ((t + 0.055) / 1.055) ** 2.4;
    };
    const [R, G, B] = [lin(c.r), lin(c.g), lin(c.b)];
    const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
    const X = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
    const Y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
    const Z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
    return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)] as const;
  };
  const hex = "#f7d6e7";
  const col = hexARgb(hex)!;
  const labHilo = lab(col);
  const t: TextoABordar = { ...BASE, renglones: [{ ...BASE.renglones[0]!, colorHex: hex }] };
  const paleta = paletaDelTexto(t);
  for (const pxMm of [3, PX_POR_MM_TEXTO]) {
    const mmPx = 1 / pxMm;
    const w = Math.round(8 / mmPx);
    const hh = Math.round(10 / mmPx);
    const data = new Uint8ClampedArray(w * hh * 4);
    const trazo = 1.05;
    const dentro = (xm: number, ym: number) =>
      ym >= 1.5 &&
      ym <= 8.5 &&
      xm >= 1.5 &&
      (xm <= 1.5 + trazo ||
        (xm <= 5.5 && (ym <= 1.5 + trazo || Math.abs(ym - 5) <= trazo / 2 || ym >= 8.5 - trazo)));
    for (let y = 0; y < hh; y++)
      for (let x = 0; x < w; x++)
        if (dentro((x + 0.5) * mmPx, (y + 0.5) * mmPx))
          data.set([col.r, col.g, col.b, 255], (y * w + x) * 4);
    limpiarAlfa(data, paleta);
    const r = bordadoRealista(
      { data, width: w, height: hh },
      { tecnica: "bordado", paleta, mmPorPx: mmPx, pasoHiloMm: PASO_HILO_TEXTO_MM },
    );
    const op = (x: number, y: number) =>
      x >= 0 && y >= 0 && x < w && y < hh && r.hilo[(y * w + x) * 4 + 3]! >= 128;
    const s = [0, 0, 0];
    let n = 0;
    let area = 0;
    let oscuro = 0;
    for (let y = 0; y < hh; y++)
      for (let x = 0; x < w; x++) {
        if (!op(x, y)) continue;
        area++;
        const o = (y * w + x) * 4;
        const c = { r: r.hilo[o]!, g: r.hilo[o + 1]!, b: r.hilo[o + 2]! };
        if (lab(c)[0] < labHilo[0] - 20) oscuro++;
        if (!(op(x - 1, y) && op(x + 1, y) && op(x, y - 1) && op(x, y + 1))) continue;
        s[0] += c.r;
        s[1] += c.g;
        s[2] += c.b;
        n++;
      }
    /* La sombra de contacto fuerte, a menos de un trazo de la letra. */
    const m = r.margen;
    const we = r.anchoEntorno;
    const radio = Math.max(1, Math.round(trazo / mmPx));
    for (let y = 0; y < r.altoEntorno; y++)
      for (let x = 0; x < we; x++) {
        const xa = x - m;
        const ya = y - m;
        if (op(xa, ya)) continue;
        if (r.entorno[(y * we + x) * 4 + 3]! < 0.4 * 255) continue;
        let junto = false;
        for (let dy = -radio; dy <= radio && !junto; dy++)
          for (let dx = -radio; dx <= radio && !junto; dx++) junto = op(xa + dx, ya + dy);
        if (junto) oscuro++;
      }
    const media = { r: s[0]! / n, g: s[1]! / n, b: s[2]! / n };
    const lm = lab(media);
    const d = Math.hypot(lm[0] - labHilo[0], lm[1] - labHilo[1], lm[2] - labHilo[2]);
    comprobar(
      `${pxMm} px/mm: media del hilo (sin orilla de 1 px) a ΔE < 12 del rosa 1000`,
      n > 0 && d < 12,
      `rgb(${Math.round(media.r)},${Math.round(media.g)},${Math.round(media.b)}) · ΔE ${d.toFixed(1)}`,
    );
    comprobar(
      `${pxMm} px/mm: orilla oscura ≤ 35 % del área de la letra`,
      oscuro / area <= 0.35,
      `${((100 * oscuro) / area).toFixed(1)} % (${oscuro}/${area} px)`,
    );
  }
}

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
