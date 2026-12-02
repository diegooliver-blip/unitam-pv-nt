import base from "./playwright.config";
import { defineConfig } from "@playwright/test";

/* La misma suite contra un servidor YA levantado (`node .output/server/index.mjs`),
 * sin `webServer`: cuando varias copias del repo comparten la máquina, el build y
 * el servidor van uno a la vez y Playwright no debe reconstruir por su cuenta.
 *   E2E_URL=http://localhost:8108 npx playwright test -c playwright.sin-servidor.config.ts … */
export default defineConfig({
  ...base,
  webServer: undefined,
  use: { ...base.use, baseURL: process.env.E2E_URL ?? "http://localhost:8108" },
});
