import { ELECCION_INICIAL, type Eleccion, type Opciones, type Partida } from "@/lib/calculo";
import { planDeTransacciones } from "@/lib/erp/transacciones-del-pedido";
import { planComoJson, textoJsonDelPlan } from "@/lib/erp/plan-json";

/* EL PLAN AL NT SIEMPRE ES JSON (Diego, 2026-10-06 — DEFINIDO-POR-DIEGO).
 *
 * «Simular envío al punto de venta» pinta y copia `textoJsonDelPlan`. Esta
 * prueba fija que ese texto es JSON válido, que trae TODAS las variables de
 * cada SP del plan (no un resumen) con sus valores tal cual, y que lo interno
 * (origen, evidencia) no viaja. Sale 1 si algo falla. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const nuevo: Eleccion = {
  ...ELECCION_INICIAL,
  logo: "arte-cliente-1",
  logoNombre: "Logo nuevo de ejemplo",
  arteDelCliente: true,
  tipo: "Bordado",
  tamano: "mediano",
  descripcion: "EJEMPLO LOGO NUEVO",
  generado: true,
};
const partida: Partida = {
  id: "p1",
  grupo: "",
  modelo: "CAMISA0000001",
  descripcion: "Camisa de ejemplo",
  color: "",
  lista: "MENUDEO",
  express: false,
  renglones: [
    {
      sku: "CAMISA0000001",
      talla: "M",
      cantidad: 2,
      precio: 300,
      manga: "Original",
      recorte: false,
      elecciones: { PECHO_IZQ: nuevo },
    },
  ],
} as Partida;
const opciones: Opciones = {
  surtirParcial: false,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};
const encabezado = {
  cliente: "CLIENTE DE EJEMPLO",
  clienteClave: "C-EJEMPLO",
  registrado: true,
  ordenCompra: "",
  correo: "",
  telefono: "",
  sucursal: "NORTE",
};

const plan = planDeTransacciones({ encabezado, partidas: [partida], opciones });
const texto = textoJsonDelPlan(plan);

let leido: unknown = null;
try {
  leido = JSON.parse(texto);
} catch (e) {
  comprobar("el texto es JSON válido", false, String(e));
}
comprobar("el texto es JSON válido", leido !== null);
comprobar("ida y vuelta sin pérdida", JSON.stringify(leido) === JSON.stringify(planComoJson(plan)));

const j = planComoJson(plan);
comprobar("una transacción por paso del plan", j.transacciones.length === plan.pasos.length);
comprobar(
  "orden 1..n",
  j.transacciones.every((t, i) => t.orden === i + 1),
);
comprobar(
  "cada SP lleva TODAS sus variables con su valor tal cual",
  plan.pasos.every((p, i) => {
    const t = j.transacciones[i]!;
    const llaves = Object.keys(p.parametros);
    return (
      t.sp === p.sp &&
      llaves.length === Object.keys(t.parametros).length &&
      llaves.every((k) => JSON.stringify(t.parametros[k]) === JSON.stringify(p.parametros[k]))
    );
  }),
);
comprobar(
  "lo interno (origen, evidencia) no viaja",
  !/"origen"|"evidencia"|"dependeDe"/.test(texto),
);
comprobar(
  "los pendientes se declaran",
  Array.isArray(j.pendientes) && j.pendientes.length === plan.pendientes.length,
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
