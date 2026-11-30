import base from "../playwright.config";
/* v44 P7 · panel de características contra `npm run dev` ya levantado
 * (REPRO_URL, por omisión :8080), sin webServer. El servidor tiene que
 * arrancar con PANEL_INTERNO_CLAVE (la misma que use la prueba) y, para no
 * ensuciar el repo, CARACTERISTICAS_DIR apuntando a una carpeta temporal. */
export default {
  ...base,
  testDir: ".",
  testMatch: /v44-p7-.*\.spec\.ts/,
  webServer: undefined,
  workers: 1,
  timeout: 120_000,
  use: { ...base.use, baseURL: process.env["REPRO_URL"] ?? "http://localhost:8080" },
  projects: base.projects?.filter((p) => p.name === "ipad"),
};
