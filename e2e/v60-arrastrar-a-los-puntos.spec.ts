import { expect, test } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  clienteNuevo,
  elegirAlSoltar,
} from "./entrar";
import { vigilarAcercamiento } from "./vigilar-acercamiento";

/** «Posición poco usada: revísala» (9-dic-2026) puede tardar más que la espera
 *  corta del ayudante común: aquí se le da tiempo y se confirma si sale. */
async function confirmarSiEsPocoUsada(page: import("@playwright/test").Page) {
  const si = page.getByTestId("alarma-posicion-confirmar");
  if (
    await si
      .waitFor({ state: "visible", timeout: 2500 })
      .then(() => true)
      .catch(() => false)
  )
    await si.click();
}

/* v60 · PUNTOS VERDES Y ARRASTRAR (Diego, 2026-10-23).
 *
 * En el estudio, con el logotipo ya puesto, la prenda enseña sus puntos verdes
 * libres sin tener que ir a «Dónde va», la tira de logotipos está abajo, y
 * arrastrar un logotipo de la tira a un punto lo pone ahí (el toque sigue). */

test.beforeEach(() => test.slow());

async function alEstudio(page: import("@playwright/test").Page) {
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
}

test("de espalda, 3 puntos verdes (regiones del ERP) y arrastrar a uno lo pone en su posición exacta", async ({
  page,
}, info) => {
  await alEstudio(page);
  await page.screenshot({ path: info.outputPath("frente.png") });
  await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Espalda"]').click();
  const libres = page.getByTestId("posicion-libre-en-la-prenda");
  const pendientes = page.getByTestId("espalda-punto-pendiente");
  /* La polo trae 3 regiones atrás (18, 19, 21) y las 3 tienen punto medido. */
  await expect(libres).toHaveCount(3);
  await expect(pendientes).toHaveCount(0);
  /* Verdes y latiendo en reposo (token de éxito), no anillos blancos. La
   * suite corre con movimiento reducido; aquí se mide como en la tablet. */
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const estilo = await libres
    .first()
    .locator(".prenda-libre__punto")
    .evaluate((el) => {
      const c = getComputedStyle(el);
      return { fondo: c.backgroundColor, anim: c.animationName };
    });
  expect(estilo.fondo).not.toMatch(/rgba?\(255, 255, 255|transparent|rgba\(0, 0, 0, 0\)/);
  expect(estilo.anim).toContain("estudio-latido");
  const conClave = libres.and(page.locator("[data-clave]"));
  expect(await conClave.count()).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(libres.first()).toBeVisible();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: info.outputPath("espalda.png") });

  const destino = conClave.last();
  const clave = (await destino.getAttribute("data-clave"))!;
  const logo = page.getByTestId("logotipo-para-asignar").first();
  const a = (await logo.boundingBox())!;
  const b = (await destino.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 - 20, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
  /* Soltar o tocar un punto pregunta la posición exacta (30-nov / 4-dic). */
  await elegirAlSoltar(page, null, clave);
  await confirmarSiEsPocoUsada(page);
  /* Queda puesto en ESA posición exacta del ERP, no en la de la fila. */
  await expect
    .poll(() =>
      page.evaluate(() => {
        const g = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
          partidas: { renglones: { elecciones: Record<string, unknown> }[] }[];
        } | null;
        return Object.keys(g?.partidas[0]?.renglones[0]?.elecciones ?? {});
      }),
    )
    .toContain(clave);

  /* OLA 24-NOV (Diego, orden 9): sin botonera de posiciones; la posición se
   * elige sobre el punto verde (menú del punto, v56). */
  await expect(page.locator('[data-testid^="mas-posiciones-"]')).toHaveCount(0);
  /* Sin leyenda roja por fila (Diego, 2026-10-23 tarde). */
  await expect(page.getByTestId("medida-maxima-de-la-posicion")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("posicion.png") });
});

test("arrastrar el logotipo de la tira a un punto verde lo pone ahí", async ({ page }) => {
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

  const puestos = page.locator(
    '[data-testid="bordado-en-la-prenda"], [data-testid="posicion-enfocada-en-la-prenda"]',
  );
  await expect(puestos).toHaveCount(1);
  const libres = page.getByTestId("posicion-libre-en-la-prenda");
  /* TODOS los principales de frente por defecto (2026-10-23): pecho, cuellos
   * y también las dos mangas (medidas en el frente de la polo). */
  for (const n of [
    "Pecho derecho",
    "Cuello derecho",
    "Cuello izquierdo",
    "Manga derecha",
    "Manga izquierda",
  ])
    await expect(libres.and(page.locator(`[data-posicion="${n}"]`))).toHaveCount(1);
  /* La polo es de manga corta: sin puño, sin punto de puño. */
  await expect(libres.and(page.locator('[data-posicion^="Puño"]'))).toHaveCount(0);

  const logo = page.getByTestId("logotipo-para-asignar").first();
  await expect(logo).toBeVisible();
  const destino = libres.first();
  const nombre = await destino.getAttribute("data-posicion");
  await expect(destino).toHaveAttribute("data-soltar-parte", nombre!);
  const a = (await logo.boundingBox())!;
  const b = (await destino.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 - 20, { steps: 4 });
  /* El fantasma sigue al puntero EN PANTALLA (no desplazado por el muelle). */
  const fantasma = page.getByTestId("logotipo-arrastrado");
  await expect(fantasma).toBeVisible();
  const f1 = (await fantasma.boundingBox())!;
  expect(Math.abs(f1.x + f1.width / 2 - (a.x + a.width / 2 + 20))).toBeLessThan(40);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  const f2 = (await fantasma.boundingBox())!;
  expect(Math.abs(f2.x + f2.width / 2 - (b.x + b.width / 2))).toBeLessThan(40);
  /* El punto destino reacciona. */
  await expect(destino).toHaveAttribute("data-soltar-sobre", "si");
  await page.mouse.up();
  await expect(fantasma).toHaveCount(0);
  /* Soltar o tocar un punto pregunta la posición exacta (30-nov / 4-dic). */
  await elegirAlSoltar(page, nombre);
  await expect(puestos).toHaveCount(2);
});

for (const [prenda, parte, archivo] of [
  /* Camisa de caballero de MANGA LARGA, por SKU (`manga: "larga"` en su
   * calibración): tiene puño de frente. */
  ["CACSML0A2203C", "Puño derecho", "acercamiento-puno.png"],
  ["POLO UNITAM", "Cuello derecho", "acercamiento-cuello.png"],
] as const) {
  test(`acercamiento a ${parte}: la cámara va a la zona y regresa a la prenda completa`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await clienteNuevo(page, "CLIENTE DE PRUEBA");
    await page.getByPlaceholder(/Buscar: playera, polo/i).fill(prenda);
    await page.locator("img[src*='/prendas/']").first().click();
    await (await abrirTalla(page)).fill("1");
    await page.locator("button[data-bordar]").click();
    await page.getByTestId("ver-indice").click();
    await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
    await page
      .locator('[data-testid="de-donde-sale"] ul button')
      .first()
      .click({ timeout: 15_000 });
    await aceptarRecodificacionSiAparece(page);
    await alTamanoEnLaPrenda(page, "Pecho izquierdo");
    const punto = page.locator(
      `[data-testid="posicion-libre-en-la-prenda"][data-posicion="${parte}"]`,
    );
    await expect(punto).toHaveCount(1);
    /* Colocar el pecho acerca la prenda 1.6 s (DEFINIDO 2026-10-30): el punto se
     * mide con la prenda entera, no dentro de ese acercamiento. */
    await expect(page.locator('.prenda-lente[data-acercada="si"]')).toHaveCount(0, {
      timeout: 5_000,
    });
    const p0 = (await punto.boundingBox())!;
    const seAcerco = await vigilarAcercamiento(page);
    await punto.click();
    /* Soltar o tocar un punto pregunta la posición exacta (30-nov / 4-dic). */
    await elegirAlSoltar(page, parte);
    const completa = page.getByTestId("ver-prenda-completa");
    /* Lo que salga primero: la alarma de poco usada (se confirma) o ya el
     * acercamiento, que regresa solo a los 1.6 s y no espera a nadie. */
    const alarma = page.getByTestId("alarma-posicion-confirmar");
    await alarma
      .or(completa)
      .first()
      .waitFor({ state: "visible", timeout: 5000 })
      .catch(() => {});
    if (await alarma.isVisible()) await alarma.click();
    /* La cámara se ACERCÓ (vigilante: dura 1.6 s y regresa sola; con la
     * máquina cargada el regreso puede llegar antes que esta línea). */
    await expect.poll(seAcerco, { timeout: 10_000 }).toBe(true);
    if (await completa.isVisible()) {
      await page.screenshot({ path: info.outputPath(archivo) });
      /* Con el zoom, los puntos libres van en la misma lente que la foto. */
      expect(
        await page.locator(".prenda-lente [data-testid='posicion-libre-en-la-prenda']").count(),
      ).toBe(await page.getByTestId("posicion-libre-en-la-prenda").count());
    }
    /* El acercamiento a manga/puño/cuello REGRESA SOLO a los 1.6 s (DEFINIDO
     * 2026-10-30, «Soltar en manga o puño ya no deja la cámara fija»): si aún
     * está, se toca «Ver prenda completa»; si ya regresó, no hay que tocar nada. */
    await completa.click({ timeout: 1_000 }).catch(() => {});
    await expect(page.locator('.prenda-lente[data-acercada="si"]')).toHaveCount(0, {
      timeout: 5_000,
    });
    await page.waitForTimeout(700);
    /* El logotipo cae EXACTAMENTE en el punto verde que se tocó. */
    const marca = page.locator(
      `[data-testid="posicion-enfocada-en-la-prenda"][data-posicion="${parte}"]`,
    );
    /* El puño se dibuja en su vista lateral (medida ahí, dentro de su fila
     * «Manga»); el cuello, de frente, sobre su punto. */
    if (parte.startsWith("Cuello")) {
      const m = (await marca.boundingBox())!;
      expect(Math.abs(m.x + m.width / 2 - (p0.x + p0.width / 2))).toBeLessThan(6);
      expect(Math.abs(m.y + m.height / 2 - (p0.y + p0.height / 2))).toBeLessThan(6);
    }
    await page.getByTestId("acercar-a-la-zona").click();
    await expect(completa).toBeVisible();
  });
}
