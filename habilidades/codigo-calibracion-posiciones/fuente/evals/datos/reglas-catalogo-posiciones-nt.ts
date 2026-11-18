/* CATÁLOGO DE POSICIONES = EL DEL NT (plan de calibración v2 §3.3, ola 3).
 *  I1  sólo se dibujan/ofrecen claves que pasan el filtro del NT
 *      (Estatus vivo 1, existe en pvcatloxlin, sin «NO USAR», ≠ «.»).
 *  I11 toda clave de texto de blusa con uso aparece en el menú de TEXTO de
 *      su fila: 080607 en «Pecho derecho» de Blusa Casual (tipo 1, Id 11).
 *  I12 toda etiqueta de posición vigente es pvcatloxlin.descr.
 *  Corre: npx tsx evals/datos/reglas-catalogo-posiciones-nt.ts */
import catalogo from "../../datos-reales/derivados/erp-catalogo-posiciones-nt.json";
import { POSICIONES, clavePosicion } from "../../src/lib/ajuste-logo";
import {
  delTipoDeBordado,
  esPosicionDeTexto,
  esPrendaSinBolsa,
  motivoSinPosiciones,
  MOTIVO_SIN_TIPO_EN_EL_ERP,
  posicionesDelMapa,
  vaSobreLaBolsa,
} from "../../src/lib/mapa-de-posiciones";
import porPrenda from "../../datos-reales/derivados/erp-posiciones-por-prenda.json";
import { PRENDAS } from "../../src/lib/catalogo-oficial";
import { medidaDudosa, MEDIDAS_DUDOSAS } from "../../src/lib/erp/medidas-dudosas.generado";

let fallas = 0;
const comprobar = (que: string, cond: unknown) => {
  if (!cond) fallas++;
  console.log(`${cond ? "  ok  " : " FALLA"} ${que}`);
};

const cat = new Map((catalogo.filas as [number, number, string | null][]).map((r) => [r[0], r]));

// I1
const conFiltro = POSICIONES.filter((p) => p.filtroNt);
comprobar("la matriz trae el motivo del filtro del NT (filtroNt)", conFiltro.length > 0);
const malas = POSICIONES.filter((p) => {
  const r = cat.get(p.idPosicionPrenda!);
  const pasa = r && r[1] === 1 && r[2] != null && !/NO USAR/i.test(r[2]) && r[2].trim() !== ".";
  return Boolean(pasa) === Boolean(p.filtroNt);
});
comprobar(
  `I1: filtroNt coincide con el ERP vivo en todas (${malas.length} discrepan)`,
  malas.length === 0,
);
const muestra = [...new Set(POSICIONES.flatMap((p) => p.genericos))].slice(0, 400);
const dibujadas = new Set(
  muestra.flatMap((g) =>
    posicionesDelMapa(`${g}XXX`).flatMap((f) => [
      f.clave,
      ...(f.grupos ?? []).flatMap((x) => x.especificas.map((e) => e.clave)),
    ]),
  ),
);
const vetadas = new Set(
  POSICIONES.filter((p) => p.filtroNt)
    .map(clavePosicion)
    .filter((k) => !POSICIONES.some((q) => clavePosicion(q) === k && !q.filtroNt)),
);
const filtradas = [...dibujadas].filter((k) => vetadas.has(k));
comprobar(
  `I1: ninguna clave vetada por el NT llega al mapa (${filtradas.join(",")})`,
  filtradas.length === 0,
);

// I12
const etiquetaMala = POSICIONES.filter((p) => {
  const r = cat.get(p.idPosicionPrenda!);
  return !p.filtroNt && r && r[2] != null && p.descripcion !== r[2];
});
comprobar(
  `I12: etiqueta = pvcatloxlin.descr (${etiquetaMala.length} distintas)`,
  etiquetaMala.length === 0,
);
comprobar(
  "I12: ninguna posición vigente con etiqueta «SM», vacía o «.»",
  !POSICIONES.some((p) => !p.filtroNt && ["SM", "", "."].includes(p.descripcion.trim())),
);

// I11
const id11 = POSICIONES.find((p) => p.idPosicionPrenda === 11);
comprobar("Id 11 (080607, Blusa Casual) recuperado del ERP vivo y vigente", id11 && !id11.filtroNt);
const blusa = id11?.genericos[0] ?? "";
const filas = posicionesDelMapa(`${blusa}XXX`);
const textoPechoDer = filas
  .filter((f) => /PECHO DER/i.test(f.nombre))
  .flatMap((f) => [f.clave, ...(f.grupos ?? []).flatMap((x) => x.especificas.map((e) => e.clave))]);
comprobar(
  `I11: 080607 está en la fila «Pecho derecho» de ${blusa} (${textoPechoDer.join(",")})`,
  textoPechoDer.includes("080607"),
);
comprobar(
  "I11: 080607 va al menú de TEXTO, no al de logotipo",
  id11 &&
    esPosicionDeTexto(id11.descripcion) &&
    delTipoDeBordado([id11], "texto").length === 1 &&
    delTipoDeBordado([id11], "imagen").length === 0,
);
comprobar(
  "NT :226: NOM y CARGO también salen del menú de logotipo",
  esPosicionDeTexto("NOMBRE Y CARGO  LADO DERECHO") && !esPosicionDeTexto("BORDAR LOGO PECHO"),
);

// S/BOL
comprobar(
  "S/BOL y SIN BOLSA marcan prenda sin bolsa",
  esPrendaSinBolsa("BLUSA S/BOL ML") &&
    esPrendaSinBolsa("CAMISA SIN BOLSA") &&
    !esPrendaSinBolsa("CAMISA ML"),
);
comprobar(
  "sin bolsa: se oculta lo que va SOBRE la bolsa, no lo que la usa de referencia",
  vaSobreLaBolsa("BORDAR LOGO EN LA BOLSA") &&
    vaSobreLaBolsa("LOGOTIPO SELLANDO LA BOLSA") &&
    !vaSobreLaBolsa("BORDAR LOGO ARRIBA DE LA BOLSA"),
);

// Hueco declarado: prenda del catálogo sin posiciones ⇒ motivo, y «sin tipo»
// sólo si de verdad el ERP vivo no la liga en pvuTiposPrendaDetalle.
const conTipoEnElErp = new Set(
  (porPrenda.tiposPrenda as { skusPadre: string[] }[]).flatMap((t) => t.skusPadre),
);
const sinPosiciones = (PRENDAS as readonly { sku: string }[]).filter(
  (p) => posicionesDelMapa(p.sku).length === 0,
);
const sinMotivo = sinPosiciones.filter((p) => !motivoSinPosiciones(p.sku));
comprobar(
  `toda prenda sin posiciones dice por qué (${sinPosiciones.length} sin posiciones, ${sinMotivo.length} sin motivo: ${sinMotivo.map((p) => p.sku).join(",")})`,
  sinMotivo.length === 0,
);
const sinTipoMal = sinPosiciones.filter(
  (p) =>
    (motivoSinPosiciones(p.sku) === MOTIVO_SIN_TIPO_EN_EL_ERP) ===
    conTipoEnElErp.has(p.sku.slice(0, 10).toUpperCase()),
);
comprobar(
  `«sin tipo en el ERP» cuadra con pvuTiposPrendaDetalle vivo (${sinTipoMal.map((p) => p.sku).join(",")})`,
  sinTipoMal.length === 0,
);
comprobar(
  "BLCSMMCA2284D: hueco declarado «sin tipo en el ERP», no se le inventan posiciones",
  posicionesDelMapa("BLCSMMCA2284D").length === 0 &&
    motivoSinPosiciones("BLCSMMCA2284D") === MOTIVO_SIN_TIPO_EN_EL_ERP,
);
comprobar(
  "una prenda con posiciones no trae motivo",
  motivoSinPosiciones(`${id11?.genericos[0] ?? ""}XXX`) === null,
);

// Medidas dudosas
comprobar("10 medidas dudosas de bordado declaradas", MEDIDAS_DUDOSAS.length === 10);
const d = medidaDudosa(3898, "0S");
comprobar(
  "3898 0S: ERP 270, moda 27 (se dibuja la moda, se valida con el ERP)",
  d?.erp[0] === 270 && d.moda[0] === 27,
);

if (fallas) {
  console.error(`\ncatálogo de posiciones NT: ${fallas} falla(s)`);
  process.exit(1);
}
console.log("\ncatálogo de posiciones NT: todo en orden");
