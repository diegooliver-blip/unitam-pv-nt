import derivadoJson from "../../datos-reales/derivados/erp-posiciones-por-prenda.json";
import { PRENDAS, seOfrece } from "@/lib/catalogo-oficial";
import { posicionesDelMapa } from "@/lib/mapa-de-posiciones";
import { posicionesDeLaPrenda, genericoDeSku } from "@/lib/posiciones-de-la-prenda";
import { clavePosicion } from "@/lib/ajuste-logo";
import {
  espaldaDeLaPrenda,
  tipoDePrenda,
  type PosicionesPorPrenda,
} from "@/lib/erp/posiciones-por-prenda";

/* «PERSONALIZANDO UNA CAMISA ME SALIÓ UNA POSICIÓN PARA BATA» (Diego, 2026-10-26).
 *
 * Recorre TODOS los SKU que se ofrecen (con foto) y comprueba que cada posición
 * que el estudio puede enseñar —la clave de cada fila, sus `especificas`, sus
 * `grupos` («Más posiciones» / «Más subposiciones») y las regiones de espalda
 * de `espaldaDeLaPrenda`— pertenece al TIPO DE PRENDA del SKU en el ERP
 * (`erp-posiciones-por-prenda.json`: SKU padre → Id_TipoPrenda → sus vistas →
 * regiones → posiciones). Y que el catálogo local (`matriz-posiciones.json`)
 * no le cuelga a la prenda posiciones de otra clase (`idClase`).
 *
 * Hallazgo: ninguna posición ajena. Lo que Diego vio es el NOMBRE del ERP: en
 * la camisa, «bata» es el canesú (la pieza de la espalda alta), y el ERP llama
 * a sus posiciones «Logo lado izquierdo de la bata», «Parte inferior de la
 * bata…» y a su región «Bajo de la Bata Espalda». Este eval fija las dos
 * cosas: que no se cuele otro tipo de prenda, y que el texto con «bata» que se
 * le enseña a una camisa sea de la camisa (su especificación dice «CAMISA»). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const datos = derivadoJson as unknown as PosicionesPorPrenda;

/** Todas las claves completas de un tipo de prenda del ERP. */
function clavesDelTipo(t: NonNullable<ReturnType<typeof tipoDePrenda>>): Set<string> {
  const s = new Set<string>();
  for (const v of t.vistas)
    for (const r of v.regiones) for (const p of r.posiciones) s.add(p.claveCompleta);
  for (const p of (t as { posicionesSinVista?: { claveCompleta: string }[] }).posicionesSinVista ??
    [])
    s.add(p.claveCompleta);
  return s;
}

const ofrecidas = (PRENDAS as readonly { sku: string; foto: string; clase: string }[]).filter((p) =>
  seOfrece(p),
);
let revisadas = 0;
let sinTipo = 0;
const ajenas: string[] = [];
const deOtraClase: string[] = [];
const sinTipoEnElErp: string[] = [];
const soloEnElVolcado = new Set<string>();

for (const prenda of ofrecidas) {
  const sku = prenda.sku;
  const filas = posicionesDelMapa(sku);
  if (filas.length === 0) continue;
  revisadas += 1;

  const tipo = tipoDePrenda(datos, sku);
  if (!tipo) {
    sinTipo += 1;
    sinTipoEnElErp.push(`${sku} (${genericoDeSku(sku)})`);
    continue;
  }
  /* 1 · El catálogo local no mezcla tipos: toda posición del genérico es del
   *     tipo de prenda del ERP (PT_CAMISA «Casual» no recibe PT_BATA ni
   *     PT_HOSPITA). Se compara contra la clase DEL ERP: el catálogo de
   *     producto trae prendas «SIN_CLASE» (batas BAIS…) que el ERP sí clasifica. */
  const delTipo = clavesDelTipo(tipo);
  for (const p of posicionesDeLaPrenda(sku).posiciones) {
    const q = p as { idClase?: string; tipoPrenda?: string };
    if (q.idClase !== tipo.clase || q.tipoPrenda !== tipo.descripcion) {
      deOtraClase.push(
        `${sku} (${tipo.clase} «${tipo.descripcion}») ← ${clavePosicion(p)} de ${q.idClase} «${q.tipoPrenda}»`,
      );
    } else if (!delTipo.has(clavePosicion(p))) {
      /* Del mismo tipo en pvuPosicionPrenda aunque el SP no la devuelva (sin
       * renglón en pvcatloxlin: descripción vacía en el volcado). */
      delTipo.add(clavePosicion(p));
      soloEnElVolcado.add(`${tipo.id}:${clavePosicion(p)}`);
    }
  }
  const enPantalla = new Set<string>();
  for (const f of filas) {
    enPantalla.add(f.clave);
    for (const e of f.especificas) enPantalla.add(e.clave);
    for (const g of f.grupos ?? []) for (const e of g.especificas) enPantalla.add(e.clave);
  }
  for (const r of espaldaDeLaPrenda(datos, sku).regiones)
    for (const p of r.posiciones) enPantalla.add(p.clave);
  for (const k of enPantalla)
    if (!delTipo.has(k))
      ajenas.push(`${sku} · tipo ${tipo.id} ${tipo.clase} «${tipo.descripcion}» ← ${k}`);
}

comprobar(
  `se revisaron los SKU con foto que tienen posiciones (${revisadas} de ${ofrecidas.length})`,
  revisadas > 100,
);
comprobar(
  "ninguna posición del catálogo local es de otro tipo de prenda",
  deOtraClase.length === 0,
  deOtraClase.slice(0, 5).join(" | "),
);
comprobar(
  "ninguna posición ofrecida (filas, «Más posiciones», «Más subposiciones», espalda) es de otro tipo de prenda",
  ajenas.length === 0,
  `${ajenas.length}: ${ajenas.slice(0, 8).join(" | ")}`,
);
console.log(
  `  info  ${soloEnElVolcado.size} posiciones (tipo:clave) del tipo correcto en pvuPosicionPrenda que el SP no devuelve (sin descripción en pvcatloxlin)`,
);
console.log(
  `  info  ${sinTipo} SKU con posiciones en el catálogo local pero sin tipo en el volcado del 2026-10-07` +
    (sinTipoEnElErp.length ? `: ${sinTipoEnElErp.slice(0, 6).join(", ")}` : ""),
);

/* 3 · El caso de Diego: una CAMISA con «bata» en el texto. Esas posiciones son
 *     de la camisa (canesú), no de una bata de laboratorio ni de hospital. */
const camisa = ofrecidas.find(
  (p) =>
    p.clase === "PT_CAMISA" &&
    espaldaDeLaPrenda(datos, p.sku).regiones.some((r) => /bata/i.test(r.nombreErp)),
);
comprobar(
  "hay una camisa con foto cuya espalda trae la región «… Bata …» del ERP",
  Boolean(camisa),
);
if (camisa) {
  const esp = espaldaDeLaPrenda(datos, camisa.sku);
  const conBata = esp.regiones.flatMap((r) =>
    r.posiciones.filter((p) => /bata/i.test(`${p.descripcion} ${r.nombreErp}`)),
  );
  comprobar(
    `${camisa.sku}: toda posición con «bata» es de la camisa (su especificación del ERP dice CAMISA)`,
    conBata.length > 0 && conBata.every((p) => /CAMISA/i.test(p.especificacion)),
    conBata
      .filter((p) => !/CAMISA/i.test(p.especificacion))
      .map((p) => `${p.clave} «${p.especificacion}»`)
      .slice(0, 4)
      .join(" | "),
  );
  comprobar(
    `${camisa.sku}: la región «Bajo de la Bata Espalda» se enseña como «Espalda baja», no como bata`,
    esp.regiones.every((r) => !/bata/i.test(r.nombre)),
    esp.regiones.map((r) => `${r.nombreErp} → ${r.nombre}`).join(" | "),
  );
}

console.log(fallas === 0 ? "\nTODO EN ORDEN" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
