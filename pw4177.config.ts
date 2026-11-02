import base from "./playwright.config";
import { defineConfig } from "@playwright/test";
export default defineConfig({ ...base, workers: 1, use: { ...base.use, baseURL: "http://localhost:4177" }, webServer: { ...(base.webServer as object), command: "npx vite preview --port 4177", url: "http://localhost:4177", reuseExistingServer: false } as never });
