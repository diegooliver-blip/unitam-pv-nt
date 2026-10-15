import type { Partida } from "@/lib/calculo";
import {
  contextoDe,
  estadoDeConfirmacion,
  huellaDeTelas,
  logosQuePidenTela,
  telasQueNoValen,
} from "@/lib/erp/confirmacion-de-telas";
import { telasPermitidas } from "@/lib/erp/telas-de-muestra";
import { bloqueosConPaso, motivoDeTelas, revisarCierre } from "@/lib/cierre";
import { encabezado, entrega, nuevo, partidas } from "./fixture-plan-al-nt";

/* 2026-10-14 · UN SOLO «CONFIRMAR TELA DE MUESTRA», y sin él no se levanta (D5).
 * La confirmación lleva la huella de lo confirmado: si cambia un logotipo o su
 * tela, se cae sola. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const conTela = (ps: Partida[], tela: { cve_tipotela: string; art: string } | undefined) =>
  ps.map((p) => ({
    ...p,
    renglones: p.renglones.map((r) => ({
      ...r,
      elecciones: Object.fromEntries(
        Object.entries(r.elecciones).map(([k, e]) => [
          k,
          e.arteDelCliente ? { ...e, arte: { ...(e.arte ?? {}), telaMuestra: tela } } : e,
        ]),
      ),
    })),
  })) as unknown as Partida[];

const logos = logosQuePidenTela(partidas);
comprobar("el pedido de ejemplo tiene 1 logotipo nuevo que pide tela", logos.length === 1);

const valida = telasPermitidas(1, contextoDe(partidas[0]!, nuevo))[0]!;
const tela = { cve_tipotela: valida.clave, art: valida.art };
const conLaTela = conTela(partidas, tela);
const sinLaTela = conTela(partidas, undefined);

comprobar(
  "sin tela guardada: el logotipo cuenta como sin tela válida",
  telasQueNoValen(sinLaTela).length === 1,
);
comprobar("con una tela permitida: ninguna fuera", telasQueNoValen(conLaTela).length === 0);

comprobar(
  "sin confirmación: por confirmar",
  estadoDeConfirmacion(conLaTela, undefined).tipo === "por-confirmar",
);
const confirmacion = {
  quien: "JBARRIOS",
  en: "2026-10-14T12:40:00.000Z",
  huella: huellaDeTelas(conLaTela),
};
const ok = estadoDeConfirmacion(conLaTela, confirmacion);
comprobar("confirmada con su huella", ok.tipo === "confirmada");

const otra = telasPermitidas(1, contextoDe(partidas[0]!, nuevo)).find(
  (t) => t.clave !== valida.clave || t.art !== valida.art,
)!;
const cambio = estadoDeConfirmacion(
  conTela(partidas, { cve_tipotela: otra.clave, art: otra.art }),
  confirmacion,
);
comprobar(
  "cambiar la tela después de confirmar la invalida",
  cambio.tipo === "por-confirmar" && cambio.vencida === true,
);

comprobar(
  "la huella con propuestas = la huella después de guardarlas",
  huellaDeTelas(sinLaTela, { [logos[0]!.l.llave]: tela }) === huellaDeTelas(conLaTela),
);

const totales = { subtotal: 0, iva: 0, total: 0 } as never;
const punto = (enc: typeof encabezado & { confirmacionTelas?: typeof confirmacion }) =>
  revisarCierre(enc as never, conLaTela, totales, entrega, "firma", true).find(
    (p) => p.id === "telas",
  );
comprobar("el cierre frena sin confirmación (D5)", punto(encabezado)?.estado === "bloquea");
comprobar(
  "el cierre deja pasar con la confirmación vigente",
  punto({ ...encabezado, confirmacionTelas: confirmacion })?.estado === "listo",
);
comprobar(
  "sin logotipos nuevos no hay punto de tela",
  revisarCierre(encabezado as never, partidas.slice(1), totales, entrega, "firma", true).every(
    (p) => p.id !== "telas",
  ),
);

/* 2026-10-15 · BUG: la tela sólo frenaba la campana. «Levantar el pedido»
 * (bloqueosConPaso) la exige también, en 5 · Pedido. El servidor no la juzga:
 * la solicitud no trae la confirmación (telaDeMuestraNoViaja). */
const ctx = (enc: object, extra: object = {}) =>
  ({
    encabezado: enc,
    partidas: conLaTela,
    totales,
    entrega,
    firma: "f",
    incluirLogo: true,
    pagos: [],
    aCobrar: 0,
    ...extra,
  }) as never;
const motivo = motivoDeTelas(false);
comprobar(
  "Levantar se frena sin confirmar la tela, en el paso «pedido»",
  bloqueosConPaso(ctx(encabezado)).some((b) => b.paso === "pedido" && b.que === motivo),
);
comprobar(
  "con la confirmación vigente, la tela ya no frena Levantar",
  !bloqueosConPaso(ctx({ ...encabezado, confirmacionTelas: confirmacion })).some(
    (b) => b.que === motivo,
  ),
);
comprobar(
  "tela cambiada después de confirmar: frena con el motivo de «vencida»",
  bloqueosConPaso(
    ctx(
      { ...encabezado, confirmacionTelas: confirmacion },
      { partidas: conTela(partidas, { cve_tipotela: otra.clave, art: otra.art }) },
    ),
  ).some((b) => b.que === motivoDeTelas(true)),
);
comprobar(
  "el servidor no la juzga (la solicitud no trae la confirmación)",
  !bloqueosConPaso(ctx(encabezado, { telaDeMuestraNoViaja: true })).some((b) => b.que === motivo),
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nConfirmación de telas: todas pasan.");
process.exit(fallas ? 1 : 0);
