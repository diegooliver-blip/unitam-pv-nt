import { networkInterfaces } from "node:os";
import { cpSync, existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

// Configuración propia de UNITAM PV-NT — sin wrappers de terceros: cada plugin
// queda declarado aquí para que el build sea auditable y reproducible.

/* EL BRIDGE «MISMO SITIO» SOBREVIVE A GIT BASH (2026-11-27). El build de IIS va
 * con `VITE_ERP_BRIDGE_URL="/."`; compilado desde Git Bash, MSYS convierte ese
 * "/." en "C:/Program Files/Git/" y la tablet terminaba pidiéndole el ERP a
 * `file:///C:/Program Files/Git/erp/…` (ERP sin conexión en todo). Una ruta de
 * Windows aquí nunca es intencional: se regresa a "/." y se avisa. */
for (const nombre of ["VITE_ERP_BRIDGE_URL", "VITE_URL_PUBLICA"] as const) {
  const v = process.env[nombre];
  if (v && /^[A-Za-z]:[\\/]/.test(v)) {
    console.warn(`[build] ${nombre}="${v}" parece una ruta de Windows (Git Bash); se usa "/."`);
    process.env[nombre] = nombre === "VITE_ERP_BRIDGE_URL" ? "/." : "";
  }
}

/** La dirección de red de esta máquina, para que el QR del logotipo funcione en
 *  desarrollo.
 *
 *  EL DEFECTO QUE CIERRA. El código QR se pinta con `window.location.origin`, y
 *  en `npm run dev` eso es `http://localhost:8080`. El celular del cliente
 *  escanea, resuelve `localhost` A SÍ MISMO y abre una página en blanco: «el
 *  código no me manda a la pantalla para subir la imagen». Reportado desde
 *  mostrador.
 *
 *  Vite ya sabe la dirección buena —la imprime como `Network:` al arrancar—,
 *  así que se inyecta como `VITE_URL_PUBLICA` y el QR la usa. Con eso, un
 *  celular en la misma Wi-Fi entra directo.
 *
 *  SOLO EN DESARROLLO Y SOLO SI NADIE LA DEFINIÓ: en producción manda la
 *  variable del entorno, que es la dirección pública de verdad. */
function direccionDeRed(): string | null {
  for (const nic of Object.values(networkInterfaces())) {
    for (const d of nic ?? []) {
      if (d.family === "IPv4" && !d.internal) return `http://${d.address}:8080`;
    }
  }
  return null;
}

/** LA MATRIZ DE POSICIONES, SIN REPETIRSE. `datos-reales/derivados/matriz-posiciones.json`
 *  (5,782 posiciones del ERP) pesa 9 MB y entra a la carga de la pantalla del
 *  pedido. Sus 5,782 mapas de medidas por talla son sólo 1,433 distintos, y sus
 *  listas de genéricos sólo 117: el resto es la misma tabla copiada. Aquí se
 *  sirve con cada tabla UNA vez y las posiciones apuntando a ella; al importarse
 *  se rearma el mismo objeto, con las mismas llaves y los mismos valores. El
 *  archivo de datos no cambia y los scripts (`tsx`) lo siguen leyendo tal cual.
 *  JS de cliente: 6.3 MB → 3.1 MB (gzip 378 KB → 216 KB). */
function matrizDePosicionesCompacta(): Plugin {
  const archivo = /[\\/]datos-reales[\\/]derivados[\\/]matriz-posiciones\.json$/;
  /* Id virtual: si conservara la terminación `.json`, el plugin JSON de Vite
   * intentaría leer como JSON el módulo que se arma aquí. */
  const prefijo = "\0unitam-matriz-compacta:";
  const sufijo = ".compacta.js";
  return {
    name: "unitam:matriz-posiciones-compacta",
    enforce: "pre",
    async resolveId(fuente, importador, opciones) {
      if (fuente.startsWith(prefijo) || !fuente.endsWith("matriz-posiciones.json")) return null;
      const resuelto = await this.resolve(fuente, importador, { ...opciones, skipSelf: true });
      if (!resuelto || resuelto.id.startsWith(prefijo)) return resuelto;
      return archivo.test(resuelto.id) ? `${prefijo}${resuelto.id}${sufijo}` : null;
    },
    load(id) {
      if (!id.startsWith(prefijo)) return null;
      const ruta = id.split(prefijo).join("").slice(0, -sufijo.length);
      this.addWatchFile(ruta);
      const { posiciones, ...resto } = JSON.parse(readFileSync(ruta, "utf8")) as {
        posiciones: Array<Record<string, unknown>>;
      };
      const tablas = { medidas: new Map<string, number>(), genericos: new Map<string, number>() };
      const indice = (t: Map<string, number>, v: unknown) => {
        const k = JSON.stringify(v);
        if (!t.has(k)) t.set(k, t.size);
        return t.get(k);
      };
      const filas = posiciones.map((p) => ({
        ...p,
        medidas: indice(tablas.medidas, p["medidas"]),
        genericos: indice(tablas.genericos, p["genericos"]),
      }));
      const lista = (t: Map<string, number>) => `[${[...t.keys()].join(",")}]`;
      const json = (s: string) => `JSON.parse(${JSON.stringify(s)})`;
      return {
        code: [
          `const M = ${json(lista(tablas.medidas))};`,
          `const G = ${json(lista(tablas.genericos))};`,
          `const resto = ${json(JSON.stringify(resto))};`,
          `const posiciones = ${json(JSON.stringify(filas))}.map((p) => ({ ...p, medidas: M[p.medidas], genericos: G[p.genericos] }));`,
          `export default { ...resto, posiciones };`,
        ].join("\n"),
        map: null,
      };
    },
  };
}

/** LOS CATÁLOGOS GRANDES, SIN REPETIRSE. La generalización de la matriz de
 *  arriba para cualquier JSON de `datos-reales/derivados/` que repite la misma
 *  tabla, como `precios-iv00108.json` (397 KB; la terna APROMOCION/MAYOREO/MENUDEO
 *  se repite talla tras talla). La matriz conserva su forma propia porque con
 *  gzip comprime mejor (231 KB contra 242 KB con ésta).
 *
 *  Cada objeto o lista que aparece dos veces o más (de 24 caracteres en
 *  adelante, el más grande que se repite) se sirve UNA vez en una tabla, y en su
 *  lugar queda `"\u0000<n>"`; al importarse, `JSON.parse` con un reviver lo
 *  rearma: el mismo objeto, con las mismas llaves en el mismo orden y los mismos
 *  valores. Si algún dato trajera el carácter nulo, el archivo se sirve tal cual.
 *  El archivo de datos no cambia y los scripts (`tsx`) lo siguen leyendo tal cual.
 *  Precios: 397 KB → 191 KB. */
function catalogosSinRepetirse(nombres: readonly string[]): Plugin {
  const archivo = /[\\/]datos-reales[\\/]derivados[\\/][^\\/]+\.json$/;
  const esCatalogo = (ruta: string) => nombres.some((n) => ruta.endsWith(n));
  const prefijo = "\0unitam-catalogo-compacto:";
  const sufijo = ".compacto.js";
  const MINIMO = 24;
  return {
    name: "unitam:catalogos-sin-repetirse",
    enforce: "pre",
    async resolveId(fuente, importador, opciones) {
      if (fuente.startsWith(prefijo) || !esCatalogo(fuente)) return null;
      const resuelto = await this.resolve(fuente, importador, { ...opciones, skipSelf: true });
      if (!resuelto || resuelto.id.startsWith(prefijo)) return resuelto;
      return archivo.test(resuelto.id) && esCatalogo(resuelto.id)
        ? `${prefijo}${resuelto.id}${sufijo}`
        : null;
    },
    load(id) {
      if (!id.startsWith(prefijo)) return null;
      const ruta = id.split(prefijo).join("").slice(0, -sufijo.length);
      this.addWatchFile(ruta);
      const texto = readFileSync(ruta, "utf8");
      if (texto.includes("\\u0000")) return { code: `export default ${texto};`, map: null };
      const dato: unknown = JSON.parse(texto);
      const cuenta = new Map<string, number>();
      const contar = (v: unknown): void => {
        if (v === null || typeof v !== "object") return;
        const k = JSON.stringify(v);
        if (k.length >= MINIMO) cuenta.set(k, (cuenta.get(k) ?? 0) + 1);
        for (const h of Object.values(v)) contar(h);
      };
      contar(dato);
      const tabla = new Map<string, number>();
      const reemplazar = (v: unknown): unknown => {
        if (v === null || typeof v !== "object") return v;
        const k = JSON.stringify(v);
        if ((cuenta.get(k) ?? 0) >= 2) {
          if (!tabla.has(k)) tabla.set(k, tabla.size);
          return `\u0000${tabla.get(k)}`;
        }
        if (Array.isArray(v)) return v.map(reemplazar);
        return Object.fromEntries(Object.entries(v).map(([kk, h]) => [kk, reemplazar(h)]));
      };
      const cuerpo = JSON.stringify(reemplazar(dato));
      const json = (s: string) => `JSON.parse(${JSON.stringify(s)}`;
      return {
        code: [
          `const T = ${json(`[${[...tabla.keys()].join(",")}]`)});`,
          `export default ${json(cuerpo)}, (_k, v) => (typeof v === "string" && v.charCodeAt(0) === 0 ? T[+v.slice(1)] : v));`,
        ].join("\n"),
        map: null,
      };
    },
  };
}

/** LOS PUNTOS POR CLAVE, DIFERIDOS EN EL NAVEGADOR (2026-11-27). La tabla
 *  `calibracion-por-clave.generado.ts` (10 MB) entraba a la carga de la
 *  portada. Sólo en el entorno del cliente, `calibracion/datos-por-clave.ts`
 *  se cambia por su gemelo `.cliente.ts`, que la baja con `import()`; el
 *  servidor, los scripts y las evals (`tsx`) la siguen leyendo de golpe. */
function puntosPorClaveDiferidos(): Plugin {
  const archivo = /[\\/]src[\\/]lib[\\/]calibracion[\\/]datos-por-clave\.ts$/;
  return {
    name: "unitam:puntos-por-clave-diferidos",
    enforce: "pre",
    async resolveId(fuente, importador, opciones) {
      if (!fuente.endsWith("datos-por-clave") || this.environment.name !== "client") return null;
      const resuelto = await this.resolve(fuente, importador, { ...opciones, skipSelf: true });
      if (!resuelto || !archivo.test(resuelto.id)) return resuelto;
      return { ...resuelto, id: resuelto.id.replace(/\.ts$/, ".cliente.ts") };
    },
  };
}

/** EL MODELO DE LA BÚSQUEDA SEMÁNTICA (v45, `docs/busqueda-semantica.md`).
 *  En el servidor Node (IIS) `modelos/embeddings` (35 MB del modelo + el índice
 *  del catálogo) se copia junto a `.output/server/index.mjs`, de donde lo lee
 *  `carpetaDeModelos()`: el servidor no necesita internet. transformers.js no
 *  se empaqueta (se traza como paquete, igual que onnxruntime-node).
 *  En Vercel (`VERCEL=1` al compilar) no viaja nada de esto: la búsqueda
 *  semántica se apaga ahí y queda la de texto (onnxruntime-node trae binarios
 *  de 45-86 MB por plataforma y el arranque en frío le sumaría ~1 s). */
const enVercel = Boolean(process.env["VERCEL"]);
const opcionesDeNitro = enVercel
  ? { traceDeps: ["!onnxruntime-node", "!@huggingface/transformers"] }
  : {
      traceDeps: ["@huggingface/transformers"],
      /* CACHÉ EXPLÍCITA DE FOTOS Y MODELOS EN EL SERVIDOR PROPIO (V8, 2026-12-03).
       * En Vercel la pone `vercel.json`; detrás de IIS las 1 964 fotos de prendas
       * y los modelos (25 MB) salían sin `Cache-Control` y el navegador decidía
       * por su cuenta cuándo volver a preguntar: cada pregunta ocupa una de las 6
       * conexiones que comparte con el ERP. Un día en caché y una semana
       * sirviendo la copia mientras revalida. Los `/assets/*` (con hash) ya iban
       * como inmutables. */
      routeRules: Object.fromEntries(
        ["/prendas/**", "/modelos/**", "/bordado/**", "/inicio/**"].map((r) => [
          r,
          { headers: { "cache-control": "public, max-age=86400, stale-while-revalidate=604800" } },
        ]),
      ),
      hooks: {
        compiled(n: { options: { output: { serverDir: string } } }) {
          const servidor = n.options.output.serverDir;
          const origen = path.resolve("modelos/embeddings");
          if (existsSync(origen))
            cpSync(origen, path.join(servidor, "modelos", "embeddings"), {
              recursive: true,
              filter: (f) => !f.includes(`${path.sep}.descarga`),
            });
          /* onnxruntime-node trae binarios de 5 plataformas (288 MB); el
           * servidor corre en la que compila (IIS: win32/x64, 64 MB). */
          const bin = path.join(servidor, "node_modules", "onnxruntime-node", "bin", "napi-v6");
          if (existsSync(bin))
            for (const so of readdirSync(bin))
              for (const arq of readdirSync(path.join(bin, so)))
                if (so !== process.platform || arq !== process.arch)
                  rmSync(path.join(bin, so, arq), { recursive: true, force: true });
        },
      },
    };

export default defineConfig(({ command }) => ({
  plugins: [
    puntosPorClaveDiferidos(),
    matrizDePosicionesCompacta(),
    catalogosSinRepetirse(["precios-iv00108.json"]),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tailwindcss(),
    tanstackStart({
      // El entry del servidor apunta a src/server.ts (wrapper de errores de SSR).
      server: { entry: "server" },
    }),
    viteReact(),
    /* COMPRESIÓN (2026-11-30, «¿por qué está tan lenta?»): en IIS el servidor
     * mandaba todo sin comprimir (4.5 MB contra 0.9 MB en Vercel) y las fotos
     * chicas del catálogo esperaban 1.6 s en la fila de conexiones detrás de los
     * JS grandes. Nitro guarda .br y .gz al compilar y los entrega según el
     * Accept-Encoding del navegador. */
    nitro({ compressPublicAssets: { gzip: true, brotli: true }, ...opcionesDeNitro }),
  ],
  resolve: {
    dedupe: ["react", "react-dom", "@tanstack/react-router", "@tanstack/react-query"],
  },
  /* EL DETECTOR DE LOGOTIPOS corre en un worker de módulo
   * (`src/lib/vector/detector-logotipo-worker.ts`). onnxruntime-web no se
   * pre-empaqueta ni entra al grafo: su JS y su wasm salen como assets con hash
   * (`?url`), nunca incrustados en base64, y sólo se descargan en la subida
   * del logotipo. La carga inicial no cambia. */
  worker: { format: "es" },
  optimizeDeps: {
    exclude: ["onnxruntime-web"],
  },
  assetsInclude: ["**/*.onnx"],
  build: {
    assetsInlineLimit: (archivo: string) => (/\.(wasm|onnx)$/i.test(archivo) ? false : undefined),
  },
  server: {
    host: true,
    port: 8080,
  },
  define:
    command === "serve" && !process.env["VITE_URL_PUBLICA"] && direccionDeRed()
      ? { "import.meta.env.VITE_URL_PUBLICA": JSON.stringify(direccionDeRed()) }
      : {},
}));
