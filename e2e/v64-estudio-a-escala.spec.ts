import { expect, test } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  clienteNuevo,
  elegirAlSoltar,
} from "./entrar";

/* v64 · EL ESTUDIO A 1920×1080 (Diego, 2026-10-23). Sin etiquetas sobre la
 * foto, el fantasma del arrastre a la escala con que cae y el panel «Tamaño y
 * ajustes» entero en la ventana (o con su propio scroll) sin tapar «Generar». */

test.beforeEach(() => test.slow());

const SCRATCH = process.env.CAPTURAS_V64;

test("sin etiquetas, fantasma a escala y panel de tamaño completo a 1920×1080", async ({
  page,
}, info) => {
  const ruta = (n: string) => (SCRATCH ? `${SCRATCH}\\${n}` : info.outputPath(n));
  await page.setViewportSize({ width: 1920, height: 1080 });
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.waitForTimeout(800);
  await page.screenshot({ path: ruta("v64-donde.png") });

  /* 2 · Nada escrito sobre la foto. */
  await expect(page.getByTestId("etiqueta-de-la-vista")).toHaveCount(0);
  await expect(page.getByTestId("datos-de-la-vista")).toHaveCount(0);

  /* 1 · El fantasma mide lo que el logotipo al caer (±10 %). */
  const destino = page
    .getByTestId("posicion-libre-en-la-prenda")
    .and(page.locator('[data-posicion="Pecho derecho"]'));
  await expect(destino).toHaveCount(1);
  const logo = page.getByTestId("logotipo-para-asignar").first();
  const a = (await logo.boundingBox())!;
  const b = (await destino.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 - 20, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  const fantasma = page.getByTestId("logotipo-arrastrado");
  await expect(fantasma).toHaveAttribute("data-sobre", "si");
  await page.waitForTimeout(250);
  await page.screenshot({ path: ruta("v64-arrastre.png") });
  const anchoFantasma = (await fantasma.locator("> :first-child").boundingBox())!.width;
  await page.mouse.up();
  /* Soltar pregunta la posición exacta (2026-11-30): la primera, la más usada. */
  await elegirAlSoltar(page, "Pecho derecho");
  const caido = page
    .locator('[data-testid="bordado-en-la-prenda"], [data-testid="posicion-enfocada-en-la-prenda"]')
    .and(page.locator('[data-posicion="Pecho derecho"]'));
  await expect(caido).toHaveCount(1);
  /* Al soltar, la vista se acerca y regresa sola (2026-10-24): se mide con la
   * prenda entera, ya sin acercamiento. */
  await expect(page.locator('.prenda-lente[data-al-soltar="si"]')).toHaveCount(0, {
    timeout: 5_000,
  });
  await page.waitForTimeout(600);
  const anchoCaido = (await caido.locator("> :first-child").boundingBox())!.width;
  console.log(`fantasma ${anchoFantasma.toFixed(1)} px · al caer ${anchoCaido.toFixed(1)} px`);
  expect(Math.abs(anchoFantasma - anchoCaido) / anchoCaido).toBeLessThanOrEqual(0.1);

  /* 3 · «Tamaño y ajustes» entero, sin meterse bajo la barra de «Generar». */
  await page.getByTestId("continuar-posiciones").click();
  const panel = page.getByTestId("paso-4");
  await expect(panel).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: ruta("v64-tamano.png") });
  const generar = (await page.getByTestId("generar-bordado").boundingBox())!;
  const medida = await page.evaluate(() => {
    const p = document.querySelector<HTMLElement>('[data-testid="paso-4"]')!;
    const r = p.getBoundingClientRect();
    let n: HTMLElement | null = p;
    let scroll = false;
    while (n && n !== document.body) {
      const cs = getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1) {
        const s = n.getBoundingClientRect();
        scroll = s.top >= 0 && s.bottom <= innerHeight;
        break;
      }
      n = n.parentElement;
    }
    return { top: r.top, bottom: r.bottom, scroll, alto: innerHeight };
  });
  medida.alto = Math.min(medida.alto, generar.y);
  console.log(JSON.stringify(medida));
  expect((medida.top >= 0 && medida.bottom <= medida.alto) || medida.scroll).toBe(true);
});
