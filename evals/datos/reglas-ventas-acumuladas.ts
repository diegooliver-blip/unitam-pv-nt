/* Eval: «Ventas acumuladas» del cliente (Diego, 2026-12-09). Réplica de sólo
 * lectura de `spu_VentasRFC` (definición viva 2026-12-09) y los umbrales de
 * `fncClasifCli`, sólo informativos. Bridge con SQL simulado: sin ERP, sin
 * credenciales, con clientes y cifras sintéticos.
 * Corre: npx tsx evals/datos/reglas-ventas-acumuladas.ts */
import { readFileSync } from "node:fs";
import { crearConsultorSimulado, revisarConsulta } from "../../bridge/consultar-catalogo";
import { crearServicio } from "../../bridge/servicio";
import { EjecutorSimulado } from "../../bridge/simulado";
import {
  ALCANCE_DE_LA_RAMA,
  armarVentasAcumuladas,
  inicioDeLaVentana,
  leerClienteParaVentas,
  ramaDeVentas,
  SQL_RAMA_DE_VENTAS,
  SQL_VENTAS_POR_RAMA,
  type RamaDeVentas,
} from "../../bridge/ventas-del-cliente";
import { VentasAcumuladasDelCliente } from "../../src/lib/erp/contrato-bridge";
import {
  DE_QUIEN_ES_LA_SUMA,
  faltaParaCadaLista,
  nombreDelMes,
  sinVentas,
  UMBRAL_DISTRIBUIDOR_6_MESES,
  UMBRAL_MAYOREO_6_MESES,
} from "../../src/lib/erp/ventas-acumuladas";

let fallas = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK  " : "FALLA"} ${m}`);
  if (!c) fallas++;
};

/* ── 1. La rama de spu_VentasRFC ─────────────────────────────────────────── */
const base = { rfc: "ZZZ010101AAA", padre: "", hijos: 0, esSucursal: false };
ok(ramaDeVentas({ ...base, hijos: 3 }) === "padre", "con hijos (CPRCSTNM = @cte): rama padre");
ok(
  ramaDeVentas({ ...base, hijos: 2, padre: "ZZPAPA" }) === "padre",
  "padre gana aunque también tenga CPRCSTNM",
);
ok(ramaDeVentas({ ...base, padre: "ZZPAPA" }) === "hijo", "con CPRCSTNM <> '': rama hijo");
ok(ramaDeVentas({ ...base, rfc: "XAXX010101000" }) === "cliente", "XAXX010101000: sólo su clave");
ok(ramaDeVentas({ ...base, rfc: "xexx010101000 " }) === "cliente", "XEXX010101000: sólo su clave");
ok(
  ramaDeVentas({ ...base, rfc: "XAXX010101000", padre: "ZZPAPA" }) === "hijo",
  "RFC genérico pero hijo: manda el grupo",
);
ok(ramaDeVentas(base) === "rfc", "el resto: todo su RFC");
ok(
  ramaDeVentas({ ...base, hijos: 4, esSucursal: true }) === "rfc",
  "rareza del SP: la clave es también de pvcatsucursal → rama rfc",
);
ok(
  ramaDeVentas({ ...base, rfc: "" }) === "cliente" &&
    ramaDeVentas({ ...base, rfc: "", esSucursal: true }) === "cliente",
  "sin RFC nunca se suma «todos los sin RFC»: sólo su clave (diferencia declarada)",
);
ok(
  ALCANCE_DE_LA_RAMA.padre === "grupo" &&
    ALCANCE_DE_LA_RAMA.hijo === "grupo" &&
    ALCANCE_DE_LA_RAMA.cliente === "cliente" &&
    ALCANCE_DE_LA_RAMA.rfc === "rfc",
  "alcance: padre e hijo = grupo; cliente; rfc",
);
ok(leerClienteParaVentas([]) === null, "sin fila: null");
{
  const c = leerClienteParaVentas([
    { rfc: " zzz010101aaa ", padre: "ZZPAPA   ", hijos: 0, esSucursal: 0, hoy: "2026-12-09" },
  ]);
  ok(
    c?.rfc === "ZZZ010101AAA" && c.padre === "ZZPAPA" && c.hoy === "2026-12-09" && !c.esSucursal,
    "la fila se recorta (char de GP) y el RFC va en mayúsculas",
  );
  const nulo = leerClienteParaVentas([
    { rfc: "", padre: "", hijos: 0, esSucursal: 0, hoy: "2026-12-09" },
  ]);
  ok(!!nulo && ramaDeVentas(nulo) === "cliente", "cliente que no está en GP: rama cliente");
}

/* ── 2. El SQL: sólo SELECT, con los filtros de cada rama ────────────────── */
const RAMAS: RamaDeVentas[] = ["padre", "hijo", "cliente", "rfc"];
const pasa = (texto: string) => {
  try {
    revisarConsulta({ nombre: "x", texto, parametros: [], timeoutMs: 1 });
    return true;
  } catch {
    return false;
  }
};
ok(pasa(SQL_RAMA_DE_VENTAS), "SQL_RAMA_DE_VENTAS pasa la guarda (SELECT, TOP, sin EXEC ni #)");
for (const col of ["UNITA..RM00101", "TXRGNNUM", "CPRCSTNM", "pvcatsucursal", "GETDATE()", "@cte"])
  ok(SQL_RAMA_DE_VENTAS.includes(col), `SQL de rama: ${col}`);
for (const r of RAMAS) {
  const s = SQL_VENTAS_POR_RAMA[r];
  ok(pasa(s), `${r}: pasa la guarda de solo lectura`);
  ok(!/\b(EXEC|EXECUTE|spu_VentasRFC)\b/i.test(s), `${r}: no ejecuta el SP`);
  ok(
    s.includes("SUM(CASE WHEN a.tipo_docto = 'N' THEN a.subtotal * -1 ELSE a.subtotal END)"),
    `${r}: monto = subtotal, las notas de crédito restan`,
  );
  ok(
    s.includes("SUM(CASE WHEN a.tipo_docto = 'N' THEN -1 ELSE 1 END)"),
    `${r}: # ventas = facturas menos notas`,
  );
  ok(
    s.includes("a.fecha >= CONVERT(DATE, DATEADD(MM, -6, GETDATE()))"),
    `${r}: ventana de 6 meses del SP`,
  );
  ok(s.includes("GROUP BY YEAR(a.fecha), MONTH(a.fecha)"), `${r}: por año y mes`);
  ok(!/cve_sucursal|sucursal\s*=/i.test(s), `${r}: todas las sucursales (sin filtro)`);
  ok(!/\btotal\b|\biva\b/i.test(s), `${r}: sin IVA (subtotal)`);
}
ok(
  SQL_VENTAS_POR_RAMA.padre.includes("WHERE b.CPRCSTNM = @cte AND a.tipo_fac NOT IN ('G','I')"),
  "padre: b.CPRCSTNM = @cte, tipo_fac NOT IN ('G','I')",
);
ok(
  SQL_VENTAS_POR_RAMA.hijo.includes("INNER JOIN UNITA..RM00101 b ON b.CPRCSTNM = c.CPRCSTNM") &&
    SQL_VENTAS_POR_RAMA.hijo.includes("WHERE c.CUSTNMBR = @cte AND a.tipo_fac NOT IN ('G','I')"),
  "hijo: todo el grupo de su CPRCSTNM, tipo_fac NOT IN ('G','I')",
);
ok(
  SQL_VENTAS_POR_RAMA.cliente.includes("WHERE a.id_cte = @cte AND a.tipo_fac NOT IN ('G','I')"),
  "cliente: a.id_cte = @cte, tipo_fac NOT IN ('G','I')",
);
ok(
  SQL_VENTAS_POR_RAMA.rfc.includes("WHERE b.TXRGNNUM = @rfc AND a.tipo_fac NOT IN ('R','G','I')"),
  "rfc: b.TXRGNNUM = @rfc, tipo_fac NOT IN ('R','G','I')",
);
ok(
  RAMAS.filter((r) => SQL_VENTAS_POR_RAMA[r].includes("'R'")).join() === "rfc",
  "sólo la rama rfc excluye tipo_fac 'R'",
);
ok(
  RAMAS.every((r) => !/TXRGNNUM\s+AS|AS\s+rfc/i.test(SQL_VENTAS_POR_RAMA[r])),
  "las ventas no devuelven el RFC",
);

/* ── 3. La ventana y el armado (función pura) ────────────────────────────── */
const ini = (h: string) => {
  const d = inicioDeLaVentana(h);
  return d ? `${d.anio}-${d.mes}-${d.dia}` : null;
};
ok(ini("2026-12-09") === "2026-6-9", "hoy 9-dic → desde 9-jun");
ok(ini("2026-03-15") === "2025-9-15", "cruza de año (15-mar → 15-sep del año anterior)");
ok(ini("2026-08-31") === "2026-2-28", "31-ago → 28-feb (DATEADD recorta al último día)");
ok(ini("2024-08-30") === "2024-2-29", "bisiesto: 30-ago-2024 → 29-feb-2024");
ok(ini("2026-07-01") === "2026-1-1", "1-jul → 1-ene");
ok(ini("no-es-fecha") === null && ini("") === null, "fecha ilegible: null");

const filas = [
  { anio: 2026, mes: 12, monto: 1000.1, ventas: 2 },
  { anio: 2026, mes: 10, monto: 20000, ventas: 5 },
  { anio: 2026, mes: 9, monto: -500.25, ventas: -1 }, // sólo una nota de crédito
  { anio: 2026, mes: 6, monto: "15000.50", ventas: "3" },
  { anio: 2026, mes: 5, monto: 99999, ventas: 9 }, // fuera de la ventana
  { anio: 2027, mes: 1, monto: 99999, ventas: 9 }, // después de hoy
];
const v = armarVentasAcumuladas(filas, "2026-12-09", "rfc");
ok(
  VentasAcumuladasDelCliente.safeParse(v).success,
  "cumple el contrato VentasAcumuladasDelCliente",
);
ok(
  v.meses.map((m) => `${m.anio}-${m.mes}`).join() ===
    "2026-12,2026-11,2026-10,2026-9,2026-8,2026-7,2026-6",
  "7 meses calendario, del más reciente al más viejo, con los que no tuvieron venta",
);
ok(
  v.meses.find((m) => m.mes === 11)?.monto === 0 && v.meses.find((m) => m.mes === 11)?.ventas === 0,
  "mes sin venta: 0 y 0 (relleno, no inventado)",
);
ok(
  v.meses.filter((m) => m.parcial).length === 1 && v.meses.at(-1)?.parcial === true,
  "sólo el mes más viejo va parcial (la ventana empieza el día 9)",
);
ok(v.desde === "2026-06-09" && v.al === "2026-12-09", "desde / al");
ok(
  v.meses.find((m) => m.mes === 9)?.monto === -500.25 &&
    v.meses.find((m) => m.mes === 9)?.ventas === -1,
  "un mes con sólo notas de crédito sale negativo",
);
{
  const asc = [...v.meses].reverse();
  let corre = 0;
  const bien = asc.every((m) => {
    corre = Math.round((corre + m.monto) * 100) / 100;
    return m.acumulado === corre;
  });
  ok(bien, "acumulado corrido en orden cronológico");
  ok(
    asc[0]?.acumulado === 15000.5 && asc[3]?.acumulado === 14500.25,
    "jun 15 000.50; sep 14 500.25",
  );
}
ok(
  v.total === 35500.35 && v.meses[0]?.acumulado === v.total,
  "total = acumulado del mes más reciente",
);
ok(v.total !== 135499.35, "lo de fuera de la ventana no cuenta");
ok(v.alcance === "rfc", "el alcance viaja");
{
  const uno = armarVentasAcumuladas([], "2026-07-01", "cliente");
  ok(
    uno.meses.length === 7 &&
      uno.meses.every((m) => !m.parcial && m.monto === 0) &&
      uno.total === 0,
    "ventana que empieza en día 1: ningún mes parcial; sin filas: todo en 0",
  );
  ok(sinVentas(uno) && !sinVentas(v), "sinVentas: sólo cuando no hay nada en la ventana");
  const dup = armarVentasAcumuladas(
    [
      { anio: 2026, mes: 7, monto: 10, ventas: 1 },
      { anio: 2026, mes: 7, monto: 5, ventas: 1 },
    ],
    "2026-07-01",
    "grupo",
  );
  ok(dup.meses[0]?.monto === 15 && dup.meses[0]?.ventas === 2, "el mismo mes dos veces se suma");
}
let lanzo = false;
try {
  armarVentasAcumuladas(filas, "", "rfc");
} catch {
  lanzo = true;
}
ok(lanzo, "sin la fecha del ERP no se arma nada (no se supone la fecha)");

/* ── 4. Umbrales de fncClasifCli (sólo informativos) ─────────────────────── */
ok(
  UMBRAL_MAYOREO_6_MESES === 35_000 && UMBRAL_DISTRIBUIDOR_6_MESES === 50_000,
  "35 000 mayoreo y 50 000 distribuidor (fncClasifCli)",
);
const f = (t: number) =>
  faltaParaCadaLista(t)
    .map((x) => `${x.lista}:${x.falta}:${x.alcanza}`)
    .join("|");
ok(f(0) === "MAYOREO:35000:false|DISTRIBUIDOR:50000:false", "en 0: faltan 35 000 y 50 000");
ok(f(34999.99) === "MAYOREO:0.01:false|DISTRIBUIDOR:15000.01:false", "34 999.99: falta 1 centavo");
ok(f(35000) === "MAYOREO:0:true|DISTRIBUIDOR:15000:false", "35 000: mayoreo ya lo alcanza");
ok(f(49999.99) === "MAYOREO:0:true|DISTRIBUIDOR:0.01:false", "49 999.99: aún no distribuidor");
ok(f(50000) === "MAYOREO:0:true|DISTRIBUIDOR:0:true", "50 000: los dos");
ok(f(-200) === "MAYOREO:35200:false|DISTRIBUIDOR:50200:false", "acumulado negativo: falta más");
ok(
  nombreDelMes(2026, 12) === "Diciembre 2026" && nombreDelMes(2026, 1) === "Enero 2026",
  "mes en español",
);
ok(
  /grupo/.test(DE_QUIEN_ES_LA_SUMA.grupo) &&
    /mismo RFC/.test(DE_QUIEN_ES_LA_SUMA.rfc) &&
    /sólo/.test(DE_QUIEN_ES_LA_SUMA.cliente),
  "una línea por alcance",
);

/* ── 5. Servicio (bridge) con SQL simulado ───────────────────────────────── */
const hoy = "2026-12-09";
const consultor = crearConsultorSimulado({
  cliente_ventas_rama: [
    { rfc: "ZZZ010101AAA", padre: "", hijos: 0, esSucursal: 0, hoy, _param: { cte: "ZZCTE1" } },
    { rfc: "XAXX010101000", padre: "", hijos: 0, esSucursal: 0, hoy, _param: { cte: "ZZCTE2" } },
    {
      rfc: "ZZZ010101BBB",
      padre: "ZZPAPA",
      hijos: 0,
      esSucursal: 0,
      hoy,
      _param: { cte: "ZZHIJO" },
    },
    { rfc: "ZZZ010101BBB", padre: "", hijos: 2, esSucursal: 0, hoy, _param: { cte: "ZZPAPA" } },
    { rfc: "", padre: "", hijos: 0, esSucursal: 0, hoy, _param: { cte: "ZZNOEXISTE" } },
  ],
  cliente_ventas_rfc: [
    { anio: 2026, mes: 11, monto: 40000, ventas: 4, _param: { rfc: "ZZZ010101AAA" } },
    { anio: 2026, mes: 11, monto: 777, ventas: 1, _param: { rfc: "OTRO" } },
  ],
  cliente_ventas_cliente: [
    { anio: 2026, mes: 12, monto: 120, ventas: 1, _param: { cte: "ZZCTE2" } },
  ],
  cliente_ventas_hijo: [
    { anio: 2026, mes: 10, monto: 60000, ventas: 7, _param: { cte: "ZZHIJO" } },
  ],
  cliente_ventas_padre: [
    { anio: 2026, mes: 10, monto: 60000, ventas: 7, _param: { cte: "ZZPAPA" } },
  ],
});
const svc = crearServicio({
  ejecutor: new EjecutorSimulado(),
  simulado: true,
  dirSnapshot: "",
  consultor,
});
type Cuerpo = { datos: VentasAcumuladasDelCliente };
ok((await svc.ventasAcumuladasDelCliente("")).status === 400, "sin clave: 400");
ok((await svc.ventasAcumuladasDelCliente("X".repeat(16))).status === 400, "clave > 15: 400");
const r1 = await svc.ventasAcumuladasDelCliente(" zzcte1 ");
const d1 = (r1.cuerpo as Cuerpo).datos;
ok(
  r1.status === 200 && d1.alcance === "rfc" && d1.total === 40000,
  "ZZCTE1: por RFC, 40 000 (lo de otro RFC nunca)",
);
ok(!JSON.stringify(r1.cuerpo).includes("ZZZ010101AAA"), "el RFC no sale del bridge");
const d2 = ((await svc.ventasAcumuladasDelCliente("ZZCTE2")).cuerpo as Cuerpo).datos;
ok(d2.alcance === "cliente" && d2.total === 120, "ZZCTE2 (XAXX): sólo su clave");
const d3 = ((await svc.ventasAcumuladasDelCliente("ZZHIJO")).cuerpo as Cuerpo).datos;
const d4 = ((await svc.ventasAcumuladasDelCliente("ZZPAPA")).cuerpo as Cuerpo).datos;
ok(d3.alcance === "grupo" && d3.total === 60000, "ZZHIJO: su grupo");
ok(d4.alcance === "grupo" && d4.total === 60000, "ZZPAPA: su grupo");
const r5 = await svc.ventasAcumuladasDelCliente("ZZNOEXISTE");
const d5 = (r5.cuerpo as Cuerpo).datos;
ok(
  r5.status === 200 && d5.total === 0 && d5.meses.length === 7 && sinVentas(d5),
  "cliente sin ventas: 200 con meses en 0",
);
ok(
  (await svc.ventasAcumuladasDelCliente("ZZNADIE")).status !== 200,
  "sin la fila del ERP (ni fecha): no es 200, nunca cifras de relleno",
);

/* ── 6. La ruta existe en los tres caminos y la pantalla usa lo del ERP ──── */
const leer = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
ok(
  leer("bridge/servidor.ts").includes("/ventas-acumuladas$/"),
  "bridge: /erp/cliente/:clave/ventas-acumuladas",
);
ok(
  /plantilla: "\/clientes\/:clave\/ventas-acumuladas",\s+scope: "clientes:historial"/.test(
    leer("bridge/api-v1.ts"),
  ),
  "api v1: /clientes/:clave/ventas-acumuladas con scope clientes:historial",
);
ok(
  leer("src/server/erp/alias.ts").includes("export const ventasAcumuladasDelCliente"),
  "server fn del alias",
);
const hoja = leer("src/components/flujo/VentasAcumuladas.tsx");
ok(
  hoja.includes("formatoMXN") && hoja.includes("faltaParaCadaLista"),
  "la hoja usa formatoMXN y los umbrales con nombre",
);
ok(!/35[,. ]?000|50[,. ]?000/.test(hoja), "la hoja no lleva 35 000 / 50 000 escritos a mano");
ok(
  hoja.includes("Sin ventas en los últimos 6 meses") &&
    hoja.includes("No se pudo consultar el ERP") &&
    hoja.includes("Consultando el ERP…"),
  "estados honestos: cargando, sin ventas, sin ERP",
);
ok(
  hoja.includes("Subtotales sin IVA · facturas menos notas de crédito · todas las sucursales"),
  "leyenda de qué es la cifra",
);
ok(
  !/#[0-9a-f]{3,8}\b|rgb\(|font-family/i.test(hoja),
  "sin colores ni tipografías fuera de los tokens",
);
ok(
  /clave\.trim\(\) !== "" && \(\s*<div[^>]*>\s*<BotonVentasAcumuladas/.test(
    leer("src/components/flujo/Paso1Cliente.tsx"),
  ),
  "el botón sólo aparece con cliente del ERP (con clave)",
);
/* Auditoría 2026-12-09 · «le faltan» no contradice al párrafo, y «Ventas» se explica. */
ok(
  !hoja.includes("contando el pedido") &&
    hoja.includes("{NOTA_DEL_PEDIDO_DE_HOY}") &&
    hoja.includes("con lo acumulado le faltan"),
  "«le faltan» se dice sobre lo acumulado; el pedido de hoy se menciona aparte, sin contradicción",
);
const ventasLib = leer("src/lib/erp/ventas-acumuladas.ts");
ok(
  /el pedido de hoy también cuenta/.test(ventasLib) &&
    hoja.includes("{QUE_CUENTA_LA_COLUMNA_VENTAS}") &&
    /facturas del mes menos sus notas de crédito/.test(ventasLib),
  "la leyenda dice que «Ventas» es facturas menos notas de crédito",
);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo OK");
process.exit(fallas ? 1 : 0);
