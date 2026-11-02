import base from "./playwright.config";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  ...base,
  use: { ...base.use, baseURL: "http://localhost:4187" },
  webServer: {
    command: "npm run build && npx vite preview --port 4187",
    port: 4187,
    reuseExistingServer: false,
    env: { VITE_ERP_BRIDGE_URL: "" },
    timeout: 300_000,
  },
});
