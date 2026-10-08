/* La cascada HD del lado de la pantalla (`src/lib/logo-hd.ts`) con dobles:
 * servidor listo / delegar-local con y sin WebGPU / local que falla → sharp;
 * y la compuerta que acepta y rechaza. Sin red, sin Replicate, sin modelos.
 * Correr: npx tsx evals/datos/reglas-logo-hd-cliente.ts */

import {
  MENSAJE_DELEGAR,
  MENSAJE_IA,
  MENSAJE_RAPIDA,
  type EntradaDeLogotipoHD,
  type RespuestaDeLogotipoHD,
} from "@/server/logotipos/hd-contrato";
import {
  compuertaHD,
  correrCascadaHD,
  hdEnPantalla,
  iouDeSiluetas,
  reducirAlfa,
  umbralChamfer,
  type Alfa,
  type Rgba,
  type DepsCascadaHD,
  type EstadoHD,
} from "@/lib/logo-hd";

let fallas = 0;
const ok = (cond: boolean, que: string) => {
  console.log(`${cond ? "ok  " : "FALLA"} ${que}`);
  if (!cond) fallas++;
};

const PNG = "data:image/png;base64,iVBORw0KGgo=";
const LIMPIO = "data:image/png;base64,TElNUElP";
const listo = (t: "ia_premium" | "version_rapida_sin_ia"): RespuestaDeLogotipoHD => ({
  estado: "listo",
  tipoProcesamiento: t,
  mensaje: t === "ia_premium" ? MENSAJE_IA : MENSAJE_RAPIDA,
  imagen: { png: PNG, entrega: "data-url", ancho: 400, alto: 200 },
  pasos: [
    {
      paso: t === "ia_premium" ? "escala" : "sharp-lanczos3",
      proveedor: t === "ia_premium" ? "replicate" : "sharp",
      modelo: "x",
      ms: 10,
      estado: "ok",
    },
  ],
  blancoInterno:
    t === "ia_premium" ? { pxBlancoInterno: 50, pxEliminados: 4, fraccion: 0.08 } : null,
  avisos: [],
});
const delegar: RespuestaDeLogotipoHD = {
  estado: "delegar-local",
  motivo: "SIN_PROVEEDOR",
  mensaje: MENSAJE_DELEGAR,
  detalle: "sin token",
  pasos: [],
};

function dobles(o: { primera: RespuestaDeLogotipoHD; webgpu: boolean; localOk: boolean }): {
  deps: DepsCascadaHD;
  llamadas: EntradaDeLogotipoHD[];
  locales: number;
  estados: EstadoHD[];
} {
  const r = { llamadas: [] as EntradaDeLogotipoHD[], locales: 0, estados: [] as EstadoHD[] };
  const deps: DepsCascadaHD = {
    servidor: async (e) => {
      r.llamadas.push(e);
      return e.opciones?.forzarServidor ? listo("version_rapida_sin_ia") : o.primera;
    },
    hayWebGPU: async () => o.webgpu,
    local: async (_rec, onProgreso) => {
      r.locales++;
      onProgreso({ paso: "super-resolucion", avance: 0.5 });
      return o.localOk
        ? {
            ok: true,
            png: PNG,
            ancho: 400,
            alto: 200,
            pasos: [{ paso: "super-resolucion", ms: 5 }],
            blancoEliminado: 0,
            proveedor: "webgpu",
          }
        : { ok: false, motivo: "sin modelo" };
    },
    reducir: async () => PNG,
    onEstado: (e) => r.estados.push(e),
  };
  return Object.assign(r, { deps });
}

/* (a) servidor listo con IA */
{
  const d = dobles({ primera: listo("ia_premium"), webgpu: true, localOk: true });
  const r = await correrCascadaHD(PNG, d.deps, PNG);
  ok(
    r.ok && r.proveedor === "replicate" && r.tipoProcesamiento === "ia_premium",
    "(a) servidor listo → IA premium",
  );
  ok(d.llamadas.length === 1 && d.locales === 0, "(a) una sola llamada, sin local");
  ok(
    d.estados[0]?.fase === "corriendo" && d.estados[0].mensaje === MENSAJE_IA,
    "(a) aviso «Optimizando detalles con IA…»",
  );
}
/* (b) delegar-local con WebGPU */
{
  const d = dobles({ primera: delegar, webgpu: true, localOk: true });
  const r = await correrCascadaHD(PNG, d.deps, PNG);
  ok(r.ok && r.proveedor === "webgpu", "(b) delegar-local + WebGPU → modelo local");
  ok(d.locales === 1 && d.llamadas.length === 1, "(b) no se llama a sharp");
  ok(
    d.estados.some((e) => e.fase === "corriendo" && e.paso === "super-resolucion"),
    "(b) avance por paso",
  );
}
/* (c) delegar-local SIN WebGPU: nunca el modelo local en CPU */
{
  const d = dobles({ primera: delegar, webgpu: false, localOk: true });
  const r = await correrCascadaHD(PNG, d.deps, LIMPIO);
  ok(d.locales === 0, "(c) sin WebGPU NO corre el modelo local");
  ok(
    d.llamadas[1]?.imagenBase64 === LIMPIO,
    "(c) la versión rápida escala el ARTE LIMPIO del pipeline, no el recorte",
  );
  ok(r.ok && r.tipoProcesamiento === "version_rapida_sin_ia", "(c) cae a sharp (versión rápida)");
  ok(d.llamadas[1]?.opciones?.forzarServidor === true, "(c) segunda llamada con forzarServidor");
  ok(
    d.estados.some((e) => e.fase === "corriendo" && e.mensaje === MENSAJE_RAPIDA),
    "(c) aviso «Usando la versión rápida»",
  );
}
/* (d) local falla → sharp */
{
  const d = dobles({ primera: delegar, webgpu: true, localOk: false });
  const r = await correrCascadaHD(PNG, d.deps, LIMPIO);
  ok(d.locales === 1 && r.ok && r.proveedor === "sharp", "(d) local falla → sharp");
  const sin = dobles({ primera: delegar, webgpu: false, localOk: false });
  const r2 = await correrCascadaHD(PNG, sin.deps, null);
  /* v2: la HD parte SIEMPRE del arte limpio; sin él no sale nada (ni del recorte crudo). */
  ok(!r2.ok && sin.llamadas.length === 0, "(d) sin arte limpio NO se escala el recorte con fondo");
}
/* (e) recorte enorme se reduce antes de mandarse */
{
  const d = dobles({ primera: listo("ia_premium"), webgpu: false, localOk: false });
  const grande = "data:image/png;base64," + "A".repeat(6 * 1024 * 1024);
  await correrCascadaHD(PNG, d.deps, grande);
  ok(d.llamadas[0]?.imagenBase64 === PNG, "(e) > 4 MB → reducido a ≤ 2048 px antes de mandar");
}

/* LA COMPUERTA */
const caja = (
  ancho: number,
  alto: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): Alfa => {
  const a = new Uint8Array(ancho * alto);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) a[y * ancho + x] = 255;
  return { ancho, alto, a };
};
{
  const mascara = caja(50, 50, 10, 10, 40, 40);
  const hd = caja(200, 200, 40, 40, 160, 160); // la misma silueta ×4
  ok(
    Math.abs(iouDeSiluetas(reducirAlfa(hd, 50, 50), mascara.a) - 1) < 1e-9,
    "silueta ×4 reducida = la misma (IoU 1)",
  );
}

/* LA COMPUERTA REAL (RGBA): fondo transparente, alineación, IoU, ΔE00, Sobel. */
const ROJO: [number, number, number] = [200, 30, 40];
/** Un logo: anillo rojo con hueco blanco y una barra, sobre transparente. */
function logo(lado: number, fondo: [number, number, number, number] | null): Rgba {
  const d = new Uint8ClampedArray(lado * lado * 4);
  const k = lado / 50;
  for (let y = 0; y < lado; y++)
    for (let x = 0; x < lado; x++) {
      const i = (y * lado + x) * 4;
      const u = x / k;
      const v = y / k;
      const r = Math.hypot(u - 25, v - 22);
      const tinta = (r < 14 && r > 6) || (v > 38 && v < 44 && u > 8 && u < 42);
      const hueco = r <= 6;
      if (tinta) {
        d.set([...ROJO, 255], i);
      } else if (hueco) {
        d.set([255, 255, 255, 255], i);
      } else if (fondo) d.set(fondo, i);
      else d.set([255, 255, 255, 0], i);
    }
  return { ancho: lado, alto: lado, d };
}
{
  const arte = logo(50, null);
  const escalado = logo(200, null); // el arte limpio ×4 (versión rápida bien hecha)
  const c = compuertaHD(escalado, arte, null);
  ok(
    c.pasa && c.motivo === null,
    `compuerta ACEPTA el arte limpio escalado (IoU ${c.iou.toFixed(3)}, ΔE ${c.deltaE?.toFixed(2)}, bordes ${c.bordes.toFixed(3)})`,
  );
  ok(
    c.bordeTransparente >= 0.05 && c.iou >= 0.9 && (c.deltaE ?? 99) <= 8 && c.bordes >= 0.8,
    "compuerta guarda sus métricas (borde, IoU, ΔE00, bordes)",
  );
  /* Corrido de lugar dentro del lienzo: la alineación por caja de tinta lo absorbe. */
  const corrido = logo(200, null);
  const mov = new Uint8ClampedArray(corrido.d.length);
  for (let y = 0; y < 200; y++)
    for (let x = 0; x < 200; x++) {
      const sx = x - 12;
      const sy = y - 6;
      if (sx >= 0 && sy >= 0)
        mov.set(
          corrido.d.subarray((sy * 200 + sx) * 4, (sy * 200 + sx) * 4 + 4),
          (y * 200 + x) * 4,
        );
    }
  /* v2: la HD parte del arte y debe caer ENCIMA: un corrimiento es tinta nueva. */
  const cm = compuertaHD({ ancho: 200, alto: 200, d: mov }, arte, null);
  ok(
    !cm.pasa && /tinta nueva/.test(cm.motivo ?? "") && (cm.tintaNueva ?? 0) > 0.002,
    `compuerta v2 RECHAZA la HD corrida de lugar (tinta nueva ${((cm.tintaNueva ?? 0) * 100).toFixed(1)} %)`,
  );
  const opaca = logo(200, [240, 240, 235, 255]);
  const o = compuertaHD(opaca, arte, null);
  ok(
    !o.pasa && /sin fondo transparente/.test(o.motivo ?? ""),
    "compuerta RECHAZA la HD opaca con fondo («sin fondo transparente»)",
  );
  /* v2: sin rembg, el criterio de blanco interno ya no decide (sólo se reporta). */
  const borro = compuertaHD(escalado, arte, 2000);
  ok(
    borro.pasa && (borro.chamfer ?? 99) <= umbralChamfer(200, 200) && borro.tintaNueva === 0,
    `compuerta v2: blanco interno ya no decide; guarda Chamfer ${borro.chamfer?.toFixed(2)} y tinta nueva`,
  );
  const azul = logo(200, null);
  for (let i = 0; i < azul.d.length; i += 4)
    if (azul.d[i + 3]! > 0 && azul.d[i]! === ROJO[0]) azul.d.set([30, 60, 200], i);
  const ca = compuertaHD(azul, arte, null);
  ok(
    !ca.pasa && /color/.test(ca.motivo ?? ""),
    `compuerta RECHAZA color cambiado (ΔE ${ca.deltaE?.toFixed(1)})`,
  );
  /* Otra forma (sin barra): IoU baja. */
  const otra = logo(200, null);
  for (let y = 150; y < 180; y++) for (let x = 0; x < 200; x++) otra.d[(y * 200 + x) * 4 + 3] = 0;
  const cf = compuertaHD(otra, arte, null);
  ok(!cf.pasa && cf.iou < 0.9, `compuerta RECHAZA silueta distinta (IoU ${cf.iou.toFixed(2)})`);
}
/* (v2-d) Tope de Chamfer relativo a la diagonal, calibrado con el banco v2
 * (22 casos × 2 modelos; Chamfer medio medido, px a ×4). real-07 (SUPER COOL,
 * idéntico a ojo) se rechazaba con el tope fijo de 1.5 px; las deformaciones
 * del banco deben seguir fuera. */
{
  const casos: [string, number, number, number, boolean][] = [
    ["real-07 general", 1104, 830, 2.02, true],
    ["real-07 anime", 1104, 830, 1.93, true],
    ["real-06 general", 279, 286, 1.43, true],
    ["tela-oscura-00 anime", 308, 274, 0.86, true],
    ["e2e-logo.png anime", 358, 329, 0.31, true],
    ["real-02 general (deformada)", 861, 824, 5.94, false],
    ["real-02 anime (deformada)", 861, 824, 14.49, false],
    ["real-04 general (deformada)", 363, 409, 4.48, false],
    ["real-04 anime (deformada)", 363, 409, 2.75, false],
    ["real-06 anime (deformada)", 279, 286, 3.38, false],
    ["var-04 general (deformada)", 362, 408, 4.82, false],
    ["var-06 general (deformada)", 279, 285, 2.39, false],
    ["var-06 anime (deformada)", 279, 285, 4.88, false],
  ];
  for (const [id, w, h, ch, pasa] of casos) {
    const tope = umbralChamfer(w, h);
    ok(
      ch <= tope === pasa,
      `Chamfer ${id}: ${ch} px vs tope ${tope.toFixed(2)} → ${pasa ? "pasa" : "rechaza"}`,
    );
  }
  ok(umbralChamfer(200, 200) === 1.5, "Chamfer: en arte chico el tope sigue en 1.5 px a ×4");
}
/* Lo que enseña la pantalla */
{
  const r = await correrCascadaHD(
    PNG,
    dobles({ primera: listo("version_rapida_sin_ia"), webgpu: false, localOk: false }).deps,
    PNG,
  );
  if (r.ok) {
    const lista = { fase: "lista" as const, resultado: r, mensaje: MENSAJE_RAPIDA };
    const v = hdEnPantalla({ estado: lista, aceptada: true, compuerta: null, arte: null });
    ok(
      v.sello === "Versión rápida" && v.aviso === MENSAJE_RAPIDA && v.aceptada,
      "pantalla: sello «Versión rápida»",
    );
    const no = hdEnPantalla({
      estado: lista,
      aceptada: false,
      compuerta: {
        pasa: false,
        blancoInterno: 0,
        iou: 0.5,
        bordeTransparente: 1,
        deltaE: 0,
        bordes: 1,
        motivo: "m",
      },
      arte: null,
    });
    ok(
      !no.aceptada && no.png === PNG && no.motivo === "m",
      "pantalla: rechazada → se ofrece aparte con su motivo",
    );
  }
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden");
process.exit(fallas ? 1 : 0);
