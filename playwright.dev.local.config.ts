import base from "./playwright.config";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  ...base,
  workers: 1,
  use: { ...base.use, baseURL: "http://localhost:4194" },
  webServer: {
    command: "npx vite --port 4194 --strictPort",
    port: 4194,
    reuseExistingServer: true,
    timeout: 120_000,
    env: { ...(base.webServer as { env: Record<string, string> }).env, LOGO_HD_PROVEEDOR: "apagado" },
  },
});
