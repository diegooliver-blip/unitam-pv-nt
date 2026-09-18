import contrato from "@/../datos-reales/negocio/arte-logotipo-erp.json";

/* El contrato del FORMATO DEL ARTE de logotipo, contra lo que de verdad se
 * bajó y se midió del blob de producción (datos-reales/negocio/arte-logotipo-erp.json).
 *
 * Esto no prueba código de src/ — esta pieza no lo toca a propósito. Prueba que
 * el CONTRATO sea coherente y utilizable: que declare PNG (no JPEG), que la
 * tolerancia de recorte que exigimos a nuestro propio pipeline sea 0 o 1 px, que
 * el tope de resolución que declaramos cubra de verdad el máximo que se
 * observó, y que los percentiles no se contradigan entre sí. Si alguien edita
 * el JSON a mano y rompe alguna de estas invariantes, esto tiene que fallar
 * antes que el pipeline confíe en un número mentiroso.
 *
 *   npm run datos:probar:arte-logotipo
 */

let fallas = 0;
function comprobar(que: string, cierto: boolean, detalle = "") {
  console.log(`${cierto ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!cierto) fallas += 1;
}

type Percentiles = {
  min: number;
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  max: number;
  promedio: number;
};

function monotona(p: Percentiles): boolean {
  return (
    p.min <= p.p10 &&
    p.p10 <= p.p25 &&
    p.p25 <= p.p50 &&
    p.p50 <= p.p75 &&
    p.p75 <= p.p90 &&
    p.p90 <= p.max
  );
}

const tamanos = contrato.tamanos as {
  nombre: string;
  valor: number;
  unidad: string;
  estado: string;
  fuente: string;
}[];
const porNombre = (nombre: string) => tamanos.find((t) => t.nombre === nombre);

console.log("\n— El contrato es REAL y tiene procedencia —");

comprobar("el estado declarado es REAL", contrato.estado === "REAL");
comprobar(
  "trae fecha de medición",
  typeof contrato.fecha === "string" && contrato.fecha.length > 0,
);
comprobar(
  "trae origen (de dónde salió el dato)",
  typeof contrato.origen === "string" && contrato.origen.length > 20,
);
comprobar(
  "la muestra medida cumple el mínimo pedido (120 logotipos reales)",
  contrato.metodologia.medidosConExito >= 120,
  `medidos=${contrato.metodologia.medidosConExito}`,
);
comprobar(
  "no hubo fallas de descarga/decodificación silenciosas sin declarar",
  typeof contrato.metodologia.fallas === "number",
);
comprobar(
  "el universo declarado (5085) es mayor que la muestra, nunca al revés",
  contrato.metodologia.universoTotal >= contrato.metodologia.medidosConExito,
);

console.log("\n— El formato declarado es el que de verdad se vio —");

comprobar(
  "el formato declarado es PNG, no JPEG",
  contrato.formato.tipoPngConfirmado.includes("PNG") &&
    !contrato.formato.tipoPngConfirmado.includes("JPEG"),
  contrato.formato.tipoPngConfirmado,
);
comprobar(
  "declara canal alfa (truecolor + alfa), no un PNG opaco cualquiera",
  /alfa/i.test(contrato.formato.tipoPngConfirmado),
);

console.log("\n— Dimensiones: percentiles coherentes y tope de resolución que sí cubre lo real —");

comprobar(
  "ancho: percentiles no se contradicen (min ≤ … ≤ max)",
  monotona(contrato.dimensiones.ancho as Percentiles),
);
comprobar(
  "alto: percentiles no se contradicen",
  monotona(contrato.dimensiones.alto as Percentiles),
);
comprobar(
  "proporción ancho/alto: percentiles no se contradicen",
  monotona(contrato.dimensiones.proporcionAnchoAlto as Percentiles),
);

const resolucionMax = porNombre("resolucion_maxima_cubierta_px");
comprobar("existe un tope de resolución declarado en tamanos[]", resolucionMax !== undefined);
if (resolucionMax) {
  comprobar(
    "el tope de resolución cubre el ancho máximo observado",
    resolucionMax.valor >= contrato.dimensiones.ancho.max,
    `tope=${resolucionMax.valor} max_ancho=${contrato.dimensiones.ancho.max}`,
  );
  comprobar(
    "el tope de resolución cubre el alto máximo observado",
    resolucionMax.valor >= contrato.dimensiones.alto.max,
    `tope=${resolucionMax.valor} max_alto=${contrato.dimensiones.alto.max}`,
  );
  comprobar(
    "el tope de resolución NO es el límite viejo de 350 px del manual de medidas",
    resolucionMax.valor > 350,
  );
}

console.log("\n— Transparencia y margen: la tolerancia normativa es 0 o 1 px —");

comprobar(
  "transparencia: percentiles no se contradicen",
  monotona(contrato.transparencia.pctTransparente as Percentiles),
);
comprobar(
  "la inmensa mayoría del corpus real trae transparencia de verdad",
  contrato.transparencia.conTransparenciaReal.porcentaje > 90,
);

const margenTolerado = porNombre("margen_tolerado_px");
comprobar("existe una tolerancia normativa de margen en tamanos[]", margenTolerado !== undefined);
if (margenTolerado) {
  comprobar(
    "la tolerancia normativa de margen es 0 o 1 px, no un valor inventado",
    margenTolerado.valor === 0 || margenTolerado.valor === 1,
    `valor=${margenTolerado.valor}`,
  );
}
comprobar(
  "margen combinado: percentiles no se contradicen",
  monotona(contrato.margen.combinado as Percentiles),
);
comprobar(
  "la mayoría del corpus (>50%) sí cumple recorte al pixel exacto",
  contrato.margen.recortadoAlPixel.porcentaje > 50,
);
comprobar(
  "las anomalías de lienzo grande están declaradas como minoría, no como la norma",
  contrato.margen.anomaliasLienzoGrande.porcentaje < 50,
);
comprobar(
  "recortadoAlPixel + anomalíasLienzoGrande no exceden el total medido (no se cuenta doble)",
  contrato.margen.recortadoAlPixel.cantidad + contrato.margen.anomaliasLienzoGrande.cantidad <=
    contrato.metodologia.medidosConExito,
);

console.log("\n— Colores: es textura de puntada, no arte de una sola tinta —");

comprobar(
  "colores: percentiles no se contradicen",
  monotona(contrato.colores.numColores as Percentiles),
);
comprobar(
  "incluso el mínimo observado tiene más de un puñado de colores (no es vector plano)",
  contrato.colores.numColores.min > 10,
);

console.log("\n— El hallazgo del lienzo de 350 px queda resuelto con cita, no a ojo —");

const hallazgo = contrato.hallazgoLienzoVsFormato;
comprobar(
  "el hallazgo trae un veredicto explícito",
  typeof hallazgo.veredicto === "string" && hallazgo.veredicto.length > 0,
);
comprobar(
  "cita el archivo:línea del límite de 350 px (UscManualMedidas.cs:202)",
  hallazgo.evidenciaDeQueLos350PxSiSePersistenEnALGUNArchivo.includes("UscManualMedidas.cs:202"),
);
comprobar(
  "cita el archivo del segundo formato subido a la nube (SubeImagenEditor.cs)",
  hallazgo.evidenciaDeQueElBlobEsOtroArchivo.includes("SubeImagenEditor.cs"),
);
comprobar(
  "la conclusión dice explícitamente que son dos archivos distintos",
  /dos archivos distintos|dos pipelines distintos/i.test(hallazgo.veredicto),
);
comprobar(
  "queda declarado un pendiente explícito de esta conclusión (es inferencia, no prueba directa)",
  typeof hallazgo.pendienteExplicito === "string" && hallazgo.pendienteExplicito.length > 0,
);

console.log("\n— Honestidad del contrato: huecos declarados, no rellenados —");

comprobar(
  "hay al menos un pendiente explícito (ningún contrato de este proyecto queda 100% cerrado a la primera)",
  Array.isArray(contrato.pendientes) && contrato.pendientes.length > 0,
);
comprobar(
  "toda entrada de tamanos[] marcada REAL trae su fuente (regla dura del validador de datos)",
  tamanos.every(
    (t) => t.estado !== "REAL" || (typeof t.fuente === "string" && t.fuente.length > 0),
  ),
);
comprobar(
  "no se guardó ningún RFC (formato real de 12-13 caracteres) en el contrato",
  !JSON.stringify(contrato).match(/\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}\b/),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
