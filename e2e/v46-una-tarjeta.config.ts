import base from "../playwright.config";
/* v46 · una tarjeta por logotipo, contra un build levantado (REPRO_URL, por
 * omisión :8110), sin webServer. CAPS=<carpeta> guarda capturas. OTRAS=<regex>
 * corre otras pruebas de la zona contra el mismo servidor. */
const vp = (name: string, width: number, height: number, hasTouch = false) => ({
  name,
  use: { browserName: "chromium" as const, viewport: { width, height }, hasTouch },
});
export default {
  ...base,
  testDir: ".",
  testMatch: new RegExp(process.env["OTRAS"] ?? "v46-una-tarjeta-por-logo\\.spec\\.ts"),
  webServer: undefined,
  workers: 3,
  timeout: 240_000,
  use: {
    ...base.use,
    trace: "off" as const,
    baseURL: process.env["REPRO_URL"] ?? "http://localhost:8110",
  },
  /* Las tres pantallas medidas a mano (v46): la tarjeta entera sin desplazar. */
  projects: [vp("1536x698", 1536, 698), vp("1366x650", 1366, 650), vp("390x844", 390, 844, true)],
};
