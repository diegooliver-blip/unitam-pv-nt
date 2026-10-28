import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
import { join } from "node:path";
import type { Server } from "node:http";
import { connect, isIP } from "node:net";
import { networkInterfaces } from "node:os";
import type { ConfigSql } from "./config";
import {
  diagnosticoDeRed,
  type DiagnosticoDeRed,
  type InterfazDeRed,
  LATIDO_DEL_PUENTE_MS,
  LATIDOS_FALLIDOS_PARA_RELANZAR,
  llaveDelPuente,
  RUTA_REGISTRO_DEL_PUENTE,
  urlDelTunelEnTexto,
} from "@/lib/erp/puente-remoto";

/* EL PUENTE REMOTO, LADO DEL BRIDGE (2026-10-28) · docs/erp/puente-remoto.md.
 *
 * Con ERP_PUENTE_REMOTO=1 en .env.local:
 *   1. Abre un SEGUNDO puerto (ERP_PUENTE_PUERTO, 8788, sólo 127.0.0.1) donde
 *      TODA petición exige `x-puente-llave` (ERP_PUENTE_LLAVE o BUZON_PV_LLAVE).
 *      El 8787 de siempre no cambia.
 *   2. Lanza `cloudflared tunnel --url http://127.0.0.1:8788` (túnel rápido,
 *      sin cuenta ni dominio) y lee su URL *.trycloudflare.com de la salida.
 *   3. La anuncia a producción (`POST /api/puente/registro`, Bearer llave);
 *      Vercel la prueba por internet antes de guardarla en Redis con TTL.
 *   4. Late cada 60 s. Tres latidos fallidos seguidos → mata cloudflared y lo
 *      relanza (URL nueva, se anuncia sola). Si cloudflared muere → se relanza
 *      con espera progresiva (5 s … 2 min).
 * Si el bridge muere, el supervisor (scripts/erp-siempre-conectado.ps1) lo
 * relanza y todo lo anterior vuelve a ocurrir. Un cloudflared huérfano de un
 * bridge anterior se mata al arrancar (pid en %ProgramData%\unitam-bridge). */

export function llaveDelPuenteValida(propia: string, dada: string | string[] | undefined): boolean {
  const v = Array.isArray(dada) ? dada[0] : dada;
  if (!v) return false;
  const a = Buffer.from(propia);
  const b = Buffer.from(v.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}

/** El diagnóstico de red de ESTA PC (ver `diagnosticoDeRed`): tarjetas + un
 *  connect TCP al puerto del SQL. Sólo booleanos y el remedio salen de aquí. */
export async function diagnosticoDeRedLocal(sql: ConfigSql | null): Promise<DiagnosticoDeRed> {
  const tarjetas: InterfazDeRed[] = [];
  for (const [nombre, lista] of Object.entries(networkInterfaces()))
    for (const i of lista ?? [])
      if (i.family === "IPv4")
        tarjetas.push({ nombre, ip: i.address, mascara: i.netmask, interna: i.internal });
  const host = sql?.server ?? null;
  const ip = host && isIP(host) === 4 ? host : null;
  const alcanzable = host
    ? await new Promise<boolean>((ok) => {
        const s = connect({ host, port: sql?.puerto ?? 1433, timeout: 3_000 });
        const fin = (v: boolean) => {
          s.destroy();
          ok(v);
        };
        s.once("connect", () => fin(true));
        s.once("timeout", () => fin(false));
        s.once("error", () => fin(false));
      })
    : false;
  return diagnosticoDeRed(tarjetas, ip, alcanzable);
}

const CLOUDFLARED_POR_OMISION = "C:\\Program Files (x86)\\cloudflared\\cloudflared.exe";
const URL_PLATAFORMA_POR_OMISION = "https://unitam-pv-nt.vercel.app";

const activo = (env: NodeJS.ProcessEnv) =>
  ["1", "true", "si", "sí"].includes((env["ERP_PUENTE_REMOTO"] ?? "").trim().toLowerCase());

function dirDeEstado(env: NodeJS.ProcessEnv): string {
  const d = join(env["ProgramData"] ?? env["PROGRAMDATA"] ?? "C:\\ProgramData", "unitam-bridge");
  try {
    mkdirSync(d, { recursive: true });
  } catch {
    /* sin carpeta: sin archivo de pid ni de estado */
  }
  return d;
}

/** Mata el cloudflared que dejó un bridge anterior (sólo si ese pid es cloudflared). */
function matarHuerfano(archivoPid: string, log: (m: string) => void) {
  try {
    if (!existsSync(archivoPid)) return;
    const pid = Number(readFileSync(archivoPid, "utf8").trim());
    if (!Number.isInteger(pid) || pid <= 0) return;
    const t = spawnSync("tasklist", ["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"], {
      encoding: "utf8",
    });
    if (/cloudflared/i.test(t.stdout ?? "")) {
      process.kill(pid);
      log(`[puente] cloudflared huérfano (pid ${pid}) terminado`);
    }
  } catch {
    /* nada que matar */
  }
}

export function arrancarPuenteRemoto(
  crear: (llave: string) => Server,
  env: NodeJS.ProcessEnv = process.env,
  log: (m: string) => void = (m) => console.log(m),
): { detener: () => void } | null {
  if (!activo(env)) {
    log(
      "[puente] apagado (ERP_PUENTE_REMOTO no es 1): otras laptops sólo mandan pedidos por el buzón",
    );
    return null;
  }
  const llave = llaveDelPuente(env);
  if (!llave) {
    log("[puente] APAGADO: falta ERP_PUENTE_LLAVE o BUZON_PV_LLAVE (16+ caracteres) en .env.local");
    return null;
  }
  const exe = env["ERP_PUENTE_CLOUDFLARED"]?.trim() || CLOUDFLARED_POR_OMISION;
  if (!existsSync(exe)) {
    log(`[puente] APAGADO: no existe cloudflared en ${exe} (ERP_PUENTE_CLOUDFLARED)`);
    return null;
  }
  const puerto = Number(env["ERP_PUENTE_PUERTO"] ?? 8788);
  const plataforma = (env["ERP_PUENTE_PLATAFORMA"]?.trim() || URL_PLATAFORMA_POR_OMISION).replace(
    /\/+$/,
    "",
  );
  const dir = dirDeEstado(env);
  const archivoPid = join(dir, "puente-cloudflared.pid");
  const archivoEstado = join(dir, "puente-estado.json");
  matarHuerfano(archivoPid, log);

  const servidor = crear(llave);
  servidor.on("error", (e) => log(`[puente] el puerto ${puerto} no se pudo abrir: ${e.message}`));
  servidor.listen(puerto, "127.0.0.1", () =>
    log(`[puente] puerto del puente en 127.0.0.1:${puerto} (todo con llave)`),
  );

  let hijo: ChildProcess | null = null;
  let url: string | null = null;
  let anunciado = false;
  let fallidos = 0;
  let espera = 5_000;
  let detenido = false;
  let relojLatido: NodeJS.Timeout | null = null;
  let relojArranque: NodeJS.Timeout | null = null;

  const guardarEstado = (extra: Record<string, unknown>) => {
    try {
      writeFileSync(
        archivoEstado,
        JSON.stringify(
          { al: new Date().toISOString(), url, anunciado, fallidos, ...extra },
          null,
          2,
        ),
      );
    } catch {
      /* sólo diagnóstico */
    }
  };

  async function anunciar(): Promise<boolean> {
    if (!url) return false;
    try {
      const r = await fetch(plataforma + RUTA_REGISTRO_DEL_PUENTE, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${llave}` },
        body: JSON.stringify({ url }),
        signal: AbortSignal.timeout(25_000),
      });
      if (r.ok) return true;
      const cuerpo = (await r.json().catch(() => null)) as { error?: unknown } | null;
      log(
        `[puente] la plataforma no aceptó el túnel: HTTP ${r.status} ${String(cuerpo?.error ?? "")}`,
      );
      return false;
    } catch (e) {
      log(`[puente] no se pudo anunciar: ${e instanceof Error ? e.message : String(e)}`);
      return false;
    }
  }

  async function latir() {
    if (detenido || !url) return;
    const ok = await anunciar();
    if (ok) {
      if (!anunciado || fallidos > 0) log(`[puente] túnel vigente y anunciado: ${url}`);
      anunciado = true;
      fallidos = 0;
      espera = 5_000;
    } else {
      fallidos++;
      if (fallidos >= LATIDOS_FALLIDOS_PARA_RELANZAR && hijo) {
        log(`[puente] ${fallidos} latidos fallidos seguidos: se relanza cloudflared`);
        fallidos = 0;
        hijo.kill();
      }
    }
    guardarEstado({});
  }

  function lanzar() {
    if (detenido) return;
    url = null;
    anunciado = false;
    /* http2 por omisión: en la red de UNITAM el QUIC (UDP 7844) está bloqueado
     * y el túnel daba la URL pero contestaba 530 (probado el 28-oct). */
    const protocolo = env["ERP_PUENTE_PROTOCOLO"]?.trim() || "http2";
    const argumentos = ["tunnel", "--no-autoupdate", "--protocol", protocolo];
    const p = spawn(exe, [...argumentos, "--url", `http://127.0.0.1:${puerto}`], {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    hijo = p;
    try {
      writeFileSync(archivoPid, String(p.pid ?? ""));
    } catch {
      /* sin pid: no se limpia un huérfano la próxima vez */
    }
    log(`[puente] cloudflared lanzado (pid ${p.pid ?? "?"})`);
    const leer = (b: Buffer) => {
      if (url) return;
      const u = urlDelTunelEnTexto(b.toString("utf8"));
      if (!u) return;
      url = u;
      log(`[puente] túnel abierto: ${u}`);
      /* El DNS del túnel tarda unos segundos: se anuncia cada 5 s hasta que
       * la plataforma lo acepte, y luego cada minuto. */
      let intentos = 0;
      const intentar = () => {
        relojArranque = null;
        if (detenido || hijo !== p) return;
        void anunciar().then((ok) => {
          if (ok) {
            anunciado = true;
            fallidos = 0;
            espera = 5_000;
            log(`[puente] túnel vigente y anunciado: ${u}`);
            guardarEstado({});
          } else if (++intentos < 24) relojArranque = setTimeout(intentar, 5_000);
          else {
            log("[puente] la plataforma no aceptó el túnel en 2 min: se relanza cloudflared");
            p.kill();
          }
        });
      };
      relojArranque = setTimeout(intentar, 3_000);
    };
    p.stdout?.on("data", leer);
    p.stderr?.on("data", leer);
    p.on("error", (e) => log(`[puente] cloudflared no arrancó: ${e.message}`));
    p.on("exit", (codigo) => {
      if (hijo !== p) return;
      hijo = null;
      url = null;
      anunciado = false;
      if (relojArranque) clearTimeout(relojArranque);
      guardarEstado({ cloudflared: `terminó (${codigo ?? "?"})` });
      if (detenido) return;
      log(
        `[puente] cloudflared terminó (código ${codigo ?? "?"}); se relanza en ${espera / 1000} s`,
      );
      setTimeout(lanzar, espera).unref?.();
      espera = Math.min(espera * 2, 120_000);
    });
  }

  lanzar();
  relojLatido = setInterval(() => {
    if (anunciado) void latir();
  }, LATIDO_DEL_PUENTE_MS);
  relojLatido.unref?.();

  const detener = () => {
    detenido = true;
    if (relojLatido) clearInterval(relojLatido);
    if (relojArranque) clearTimeout(relojArranque);
    hijo?.kill();
    servidor.close();
  };
  /* Que cloudflared no sobreviva al bridge (Windows no mata a los hijos). */
  process.once("exit", () => hijo?.kill());
  for (const s of ["SIGINT", "SIGTERM", "SIGBREAK"] as const)
    process.once(s, () => {
      hijo?.kill();
      process.exit(0);
    });
  return { detener };
}
