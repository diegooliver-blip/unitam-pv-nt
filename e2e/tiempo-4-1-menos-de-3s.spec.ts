import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cruzarElMarcado, clienteNuevo, abrirTalla, logotipoListo } from "./entrar";

/* ═══ 4.1 EN MENOS DE 3 SEGUNDOS (Diego, 2026-10-21) ══════════════════════
 *
 * «Quiero MENOS DE 3 SEGUNDOS editando y que me entregues la imagen ya
 * tratada.» Se mide desde que el archivo entra al input hasta que
 * «¿Así está bien?» (`resultado-del-logotipo`) enseña su imagen sin fondo,
 * ya decodificada, a 1920×1080. Cada etapa deja una marca `4.1:` de
 * `src/lib/tiempos/reloj-4-1.ts`; la tabla sale en la consola de la prueba.
 *
 * EL MARGEN. El tope de Diego es 3 000 ms en la máquina de pruebas. Con
 * `CI` (máquinas compartidas, más lentas) se acepta ×1.5: 4 500 ms. Fuera de
 * CI el tope es el de Diego, sin margen.
 *
 * Cada imagen se mide en su propia página, como la colaboradora la vive: la
 * carga del detector y del worker entra en la cuenta (se precargan al llegar
 * a «De dónde sale»). */

test.beforeEach(({ page }) => cruzarElMarcado(page));

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TOPE_MS = process.env["CI"] ? 4_500 : 3_000;

const IMAGENES = [
  { nombre: "logo.png", ruta: "e2e/fixtures/formatos/logo.png", tipo: "image/png" },
  { nombre: "logo.jpg", ruta: "e2e/fixtures/formatos/logo.jpg", tipo: "image/jpeg" },
  { nombre: "01-recorte.png", ruta: "evals/logos-de-prueba/01-recorte.png", tipo: "image/png" },
];

async function hastaElArte(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
}

for (const img of IMAGENES) {
  test(`4.1 entrega ${img.nombre} sin fondo en menos de ${TOPE_MS} ms`, async ({ page }) => {
    test.skip(test.info().project.name !== "horizontal-1920x1080", "se mide a 1920×1080");
    test.slow();
    await hastaElArte(page);
    /* El reloj de la página: cuándo aparece la imagen ya pintable. */
    await page.evaluate(() => {
      const w = window as unknown as { __visto41?: number };
      const mirar = () => {
        const i = document.querySelector<HTMLImageElement>(
          '[data-testid="tarjeta-del-logotipo-imagen"], [data-testid="resultado-del-logotipo"] img',
        );
        if (i && i.complete && i.naturalWidth > 0 && w.__visto41 == null) {
          w.__visto41 = performance.now();
          return true;
        }
        return w.__visto41 != null;
      };
      const tic = () => {
        if (!mirar()) requestAnimationFrame(tic);
      };
      tic();
    });
    const t0 = await page.evaluate(() => performance.now());
    await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
      name: img.nombre,
      mimeType: img.tipo,
      buffer: fs.readFileSync(path.join(RAIZ, img.ruta)),
    });
    await expect(logotipoListo(page).locator("img").first()).toBeVisible({
      timeout: 30_000,
    });
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __visto41?: number }).__visto41))
      .toBeGreaterThan(0);
    const { visto, marcas } = await page.evaluate(() => ({
      visto: (window as unknown as { __visto41: number }).__visto41,
      marcas: performance
        .getEntriesByType("mark")
        .filter((m) => m.name.startsWith("4.1:"))
        .map((m) => ({ n: m.name.slice(4), t: m.startTime })),
    }));
    const desde = marcas.find((m) => m.n === "archivo")?.t ?? t0;
    const tabla = marcas.map((m) => `${String(Math.round(m.t - desde)).padStart(6)} ms  ${m.n}`);
    const total = Math.round(visto - desde);
    console.log(
      `\n[4.1] ${img.nombre}\n${tabla.join("\n")}\n${String(total).padStart(6)} ms  imagen a la vista`,
    );
    expect(total, `4.1 tardó ${total} ms con ${img.nombre}`).toBeLessThan(TOPE_MS);
  });
}
