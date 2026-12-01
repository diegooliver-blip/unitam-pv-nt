import base from "../playwright.config";
/* v46 · el estudio en las 5 pantallas (Diego 1536×730, 1366×650, 1920×950,
 * 1024×768, 390×844), contra un build levantado (REPRO_URL, por omisión
 * :8102), sin webServer. CAPS=<carpeta> guarda capturas.
 *   npx playwright test -c e2e/v46-captura-estudio.config.ts */
const vp = (name: string, width: number, height: number, hasTouch = false) => ({
  name,
  use: { browserName: "chromium" as const, viewport: { width, height }, hasTouch },
});
export default {
  ...base,
  testDir: ".",
  /* OTRAS=<regex> corre otras pruebas del estudio con estas pantallas. */
  testMatch: new RegExp(process.env["OTRAS"] ?? "v46-estudio-en-cada-pantalla\\.spec\\.ts"),
  webServer: undefined,
  workers: 3,
  timeout: 150_000,
  use: {
    ...base.use,
    trace: "off" as const,
    baseURL: process.env["REPRO_URL"] ?? "http://localhost:8102",
  },
  projects: [
    vp("1536x730", 1536, 730),
    vp("1366x650", 1366, 650),
    vp("1920x950", 1920, 950),
    vp("1024x768", 1024, 768, true),
    vp("390x844", 390, 844, true),
  ],
};
