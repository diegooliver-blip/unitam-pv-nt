import { defineConfig, devices } from "@playwright/test";

/* Pruebas de interfaz · en la pantalla real donde se va a usar.
 *
 * El viewport no es un detalle: el sistema vive en un iPad de mostrador, y
 * media docena de defectos de esta sesión —el estudio cortado, los blancos de
 * 32 px, el logotipo de la manga volando— solo se ven en ese tamaño. Por eso
 * el proyecto por defecto es un iPad en horizontal, no un escritorio.
 *
 * Levanta el servidor de producción, no el de desarrollo: lo que se prueba es
 * lo que se despliega.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env["CI"] ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "es-MX",
  },
  projects: [
    {
      name: "ipad",
      /* Viewport, densidad y gestos de iPad, pero motor Chromium: es el que
       * está instalado en la máquina de trabajo y lo que se comprueba aquí
       * —medidas de los blancos, flujo, borrador— no depende del motor. */
      use: { ...devices["iPad (gen 7) landscape"], browserName: "chromium" },
    },
  ],
  webServer: {
    command: "npm run build && npx vite preview --port 4173",
    port: 4173,
    reuseExistingServer: true,
    timeout: 240_000,
  },
});
