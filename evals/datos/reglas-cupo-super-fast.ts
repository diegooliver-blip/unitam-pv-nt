import { revisarConsulta } from "../../bridge/consultar-catalogo";
import * as E from "../../bridge/consultas-entrega";
import {
  horaDeLaConsulta,
  renglonesDelCupo,
  revisarCupoParaLevantar,
  SIN_LIMITE_EN_EL_ERP,
  type CupoSuperFast,
} from "../../src/lib/erp/cupo-super-fast";

/* EL CUPO SUPER FAST DEL DÍA (Diego, 2026-12-28). Sin SQL vivo.
 * Correr: npx tsx evals/datos/reglas-cupo-super-fast.ts */

let fallas = 0;
let pasan = 0;
function ok(cond: unknown, regla: string) {
  if (cond) {
    pasan++;
    console.log(`OK  ${regla}`);
  } else {
    fallas++;
    console.error(`XX  ${regla}`);
  }
}

// 1. El SQL es de sólo lectura y lee las tablas del ERP que llevan el cupo.
for (const [n, t] of Object.entries({
  SQL_SUPER_FAST_HOY: E.SQL_SUPER_FAST_HOY,
  SQL_SUPER_FAST_PEDIDOS_HOY: E.SQL_SUPER_FAST_PEDIDOS_HOY,
})) {
  let paso = true;
  try {
    revisarConsulta({ nombre: n, texto: t, parametros: [], timeoutMs: 1 });
  } catch {
    paso = false;
  }
  ok(paso, `${n} pasa la guarda (SELECT, TOP, sin escritura)`);
}
ok(/FROM pvTopeSF t/.test(E.SQL_SUPER_FAST_HOY), "el límite sale de pvTopeSF (Tope, Acumulado)");
ok(/CONVERT\(DATE, GETDATE\(\)\)/.test(E.SQL_SUPER_FAST_HOY), "hoy = fecha del servidor SQL");
ok(
  !/cve_sucursal|Sucursal/i.test(E.SQL_SUPER_FAST_HOY),
  "el cupo es nacional: sin filtro por sucursal",
);
ok(/pvTopeSFDet/.test(E.SQL_SUPER_FAST_PEDIDOS_HOY), "los pedidos del día salen de pvTopeSFDet");

// 2. La ruta del bridge existe, es de lectura y no se cachea.
const ruta = E.rutas.find((r) => r.plantilla === "/super-fast/hoy");
ok(
  ruta && ruta.scope === "existencias:leer" && (ruta.metodo ?? "GET") === "GET",
  "/super-fast/hoy · GET · existencias:leer",
);
ok(ruta?.ttlMs === 0, "/super-fast/hoy sin caché del bridge");

// 3. armarCupoDeHoy con lo que contesta el SQL.
const manana = E.armarCupoDeHoy(
  "2026-12-28T10:28:59",
  [
    { tipo: "B", tope: 500, acumulado: 4 },
    { tipo: "I ", tope: 100, acumulado: 0 },
  ],
  { aplicados: 1, porConfirmar: 0 },
);
ok(
  manana.limiteDelDia === 500 && manana.usadosHoy === 4 && manana.quedan === 496,
  "quedan = Tope − Acumulado de bordados (500 − 4 = 496)",
);
ok(
  manana.impresiones.quedan === 100 && manana.pedidosHoy === 1,
  "impresiones y pedidos del día aparte",
);
ok(
  manana.consultadoEn === "2026-12-28T10:28:59" && manana.unidad === "piezas",
  "consultadoEn y unidad",
);
const tarde = E.armarCupoDeHoy(
  "2026-12-28T16:05:00",
  [{ tipo: "B", tope: 500, acumulado: 4 }],
  undefined,
);
ok(tarde.pasoElCorte && tarde.quedan === 0, "desde las 16:00 lo de hoy es 0 (Spu_SuperFastInfo)");
const lleno = E.armarCupoDeHoy(
  "2026-12-28T11:00:00",
  [{ tipo: "B", tope: 500, acumulado: 520 }],
  undefined,
);
ok(lleno.quedan === 0, "nunca quedan negativos");
const sinFila = E.armarCupoDeHoy("2026-12-28T11:00:00", [], { aplicados: 0, porConfirmar: 2 });
ok(
  sinFila.limiteDelDia === null && sinFila.quedan === null && sinFila.pedidosPorConfirmar === 2,
  "sin fila de hoy en pvTopeSF: límite null, NO el 500 escrito a mano en spValidaSF",
);
let tiro = false;
try {
  E.armarCupoDeHoy("", [], undefined);
} catch {
  tiro = true;
}
ok(tiro, "sin hora del servidor no se contesta");

// 4. La decisión al levantar.
const base = manana as CupoSuperFast;
const sin = revisarCupoParaLevantar({ llevaSuperFast: false, piezas: 0, cupo: null, error: true });
ok(!sin.bloquea && sin.tono === "nada", "sin Super Fast no se revisa ni se avisa");
const hay = revisarCupoParaLevantar({ llevaSuperFast: true, piezas: 10, cupo: base, error: false });
ok(
  !hay.bloquea && hay.tono === "ok" && /496/.test(hay.titulo),
  "con cupo: deja levantar y dice cuánto queda",
);
const cero = revisarCupoParaLevantar({
  llevaSuperFast: true,
  piezas: 1,
  cupo: lleno as CupoSuperFast,
  error: false,
});
ok(
  cero.bloquea && /Ya no quedan/.test(cero.titulo) && /Quita el Super Fast/.test(cero.detalle),
  "quedan 0: bloquea y dice qué hacer",
);
const corte = revisarCupoParaLevantar({
  llevaSuperFast: true,
  piezas: 1,
  cupo: tarde as CupoSuperFast,
  error: false,
});
ok(
  corte.bloquea && /16:00/.test(corte.detalle),
  "pasado el corte: bloquea y dice que cerró a las 16:00",
);
const noCabe = revisarCupoParaLevantar({
  llevaSuperFast: true,
  piezas: 30,
  cupo: { ...base, quedan: 20, bordados: { ...base.bordados, quedan: 20 } },
  error: false,
});
ok(
  noCabe.bloquea && /30 piezas/.test(noCabe.detalle) && /20 piezas/.test(noCabe.detalle),
  "el pedido no cabe: bloquea con las dos cifras",
);
const fallo = revisarCupoParaLevantar({ llevaSuperFast: true, piezas: 5, cupo: null, error: true });
ok(!fallo.bloquea && fallo.tono === "aviso", "consulta caída: avisa y NO bloquea en silencio");
const sinLim = revisarCupoParaLevantar({
  llevaSuperFast: true,
  piezas: 5,
  cupo: sinFila as CupoSuperFast,
  error: false,
});
ok(
  !sinLim.bloquea && sinLim.titulo.startsWith(SIN_LIMITE_EN_EL_ERP),
  "sin límite en el ERP: lo dice, no bloquea, no inventa",
);

// 5. La ventanita.
const r = renglonesDelCupo(base);
ok(
  r.map((x) => x.etiqueta).join("|") ===
    "Quedan hoy|Límite del día|Usadas hoy|Pedidos Super Fast hoy|Consultado a las",
  "ventanita: quedan, límite, usadas, pedidos y hora",
);
ok(
  r[4]!.valor === "10:28" && horaDeLaConsulta("x") === "—",
  "la hora de la consulta es la del servidor",
);
ok(
  renglonesDelCupo(sinFila as CupoSuperFast)[1]!.valor === SIN_LIMITE_EN_EL_ERP,
  "sin límite: «Límite diario sin dato en el ERP»",
);

console.log(`\n${pasan} pasan, ${fallas} fallan`);
if (fallas > 0) process.exit(1);
