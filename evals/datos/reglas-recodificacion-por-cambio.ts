/* Recodificación por cambio y bloqueo de otra sucursal (Diego, 2026-10-23).
 * Regla: src/lib/erp/recodificacion-por-cambio.ts. */
import {
  cambiosDelLogo,
  conRecodificacionPorCambio,
  edicionDelLogo,
  medidaCongelada,
  numeroDeLaTarjeta,
} from "../../src/lib/erp/recodificacion-por-cambio";
import { cargosDeRecodificacion, textoDelCargo } from "../../src/lib/erp/recodificacion";
import { admiteCambioDeMedida } from "../../src/lib/erp/logotipos-por-sucursal";
import type { Eleccion } from "../../src/lib/calculo";

let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas++;
}

const base = {
  modo: "imagen",
  logo: "LN123",
  logoNombre: "IMSS",
  arteDelCliente: false,
  tamano: "mediano",
  tipo: "Bordado",
  origenDeLaClave: { tipo: "Bordado", tamano: "mediano" },
  texto: { texto: "" },
  generado: false,
} as unknown as Eleccion;

comprobar("sin cambios no es recodificación", !conRecodificacionPorCambio(base, false).recodificar);
const escalado = conRecodificacionPorCambio({ ...base, tamano: "grande" }, false);
comprobar("otro tamaño = nueva recodificación", !!escalado.recodificar?.porCambio?.escala);
comprobar("nace en esta sucursal (PRUEBAS)", escalado.recodificar?.deSucursal === "PRUEBAS");
const fijada = conRecodificacionPorCambio(
  { ...base, arte: { medidaFijada: true } as Eleccion["arte"] },
  false,
);
comprobar("medida escrita a mano = escala", !!fijada.recodificar?.porCambio?.escala);
/* «Comprar otra vez» (PB 10626): la sugerida la pone el sistema, no es cambio. */
const sugerida = conRecodificacionPorCambio(
  { ...base, arte: { medidaFijada: true, medidaSugerida: true } as Eleccion["arte"] },
  false,
);
comprobar("medida sugerida por el sistema NO es recodificación", !sugerida.recodificar);
const hilos = {
  ...base,
  mapaHilos: { areas: [{ origen: "manual" }], confirmado: true, catalogoDemo: true },
} as unknown as Eleccion;
comprobar("hilo manual = cambio de hilos", cambiosDelLogo(hilos).hilos);
comprobar(
  "hilo sugerido no es cambio",
  !cambiosDelLogo({
    ...base,
    mapaHilos: { areas: [{ origen: "sugerido" }], confirmado: true, catalogoDemo: true },
  } as unknown as Eleccion).hilos,
);
comprobar(
  "deshacer el cambio quita la recodificación",
  !conRecodificacionPorCambio({ ...escalado, tamano: "mediano" }, false).recodificar,
);
comprobar(
  "cambio de técnica no se marca (lo cobra D2)",
  !conRecodificacionPorCambio({ ...base, tipo: "Impreso", tamano: "grande" }, true).recodificar,
);
comprobar(
  "arte del cliente nunca es recodificación por cambio",
  !conRecodificacionPorCambio({ ...base, arteDelCliente: true, tamano: "grande" }, false)
    .recodificar,
);
const cargos = cargosDeRecodificacion([escalado, escalado]);
comprobar("un cargo por logotipo, LG012A", cargos.length === 1 && cargos[0]!.sku === "LG012A");
comprobar("texto dice «Nueva recodificación»", textoDelCargo(cargos[0]!).startsWith("Nueva"));

const otra = {
  ...base,
  recodificar: { deSucursal: "EJERCITO", cveLogo: "LE9" },
} as Eleccion;
const ed = edicionDelLogo(otra);
comprobar("otra sucursal: tamaño e hilos bloqueados", !ed.tamano && !ed.hilos);
comprobar("con explicación de digitalización nueva", /digitalización nueva/.test(ed.motivo ?? ""));
comprobar(
  "otra sucursal no se vuelve recodificación por cambio",
  conRecodificacionPorCambio({ ...otra, tamano: "grande" }, false).recodificar === otra.recodificar,
);
comprobar("misma sucursal: editable", edicionDelLogo(base).tamano);
comprobar(
  "otra sucursal: la técnica sí se cambia (DEFINIDO 2026-10-23: sólo tamaño e hilos)",
  ed.tecnica,
);

/* «Comprar otra vez» (Diego, 2026-11-12): recodificación con la medida de la
 * compra; tamaño, medida y técnica fijos, hilos sí. */
const copia = {
  ...base,
  arte: { anchoCm: 9, altoCm: 6.5, medidaFijada: true, medidaSugerida: false },
  recodificar: {
    deSucursal: "PRUEBAS",
    cveLogo: "LN123",
    impreso: false,
    deCompra: { serie: "PB", folio: 10626 },
  },
} as unknown as Eleccion;
const edC = edicionDelLogo(copia);
comprobar("compra anterior: tamaño bloqueado", !edC.tamano);
comprobar("compra anterior: técnica bloqueada", !edC.tecnica);
comprobar("compra anterior: hilos editables", edC.hilos);
comprobar(
  "compra anterior: motivo dice compra, clave y medida",
  /PB-10626/.test(edC.motivo ?? "") &&
    /LN123/.test(edC.motivo ?? "") &&
    /9\.0 × 6\.5 cm/.test(edC.motivo ?? ""),
);
comprobar(
  "compra anterior sin medida: pendiente, no inventada",
  /pendiente/.test(
    edicionDelLogo({ ...copia, arte: undefined } as unknown as Eleccion).motivo ?? "",
  ),
);
comprobar(
  "compra anterior con hilos a mano no se vuelve «por cambio»",
  conRecodificacionPorCambio(
    {
      ...copia,
      tamano: "grande",
      mapaHilos: { areas: [{ origen: "manual" }], confirmado: true, catalogoDemo: true },
    } as unknown as Eleccion,
    false,
  ).recodificar === copia.recodificar,
);
comprobar("compra anterior no se confunde con otra sucursal", edC.hilos && !ed.hilos);
comprobar(
  "compra anterior: sin cargo de recodificación (sólo fija la medida)",
  cargosDeRecodificacion([copia, copia]).length === 0,
);
comprobar("compra anterior no admite cambio de medida", !admiteCambioDeMedida(copia.recodificar));
const edP = edicionDelLogo(escalado);
comprobar("por cambio no bloquea", edP.tamano && edP.tecnica && edP.hilos);
comprobar("por cambio sí admite medida", admiteCambioDeMedida(escalado.recodificar));

/* Medida congelada (Diego, 2026-11-14): LN14787B de NORTE ya medido 8.4×2.5 no
 * se re-sugiere al pasarlo a la espalda; sin medida aún, sí se lee una vez. */
const deNorte = {
  ...base,
  tamano: "chico",
  recodificar: { cveLogo: "LN14787B", deSucursal: "NORTE", impreso: false },
  arte: { anchoCm: 8.4, altoCm: 2.5, medidaFijada: true, medidaSugerida: true },
} as unknown as Eleccion;
comprobar("otra sucursal con medida: congelada", medidaCongelada(deNorte));
comprobar(
  "otra sucursal sin medida todavía: no congelada (se lee una vez)",
  !medidaCongelada({ ...deNorte, arte: undefined }),
);
comprobar(
  "compra anterior con medida: congelada",
  medidaCongelada({ ...copia, arte: deNorte.arte }),
);
comprobar("por cambio: nunca congelada", !medidaCongelada({ ...escalado, arte: deNorte.arte }));

/* La tarjeta del escalón con medida congelada (2026-11-14): «Chico 18.3 cm»
 * junto a un logotipo de 8.5 × 2.6 que no cambia era falso. Dice la congelada
 * en la seleccionada y ningún número en las demás. */
const congeladaEspalda = {
  ...deNorte,
  arte: { anchoCm: 8.5, altoCm: 2.6, medidaFijada: true },
} as unknown as Eleccion;
comprobar(
  "congelada: la tarjeta seleccionada dice 8.5 × 2.6, no 18.3",
  numeroDeLaTarjeta(congeladaEspalda, "chico", "18.3 cm") === "8.5 × 2.6 cm",
);
comprobar(
  "congelada: las otras tarjetas sin número",
  numeroDeLaTarjeta(congeladaEspalda, "mediano", "22 cm") === null &&
    numeroDeLaTarjeta(congeladaEspalda, "grande", "28 cm") === null,
);
comprobar(
  "compra anterior congelada: igual",
  numeroDeLaTarjeta(
    { ...copia, tamano: "chico", arte: congeladaEspalda.arte },
    "chico",
    "18.3 cm",
  ) === "8.5 × 2.6 cm",
);
comprobar(
  "sin congelar: el número del escalón",
  numeroDeLaTarjeta(escalado, "chico", "18.3 cm") === "18.3 cm",
);
if (fallas) {
  console.log(`\n${fallas} FALLA(S)`);
  process.exit(1);
}
console.log("\nTodo en orden.");
