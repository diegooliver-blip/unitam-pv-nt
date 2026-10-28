import { calcularTotales, costoCintasDe, type Partida } from "@/lib/calculo";
import { cargosDeDigitalizacion } from "@/lib/digitalizacion";
import { presentacionDeCobro, sumarLineas } from "@/lib/presentacion-de-cobro";
import { cuadraElResumen, hojaDelPedido } from "@/lib/hoja-del-pedido";
import { PRENDAS } from "@/lib/catalogo-oficial";
import {
  choqueDePosicion,
  cintaPorSku,
  cintasParaModelo,
  claseDelModelo,
  MODELOS_SIN_CINTA,
  problemasDeCintas,
} from "@/lib/cintas";

/* CINTAS REFLEJANTES: cobro sin duplicar y reglas del ERP (2026-10-28).
 *  1. El caso de la revisión adversarial: OVISMLCA6810C ×3 con CR1A1BE0 en
 *     MENUDEO = 21.55 × 3 = 64.65, UNA vez (antes 129.30: la nota la sumaba
 *     en su renglón y otra vez en «Otros cargos (cintas y servicios)»).
 *  2. `cuadraElResumen` detecta el doble cobro.
 *  3. Una clave que no es de la clase CINTAS no se cobra (nota = calculo.ts).
 *  4. Reglas puras de pantalla y servidor (`problemasDeCintas`):
 *     UscPedidosEdit.cs:914-916, PedidoItem.cs:883-896, SKU repetido,
 *     elegibilidad de la prenda (inferida). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const OPC = {
  surtirParcial: false,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};

const OVEROL = "OVISMLCA6810C";
const prenda = PRENDAS.find((p) => p.sku === OVEROL);

function partida(cintas: { sku: string }[], precio = 500): Partida {
  return {
    id: "p1",
    grupo: "p1",
    modelo: OVEROL,
    descripcion: prenda?.descripcion ?? "OVEROL",
    color: "",
    genero: "",
    material: "",
    mangaBase: "",
    lista: "MENUDEO",
    mc: false,
    express: false,
    costoCintas: 0,
    cintas,
    renglones: [
      {
        sku: `${OVEROL}32`,
        talla: "32",
        cantidad: 3,
        precio,
        manga: "Original",
        recorte: false,
        elecciones: {},
      },
    ],
  } as unknown as Partida;
}

function cobro(partidas: Partida[]) {
  const totales = calcularTotales(partidas, OPC, "PRUEBAS");
  const nota = presentacionDeCobro({
    partidas,
    opciones: OPC,
    totales,
    digitalizaciones: cargosDeDigitalizacion(partidas),
  });
  const hoja = hojaDelPedido(partidas, nota);
  return { totales, nota, hoja };
}

/* 1 · El caso exacto, al centavo. */
comprobar("OVISMLCA6810C está en el catálogo oficial", !!prenda);
comprobar(
  "CR1A1BE0 es una cinta de la clase CINTAS",
  cintaPorSku("CR1A1BE0")?.articulo.clase === "CINTAS",
);
{
  const ps = [partida([{ sku: "CR1A1BE0" }])];
  const { totales, nota, hoja } = cobro(ps);
  comprobar(
    "costoCintasDe = 64.65",
    costoCintasDe(ps[0]!) === 64.65,
    String(costoCintasDe(ps[0]!)),
  );
  comprobar("subtotal = 1500 + 64.65", totales.subtotal === 1564.65, String(totales.subtotal));
  comprobar(
    "la nota lleva la cinta en su renglón: 21.55 × 3 = 64.65",
    nota.prendas[0]?.cintas?.[0]?.importe === 64.65 &&
      nota.prendas[0]?.cintas?.[0]?.unitario === 21.55,
  );
  comprobar(
    "sin «Otros cargos (cintas y servicios)»",
    nota.otros.length === 0,
    JSON.stringify(nota.otros),
  );
  comprobar(
    "la nota suma exactamente el subtotal del servidor",
    sumarLineas(nota.prendas, nota.digitalizaciones) === totales.subtotal,
  );
  comprobar(
    "la hoja: total de cintas 64.65 (no 129.30)",
    hoja.resumen.cintas.importe === 64.65 && hoja.resumen.cintas.piezas === 3,
    String(hoja.resumen.cintas.importe),
  );
  comprobar("cuadraElResumen", cuadraElResumen(hoja.resumen));

  /* 2 · El doble cobro de antes NO cuadra. */
  const doble = {
    ...hoja.resumen,
    otros: [{ texto: "Otros cargos (cintas y servicios)", importe: 64.65 }],
  };
  comprobar("cuadraElResumen detecta la cinta cobrada dos veces", !cuadraElResumen(doble));
}

/* 3 · Una clave que no es cinta no se cobra en la nota ni en el motor. */
{
  const ps = [partida([{ sku: `${OVEROL}32` }])];
  const { totales, nota } = cobro(ps);
  comprobar("clave ajena a CINTAS: motor en 0", costoCintasDe(ps[0]!) === 0);
  comprobar(
    "clave ajena a CINTAS: nota en 0 y cuadra",
    (nota.prendas[0]?.cintas?.[0]?.importe ?? 0) === 0 &&
      sumarLineas(nota.prendas, nota.digitalizaciones) === totales.subtotal &&
      nota.otros.length === 0,
  );
}

/* 4 · Reglas puras (pantalla y servidor). */
comprobar(
  "Edición México en MODELOS_SIN_CINTA (UscPedidosEdit.cs:914-916)",
  MODELOS_SIN_CINTA.includes("CACGPULD0301C"),
);
comprobar(
  "Edición México rechaza cualquier cinta",
  problemasDeCintas("CACGPULD0301C", "", [{ sku: "CR1A1BE0" }]).length === 1,
);
comprobar("el overol es PT_OVEROL", claseDelModelo(OVEROL) === "PT_OVEROL");
const delOverol = cintasParaModelo(OVEROL, prenda?.descripcion ?? "");
comprobar("al overol se le ofrecen cintas", delOverol.length > 0, String(delOverol.length));
comprobar(
  "al overol NO se le ofrecen cintas de bata («BAJO BATA ESPALDA»)",
  !delOverol.some((c) => /\bBATA\b/.test(c.posicion)),
);
comprobar(
  "el servidor rechaza CR1A1BE0 en el overol (no aplica)",
  problemasDeCintas(OVEROL, prenda?.descripcion ?? "", [{ sku: "CR1A1BE0" }]).some((m) =>
    /no aplica/.test(m),
  ),
);
const una = delOverol[0];
if (una) {
  comprobar(
    "una cinta del overol pasa",
    problemasDeCintas(OVEROL, prenda?.descripcion ?? "", [{ sku: una.sku }]).length === 0,
  );
  comprobar(
    "SKU repetido se rechaza",
    problemasDeCintas(OVEROL, prenda?.descripcion ?? "", [{ sku: una.sku }, { sku: una.sku }]).some(
      (m) => /repetida/.test(m),
    ),
  );
  const misma = delOverol.find((c) => c.sku !== una.sku && c.posicion === una.posicion);
  if (misma)
    comprobar(
      "dos cintas en la misma posición: «Ya existe una cinta en la posición» (PedidoItem.cs:883-896)",
      choqueDePosicion([{ sku: una.sku }], misma.sku)?.startsWith("Ya existe una cinta") === true &&
        problemasDeCintas(OVEROL, prenda?.descripcion ?? "", [{ sku: una.sku }, { sku: misma.sku }])
          .length === 1,
    );
}
comprobar(
  "una clave que no es cinta se rechaza",
  problemasDeCintas(OVEROL, "", [{ sku: "NOEXISTE" }]).some((m) => /no es una cinta/.test(m)),
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo bien.");
process.exit(fallas ? 1 : 0);
