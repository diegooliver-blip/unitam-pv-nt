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
  webServer: servidor
    ? {
        ...servidor,
        command: `npm run build && npx vite preview --port ${puerto}`,
        port: puerto,
        reuseExistingServer: false,
      }
    : undefined,
  use: { ...base.use, baseURL: `http://localhost:${puerto}` },
};
