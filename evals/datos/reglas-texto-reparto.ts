/* Textos de una prenda: clave elegida, reparto de renglones, dónde van y envío
 * (src/lib/texto-reparto.ts; ESPEC de Diego 2026-11-23, R1-R6 y R9).
 *   npx tsx evals/datos/reglas-texto-reparto.ts
 * Datos SINTÉTICOS: ningún cliente real. Las descripciones de posición son las
 * del catálogo del ERP (erp-posiciones-por-tipo-prenda.json). */
import { HILOS_DISPONIBLES, cveColorDelErp } from "@/lib/catalogo-hilos";
import { TEXTO_INICIAL } from "@/lib/bordado";
import {
  CLAVES_DE_TEXTO,
  NO_HAY_TERCERA_CLAVE_DE_TEXTO,
  clavesQueCaben,
  motivoTextoNoPermitido,
  opcionesDeClaveDeTexto,
  posicionesDeTextoPermitidas,
  relacionConLogo,
  repartoDeTextos,
  textosDeLaPrenda,
} from "@/lib/texto-reparto";
import { esPosicionDeTexto } from "@/lib/mapa-de-posiciones";
import { esPosicionDeTexto as esTextoErp, posicionAdmiteTexto } from "@/lib/erp/textos-bordados";
import { precioTexto } from "@/lib/texto-bordado";
import { armarPedidoPv } from "@/lib/erp/pedido-pv/armar";
import { armarPedidoNT, llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import { registroDe } from "./fixture-pedido-pv";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const rutas = (r: ReturnType<typeof repartoDeTextos>) =>
  r.asignaciones.map((a) => a.ruta).join("+");

console.log("— R1 · claves —");
comprobar(
  "sólo dos claves: LG006A = 1 renglón, LG007A = 2",
  Object.keys(CLAVES_DE_TEXTO).join() === "LG006A,LG007A" &&
    CLAVES_DE_TEXTO.LG006A.renglones === 1 &&
    CLAVES_DE_TEXTO.LG007A.renglones === 2,
);
comprobar(
  "no hay tercera clave, declarado",
  /LG007A con ruta «23»/.test(NO_HAY_TERCERA_CLAVE_DE_TEXTO),
);
const op = opcionesDeClaveDeTexto("MENUDEO");
comprobar(
  "opciones MENUDEO: «1 renglón · LG006A · $31.90» / «2 renglones · LG007A · $50.00»",
  op[0]!.etiqueta === "1 renglón · LG006A · $31.90" &&
    op[1]!.etiqueta === "2 renglones · LG007A · $50.00",
  op.map((o) => o.etiqueta).join(" | "),
);
const sinLista = opcionesDeClaveDeTexto("PLATINO");
comprobar(
  "lista sin precio → null, nunca 0",
  sinLista.every((o) => o.precio === precioTexto(o.renglones, "PLATINO")) &&
    sinLista.every((o) => o.precio !== 0),
  JSON.stringify(sinLista.map((o) => o.precio)),
);

console.log("— una sola regla de «es posición de texto» —");
comprobar(
  "mapa y textos-bordados son la misma función",
  esPosicionDeTexto === esTextoErp && posicionAdmiteTexto === esTextoErp,
);
comprobar(
  "NOMBRE Y CARGO es de texto; BORDAR LOGO PECHO no",
  esPosicionDeTexto("NOMBRE Y CARGO  LADO DERECHO") && !esPosicionDeTexto("BORDAR LOGO PECHO"),
);

console.log("— R3 / R4 · reparto —");
const r1 = repartoDeTextos([{ posicion: "A", clave: "LG006A" }]);
comprobar("1 → «1»", rutas(r1) === "1" && r1.errores.length === 0);
const r2 = repartoDeTextos([{ posicion: "A", clave: "LG007A" }]);
comprobar("2 → «12»", rutas(r2) === "12" && r2.libres === 1);
const r21 = repartoDeTextos([
  { posicion: "A", clave: "LG007A" },
  { posicion: "B", clave: "LG006A" },
]);
comprobar("2+1 → «12»+«3»", rutas(r21) === "12+3" && r21.usados === 3 && r21.errores.length === 0);
const r12 = repartoDeTextos([
  { posicion: "A", clave: "LG006A" },
  { posicion: "B", clave: "LG007A" },
]);
comprobar("1+2 → «1»+«23»", rutas(r12) === "1+23" && r12.errores.length === 0);
const r111 = repartoDeTextos([
  { posicion: "A", clave: "LG006A" },
  { posicion: "B", clave: "LG006A" },
  { posicion: "C", clave: "LG006A" },
]);
comprobar("1+1+1 → «1»+«2»+«3»", rutas(r111) === "1+2+3" && r111.errores.length === 0);
const r22 = repartoDeTextos([
  { posicion: "A", clave: "LG007A" },
  { posicion: "B", clave: "LG007A" },
]);
comprobar(
  "LG007A cuando ya hay 2 → rechazado con aviso claro",
  rutas(r22) === "12" && r22.errores[0] === "Ya van 2 de 3 renglones: sólo cabe 1 renglón más.",
  r22.errores.join(" | "),
);
comprobar(
  "clavesQueCaben con 2 usados → sólo LG006A; con 3 → ninguna; vacía → ambas",
  clavesQueCaben([{ posicion: "A", clave: "LG007A" }]).join() === "LG006A" &&
    clavesQueCaben(r21.asignaciones).length === 0 &&
    clavesQueCaben([]).join() === "LG006A,LG007A",
);
comprobar(
  "clavesQueCaben excluye la posición que se edita",
  clavesQueCaben([{ posicion: "A", clave: "LG007A" }], "A").join() === "LG006A,LG007A",
);
const sinClave = repartoDeTextos([{ posicion: "A", clave: null }]);
comprobar(
  "sin clave → error, la clave se elige primero",
  /Elige primero la clave/.test(sinClave.errores[0] ?? ""),
);

console.log("— R5 / R6 · dónde va —");
const CANDIDATAS = [
  { clave: "0806LF", descripcion: "TEXTO 1 Y TEXTO 2 FRENTE LADO IZQUIERDO ARRIBA DEL LOGO" },
  { clave: "08073U", descripcion: "TEXTO LADO IZQUIERDO ARRIBA DEL LOGO" },
  { clave: "0803O6", descripcion: " BORDAR TEXTO LADO DERECHO  A 0.5 CM ABAJO DEL LOGOTIPO" },
  { clave: "080701", descripcion: "TEXTO LADO DERECHO A 0.5CM DE SEPARACIÓN DEL LOGOTIPO" },
  { clave: "0803O5", descripcion: "TEXTO LADO IZQUIERDO ARRIBA" },
  { clave: "0806HQ", descripcion: "TEXTO 1 Y TEXTO 2 LADO IZQUIERDO" },
  { clave: "MANGA1", descripcion: "TEXTO EN MANGA DERECHA" },
  { clave: "ESP001", descripcion: "BORDAR TEXTO ESPALDA" },
  { clave: "NOUSAR", descripcion: "TEXTO LADO IZQUIERDO NO USAR" },
  { clave: "0803Y1", descripcion: "BORDAR LOGO LADO IZQUIERDO" },
];
const de1 = posicionesDeTextoPermitidas(CANDIDATAS, "LG006A").map((p) => p.clave);
comprobar(
  "LG006A: pecho, de un texto, sin NO USAR ni logotipo",
  de1.join() === "08073U,0803O6,080701,0803O5",
  de1.join(),
);
const de2 = posicionesDeTextoPermitidas(CANDIDATAS, "LG007A").map((p) => p.clave);
comprobar("LG007A: sólo «TEXTO 1 Y TEXTO 2»", de2.join() === "0806LF,0806HQ", de2.join());
comprobar(
  "texto fuera del pecho rechazado (manga, espalda)",
  /sólo va en el pecho/.test(motivoTextoNoPermitido(CANDIDATAS[6]!, "LG006A") ?? "") &&
    /sólo va en el pecho/.test(motivoTextoNoPermitido(CANDIDATAS[7]!, "LG006A") ?? ""),
);
comprobar(
  "con fila del mapa manda la fila (Manga izquierda ≠ pecho)",
  motivoTextoNoPermitido(
    { clave: "X", descripcion: "TEXTO LADO IZQUIERDO", fila: "Manga izquierda" },
    null,
  ) != null &&
    motivoTextoNoPermitido({ clave: "X", descripcion: "TEXTO", fila: "Pecho derecho" }, null) ==
      null,
);
const todas = posicionesDeTextoPermitidas(CANDIDATAS, null);
const de = (c: string) => todas.find((p) => p.clave === c)!;
comprobar(
  "ARRIBA DEL LOGO → arriba, lado izquierdo",
  de("08073U").relacionConLogo === "arriba" && de("08073U").lado === "izquierdo",
);
comprobar(
  "A 0.5 CM ABAJO DEL LOGOTIPO → abajo, 0.5 cm, derecho",
  de("0803O6").relacionConLogo === "abajo" &&
    de("0803O6").separacionCm === 0.5 &&
    de("0803O6").lado === "derecho",
);
comprobar(
  "0.5CM DE SEPARACIÓN → separacion05, 0.5 cm",
  de("080701").relacionConLogo === "separacion05" && de("080701").separacionCm === 0.5,
);
comprobar(
  "TEXTO LADO IZQUIERDO ARRIBA (sin logo) → ninguna",
  relacionConLogo("TEXTO LADO IZQUIERDO ARRIBA").relacion === "ninguna",
);

console.log("— R9 · un consecutivo por prenda —");
const hilo = HILOS_DISPONIBLES.find((h) => cveColorDelErp(h.clave) != null)!;
const cveColor = cveColorDelErp(hilo.clave)!;
const tx = (posicion: string, texto: string, clave?: "LG006A" | "LG007A", tipoLetra = "14") => ({
  posicion,
  modo: "texto",
  texto: { ...TEXTO_INICIAL, texto, hiloClave: hilo.clave, tipoLetra, ...(clave ? { clave } : {}) },
});
const junto = textosDeLaPrenda([
  tx("0806LF", "JUAN\nVENTAS", "LG007A"),
  tx("0803O6", "GERENTE", "LG006A", "17"),
]);
comprobar(
  "2+1 junta «JUAN / VENTAS / GERENTE» con la letra de cada renglón",
  junto.modo === "reparto" &&
    junto.texto.texto === "JUAN\nVENTAS\nGERENTE" &&
    junto.texto.porRenglon?.map((r) => r.tipoLetra).join() === "14,14,17",
  JSON.stringify(junto.modo === "reparto" ? junto.texto : junto),
);
const legado = textosDeLaPrenda([tx("0801PZ", "JUAN PÉREZ")]);
comprobar("un solo texto sin clave → el camino de siempre", legado.modo === "legado");
const corto = textosDeLaPrenda([tx("0806LF", "JUAN", "LG007A")]);
comprobar(
  "LG007A con un solo renglón escrito → error, no se cobra a escondidas",
  corto.modo === "reparto" &&
    corto.reparto.errores.some((e) => /sólo se escribió 1 renglón/.test(e)),
);

/* Posiciones reales de BAISTCBA6830U (posicionesDeTextoPermitidas): 0806CQ
 * «Bordar texto 1 y texto 2 lado derecho» y 0801PZ «Bordar texto lado
 * izquierdo», en el mismo pecho que el logotipo 0803Y1. */
console.log("— ENVÍO · 2+1 con un logotipo en el mismo pecho (NT y PV) —");
const reg = await registroDe(false, false, [
  { pos: "0806CQ", texto: "JUAN\nVENTAS", hiloClave: hilo.clave, tipoLetra: "14", clave: "LG007A" },
  { pos: "0801PZ", texto: "GERENTE", hiloClave: hilo.clave, tipoLetra: "14", clave: "LG006A" },
]);
const precioDe = (pos: string) =>
  reg.calculado.renglones[0]!.bordados?.find((b) => b.posicion === pos)?.precioUnitario;
comprobar(
  "el servidor cobra la clave ELEGIDA: LG007A $50.00 + LG006A $31.90",
  precioDe("0806CQ") === precioTexto(2, "MENUDEO") &&
    precioDe("0801PZ") === precioTexto(1, "MENUDEO"),
  `${precioDe("0806CQ")} / ${precioDe("0801PZ")}`,
);
const llave = llaveDeLogo(reg.solicitud.partidas[0]!.renglones[0]!.bordados[0]!);
const pv = armarPedidoPv({ registro: reg, claves: { [llave]: "LN0042" } });
const nom = pv.json.PedidoNombres;
comprobar(
  "PV · UN pvpednombre: nombre JUAN, depto VENTAS, texto3 GERENTE, con letra y color",
  nom.length === 1 &&
    nom[0]!.nombre === "JUAN" &&
    nom[0]!.depto === "VENTAS" &&
    nom[0]!.texto3 === "GERENTE" &&
    nom[0]!.cve_letrat3 === "14" &&
    nom[0]!.cve_colort3 === cveColor,
  JSON.stringify(nom),
);
comprobar(
  "PV · el pvpednombre se liga a los 3 renglones de talla (no uno por posición)",
  pv.json.PedidoNombresPartidas.length === 3,
  JSON.stringify(pv.json.PedidoNombresPartidas),
);
const kit = pv.json.Pedlogos;
const k12 = kit.filter((k) => k.ruta === "12");
const k3 = kit.filter((k) => k.ruta === "3");
comprobar(
  "PV · kit «12» LG007A en 0806CQ y kit «3» LG006A en 0801PZ, 29 piezas cada uno",
  k12.length > 0 &&
    k12.every((k) => k.logo === "LG007A" && k.cve_logotipo === "LG007A" && k.cve_posic === "CQ") &&
    k3.length > 0 &&
    k3.every((k) => k.logo === "LG006A" && k.cve_logotipo === "LG006A" && k.cve_posic === "PZ") &&
    k12.reduce((a, k) => a + k.cantidad, 0) === 29 &&
    k3.reduce((a, k) => a + k.cantidad, 0) === 29,
  JSON.stringify(kit.map((k) => [k.logo, k.cve_posic, k.ruta, k.cantidad])),
);
comprobar(
  "PV · el logotipo del mismo pecho va en su propio renglón",
  kit.some((k) => k.logo !== "LG006A" && k.logo !== "LG007A" && k.cve_posic === "Y1"),
  JSON.stringify(kit.map((k) => [k.logo, k.cve_posic])),
);
const malTexto = pv.pendientes.filter((p) => /texto|nombre|renglones/i.test(p.campo + p.motivo));
comprobar("PV · sin pendientes de texto", malTexto.length === 0, JSON.stringify(malTexto));

const nt = armarPedidoNT(reg, { [llave]: "LN0042" });
const valor = (k: string) => {
  const c = (nt.parametros as Record<string, unknown>)[k] as { valor?: unknown } | undefined;
  return String(c && typeof c === "object" && "valor" in c ? c.valor : c);
};
const pNombres = valor("pNombres");
comprobar(
  "NT · pNombres: UN <Nombre> por renglón de talla (3), no uno por posición, con JUAN / VENTAS / GERENTE",
  (pNombres.match(/<Nombre /g) ?? []).length === 3 &&
    /Nombre="JUAN"/.test(pNombres) &&
    /Departamento="VENTAS"/.test(pNombres) &&
    /Texto3="GERENTE"/.test(pNombres),
  pNombres,
);
comprobar(
  "NT · pNombresPartidas: una fila por pieza (29), un consecutivo por pieza",
  (valor("pNombresPartidas").match(/<Item /g) ?? []).length === 29 &&
    !/Consecutivo="4"/.test(valor("pNombresPartidas")),
);
const pl = JSON.stringify((nt.parametros as Record<string, unknown>)["pLogotipos"]);
comprobar(
  "NT · pLogotipos: LG007A Texto=12 en CQ y LG006A Texto=3 en PZ",
  /Clave=\\"LG007A\\"[^>]*Posicion=\\"CQ\\"[^>]*Texto=\\"12\\"/.test(pl) &&
    /Clave=\\"LG006A\\"[^>]*Posicion=\\"PZ\\"[^>]*Texto=\\"3\\"/.test(pl),
  pl.slice(0, 600),
);

console.log(fallas === 0 ? "\nReparto de textos: todas las reglas pasan." : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
