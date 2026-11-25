import base from "../playwright.config";
/* La v98 contra un build ya levantado (REPRO_URL, por omisión :8094), sin
 * webServer, a 1536×730 (la PC de Diego). */
export default {
  ...base,
  testDir: ".",
  testMatch: /v98-.*\.spec\.ts/,
  webServer: undefined,
  workers: 1,
  use: { ...base.use, baseURL: process.env["REPRO_URL"] ?? "http://localhost:8094" },
  projects: [
    {
      name: "pc-1536x730",
      use: { browserName: "chromium" as const, viewport: { width: 1536, height: 730 } },
    },
  ],
};
