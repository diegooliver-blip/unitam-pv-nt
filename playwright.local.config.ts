import base from "./playwright.config";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  ...base,
  use: { ...base.use, baseURL: "http://localhost:4186" },
  webServer: {
    ...(base.webServer as object),
    command: "npm run build && npx vite preview --port 4186",
    port: 4186,
    reuseExistingServer: false,
  },
});
