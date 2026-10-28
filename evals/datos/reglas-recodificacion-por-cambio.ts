/* Recodificación por cambio y bloqueo de otra sucursal (Diego, 2026-10-23).
 * Regla: src/lib/erp/recodificacion-por-cambio.ts. */
import {
  cambiosDelLogo,
  conRecodificacionPorCambio,
  edicionDelLogo,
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
comprobar("por cambio sí admite medida", admiteCambioDeMedida(escalado.recodificar));

if (fallas) {
  console.log(`\n${fallas} FALLA(S)`);
  process.exit(1);
}
console.log("\nTodo en orden.");
