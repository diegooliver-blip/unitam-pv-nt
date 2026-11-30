import base from "../playwright.config";
/* v44 · p9 (recorte) contra un servidor ya levantado (`npm run dev` o un
 * build): REPRO_URL, por omisión :8080. Sin webServer, a 1536×730. */
export default {
  ...base,
  testDir: ".",
  testMatch: /v44-p9-.*\.spec\.ts/,
  webServer: undefined,
  workers: 1,
  timeout: 240_000,
  use: { ...base.use, baseURL: process.env["REPRO_URL"] ?? "http://localhost:8080" },
  projects: [
    {
      name: "pc-1536x730",
      use: { browserName: "chromium" as const, viewport: { width: 1536, height: 730 } },
    },
  ],
};
