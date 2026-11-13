import {
  ELECCION_INICIAL,
  calcularTotales,
  partidasConBordado,
  serviciosDe,
  type Eleccion,
  type Partida,
} from "@/lib/calculo";
import {
  cargosDeDigitalizacion,
  conOrigenDeLaClave,
  digitalizacionesDe,
} from "@/lib/digitalizacion";
import { CLAVE_ARTE_DEL_CLIENTE } from "@/lib/logos-norte-url";
import { llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import { presentacionDeCobro } from "@/lib/presentacion-de-cobro";

/* v40 · El motor de cobro de digitalización, regla por regla.
 *
 * Las reglas son las de datos-reales/negocio/reglas-digitalizacion.json:
 *   D1 logo nuevo cobra · D2 cambio de técnica cobra (H1, H2) ·
 *   D3 cambio de tamaño de una clave del catálogo avisa sin monto ·
 *   D4 técnica sin artículo de digitalización avisa «por cotizar».
 * Unidad: logotipo + técnica + tamaño, una vez por pedido. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

let n = 0;
function partida(elecciones: Record<string, Eleccion>, tallas = ["0M"]): Partida {
  n += 1;
  return {
    id: `p${n}`,
    grupo: `p${n}`,
    modelo: "PLCSTPCJ6316C",
    descripcion: `PRENDA ${n}`,
    color: "",
    genero: "",
    material: "",
    mangaBase: "",
    lista: "MENUDEO",
    mc: false,
    express: false,
    costoCintas: 0,
    renglones: tallas.map((t) => ({
      sku: `SKU-${n}-${t}`,
      talla: t,
      cantidad: 2,
      precio: 100,
      manga: "",
      recorte: false,
      elecciones,
    })),
  } as unknown as Partida;
}

/** Una clave del catálogo elegida con una técnica y luego, quizá, cambiada:
 *  pasa por `conOrigenDeLaClave` como lo hace `setEleccion`. */
function delCatalogo(
  logo: string,
  tipoAlElegir: string,
  tipo = tipoAlElegir,
  tamano: Eleccion["tamano"] = "chico",
): Eleccion {
  const elegida = conOrigenDeLaClave(undefined, {
    ...ELECCION_INICIAL,
    modo: "imagen",
    logo,
    logoNombre: logo,
    arteDelCliente: false,
    tipo: tipoAlElegir,
    tamano,
  });
  return conOrigenDeLaClave(elegida, { ...elegida, tipo });
}
function arte(dataUrl: string, tipo = "Bordado", tamano: Eleccion["tamano"] = "chico"): Eleccion {
  return conOrigenDeLaClave(undefined, {
    ...ELECCION_INICIAL,
    modo: "imagen",
    logo: CLAVE_ARTE_DEL_CLIENTE,
    logoNombre: dataUrl,
    arteDelCliente: true,
    tipo,
    tamano,
  });
}

console.log("\nD1 · logo nuevo");
{
  const c = cargosDeDigitalizacion([partida({ U4: arte("data:A") })]);
  comprobar(
    "un arte del cliente genera una digitalización",
    c.length === 1 && c[0]!.regla === "D1",
  );
  comprobar(
    "con monto de la lista oficial (LG012A, $137.93)",
    c[0]!.monto === 137.93 && c[0]!.sku === "LG012A",
  );
  comprobar("motivo legible", /Logotipo nuevo/.test(c[0]!.motivo));
}

console.log("\nH1 · cambio de técnica de bordado");
{
  const c = cargosDeDigitalizacion([
    partida({ U4: delCatalogo("LN25336", "Bordado", "Bordado dry action") }),
  ]);
  comprobar(
    "Bordado → Bordado dry action cobra",
    c.length === 1 && c[0]!.regla === "D2" && c[0]!.estado === "cobro",
  );
  comprobar(
    "motivo dice de qué a qué",
    c[0]!.motivo === "Cambio de técnica: Bordado → Bordado dry action",
    c[0]!.motivo,
  );
  comprobar("lleva la clave del logotipo", c[0]!.logo === "LN25336");
}

console.log("\nH2 · bordado → estampado");
{
  const c = cargosDeDigitalizacion([partida({ U4: delCatalogo("LN25336", "Bordado", "Impreso") })]);
  comprobar("cobra", c.length === 1 && c[0]!.estado === "cobro");
  comprobar(
    "con el artículo de IMPRESO (LG013A)",
    c[0]!.sku === "LG013A" && c[0]!.monto === 137.93,
  );
}

console.log("\nSin cambio no hay cobro");
{
  const c = cargosDeDigitalizacion([partida({ U4: delCatalogo("LN25336", "Bordado") })]);
  comprobar("una clave del catálogo en su técnica no cobra", c.length === 0);
  const revertido = conOrigenDeLaClave(delCatalogo("LN25336", "Bordado", "Impreso"), {
    ...delCatalogo("LN25336", "Bordado", "Impreso"),
    tipo: "Bordado",
  });
  comprobar(
    "revertir la técnica retira el cargo",
    cargosDeDigitalizacion([partida({ U4: revertido })]).length === 0,
  );
}

console.log("\nDeduplicación · logotipo + técnica + tamaño, una vez por pedido");
{
  const cinco = Array.from({ length: 5 }, () =>
    partida({ U4: delCatalogo("LN25336", "Bordado", "Impreso") }, ["CH", "0M", "0L", "XL"]),
  );
  const c = digitalizacionesDe(cinco);
  comprobar(
    "5 prendas × 4 tallas con el mismo logo y técnica nueva = 1 cargo",
    c.length === 1,
    `${c.length}`,
  );
  comprobar("dice en cuántas prendas aplica", c[0]!.donde.length === 5, `${c[0]!.donde.length}`);
  const dos = digitalizacionesDe([
    partida({ U4: arte("data:A", "Bordado") }),
    partida({ U4: arte("data:A", "Impreso") }),
  ]);
  comprobar("el mismo arte en otra técnica es OTRA digitalización", dos.length === 2);
  const tam = digitalizacionesDe([
    partida({ U4: arte("data:A", "Bordado", "chico") }),
    partida({ U4: arte("data:A", "Bordado", "mediano") }),
  ]);
  comprobar("el mismo arte en otro tamaño es OTRA digitalización", tam.length === 2);
  const artes = digitalizacionesDe([partida({ U4: arte("data:A"), NX: arte("data:B") })]);
  comprobar("dos artes distintos del cliente son DOS (antes se juntaban)", artes.length === 2);
}

console.log("\nD3 · cambio de tamaño de una clave del catálogo");
{
  const e = delCatalogo("LN25336", "Bordado");
  const grande = conOrigenDeLaClave(e, { ...e, tamano: "grande" });
  const c = cargosDeDigitalizacion([partida({ U4: grande })]);
  comprobar(
    "se avisa por confirmar, sin monto",
    c.length === 1 && c[0]!.estado === "por-confirmar" && c[0]!.monto === null,
  );
  comprobar("no suma al total", digitalizacionesDe([partida({ U4: grande })]).length === 0);
}

console.log("\nD4 · técnica sin artículo de digitalización");
{
  const c = cargosDeDigitalizacion([partida({ U4: arte("data:A", "Vinil") })]);
  comprobar(
    "vinil: por cotizar, sin monto",
    c[0]!.estado === "por-cotizar" && c[0]!.monto === null,
  );
  comprobar("y no se cobra", serviciosDe([partida({ U4: arte("data:A", "Vinil") })]).length === 0);
}

console.log("\nEl total suma solo lo que cobra");
{
  const ps = [
    partida({ U4: delCatalogo("LN25336", "Bordado", "Impreso"), NX: arte("data:B", "Vinil") }),
  ];
  const conCargo = calcularTotales(ps, { incluirLogo: true } as never, "PRUEBAS").cargos;
  const sinCargo = calcularTotales(
    [partida({ U4: delCatalogo("LN25336", "Bordado"), NX: arte("data:B", "Vinil") })],
    { incluirLogo: true } as never,
    "PRUEBAS",
  ).cargos;
  comprobar(
    "la diferencia es exactamente una digitalización ($137.93)",
    Math.abs(conCargo - sinCargo - 137.93) < 0.01,
    `${conCargo} vs ${sinCargo}`,
  );
  /* «Quitar el bordado» (incluirLogo en false): el logo no se borda, así que
   * su digitalización tampoco se cobra (hallazgo de auditoría, 2026-11-12). */
  const apagado = calcularTotales(ps, { incluirLogo: false } as never, "PRUEBAS").cargos;
  comprobar(
    "con el bordado apagado no se cobra la digitalización",
    Math.abs(apagado) < 0.01 && serviciosDe(partidasConBordado(ps, false)).length === 0,
    `${apagado}`,
  );
  comprobar("con el bordado prendido las partidas no cambian", partidasConBordado(ps, true) === ps);
  /* La NOTA (hoja del cierre, desglose, comprobante, PDF) usa las mismas
   * partidas que el total: con el bordado apagado no enseña la digitalización
   * ni le pone «Otros cargos» negativos a la diferencia (revisión, 2026-11-13). */
  const opcionesApagado = { incluirLogo: false };
  const nota = presentacionDeCobro({
    partidas: ps,
    opciones: opcionesApagado,
    totales: calcularTotales(ps, opcionesApagado as never, "PRUEBAS"),
    digitalizaciones: cargosDeDigitalizacion(partidasConBordado(ps, false)),
  });
  comprobar(
    "con el bordado apagado la nota no enseña digitalización ni otros cargos",
    nota.digitalizaciones.length === 0 && nota.otros.length === 0,
    `${nota.digitalizaciones.length} digitalizaciones, otros ${JSON.stringify(nota.otros)}`,
  );
}

console.log("\nLa clave del origen se reinicia al cambiar de logotipo");
{
  const e = delCatalogo("LN25336", "Bordado", "Impreso");
  const otro = conOrigenDeLaClave(e, { ...e, logo: "LN99999", logoNombre: "LN99999" });
  comprobar(
    "otra clave toma como origen su técnica actual",
    otro.origenDeLaClave?.tipo === "Impreso",
  );
  const aArte = conOrigenDeLaClave(e, { ...e, logo: CLAVE_ARTE_DEL_CLIENTE, arteDelCliente: true });
  comprobar("el arte del cliente no lleva origen", aArte.origenDeLaClave === undefined);
}

console.log("\nLa clave cuenta el tamaño COBRADO (la medida), no la tarjeta (2026-11-04)");
{
  /* El mismo arte con su medida real: el escalón sale de `escalonCobrado`
   * (≤13 Chico, ≤20 Mediano, >20 Grande), igual que el precio y el alta. */
  const medido = (tamano: Eleccion["tamano"], anchoCm: number, altoCm: number): Eleccion => ({
    ...arte("data:A", "Bordado", tamano),
    arte: { anchoCm, altoCm } as Eleccion["arte"],
  });
  const c1 = medido("mediano", 9, 6);
  const c2 = medido("mediano", 25, 20);
  const casoC = [partida({ U4: c1, NX: c2 })];
  const digC = digitalizacionesDe(casoC);
  const montoC = serviciosDe(casoC).reduce((t, x) => t + x.monto, 0);
  comprobar(
    "C · tarjeta Mediano/Mediano a 9 y 25 cm → 2 digitalizaciones ($275.86)",
    digC.length === 2 && Math.abs(montoC - 275.86) < 0.01,
    `${digC.length} · $${montoC.toFixed(2)}`,
  );
  comprobar(
    "C · el alta y el kit ven dos llaves (dos ref_logo)",
    llaveDeLogo(c1) !== llaveDeLogo(c2),
  );
  const d1 = medido("chico", 9, 6);
  const d2 = medido("grande", 9, 6);
  const digD = digitalizacionesDe([partida({ U4: d1, NX: d2 })]);
  comprobar(
    "D · tarjetas Chico/Grande, las dos a 9 cm → 1 digitalización",
    digD.length === 1,
    `${digD.length}`,
  );
  comprobar("D · una sola llave (un ref_logo)", llaveDeLogo(d1) === llaveDeLogo(d2));
  comprobar(
    "la llave del servidor (`medidaCm`) es la misma que la de la tablet (`arte`)",
    llaveDeLogo({ ...c1, arte: undefined, medidaCm: { anchoCm: 9, altoCm: 6 } }) ===
      llaveDeLogo(c1),
  );
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nDigitalización v40: todas pasan.");
process.exit(fallas ? 1 : 0);
