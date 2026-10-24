import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  clienteNuevo,
} from "./entrar";

/* v65 · ESTUDIO LIMPIO, ARRASTRE CON IMÁN Y PANEL COMPLETO (Diego, 2026-10-23).
 *
 *  - Sin leyenda roja por fila y nada encima de la foto salvo pantalla
 *    completa, «Ver prenda completa» y los puntos verdes.
 *  - 10 arrastres seguidos (frente y espalda) soltando cerca del punto caen
 *    en él; soltar lejos no asigna nada.
 *  - «Tamaño y ajustes» se recorre de arriba (primera posición) a abajo. */

test.beforeEach(() => test.slow());

async function alEstudio(page: Page) {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
}

const claves = (page: Page) =>
  page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
      partidas: { renglones: { elecciones: Record<string, unknown> }[] }[];
    } | null;
    return Object.keys(g?.partidas[0]?.renglones[0]?.elecciones ?? {});
  });

/** Texto visible encima de la foto, salvo los dos botones permitidos. */
async function letrerosSobreLaFoto(page: Page) {
  return page.locator('[data-testid="prenda-activa"]').evaluate((caja) =>
    [...caja.querySelectorAll<HTMLElement>("*")]
      .filter((n) => n.children.length === 0 && (n.textContent ?? "").trim().length > 0)
      .filter((n) => n.getClientRects().length > 0 && !n.closest(".sr-only"))
      .filter(
        (n) =>
          !n.closest(
            '[data-testid="ver-prenda-completa"],[data-testid="acercar-a-la-zona"],[aria-label="Ver de cerca"]',
          ),
      )
      .map((n) => n.textContent!.trim()),
  );
}

test("nada encima de la foto y sin leyenda roja", async ({ page }, info) => {
  await alEstudio(page);
  await expect(page.getByTestId("medida-maxima-de-la-posicion")).toHaveCount(0);
  await expect(page.getByTestId("espalda-punto-pendiente")).toHaveCount(0);
  expect(await letrerosSobreLaFoto(page)).toEqual([]);
  await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Espalda"]').click();
  await page.waitForTimeout(400);
  expect(await letrerosSobreLaFoto(page)).toEqual([]);
  await page.screenshot({ path: info.outputPath("despues-espalda.png") });
  await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Frente"]').click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath("frente-limpio-1920x1080.png") });
});

/* Desde la bandeja, un punto libre AGREGA la posición aunque el mismo logotipo
 * ya esté en otra de la misma fila (regla del 2026-10-23). */
test("10 arrastres seguidos con imán, frente y espalda, sin una falla", async ({ page }, info) => {
  await alEstudio(page);
  const logo = page.getByTestId("logotipo-para-asignar").first();
  const vistas = ["Frente", "Espalda"];
  for (let n = 0; n < 10; n++) {
    const vista = vistas[n % 2]!;
    await page.locator(`[data-testid="vistas-de-la-prenda"] button[title="${vista}"]`).click();
    await page.waitForTimeout(300);
    const libres = page.getByTestId("posicion-libre-en-la-prenda");
    let total = await libres.count();
    if (total === 0) {
      /* Sin libres en esta vista: se quita lo puesto aquí para seguir. */
      const puesto = page
        .locator(
          '[data-testid="bordado-en-la-prenda"],[data-testid="posicion-enfocada-en-la-prenda"]',
        )
        .last();
      await puesto.click({ button: "right" });
      await page.getByTestId("menu-del-bordado").getByTestId("quitar-en-la-prenda").click();
      await page.waitForTimeout(300);
      total = await libres.count();
    }
    /* El acercamiento del arrastre anterior regresa solo (2026-10-24): se apunta
     * con la prenda entera. */
    await expect(page.locator('.prenda-lente[data-al-soltar="si"]')).toHaveCount(0, {
      timeout: 5_000,
    });
    expect(total, `vista ${vista}`).toBeGreaterThan(0);
    const destino = libres.nth(n % total);
    const parte = (await destino.getAttribute("data-soltar-parte"))!;
    const antes = (await claves(page)).join();
    const a = (await logo.boundingBox())!;
    const b = (await destino.boundingBox())!;
    /* Suelta a ~40 px del centro del punto: el imán lo absorbe. */
    const bx = b.x + b.width / 2 + 28;
    const by = b.y + b.height / 2 + 28;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 15, a.y + a.height / 2 - 15, { steps: 3 });
    await page.mouse.move(bx, by, { steps: 14 });
    await expect(page.locator(`[data-punto-parte="${parte}"][data-soltar-sobre]`)).toHaveCount(1);
    await page.mouse.up();
    /* Cayó: el pedido cambió (suma la posición, o la espalda —una sola
     * posición por fila— se muda a la exacta del punto). */
    await expect
      .poll(async () => (await claves(page)).join(), { message: `arrastre ${n + 1} a ${parte}` })
      .not.toBe(antes);
  }
  await page.screenshot({ path: info.outputPath("despues-arrastres.png") });

  /* Soltar lejos de todo punto: no se asigna nada. */
  const antes = await claves(page);
  const a = (await logo.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 400, a.y - 30, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  expect(await claves(page)).toEqual(antes);
});

/* La ventana útil real de Diego: laptop de 24" a 1920×1080 con Windows al
 * 125 % y la barra del navegador ≈ 1536×730 px CSS. */
for (const [w, h] of [
  [1920, 1080],
  [1920, 950],
  [1600, 780],
  [1536, 730],
] as const) {
  test(`«Tamaño y ajustes» se recorre completo a ${w}×${h}`, async ({ page }, info) => {
    await alEstudio(page);
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(400);
    await page.screenshot({ path: info.outputPath(`posicion-${w}x${h}.png`) });
    /* La foto y la bandeja caben sin desplazar la página. */
    for (const id of ["prenda-activa", "logotipos-para-asignar"]) {
      const r = (await page.getByTestId(id).first().boundingBox())!;
      expect(r.y, id).toBeGreaterThanOrEqual(0);
      expect(r.y + r.height, id).toBeLessThanOrEqual(h);
      const barra = await page.getByRole("button", { name: /Generar mi bordado/i }).boundingBox();
      if (barra)
        expect(r.y + r.height, `${id} detrás de «Generar»`).toBeLessThanOrEqual(barra.y + 2);
    }
    await page.getByRole("tab", { name: /Tamaño y ajustes/ }).click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: info.outputPath(`tamano-${w}x${h}.png`) });
    const panel = page.getByTestId("paso-4");
    const m = await panel.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const gen = document
        .querySelector<HTMLElement>("button:is([data-testid='generar-bordado'])")
        ?.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, scrollTop: el.scrollTop, gen: gen?.top ?? null };
    });
    expect(m.top).toBeGreaterThanOrEqual(0);
    expect(m.bottom).toBeLessThanOrEqual(h);
    const generar = await page.getByRole("button", { name: /Generar mi bordado/i }).boundingBox();
    if (generar) expect(m.bottom).toBeLessThanOrEqual(generar.y);
    expect(m.scrollTop).toBe(0);
    const controles = panel.locator("button:visible, input:visible, select:visible");
    const primero = controles.first();
    await primero.scrollIntoViewIfNeeded();
    await expect(primero).toBeInViewport({ ratio: 1 });
    const ultimo = controles.last();
    await ultimo.scrollIntoViewIfNeeded();
    await expect(ultimo).toBeInViewport({ ratio: 1 });
    if (generar) expect((await ultimo.boundingBox())!.y + 1).toBeLessThanOrEqual(generar.y);
    await page.screenshot({ path: info.outputPath(`tamano-abajo-${w}x${h}.png`) });
  });
}

/* NADA ENCIMA DE LA PREVISUALIZACIÓN (Diego, 2026-10-23): la bandeja de logos
 * no toca la tarjeta de la foto en ninguna de las cuatro pantallas reales
 * (1536×730 es la laptop de 24" con Windows al 125 %). */
test("la bandeja de logos no tapa la foto en los cuatro viewports", async ({ page }, info) => {
  await alEstudio(page);
  const bandeja = page.locator(".estudio-prenda-grande > .logos-mini");
  const foto = page.locator('.estudio-prenda-grande > [data-testid="prenda-activa"]');
  for (const [width, height] of [
    [1920, 1080],
    [1920, 950],
    [1600, 780],
    [1536, 730],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(400);
    await expect(bandeja).toBeVisible();
    const b = (await bandeja.boundingBox())!;
    const f = (await foto.boundingBox())!;
    const seEnciman =
      b.x < f.x + f.width && f.x < b.x + b.width && b.y < f.y + f.height && f.y < b.y + b.height;
    expect(
      seEnciman,
      `${width}×${height}: bandeja ${JSON.stringify(b)} foto ${JSON.stringify(f)}`,
    ).toBe(false);
    /* La foto no se encoge a nada por reservar la bandeja. */
    expect(f.height, `${width}×${height}`).toBeGreaterThan(200);
    await page.screenshot({ path: info.outputPath(`bandeja-${width}x${height}.png`) });
    if (process.env.CAPTURAS && width === 1536)
      await page.screenshot({ path: `${process.env.CAPTURAS}/v65-bandeja-1536x730.png` });
  }
});
