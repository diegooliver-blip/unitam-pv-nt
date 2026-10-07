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
  type Alfa,
  type DepsCascadaHD,
  type EstadoHD,
} from "@/lib/logo-hd";

let fallas = 0;
const ok = (cond: boolean, que: string) => {
  console.log(`${cond ? "ok  " : "FALLA"} ${que}`);
  if (!cond) fallas++;
};

const PNG = "data:image/png;base64,iVBORw0KGgo=";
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
  const r = await correrCascadaHD(PNG, d.deps);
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
  const r = await correrCascadaHD(PNG, d.deps);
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
  const r = await correrCascadaHD(PNG, d.deps);
  ok(d.locales === 0, "(c) sin WebGPU NO corre el modelo local");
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
  const r = await correrCascadaHD(PNG, d.deps);
  ok(d.locales === 1 && r.ok && r.proveedor === "sharp", "(d) local falla → sharp");
}
/* (e) recorte enorme se reduce antes de mandarse */
{
  const d = dobles({ primera: listo("ia_premium"), webgpu: false, localOk: false });
  const grande = "data:image/png;base64," + "A".repeat(6 * 1024 * 1024);
  await correrCascadaHD(grande, d.deps);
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
  const c = compuertaHD(hd, mascara, 0);
  ok(c.pasa && c.motivo === null, "compuerta ACEPTA la HD fiel");
  /* 900 px de logo en la máscara; 2 % = 18 px. 400 px HD = 25 px de máscara → rechaza. */
  const borro = compuertaHD(hd, mascara, 400);
  ok(
    !borro.pasa && /blanco interno/.test(borro.motivo ?? ""),
    "compuerta RECHAZA si borró > 2 % de blanco interno",
  );
  const corrida = compuertaHD(caja(200, 200, 100, 40, 200, 160), mascara, 0);
  ok(
    !corrida.pasa && corrida.iou < 0.9 && /silueta/.test(corrida.motivo ?? ""),
    "compuerta RECHAZA silueta con IoU < 0.90",
  );
}
/* Lo que enseña la pantalla */
{
  const r = await correrCascadaHD(
    PNG,
    dobles({ primera: listo("version_rapida_sin_ia"), webgpu: false, localOk: false }).deps,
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
      compuerta: { pasa: false, blancoInterno: 0, iou: 0.5, motivo: "m" },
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
