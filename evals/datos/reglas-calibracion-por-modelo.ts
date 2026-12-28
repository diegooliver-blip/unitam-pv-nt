import { readFileSync } from "node:fs";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { esFotoProvisional, fotoDe } from "@/lib/fotos";
import { encuadreEnVista } from "@/lib/bordado";
import { ELECCION_INICIAL } from "@/lib/calculo";
import { vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { posicionesParaDibujar, sinLugarEnLaPrenda } from "@/lib/calibracion-de-dibujo";
import {
  lugarEnElModelo,
  tipoDeMangaDelModelo,
  zonaDeLaPosicion,
} from "@/lib/calibracion-por-modelo";
import { MEDIDAS_POR_FOTO } from "@/lib/calibracion-por-modelo.generado";
import { puntosFuera, telaDe, type Tela } from "../../scripts/calibrar-modelos/tela";

/* CADA LOGOTIPO EN SU MODELO (Diego, 2026-10-21: «alinea correctamente los
 * logos de las mangas y mantenlo siempre; revisión a profundidad de cuellos
 * derecho e izquierdo, puños y mangas; que no sea un solo formato de
 * posiciones para todas las prendas»).
 *
 * 1. Cada punto medido (`calibracion-por-modelo.generado.ts`) cae ENTERO en la
 *    tela de su foto: se vuelve a medir aquí, píxel por píxel.
 * 2. TODAS las posiciones de cuello, manga y puño que el ERP ofrece a cada
 *    modelo con foto se dibujan en el lugar medido de ESE modelo, en una vista
 *    que el modelo sí tiene, y su caja cae en la tela.
 * 3. Puño en manga corta: no se dibuja y se dice por qué.
 * 4. Pantalla, PDF, lupa, visor, modelado y estudio usan la MISMA cuenta.
 * 5. Los modelos del pedido de Diego del 21-oct, uno por uno.
 * Fuente: src/lib/calibracion-por-modelo.ts. */

let fallas = 0;
const comprobar = (que: string, ok: boolean, detalle = "") => {
  if (!ok || process.env.VERBOSO)
    console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
};
const resumen = (que: string, ok: boolean, detalle = "") => {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
};

const ARCHIVO: Record<string, string> = {
  Frente: "frente",
  Espalda: "espalda",
  "Lateral derecho": "lado-der",
  "Lateral izquierdo": "lado-izq",
};

const telas = new Map<string, Tela>();
async function tela(foto: string) {
  const hecha = telas.get(foto);
  if (hecha) return hecha;
  const t = await telaDe(foto);
  telas.set(foto, t);
  return t;
}

const texto = {
  ...ELECCION_INICIAL,
  modo: "texto" as const,
  texto: { ...ELECCION_INICIAL.texto, texto: "UNITAM" },
  generado: true,
};

async function main() {
  /* ── 1. Cada punto medido cae en la tela de su foto ── */
  let puntos = 0;
  let mal1 = 0;
  for (const [foto, m] of Object.entries(MEDIDAS_POR_FOTO)) {
    const t = await tela(foto);
    for (const [k, p] of Object.entries(m)) {
      if (!p || typeof p !== "object") continue;
      puntos += 1;
      const n = puntosFuera(t, p.x, p.y, p.ancho ?? 5);
      if (n) mal1 += 1;
      comprobar(`${foto} · ${k} cae en la tela`, n === 0, `${p.x}/${p.y} fuera ${n}`);
    }
  }
  resumen(
    `1. ${puntos} puntos medidos en ${Object.keys(MEDIDAS_POR_FOTO).length} fotos caen en su tela`,
    mal1 === 0,
    mal1 ? `${mal1} fuera` : "",
  );
  resumen("   y hay medidas (no se generó vacío)", Object.keys(MEDIDAS_POR_FOTO).length > 1000);

  /* ── 2. Toda posición de cuello/manga/puño del ERP, en el lugar de su modelo ── */
  let revisadas = 0;
  let enSuModelo = 0;
  let sinMedida = 0;
  let mal2 = 0;
  let punosSinLugar = 0;
  const sinMedidaEj: string[] = [];
  for (const prenda of PRENDAS) {
    /* 2026-12-28 (C2): la «Foto de referencia» es de otro modelo o del ERP y no
     * tiene medidas propias: aquí sólo se juzgan fotos del modelo. */
    const foto = prenda.foto && !esFotoProvisional(prenda.foto) ? fotoDe(prenda.foto) : null;
    if (!foto || prenda.sku.startsWith("GO")) continue;
    for (const x of posicionesDeLaPrenda(prenda.sku, { soloBordado: true }).posiciones) {
      const clave = `${x.linea}${x.sublinea}${x.clave}`;
      const dibujada = posicionesParaDibujar({ [clave]: texto }, prenda.sku)[0];
      const sinLugar = sinLugarEnLaPrenda({ [clave]: texto }, prenda.sku)[0];
      if (sinLugar) {
        punosSinLugar += 1;
        comprobar(
          `${prenda.sku} ${clave}: sin lugar sólo un puño de manga corta, una manga de prenda sin manga o una parte que el modelo MEDIDO no tiene`,
          (/^Pu|^Manga/.test(sinLugar.nombre) && tipoDeMangaDelModelo(prenda.sku) !== "larga") ||
            /* 2026-10-26: la medición por modelo declara `null` la zona que esa
             * prenda no tiene (blusa sin bolsa, bata con cierre al centro). */
            /Este modelo no tiene/.test(sinLugar.motivo) ||
            /* 2026-11-18 (D5, candado I7b): una posición de PANTALÓN no se pinta sobre la
             * foto de la prenda de arriba (JQ/FI/BA/JC); el tipo del ERP agrupa las dos. */
            /posición de pantalón: la foto es de la prenda de arriba/.test(sinLugar.motivo) ||
            /* 2026-11-18 (D5, hueco honesto del punto por clave): el modelo no tiene foto de esa
             * vista (BACSCC0D03R6D sin espalda: 7 claves). En HEAD se pintaban en la familia sobre
             * una vista que el visor no tiene; ahora se dicen «sin lugar» con su motivo. */
            /el modelo no tiene foto de/.test(sinLugar.motivo),
          `${sinLugar.nombre} · ${sinLugar.motivo}`,
        );
        continue;
      }
      if (!dibujada) continue;
      const zona = zonaDeLaPosicion(dibujada);
      if (!zona) continue;
      revisadas += 1;
      const lugar = lugarEnElModelo(prenda.sku, zona);
      if (!lugar || !lugar.hay) {
        sinMedida += 1;
        if (sinMedidaEj.length < 8) sinMedidaEj.push(`${prenda.sku}·${zona}`);
        continue;
      }
      enSuModelo += 1;
      const vista = vistaDeLaPosicion(dibujada);
      const tiene = foto.vistas.some(([v]) => v === vista);
      comprobar(`${prenda.sku} ${clave} (${zona}) en una vista que su foto tiene`, tiene, vista);
      if (!tiene) continue;
      const e = encuadreEnVista(dibujada, vista);
      /* El cuello va a escala real (puede ser más ancho que la hoja si el
       * máximo de la posición lo es): ahí se comprueba que el PUNTO cae en la
       * hoja medida; manga y puño, con la caja entera. */
      const caja = /^cuello/.test(zona)
        ? Math.min(e.anchoMaxPct, lugar.punto.ancho ?? 5)
        : e.anchoMaxPct;
      const n = puntosFuera(await tela(`${prenda.foto}-${ARCHIVO[vista]}`), e.xPct, e.yPct, caja);
      if (n) mal2 += 1;
      comprobar(
        `${prenda.sku} ${clave} (${zona}) cae en la tela de ${prenda.foto}-${ARCHIVO[vista]}`,
        n === 0,
        `${e.xPct}/${e.yPct} ancho ${e.anchoMaxPct} fuera ${n}`,
      );
      comprobar(
        `${prenda.sku} ${clave} (${zona}) dibuja en la foto donde se midió`,
        dibujada.medidaEnLaFoto === lugar.foto,
        `${dibujada.medidaEnLaFoto} vs ${lugar.foto}`,
      );
    }
  }
  resumen(
    `2. ${revisadas} posiciones de cuello, manga y puño: ${enSuModelo} en el lugar medido de su modelo`,
    mal2 === 0 && enSuModelo > 0,
    `${sinMedida} con el respaldo de su familia${sinMedidaEj.length ? ` (p. ej. ${sinMedidaEj.join(", ")})` : ""}`,
  );

  /* ── 3. Puño en manga corta: no se dibuja y se dice ── */
  resumen(
    `3. ${punosSinLugar} puños/mangas sin lugar en su prenda: no se pintan sobre el cuerpo`,
    true,
  );
  const mc = "CACSMC0A2203C";
  const punoMc = posicionesDeLaPrenda(mc, { soloBordado: true })
    .posiciones.map((x) => `${x.linea}${x.sublinea}${x.clave}`)
    .find((k) =>
      /^Puño/.test(posicionesParaDibujar({ [k]: texto }, "CACSML0A2203C")[0]?.calibradaPara ?? ""),
    );
  if (punoMc) {
    resumen(
      `   camisa de manga corta ${mc}: el puño ${punoMc} no se dibuja`,
      posicionesParaDibujar({ [punoMc]: texto }, mc).length === 0 &&
        sinLugarEnLaPrenda({ [punoMc]: texto }, mc).length === 1,
    );
  }

  /* ── 4. Una sola cuenta en todas las pantallas y en el PDF ── */
  for (const archivo of [
    "src/components/flujo/paso3/BordadoCompuesto.tsx",
    "src/lib/pdf/render-prenda.ts",
    "src/components/flujo/paso3/VisorDeVistas.tsx",
    "src/components/flujo/paso3/Modelado.tsx",
  ]) {
    const s = readFileSync(archivo, "utf8");
    resumen(
      `4. ${archivo} dibuja con posicionesParaDibujar`,
      s.includes("posicionesParaDibujar(") && !s.includes("posicionesMarcadas("),
    );
  }
  const editor = readFileSync("src/components/flujo/paso3/Editor.tsx", "utf8");
  resumen(
    "4. el estudio (Editor) pinta sus marcas en el lugar de la familia y el modelo",
    /posicionesMarcadas\(renglon\.elecciones, renglon\.sku\)\.map\(\(p\) =>\s*dibujarEnSuFamilia/.test(
      editor,
    ),
  );

  /* ── 5. El pedido de Diego (21-oct), modelo por modelo ── */
  for (const sku of [
    "CACSMLPK1679C",
    "CACSML0B5510C",
    "CACSML0A2979C",
    "CAEJSMLE0686C",
    "BLEJSMLE0686D",
    "BLEJSMLE07E9D",
    "BLCSML0A2978D",
  ]) {
    const zonas = new Map<string, string>();
    for (const x of posicionesDeLaPrenda(sku, { soloBordado: true }).posiciones) {
      const clave = `${x.linea}${x.sublinea}${x.clave}`;
      const d = posicionesParaDibujar({ [clave]: texto }, sku)[0];
      const z = d ? zonaDeLaPosicion(d) : null;
      if (z && !zonas.has(z)) zonas.set(z, d!.medidaEnLaFoto ?? "SIN MEDIDA DEL MODELO");
    }
    const sinModelo = [...zonas].filter(([, f]) => f === "SIN MEDIDA DEL MODELO").map(([z]) => z);
    resumen(
      `5. ${sku}: ${zonas.size} zonas de cuello/manga/puño, todas medidas en su foto`,
      sinModelo.length === 0 && zonas.size > 0,
      sinModelo.length
        ? `sin medida: ${sinModelo.join(", ")}`
        : [...zonas.values()].filter((v, i, a) => a.indexOf(v) === i).join(", "),
    );
  }
  /* El cuello de la blusa no cae en la tapeta: lejos del centro de la foto. */
  for (const sku of ["BLEJSMLE0686D", "BLCSML0A2978D", "PLCSTPCJ6316C"]) {
    const l = lugarEnElModelo(sku, "cuelloDer");
    const r = lugarEnElModelo(sku, "cuelloIzq");
    resumen(
      `5. ${sku}: los dos cuellos en espejo, fuera de la tapeta`,
      !!l?.hay && !!r?.hay && l.punto.x < 47 && r.punto.x > 53,
      l?.hay && r?.hay
        ? `der ${l.punto.x}/${l.punto.y} · izq ${r.punto.x}/${r.punto.y}`
        : "sin medida",
    );
  }

  console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden");
  process.exit(fallas ? 1 : 0);
}

void main();
