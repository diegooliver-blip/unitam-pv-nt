import { fileURLToPath } from "node:url";
import base from "../playwright.config";
/* La suite de siempre en otro puerto (PUERTO, por omisión 4174), para que
 * dos copias de trabajo corran pruebas a la vez sin reusar el servidor de la
 * otra. Mismo build, mismas variables y mismos proyectos que la suite. */
const puerto = Number(process.env["PUERTO"] ?? 4174);
const servidor = Array.isArray(base.webServer) ? base.webServer[0] : base.webServer;

export default {
  ...base,
  /* Este archivo vive en e2e/: las rutas relativas se resuelven desde aquí. */
  testDir: ".",
  /* WORKERS baja los navegadores por servidor cuando corren varias partes a la
   * vez (la regresión rápida) y la memoria no alcanza para 3 en cada una. */
  ...(process.env["WORKERS"] ? { workers: Number(process.env["WORKERS"]) } : {}),
  /* SERVIDOR_LISTO=1: el sitio ya está levantado en PUERTO (un solo build
   * servido por varios `vite preview`, ver scripts/regresion-rapida.mjs). */
  webServer: process.env["SERVIDOR_LISTO"]
    ? undefined
    : servidor
      ? {
          ...servidor,
          /* SIN_BUILD=1: sirve el build que ya está (para repetir pruebas sin
           * reconstruir). */
          command: process.env["SIN_BUILD"]
            ? `npx vite preview --port ${puerto}`
            : `npm run build && npx vite preview --port ${puerto}`,
          port: puerto,
          /* El webServer corre por omisión en la carpeta de esta config (e2e/),
           * donde `vite preview` no encuentra el build: se corre en la raíz. */
          cwd: fileURLToPath(new URL("..", import.meta.url)),
          /* REUSAR=1 usa un `vite preview` ya levantado en ese puerto. */
          reuseExistingServer: process.env["REUSAR"] === "1",
        }
      : undefined,
  use: { ...base.use, baseURL: `http://localhost:${puerto}` },
};
