import base from "./playwright.config";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  ...base,
  use: { ...base.use, baseURL: "http://localhost:4196" },
  webServer: {
    command: "npm run build && npx vite preview --port 4196",
    port: 4196,
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      ...process.env,
      VITE_ERP_BRIDGE_URL: "",
      LOGO_HD_PROVEEDOR: "apagado",
      IMAGEN_IA_PROVEEDOR: "simulado",
      IMAGEN_IA_SIMULADO_DIR: "e2e/fixtures/reconstruccion",
    } as Record<string, string>,
  },
});
