import {
  buscarLogotiposEnSucursales,
  configurarConsultorLogotipos,
  digitalizacionesPorSucursal,
  rutas,
  SQL_BUSCAR_LOGOS_SUCURSAL,
  SQL_BUSCAR_LOGOS_TODAS,
  SQL_LOGOS_POR_SUCURSAL,
} from "../../bridge/consultas-logotipos";
import { crearConsultorSql, revisarConsulta, type FilaSql } from "../../bridge/consultar-catalogo";
import { revisarSoloLectura } from "../../bridge/guarda";
import { cargarEnvLocal, leerConfig } from "../../bridge/config";
import {
  admiteCambioDeMedida,
  deLaSucursal,
  estadoEnLaSucursal,
  filtrarPorAlcance,
  resumenPorSucursal,
  SOLO_COLOR_NO_MEDIDAS,
} from "../../src/lib/erp/logotipos-por-sucursal";

/* De qué sucursal es cada logotipo (recodificacion.md §g, 2026-10-18).
 * Simulado siempre; contra la base viva sólo con `VIVO=1` y .env.local. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}

/* ── Guardas de sólo lectura ── */
for (const [n, s] of Object.entries({
  SQL_BUSCAR_LOGOS_TODAS,
  SQL_BUSCAR_LOGOS_SUCURSAL,
  SQL_LOGOS_POR_SUCURSAL,
})) {
  comprobar(`${n} pasa la guarda de sólo lectura`, revisarSoloLectura(s).ok);
  let ok = true;
  try {
    revisarConsulta({ nombre: n, texto: s, parametros: [], timeoutMs: 1 });
  } catch {
    ok = false;
  }
  comprobar(`${n} pasa revisarConsulta (SELECT con TOP)`, ok);
}
comprobar(
  "rutas /logotipos/buscar y /logotipos/por-sucursal con logotipos:leer",
  ["/logotipos/buscar", "/logotipos/por-sucursal"].every((p) =>
    rutas.some((r) => r.plantilla === p && r.scope === "logotipos:leer"),
  ),
);
comprobar(
  "acción 3 del NT: 200 de la sucursal + 100 de las demás",
  /TOP 200[\s\S]*cve_sucursal = @sucursal[\s\S]*UNION ALL[\s\S]*TOP 100[\s\S]*cve_sucursal <> @sucursal/.test(
    SQL_BUSCAR_LOGOS_TODAS,
  ),
);

/* ── Veredicto por renglón (B1-B5) ── */
const base = { cveSucursal: "EJERCITO", estatus: "Autorizado" as const, enListaNegra: false };
comprobar(
  "B1 misma sucursal ⇒ propio",
  estadoEnLaSucursal({ ...base }, "ejercito ").tipo === "propio",
);
const ajeno = estadoEnLaSucursal(base, "NORTE");
comprobar(
  "B1 otra sucursal autorizada ⇒ recodificación de EJERCITO",
  ajeno.tipo === "recodificacion" && ajeno.deSucursal === "EJERCITO",
);
comprobar(
  "B2 Cancelado ⇒ bloqueado aun en la misma sucursal",
  estadoEnLaSucursal({ ...base, estatus: "Cancelado" }, "EJERCITO").tipo === "bloqueado",
);
comprobar(
  "B3 Solicitado de otra ⇒ bloqueado",
  estadoEnLaSucursal({ ...base, estatus: "Solicitado" }, "NORTE").tipo === "bloqueado",
);
comprobar(
  "B3 Solicitado de la misma ⇒ propio (sólo se bloquea el ajeno)",
  estadoEnLaSucursal({ ...base, estatus: "Solicitado" }, "EJERCITO").tipo === "propio",
);
comprobar(
  "B5 lista negra de otra ⇒ bloqueado",
  estadoEnLaSucursal({ ...base, enListaNegra: true }, "NORTE").tipo === "bloqueado",
);

/* ── Filtro ── */
const filas = [{ cveSucursal: "NORTE" }, { cveSucursal: "EJERCITO" }, { cveSucursal: "norte" }];
comprobar("alcance «esta»", filtrarPorAlcance(filas, "esta", "NORTE").length === 2);
comprobar("alcance «otras»", filtrarPorAlcance(filas, "otras", "NORTE").length === 1);
comprobar("alcance «todas»", filtrarPorAlcance(filas, "todas", "NORTE").length === 3);

/* ── B14 sólo color ── */
comprobar("sin recodificar admite medidas", admiteCambioDeMedida(null));
comprobar(
  "recodificación de otra tienda no admite medidas",
  !admiteCambioDeMedida({ deSucursal: "EJERCITO" }),
);
comprobar(
  "texto literal de Usp_VerificaModRecos:36",
  SOLO_COLOR_NO_MEDIDAS ===
    "Recodificación desde otra tienda, No es posible hacer modificación de medidas",
);

/* ── Resumen: sin vivo cae a la copia ── */
const copia = resumenPorSucursal(null);
comprobar(
  "sin bridge ⇒ copia con fecha y >100 sucursales",
  copia.origen === "copia" && !!copia.leidoEl && copia.filas.length > 100,
  `${copia.filas.length} sucursales, ${copia.total} logotipos`,
);
comprobar("la copia trae NORTE", (deLaSucursal(copia, "norte")?.total ?? 0) > 20_000);
const vivo = resumenPorSucursal([{ ...copia.filas[0]!, total: 5 }]);
comprobar("con bridge ⇒ vivo", vivo.origen === "vivo" && vivo.total === 5);

/* ── Mapeo del bridge con consultor simulado ── */
let pedido: string[] = [];
configurarConsultorLogotipos(async (c) => {
  pedido = [c.nombre, ...c.parametros.map((p) => `${p.nombre}=${p.valor}`)];
  if (c.nombre === "logotipos_por_sucursal")
    return [
      {
        cve_sucursal: "WEBVTALINEA    ",
        nombre: "WEBVTALINEA",
        total: 3,
        nuevos: 2,
        recodificados: 1,
        modificados: 0,
        autorizados: 3,
        cancelados: 0,
        ultimaAlta: new Date("2026-10-17"),
        enListaNegra: 0,
      },
    ] as FilaSql[];
  return [
    {
      cve_logo: "LE100A",
      descripcion: "IMSS",
      cve_sucursal: "ejercito",
      tipo: "R",
      tipo_Logo: "Impreso DTF",
      fechagen: new Date("2025-02-03"),
      estatus: "Autorizado",
      enListaNegra: 1,
    },
  ] as FilaSql[];
});
const b = await buscarLogotiposEnSucursales("imss", "norte");
comprobar(
  "buscar: patrón %IMSS% y sucursal NORTE",
  pedido.join("|") === "logotipos_buscar|patron=%IMSS%|sucursal=NORTE",
  pedido.join("|"),
);
comprobar(
  "buscar: dueña en mayúsculas, impreso, lista negra",
  b[0]?.cveSucursal === "EJERCITO" && b[0]?.impreso === true && b[0]?.enListaNegra === true,
);
await buscarLogotiposEnSucursales("", "NORTE", "sucursal");
comprobar(
  "alcance sucursal usa la consulta de una sucursal",
  pedido[0] === "logotipos_de_sucursal",
);
let rechazo = false;
try {
  await buscarLogotiposEnSucursales("50%", "NORTE");
} catch {
  rechazo = true;
}
comprobar("rechaza comodines en el término", rechazo);
const r = await digitalizacionesPorSucursal();
comprobar("por sucursal: recorta espacios de la clave", r[0]?.cveSucursal === "WEBVTALINEA");

/* ── Base viva ── */
if (process.env.VIVO === "1") {
  cargarEnvLocal();
  const cfg = leerConfig();
  if (!cfg.sql) comprobar("VIVO: hay credenciales", false);
  else {
    configurarConsultorLogotipos(crearConsultorSql(cfg.sql));
    const v = await buscarLogotiposEnSucursales("IMSS", "NORTE");
    const propias = v.filter((f) => f.cveSucursal === "NORTE").length;
    comprobar(
      "VIVO: IMSS desde NORTE trae propias y ajenas",
      propias > 0 && v.length > propias && propias <= 200 && v.length - propias <= 100,
      `${propias} propias, ${v.length - propias} ajenas`,
    );
    const ps = await digitalizacionesPorSucursal();
    const tot = ps.reduce((s, f) => s + f.total, 0);
    comprobar(
      "VIVO: más de 600 mil logotipos en más de 100 sucursales",
      tot > 600_000 && ps.length > 100,
      `${tot} en ${ps.length}`,
    );
  }
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo bien.");
process.exit(fallas ? 1 : 0);
