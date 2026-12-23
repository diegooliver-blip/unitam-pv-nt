import { expect, test, type Page } from "@playwright/test";
import {
  aceptarConsentimiento,
  altaRapida,
  abrirTalla,
  alTamanoEnLaPrenda,
  cruzarElMarcado,
  entrar,
  aceptarLogotipo,
  logotipoListo,
} from "./entrar";

/* RESUMEN + FIRMA EN UNA PANTALLA (Diego, 2026-11-24). Sustituye el cierre en
 * dos pantallas «Pedido → Firma» (28-oct) y «Sí, así va» (06/23-oct). Mide los
 * toques reales (pointerdown con isTrusted) del recorrido cliente nuevo →
 * 1 prenda → logotipo nuevo de archivo → firma, hasta «Levantar el pedido»
 * habilitado. Consentimiento, firmar y levantar siguen siendo toques propios. */

test.beforeEach(({ page }) => cruzarElMarcado(page));

async function contarToques(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __toques: number };
    w.__toques = 0;
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (e.isTrusted) w.__toques++;
      },
      true,
    );
  });
}
const toques = (page: Page) =>
  page.evaluate(() => (window as unknown as { __toques: number }).__toques);

async function artePng(page: Page): Promise<string> {
  return page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 400;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 600, 400);
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(120, 110, 120, 180);
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(240, 110, 120, 180);
    return c.toDataURL("image/png");
  });
}

test("cierre24: resumen y firma en una pantalla, sin «Sí, así va»", async ({ page }) => {
  test.slow();
  await contarToques(page);
  /* Sin esto la página nunca sale de about:blank (falló 2 veces en estab). */
  await entrar(page);
  await altaRapida(page, "CLIENTE CIERRE");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("25");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 60_000 });
  await aceptarLogotipo(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /revisar y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 30_000 });
  const antesDelCierre = await toques(page);
  await seguir.click();

  /* Una sola pantalla: la hoja, la cinta del total y la firma, sin avance intermedio. */
  const cierre = page.getByTestId("cierre-subpaso");
  await expect(cierre).toHaveAttribute("data-pasos", "pedido firma");
  await expect(page.getByTestId("cierre-continuar")).toHaveCount(0);
  await expect(page.getByText("Sí, así va")).toHaveCount(0);
  /* Lo que la hoja ya traía se conserva: Super Fast, lista para todo, total. */
  await expect(page.getByTestId("total-del-cierre").first()).toBeVisible();
  const foto = process.env["CIERRE24_DIR"];
  const vp = page.viewportSize()!;
  if (foto) await page.screenshot({ path: `${foto}/cierre24-${vp.width}-arriba.png` });

  /* Super Fast y la lista para todo viven en la hoja (24-nov), sobre la firma. */
  const fast = page.getByTestId("hoja-pedido-fast").first();
  await fast.scrollIntoViewIfNeeded();
  await expect(fast).toBeVisible();
  await expect(page.getByTestId("hoja-lista-para-todo").first()).toBeVisible();
  if (foto) await page.screenshot({ path: `${foto}/cierre24-${vp.width}-fast-lista.png` });

  /* La firma, bajo la cinta del total, en la misma pantalla. */
  const firmar = page.getByTestId("cierre-firmar");
  await firmar.scrollIntoViewIfNeeded();
  const cinta = (await page.locator(".cierre-tela__columna-total").boundingBox())!;
  expect((await firmar.boundingBox())!.y).toBeGreaterThan(cinta.y);
  if (foto) await page.screenshot({ path: `${foto}/cierre24-${vp.width}-firma.png` });

  /* Nada viene marcado: consentimiento, firmar y trazo, cada uno su toque. */
  const levantar = page.locator("[data-levantar]");
  await expect(levantar).toBeDisabled();
  await aceptarConsentimiento(page);
  await page.getByTestId("firmar-el-pedido").click();
  const lienzo = page.locator("canvas.touch-none").first();
  await expect(lienzo).toBeVisible({ timeout: 20_000 });
  await lienzo.scrollIntoViewIfNeeded();
  const c = (await lienzo.boundingBox())!;
  await page.mouse.move(c.x + 30, c.y + c.height / 2);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width - 40, c.y + c.height / 2 - 18, { steps: 12 });
  await page.mouse.up();
  await page.getByTestId("firma-lista").click();
  await levantar.scrollIntoViewIfNeeded();
  if (foto) await page.screenshot({ path: `${foto}/cierre24-${vp.width}-firmado.png` });

  const total = await toques(page);
  /* +1: el toque de «Levantar el pedido» que aquí no se da (no se levantan pedidos). */
  console.log(
    `TOQUES cierre24 ${vp.width}x${vp.height}: recorrido=${total + 1} cierre=${total - antesDelCierre + 1}`,
  );
  /* Del Modelado al levantar: «Revisar y firmar», casilla, firmar, trazo, «Listo»,
   * levantar. El sexto es «Listo» de la firma de varios trazos (comentario 10,
   * DEFINIDO-POR-DIEGO.md: «Levantar el dedo no termina la firma: "Listo" la da
   * por buena»; «Listo» es parte del tap «firmar»). Antes eran 5. */
  expect(total - antesDelCierre + 1).toBeLessThanOrEqual(6);
});
