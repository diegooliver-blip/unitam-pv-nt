import { claveLogotipo, precioBordado } from "@/lib/bordado";
import { ELECCION_INICIAL, precioDeUnBordado, type Eleccion } from "@/lib/calculo";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import { entradaDesdeEleccion } from "@/lib/alta-nt/armar";
import { EsquemaBordado } from "@/server/pedidos/contrato";
import { bordadosDelRenglon } from "@/server/pedidos/calcular";
import type { RenglonTalla } from "@/lib/calculo";

/* EL ESCALÓN COBRADO SALE DE LA MEDIDA CON LA REGLA DEL NT (Diego, 2026-11-04;
 * reemplaza la del 16-oct, «se clasifica por las tarjetas de la posición»).
 *
 * Regla: `CalculaTamanoLogotipo`, ManualMedidasEditor.cs:1828-1899
 * (conocimiento/logotipo/00-REPORTE.md §A.7): sobre max(ancho, alto); bordado
 * ≤ 13 Chico, ≤ 20 Mediano, > 20 Grande. La tarjeta tocada (`e.tamano`) sólo
 * fija la medida sugerida. Casos de la bitácora de entrenamiento: logos de 9 cm
 * cobrados Mediano (PB457/464/465) → Chico; espalda de overol a 11 cm (PB490)
 * → Chico. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  if (!ok) fallas++;
  console.log(`${ok ? "ok   " : "FALLA"} ${que}${detalle ? ` — ${detalle}` : ""}`);
}

const conMedida = (
  tamano: Eleccion["tamano"],
  anchoCm: number | null,
  altoCm: number | null,
  extra: Partial<Eleccion> = {},
): Eleccion => ({
  ...ELECCION_INICIAL,
  modo: "imagen",
  logo: "L1",
  logoNombre: "LOGO",
  tipo: "Bordado",
  tamano,
  arte: {
    aro: null,
    anchoCm,
    altoCm,
    vertices: [],
    segmentos: [],
    claveTamano: "",
    confianza: 0,
    anchoPx: 0,
    altoPx: 0,
    posicionAjuste: "X",
  },
  ...extra,
});

console.log("La regla del NT sobre la medida (lado mayor)");
comprobar(
  "PB457: 9 cm con tarjeta Mediano se cobra Chico",
  escalonCobrado(conMedida("mediano", 9, 6)) === "chico",
);
comprobar(
  "PB490: overol 11 cm con tarjeta Grande se cobra Chico",
  escalonCobrado(conMedida("grande", 11, 8)) === "chico",
);
comprobar("13 exactos es Chico", escalonCobrado(conMedida("grande", 13, 4)) === "chico");
comprobar("13.1 ya es Mediano", escalonCobrado(conMedida("chico", 4, 13.1)) === "mediano");
comprobar("20 exactos sigue Mediano", escalonCobrado(conMedida("chico", 20, 15)) === "mediano");
comprobar("20.1 es Grande", escalonCobrado(conMedida("chico", 20.1, 15)) === "grande");
comprobar("manda el lado mayor (alto)", escalonCobrado(conMedida("chico", 5, 22)) === "grande");

console.log("\nCuándo la medida NO decide (se queda la tarjeta)");
comprobar("sin medida: la tarjeta", escalonCobrado(conMedida("mediano", null, null)) === "mediano");
comprobar(
  "sin arte: la tarjeta",
  escalonCobrado({ ...conMedida("grande", 1, 1), arte: undefined }) === "grande",
);
comprobar(
  "texto: no tiene tamaño",
  escalonCobrado(conMedida("grande", 5, 5, { modo: "texto" })) === "grande",
);
comprobar(
  "gorra: su tamaño es la posición, no se toca",
  escalonCobrado(conMedida("mediano", 5, 5, { tipo: "Gorra" })) === "mediano",
);
comprobar(
  "parche: se elige a mano",
  escalonCobrado(conMedida("grande", 5, 5, { tipo: "Parche" })) === "grande",
);

console.log("\nEl cobro, el kit y el alta leen el mismo escalón");
const e9 = conMedida("mediano", 9, 6);
comprobar(
  "precio del bordado = precio Chico",
  precioDeUnBordado(e9, "X", "MENUDEO") === precioBordado("Bordado", "chico", "MENUDEO"),
  `${precioDeUnBordado(e9, "X", "MENUDEO")} vs ${precioBordado("Bordado", "chico", "MENUDEO")}`,
);
const renglon = { talla: "M", cantidad: 1, elecciones: { X: e9 } } as unknown as RenglonTalla;
const kit = bordadosDelRenglon(renglon, "MENUDEO")[0];
comprobar(
  "SKU del kit (pvPedKitLog) = artículo Chico",
  kit?.sku === claveLogotipo("Bordado", "chico"),
  `${kit?.sku} vs ${claveLogotipo("Bordado", "chico")}`,
);
const alta = entradaDesdeEleccion(e9, { tipo: 1 } as never);
comprobar(
  "alta al NT: tamanoCobrado = chico",
  alta.tamanoCobrado === "chico",
  String(alta.tamanoCobrado),
);

console.log("\nEl servidor recibe la medida (los montos los calcula él)");
comprobar(
  "el contrato acepta medidaCm",
  EsquemaBordado.shape.medidaCm.safeParse({ anchoCm: 9, altoCm: 6 }).success,
);
comprobar(
  "y rechaza una medida en cero",
  !EsquemaBordado.shape.medidaCm.safeParse({ anchoCm: 0, altoCm: 6 }).success,
);

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
