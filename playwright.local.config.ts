import base from "./playwright.config";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  ...base,
  use: { ...base.use, baseURL: "http://localhost:4200" },
  webServer: {
    command: "npm run build && npx vite preview --port 4200",
    port: 4200,
    reuseExistingServer: false,
    timeout: 300_000,
    env: { ...process.env, VITE_ERP_BRIDGE_URL: "", LOGO_HD_PROVEEDOR: "apagado" } as Record<
      string,
      string
    >,
  },
});
