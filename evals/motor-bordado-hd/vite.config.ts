/* Laboratorio del motor de bordado HD en navegador (no es la app).
 *   npm run lab:motor-hd            → http://localhost:4194/lab.html
 *   LAB_REF_DIR=<carpeta con PB532.jpg/PB534.jpg> npm run lab:motor-hd
 *     → http://localhost:4194/lab.html?pb532=/PB532.jpg&pb534=/PB534.jpg
 * Las imágenes del NT viven fuera del repo: se sirven por LAB_REF_DIR, nunca se
 * comitean. Vite compila el worker igual que en la app. */
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const aqui = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: aqui,
  publicDir: process.env.LAB_REF_DIR || false,
  resolve: { alias: { "@": resolve(aqui, "../../src") } },
  server: { port: 4194, strictPort: true, fs: { allow: [resolve(aqui, "../..")] } },
  worker: { format: "es" },
});
