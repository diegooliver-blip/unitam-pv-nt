import base from "../playwright.config";
/* v44 · estudio (P5, P6, P7) contra un build ya levantado (REPRO_URL, por
 * omisión :4391), sin webServer. Las tres pantallas del estudio: iPad
 * horizontal (1180×820), iPad vertical (820×1180) y 1920×1080.
 *   npx playwright test -c e2e/v44-estudio.config.ts
 * Sólo las métricas: METRICAS_SALIDA=<ruta.json> y `v44-p6`. */
export default {
  ...base,
  testDir: ".",
  testMatch: /v44-p(5|6|7-aviso)-.*\.spec\.ts/,
  webServer: undefined,
  workers: 1,
  timeout: 120_000,
  use: {
    ...base.use,
    trace: "off" as const,
    baseURL: process.env["REPRO_URL"] ?? "http://localhost:4391",
  },
  projects: [
    {
      name: "ipad-h-1180x820",
      use: {
        browserName: "chromium" as const,
        viewport: { width: 1180, height: 820 },
        hasTouch: true,
      },
    },
    {
      name: "ipad-v-820x1180",
      use: {
        browserName: "chromium" as const,
        viewport: { width: 820, height: 1180 },
        hasTouch: true,
      },
    },
    {
      name: "pc-1920x1080",
      use: {
        browserName: "chromium" as const,
        viewport: { width: 1920, height: 1080 },
        hasTouch: true,
      },
    },
  ],
};
