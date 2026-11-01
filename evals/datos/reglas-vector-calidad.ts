/* La calidad del vector · colores planos fieles, sin rebabas, sin halo, y
 * curvas con pocos nodos que no mueven una sola letra.
 *
 *   npx tsx evals/datos/reglas-vector-calidad.ts
 *
 * Cada regla es una falla que ya pasó y se corrigió:
 *  · El color de la capa era el promedio de la caja de MMCQ (letra + orilla):
 *    «unitam» salía #677080 en vez de su azul marino.
 *  · El codo cortaba en el primer color chico de la lista del ERP, que no va
 *    ordenada por población: la foto del escudo salía SIN azul.
 *  · La orilla suavizada entre dos colores se volvía una capa más (gris entre
 *    azul y blanco) y el halo de la máscara, un contorno claro alrededor de cada
 *    letra: rebabas que Diseño tenía que borrar.
 *  · El JPEG partía un rojo en dos rojos. */

import sharp from "sharp";
import { compilarVector, sinHalo } from "@/lib/vector/compilar";
import { aplanarCurvas, contarNodos, esAplanado } from "@/lib/vector/post-proceso";
import { tamanoDeComparacion, medirConfianzaDelVectorizado } from "@/lib/vector/confianza";
import { rasterizarSvgPlano } from "@/lib/paquete-arte/raster";
import { preAnalizar, type ImagenRgba } from "@/lib/vector/pre-analisis";
import { distanciaRgb } from "@/lib/logo-compilador";
import {
  CASOS,
  cargarLogos,
  sintetizar,
  leerImagen,
} from "../logos-de-prueba/fotos-malas/sintetizar";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

async function aLado(img: ImagenRgba, lado: number): Promise<ImagenRgba> {
  const f = Math.min(1, lado / Math.max(img.width, img.height));
  if (f === 1) return img;
  const { data, info } = await sharp(
    Buffer.from(img.data.buffer, img.data.byteOffset, img.data.length),
    { raw: { width: img.width, height: img.height, channels: 4 } },
  )
    .resize(Math.round(img.width * f), Math.round(img.height * f), { kernel: "lanczos3" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
    width: info.width,
    height: info.height,
  };
}

const hexARgb = (h: string) => ({
  r: parseInt(h.slice(1, 3), 16),
  g: parseInt(h.slice(3, 5), 16),
  b: parseInt(h.slice(5, 7), 16),
});

const logos = await cargarLogos();
const digital = async (nombre: "unitam" | "escudo") =>
  aLado(
    (
      await sintetizar(
        { id: `d-${nombre}`, logo: nombre, esperado: "intacta", que: "", soporte: "digital" },
        logos,
      )
    ).foto,
    600,
  );
const deFoto = async (id: string) =>
  aLado(
    preAnalizar(
      (
        await sintetizar(
          CASOS.find((c) => c.id === id)!,
          logos,
        )
      ).foto,
    ).imagen,
    600,
  );

console.log("\n— Colores planos y fieles —");
{
  const c = compilarVector(await digital("unitam"), { posicion: null, quitarFondo: true });
  const hexes = c.resultado?.capas.map((k) => k.hex) ?? [];
  const marino = { r: 24, g: 36, b: 64 };
  const azul = hexes
    .map(hexARgb)
    .sort((a, b) => distanciaRgb(a, marino) - distanciaRgb(b, marino))[0];
  comprobar(
    "«unitam» sale en su azul marino, no en el promedio con su orilla",
    azul !== undefined && distanciaRgb(azul, marino) < 12,
    `${hexes.join(", ")} (el arte: #182440)`,
  );
  comprobar(
    /* El ojo de la «a» es CONTRAFORMA (reglas-vector-contraformas): sale
     * transparente, así que queda UNA capa, el azul, sin capa gris de orilla. */
    "y en una capa: el azul; el hueco de la «a» es transparente y no hay capa gris de orilla",
    hexes.length === 1,
    `${hexes.length} capas`,
  );
}
{
  const c = compilarVector(await deFoto("mano"), { posicion: null, quitarFondo: true });
  const verdad = logos.escudo.paleta.map(([r, g, b]) => ({ r, g, b }));
  const capas = (c.resultado?.capas ?? []).map((k) => hexARgb(k.hex));
  const cubiertos = verdad.filter((v) => capas.some((k) => distanciaRgb(k, v) < 25)).length;
  comprobar(
    "la foto del escudo conserva sus tres colores (antes salía sin azul)",
    cubiertos === 3 && capas.length === 3,
    `${c.resultado?.capas.map((k) => k.hex).join(", ")}`,
  );
  comprobar(
    "cada color descartado dice por qué",
    elegidoTieneMotivo(c.trazo.motivoDeColor) &&
      c.trazo.descartes.every((d) => ["poco", "mezcla", "repetido", "tope"].includes(d.motivo)),
    `${c.trazo.descartes.length} descartes · ${c.trazo.motivoDeColor.slice(0, 110)}`,
  );
}
{
  const c = compilarVector(await deFoto("jpeg-malo"), { posicion: null, quitarFondo: true });
  comprobar(
    "el rojo que el JPEG partió en dos vuelve a ser un rojo",
    (c.resultado?.capas.length ?? 0) === 3,
    `${c.resultado?.capas.map((k) => k.hex).join(", ")}`,
  );
}

function elegidoTieneMotivo(motivo: string): boolean {
  return /aportan al menos/.test(motivo) && /Quedan \d/.test(motivo);
}

console.log("\n— Sin halo, y sin comerse lo encerrado —");
{
  const img = await digital("unitam");
  const c = compilarVector(img, { posicion: null, quitarFondo: true });
  const blanco = c.resultado?.capas.find(
    (k) => distanciaRgb(hexARgb(k.hex), { r: 255, g: 255, b: 255 }) < 20,
  );
  comprobar(
    "el hueco ENCERRADO de la «a» es contraforma: no hay capa blanca que lo rellene",
    blanco === undefined,
    blanco ? `${blanco.areaMm2} mm² de blanco` : "sin capa blanca",
  );
  comprobar(
    "y no queda un anillo claro alrededor de las letras: la capa blanca, si la hay, es chica",
    blanco === undefined || blanco.areaMm2 < 0.1 * (c.resultado?.capas[0]?.areaMm2 ?? 0),
    blanco ? `${blanco.areaMm2} contra ${c.resultado?.capas[0]?.areaMm2} mm² del azul` : "",
  );
  // sinHalo solo, sobre un caso armado: letra negra con halo gris claro sobre blanco.
  const W = 40;
  const data = new Uint8ClampedArray(W * W * 4).fill(255);
  const mascara: boolean[] = new Array(W * W).fill(false);
  for (let y = 8; y < 32; y += 1)
    for (let x = 8; x < 32; x += 1) {
      const p = y * W + x;
      mascara[p] = true;
      const borde = x < 10 || x > 29 || y < 10 || y > 29;
      const hueco = x >= 16 && x < 24 && y >= 16 && y < 24;
      const v = borde ? 235 : hueco ? 255 : 10;
      data[p * 4] = data[p * 4 + 1] = data[p * 4 + 2] = v;
    }
  const limpio = sinHalo({ data, width: W, height: W }, mascara);
  comprobar(
    "sinHalo quita el anillo gris claro pegado al fondo",
    limpio[8 * W + 8] === false && limpio[9 * W + 20] === false,
  );
  /* Un marco negro de pared pareja alrededor de un blanco es una «O»: su
   * centro es CONTRAFORMA y sale (`abrirContraformas`, reglas-vector-contraformas).
   * Sin esa pasada, el blanco encerrado se queda como antes. */
  comprobar(
    "y el blanco encerrado por pared pareja sale como contraforma",
    limpio[20 * W + 20] === false,
  );
  comprobar(
    "con { contraformas: false } el blanco encerrado se queda (comportamiento anterior)",
    sinHalo({ data, width: W, height: W }, mascara, { contraformas: false })[20 * W + 20] === true,
  );
  comprobar("y no toca la tinta", limpio[12 * W + 12] === true);
}

console.log("\n— Curvas: pocos nodos, esquinas conservadas, la forma intacta —");
for (const [id, img] of [
  ["escudo-con-polvo", await aLado(await leerImagen("evals/logos-de-prueba/01-recorte.png"), 600)],
  ["unitam", await digital("unitam")],
  ["tarjeta-perspectiva", await deFoto("tarjeta-perspectiva")],
  ["polo-verde", await deFoto("polo-verde")],
] as const) {
  const rectas = compilarVector(img, { posicion: null, quitarFondo: true, curvas: false });
  const curvas = compilarVector(img, { posicion: null, quitarFondo: true, curvas: true });
  const medir = (c: typeof rectas) => {
    const { ancho } = tamanoDeComparacion(c.encaje!);
    const r = rasterizarSvgPlano(aplanarCurvas(c.resultado!.svg), {
      pxPorMm: ancho / c.resultado!.anchoMm,
    });
    return medirConfianzaDelVectorizado({
      original: img,
      salida: { data: new Uint8ClampedArray(r.data), width: r.width, height: r.height },
      compilado: c,
    });
  };
  const cr = medir(rectas);
  const cc = medir(curvas);
  const nR = rectas.resultado!.nodos;
  const nC = curvas.resultado!.nodos;
  comprobar(
    `${id}: en curvas lleva menos nodos y la misma fidelidad`,
    nC < nR &&
      cc.confianza >= cr.confianza - 0.05 &&
      cc.medidas.piezasConservadas === cc.medidas.piezasOriginal,
    `${nR} → ${nC} nodos (−${Math.round((1 - nC / nR) * 100)} %), confianza ${(cr.confianza * 100).toFixed(0)} % → ${(cc.confianza * 100).toFixed(0)} %, orillas p95 ${cc.medidas.chamferP95Px?.toFixed(1)} px`,
  );
  const svg = curvas.resultado!.svg;
  comprobar(
    `${id}: el SVG en curvas sigue aplanado para Wilcom y trae cúbicas`,
    esAplanado(svg).ok && /\sC\s/.test(svg) && contarNodos(svg) > 0,
  );
  comprobar(
    `${id}: aplanarCurvas deja sólo M, L y Z para los lectores que no leen curvas`,
    !/[CQSTA]/.test((aplanarCurvas(svg).match(/\sd="[^"]*"/g) ?? []).join("")),
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
