import {
  PoolFirme,
  esErrorDeConexion,
  salidaSaludEscritura,
  type ConfigDeEscritura,
} from "../../bridge/pool-firme";
import { AccesoPedidoPvSql, errorDelSpEsSeguro } from "../../bridge/pedido-pv";
import { sanearMensaje, type ConfigSql } from "../../bridge/config";

/* EL POOL DE ESCRITURA FIRME (v7) · un pool falso que falla a la orden.
 * Prueba: error de conexión → el pool se tira y la próxima llamada reconecta;
 * la lectura previa al EXEC reintenta UNA vez; el EXEC NUNCA se reintenta;
 * connect() colgado → corte por tope; /erp/salud-escritura 200/503 sin
 * credenciales. Nada toca el ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}

const errConexion = (msg = "Connection lost - read ECONNRESET") =>
  Object.assign(new Error(msg), { name: "ConnectionError", code: "ESOCKET" });
const errSql = () =>
  Object.assign(new Error("Invalid column name 'x'"), { name: "RequestError", code: "EREQUEST" });

/** Guion: cada consulta/exec toma la siguiente respuesta (Error = lanza). */
class Mundo {
  creados = 0;
  cerrados = 0;
  consultas = 0;
  execs = 0;
  connectCuelga = false;
  guion: (unknown | Error)[] = [];
  siguiente(): Promise<unknown> {
    const r = this.guion.shift();
    if (r instanceof Error) return Promise.reject(r);
    return Promise.resolve(r ?? { recordset: [], recordsets: [] });
  }
}

class PoolFalso {
  cerrado = false;
  constructor(private readonly m: Mundo) {
    m.creados++;
  }
  connect() {
    return this.m.connectCuelga ? new Promise<never>(() => {}) : Promise.resolve(this);
  }
  close() {
    this.cerrado = true;
    this.m.cerrados++;
    return Promise.resolve();
  }
  on() {
    return this;
  }
  request() {
    const m = this.m;
    const req = {
      input: () => req,
      query: <T>() => {
        m.consultas++;
        return m.siguiente() as Promise<{ recordset: T[] }>;
      },
      execute: () => {
        m.execs++;
        return m.siguiente();
      },
    };
    return req;
  }
}

const nuevo = (m: Mundo, tope = 1_000) =>
  new PoolFirme({ crear: () => new PoolFalso(m), topeConexionMs: tope, etiqueta: "prueba" });

/** El acceso real del pedido con su pool cambiado por el falso. */
function accesoCon(m: Mundo): AccesoPedidoPvSql {
  const a = new AccesoPedidoPvSql(CFG);
  (a as unknown as { firme: unknown }).firme = nuevo(m);
  return a;
}

const CFG: ConfigSql = {
  server: "srv-secreto.interno",
  database: "BDSECRETA",
  user: "usuarioSecreto",
  password: "Cl4veSuperSecreta!",
  encrypt: false,
  trustServerCertificate: true,
} as ConfigSql;

const silencio = console.warn;
console.warn = () => {};

console.log("\nclasificación de errores");
comprobar("ESOCKET es de conexión", esErrorDeConexion(errConexion()));
comprobar(
  "«Failed to connect» es de conexión",
  esErrorDeConexion(new Error("Failed to connect to x:1433")),
);
comprobar(
  "ETIMEOUT de petición es de conexión",
  esErrorDeConexion({ name: "RequestError", code: "ETIMEOUT", message: "Timeout" }),
);
comprobar("EREQUEST (error del SQL) NO es de conexión", !esErrorDeConexion(errSql()));

console.log("\nlectura previa al EXEC (precios)");
{
  const m = new Mundo();
  const a = accesoCon(m);
  m.guion = [errConexion(), { recordset: [{ i: "ART1", l: "MENUDEO", p: 100 }] }];
  const r = await a.precios([{ articulo: "ART1", lista: "MENUDEO" }]);
  comprobar("reintenta UNA vez tras error de conexión y contesta", r.size === 1);
  comprobar("el pool viejo se cerró y se creó otro", m.creados === 2 && m.cerrados === 1);
  comprobar("dos consultas en total", m.consultas === 2);
}
{
  const m = new Mundo();
  const a = accesoCon(m);
  m.guion = [errConexion(), errConexion()];
  let lanzo = false;
  try {
    await a.precios([{ articulo: "ART1", lista: "MENUDEO" }]);
  } catch {
    lanzo = true;
  }
  comprobar("si el reintento también falla: lanza, sin tercer intento", lanzo && m.consultas === 2);
  comprobar("y deja el pool descartado (2 cerrados)", m.cerrados === 2);
}
{
  const m = new Mundo();
  const a = accesoCon(m);
  m.guion = [errSql()];
  let lanzo = false;
  try {
    await a.precios([{ articulo: "ART1", lista: "MENUDEO" }]);
  } catch {
    lanzo = true;
  }
  comprobar(
    "error del SQL (no de conexión): sin reintento ni descarte",
    lanzo && m.consultas === 1 && m.cerrados === 0,
  );
}

console.log("\nEXEC Usp_InsPedidoPv");
{
  const m = new Mundo();
  const a = accesoCon(m);
  m.guion = [errConexion(), { recordsets: [[{ seriePedido: "PB", foliopedido: 1 }], []] }];
  let lanzo = false;
  try {
    await a.ejecutar("{}");
  } catch {
    lanzo = true;
  }
  comprobar("el EXEC NUNCA se reintenta (un solo execute)", lanzo && m.execs === 1);
  comprobar("pero el pool se tira tras el error de conexión", m.cerrados === 1);
  const r = await a.ejecutar("{}");
  comprobar(
    "el SIGUIENTE pedido reconecta y sale",
    r.serie === "PB" && r.folio === 1 && m.creados === 2,
  );
}
{
  const m = new Mundo();
  const a = accesoCon(m);
  m.guion = [{ name: "RequestError", code: "ETIMEOUT", message: "Timeout: 60000ms" }].map((x) =>
    Object.assign(new Error(x.message), x),
  );
  try {
    await a.ejecutar("{}");
  } catch (e) {
    comprobar("tope a media ejecución sigue siendo «dudoso»", !errorDelSpEsSeguro(e));
  }
  comprobar("y también tira el pool", m.cerrados === 1 && m.execs === 1);
}

console.log("\nconnect() colgado");
{
  const m = new Mundo();
  m.connectCuelga = true;
  const p = nuevo(m, 50);
  const t0 = Date.now();
  let err: unknown = null;
  try {
    await p.escribir(async () => 1);
  } catch (e) {
    err = e;
  }
  comprobar("se corta por tope (no se queda esperando)", err !== null && Date.now() - t0 < 2_000);
  comprobar(
    "el corte es «seguro» para el EXEC (no empezó)",
    errorDelSpEsSeguro(err) && esErrorDeConexion(err),
  );
  comprobar("el pool colgado se descartó", m.cerrados === 1);
  m.connectCuelga = false;
  comprobar("la siguiente llamada reconecta", (await p.escribir(async () => 7)) === 7);
}

console.log("\n/erp/salud-escritura");
const config: ConfigDeEscritura = {
  altaClienteReal: false,
  logotiposSimular: true,
  buzonEnsayo: false,
  puenteRemoto: false,
  simulado: false,
  sinSql: false,
};
const sanear = (s: string) => sanearMensaje(s, CFG);
{
  const m = new Mundo();
  m.guion = [{ recordset: [{ uno: 1, puede: 1, alta: 0 }] }];
  const r = await salidaSaludEscritura(nuevo(m), config, sanear);
  comprobar(
    "pool ok + puede ejecutar → 200",
    r.status === 200 && r.cuerpo.ok && r.cuerpo.escritura.puedeEjecutar,
  );
}
{
  const m = new Mundo();
  m.guion = [{ recordset: [{ uno: 1, puede: 0, alta: 0 }] }];
  const r = await salidaSaludEscritura(nuevo(m), config, sanear);
  comprobar("sin permiso de EXECUTE → 503", r.status === 503 && !r.cuerpo.ok);
}
{
  const m = new Mundo();
  m.guion = [{ recordset: [{ uno: 1, puede: 1, alta: 0 }] }];
  const r = await salidaSaludEscritura(nuevo(m), { ...config, altaClienteReal: true }, sanear);
  comprobar("alta real sin permiso de spu_GuardaCliente → 503", r.status === 503);
}
{
  const m = new Mundo();
  const msg = `Failed to connect to ${CFG.server}:1433 as ${CFG.user} password=${CFG.password}; 10.20.30.40`;
  m.guion = [errConexion(msg), errConexion(msg)];
  const r = await salidaSaludEscritura(nuevo(m), config, sanear);
  const texto = JSON.stringify(r.cuerpo);
  comprobar("pool caído → 503", r.status === 503 && r.cuerpo.escritura.pool === "falla");
  comprobar(
    "sin credenciales ni servidor ni IP en la salida",
    ![CFG.password, CFG.user, CFG.server, "10.20.30.40"].some((s) => texto.includes(s)),
    texto,
  );
}
{
  const r = await salidaSaludEscritura(null, { ...config, simulado: true }, sanear);
  comprobar("sin pool (simulado/sin SQL) → 503", r.status === 503);
}

console.warn = silencio;
console.log(fallas ? `\n${fallas} FALLA(S)` : "\ntodo ok");
process.exit(fallas ? 1 : 0);
