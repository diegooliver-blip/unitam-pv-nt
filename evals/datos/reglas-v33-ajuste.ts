import {
  ajustarLogotipo,
  buscarPosicion,
  compararPosiciones,
  esFallo,
  maximoDe,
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
 * contra las 868 combinaciones reales del catálogo, no contra ejemplos.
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
comprobar("131 posiciones cargadas", POSICIONES.length === 131, String(POSICIONES.length));
comprobar("868 combinaciones posición × talla", COBERTURA.combinacionesPosicionTalla === 868);
comprobar(
  "toda combinación trae al menos una medida",
  POSICIONES.every((p) =>
    Object.values(p.medidas).every((m) => m.ancho != null || m.alto != null || m.diametro != null),
  ),
);
comprobar("el modelo real trae sus 131 posiciones", posicionesDelModelo(MODELO).length === 131);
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
const cv = buscarPosicion("0803CV")!;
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
comprobar(
  "todos los diámetros del catálogo son aros del ERP",
  conAro.every((p) =>
    Object.values(p.medidas).every((m) => m.diametro == null || AROS.includes(m.diametro)),
  ),
);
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
comprobar(
  "cuando el modo de medida es inferido, se dice",
  espalda.pendientes.some((p) => /C_Diametro/.test(p)),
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
for (const p of POSICIONES) {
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

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
