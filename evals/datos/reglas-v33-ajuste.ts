import {
  ajustarLogotipo,
  buscarPosicion,
  clavePosicion,
  compararPosiciones,
  describirMaximo,
  esFallo,
  maximoDe,
  posicionesDadasDeBajaDelModelo,
  posicionesDelModelo,
  tallasDePosicion,
  COBERTURA,
  POSICIONES,
  type AjusteDeLogotipo,
  type FalloDeAjuste,
} from "@/lib/ajuste-logo";
import { AROS } from "@/lib/limites-bordado";

/* El ajuste del logotipo contra las reglas del ERP.
 *
 * El pilar del proyecto: un logotipo no tiene un tamaño ni un precio; tiene el
 * que le deja la POSICIÓN, sobre el MODELO, en la TALLA. Estas pruebas corren
 * contra el volcado completo del ERP (2026-10-02): 5 782 posiciones y 53 466
 * combinaciones posición × talla (`matriz-posiciones.json → cobertura`), no
 * contra ejemplos. Antes corrían contra el volcado parcial de Polo Caballero
 * (131 / 868).
 *
 *   npm run datos:probar:ajuste
 */

let fallas = 0;
function comprobar(que: string, cierto: boolean, detalle = "") {
  console.log(`${cierto ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!cierto) fallas += 1;
}
const debe = (r: AjusteDeLogotipo | FalloDeAjuste): AjusteDeLogotipo => {
  if (esFallo(r)) throw new Error(r.motivo);
  return r;
};

const MODELO = "PLCGCCFJ62";
const base = { talla: "0L", modelo: MODELO, tipo: 1, lista: "MENUDEO" as const };

console.log("\nLa matriz está completa y es real");
/* Las cifras salen del volcado completo de pvuPosicionPrenda (5 782 filas,
 * llave Id_PosicionPrenda) y pvuPosicionPrendaDetalle (53 466 posición × talla).
 * La prueba amarra el archivo a sí mismo Y a esas cifras: si un reimportado
 * pierde filas, truena. */
/* 2026-11-18 · 5 830 = las 5 782 del volcado + 48 que el ERP vivo dio de alta
 * después (Estatus 1, con SKU ligado; `scripts/compactar-matriz.mjs`), con 396
 * combinaciones posición × talla: 53 466 + 396 = 53 862. Consulta sobre las 48:
 *   SELECT COUNT(DISTINCT Id_PosicionPrenda), SUM(CASE WHEN Estatus = 1 THEN 1 ELSE 0 END), (SELECT COUNT(*) FROM
 *   (SELECT DISTINCT Id_PosicionPrenda, Talla FROM pvuPosicionPrendaDetalle WHERE Id IN (…48)))
 *   → 48 · 48 · 396.
 * 2026-12-14 · la medida de TODAS pasa a ser la del ERP vivo
 * (`erp-catalogo-posiciones-nt.json → medidas`): + 67 posiciones vigentes
 * (13 de bordado posteriores al 18-nov, 54 de impreso/vinil) → 5 897; y
 * 53 862 + 2 326 filas nuevas − 13 retiradas = 56 175 (403 cambian de medida). */
comprobar(
  "5897 posiciones cargadas (volcado completo + 48 + 67 vivas)",
  POSICIONES.length === 5897,
  String(POSICIONES.length),
);
comprobar(
  "la cobertura declarada coincide con lo cargado",
  COBERTURA.posiciones === POSICIONES.length,
);
const combinaciones = POSICIONES.reduce((n, p) => n + Object.keys(p.medidas).length, 0);
comprobar(
  "56175 combinaciones posición × talla, y son las que hay cargadas",
  COBERTURA.combinacionesPosicionTalla === 56175 && combinaciones === 56175,
  String(combinaciones),
);
comprobar(
  "la llave es Id_PosicionPrenda y no se repite",
  new Set(POSICIONES.map((p) => p.idPosicionPrenda)).size === POSICIONES.length,
);
comprobar(
  "toda combinación trae al menos una medida",
  POSICIONES.every((p) =>
    Object.values(p.medidas).every((m) => m.ancho != null || m.alto != null || m.diametro != null),
  ),
);
/* PLCGCCFJ62 es Polo Caballero (Id_TipoPrenda 7): 142 posiciones en el ERP,
 * 132 vigentes y 10 dadas de baja (Estatus = 2). Las de baja no se ofrecen:
 * el pedido no las acepta (UscPedidosEdit.cs:2378-2395). El volcado parcial
 * tenía 131: el completo trae 11 claves más (0803B5, 0803B9, …). */
comprobar(
  "el modelo real trae sus 132 posiciones vigentes",
  posicionesDelModelo(MODELO).length === 132,
  String(posicionesDelModelo(MODELO).length),
);
comprobar(
  "y sus 10 dadas de baja quedan fuera, contadas",
  posicionesDadasDeBajaDelModelo(MODELO).length === 10,
);
const bajaDelModelo = posicionesDadasDeBajaDelModelo(MODELO)[0]!;
comprobar(
  "una posición dada de baja no se ajusta: el ERP no la acepta",
  esFallo(
    ajustarLogotipo({
      ...base,
      anchoCm: 5,
      altoCm: 5,
      posicion: `${bajaDelModelo.linea}${bajaDelModelo.sublinea}${bajaDelModelo.clave}`,
      talla: Object.keys(bajaDelModelo.medidas)[0]!,
    }),
  ),
);
comprobar(
  "la misma clave en otro tipo de prenda se busca DENTRO del modelo",
  buscarPosicion("08014C", MODELO)!.tipoPrenda === "Polo Caballero",
);
comprobar(
  "un modelo que no existe no devuelve posiciones a medias",
  posicionesDelModelo("NOEXISTE").length === 0,
);

console.log("\nLa POSICIÓN cambia la medida, el tamaño y el precio");
const manga = debe(ajustarLogotipo({ ...base, anchoCm: 20, altoCm: 15, posicion: "08014C" }));
const espalda = debe(ajustarLogotipo({ ...base, anchoCm: 20, altoCm: 15, posicion: "080198" }));
comprobar(
  "en manga (aro 11) el mismo arte se reduce",
  manga.factorDeEscala < 1,
  `factor ${manga.factorDeEscala.toFixed(3)}`,
);
comprobar("en espalda (27 cm) el mismo arte no se toca", espalda.cabiaSinAjustar);
comprobar(
  "y quedan de tamaños distintos",
  manga.tamano.nombre !== espalda.tamano.nombre,
  `${manga.tamano.nombre} vs ${espalda.tamano.nombre}`,
);
comprobar(
  "con claves distintas",
  manga.tamano.clave !== espalda.tamano.clave,
  `${manga.tamano.clave} vs ${espalda.tamano.clave}`,
);
comprobar(
  "y precios distintos: el mismo arte NO cuesta lo mismo",
  (manga.tamano.precio ?? 0) !== (espalda.tamano.precio ?? 0),
  `$${manga.tamano.precio} vs $${espalda.tamano.precio}`,
);
comprobar(
  "la reducción conserva la proporción del arte",
  Math.abs(manga.final.anchoCm / manga.final.altoCm - 20 / 15) < 0.05,
);
comprobar(
  "nunca se amplía un logotipo que ya cabía",
  espalda.final.anchoCm === 20 && espalda.final.altoCm === 15,
);

console.log("\nLa TALLA se respeta, y donde cambia el máximo cambia el ajuste");
const cv = buscarPosicion("0803CV", MODELO)!;
comprobar("la posición 0803CV existe y varía por talla", cv.variaPorTalla);
comprobar(
  "en 0L el aro es 11 y en 3L es 13",
  maximoDe(cv, "0L")!.aroCm === 11 && maximoDe(cv, "3L")!.aroCm === 13,
);
const cv0L = debe(
  ajustarLogotipo({ ...base, anchoCm: 30, altoCm: 30, posicion: "0803CV", talla: "0L" }),
);
const cv3L = debe(
  ajustarLogotipo({ ...base, anchoCm: 30, altoCm: 30, posicion: "0803CV", talla: "3L" }),
);
comprobar(
  "el mismo arte queda más grande en 3L que en 0L",
  cv3L.final.anchoCm > cv0L.final.anchoCm,
  `${cv0L.final.anchoCm} vs ${cv3L.final.anchoCm}`,
);
comprobar(
  "y el cambio se explica en el output",
  cv3L.cambios.some((c) => c.id === "maximo-por-talla"),
);

console.log("\nEl MODELO decide qué posiciones existen, no cuánto miden");
const otroGenerico = debe(
  ajustarLogotipo({ ...base, anchoCm: 20, altoCm: 15, posicion: "08014C", modelo: "PLCSCPPJ62" }),
);
comprobar(
  "otro genérico da exactamente el mismo ajuste",
  otroGenerico.final.anchoCm === manga.final.anchoCm,
);
/* Un modelo SIN NINGUNA posición en el catálogo no se ajusta contra las de
 * otro: el NT busca por tipo de prenda y talla exactos, sin herencia
 * (UscPedidosEdit.cs:2415, :2469-2489, :2367-2388). */
const modeloAjeno = ajustarLogotipo({
  ...base,
  anchoCm: 20,
  altoCm: 15,
  posicion: "08014C",
  modelo: "NOEXISTE",
});
comprobar(
  "un modelo sin posiciones en el catálogo no se ajusta: manda a Bordados",
  esFallo(modeloAjeno) &&
    /no tiene posiciones de bordado en el catálogo del ERP\. Consulta a Bordados\./.test(
      modeloAjeno.motivo,
    ),
);

console.log("\nEl aro es del ERP, no inventado");
const conAro = POSICIONES.filter((p) => Object.values(p.medidas).some((m) => m.diametro != null));
comprobar("hay posiciones que se miden con aro", conAro.length > 0, String(conAro.length));
/* El volcado completo trae 33 celdas con un diámetro fuera de la lista de
 * aros (1, 7, 7.5, 8, 0.1 cm: captura del ERP). No se corrigen: el ajuste
 * las declara como pendiente. La intención sigue: ningún aro inventado, y uno
 * que no es de la lista no pasa en silencio. */
const fueraDeLista = conAro.filter((p) =>
  Object.values(p.medidas).some((m) => m.diametro != null && !AROS.includes(m.diametro)),
);
comprobar(
  "casi todos los diámetros del catálogo son aros del ERP",
  fueraDeLista.length > 0 && fueraDeLista.length < conAro.length / 100,
  `${fueraDeLista.length} de ${conAro.length} posiciones con un aro fuera de la lista`,
);
const pFuera = fueraDeLista.find(
  (p) =>
    p.cDiametro === "S" &&
    p.estatus !== 2 &&
    p.genericos.length &&
    buscarPosicion(clavePosicion(p), p.genericos[0]!) === p &&
    !(p.sublinea === "05" || p.sublinea === "09"),
);
if (pFuera) {
  const t = Object.keys(pFuera.medidas).find(
    (k) => pFuera.medidas[k]!.diametro != null && !AROS.includes(pFuera.medidas[k]!.diametro!),
  )!;
  const r = ajustarLogotipo({
    ...base,
    anchoCm: 5,
    altoCm: 5,
    posicion: clavePosicion(pFuera),
    talla: t,
    modelo: pFuera.genericos[0]!,
  });
  comprobar(
    "y un aro fuera de la lista se declara en el ajuste",
    !esFallo(r) && r.pendientes.some((x) => /no está en la lista de aros/.test(x)),
  );
}
comprobar(
  "con aro manda el lado mayor, no ancho y alto por separado",
  manga.final.anchoCm === 11 && manga.aroCm === 11,
);
comprobar(
  "y se explica por qué",
  manga.cambios.some((c) => c.id === "medido-por-aro"),
);

console.log("\nEl output dice TODO lo que se le hizo al logotipo");
for (const id of [
  "reducido-para-caber",
  "medido-por-aro",
  "tamano-derivado",
  "precio-de-la-posicion",
]) {
  comprobar(
    `el ajuste de manga explica "${id}"`,
    manga.cambios.some((c) => c.id === id),
  );
}
comprobar(
  "cada cambio trae su porqué con la regla",
  manga.cambios.every((c) => c.porQue.length > 20),
);
comprobar(
  "y el que no se tocó también se dice",
  espalda.cambios.some((c) => c.id === "cabia-tal-cual"),
);
comprobar(
  "la instrucción literal para producción viaja en el ajuste",
  manga.posicion.especificacion.length > 0,
);

console.log("\nLo que no se puede prometer, no se promete");
const sinTalla = ajustarLogotipo({
  ...base,
  anchoCm: 10,
  altoCm: 10,
  posicion: "08014C",
  talla: "XS",
});
comprobar(
  "una talla sin medida capturada devuelve fallo, con las tallas que sí hay",
  esFallo(sinTalla) && /no tiene medida capturada para la talla XS/.test(sinTalla.motivo),
);
comprobar(
  "una posición que no existe devuelve fallo",
  esFallo(ajustarLogotipo({ ...base, anchoCm: 10, altoCm: 10, posicion: "ZZZZZZ" })),
);
const deVinil = POSICIONES.find((p) => p.sublinea === "09")!;
const bordarEnVinil = debe(
  ajustarLogotipo({
    ...base,
    anchoCm: 10,
    altoCm: 10,
    posicion: `${deVinil.linea}${deVinil.sublinea}${deVinil.clave}`,
    talla: tallasDePosicion(deVinil)[0]!,
    tipo: 1,
  }),
);
comprobar(
  "bordar en una posición de vinil se avisa",
  bordarEnVinil.pendientes.some((p) => /Vinil/.test(p)),
);
console.log("\nEl modo de medida sale de C_Diametro del ERP (#31)");
comprobar(
  "toda posición del volcado trae C_Diametro S o N",
  POSICIONES.every((p) => p.cDiametro === "S" || p.cDiametro === "N"),
);
comprobar(
  "espalda (C_Diametro = N) ya no se declara inferida",
  espalda.maximo.modoConfirmado &&
    espalda.maximo.modoDelErp === "ancho-y-alto" &&
    !espalda.pendientes.some((p) => /INFERIDO/.test(p)),
);
comprobar(
  "manga (C_Diametro = S) es aro por dato del ERP",
  manga.maximo.modoDelErp === "diametro" && manga.maximo.modoConfirmado,
);
const sinCDiametro = { ...buscarPosicion("080198", MODELO)!, cDiametro: null };
const inferido = maximoDe(sinCDiametro, "0L")!;
comprobar(
  "sin C_Diametro el modo se sigue declarando inferido",
  !inferido.modoConfirmado && inferido.modoDelErp === null,
);
const conAroEnAncho = POSICIONES.find((p) => p.cDiametro === "S" && p.vDiametro === "W")!;
const maxW = maximoDe(conAroEnAncho, Object.keys(conAroEnAncho.medidas)[0]!)!;
comprobar(
  "V_Diametro = W: la columna ancho es un aro y así se dice",
  maxW.modoDelErp === "diametro-en-ancho" &&
    maxW.aroCm === null &&
    /aro, en el ancho/.test(describirMaximo(maxW)),
  describirMaximo(maxW),
);
/* 14 incoherencias del ERP (cobertura.incoherenciasDelErp): 13 posiciones con
 * C_Diametro = N y un diámetro capturado, 1 con C_Diametro = S sin diámetro.
 * Se declaran; ningún dato se corrige. */
const incoherentes = POSICIONES.filter((p) =>
  Object.keys(p.medidas).some((t) => maximoDe(p, t)?.incoherenciaDelErp),
);
comprobar(
  "las 14 posiciones incoherentes del ERP se declaran (13 N con diámetro + 1 S sin él)",
  incoherentes.length === 14 &&
    COBERTURA.incoherenciasDelErp.centimetrosLibresConDiametro +
      COBERTURA.incoherenciasDelErp.aroSinDiametroEnAlgunaTalla ===
      14,
  String(incoherentes.length),
);
const nConDiametro = POSICIONES.find((p) => p.idPosicionPrenda === 3801)!;
const maxN = maximoDe(nConDiametro, "30")!;
comprobar(
  "N con diámetro: manda C_Diametro, el diámetro no se usa y no se borra",
  maxN.modo === "ancho-y-alto" &&
    maxN.aroCm === null &&
    nConDiametro.medidas["30"]!.diametro === 8.5 &&
    !!maxN.incoherenciaDelErp,
);
const sSinDiametro = POSICIONES.find((p) => p.idPosicionPrenda === 1612)!;
const maxS = maximoDe(sSinDiametro, "0L")!;
comprobar(
  "S sin diámetro: no se inventa el aro y no se da por confirmado",
  maxS.aroCm === null && !maxS.modoConfirmado && !!maxS.incoherenciaDelErp,
);

console.log("\nComparar posiciones es lo que hoy se hace a mano");
const comp = compararPosiciones({ anchoCm: 20, altoCm: 15, ...base }, [
  "08014C",
  "080198",
  "0803B8",
]);
comprobar("las tres posiciones se comparan de un golpe", comp.length === 3);
comprobar(
  "con precios que no son todos iguales",
  new Set(comp.map((c) => c.precio)).size > 1,
  comp.map((c) => `${c.clave}:$${c.precio}`).join(" "),
);

console.log("\nBarrido completo: ninguna combinación del catálogo revienta");
let revisadas = 0;
let conPrecio = 0;
let amplio = 0;
const tamanos = new Set<string>();
for (const p of posicionesDelModelo(MODELO)) {
  if (p.sublinea === "05" || p.sublinea === "09") continue;
  for (const talla of tallasDePosicion(p)) {
    const r = ajustarLogotipo({
      anchoCm: 25,
      altoCm: 20,
      posicion: `${p.linea}${p.sublinea}${p.clave}`,
      talla,
      modelo: MODELO,
      tipo: 1,
      lista: "MENUDEO",
    });
    if (esFallo(r)) {
      comprobar(`falla inesperada en ${p.clave}/${talla}`, false, r.motivo);
      continue;
    }
    revisadas += 1;
    if (r.tamano.precio != null) conPrecio += 1;
    if (r.tamano.nombre) tamanos.add(r.tamano.nombre);
    if (r.final.anchoCm > 25 || r.final.altoCm > 20) amplio += 1;
  }
}
comprobar(
  "todas las combinaciones de bordado se ajustan sin reventar",
  revisadas > 500,
  String(revisadas),
);
comprobar("todas resuelven precio", conPrecio === revisadas, `${conPrecio}/${revisadas}`);
comprobar("ninguna amplió el arte", amplio === 0);
comprobar("y no todas caen en el mismo tamaño", tamanos.size > 1, [...tamanos].join(", "));

/* El catálogo completo, cada posición vigente con un genérico de SU tipo de
 * prenda: ninguna combinación revienta ni amplía el arte. */
let delCatalogo = 0;
const reventadas: string[] = [];
const ambiguas = new Set<number>();
for (const p of POSICIONES) {
  if (p.estatus === 2 || p.genericos.length === 0) continue;
  if (p.sublinea === "05" || p.sublinea === "09") continue;
  for (const talla of tallasDePosicion(p)) {
    if (!maximoDe(p, talla)) continue;
    const r = ajustarLogotipo({
      anchoCm: 25,
      altoCm: 20,
      posicion: `${p.linea}${p.sublinea}${p.clave}`,
      talla,
      modelo: p.genericos[0]!,
      tipo: 1,
      lista: "MENUDEO",
    });
    delCatalogo += 1;
    /* La misma clave dos veces en el MISMO tipo de prenda (p. ej. 08-01-XJ en
     * Dry Action Dama, Id 2707 y 2710): con solo la clave no se distingue cuál.
     * Es una ambigüedad del ERP; se cuenta, no se resuelve a ojo. */
    if (buscarPosicion(clavePosicion(p), p.genericos[0]!) !== p) {
      ambiguas.add(p.idPosicionPrenda!);
      continue;
    }
    if (esFallo(r) || r.final.anchoCm > 25 || r.final.altoCm > 20)
      reventadas.push(`${p.idPosicionPrenda}/${talla}${esFallo(r) ? `: ${r.motivo}` : ""}`);
  }
}
comprobar(
  "en TODO el catálogo vigente ninguna combinación revienta ni amplía",
  reventadas.length === 0 && delCatalogo > 39000,
  `${delCatalogo} revisadas · ${ambiguas.size} posiciones con clave repetida en su tipo (declaradas)${reventadas.length ? ` · ${reventadas.length} mal: ${reventadas.slice(0, 3).join(" | ")}` : ""}`,
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
