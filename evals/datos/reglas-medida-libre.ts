import {
  leerCm,
  leyendaFueraDelBastidor,
  medidasFueraDelBastidor,
  revisarMedidaLibre,
  tipoLogotipoDeTecnica,
} from "@/lib/medida-libre";
import { medidaDelCatalogo } from "@/lib/erp/medida-de-la-posicion";
import { paraLevantarDelEstudio } from "@/lib/menu-de-tamano";
import type { Eleccion, Partida, RenglonTalla } from "@/lib/calculo";

/* MEDIDA LIBRE CON LÍMITE DEL BASTIDOR (Diego, 2026-10-15) · `lib/medida-libre.ts`.
 * Clasificación: `derivarTamano` (ManualMedidasEditor.cs:1828-1899).
 * Límite: `ValidaMedidaPosicionTalla` (:2797-2869) + `ValidaMedida` (:599-683).
 * Casos reales del catálogo local (verificados por SQL en
 * `reglas-medida-de-la-posicion.ts`): polo PLCSTPCJ63, 0803A0 CH = aro 13. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const POLO = "PLCSTPCJ63";
const enPolo = (clave: string) => (t: string) => medidaDelCatalogo(clave, t, POLO);

console.log("\nLeer lo escrito");
comprobar("«12.5» → 12.5", leerCm("12.5") === 12.5);
comprobar("«12,5» → 12.5", leerCm("12,5") === 12.5);
comprobar("vacío y «abc» → null", leerCm("") === null && leerCm("abc") === null);
comprobar("cero no es medida", leerCm("0") === null);

console.log("\nClasificar (misma derivarTamano que el alta y el precio)");
comprobar("Bordado → TipoLogotipo 1", tipoLogotipoDeTecnica("Bordado") === 1);
comprobar("Parche no deriva", tipoLogotipoDeTecnica("Parche") === null);
const ch = revisarMedidaLibre(10, 6, "Bordado", ["CH"], enPolo("0803A0"));
comprobar("10 × 6 → chico (≤13)", ch.tamano === "chico", String(ch.tamano));
const md = revisarMedidaLibre(15, 10, "Bordado", [], () => null);
comprobar("15 × 10 → mediano (13.1-20)", md.tamano === "mediano", String(md.tamano));
const gd = revisarMedidaLibre(25, 10, "Bordado", [], () => null);
comprobar("25 × 10 → grande (>20)", gd.tamano === "grande", String(gd.tamano));

console.log("\nLímite de la posición × talla (estricto, sin tolerancia)");
comprobar(
  "12 × 8 en aro 13 (0803A0 CH): cabe",
  ch.cabe && revisarMedidaLibre(12, 8, "Bordado", ["CH"], enPolo("0803A0")).cabe,
);
comprobar(
  "13 × 8 en aro 13: cabe (13 > 13 es falso)",
  revisarMedidaLibre(13, 8, "Bordado", ["CH"], enPolo("0803A0")).cabe,
);
const ex = revisarMedidaLibre(13.1, 8, "Bordado", ["CH"], enPolo("0803A0"));
comprobar("13.1 × 8 en aro 13: NO cabe", !ex.cabe && ex.tallasQueExceden[0] === "CH");
comprobar(
  "dice el máximo: 13 cm de diámetro",
  ex.primera?.maximo === "13 cm de diámetro",
  ex.primera?.maximo,
);
const ley = leyendaFueraDelBastidor("Pecho izquierdo", 13.1, 8, ex);
comprobar(
  "leyenda con las palabras de Diego",
  ley.startsWith(
    "No se puede poner 8×13.1 cm en este bastidor: el máximo en pecho izquierdo talla CH es 13 cm de diámetro",
  ),
  ley,
);
comprobar(
  "alto por encima en aro solo también cuenta (lado mayor)",
  !revisarMedidaLibre(5, 14, "Bordado", ["CH"], enPolo("0803A0")).cabe,
);

console.log("\nTalla sin medida del ERP: se permite y se marca (2026-10-07)");
const xs = revisarMedidaLibre(30, 30, "Bordado", ["XS"], enPolo("0803A0"));
comprobar("0803A0 XS sin medida: cabe", xs.cabe);
comprobar("y se marca XS", xs.tallasSinMedida.includes("XS"));
const mix = revisarMedidaLibre(14, 8, "Bordado", ["XS", "CH"], enPolo("0803A0"));
comprobar(
  "una talla que no lo permite basta (CH)",
  !mix.cabe && mix.tallasQueExceden.join() === "CH",
);

console.log("\nBloqueo en el cierre y en «Para levantar»");
const EL = {
  modo: "imagen",
  logo: "LOGO1",
  arteDelCliente: false,
  tamano: "mediano",
  tipo: "Bordado",
  texto: { texto: "" },
  generado: false,
} as unknown as Eleccion;
const arte = (anchoCm: number, altoCm: number) => ({
  aro: null,
  anchoCm,
  altoCm,
  vertices: [],
  segmentos: [],
  claveTamano: "",
  confianza: 0,
  anchoPx: 0,
  altoPx: 0,
  medidaFijada: true,
  posicionAjuste: "0803A0",
});
const partida = (a: number, h: number) =>
  ({
    id: "P1",
    modelo: POLO,
    descripcion: "Polo",
    renglones: [
      {
        sku: "PLCSTPCJ6316C",
        talla: "CH",
        cantidad: 2,
        elecciones: { "0803A0": { ...EL, arte: arte(a, h) } },
      } as unknown as RenglonTalla,
    ],
  }) as unknown as Partida;
const fuera = medidasFueraDelBastidor([partida(14, 8)]);
comprobar("14 × 8 en la polo CH: bloquea", fuera.length === 1, fuera[0]?.que);
comprobar(
  "12 × 8 en la polo CH: no bloquea",
  medidasFueraDelBastidor([partida(12, 8)]).length === 0,
);
const sinFijar = partida(14, 8);
(sinFijar.renglones[0]!.elecciones["0803A0"]!.arte as { medidaFijada?: boolean }).medidaFijada =
  false;
comprobar(
  "sin medida escrita no revisa (la del ajuste ya encuadra)",
  medidasFueraDelBastidor([sinFijar]).length === 0,
);
const lv = paraLevantarDelEstudio([partida(14, 8)]);
comprobar(
  "«Para levantar» marca la medida como falta",
  lv.find((l) => l.id === "medida")?.listo === false,
);
comprobar(
  "y lista con la medida corregida",
  paraLevantarDelEstudio([partida(12, 8)]).find((l) => l.id === "medida")?.listo === true,
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
