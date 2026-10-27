import { chromium, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as entrar from "../../e2e/entrar";
import * as h from "./h";
import * as pedido from "./pedido";

/* UN PASO DEL ENTRENAMIENTO sobre la ventana viva de `navegador.ts`.
 *
 *   npx tsx scripts/entrenamiento/paso.ts <codigo.ts> [captura]
 *
 * `codigo.ts` es el cuerpo de una función async con `page`, `expect`, `e`
 * (los ayudantes de e2e/entrar.ts), `log` y `foto(nombre)` a la mano. Al
 * final captura a docs/entrenamiento-pedidos/capturas/<captura>.jpg. */
const CAPTURAS = path.resolve("docs/entrenamiento-pedidos/capturas");
const navegador = await chromium.connectOverCDP("http://127.0.0.1:9333");
const page: Page = navegador.contexts()[0]!.pages().at(-1)!;
await page.emulateMedia({ reducedMotion: "reduce" });
const errores: string[] = [];
page.on("pageerror", (x) =>
  errores.push(`pageerror · ${x.message}\n${(x.stack ?? "").split("\n").slice(1, 5).join("\n")}`),
);
page.on(
  "console",
  (m) => m.type() === "error" && errores.push(`console.error · ${m.text().slice(0, 300)}`),
);
page.on("response", (r) => {
  if (r.status() < 400) return;
  errores.push(`HTTP ${r.status()} ${r.request().method()} ${r.url().slice(0, 200)}`);
  /* Del 5xx, también qué contestó (para saber qué server fn fue). */
  if (r.status() >= 500)
    void r
      .text()
      .then((x) => errores.push(`  ↳ ${x.slice(0, 300)}`))
      .catch(() => undefined);
});
const foto = async (nombre: string) => {
  await page.screenshot({ path: path.join(CAPTURAS, `${nombre}.jpg`), type: "jpeg", quality: 70 });
  console.log("captura", nombre);
};
const log = (...a: unknown[]) => console.log(...a);
const cuerpo = readFileSync(process.argv[2]!, "utf8");
const AsyncFn = Object.getPrototypeOf(async () => {}).constructor;
let fallo: unknown = null;
const t0 = Date.now();
try {
  await new AsyncFn("page", "expect", "e", "h", "p", "log", "foto", cuerpo)(
    page,
    expect,
    entrar,
    h,
    pedido,
    log,
    foto,
  );
} catch (x) {
  fallo = x;
  console.log("FALLO:", String((x as Error).message ?? x).slice(0, 1500));
}
console.log(`(${((Date.now() - t0) / 1000).toFixed(1)} s)`);
if (process.argv[3]) await foto(process.argv[3]);
await page.waitForTimeout(400).catch(() => undefined);
if (errores.length) console.log("ERRORES DEL NAVEGADOR:\n" + errores.join("\n"));

process.exit(fallo ? 1 : 0);
