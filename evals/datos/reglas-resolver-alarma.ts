import { bordadosDeRenglon, type Partida } from "@/lib/calculo";
import { MOTIVO_SIN_AGENTE, MOTIVO_SIN_GENERAR } from "@/lib/cierre";
import { destinoDeAlarma, destinoResuelto, prendaSinGenerar } from "@/lib/resolver-alarma";
import { partida } from "./fixture-pedido-pv";

/* LA ALARMA LLEVA A RESOLVER Y REGRESA (Diego, 2026-10-15 noche,
 * `src/lib/resolver-alarma.ts`). «Bordado sin generar» lleva al estudio de ESA
 * prenda; al generarse, el destino queda resuelto y la ruta vuelve al resumen. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

function conGenerado(p: Partida, id: string, generado: boolean): Partida {
  return {
    ...p,
    id,
    grupo: id,
    renglones: p.renglones.map((r) => ({
      ...r,
      elecciones: Object.fromEntries(
        Object.entries(r.elecciones).map(([k, e]) => [k, { ...e, generado }]),
      ),
    })),
  };
}

const base = partida(false);
comprobar(
  "el fixture trae al menos un bordado",
  base.renglones.some((r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0),
);
const vista = conGenerado(base, "vista", true);
const sinVer = conGenerado(base, "sin-ver", false);

const ps = [vista, sinVer];
comprobar("la prenda sin generar es la que no se ha visto", prendaSinGenerar(ps)?.id === "sin-ver");

const d = destinoDeAlarma({ paso: "firma", que: MOTIVO_SIN_GENERAR }, ps);
comprobar(
  "«bordado sin generar» lleva al estudio de ESA prenda",
  d.a === "bordar" && d.partida === "sin-ver",
  JSON.stringify(d),
);
comprobar("antes de generar no está resuelta", !destinoResuelto(d, ps));
comprobar(
  "al generar esa prenda queda resuelta",
  destinoResuelto(d, [vista, conGenerado(base, "sin-ver", true)]),
);
comprobar("si la prenda se quita también queda resuelta", destinoResuelto(d, [vista]));

comprobar(
  "falta quién atiende → bloque de cliente",
  destinoDeAlarma({ paso: "cliente", que: MOTIVO_SIN_AGENTE }, ps).a === "cliente",
);
const c = destinoDeAlarma({ paso: "cobro", que: "Falta cobrar el anticipo." }, ps);
comprobar("lo del cobro se resuelve en el mismo cierre", c.a === "cierre" && c.paso === "cobro");
comprobar("un destino de cierre nunca se da por resuelto solo", !destinoResuelto(c, ps));
comprobar(
  "sin prenda sin generar, la alarma no inventa destino de bordado",
  destinoDeAlarma({ paso: "firma", que: MOTIVO_SIN_GENERAR }, [vista]).a === "cierre",
);

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
if (fallas > 0) process.exit(1);
