import { networkInterfaces } from "node:os";
import { defineConfig } from "vite";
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

export default defineConfig(({ command }) => ({
  plugins: [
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
