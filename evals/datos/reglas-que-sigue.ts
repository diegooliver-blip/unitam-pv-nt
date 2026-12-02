import { evaluarPedido, type ContextoDeReglas } from "@/lib/reglas/catalogo";
import { cuentaEnLaCampana, pasoDelPedido, queSigue } from "@/lib/alarmas/que-sigue";
import { encabezado, entrega, opciones, partidas } from "./fixture-plan-al-nt";

/* v46 · GUÍA DEL PEDIDO. «Qué sigue» dice el siguiente paso concreto y la
 * campana no arranca con alertas rojas al elegir «cliente nuevo»: lo pendiente
 * normal del paso donde va el pedido no se cuenta. Corre con
 * `npx tsx evals/datos/reglas-que-sigue.ts`. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const totales = { prendas: 0, subtotal: 0, iva: 0, total: 0 } as never;
const vacio: ContextoDeReglas = {
  encabezado: { ...encabezado, cliente: "", telefono: "", correo: "", agente: "" } as never,
  partidas: [],
  totales,
  entrega,
  firma: null,
  opciones,
  pagos: [],
  erpConectado: true,
};

/* 1 · Cliente nuevo, nada capturado: la campana en 0. */
const alInicio = evaluarPedido(vacio);
const cuentan = alInicio.filter((a) => cuentaEnLaCampana(a, pasoDelPedido([])));
comprobar(
  "cliente nuevo: el pendiente normal no cuenta en la campana",
  cuentan.length === 0,
  `${alInicio.length} alertas en el panel, ${cuentan.length} contadas`,
);
comprobar(
  "cliente nuevo: «Qué sigue» pide el nombre",
  queSigue(vacio.encabezado, [], []).frase === "Siguiente: escribe el nombre del cliente",
);

/* 2 · Ya hay prendas y el cliente quedó incompleto: eso sí cuenta. */
const conPrendas = evaluarPedido({ ...vacio, partidas });
const pasado = conPrendas.filter(
  (a) => a.regla === "cierre" && a.paso === "cliente" && a.nivel === "bloquea",
);
comprobar(
  "con prendas, lo que falta del cliente (paso ya dejado atrás) cuenta",
  pasado.length === 0 || pasado.every((a) => cuentaEnLaCampana(a, pasoDelPedido(partidas))),
);
comprobar(
  "la firma y el pago (paso por venir) no cuentan",
  conPrendas
    .filter((a) => a.regla === "cierre" && a.paso === "cerrar")
    .every((a) => !cuentaEnLaCampana(a, pasoDelPedido(partidas))),
);

/* 3 · Cliente con nombre y sin prendas: agregar prendas. */
comprobar(
  "con nombre y sin prendas: «agrega las prendas»",
  queSigue({ cliente: "RESTAURANTE" }, [], []).frase === "Siguiente: agrega las prendas del pedido",
);
/* 3b · Aún en la hoja del cliente (correo, factura): terminar el cliente, no las prendas. */
comprobar(
  "en el paso del cliente: «termina los datos del cliente»",
  queSigue({ cliente: "RESTAURANTE" }, [], [], true).frase ===
    "Siguiente: termina los datos del cliente",
);

/* 4 · Un logotipo sin lugar: lo dice con nombre y prenda. */
const p0 = partidas[0]!;
const r0 = p0.renglones[0]!;
const sinLugar = [
  {
    ...p0,
    renglones: [
      {
        ...r0,
        cantidad: 3,
        elecciones: {
          "0801Q1": {
            ...(Object.values(r0.elecciones)[0] ?? {}),
            modo: "imagen",
            logo: "IMSS",
            logoNombre: "IMSS",
            sinPosicion: true,
          },
        },
      },
    ],
  },
] as never;
const f = queSigue({ cliente: "RESTAURANTE" }, sinLugar, []).frase;
comprobar(
  "logotipo sin lugar: «ponle lugar al logotipo IMSS en …»",
  f.startsWith("Siguiente: ponle lugar al logotipo IMSS en "),
  f,
);

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
if (fallas > 0) process.exit(1);
