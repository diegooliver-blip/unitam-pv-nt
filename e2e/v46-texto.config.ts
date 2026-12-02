import base from "../playwright.config";
/* v46 · el texto se escribe dentro del estudio (DEFINIDO 1-dic), contra un build
 * levantado (REPRO_URL, por omisión :8107), sin webServer. CAPS=<carpeta> guarda
 * capturas. OTRAS=<regex> corre otras pruebas con esta config.
 *   npx playwright test -c e2e/v46-texto.config.ts */
const vp = (name: string, width: number, height: number, hasTouch = false) => ({
  name,
  use: { browserName: "chromium" as const, viewport: { width, height }, hasTouch },
});
export default {
  ...base,
  testDir: ".",
  testMatch: new RegExp(process.env["OTRAS"] ?? "v46-texto-en-el-estudio\\.spec\\.ts"),
  webServer: undefined,
  workers: 2,
  timeout: 240_000,
  use: {
    ...base.use,
    trace: "off" as const,
    baseURL: process.env["REPRO_URL"] ?? "http://localhost:8107",
  },
  projects: [vp("1536x730", 1536, 730), vp("390x844", 390, 844, true)],
};
