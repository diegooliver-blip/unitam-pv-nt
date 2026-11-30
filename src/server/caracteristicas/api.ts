/* GET /api/caracteristicas-de-prenda · lectura pública, sólo lectura (v44 P7).
 *
 * Lo que el estudio pide para combinar con la semilla del repo
 * (`caracteristicasVigentes`, src/lib/avisos-prenda/vigentes.ts). Devuelve las
 * características VIGENTES publicadas en el panel, incluidas las retiradas
 * (el cliente las necesita para esconder el id de la semilla). No trae datos
 * personales: sólo geometría de la prenda y el nombre de quien la publicó o
 * validó (personal de UNITAM, va a la procedencia del aviso).
 *
 *   ?modelo=XXXXXXXXXX[XXX]  filtra por SKU sin talla o genérico.
 *
 * Escribir NO se hace aquí: es una función de servidor con la clave del panel
 * (`panel.ts`). Micro-caché de 5 s por instancia para no golpear Redis con
 * cada tablet; publicar la invalida en la misma instancia.
 *
 * En el servidor de IIS (sin Redis), si lo local viene vacío se lee de la
 * dirección pública (`VITE_URL_PUBLICA`) de servidor a servidor: `remoto.ts`. */
import { RUTA_CARACTERISTICAS } from "@/lib/avisos-prenda/vigentes";
import {
  almacenDeLimites,
  claveDeActor,
  ipDelCliente,
  reglaPara,
} from "@/server/plataforma/limites";

export const RUTA_API_CARACTERISTICAS = RUTA_CARACTERISTICAS;
const MICRO_CACHE_MS = 5_000;

let micro: {
  en: number;
  cuerpo: { version: number; almacen: string; publicadas: unknown[] };
} | null = null;

export function invalidarMicroCache(): void {
  micro = null;
}

const json = (status: number, cuerpo: unknown) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });

export async function apiCaracteristicas(request: Request): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return json(405, { ok: false });
  /* Mismo tope por IP que las funciones de servidor (limites.ts). */
  const fn = "leerCaracteristicasDePrenda";
  const d = await almacenDeLimites().consumir(
    `${fn}|${claveDeActor(null, ipDelCliente(request.headers))}`,
    reglaPara(fn),
  );
  if (!d.permitido)
    return json(429, { ok: false, error: "Demasiadas lecturas; espera un momento." });
  const u = new URL(request.url);
  const modelo = (u.searchParams.get("modelo") ?? "").trim().toUpperCase();
  if (modelo && !/^[A-Z0-9]{10,13}$/.test(modelo))
    return json(400, { ok: false, error: "modelo: 10 a 13 letras o números" });
  try {
    if (!micro || Date.now() - micro.en > MICRO_CACHE_MS) {
      const { leerVigentes } = await import("./almacen");
      const v = await leerVigentes();
      micro = {
        en: Date.now(),
        cuerpo: { version: v.version, almacen: v.tipo, publicadas: v.publicadas },
      };
    }
    /* IIS sin Redis: lo de la dirección pública como respaldo (remoto.ts). */
    const { conRespaldoRemoto } = await import("./remoto");
    const { version, almacen, publicadas } = await conRespaldoRemoto(micro.cuerpo, {
      url: request.url,
      headers: request.headers,
    });
    const filtradas = modelo
      ? (publicadas as { modelo: string }[]).filter((c) => {
          const m = c.modelo.toUpperCase();
          return m.length === 10
            ? modelo.startsWith(m)
            : modelo.slice(0, 13) === m || m.startsWith(modelo);
        })
      : publicadas;
    return json(200, { ok: true, version, almacen, publicadas: filtradas });
  } catch (e) {
    console.warn(`[caracteristicas] lectura: ${e instanceof Error ? e.message : String(e)}`);
    return json(502, { ok: false, error: "El almacén no contestó." });
  }
}
