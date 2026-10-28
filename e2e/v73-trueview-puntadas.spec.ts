import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { abrirTalla, altaRapida, alTamanoEnLaPrenda, cruzarElMarcado, entrar } from "./entrar";

/* v73 · EL LOGOTIPO YA BORDADO, CON EL TRUEVIEW DEL MOTOR DE PUNTADAS (Diego,
 * 2026-10-28: «sigo viendo los logotipos exactamente igual que antes»; lo
 * quiere «PEGADO o PLASMADO» en la prenda, como el TrueView de Wilcom).
 *
 * Sube una foto real, genera, y comprueba que en «Revisar y confirmar» la capa
 * del arte es el TrueView (`trueview-puntadas`, calculado en el worker) y no
 * sólo la vista de antes. Dos logotipos (la foto de entrenamiento 01 y BIMBO)
 * en una polo oscura y una clara; deja capturas en `scripts/puntadas/salida/`
 * (fuera de git). Las fotos viven fuera de git: sin ellas, el caso se salta y
 * lo dice. */

test.use({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
test.beforeEach(({ page }) => cruzarElMarcado(page));

/* En un worktree (`.claude/worktrees/<n>`) la foto está en el checkout principal. */
const buscar = (relativa: string) =>
  [resolve(relativa), resolve("../../..", relativa)].find((p) => existsSync(p));
const LOGOS = [
  {
    nombre: "entrenamiento-01",
    ruta: buscar("evals/logos-de-prueba/entrenamiento-herramienta-logo/fotos/01.jpeg"),
  },
  {
    nombre: "bimbo",
    ruta: [
      "C:/Users/SISTEMAS 11/Pictures/IMAGENES ESCANEO DE PRENDAS VERSION DEMO/bimbo_logo.jpg",
    ].find((p) => existsSync(p)),
  },
];
/* Polo negra de manga corta y polo blanca de manga larga, con foto. */
const POLOS = [
  { nombre: "polo-oscura", sku: "PLCSTPCJ6301C" },
  { nombre: "polo-clara", sku: "PLCSMLCJ6302C" },
];
const SALIDA = resolve("scripts/puntadas/salida");

for (const logo of LOGOS)
  for (const polo of POLOS)
    test(`al generar, ${logo.nombre} en ${polo.nombre} se pinta con el TrueView`, async ({
      page,
    }) => {
      test.skip(!logo.ruta, `falta la foto de ${logo.nombre} (fuera de git)`);
      test.setTimeout(300_000);
      await entrar(page);
      await altaRapida(page, "CLIENTE TRUEVIEW");
      await page.getByPlaceholder(/Buscar: playera, polo/i).fill(polo.sku);
      await page.locator(`img[src*='/prendas/${polo.sku}']`).first().click();
      await (await abrirTalla(page, "CH")).fill("2");
      await page.getByRole("button", { name: "Bordar", exact: true }).click();
      await expect(page.getByTestId("de-donde-sale")).toBeVisible();
      await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
        name: `${logo.nombre}.jpeg`,
        mimeType: "image/jpeg",
        buffer: readFileSync(logo.ruta!),
      });
      await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
      await alTamanoEnLaPrenda(page, "Pecho izquierdo");
      await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();

      const tv = page.getByTestId("trueview-puntadas").first();
      await expect(tv).toBeVisible({ timeout: 30_000 });
      /* Mientras calcula se ve la vista de antes; el worker tiene 8 s de tope. */
      await expect(tv).toHaveAttribute("data-estado", "listo", { timeout: 20_000 });
      await expect(tv.getByTestId("trueview-puntadas-lienzo")).toBeVisible();
      expect(Number(await tv.getAttribute("data-puntadas"))).toBeGreaterThan(50);
      console.log(
        `${logo.nombre} en ${polo.sku}: TrueView en ${await tv.getAttribute("data-ms")} ms, ` +
          `${await tv.getAttribute("data-puntadas")} puntadas`,
      );

      /* MISMA FORMA QUE LA VISTA DE ANTES. La capa del hilo del bordado
       * realista (sigue montada debajo, transparente) conserva el alfa del arte
       * píxel por píxel; el TrueView tiene que cubrir ≥ 97 % de ella, blanco
       * interior incluido. Se guardan las dos capas para compararlas. */
      const fiel = await tv.evaluate((el) => {
        const lienzo = el.querySelector<HTMLCanvasElement>(
          '[data-testid="trueview-puntadas-lienzo"]',
        )!;
        const hilo = [...el.querySelectorAll<HTMLCanvasElement>("canvas")].find(
          (c) => c !== lienzo && c.classList.contains("block"),
        );
        if (!hilo || hilo.width < 2) return null;
        const W = hilo.width;
        const H = hilo.height;
        const a = hilo.getContext("2d")!.getImageData(0, 0, W, H).data;
        const t = lienzo.getContext("2d")!.getImageData(0, 0, lienzo.width, lienzo.height).data;
        const pct = (v: string) => parseFloat(v) / 100;
        const [L, T, AW, AH] = [
          pct(lienzo.style.left),
          pct(lienzo.style.top),
          pct(lienzo.style.width),
          pct(lienzo.style.height),
        ];
        let dentro = 0;
        let cubiertos = 0;
        for (let y = 0; y < H; y += 1)
          for (let x = 0; x < W; x += 1) {
            if (a[(y * W + x) * 4 + 3]! < 128) continue;
            dentro += 1;
            const tx = Math.floor((((x + 0.5) / W - L) / AW) * lienzo.width);
            const ty = Math.floor((((y + 0.5) / H - T) / AH) * lienzo.height);
            if (tx < 0 || ty < 0 || tx >= lienzo.width || ty >= lienzo.height) continue;
            if (t[(ty * lienzo.width + tx) * 4 + 3]! >= 128) cubiertos += 1;
          }
        return { cobertura: cubiertos / dentro, antes: hilo.toDataURL(), tv: lienzo.toDataURL() };
      });

      /* Capturas: la vista generada completa y de cerca, al logotipo. */
      await page.waitForTimeout(600);
      mkdirSync(SALIDA, { recursive: true });
      const base = `${SALIDA}/app-${logo.nombre}-${polo.nombre}`;
      if (fiel) {
        console.log(
          `   cobertura del TrueView sobre el alfa del arte: ${(100 * fiel.cobertura).toFixed(1)} %`,
        );
        writeFileSync(`${base}-capa-antes.png`, Buffer.from(fiel.antes.split(",")[1]!, "base64"));
        writeFileSync(`${base}-capa-trueview.png`, Buffer.from(fiel.tv.split(",")[1]!, "base64"));
        expect(fiel.cobertura).toBeGreaterThanOrEqual(0.97);
      }
      await page.screenshot({ path: `${base}.png` });
      const caja = (await tv.boundingBox())!;
      const lado = Math.max(caja.width, caja.height) * 2.2;
      await page.screenshot({
        path: `${base}-cerca.png`,
        clip: {
          x: Math.max(0, caja.x + caja.width / 2 - lado / 2),
          y: Math.max(0, caja.y + caja.height / 2 - lado / 2),
          width: lado,
          height: lado,
        },
      });
    });
