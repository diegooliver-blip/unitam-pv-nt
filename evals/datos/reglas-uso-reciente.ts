import { PRENDAS } from "@/lib/catalogo-oficial";
import { POSICIONES, clavePosicion } from "@/lib/ajuste-logo";
import {
  META_USO_RECIENTE,
  MODELOS_MAS_VENDIDOS,
  usosRecientesDePosicion,
} from "@/lib/erp/uso-reciente";
import datos from "../../datos-reales/derivados/uso-reciente-6m.json";

/* Uso reciente 6 meses: formas del contrato y que todo lo que trae exista en el
 *   catálogo. npm run datos:probar:uso-reciente */
let fallas = 0;
const comprobar = (nombre: string, ok: boolean, detalle = "") => {
  if (!ok) fallas++;
  console.log(`${ok ? "ok  " : "FALLA"} ${nombre}${detalle ? ` · ${detalle}` : ""}`);
};

const m = META_USO_RECIENTE;
comprobar(
  "_meta trae las seis llaves",
  ["fuente", "desde", "hasta", "generado", "pendiente", "motivo"].every((k) => k in m),
);
const usos = Object.entries(datos.usosDePosicion as Record<string, number>);
if (m.pendiente) {
  comprobar("pendiente sin valores", MODELOS_MAS_VENDIDOS.length === 0 && usos.length === 0);
  comprobar("pendiente → usos null", usosRecientesDePosicion("0803A0") === null);
} else {
  comprobar(
    "fuente REAL con tablas",
    /^REAL:/.test(m.fuente) && /pvpedmod/.test(m.fuente) && /pvPedKitLog/.test(m.fuente),
  );
  comprobar(
    "ventana con fechas",
    [m.desde, m.hasta, m.generado].every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x ?? "")),
  );
  const skus = new Set(PRENDAS.map((p) => p.sku));
  const fueraCat = MODELOS_MAS_VENDIDOS.filter(
    (x) => x.modelo.length !== 13 || !skus.has(x.modelo),
  );
  comprobar(
    "todo modelo es SKU de 13 del catálogo",
    fueraCat.length === 0,
    fueraCat
      .slice(0, 3)
      .map((x) => x.modelo)
      .join(),
  );
  comprobar(
    "ranking en orden y sin repetidos",
    MODELOS_MAS_VENDIDOS.every((x, i, a) => i === 0 || a[i - 1].piezas >= x.piezas) &&
      new Set(MODELOS_MAS_VENDIDOS.map((x) => x.modelo)).size === MODELOS_MAS_VENDIDOS.length,
  );
  const claves = new Set(POSICIONES.map(clavePosicion));
  const malas = usos.filter(([k, n]) => !claves.has(k) || !Number.isInteger(n) || n <= 0);
  comprobar(
    "toda clave de posición existe en el catálogo",
    malas.length === 0,
    malas.slice(0, 3).join(),
  );
  comprobar("clave ausente → 0, no null", usosRecientesDePosicion("ZZZZZZ") === 0);
  const [k, n] = usos[0];
  comprobar(
    "usosRecientesDePosicion lee el archivo",
    usosRecientesDePosicion(k) === n,
    `${k}=${n}`,
  );
}
if (fallas) {
  console.error(`${fallas} falla(s)`);
  process.exit(1);
}
console.log("Todo en orden.");
