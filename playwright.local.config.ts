import base from "./playwright.config";
import { defineConfig } from "@playwright/test";

export default defineConfig({
  ...base,
  use: { ...base.use, baseURL: "http://localhost:4182" },
  webServer: {
    command: "npm run build && npx vite preview --port 4182",
    port: 4182,
    reuseExistingServer: false,
    timeout: 300_000,
  },
});
