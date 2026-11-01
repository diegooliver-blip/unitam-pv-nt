import { networkInterfaces } from "node:os";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

// Configuración propia de UNITAM PV-NT — sin wrappers de terceros: cada plugin
// queda declarado aquí para que el build sea auditable y reproducible.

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

export default defineConfig(({ command }) => ({
  plugins: [
    matrizDePosicionesCompacta(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tailwindcss(),
    tanstackStart({
      // El entry del servidor apunta a src/server.ts (wrapper de errores de SSR).
      server: { entry: "server" },
    }),
    viteReact(),
    nitro(),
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
