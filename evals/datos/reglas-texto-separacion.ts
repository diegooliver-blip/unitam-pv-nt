/* D3 · lado y separación del texto respecto a su logotipo (2026-11-23).
 * src/lib/texto-separacion.ts: la clave ERP no cambia; Bordados lo lee en la
 * observación del pedido (pvpedobserv en el PV, pObservaciones en el NT).
 *   npx tsx evals/datos/reglas-texto-separacion.ts
 * Datos SINTÉTICOS: ningún cliente real. */
import { HILOS_DISPONIBLES, cveColorDelErp } from "@/lib/catalogo-hilos";
import {
  fraseDeSeparacion,
  respectoAlLogo,
  separacionValida,
  textosLegibles,
} from "@/lib/texto-separacion";
import { armarPedidoPv } from "@/lib/erp/pedido-pv/armar";
import { armarPedidoNT, llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import { registroDe } from "./fixture-pedido-pv";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("— Rango y frases —");
comprobar(
  "separación: tope 0.5–10 y paso 0.5",
  [
    separacionValida(0),
    separacionValida(0.74),
    separacionValida(5),
    separacionValida(12),
  ].join() === "0.5,0.5,5,10",
);
comprobar("«Texto 1 y 2»", textosLegibles([1, 2]) === "Texto 1 y 2");
comprobar(
  "frase «Texto 1 y 2 arriba del logotipo, a 5 cm»",
  fraseDeSeparacion({ lado: "arriba", separacionCm: 5 }, [1, 2]) ===
    "Texto 1 y 2 arriba del logotipo, a 5 cm",
);
comprobar(
  "sin lado ni separación no hay frase",
  fraseDeSeparacion({}, [1]) === null && respectoAlLogo({}) === null,
);
comprobar(
  "etiqueta «abajo del logotipo · 0.5 cm»",
  respectoAlLogo({ lado: "abajo", separacionCm: 0.5 }) === "abajo del logotipo · 0.5 cm",
);

console.log("— Envío: viaja como observación, la clave no cambia —");
const hilo = HILOS_DISPONIBLES.find((h) => cveColorDelErp(h.clave) != null)!;
const reg = await registroDe(false, false, [
  {
    pos: "0806CQ",
    texto: "JUAN\nVENTAS",
    hiloClave: hilo.clave,
    tipoLetra: "14",
    clave: "LG007A",
    lado: "arriba",
    separacionCm: 5,
  },
  { pos: "0801PZ", texto: "GERENTE", hiloClave: hilo.clave, tipoLetra: "14", clave: "LG006A" },
]);
const llave = llaveDeLogo(reg.solicitud.partidas[0]!.renglones[0]!.bordados[0]!);
const pv = armarPedidoPv({ registro: reg, claves: { [llave]: "LN0042" } });
const obs = pv.json.PedidoObserv.observaciones ?? "";
const linea = /Bordados \S+ 0806CQ: Texto 1 y 2 arriba del logotipo, a 5 cm/;
comprobar("PV · pvpedobserv lleva «Texto 1 y 2 arriba del logotipo, a 5 cm»", linea.test(obs), obs);
comprobar(
  "PV · una sola vez aunque el texto viva en 3 tallas",
  (obs.match(/0806CQ: Texto/g) ?? []).length === 1,
);
comprobar("PV · el texto sin lado (0801PZ) no agrega observación", !/0801PZ: Texto/.test(obs));
comprobar(
  "PV · la clave ERP no cambia: kit «12» LG007A en CQ",
  pv.json.Pedlogos.some((k) => k.ruta === "12" && k.logo === "LG007A" && k.cve_posic === "CQ"),
);
const nt = armarPedidoNT(reg, { [llave]: "LN0042" });
const pObs = String(
  ((nt.parametros as Record<string, unknown>)["pObservaciones"] as { valor?: unknown } | undefined)
    ?.valor ?? "",
);
comprobar("NT · pObservaciones lleva la misma frase", linea.test(pObs), pObs);
comprobar("cabe en observaciones (≤ 2000)", obs.length <= 2000 && pObs.length <= 2000);

const sinLado = await registroDe(false, false, [
  { pos: "0801PZ", texto: "GERENTE", hiloClave: hilo.clave, tipoLetra: "14", clave: "LG006A" },
]);
const pv2 = armarPedidoPv({
  registro: sinLado,
  claves: { [llaveDeLogo(sinLado.solicitud.partidas[0]!.renglones[0]!.bordados[0]!)]: "LN0042" },
});
comprobar(
  "sin lado elegido el pedido no cambia (sin «Bordados …»)",
  !/Bordados /.test(pv2.json.PedidoObserv.observaciones ?? ""),
);

console.log(
  fallas === 0 ? "\nSeparación del texto: todas las reglas pasan." : `\n${fallas} FALLA(S)`,
);
process.exit(fallas === 0 ? 0 : 1);
