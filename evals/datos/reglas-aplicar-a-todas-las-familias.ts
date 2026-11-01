import { PRENDAS } from "@/lib/catalogo-oficial";
import { ELECCION_INICIAL, type Eleccion } from "@/lib/calculo";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { esPosicionDeTexto, posicionDeClave } from "@/lib/mapa-de-posiciones";
import { traducirBordadoAPrenda } from "@/lib/erp/replicar-por-equivalencia";
import { usosDePosicionEnLaPrenda } from "@/lib/erp/uso-reciente";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { medidasDeLaVista, modeloDeLaFoto } from "@/lib/calibracion-por-modelo";
import { claveDeZona, obstaculosTapados } from "@/lib/obstaculos-de-la-prenda";

/* «APLICAR BORDADO A TODAS LAS FAMILIAS» · MATRIZ DE EQUIVALENCIAS (Diego,
 * 2026-10-26: «que se calibre correctamente dónde va esa posición en overol,
 * en prendas de restaurante, de médicos, chamarras, gorras, todo… que no
 * queden sobre las bolsas, sobre botones ni desalineados respecto a su
 * familia»).
 *
 * Una prenda origen por familia; por cada posición principal del origen
 * (pechos, espalda, mangas, cuellos) se traduce a TODAS las prendas de las
 * demás familias con la misma función que usa la pantalla
 * (`traducirBordadoAPrenda`, la llama `replicarBordado`) y se revisa:
 *   (a) la clave destino es del catálogo del ERP de ESA prenda;
 *   (b) la equivalencia es la sensata: misma zona y mismo lado;
 *   (c) se dibuja con la calibración de su modelo cuando existe y no tapa
 *       obstáculos medidos (bolsa, botones, cierre…);
 *   (d) en una familia, todas sus prendas quedan en la misma zona;
 *   (e) la subposición es la MÁS USADA de esa prenda (`usosDePosicionEnLaPrenda`)
 *       entre las que caben. */

let fallas = 0;
const porTipo = new Map<string, number>();
const falla = (que: string) => {
  fallas += 1;
  const t = que.slice(0, 3);
  porTipo.set(t, (porTipo.get(t) ?? 0) + 1);
  if (porTipo.get(t)! <= 6) console.log(` FALLA  ${que}`);
};

const FAMILIAS: [string, string, RegExp?][] = [
  ["PT_CAMISA", "camisa"],
  ["PT_BLUSA", "blusa"],
  ["PT_PLAYERA", "polo/playera"],
  ["PT_BATA", "bata"],
  ["PT_HOSPITA", "médico/hospital"],
  ["PT_RESTAUR", "filipina/restaurante"],
  ["PT_CHAMARR", "chamarra", /^(?!.*chaleco)/i],
  ["PT_CHAMARR", "chaleco", /chaleco/i],
  ["PT_OVEROL", "overol"],
  ["PT_GORRA", "gorra"],
];
const FILAS = [
  "Pecho izquierdo",
  "Pecho derecho",
  "Espalda",
  "Manga izquierda",
  "Manga derecha",
  "Cuello izquierdo",
  "Cuello derecho",
];

const claveDe = (p: { linea: string; sublinea: string; clave: string }) =>
  `${p.linea}${p.sublinea}${p.clave}`;
const catalogo = (sku: string) => posicionesDeLaPrenda(sku, { soloBordado: true });
const conCatalogo = (sku: string) => catalogo(sku).origen === "catalogo-de-la-prenda";
const filaDe = (clave: string, sku: string) => posicionDeClave(clave, sku)?.nombre ?? "?";
const descDe = (clave: string, sku: string) =>
  catalogo(sku)
    .posiciones.find((p) => claveDe(p) === clave)
    ?.descripcion.trim() ?? "?";

const deFamilia = (clase: string, re?: RegExp) =>
  PRENDAS.filter((p) => p.clase === clase && (!re || re.test(p.descripcion)) && conCatalogo(p.sku));

const logo: Eleccion = { ...ELECCION_INICIAL, logo: "IMSS", logoNombre: "IMSS", generado: true };

/* Lado y zona de una descripción del ERP, para la revisión (b). */
/* El PRIMER lado que nombra: «LADO DERECHO CENTRADO AL LOGOTIPO DEL LADO
 * IZQUIERDO» es derecho. */
const lado = (s: string) => {
  const m = /IZQ|DER/i.exec(s);
  return !m ? "centro" : /IZQ/i.test(m[0]) ? "izq" : "der";
};
const zona = (fila: string) =>
  /^Pecho|^Bolsa|^Bajo la bolsa|^Frente|^Costado/i.test(fila)
    ? "frente"
    : /^Espalda|Atr[aá]s/i.test(fila)
      ? "espalda"
      : /^Manga|^Puño/i.test(fila)
        ? "manga"
        : /^Cuello/i.test(fila)
          ? "cuello"
          : fila;

type Celda = {
  fam: string;
  sku: string;
  clave: string;
  fila: string;
  desc: string;
  dibujo: string;
};
const matriz = new Map<string, Celda[]>();
const sinPosicion = new Map<string, Map<string, number>>();
let traducciones = 0;

for (const [clase, etiqueta, re] of FAMILIAS) {
  const origen = deFamilia(clase, re).find((p) => modeloDeLaFoto(p.sku)) ?? deFamilia(clase, re)[0];
  if (!origen) {
    console.log(`(sin prenda origen con catálogo para ${etiqueta})`);
    continue;
  }
  const usosO = usosDePosicionEnLaPrenda(origen.sku).usos;
  const posO = catalogo(origen.sku).posiciones.filter((p) => !esPosicionDeTexto(p.descripcion));
  for (const fila of FILAS) {
    const k = posO
      .map(claveDe)
      .filter((c) => filaDe(c, origen.sku) === fila)
      .sort((a, b) => (usosO(b) ?? 0) - (usosO(a) ?? 0))[0];
    if (!k) continue;
    const llave = `${etiqueta} · ${fila} (${k} ${descDe(k, origen.sku)})`;
    const celdas: Celda[] = [];
    for (const [claseD, etiquetaD, reD] of FAMILIAS) {
      if (etiquetaD === etiqueta) continue;
      for (const d of deFamilia(claseD, reD)) {
        const r = traducirBordadoAPrenda({ [k]: logo }, origen.sku, {
          id: d.sku,
          modelo: d.sku,
          tallas: d.tallas.slice(0, 1),
        });
        traducciones += 1;
        if (r.estado !== "aplica") {
          const m = sinPosicion.get(`${etiquetaD} ← ${fila}`) ?? new Map<string, number>();
          const motivo = r.motivo.replace(d.descripcion, "…");
          m.set(motivo, (m.get(motivo) ?? 0) + 1);
          sinPosicion.set(`${etiquetaD} ← ${fila}`, m);
          continue;
        }
        const clave = Object.keys(r.elecciones)[0]!;
        const filaD = filaDe(clave, d.sku);
        const desc = descDe(clave, d.sku);
        /* (a) */
        if (!catalogo(d.sku).posiciones.some((p) => claveDe(p) === clave))
          falla(`(a) ${llave} → ${d.sku}: ${clave} no es del catálogo de esa prenda`);
        /* (b) mismo lado y misma zona */
        const ladoO = lado(fila);
        const ladoD = lado(`${filaD} ${desc}`);
        if (ladoO !== "centro" && ladoD !== "centro" && ladoO !== ladoD)
          falla(`(b) ${llave} → ${etiquetaD} ${d.sku}: cambia de lado (${clave} ${desc})`);
        if (zona(fila) !== zona(filaD) && !(etiquetaD === "gorra" && zona(filaD) === "frente"))
          falla(
            `(b) ${llave} → ${etiquetaD} ${d.sku}: zona ${zona(filaD)} (${clave} «${filaD}» ${desc})`,
          );
        /* (e) la más usada de ESA prenda entre las de su misma fila */
        const usos = usosDePosicionEnLaPrenda(d.sku).usos;
        const hermanas = catalogo(d.sku)
          .posiciones.filter((p) => !esPosicionDeTexto(p.descripcion))
          .map(claveDe)
          .filter((c) => filaDe(c, d.sku) === filaD);
        const max = Math.max(...hermanas.map((c) => usos(c) ?? 0));
        /* La gorra lleva clave FIJA en el .md (0803M1/M2/M0, Diego 2026-10-15) y
         * desde el 2026-10-23 no recibe nada de «aplicar a todas». */
        if (etiquetaD !== "gorra" && (usos(clave) ?? 0) < max)
          falla(
            `(e) ${llave} → ${etiquetaD} ${d.sku}: ${clave} (${usos(clave)} usos) y no la más usada de «${filaD}» (${max})`,
          );
        /* (c) dónde se dibuja */
        const dib = posicionesParaDibujar({ [clave]: logo }, d.sku)[0];
        let dibujo = "sin dibujo";
        if (dib) {
          dibujo = dib.medidaEnLaFoto ? "modelo" : "familia";
          const obst = dib.vista ? medidasDeLaVista(d.sku, dib.vista)?.obstaculos : undefined;
          const z = claveDeZona(dib.calibradaPara ?? dib.nombre);
          const tap = obstaculosTapados(
            z,
            { x: dib.xPct, y: dib.yPct, ancho: dib.anchoMaxPct / 0.9 },
            obst,
          );
          for (const o of tap)
            falla(`(c) ${llave} → ${etiquetaD} ${d.sku}: ${clave} tapa ${o.tipo} en ${dib.vista}`);
        } else if (modeloDeLaFoto(d.sku))
          falla(`(c) ${llave} → ${etiquetaD} ${d.sku}: ${clave} no se dibuja en su foto`);
        celdas.push({ fam: etiquetaD, sku: d.sku, clave, fila: filaD, desc, dibujo });
      }
    }
    matriz.set(llave, celdas);
  }
}

/* (d) alineación dentro de cada familia + la matriz resumida */
console.log("\nMATRIZ origen → destino (clave · descripción del ERP · prendas · dibujo)");
for (const [llave, celdas] of matriz) {
  console.log(`\n${llave}`);
  const porFam = new Map<string, Celda[]>();
  for (const c of celdas) porFam.set(c.fam, [...(porFam.get(c.fam) ?? []), c]);
  for (const [fam, cs] of porFam) {
    const zonas = new Set(cs.map((c) => zona(c.fila)));
    const lados = new Set(cs.map((c) => lado(`${c.fila} ${c.desc}`)).filter((l) => l !== "centro"));
    if (zonas.size > 1 || lados.size > 1)
      falla(`(d) ${llave} → ${fam}: desalineada (${[...zonas].join("/")} ${[...lados].join("/")})`);
    const grupos = new Map<string, Celda[]>();
    for (const c of cs) {
      const g = `${c.clave} ${c.desc}`;
      grupos.set(g, [...(grupos.get(g) ?? []), c]);
    }
    const modelo = cs.filter((c) => c.dibujo === "modelo").length;
    const txt = [...grupos]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([g, v]) => `${g} ×${v.length}`)
      .join(" | ");
    console.log(`   ${fam.padEnd(20)} ${txt}  [modelo ${modelo}/${cs.length}]`);
  }
}

console.log("\nSIN POSICIÓN DEL CATÁLOGO (destino ← fila de origen: motivo ×prendas)");
for (const [k, m] of sinPosicion)
  for (const [motivo, n] of m) console.log(`   ${k}: ${motivo} ×${n}`);

console.log(
  `\n${fallas ? " FALLA" : "  ok  "}  ${traducciones} traducciones revisadas (a–e), ${fallas} fallas ${JSON.stringify([...porTipo])}`,
);
process.exitCode = fallas ? 1 : 0;
