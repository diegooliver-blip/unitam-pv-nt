import {
  CacheAcotada,
  hexARgb,
  LADO_MAX_TEXTO_PX,
  lienzoDelTexto,
  limpiarAlfa,
  llaveDelTexto,
  paletaDelTexto,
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

console.log("el motor: letras en satín");
{
  /* Una «I» de 10 mm × 1.6 mm a 10 px/mm, como sale del rasterizado. */
  const w = 60;
  const h = 140;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 20; y < 120; y++)
    for (let x = 22; x < 38; x++) {
      const i = (y * w + x) * 4;
      data.set([0x1b, 0x2a, 0x4a, 255], i);
    }
  const t0 = performance.now();
  const r = bordadoRealista(
    { data, width: w, height: h },
    {
      tecnica: "bordado",
      paleta: [{ r: 0x1b, g: 0x2a, b: 0x4a }],
      mmPorPx: 0.1,
      pasoHiloMm: 1,
    },
  );
  const ms = performance.now() - t0;
  comprobar("trazo de letra → satín", r.preparado.enSatin >= 1 && r.preparado.regiones === 1);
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

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
