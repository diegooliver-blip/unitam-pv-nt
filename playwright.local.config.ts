import base from "./playwright.config";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  ...base,
  workers: 1,
  use: { ...base.use, baseURL: "http://localhost:4189" },
  webServer: {
    command: "npm run build && npx vite preview --port 4189",
    port: 4189,
    reuseExistingServer: true,
    timeout: 400_000,
    env: { ...(base.webServer as { env: Record<string, string> }).env, LOGO_HD_PROVEEDOR: "apagado" },
  },
});
