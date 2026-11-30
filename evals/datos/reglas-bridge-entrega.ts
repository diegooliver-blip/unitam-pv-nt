import {
  configurarConsultorCatalogo,
  crearConsultorSimulado,
  revisarConsulta,
  type ConsultaSql,
} from "../../bridge/consultar-catalogo";
import * as E from "../../bridge/consultas-entrega";
import { ErrorDeApi, registroDeRutas } from "../../bridge/rutas";

/* API v1 · ENTREGA EN VIVO (v44 · P8B): calendario Super Fast, festivos y
 * contacto de sucursales, con el SQL SIMULADO (sin VPN, sin credenciales).
 * Correr: npx tsx evals/datos/reglas-bridge-entrega.ts
 */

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

// 1. Toda consulta pasa la guarda de sólo lectura y es SELECT con TOP.
for (const [n, t] of Object.entries({
  SQL_HORA_SERVIDOR: E.SQL_HORA_SERVIDOR,
  SQL_SUPER_FAST_CALENDARIO: E.SQL_SUPER_FAST_CALENDARIO,
  SQL_FESTIVOS: E.SQL_FESTIVOS,
  SQL_SUCURSALES_CONTACTO: E.SQL_SUCURSALES_CONTACTO,
})) {
  let paso = true;
  try {
    revisarConsulta({ nombre: n, texto: t, parametros: [], timeoutMs: 1 });
  } catch {
    paso = false;
  }
  ok(paso, `${n} pasa la guarda (SELECT, TOP, sin EXEC/#temp/escritura)`);
  ok(!/spu_Pedidos_Rpt/i.test(t), `${n} no toca spu_Pedidos_Rpt`);
}

// 2. El SQL es el del SP: corte de las 16 con la hora del SERVIDOR SQL, desde hoy.
ok(
  /DATEPART\(hh, GETDATE\(\)\) >= 16/.test(E.SQL_SUPER_FAST_CALENDARIO),
  "corte de las 16:00 con GETDATE() del servidor SQL (Spu_SuperFastInfo.sql:15)",
);
ok(
  /t\.Tope - t\.Acumulado/.test(E.SQL_SUPER_FAST_CALENDARIO),
  "Resta = Tope − Acumulado (Spu_SuperFastInfo.sql:15)",
);
ok(
  /t\.Fecha >= CONVERT\(DATE, GETDATE\(\)\)/.test(E.SQL_SUPER_FAST_CALENDARIO),
  "desde hoy del servidor (Spu_SuperFastInfo.sql:16)",
);
ok(
  /CONVERT\(DATE, t\.Fecha\) = CONVERT\(DATE, GETDATE\(\)\)/.test(E.SQL_SUPER_FAST_CALENDARIO) &&
    !/day\(/i.test(E.SQL_SUPER_FAST_CALENDARIO),
  "el corte compara la fecha completa, no day() (diferencia declarada con el SP)",
);
ok(/pvDiasFestivos/.test(E.SQL_FESTIVOS), "festivos de pvDiasFestivos (Usp_ObtenerFestivos.sql)");
ok(
  /telefono1/.test(E.SQL_SUCURSALES_CONTACTO) && !/Paq|pass/i.test(E.SQL_SUCURSALES_CONTACTO),
  "contacto: teléfonos sí; domicilio de paquetería y contraseña no",
);

// 3. Con el SQL simulado.
const vistas: ConsultaSql[] = [];
const simulado = crearConsultorSimulado({
  "hora-servidor": [{ ahora: "2026-11-30T15:59:12" }],
  "super-fast-calendario": [
    { fecha: "2026-11-30", tipo: "B", tope: 300, acumulado: 290, resta: 10 },
    { fecha: "2026-11-30", tipo: "I", tope: 100, acumulado: 0, resta: 100 },
    { fecha: "2026-12-01", tipo: "B ", tope: 300, acumulado: 0, resta: 300 },
    { fecha: "2026-12-01", tipo: "X", tope: 1, acumulado: 0, resta: 1 },
  ],
  festivos: [
    { fecha: "2026-12-12", descripcion: "Día de la Virgen", _param: { desde: "2026-11-30" } },
    { fecha: "2026-12-25", descripcion: "Navidad", _param: { desde: "2026-11-30" } },
  ],
  "sucursales-contacto": [
    { clave: "NORTE", nombre: "NORTE", telefono1: "833 213 0000", telefono2: "" },
    { clave: "RENO ", nombre: "RENO", telefono1: null, telefono2: "8332130001" },
    { clave: "", nombre: "SIN CLAVE", telefono1: "1", telefono2: null },
  ],
});
configurarConsultorCatalogo(async (c) => {
  vistas.push(c);
  return simulado(c);
});

const cal = await E.calendarioSuperFast();
ok(cal.ahoraServidor === "2026-11-30T15:59:12", "devuelve la hora del servidor SQL");
ok(cal.horaDeCorte === 16, "declara la hora de corte (16)");
ok(cal.dias.length === 3, "descarta tipos que no son B/I");
ok(cal.dias.find((d) => d.fecha === "2026-12-01")?.tipo === "B", "recorta el tipo");
ok(cal.dias[0]?.resta === 10, "conserva la Resta del SQL");

const fes = await E.festivos({ query: new URLSearchParams("desde=2026-11-30") });
ok(fes.length === 2 && fes[1]?.descripcion === "Navidad", "festivos desde la fecha pedida");
ok(
  vistas.some((v) => v.nombre === "festivos" && v.parametros[0]?.valor === "2026-11-30"),
  "desde viaja por @parámetro, no concatenado",
);
let rechazo = false;
try {
  await E.festivos({ query: new URLSearchParams("desde=30/11/2026'--") });
} catch (e) {
  rechazo = e instanceof ErrorDeApi && e.status === 400;
}
ok(rechazo, "desde mal formado → 400 validacion");

const con = await E.contactoDeSucursales();
ok(con.length === 2, "descarta la sucursal sin clave");
ok(con[0]?.telefono1 === "833 213 0000" && con[0]?.telefono2 === null, "teléfono vacío → null");
ok(con[1]?.clave === "RENO" && con[1]?.telefono2 === "8332130001", "recorta y conserva telefono2");
ok(
  Object.keys(con[0] ?? {})
    .sort()
    .join() === "clave,nombre,telefono1,telefono2",
  "sólo sale clave, nombre y teléfonos",
);

// 4. Registro: rutas nuevas, scopes existentes, sin chocar con /sucursales.
const todas = registroDeRutas();
const r = (p: string) => todas.find((x) => x.plantilla === p);
ok(
  r("/super-fast/calendario")?.scope === "existencias:leer",
  "/super-fast/calendario · existencias:leer",
);
ok(r("/festivos")?.scope === "sucursales:leer", "/festivos · sucursales:leer");
ok(
  r("/sucursales/contacto")?.scope === "sucursales:leer",
  "/sucursales/contacto · sucursales:leer",
);
ok(r("/sucursales") !== undefined, "/sucursales sigue registrada");
ok(
  ["/super-fast/calendario", "/festivos", "/sucursales/contacto"].every(
    (p) => (r(p)?.metodo ?? "GET") === "GET",
  ),
  "las tres son GET (sólo lectura)",
);

configurarConsultorCatalogo(null);
console.log(`\n${pasan} pasan, ${fallas} fallan`);
if (fallas > 0) process.exit(1);
