import base from "./playwright.config";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  ...base,
  use: { ...base.use, baseURL: "http://localhost:4181" },
  webServer: {
    command: "npm run build && npx vite preview --port 4181",
    port: 4181,
    reuseExistingServer: false,
    timeout: 300_000,
  },
});
