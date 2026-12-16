import { bordadosDeRenglon, type Partida } from "@/lib/calculo";
import { MOTIVO_SIN_AGENTE, MOTIVO_SIN_GENERAR } from "@/lib/cierre";
import {
  destinoDeAlarma,
  destinoDeAlerta,
  destinoResuelto,
  prendaSinGenerar,
  recordarSubPasoDelCierre,
  subPasoDelCierre,
  subPasoDelCierreVivo,
  tomarSubPasoAlVolver,
  volverAlCierreEn,
} from "@/lib/resolver-alarma";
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
/* Un arte que NADIE ha generado (2026-10-16): la copia de un arte ya visto la
 * resuelve el resumen solo (`copias-ya-vistas.ts`) y no manda al estudio. */
function otroArte(p: Partida): Partida {
  return {
    ...p,
    renglones: p.renglones.map((r) => ({
      ...r,
      elecciones: Object.fromEntries(
        Object.entries(r.elecciones).map(([k, e]) => [
          k,
          {
            ...e,
            logo: e.logo ? `${e.logo}#otro` : e.logo,
            texto: { ...e.texto, texto: e.texto.texto ? `${e.texto.texto} OTRO` : e.texto.texto },
          },
        ]),
      ),
    })),
  };
}
const sinVer = otroArte(conGenerado(base, "sin-ver", false));
const copiaYaVista = conGenerado(base, "copia", false);
comprobar(
  "la copia de un arte ya visto no manda al estudio (la genera el resumen)",
  prendaSinGenerar([vista, copiaYaVista]) === undefined,
);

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
/* 2026-12-16: lo estacionado («sin posición») no cuenta como bordado sin generar;
 * la barra decía «Resuelto» y regresaba sola apenas abría el estudio. */
const estacionado: Partida = {
  ...otroArte(conGenerado(base, "sin-ver", true)),
  renglones: otroArte(conGenerado(base, "sin-ver", true)).renglones.map((r) => ({
    ...r,
    elecciones: Object.fromEntries(
      Object.entries(r.elecciones).map(([k, e]) => [k, { ...e, sinPosicion: true as const }]),
    ),
  })),
};
comprobar(
  "con un logotipo esperando su posición en esa prenda NO está resuelta",
  !destinoResuelto(d, [vista, estacionado]),
);
comprobar(
  "…ni cuando la alarma trae la clave estacionada",
  !destinoResuelto(
    {
      a: "bordar",
      partida: "sin-ver",
      clave: Object.keys(estacionado.renglones[0]!.elecciones)[0]!,
    },
    [vista, estacionado],
  ),
);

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

/* 1 · LA ALARMA DE LA FIRMA (sub-paso «firma»): el mismo destino, y el
 * regreso abre el cierre en «firma», no en «pedido». */
const df = destinoDeAlarma({ paso: "firma", que: MOTIVO_SIN_GENERAR, desde: "firma" }, ps);
comprobar(
  "desde la firma, «sin generar» también lleva al estudio de ESA prenda",
  df.a === "bordar" && df.partida === "sin-ver",
);
volverAlCierreEn("firma");
comprobar("al volver, el cierre abre en la firma", tomarSubPasoAlVolver() === "firma");
comprobar("el regreso se toma una sola vez", tomarSubPasoAlVolver() === null);
recordarSubPasoDelCierre("levantar");
comprobar("el cierre recuerda su sub-paso vivo", subPasoDelCierreVivo() === "levantar");
recordarSubPasoDelCierre(null);
comprobar(
  "cada paso del cierre tiene su sub-paso",
  subPasoDelCierre("firma") === "firma" &&
    subPasoDelCierre("cobro") === "levantar" &&
    subPasoDelCierre("pedido") === "pedido",
);

/* 2 · LA CAMPANA va por la misma ruta, al paso exacto. */
const alerta = (
  id: string,
  paso: "cliente" | "prendas" | "bordado" | "cerrar",
  que = "x",
  porque = "y",
) => ({
  id,
  paso,
  que,
  porque,
});
const ab = destinoDeAlerta(alerta("cierre.firma", "cerrar", "Firma", MOTIVO_SIN_GENERAR), ps);
comprobar(
  "campana · «sin generar» lleva al estudio de ESA prenda",
  ab.a === "bordar" && ab.partida === "sin-ver",
  JSON.stringify(ab),
);
comprobar(
  "campana · quién atiende → bloque de cliente",
  destinoDeAlerta(alerta("cierre.agente", "cliente", "Agente", MOTIVO_SIN_AGENTE), ps).a ===
    "cliente",
);
const ap = destinoDeAlerta(alerta("linea.p1.talla.0", "prendas"), ps);
comprobar("campana · un problema de línea → Prendas", ap.a === "armar" && ap.bloque === "prendas");
const abd = destinoDeAlerta(alerta("x", "bordado"), [vista]);
comprobar(
  "campana · bordado sin prenda pendiente → el estudio en general",
  abd.a === "armar" && abd.bloque === "bordado",
);
const ac = destinoDeAlerta(alerta("cierre.cobro", "cerrar"), ps);
comprobar("campana · el cobro → su sub-paso del cierre", ac.a === "cierre" && ac.paso === "cobro");
const af = destinoDeAlerta(alerta("cierre.firma", "cerrar", "Firma", "Falta la firma."), [vista]);
comprobar("campana · la firma → sub-paso firma", af.a === "cierre" && af.paso === "firma");
const ao = destinoDeAlerta(alerta("cierre.precio", "cerrar"), ps);
comprobar("campana · otro punto del cierre → pedido", ao.a === "cierre" && ao.paso === "pedido");

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
if (fallas > 0) process.exit(1);
