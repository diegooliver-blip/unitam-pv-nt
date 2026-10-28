/* Motor de puntadas · DST de ida y vuelta, largo de puntada, densidad,
 * cobertura y puntadas dentro de su forma.
 *
 *   npx tsx evals/datos/reglas-puntadas.ts
 *
 * Puro: formas sintéticas en mm (un Target chico, una franja, una orla, una
 * L cóncava y una línea fina), sin imágenes. La sección 11 pasa una imagen
 * sintética por el compilador (`desde-arte.ts`, lo que corre el worker). La corrida contra
 * logotipos reales y contra las cifras de Wilcom es `scripts/puntadas/demo.ts`.
 *
 * Los umbrales salen de `CONFIG_POR_OMISION`, que es EXTERNO (Wilcom y guías
 * publicadas): lo que aquí se prueba es que el motor cumple su propia
 * configuración, no que esa configuración sea la de las máquinas de UNITAM. */

import { CONFIG_POR_OMISION } from "@/lib/puntadas/config";
import { digitalizar, juntarPiezasDiminutas, type Diseno } from "@/lib/puntadas/diseno";
import {
  colocacionDe,
  digitalizarArte,
  dpiPara,
  trueviewSobreTela,
} from "@/lib/puntadas/desde-arte";
import { anillosDeMascara, capasPorBordes } from "@/lib/puntadas/por-bordes";
import {
  comandosEnUnidades,
  decodificar,
  escribirDst,
  leerDst,
  MAXIMO_POR_REGISTRO,
  registro,
} from "@/lib/puntadas/dst";
import type { CapaDeHilo, Pt } from "@/lib/puntadas/geometria";
import { pintarTrueView } from "@/lib/puntadas/trueview";
import {
  cobertura,
  espaciadoEfectivo,
  peorSalida,
  puntadaMasLarga,
  segmentosDe,
} from "@/lib/puntadas/verificar";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const cfg = CONFIG_POR_OMISION;
const circulo = (cx: number, cy: number, r: number, n = 180): Pt[] =>
  Array.from({ length: n }, (_, i) => ({
    x: cx + r * Math.cos((2 * Math.PI * i) / n),
    y: cy + r * Math.sin((2 * Math.PI * i) / n),
  }));

/* El Target de la captura de Wilcom, a 40 mm: anillo exterior y centro rojos,
 * anillo blanco en medio (0.65 R y 0.333 R). */
const R = 20;
const TARGET: CapaDeHilo[] = [
  {
    hex: "#cc0000",
    formas: [
      { exterior: circulo(R, R, R), huecos: [circulo(R, R, 0.65 * R)] },
      { exterior: circulo(R, R, 0.333 * R), huecos: [] },
    ],
  },
  {
    hex: "#ffffff",
    formas: [{ exterior: circulo(R, R, 0.65 * R), huecos: [circulo(R, R, 0.333 * R)] }],
  },
];

/* Una franja ondulada de 4 mm (satín a un ángulo), una orla de 3 mm (satín
 * que sigue el anillo), una L de 20 mm (tatami cóncavo) y una línea de 0.6 mm
 * (corrida). */
const ola = (y0: number, ancho: number): Pt[] => {
  const arriba: Pt[] = [];
  const abajo: Pt[] = [];
  for (let x = 0; x <= 40; x += 0.5) {
    const y = y0 + 3 * Math.sin(x / 6);
    arriba.push({ x, y });
    abajo.push({ x, y: y + ancho });
  }
  return [...arriba, ...abajo.reverse()];
};
const L: Pt[] = [
  { x: 50, y: 0 },
  { x: 58, y: 0 },
  { x: 58, y: 14 },
  { x: 72, y: 14 },
  { x: 72, y: 22 },
  { x: 50, y: 22 },
];
const VARIOS: CapaDeHilo[] = [
  { hex: "#1a3677", formas: [{ exterior: ola(30, 4), huecos: [] }] },
  { hex: "#d82c30", formas: [{ exterior: circulo(90, 12, 12), huecos: [circulo(90, 12, 9)] }] },
  { hex: "#e8fff3", formas: [{ exterior: L, huecos: [] }] },
  {
    hex: "#15181d",
    formas: [
      {
        exterior: [
          { x: 0, y: 50 },
          { x: 30, y: 50 },
          { x: 30, y: 50.6 },
          { x: 0, y: 50.6 },
        ],
        huecos: [],
      },
    ],
  },
];

const target = digitalizar(TARGET);
const varios = digitalizar(VARIOS);

/* ── 1. DST ─────────────────────────────────────────────────────────────── */
console.log("\n1. DST de ida y vuelta\n");
{
  let malos = 0;
  for (let dx = -MAXIMO_POR_REGISTRO; dx <= MAXIMO_POR_REGISTRO; dx += 1)
    for (let dy = -MAXIMO_POR_REGISTRO; dy <= MAXIMO_POR_REGISTRO; dy += 1) {
      const [a, b, c] = registro(dx, dy, 0);
      const r = decodificar(a, b, c);
      if (r.dx !== dx || r.dy !== dy || (c & 0x03) !== 0x03) malos += 1;
    }
  comprobar(
    "el ternario codifica y decodifica los 243 × 243 movimientos de un registro",
    malos === 0,
    `${malos} distintos`,
  );
}
for (const [nombre, d] of [
  ["target", target],
  ["varios", varios],
] as const) {
  const bytes = escribirDst(d.comandos, nombre.toUpperCase());
  const leido = leerDst(bytes);
  const esperado = comandosEnUnidades(d.comandos);
  const iguales =
    esperado.length === leido.comandos.length &&
    esperado.every((c, i) => {
      const r = leido.comandos[i]!;
      return r.tipo === c.tipo && r.x === c.x && r.y === c.y;
    });
  comprobar(
    `${nombre}: ida y vuelta exacta (tipo y posición en décimas de mm)`,
    iguales,
    `${esperado.length} contra ${leido.comandos.length} comandos`,
  );
  const registros = (bytes.length - 512 - 3) / 3;
  comprobar(
    `${nombre}: cabecera de 512 bytes con LA, ST, CO y extremos`,
    bytes[512 - 1] === 0x20 &&
      leido.cabecera.etiqueta === nombre.toUpperCase() &&
      leido.cabecera.registros === registros,
    `ST ${leido.cabecera.registros}, registros ${registros}`,
  );
  comprobar(
    `${nombre}: CO = cambios de color`,
    leido.cabecera.colores === d.paradas.length - 1,
    `CO ${leido.cabecera.colores}, paradas ${d.paradas.length}`,
  );
  comprobar(
    `${nombre}: termina en 00 00 F3`,
    bytes[bytes.length - 3] === 0 &&
      bytes[bytes.length - 2] === 0 &&
      bytes[bytes.length - 1] === 0xf3,
  );
  const xs = esperado.map((c) => c.x);
  const ys = esperado.map((c) => c.y);
  comprobar(
    `${nombre}: +X/-X/+Y/-Y son los extremos reales`,
    leido.cabecera.masX === Math.max(0, ...xs) &&
      leido.cabecera.menosX === -Math.min(0, ...xs) &&
      leido.cabecera.masY === Math.max(0, ...ys) &&
      leido.cabecera.menosY === -Math.min(0, ...ys),
  );
}
{
  /* Un salto de 50 mm no cabe en un registro: se parte y se lee como uno. */
  const d: Diseno = {
    ...target,
    comandos: [
      { x: 0, y: 0, tipo: "jump" },
      { x: 1, y: 0, tipo: "stitch", capa: "cara" },
      { x: 1, y: 0, tipo: "trim" },
      { x: 51, y: 30, tipo: "jump" },
      { x: 52, y: 30, tipo: "stitch", capa: "cara" },
      { x: 52, y: 30, tipo: "end" },
    ],
  };
  const bytes = escribirDst(d.comandos);
  const leido = leerDst(bytes)
    .comandos.map((c) => c.tipo)
    .join(",");
  comprobar(
    "un salto de 58 mm se parte en registros ≤ 12.1 mm y se lee como un salto",
    leido === "jump,stitch,trim,jump,stitch,end",
    leido,
  );
}

/* ── 2. Largo de puntada ────────────────────────────────────────────────── */
console.log("\n2. Largo de puntada\n");
for (const d of [target, varios]) {
  comprobar(
    "ninguna puntada pasa del tope físico",
    puntadaMasLarga(d) <= cfg.puntadaMaximaMm + 1e-9,
    `${puntadaMasLarga(d).toFixed(2)} mm, tope ${cfg.puntadaMaximaMm}`,
  );
  for (const o of d.objetos) {
    const cara = puntadaMasLarga(d, o.id, "cara");
    /* Tatami: el largo más el hueco que se deja en la punta de la fila
     * (≤ 30 %), más la perforación de menos de `puntadaMinimaMm` que se
     * descarta por caer en el mismo hoyo. Satín: el ancho máximo más la compensación de las dos puntas
     * y el avance de una fila. Corrida: su largo. */
    const tope =
      o.tipo === "tatami"
        ? cfg.tatamiLargoMm * 1.3 + cfg.puntadaMinimaMm
        : o.tipo === "corrida"
          ? cfg.corridaLargoMm + 1e-6
          : cfg.satinMaxMm + 2 * cfg.compensacionMm + cfg.satinEspaciadoMm;
    comprobar(
      `objeto ${o.id} (${o.tipo}): la cara no pasa de su largo`,
      cara <= tope + 1e-6,
      `${cara.toFixed(2)} mm, tope ${tope.toFixed(2)}`,
    );
  }
}

/* ── 3. Densidad ────────────────────────────────────────────────────────── */
console.log("\n3. Densidad\n");
for (const d of [target, varios])
  for (const o of d.objetos) {
    if (o.tipo === "corrida") continue;
    const s = espaciadoEfectivo(d, o);
    /* Tatami: filas a `tatamiEspaciadoMm`. Satín: zig y zag a la mitad del
     * pico a pico. La compensación alarga cada fila, así que el espaciado
     * efectivo sale un poco por debajo; ±25 % es el rango. */
    const meta = o.tipo === "tatami" ? cfg.tatamiEspaciadoMm : cfg.satinEspaciadoMm / 2;
    comprobar(
      `objeto ${o.id} (${o.tipo}): espaciado efectivo de la cara en rango`,
      s >= meta * 0.75 && s <= meta * 1.25,
      `${s.toFixed(3)} mm, meta ${meta.toFixed(2)}`,
    );
  }

/* ── 4. Cobertura y contorno ────────────────────────────────────────────── */
console.log("\n4. Cobertura y contorno\n");
for (const d of [target, varios])
  for (const o of d.objetos) {
    if (o.tipo !== "corrida") {
      const c = cobertura(d, o);
      comprobar(
        `objeto ${o.id} (${o.tipo}, ${o.areaMm2} mm²): la cara cubre ≥ 95 % del área`,
        c >= 0.95,
        `${(c * 100).toFixed(1)} %`,
      );
    }
    const s = peorSalida(d, o);
    comprobar(
      `objeto ${o.id} (${o.tipo}): toda puntada cae dentro ± compensación`,
      s <= cfg.compensacionMm + 0.05,
      `peor ${s.toFixed(3)} mm, compensación ${cfg.compensacionMm}`,
    );
  }

/* ── 5. El tipo de puntada lo decide la geometría ───────────────────────── */
console.log("\n5. Tipo de puntada\n");
{
  const tipos = varios.objetos.map((o) => o.tipo).join(",");
  comprobar(
    "franja → satín, orla → satín de anillo, L → tatami, línea fina → corrida",
    tipos === "satin,satin-anillo,tatami,corrida",
    tipos,
  );
  comprobar(
    "en el Target, lo de más de 7 mm de ancho va en tatami y el anillo de ≤ 7 mm en satín de anillo",
    target.objetos.every((o) =>
      o.anchoMm > cfg.satinMaxMm ? o.tipo === "tatami" : o.tipo === "satin-anillo",
    ),
    target.objetos.map((o) => `${o.tipo} ${o.anchoMm} mm`).join(" · "),
  );
  const satin = varios.objetos[0]!;
  comprobar(
    "un satín de 4 mm lleva base de orilla (3–5 mm)",
    satin.base === "corrida de orilla",
    satin.base,
  );
  comprobar(
    "toda forma de relleno lleva base",
    [...target.objetos, ...varios.objetos]
      .filter((o) => o.tipo !== "corrida")
      .every(
        (o) => segmentosDe(target.objetos.includes(o) ? target : varios, o.id, "base").length > 0,
      ),
  );
}

/* ── 6. Secuencia y estadísticas ────────────────────────────────────────── */
console.log("\n6. Secuencia y estadísticas\n");
{
  const e = target.estadisticas;
  comprobar(
    "Target: 2 colores, 2 paradas, rojo primero (más área)",
    e.colores === 2 && target.paradas.length === 2 && target.paradas[0]!.hex === "#cc0000",
    target.paradas.map((p) => p.hex).join(" → "),
  );
  comprobar(
    "las puntadas por parada suman el total",
    target.paradas.reduce((s, p) => s + p.puntadas, 0) === e.puntadas,
    `${e.puntadas}`,
  );
  comprobar(
    "la medida es la del arte más la compensación",
    Math.abs(e.anchoMm - 2 * R) <= 2 * cfg.compensacionMm + 0.1,
    `${e.anchoMm} mm`,
  );
  const tiposDeCambio = target.comandos.filter((c) => c.tipo === "color").length;
  comprobar(
    "un cambio de color por parada, después de un corte",
    tiposDeCambio === 1 &&
      target.comandos[target.comandos.findIndex((c) => c.tipo === "color") - 1]?.tipo === "trim",
  );
  comprobar(
    "el diseño termina con corte y fin",
    target.comandos.at(-1)?.tipo === "end" && target.comandos.at(-2)?.tipo === "trim",
  );
  comprobar(
    "Target: pocos cortes (la forma se recorre entera antes de saltar)",
    e.trims <= 6,
    `${e.trims} cortes`,
  );
  comprobar(
    "la configuración se declara externa, no de UNITAM",
    target.config.origen === "externo",
  );
}

/* ── 7. TrueView ────────────────────────────────────────────────────────── */
console.log("\n7. TrueView\n");
{
  const tv = pintarTrueView(target, { dpi: 128, supermuestreo: 2 });
  const esperado = Math.round(((target.estadisticas.anchoMm + 2) * 128) / 25.4);
  comprobar(
    "a 128 ppp mide lo que mide el diseño (+1 mm de margen por lado)",
    Math.abs(tv.width - esperado) <= 2,
    `${tv.width} px, esperado ${esperado}`,
  );
  const alfa = (x: number, y: number) => tv.data[(y * tv.width + x) * 4 + 3]!;
  comprobar("fuera del bordado es transparente (esquina)", alfa(0, 0) === 0);
  comprobar(
    "en el bordado es opaco (centro)",
    alfa(tv.width >> 1, tv.height >> 1) > 240,
    `${alfa(tv.width >> 1, tv.height >> 1)}`,
  );
  const i = ((tv.height >> 1) * tv.width + (tv.width >> 1)) * 4;
  const r = tv.data[i]!;
  const g = tv.data[i + 1]!;
  comprobar(
    "el centro es del hilo rojo, sombreado (no el color plano)",
    r > 100 && g < 80 && r !== 0xcc,
    `rgb ${r},${g},${tv.data[i + 2]}`,
  );
}

/* ── 8. Piezas diminutas (2026-10-28) ──────────────────────────────────── */
console.log("\n8. Piezas diminutas\n");
{
  const cuadro = (x: number, y: number, l: number): Pt[] => [
    { x, y },
    { x: x + l, y },
    { x: x + l, y: y + l },
    { x, y: y + l },
  ];
  /* Un cuadro de 20 mm con seis islas de 0.5 mm pegadas a su orilla, a 8 mm
   * una de otra (la orilla suavizada que el trazo parte: cada una pedía su
   * salto y su corte) y un punto aislado de 0.8 mm. */
  const islas = [
    [20.2, 2],
    [20.2, 10],
    [20.2, 18],
    [18, 20.2],
    [10, 20.2],
    [2, 20.2],
  ].map(([x, y]) => ({ exterior: cuadro(x!, y!, 0.5), huecos: [] }));
  const punto = { exterior: cuadro(40, 4, 0.8), huecos: [] };
  const capas: CapaDeHilo[] = [
    { hex: "#1a3677", formas: [{ exterior: cuadro(0, 0, 20), huecos: [] }, ...islas, punto] },
  ];
  const j = juntarPiezasDiminutas(capas, cfg);
  comprobar(
    "las islas de < 1 mm² pegadas a otra pieza se juntan; el punto aislado se queda",
    j.juntadas === 6 && j.capas[0]!.formas.length === 2,
    `${j.juntadas} juntadas, quedan ${j.capas[0]!.formas.length}`,
  );
  const con = digitalizar(capas);
  const sin = digitalizar(capas, { piezaMinimaMm2: 0 });
  comprobar(
    "juntarlas baja los cortes",
    con.estadisticas.trims < sin.estadisticas.trims && con.estadisticas.piezasJuntadas === 6,
    `${sin.estadisticas.trims} → ${con.estadisticas.trims} cortes`,
  );
}

/* ── 9. Óvalo grueso: tatami, no satín en abanico ───────────────────────── */
console.log("\n9. Óvalo grueso\n");
{
  const ovalo = (rx: number, ry: number): Pt[] =>
    Array.from({ length: 180 }, (_, i) => ({
      x: 12 + rx * Math.cos((2 * Math.PI * i) / 180),
      y: 12 + ry * Math.sin((2 * Math.PI * i) / 180),
    }));
  /* La «O» de BIMBO: 18 × 22 mm, pared de ~5.5 mm. */
  const o = digitalizar([
    { hex: "#d73a3e", formas: [{ exterior: ovalo(9, 11), huecos: [ovalo(3.6, 5.4)] }] },
  ]);
  comprobar(
    "la «O» gruesa va en tatami, no en satín de anillo",
    o.objetos[0]?.tipo === "tatami",
    `${o.objetos[0]?.tipo}`,
  );
  const orla = digitalizar([
    { hex: "#d73a3e", formas: [{ exterior: ovalo(9, 11), huecos: [ovalo(7.5, 9.5)] }] },
  ]);
  comprobar(
    "la orla de 1.5 mm sigue en satín de anillo",
    orla.objetos[0]?.tipo === "satin-anillo",
    `${orla.objetos[0]?.tipo}`,
  );
}

/* ── 10. TrueView sobre la tela ─────────────────────────────────────────── */
console.log("\n10. TrueView sobre la tela\n");
{
  const plano = pintarTrueView(target, { dpi: 128, supermuestreo: 2 });
  const tela = pintarTrueView(target, { dpi: 128, supermuestreo: 2, sobreTela: true });
  type Img = typeof tela;
  const px = (img: Img, x: number, y: number) => {
    const i = (Math.round(y) * img.width + Math.round(x)) * 4;
    return [img.data[i]!, img.data[i + 1]!, img.data[i + 2]!, img.data[i + 3]!] as const;
  };
  const aPx = (img: Img, mmX: number, mmY: number) =>
    [(mmX - img.origenMm.x) * img.pxPorMm, (mmY - img.origenMm.y) * img.pxPorMm] as const;
  comprobar("la esquina sigue transparente", px(tela, 0, 0)[3] === 0);
  /* Justo abajo del círculo (contra la luz) cae la sombra de contacto. */
  const sombra = px(tela, ...aPx(tela, R, 2 * R + 1.2));
  comprobar(
    "abajo del bordado hay sombra de contacto (alfa > 0, oscura)",
    sombra[3] > 10 && sombra[0] < 60,
    `rgba ${sombra.join(",")}`,
  );
  const arriba = px(tela, ...aPx(tela, R, -1.2));
  comprobar(
    "arriba (del lado de la luz) la sombra es menor que abajo",
    arriba[3] < sombra[3],
    `${arriba[3]} contra ${sombra[3]}`,
  );
  /* Relieve: la orilla de arriba a la izquierda más clara que la de abajo a
   * la derecha, con el mismo hilo rojo. */
  const rojo = (img: Img, mmX: number, mmY: number) => {
    const [x, y] = aPx(img, mmX, mmY);
    let r = 0;
    let n = 0;
    for (let dy = -3; dy <= 3; dy += 1)
      for (let dx = -3; dx <= 3; dx += 1) {
        r += px(img, x + dx, y + dy)[0];
        n += 1;
      }
    return r / n;
  };
  const d = R * Math.SQRT1_2;
  const [ix, iy] = [R - d + 0.5, R - d + 0.5];
  const [jx, jy] = [R + d - 0.5, R + d - 0.5];
  const sube = rojo(tela, ix, iy) / rojo(plano, ix, iy);
  const baja = rojo(tela, jx, jy) / rojo(plano, jx, jy);
  comprobar(
    "relieve: la orilla del lado de la luz sube, la contraria baja",
    sube > 1 && baja < 1,
    `×${sube.toFixed(2)} arriba-izquierda, ×${baja.toFixed(2)} abajo-derecha`,
  );
  const c = px(tela, tela.width >> 1, tela.height >> 1);
  comprobar(
    "el color sigue saliendo del hilo (rojo)",
    c[0] > 100 && c[1] < 80,
    `rgb ${c.slice(0, 3).join(",")}`,
  );
}

/* ── 11. Del arte a la prenda: la colocación no se mueve ────────────────── */
console.log("\n11. Del arte a la prenda\n");
{
  /* 200 × 100 px, transparente, con un rectángulo rojo de 100 × 50 al centro.
   * La imagen mide 40 mm en la prenda → la tinta mide 20 mm. */
  const w = 200;
  const h = 100;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 25; y < 75; y += 1)
    for (let x = 50; x < 150; x += 1) {
      const i = (y * w + x) * 4;
      data[i] = 200;
      data[i + 1] = 30;
      data[i + 2] = 40;
      data[i + 3] = 255;
    }
  const img = { data, width: w, height: h };
  const arte = digitalizarArte(img, { anchoDeLaImagenMm: 40 });
  comprobar(
    "la tinta se digitaliza a su medida (40 mm × 100/200 = 20 mm)",
    arte != null && Math.abs(arte.anchoTintaMm - 20) < 0.5,
    `${arte?.anchoTintaMm.toFixed(2)} mm`,
  );
  if (arte) {
    const { imagen, colocacion: c } = trueviewSobreTela(arte, { dpi: 96 });
    const cx = c.izquierdaPct + c.anchoPct / 2;
    const cy = c.arribaPct + c.altoPct / 2;
    /* La sombra cae abajo a la derecha, y el margen la incluye: el centro del
     * TrueView puede correrse un poco hacia allá, no más. */
    comprobar(
      "el TrueView cae centrado sobre la tinta del arte (50 %, 50 %)",
      Math.abs(cx - 50) < 2.5 && Math.abs(cy - 50) < 5,
      `centro ${cx.toFixed(1)} %, ${cy.toFixed(1)} %`,
    );
    comprobar(
      "y es más ancho que la tinta (50 %) sólo por el margen de la sombra",
      c.anchoPct > 50 && c.anchoPct < 50 + (100 * 2 * 2.5) / 40,
      `${c.anchoPct.toFixed(1)} % de la imagen`,
    );
    comprobar(
      "la colocación es determinista",
      JSON.stringify(colocacionDe(arte, imagen)) === JSON.stringify(c),
    );
  }
  comprobar(
    "la resolución sale en escalones (la caché sirve entre vistas)",
    dpiPara(160, 90) === 48 && dpiPara(300, 90) === 96 && dpiPara(480, 90) === 160,
    `${dpiPara(160, 90)} · ${dpiPara(300, 90)} · ${dpiPara(480, 90)}`,
  );
}

/* ── 12. Fiel al arte: misma forma, mismos colores ──────────────────────── */
console.log("\n12. Fiel al arte que ya se ve\n");
{
  /* Un arte YA RECORTADO (alfa), como el que llega de 4.1: un disco rojo con
   * un disco BLANCO opaco adentro (blanco de diseño: se borda, no es fondo) y
   * un rectángulo azul con un hueco transparente (contraforma: no se borda). */
  const w = 240;
  const h = 160;
  const data = new Uint8ClampedArray(w * h * 4);
  const pon = (x: number, y: number, rgb: readonly [number, number, number], a = 255) => {
    const i = (y * w + x) * 4;
    data[i] = rgb[0];
    data[i + 1] = rgb[1];
    data[i + 2] = rgb[2];
    data[i + 3] = a;
  };
  const ROJO = [200, 30, 40] as const;
  const BLANCO = [245, 245, 245] as const;
  const AZUL = [30, 60, 160] as const;
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const d = Math.hypot(x + 0.5 - 75, y + 0.5 - 80);
      if (d < 30) pon(x, y, BLANCO);
      else if (d < 60) pon(x, y, ROJO);
      else if (x >= 150 && x < 230 && y >= 30 && y < 130) {
        if (!(x >= 175 && x < 205 && y >= 60 && y < 100)) pon(x, y, AZUL);
      }
    }
  const img = { data, width: w, height: h };
  const arte = digitalizarArte(img, { anchoDeLaImagenMm: 60 });
  comprobar("el arte recortado se digitaliza", arte != null);
  if (arte) {
    const { imagen: tv } = trueviewSobreTela(arte, { dpi: 128 });
    /* Px del arte → px del TrueView, con la misma cuenta de `colocacionDe`. */
    const k = (arte.caja.x1 - arte.caja.x0) / arte.anchoTintaMm;
    const alfaTv = (x: number, y: number) => {
      const mx = (x - arte.caja.x0) / k;
      const my = (y - arte.caja.y0) / k;
      const tx = Math.floor((mx - tv.origenMm.x) * tv.pxPorMm);
      const ty = Math.floor((my - tv.origenMm.y) * tv.pxPorMm);
      if (tx < 0 || ty < 0 || tx >= tv.width || ty >= tv.height) return 0;
      return tv.data[(ty * tv.width + tx) * 4 + 3]!;
    };
    let dentro = 0;
    let cubiertos = 0;
    let blancos = 0;
    let blancosCubiertos = 0;
    let hueco = 0;
    let huecoCubierto = 0;
    for (let y = 0; y < h; y += 1)
      for (let x = 0; x < w; x += 1) {
        const a = data[(y * w + x) * 4 + 3]!;
        const t = alfaTv(x + 0.5, y + 0.5) >= 128;
        if (a >= 128) {
          dentro += 1;
          if (t) cubiertos += 1;
          if (data[(y * w + x) * 4]! === BLANCO[0]) {
            blancos += 1;
            if (t) blancosCubiertos += 1;
          }
        } else if (x >= 180 && x < 200 && y >= 65 && y < 95) {
          /* El centro del hueco, lejos de la compensación de la orilla. */
          hueco += 1;
          if (t) huecoCubierto += 1;
        }
      }
    comprobar(
      "cobertura: el TrueView cubre ≥ 97 % de lo que tiene alfa en el arte",
      cubiertos / dentro >= 0.97,
      `${((100 * cubiertos) / dentro).toFixed(1)} %`,
    );
    comprobar(
      "el blanco interior opaco se borda (no se toma por fondo)",
      blancosCubiertos / blancos >= 0.97,
      `${((100 * blancosCubiertos) / blancos).toFixed(1)} %`,
    );
    comprobar(
      "el hueco transparente no se rellena",
      huecoCubierto === 0,
      `${huecoCubierto} de ${hueco} px`,
    );

    /* Color: cada píxel opaco del TrueView es un color del arte por un factor
     * de luz (a) más, a lo sumo, el brillo blanco del hilo (b), en lineal:
     * p ≈ a·c + b. Lo que no se explique así es un color inventado. */
    const lin = (v: number) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    const paleta = [ROJO, BLANCO, AZUL].map((c) => c.map(lin) as [number, number, number]);
    const residuo = (p: readonly number[], c: readonly number[]) => {
      /* Mínimos cuadrados de p = a·c + b·(1,1,1), con a, b ≥ 0. */
      const sc = c[0]! + c[1]! + c[2]!;
      const scc = c[0]! ** 2 + c[1]! ** 2 + c[2]! ** 2;
      const sp = p[0]! + p[1]! + p[2]!;
      const spc = p[0]! * c[0]! + p[1]! * c[1]! + p[2]! * c[2]!;
      const det = scc * 3 - sc * sc;
      let a: number;
      let b: number;
      if (Math.abs(det) < 1e-6) {
        a = sp / Math.max(1e-6, sc);
        b = 0;
      } else {
        a = (spc * 3 - sc * sp) / det;
        b = (scc * sp - sc * spc) / det;
        if (b < 0) {
          b = 0;
          a = spc / scc;
        }
        if (a < 0) {
          a = 0;
          b = sp / 3;
        }
      }
      return {
        error: Math.hypot(p[0]! - a * c[0]! - b, p[1]! - a * c[1]! - b, p[2]! - a * c[2]! - b),
        a,
        b,
      };
    };
    let opacos = 0;
    let fuera = 0;
    let peor = 0;
    for (let i = 0; i < tv.width * tv.height; i += 1) {
      if (tv.data[i * 4 + 3]! < 200) continue;
      opacos += 1;
      const p = [lin(tv.data[i * 4]!), lin(tv.data[i * 4 + 1]!), lin(tv.data[i * 4 + 2]!)];
      const mejor = Math.min(
        ...paleta.map((c) => {
          const r = residuo(p, c);
          /* La luz sube o baja el hilo (relieve, sombra) sin pasar del
           * doble, y el brillo suma a lo sumo lo que da el hilo: 0.64 en
           * lineal (`pintarHilo`) × 1.22 del relieve ≈ 0.78. */
          return r.a <= 2 && r.b <= 0.8 ? r.error : Infinity;
        }),
      );
      peor = Math.max(peor, Number.isFinite(mejor) ? mejor : 9);
      if (mejor > 0.06) fuera += 1;
    }
    comprobar(
      "ningún píxel del TrueView con un color fuera del arte (más allá de la luz)",
      fuera === 0,
      `${fuera} de ${opacos} px fuera; peor residuo ${peor.toFixed(3)}`,
    );
  }
}

/* ── 13. Por bordes: el detalle fino sobrevive (Diego, 2026-10-28) ──────── */
console.log("\n13. Por bordes\n");
{
  /* Anillos exactos de una máscara: un cuadro de 3 × 3 con el centro vacío. */
  const m = new Uint8Array([1, 1, 1, 1, 0, 1, 1, 1, 1]);
  const anillos = anillosDeMascara(m, 3, 3);
  const area = (pts: readonly Pt[]) =>
    pts.reduce((s, p, k) => {
      const q = pts[(k + 1) % pts.length]!;
      return s + (p.x * q.y - q.x * p.y) / 2;
    }, 0);
  comprobar(
    "la máscara sale en anillos exactos: exterior de 9 px y hueco de 1",
    anillos.length === 2 &&
      anillos.some((a) => !a.hueco && area(a.puntos) === 9) &&
      anillos.some((a) => a.hueco && area(a.puntos) === -1),
    anillos.map((a) => `${a.hueco ? "hueco" : "exterior"} ${area(a.puntos)}`).join(" · "),
  );

  /* Una cara: óvalo blanco con dos ojos negros de 3 px, una línea negra de
   * 2 px (≈ 0.3 mm a esta escala) y una franja con degradado gris. */
  const w = 300;
  const h = 200;
  const data = new Uint8ClampedArray(w * h * 4);
  const pon = (x: number, y: number, r: number, g: number, b: number) => {
    const i = (y * w + x) * 4;
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  };
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1) {
      const dentro = ((x - 100) / 90) ** 2 + ((y - 100) / 80) ** 2 < 1;
      if (dentro) pon(x, y, 240, 240, 240);
      if (x >= 210 && x < 290 && y >= 40 && y < 160) {
        const g = Math.round(60 + (180 * (x - 210)) / 80);
        pon(x, y, g, g, g);
      }
    }
  for (const [cx, cy] of [
    [70, 80],
    [130, 80],
  ] as const)
    for (let y = cy - 2; y <= cy + 2; y += 1)
      for (let x = cx - 2; x <= cx + 2; x += 1) pon(x, y, 20, 20, 20);
  for (let x = 60; x < 140; x += 1) for (let y = 130; y < 132; y += 1) pon(x, y, 20, 20, 20);
  const img = { data, width: w, height: h };
  /* 45 mm de ancho → 0.15 mm por píxel. */
  const seg = capasPorBordes(img, { anchoDeLaImagenMm: 45 });
  comprobar("el arte se parte en rellenos y bordes", !!seg && seg.capas.some((c) => c.detalle));
  const arte = digitalizarArte(img, { anchoDeLaImagenMm: 45 });
  if (arte) {
    comprobar(
      "≥ 90 % de los píxeles de borde del arte quedan bajo una puntada de contorno",
      arte.bordesCubiertos >= 0.9,
      `${(100 * arte.bordesCubiertos).toFixed(1)} %`,
    );
    const { imagen: tv } = trueviewSobreTela(arte, { dpi: 160 });
    const k = (arte.caja.x1 - arte.caja.x0) / arte.anchoTintaMm;
    const enTv = (x: number, y: number) => {
      const tx = Math.floor(((x - arte.caja.x0) / k - tv.origenMm.x) * tv.pxPorMm);
      const ty = Math.floor(((y - arte.caja.y0) / k - tv.origenMm.y) * tv.pxPorMm);
      let oscuro = 255;
      for (let dy = -2; dy <= 2; dy += 1)
        for (let dx = -2; dx <= 2; dx += 1) {
          const i = ((ty + dy) * tv.width + (tx + dx)) * 4;
          if (tv.data[i + 3]! > 128) oscuro = Math.min(oscuro, tv.data[i]!);
        }
      return oscuro;
    };
    comprobar(
      "los ojos de 3 px sobreviven (hilo oscuro donde estaban)",
      enTv(70.5, 80.5) < 90 && enTv(130.5, 80.5) < 90,
      `${enTv(70.5, 80.5)} · ${enTv(130.5, 80.5)}`,
    );
    comprobar(
      "la línea de 2 px (≈ 0.3 mm) sobrevive como corrida",
      enTv(100.5, 131) < 90 && arte.diseno.objetos.some((o) => o.encima && o.tipo === "corrida"),
      `${enTv(100.5, 131)}`,
    );
    const grises = seg!.capas
      .filter((c) => !c.detalle)
      .map((c) => parseInt(c.hex.slice(1, 3), 16))
      .filter((v) => v < 230);
    comprobar(
      "el degradado se borda en bandas por tono, con grises del propio arte (60–240)",
      grises.length >= 2 && grises.every((v) => v >= 60 && v <= 240),
      grises.join(", "),
    );
  }
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} regla(s) rotas.\n`);
process.exit(fallas === 0 ? 0 : 1);
