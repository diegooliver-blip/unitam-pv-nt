import { z } from "zod";

import { crearClienteApi, leerEntornoApiErp, sobre } from "@/server/erp/cliente-api.server";
import { EntradaBusqueda, EntradaSku } from "@/server/erp/entradas";
import { readdirSync, readFileSync } from "node:fs";

import { NOMBRES_DE_SERVER_FN } from "@/lib/erp/fuente-del-erp";
import { SUCURSAL_DE_CONSULTA, SUCURSAL_DEL_ENVIO, USUARIO_DEL_ERP } from "@/lib/erp/hardcodes";
import { consultaConSucursal, sucursalDelRecurso } from "@/lib/erp/sucursal-de-consulta";
import { aErrorTipado, ErrorDePlataforma, mensajeQueViaja } from "@/server/plataforma/errores";

/* La capa de servidor que llama a la API v1 del ERP por el túnel, SIN RED:
 * un fetch falso. Verifica que la key y la URL del túnel nunca salgan (ni en la
 * respuesta, ni en el error, ni en el log), la traducción de 401/403/429/503,
 * el tiempo agotado, el reintento sólo por red, la validación y las cabeceras
 * de Cloudflare Access. Correr: `npx tsx evals/datos/reglas-erp-proxy.ts`. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const KEY = "unt_PRUEBA_secreto_que_no_debe_salir_0123456789";
const URL_TUNEL = "https://erp-interno-secreto.ejemplo.invalid";
const CF_ID = "cf-id-de-prueba.access";
const CF_SECRETO = "cf-secreto-de-prueba-no-sale";
const ENV = { ERP_API_URL: URL_TUNEL, ERP_API_KEY: KEY };
const ENV_CF = { ...ENV, CF_ACCESS_CLIENT_ID: CF_ID, CF_ACCESS_CLIENT_SECRET: CF_SECRETO };
const SECRETOS = [KEY, URL_TUNEL, "erp-interno-secreto", CF_SECRETO];

type Vista = { url: string; cabeceras: Record<string, string> };
type Respuesta = { status: number; cuerpo?: unknown; cabeceras?: Record<string, string> };
type Guion = (n: number, v: Vista) => Respuesta | "colgado" | "red";

function fetchFalso(guion: Guion, vistas: Vista[]): typeof fetch {
  let n = 0;
  return ((url: string, init?: RequestInit) => {
    n += 1;
    const cabeceras = { ...(init?.headers as Record<string, string>) };
    const v = { url: String(url), cabeceras };
    vistas.push(v);
    const r = guion(n, v);
    if (r === "red") return Promise.reject(new TypeError(`fetch failed ${url}`));
    if (r === "colgado") {
      return new Promise((_, rechazar) => {
        init?.signal?.addEventListener("abort", () =>
          rechazar(new DOMException(`aborted ${url}`, "AbortError")),
        );
      });
    }
    return Promise.resolve(
      new Response(r.cuerpo === undefined ? null : JSON.stringify(r.cuerpo), {
        status: r.status,
        headers: { "content-type": "application/json", ...r.cabeceras },
      }),
    );
  }) as typeof fetch;
}

const BIEN = { datos: [{ clave: "C1", nombre: "X" }], origen: "vivo", al: "2026-10-07T00:00:00Z" };

async function correr(guion: Guion, env: Record<string, string> = ENV, timeoutMs = 200) {
  const vistas: Vista[] = [];
  const logs: string[] = [];
  const llamar = crearClienteApi({
    fetch: fetchFalso(guion, vistas),
    env,
    registrar: (l) => logs.push(JSON.stringify(l)),
  });
  let resultado: unknown = undefined;
  let error: unknown = null;
  try {
    resultado = await llamar("/clientes", {
      query: { q: "uni" },
      esquema: sobre(z.array(z.object({ clave: z.string() }).loose())),
      timeoutMs,
      nullSi404: true,
    });
  } catch (e) {
    error = e;
  }
  /* Lo que vería el navegador: el mensaje que viaja tras `contexto.ts`. */
  const viaja = error ? mensajeQueViaja(aErrorTipado(error, "ref-prueba-1234")) : "";
  const crudo = error instanceof Error ? `${error.message} ${error.stack ?? ""}` : "";
  return { vistas, logs, resultado, error, viaja, crudo };
}

const sinSecretos = (...textos: string[]) =>
  SECRETOS.every((s) => textos.every((t) => !t.includes(s)));
const codigo = (e: unknown) => (e instanceof ErrorDePlataforma ? e.codigo : "otro");

/* 1 · Éxito: cabecera Bearer, ruta /api/v1, respuesta validada sin secretos. */
{
  const r = await correr(() => ({ status: 200, cuerpo: BIEN }));
  comprobar("200 → datos validados", (r.resultado as typeof BIEN | null)?.origen === "vivo");
  comprobar(
    "pega a <URL>/api/v1/clientes?q=",
    r.vistas[0]?.url === `${URL_TUNEL}/api/v1/clientes?q=uni`,
  );
  comprobar(
    "Authorization: Bearer <key>",
    r.vistas[0]?.cabeceras["authorization"] === `Bearer ${KEY}`,
  );
  comprobar(
    "sin Access no manda cf-access-*",
    !("cf-access-client-id" in (r.vistas[0]?.cabeceras ?? {})),
  );
  comprobar("la respuesta no trae la key ni la URL", sinSecretos(JSON.stringify(r.resultado)));
  comprobar(
    "el log no trae key, URL ni query",
    sinSecretos(...r.logs) && !r.logs.join().includes("uni"),
  );
}

/* 2 · Cabeceras de Cloudflare Access (service token). */
{
  const r = await correr(() => ({ status: 200, cuerpo: BIEN }), ENV_CF);
  const c = r.vistas[0]?.cabeceras ?? {};
  comprobar(
    "con CF_ACCESS_* manda CF-Access-Client-Id/Secret",
    c["cf-access-client-id"] === CF_ID && c["cf-access-client-secret"] === CF_SECRETO,
  );
  let incompleto: unknown = null;
  try {
    leerEntornoApiErp({ ...ENV, CF_ACCESS_CLIENT_ID: CF_ID });
  } catch (e) {
    incompleto = e;
  }
  comprobar(
    "par de Access incompleto → SERVICIO_NO_CONFIGURADO",
    codigo(incompleto) === "SERVICIO_NO_CONFIGURADO",
  );
}

/* 3 · 401 / 403 → error genérico, mismo mensaje, sin secretos. */
{
  const a = await correr(() => ({
    status: 401,
    cuerpo: { error: { codigo: "X", mensaje: `mala ${KEY}`, ref: "r" } },
  }));
  const b = await correr(() => ({
    status: 403,
    cuerpo: { error: { codigo: "SCOPE", mensaje: "scope", ref: "r" } },
  }));
  comprobar("401 → SERVICIO_NO_CONFIGURADO", codigo(a.error) === "SERVICIO_NO_CONFIGURADO");
  comprobar(
    "403 → mismo error que 401",
    codigo(b.error) === codigo(a.error) && a.viaja.split("[")[0] === b.viaja.split("[")[0],
  );
  comprobar(
    "401: ni el cuerpo del bridge ni la key viajan",
    sinSecretos(a.viaja, a.crudo) && !a.viaja.includes("mala"),
  );
  comprobar("401 no se reintenta", a.vistas.length === 1);
}

/* 4 · 429 con Retry-After; 503 ERP caído. */
{
  const r = await correr(() => ({ status: 429, cabeceras: { "retry-after": "7" } }));
  comprobar(
    "429 → DEMASIADAS_PETICIONES con 7 s",
    codigo(r.error) === "DEMASIADAS_PETICIONES" &&
      (r.error as ErrorDePlataforma).reintentarEn === 7,
  );
  const c = await correr(() => ({
    status: 503,
    cuerpo: { error: { mensaje: "ERP no disponible (¿VPN conectada?)" } },
  }));
  comprobar(
    "503 → INTERNO «el ERP no responde»",
    codigo(c.error) === "INTERNO" && c.viaja.includes("ERP no responde"),
  );
  comprobar("503 no filtra secretos", sinSecretos(c.viaja, c.crudo));
}

/* 5 · Tiempo agotado: no se reintenta, error genérico sin URL. */
{
  const t0 = Date.now();
  const r = await correr(() => "colgado", ENV, 80);
  const ms = Date.now() - t0;
  comprobar("timeout → INTERNO", codigo(r.error) === "INTERNO", `${ms} ms`);
  comprobar("timeout respeta el tope (<1 s) y no reintenta", ms < 1000 && r.vistas.length === 1);
  comprobar("timeout no filtra URL ni key", sinSecretos(r.viaja, r.crudo, ...r.logs));
}

/* 6 · Fallo de red: UN reintento; si el segundo sale bien, hay datos. */
{
  const r = await correr((n) => (n === 1 ? "red" : { status: 200, cuerpo: BIEN }));
  comprobar("red → un reintento y éxito", r.vistas.length === 2 && r.error === null);
  const s = await correr(() => "red");
  comprobar(
    "red dos veces → INTERNO tras 2 intentos",
    codigo(s.error) === "INTERNO" && s.vistas.length === 2,
  );
  comprobar("el TypeError con la URL no viaja", sinSecretos(s.viaja, s.crudo));
}

/* 7 · Validación de la salida y 404. */
{
  const r = await correr(() => ({
    status: 200,
    cuerpo: { datos: "no-es-arreglo", origen: "vivo", al: "x", key: KEY },
  }));
  comprobar(
    "forma inesperada → INTERNO",
    codigo(r.error) === "INTERNO" && r.viaja.includes("no se esperaba"),
  );
  comprobar("forma inesperada no filtra el cuerpo", sinSecretos(r.viaja, r.crudo, ...r.logs));
  const o = await correr(() => ({ status: 200, cuerpo: { ...BIEN, origen: "inventado" } }));
  comprobar("origen fuera del contrato → INTERNO", codigo(o.error) === "INTERNO");
  const n = await correr(() => ({ status: 404 }));
  comprobar("404 con nullSi404 → null", n.resultado === null && n.error === null);
}

/* 8 · Configuración. */
{
  const casos: [string, Record<string, string>][] = [
    ["sin variables", {}],
    ["sin key", { ERP_API_URL: URL_TUNEL }],
    ["http a un host remoto", { ERP_API_URL: "http://erp.ejemplo.invalid", ERP_API_KEY: KEY }],
  ];
  for (const [que, env] of casos) {
    const r = await correr(() => ({ status: 200, cuerpo: BIEN }), env);
    comprobar(
      `${que} → SERVICIO_NO_CONFIGURADO sin llamar`,
      codigo(r.error) === "SERVICIO_NO_CONFIGURADO" && r.vistas.length === 0,
    );
    comprobar(`${que}: el mensaje no nombra variables`, !/ERP_API|CF_ACCESS/.test(r.viaja));
  }
  const local = await correr(() => ({ status: 200, cuerpo: BIEN }), {
    ERP_API_URL: "http://127.0.0.1:8787/api/v1/",
    ERP_API_KEY: KEY,
  });
  comprobar(
    "http a 127.0.0.1 se permite y no duplica /api/v1",
    local.vistas[0]?.url === "http://127.0.0.1:8787/api/v1/clientes?q=uni",
  );
}

/* 9 · Entradas: nunca la sucursal, alfabeto cerrado. */
{
  comprobar("búsqueda <3 letras se rechaza", !EntradaBusqueda.safeParse({ q: "ab" }).success);
  comprobar(
    "búsqueda con sucursal se rechaza (strict)",
    !EntradaBusqueda.safeParse({ q: "abc", sucursal: "01" }).success,
  );
  comprobar("SKU con ../ se rechaza", !EntradaSku.safeParse({ sku13: "../salud/xxxx" }).success);
  comprobar(
    "SKU de 13 alfanumérico pasa",
    EntradaSku.safeParse({ sku13: "CACSPMLB5502C" }).success,
  );
}

/* 10 · Sucursal hardcodeada (Diego 2026-10-07, sin login): la pone el servidor,
 *      nunca el navegador. Listas con PRUEBAS; existencias y lo demás con NORTE. */
{
  comprobar("hardcodes: SUCURSAL_DE_CONSULTA = NORTE", SUCURSAL_DE_CONSULTA === "NORTE");
  comprobar("hardcodes: SUCURSAL_DEL_ENVIO = PRUEBAS", SUCURSAL_DEL_ENVIO === "PRUEBAS");
  comprobar("hardcodes: USUARIO_DEL_ERP = JBARRIOS", USUARIO_DEL_ERP === "JBARRIOS");
  comprobar(
    "listas y listas del cliente: PRUEBAS (spu_ListaPrecio_Lkp('PRUEBAS') y candados)",
    sucursalDelRecurso("listas") === "PRUEBAS" &&
      sucursalDelRecurso("listasDelCliente") === "PRUEBAS",
  );
  comprobar(
    "existencias, artículo, precios, posiciones, logotipos, historial: NORTE",
    [
      "existencias",
      "articulo",
      "modelo",
      "precios",
      "buscarClientes",
      "posiciones",
      "logotiposDelCliente",
      "pedidosDelCliente",
    ].every((f) => consultaConSucursal(f).sucursal === "NORTE"),
  );
  comprobar(
    "sin rastro de sesión en las server fns",
    readdirSync("src/server/erp")
      .filter((x) => x.endsWith(".ts"))
      .every(
        (f) =>
          !/usuarioDelContexto|sucursalDeConsulta|deSesion/.test(
            readFileSync(`src/server/erp/${f}`, "utf8"),
          ),
      ),
  );

  /* Toda server fn de src/server/erp que llama al ERP manda la sucursal de la
   * sesión, y ninguna entrada la acepta del navegador. */
  const dir = "src/server/erp";
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".ts") && !x.endsWith(".server.ts"))) {
    const src = readFileSync(`${dir}/${f}`, "utf8");
    const llamadas = (src.match(/llamarApi\(/g) ?? []).length;
    const conSucursal = (src.match(/consultaConSucursal\(/g) ?? []).length;
    if (llamadas)
      comprobar(
        `${f}: cada llamada al ERP lleva la sucursal fija del servidor`,
        conSucursal >= llamadas,
        `${conSucursal}/${llamadas}`,
      );
    comprobar(
      `${f}: sin DATOS_PENDIENTES`,
      !/DATOS_PENDIENTES\b(?!`)/.test(src.replace(/\/\*[\s\S]*?\*\//g, "")),
    );
  }
  comprobar(
    "ninguna entrada acepta la sucursal (strict)",
    !EntradaBusqueda.safeParse({ q: "abc", sucursal: "SUR" }).success,
  );
  const vistas: Vista[] = [];
  const llamar = crearClienteApi({
    fetch: fetchFalso(() => ({ status: 200, cuerpo: BIEN }), vistas),
    env: ENV,
    registrar: () => undefined,
  });
  await llamar("/clientes", {
    query: { ...consultaConSucursal("buscarClientes"), q: "uni" },
    esquema: sobre(z.array(z.object({ clave: z.string() }).loose())),
    timeoutMs: 200,
  });
  comprobar("?sucursal= llega al bridge", vistas[0]?.url.includes("sucursal=NORTE") ?? false);
}

/* 11 · Todo recurso del adaptador tiene su server fn (nada cae a la copia por
 *      falta de función en modo servidor). */
{
  const fuentes = readdirSync("src/server/erp")
    .filter((x) => x.endsWith(".ts") && !x.endsWith(".server.ts"))
    .map((f) => readFileSync(`src/server/erp/${f}`, "utf8"))
    .join("\n");
  const faltan = Object.entries(NOMBRES_DE_SERVER_FN)
    .filter(
      ([, nombres]) =>
        !nombres.some((n) => new RegExp(`export const ${n} = createServerFn`).test(fuentes)),
    )
    .map(([r]) => r);
  comprobar(
    "cada recurso de NOMBRES_DE_SERVER_FN tiene server fn",
    faltan.length === 0,
    faltan.join(", "),
  );
}

/* 12 · POST con cuerpo JSON, sin reintento por red (genérico: el flete ya no
 *      usa este camino, Diego 2026-10-07). */
{
  const vistas: Vista[] = [];
  const llamar = crearClienteApi({
    fetch: fetchFalso(() => "red", vistas),
    env: ENV,
    registrar: () => undefined,
  });
  let fallo = false;
  try {
    await llamar("/eco", {
      cuerpo: { a: 1 },
      esquema: sobre(z.object({ autorizado: z.boolean() })),
      timeoutMs: 200,
    });
  } catch {
    fallo = true;
  }
  comprobar("POST con fallo de red: un solo intento", fallo && vistas.length === 1);
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
