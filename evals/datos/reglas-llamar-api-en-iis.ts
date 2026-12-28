import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

import { crearClienteApi, sobre } from "@/server/erp/cliente-api.server";

/* LAS FUNCIONES DE SERVIDOR EN EL SERVIDOR DE IIS (2026-12-28, V12).
 *
 * El servidor de UNITAM no tiene ERP_API_URL/ERP_API_KEY: su bridge vive en la
 * misma máquina (ERP_BRIDGE_URL_INTERNA) y valida la sesión de la tablet. Al
 * armar la V12, el cupo Super Fast (C3) y las existencias nacionales (C8)
 * contestaban SERVICIO_NO_CONFIGURADO sólo ahí (reproducido con la carpeta en
 * el simulador de IIS: «No se pudo consultar ahora»), aunque en Vercel y en
 * las pruebas servían. Ahora `llamarApi` toma ese camino solo. Esta regla fija:
 *   1 · con API con llave, nada cambia;
 *   2 · sin API, con bridge local y sesión: GET a {bridge}/erp/v1{ruta} con la sesión;
 *   3 · sin sesión, o sin bridge local: SERVICIO_NO_CONFIGURADO como antes;
 *   4 · un POST nunca se desvía al bridge local;
 *   5 · ninguna función de servidor arma su propio camino a la API (todas por `llamarApi`).
 * Correr: `npx tsx evals/datos/reglas-llamar-api-en-iis.ts`. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

type Visto = { url: string; cabeceras: Record<string, string> };
function fetchQueAnota(vistos: Visto[], cuerpo: unknown, status = 200): typeof fetch {
  return (async (url: string, init?: RequestInit) => {
    vistos.push({ url: String(url), cabeceras: { ...(init?.headers as Record<string, string>) } });
    return new Response(JSON.stringify(cuerpo), {
      status,
      headers: { "content-type": "application/json" },
    });
  }) as unknown as typeof fetch;
}

const ESQUEMA = sobre(z.object({ quedan: z.number() }));
const RESPUESTA = { datos: { quedan: 424 }, origen: "vivo", al: "2026-12-28T14:16:22Z" };
const IIS = { ERP_BRIDGE_URL_INTERNA: "http://127.0.0.1:4149" };
const FIRMA = "cuerpo.firma-de-prueba";
const sinLog = () => {};

async function codigoDe(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "sin error";
  } catch (e) {
    return (e as { codigo?: string }).codigo ?? String(e);
  }
}

async function main() {
  /* 1 · con API con llave, el camino de siempre. */
  {
    const vistos: Visto[] = [];
    const api = crearClienteApi({
      env: { ...IIS, ERP_API_URL: "https://erp.ejemplo.invalid", ERP_API_KEY: "unt_llave" },
      fetch: fetchQueAnota(vistos, RESPUESTA),
      registrar: sinLog,
      firma: () => FIRMA,
    });
    await api("/super-fast/hoy", {
      query: { sucursal: "PRUEBAS" },
      esquema: ESQUEMA,
      timeoutMs: 2000,
    });
    comprobar(
      "1 · con API con llave se llama a la API (no al bridge local)",
      vistos.length === 1 &&
        vistos[0]!.url.startsWith("https://erp.ejemplo.invalid/api/v1/super-fast/hoy"),
      vistos[0]?.url,
    );
  }

  /* 2 · IIS: sin API, con bridge local y sesión. */
  {
    const vistos: Visto[] = [];
    const api = crearClienteApi({
      env: IIS,
      fetch: fetchQueAnota(vistos, RESPUESTA),
      registrar: sinLog,
      firma: () => FIRMA,
    });
    const r = await api("/super-fast/hoy", {
      query: { sucursal: "PRUEBAS", n: 3, vacio: "" },
      esquema: ESQUEMA,
      timeoutMs: 2000,
    });
    const v = vistos[0];
    comprobar(
      "2 · en IIS va al bridge local por /erp/v1 con su query",
      v?.url === "http://127.0.0.1:4149/erp/v1/super-fast/hoy?sucursal=PRUEBAS&n=3",
      v?.url,
    );
    comprobar(
      "2 · lleva la sesión de la tablet y ninguna llave",
      v?.cabeceras["X-Unitam-Sesion"] === FIRMA && !("authorization" in (v?.cabeceras ?? {})),
      JSON.stringify(v?.cabeceras),
    );
    comprobar("2 · devuelve lo que contestó el bridge", r?.datos.quedan === 424);

    const vistos404: Visto[] = [];
    const api404 = crearClienteApi({
      env: IIS,
      fetch: fetchQueAnota(vistos404, { error: "no" }, 404),
      registrar: sinLog,
      firma: () => FIRMA,
    });
    const nulo = await api404("/existencias/X", {
      esquema: ESQUEMA,
      timeoutMs: 2000,
      nullSi404: true,
    });
    comprobar("2 · un 404 con nullSi404 es null, como en la API", nulo === null);

    const caido = crearClienteApi({
      env: IIS,
      fetch: fetchQueAnota([], { error: "x" }, 502),
      registrar: sinLog,
      firma: () => FIRMA,
    });
    const c = await codigoDe(caido("/super-fast/hoy", { esquema: ESQUEMA, timeoutMs: 2000 }));
    comprobar(
      "2 · bridge local caído: INTERNO (sin ERP), nunca un dato inventado",
      c === "INTERNO",
      c,
    );

    const copia = crearClienteApi({
      env: IIS,
      fetch: fetchQueAnota([], { ...RESPUESTA, origen: "snapshot" }),
      registrar: sinLog,
      firma: () => FIRMA,
    });
    const s = await codigoDe(copia("/super-fast/hoy", { esquema: ESQUEMA, timeoutMs: 2000 }));
    comprobar("2 · la copia del bridge (snapshot) no pasa por respuesta viva", s === "INTERNO", s);
  }

  /* 3 · sin sesión o sin bridge local: como antes. */
  {
    const vistos: Visto[] = [];
    const sinFirma = crearClienteApi({
      env: IIS,
      fetch: fetchQueAnota(vistos, RESPUESTA),
      registrar: sinLog,
      firma: () => null,
    });
    const a = await codigoDe(sinFirma("/super-fast/hoy", { esquema: ESQUEMA, timeoutMs: 2000 }));
    comprobar(
      "3 · sin sesión: SERVICIO_NO_CONFIGURADO y sin llamada",
      a === "SERVICIO_NO_CONFIGURADO" && vistos.length === 0,
      a,
    );
    const sinBridge = crearClienteApi({
      env: { VITE_ERP_BRIDGE_URL: "/." },
      fetch: fetchQueAnota(vistos, RESPUESTA),
      registrar: sinLog,
      firma: () => FIRMA,
    });
    const b = await codigoDe(sinBridge("/super-fast/hoy", { esquema: ESQUEMA, timeoutMs: 2000 }));
    comprobar(
      "3 · sin bridge local alcanzable: SERVICIO_NO_CONFIGURADO",
      b === "SERVICIO_NO_CONFIGURADO" && vistos.length === 0,
      b,
    );
  }

  /* 4 · un POST no se desvía. */
  {
    const vistos: Visto[] = [];
    const api = crearClienteApi({
      env: IIS,
      fetch: fetchQueAnota(vistos, RESPUESTA),
      registrar: sinLog,
      firma: () => FIRMA,
    });
    const c = await codigoDe(
      api("/flete", { esquema: ESQUEMA, timeoutMs: 2000, cuerpo: { a: 1 } }),
    );
    comprobar(
      "4 · un POST sin API no va al bridge local",
      c === "SERVICIO_NO_CONFIGURADO" && vistos.length === 0,
      c,
    );
  }

  /* 5 · nadie arma su propio camino a la API v1. */
  {
    const propios: string[] = [];
    const recorrer = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) recorrer(p);
        else if (
          /\.tsx?$/.test(n) &&
          !/cliente-api\.server\.ts$|bridge-interno\.server\.ts$/.test(n)
        ) {
          const t = readFileSync(p, "utf8");
          if (/["'`][^"'`]*\/api\/v1\//.test(t) && /fetch\(/.test(t)) propios.push(p);
        }
      }
    };
    recorrer("src/server");
    comprobar(
      "5 · ninguna función de servidor llama a /api/v1 por su cuenta",
      propios.length === 0,
      propios.join(", "),
    );
  }

  console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTODO OK");
  process.exit(fallas ? 1 : 0);
}
void main();
