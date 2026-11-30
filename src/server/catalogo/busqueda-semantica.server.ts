import { PREFIJOS_E5 } from "@/lib/busqueda-semantica";
import {
  carpetaDeModelos,
  cargarExtractor,
  embeber,
  leerIndice,
  similitudes,
  type Indice,
} from "./modelo-embeddings.server";

/* EL MOTOR SEMÁNTICO, UNA VEZ POR PROCESO (v45).
 *
 * Se carga en segundo plano la primera vez que alguien lo pide (o al arrancar
 * el servidor, `calentarBusquedaSemantica`) y se queda en memoria: ~1 s de
 * carga, ~80 MB de RAM, y luego ~6 ms por consulta en CPU. Si falta el modelo
 * o el índice, o el entorno lo apaga, responde `null` y el buscador sigue con
 * la búsqueda de texto. Nunca tira el proceso. */

type Motor = {
  ext: Awaited<ReturnType<typeof cargarExtractor>>;
  indice: Indice;
};

let motor: Promise<Motor | null> | null = null;
let listo: Motor | null = null;
let motivo = "sin cargar";

/** ¿Corre aquí? En Vercel no (ver `docs/busqueda-semantica.md`): el modelo y
 *  onnxruntime no viajan en la función. `BUSQUEDA_SEMANTICA=0` la apaga en
 *  cualquier servidor; `=1` la fuerza. */
export function semanticaHabilitada(): boolean {
  const v = process.env["BUSQUEDA_SEMANTICA"]?.trim();
  if (v === "0") return false;
  if (v === "1") return true;
  return !process.env["VERCEL"];
}

export function calentarBusquedaSemantica(): Promise<Motor | null> {
  if (!semanticaHabilitada()) {
    motivo = "apagada en este servidor";
    return Promise.resolve(null);
  }
  motor ??= (async () => {
    const t0 = performance.now();
    try {
      const carpeta = carpetaDeModelos();
      if (!carpeta) {
        motivo = "no está modelos/embeddings";
        return null;
      }
      const indice = leerIndice(carpeta);
      if (!indice) {
        motivo = "no está el índice (npm run catalogo:embeddings)";
        return null;
      }
      const ext = await cargarExtractor(carpeta);
      listo = { ext, indice };
      motivo = "listo";
      console.log(
        JSON.stringify({
          nivel: "info",
          evento: "busqueda-semantica",
          carga_ms: Math.round(performance.now() - t0),
          prendas: indice.skus.length,
        }),
      );
      return listo;
    } catch (e) {
      motivo = `falló la carga: ${(e as Error).message}`;
      console.warn(JSON.stringify({ nivel: "warn", evento: "busqueda-semantica", motivo }));
      return null;
    }
  })();
  return motor;
}

export type Puntuacion = {
  /** [sku, coseno] de las prendas con algo de parecido, de mayor a menor. */
  puntajes: Array<[string, number]>;
  ms: number;
};

/** Cuántas prendas viajan, como mucho, y desde qué similitud. */
const MAXIMO = 160;
const PISO = 0.72;

/** Puntúa la consulta contra el catálogo. `esperaMs`: cuánto se espera a que el
 *  modelo termine de cargar antes de rendirse (el buscador no espera más). */
export async function puntuarConsulta(
  consulta: string,
  esperaMs: number,
): Promise<{ r: Puntuacion | null; motivo: string }> {
  const m =
    listo ??
    (await Promise.race([
      calentarBusquedaSemantica(),
      new Promise<null>((ok) => setTimeout(() => ok(null), esperaMs)),
    ]));
  if (!m) return { r: null, motivo: motivo === "listo" ? "cargando" : motivo };
  const t0 = performance.now();
  const [v] = await embeber(m.ext, [consulta], PREFIJOS_E5.consulta);
  const s = similitudes(m.indice, v!);
  const orden = [...s.keys()].filter((i) => s[i]! >= PISO).sort((a, b) => s[b]! - s[a]!);
  const puntajes = orden
    .slice(0, MAXIMO)
    .map((i) => [m.indice.skus[i]!, Math.round(s[i]! * 10000) / 10000] as [string, number]);
  return { r: { puntajes, ms: Math.round((performance.now() - t0) * 10) / 10 }, motivo: "listo" };
}
