import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

// Configuración propia de UNITAM PV-NT — sin wrappers de terceros: cada plugin
// queda declarado aquí para que el build sea auditable y reproducible.
export default defineConfig({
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
  server: {
    host: true,
    port: 8080,
  },
});
