import type { Partida } from "@/lib/calculo";
import { sinRecibidaDelCliente } from "@/lib/borrador";
import {
  abrirEnLogotipo,
  PASOS_DE_PERSONALIZAR,
  tomarAbrirEnLogotipo,
} from "@/lib/resolver-alarma";
import { partida } from "./fixture-pedido-pv";

/* «PERSONALIZAR ESTA PRENDA» ELIGE EL PASO + «EDITAR LOGOTIPO» (Diego,
 * 2026-11-13). Fija: los tres pasos en orden, la marca de un solo uso que abre
 * el estudio en 4.1 y que la foto original del cliente se pueda soltar del
 * borrador cuando no cabe (sin tocar nada más). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

comprobar(
  "tres pasos: Logotipo, Estudio de bordado, Revisar y confirmar",
  PASOS_DE_PERSONALIZAR.map((p) => p.titulo).join("|") ===
    "Logotipo|Estudio de bordado|Revisar y confirmar",
);

abrirEnLogotipo("p1");
comprobar("otra prenda no toma la marca", !tomarAbrirEnLogotipo("p2"));
comprobar("la prenda marcada abre en Logotipo", tomarAbrirEnLogotipo("p1"));
comprobar("la marca es de un solo uso", !tomarAbrirEnLogotipo("p1"));

const base = partida(true);
const r0 = base.renglones[0]!;
const conFoto: Partida = {
  ...base,
  renglones: [
    {
      ...r0,
      elecciones: {
        X: {
          ...(Object.values(r0.elecciones)[0] ?? ({} as never)),
          logoNombre: "data:image/png;base64,ARTE",
          arte: {
            aro: null,
            anchoCm: 8,
            altoCm: 6,
            vertices: [],
            segmentos: [],
            claveTamano: "",
            confianza: 1,
            anchoPx: 1,
            altoPx: 1,
            recibidaDelCliente: "data:image/png;base64,FOTO",
          },
        },
      },
    },
  ],
};
const sin = sinRecibidaDelCliente([conFoto])[0]!.renglones[0]!.elecciones.X!;
comprobar("sin la foto original al no caber", sin.arte?.recibidaDelCliente === undefined);
comprobar(
  "el resto del arte se queda",
  sin.logoNombre === "data:image/png;base64,ARTE" && sin.arte?.anchoCm === 8,
);
comprobar(
  "no toca el pedido vivo",
  conFoto.renglones[0]!.elecciones.X!.arte?.recibidaDelCliente === "data:image/png;base64,FOTO",
);

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
if (fallas > 0) process.exit(1);
