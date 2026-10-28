/* Demo del motor de puntadas contra las dos capturas de Wilcom de `INV. WILCOM/`.
 *
 *   npx tsx scripts/puntadas/demo.ts              (todo)
 *   npx tsx scripts/puntadas/demo.ts --prendas    (sólo el TrueView en la prenda)
 *
 * Por cada logotipo: imagen → compilador vectorial existente (`compilarLogotipo`,
 * fondo quitado) → capas en mm a la medida de Wilcom → puntadas → DST (con
 * lectura de ida y vuelta) → TrueView PNG con alfa → hoja HTML tipo Wilcom.
 * Al final, la comparación honesta contra las cifras de Wilcom. Escribe en
 * `scripts/puntadas/salida/` (fuera de git).
 *
 * LA COMPARACIÓN DE BIMBO NO ES PAREJA, y se dice: Wilcom digitalizó el
 * logotipo de «Grupo Bimbo» (la bandera con el texto), y la imagen de prueba
 * que hay aquí es el logotipo con el osito. Se escala al mismo ANCHO (100.4 mm),
 * pero el área bordada es otra. Para que el número diga algo se reporta
 * además la densidad (puntadas por mm² bordado). */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import sharp from "sharp";
import { compilarLogotipo, sinHalo } from "@/lib/vector/compilar";
import { separarDelFondoRobusto } from "@/lib/vector/contraformas";
import { capasDesdeTrazo } from "@/lib/puntadas/desde-compilado";
import { digitalizar, type Diseno } from "@/lib/puntadas/diseno";
import { comandosEnUnidades, escribirDst, leerDst } from "@/lib/puntadas/dst";
import { pintarTrueView } from "@/lib/puntadas/trueview";
import { areaDeForma } from "@/lib/puntadas/geometria";
import { cobertura, peorSalida, puntadaMasLarga } from "@/lib/puntadas/verificar";
import { digitalizarArte, dpiPara, trueviewSobreTela } from "@/lib/puntadas/desde-arte";
import { PCT_POR_CM_FRENTE } from "@/lib/mapa-de-posiciones";

const SALIDA = resolve("scripts/puntadas/salida");
const BIMBO =
  "C:/Users/SISTEMAS 11/Pictures/IMAGENES ESCANEO DE PRENDAS VERSION DEMO/bimbo_logo.jpg";

/** Target dibujado aquí: proporciones medidas sobre la captura de Wilcom
 *  (anillo blanco a 0.65 R, centro a 0.333 R). SIN fondo: con fondo blanco el
 *  compilador decide, con razón, que el anillo blanco encerrado es fondo y lo
 *  quita (sale 1 color); Wilcom, con «Remove artwork background», lo borda
 *  (sale 2). Sin fondo, el blanco sólo puede ser del logotipo. */
const TARGET_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<circle cx="256" cy="256" r="240" fill="#cc0000"/>
<circle cx="256" cy="256" r="156" fill="#ffffff"/>
<circle cx="256" cy="256" r="80" fill="#cc0000"/>
</svg>`;

type Wilcom = {
  puntadas: number;
  trims: number;
  colores: number;
  anchoMm: number;
  altoMm: number;
  segundos: number;
  nota: string;
};
const CASOS: { nombre: string; fuente: () => Promise<Buffer>; anchoMm: number; wilcom: Wilcom }[] =
  [
    {
      nombre: "target",
      fuente: async () => Buffer.from(TARGET_SVG),
      anchoMm: 135.5,
      wilcom: {
        puntadas: 20660,
        trims: 3,
        colores: 2,
        anchoMm: 135.8,
        altoMm: 135.8,
        segundos: 1.045,
        nota: "Captura «Wilcom API own thread chart.png».",
      },
    },
    {
      nombre: "bimbo",
      fuente: async () => readFileSync(BIMBO),
      anchoMm: 100.4,
      wilcom: {
        puntadas: 8360,
        trims: 18,
        colores: 3,
        anchoMm: 100.4,
        altoMm: 46.9,
        segundos: Number.NaN,
        nota: "Captura «BimboDemoWilcom.png»: es el logotipo de Grupo Bimbo (bandera), NO el del osito que se digitaliza aquí. La captura no dice el tiempo.",
      },
    },
  ];

async function rgba(buf: Buffer) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return {
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
    width: info.width,
    height: info.height,
  };
}

const png = (img: { data: Uint8ClampedArray; width: number; height: number }) =>
  sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length), {
    raw: { width: img.width, height: img.height, channels: 4 },
  })
    .png()
    .toBuffer();

const pct = (nuestro: number, suyo: number) =>
  Number.isFinite(suyo) && suyo > 0 ? ((nuestro - suyo) / suyo) * 100 : Number.NaN;
const fmtPct = (v: number) => (Number.isFinite(v) ? `${v >= 0 ? "+" : ""}${v.toFixed(1)} %` : "—");

function idaYVuelta(d: Diseno, bytes: Uint8Array): { ok: boolean; detalle: string } {
  const esperado = comandosEnUnidades(d.comandos);
  const leido = leerDst(bytes).comandos;
  if (esperado.length !== leido.length)
    return { ok: false, detalle: `${esperado.length} vs ${leido.length} comandos` };
  for (let i = 0; i < esperado.length; i += 1) {
    const a = esperado[i]!;
    const b = leido[i]!;
    if (a.tipo !== b.tipo || a.x !== b.x || a.y !== b.y)
      return { ok: false, detalle: `comando ${i}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}` };
  }
  return { ok: true, detalle: `${esperado.length} comandos idénticos` };
}

function hoja(
  nombre: string,
  arte: string,
  trueview: string,
  d: Diseno,
  w: Wilcom,
  tv: { width: number; height: number },
  tiempos: Record<string, number>,
  areaMm2: number,
): string {
  const e = d.estadisticas;
  const tokens = readFileSync(resolve("packages/design-system/tokens.css"), "utf8");
  const filas = d.paradas
    .map(
      (p) =>
        `<tr><td>${p.parada}</td><td></td><td>${p.color}</td><td><span class="mu" style="background:${p.hex}"></span></td><td>sin asignar</td><td>—</td><td>color del arte</td><td>${p.rgb.join(", ")}</td><td>${p.puntadas.toLocaleString("es-MX")}</td></tr>`,
    )
    .join("");
  const cmp = (que: string, nuestro: number, suyo: number) =>
    `<tr><td>${que}</td><td>${nuestro.toLocaleString("es-MX")}</td><td>${Number.isFinite(suyo) ? suyo.toLocaleString("es-MX") : "—"}</td><td>${fmtPct(pct(nuestro, suyo))}</td></tr>`;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Puntadas · ${nombre}</title>
<style>${tokens}
body{font-family:var(--font-family-unitam-sans);background:var(--color-neutral-0);color:var(--color-neutral-900);margin:var(--space-4)}
.dos{display:flex;gap:var(--space-4);flex-wrap:wrap}.dos figure{margin:0}
.dos img{border:1px dashed var(--color-brand-400);max-width:100%;background:var(--color-neutral-100)}
table{border-collapse:collapse;margin-top:var(--space-2)}td,th{border:1px solid var(--color-neutral-200);padding:2px 8px;text-align:left}
.mu{display:inline-block;width:48px;height:16px}.nota{color:var(--color-neutral-600);max-width:70ch}
</style></head><body>
<div class="dos">
<figure><figcaption><b>Artwork:</b> ${nombre}<br>vector del compilador, digitalizado a ${e.anchoMm} × ${e.altoMm} mm</figcaption><img src="${arte}" width="${tv.width}"></figure>
<figure><figcaption><b>TrueView:</b> ${nombre}-trueview.png<br>${tv.width} × ${tv.height} px, at 128 DPI = ${e.anchoMm} × ${e.altoMm} mm<br>Colors = ${e.colores}, Stitches = ${e.puntadas.toLocaleString("en-US")}, Trims = ${e.trims}</figcaption><img src="${trueview}" width="${tv.width}"></figure>
</div>
<h3>Stop Sequence:</h3>
<table><tr><th>STOP#</th><th>ELEMENT</th><th>COLOR#</th><th>COLOR</th><th>THREAD NAME</th><th>CODE</th><th>THREAD CHART</th><th>RGB</th><th>PUNTADAS</th></tr>${filas}</table>
<p class="nota">El hilo no se asigna: los hilos del catálogo real no traen RGB medible (hueco declarado en <code>post-proceso.ts</code>). Se muestra el color del arte.</p>
<h3>Estadísticas</h3>
<table>
<tr><td>Puntadas</td><td>${e.puntadas.toLocaleString("es-MX")}</td></tr>
<tr><td>Saltos / cortes</td><td>${e.saltos} / ${e.trims}</td></tr>
<tr><td>Colores / paradas</td><td>${e.colores} / ${e.paradas}</td></tr>
<tr><td>Medida</td><td>${e.anchoMm} × ${e.altoMm} mm</td></tr>
<tr><td>Área bordada</td><td>${areaMm2.toFixed(0)} mm² · ${(e.puntadas / areaMm2).toFixed(2)} puntadas/mm²</td></tr>
<tr><td>Hilo</td><td>${e.hiloMetros} m</td></tr>
<tr><td>Objetos</td><td>${Object.entries(e.porTipo)
    .map(([k, v]) => `${k} ${v}`)
    .join(" · ")}</td></tr>
<tr><td>Tiempo de máquina (estimado, parámetros externos)</td><td>${e.minutosEstimados} min</td></tr>
<tr><td>Tiempo de cómputo</td><td>${Object.entries(tiempos)
    .map(([k, v]) => `${k} ${v.toFixed(2)} s`)
    .join(" · ")}</td></tr>
</table>
<h3>Contra Wilcom</h3>
<table><tr><th></th><th>Motor propio</th><th>Wilcom</th><th>Diferencia</th></tr>
${cmp("Puntadas", e.puntadas, w.puntadas)}${cmp("Trims", e.trims, w.trims)}${cmp("Colores", e.colores, w.colores)}${cmp("Ancho mm", e.anchoMm, w.anchoMm)}${cmp("Alto mm", e.altoMm, w.altoMm)}
</table>
<p class="nota">${w.nota} Parámetros de puntada externos (Wilcom y guías publicadas), sin confirmar con el área de Bordado de UNITAM.</p>
</body></html>`;
}

async function main() {
  mkdirSync(SALIDA, { recursive: true });
  const resumen: Record<string, unknown>[] = [];
  for (const caso of CASOS) {
    const fuente = await caso.fuente();
    const img = await rgba(
      caso.nombre === "target" ? await sharp(fuente).png().toBuffer() : fuente,
    );

    const t0 = performance.now();
    const { compilado } = await compilarLogotipo(img, { quitarFondo: true });
    const t1 = performance.now();
    const capas = capasDesdeTrazo(compilado.trazo, caso.anchoMm);
    const diseno = digitalizar(capas);
    const t2 = performance.now();
    const dst = escribirDst(diseno.comandos, caso.nombre.toUpperCase());
    const vuelta = idaYVuelta(diseno, dst);
    const t3 = performance.now();
    const tv = pintarTrueView(diseno, { dpi: 128 });
    const t4 = performance.now();
    const tiempos = {
      vector: (t1 - t0) / 1000,
      puntadas: (t2 - t1) / 1000,
      dst: (t3 - t2) / 1000,
      trueview: (t4 - t3) / 1000,
    };

    const area = capas.reduce((s, c) => s + c.formas.reduce((t, f) => t + areaDeForma(f), 0), 0);
    const tvPng = await png(tv);
    const arte = compilado.trazo.aplanado
      ? await png(compilado.trazo.aplanado)
      : await sharp(fuente).png().toBuffer();
    writeFileSync(join(SALIDA, `${caso.nombre}.dst`), dst);
    writeFileSync(join(SALIDA, `${caso.nombre}-trueview.png`), tvPng);
    writeFileSync(
      join(SALIDA, `${caso.nombre}.html`),
      hoja(
        caso.nombre,
        `data:image/png;base64,${arte.toString("base64")}`,
        `data:image/png;base64,${tvPng.toString("base64")}`,
        diseno,
        caso.wilcom,
        tv,
        tiempos,
        area,
      ),
      "utf8",
    );

    const e = diseno.estadisticas;
    const fila = {
      caso: caso.nombre,
      capasDelVector: capas.map((c) => `${c.hex}×${c.formas.length}`).join(" "),
      puntadas: e.puntadas,
      wilcomPuntadas: caso.wilcom.puntadas,
      difPuntadas: fmtPct(pct(e.puntadas, caso.wilcom.puntadas)),
      trims: e.trims,
      wilcomTrims: caso.wilcom.trims,
      difTrims: fmtPct(pct(e.trims, caso.wilcom.trims)),
      colores: e.colores,
      wilcomColores: caso.wilcom.colores,
      medida: `${e.anchoMm}×${e.altoMm}`,
      wilcomMedida: `${caso.wilcom.anchoMm}×${caso.wilcom.altoMm}`,
      areaMm2: Math.round(area),
      puntadasPorMm2: Number((e.puntadas / area).toFixed(2)),
      porTipo: e.porTipo,
      segundosTotales: Number(((t4 - t0) / 1000).toFixed(2)),
      segundosSinVector: Number(((t4 - t1) / 1000).toFixed(2)),
      wilcomSegundos: caso.wilcom.segundos,
      minutosDeMaquina: e.minutosEstimados,
      dstIdaYVuelta: vuelta,
      /* Cobertura por objeto relleno (tatami y satín), la peor y el promedio
       * ponderado por área; y la puntada que más se sale de su forma. */
      ...(() => {
        const rellenos = diseno.objetos.filter((o) => o.tipo !== "corrida" && o.areaMm2 > 1);
        const cob = rellenos.map((o) => ({ o, c: cobertura(diseno, o) }));
        const area = cob.reduce((s, x) => s + x.o.areaMm2, 0);
        const peor = cob.reduce((m, x) => (x.c < m.c ? x : m), cob[0]!);
        return {
          coberturaPonderada: Number(
            (cob.reduce((s, x) => s + x.c * x.o.areaMm2, 0) / area).toFixed(4),
          ),
          coberturaPeor: `${peor.c.toFixed(3)} (objeto ${peor.o.id}, ${peor.o.tipo}, ${peor.o.areaMm2} mm²)`,
          peorSalidaMm: Number(
            Math.max(...diseno.objetos.map((o) => peorSalida(diseno, o))).toFixed(3),
          ),
          puntadaMasLargaMm: Number(puntadaMasLarga(diseno).toFixed(2)),
        };
      })(),
      dstBytes: dst.length,
    };
    resumen.push(fila);
    console.log(JSON.stringify(fila, null, 1));
  }
  writeFileSync(join(SALIDA, "comparacion.json"), JSON.stringify(resumen, null, 2) + "\n", "utf8");
}

/* ── El TrueView pegado en una prenda real del catálogo ────────────────────
 *
 * Lo mismo que hace la pantalla (`TrueViewPuntadas` → worker →
 * `desde-arte.ts`), sin navegador: el arte se lee a 400 px de lado mayor, se
 * digitaliza a su medida en mm y el TrueView se pega en la foto de frente con
 * la misma regla de la composición (`PCT_POR_CM_FRENTE`: % del ancho de la
 * foto por cm). Se pinta al doble de la foto para poder mirarlo de cerca, y
 * un recorte al logotipo. */
const PRENDAS = [
  { sku: "PLCSCR0A3702U", fondo: "clara" },
  { sku: "PLCSCR0A3710U", fondo: "de color" },
];
const LUGARES = [
  /* Centro (x) y arriba (y) en % de la caja 3:4, y ancho en cm. */
  { nombre: "pecho", xPct: 64, yPct: 30, cm: 9 },
  { nombre: "centro", xPct: 50, yPct: 42, cm: 24 },
];

async function enPrenda(nombre: string, fuente: Buffer) {
  const lado = 400;
  const { data, info } = await sharp(fuente)
    .resize({ width: lado, height: lado, fit: "inside", withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const crudo = {
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
    width: info.width,
    height: info.height,
  };
  /* LA ENTRADA ES EL ARTE YA RECORTADO, como en la app: el fondo se quita una
   * vez (aquí con la máscara del compilador, en la app con 4.1) y el TrueView
   * digitaliza todo lo que quedó con alfa, sin volver a decidir. */
  const mascara = sinHalo(crudo, separarDelFondoRobusto(crudo).mascara);
  const img = { ...crudo, data: new Uint8ClampedArray(crudo.data) };
  mascara.forEach((tinta, p) => {
    if (!tinta) img.data[p * 4 + 3] = 0;
  });
  const ESCALA = 2;
  for (const prenda of PRENDAS) {
    const foto = resolve(`public/prendas/${prenda.sku}-frente.webp`);
    const meta = await sharp(foto).metadata();
    const W = (meta.width ?? 800) * ESCALA;
    const H = (meta.height ?? 1200) * ESCALA;
    /* La caja 3:4 es la franja central de la foto 2:3 (`completa`). */
    const altoCaja = (W * 4) / 3;
    const yCaja = (H - altoCaja) / 2;
    const capas: sharp.OverlayOptions[] = [];
    const tiempos: string[] = [];
    for (const lugar of LUGARES) {
      const anchoImagenMm = lugar.cm * 10;
      const t0 = performance.now();
      const arte = digitalizarArte(img, { anchoDeLaImagenMm: anchoImagenMm });
      if (!arte) throw new Error(`${nombre}: sin tinta`);
      const anchoCajaPx = (lugar.cm * PCT_POR_CM_FRENTE * W) / 100;
      const {
        imagen: tv,
        colocacion: c,
        msTrueView,
      } = trueviewSobreTela(arte, {
        dpi: dpiPara(anchoCajaPx, anchoImagenMm),
      });
      const t1 = performance.now();
      tiempos.push(
        `${lugar.nombre} ${lugar.cm} cm: vector ${(arte.msVector / 1000).toFixed(2)} s · puntadas ${(arte.msPuntadas / 1000).toFixed(2)} s · TrueView ${(msTrueView / 1000).toFixed(2)} s · total ${((t1 - t0) / 1000).toFixed(2)} s · ${arte.diseno.estadisticas.puntadas} puntadas, ${arte.diseno.estadisticas.trims} cortes`,
      );
      /* Caja del arte en la foto: centro y ancho; alto por la proporción. */
      const anchoCaja = anchoCajaPx;
      const altoCaja2 = (anchoCaja * img.height) / img.width;
      const x0 = (lugar.xPct / 100) * W - anchoCaja / 2;
      const y0 = yCaja + (lugar.yPct / 100) * altoCaja - altoCaja2 / 2;
      const w = Math.max(1, Math.round((c.anchoPct / 100) * anchoCaja));
      const h = Math.max(1, Math.round((c.altoPct / 100) * altoCaja2));
      const png = await sharp(Buffer.from(tv.data.buffer, tv.data.byteOffset, tv.data.length), {
        raw: { width: tv.width, height: tv.height, channels: 4 },
      })
        .resize(w, h)
        .png()
        .toBuffer();
      capas.push({
        input: png,
        left: Math.round(x0 + (c.izquierdaPct / 100) * anchoCaja),
        top: Math.round(y0 + (c.arribaPct / 100) * altoCaja2),
      });
    }
    const salida = join(SALIDA, `${nombre}-en-prenda-${prenda.sku}.png`);
    const compuesta = await sharp(foto).resize(W, H).composite(capas).png().toBuffer();
    writeFileSync(salida, compuesta);
    /* De cerca: el logotipo del pecho. */
    const p = LUGARES[0]!;
    const lado2 = Math.round(((p.cm * PCT_POR_CM_FRENTE) / 100) * W * 1.5);
    const cx = Math.round((p.xPct / 100) * W);
    const cy = Math.round(yCaja + (p.yPct / 100) * altoCaja);
    writeFileSync(
      join(SALIDA, `${nombre}-en-prenda-${prenda.sku}-cerca.png`),
      await sharp(compuesta)
        .extract({
          left: Math.max(0, cx - lado2 / 2) | 0,
          top: Math.max(0, cy - lado2 / 2) | 0,
          width: lado2,
          height: lado2,
        })
        .resize(lado2 * 2)
        .png()
        .toBuffer(),
    );
    console.log(`${nombre} en ${prenda.sku} (prenda ${prenda.fondo}) → ${salida}`);
    for (const t of tiempos) console.log(`   ${t}`);
  }
}

async function prendas() {
  await enPrenda("bimbo", readFileSync(BIMBO));
}

const soloPrendas = process.argv.includes("--prendas");
(soloPrendas ? prendas() : main().then(prendas)).catch((e) => {
  console.error(e);
  process.exit(1);
});
