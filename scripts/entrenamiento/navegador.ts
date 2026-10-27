import { chromium } from "@playwright/test";
import path from "node:path";

/* ENTRENAMIENTO DE PEDIDOS · el navegador que se queda abierto.
 *
 * Una sola ventana de Chromium, viva entre pasos, a la medida real de la
 * pantalla de Diego (≈1536×730 CSS: 1920×1080 con Windows al 125 %). Cada
 * paso del entrenamiento se conecta por CDP (`paso.ts`), hace UNA cosa y
 * captura. Producción y el bridge vivo de esta PC: es el camino real.
 *
 *   npx tsx scripts/entrenamiento/navegador.ts [ancho] [alto]
 */
const ancho = Number(process.argv[2] ?? 1536);
const alto = Number(process.argv[3] ?? 730);
const perfil = path.join(process.env["TEMP"] ?? ".", "unitam-entrenamiento-perfil");
const ctx = await chromium.launchPersistentContext(perfil, {
  headless: false,
  viewport: { width: ancho, height: alto },
  locale: "es-MX",
  reducedMotion: "reduce",
  permissions: ["local-network-access"],
  args: ["--remote-debugging-port=9333"],
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
await page.goto(process.env["URL"] ?? "https://unitam-pv-nt.vercel.app/");
console.log(`navegador listo ${ancho}x${alto} en :9333`);
await new Promise(() => {});
