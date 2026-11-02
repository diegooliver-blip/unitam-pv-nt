import local from "./playwright.local.config";
import { defineConfig } from "@playwright/test";
export default defineConfig({ ...local, webServer: { ...(local.webServer as object), command: "npx vite preview --port 4186", reuseExistingServer: true } as never });
