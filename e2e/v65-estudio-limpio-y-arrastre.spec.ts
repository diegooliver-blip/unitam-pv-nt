import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  clienteNuevo,
  elegirAlSoltar,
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
  await page.locator("button[data-bordar]").click();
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

/** Texto visible encima de la foto, salvo lo permitido: «Ver prenda completa» /
 *  «Acercar a …», la barra de la cámara − % + (DEFINIDO 2026-10-30) y la etiqueta
 *  «posición · medida» al pasar o tocar un bordado y el «%» discreto que aparece
 *  y se va (DEFINIDO 2026-11-23 noche, c1e1c31a). */
async function letrerosSobreLaFoto(page: Page) {
  return page.locator('[data-testid="prenda-activa"]').evaluate((caja) =>
    [...caja.querySelectorAll<HTMLElement>("*")]
      .filter((n) => n.children.length === 0 && (n.textContent ?? "").trim().length > 0)
      .filter((n) => n.getClientRects().length > 0 && !n.closest(".sr-only"))
      .filter(
        (n) =>
          !n.closest(
            '[data-testid="ver-prenda-completa"],[data-testid="acercar-a-la-zona"],[aria-label="Ver de cerca"],[data-testid="camara-de-la-prenda"],[data-testid="etiqueta-del-bordado"],[data-testid="zoom-nivel"]',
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
    /* Suelta fuera del centro del punto: el imán lo absorbe. Desde los puntos por
     * región (DEFINIDO 2026-11-24, `puntos-por-region.ts`) hay puntos vecinos a
     * < 60 px (p. ej. las regiones de la espalda), y a ~40 px la histéresis del
     * imán (`arrastre-destino.ts`) se queda con el vecino que cruzó el arrastre:
     * se suelta a ~11 px, sigue fuera del punto y prueba el imán. */
    const bx = b.x + b.width / 2 + 8;
    const by = b.y + b.height / 2 + 8;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 15, a.y + a.height / 2 - 15, { steps: 3 });
    await page.mouse.move(bx, by, { steps: 14 });
    await expect(page.locator(`[data-punto-parte="${parte}"][data-soltar-sobre]`)).toHaveCount(1);
    await page.mouse.up();
    /* Soltar en un punto de zona pregunta la posición exacta (Diego, 30-nov):
     * se elige la primera que ofrece. */
    await elegirAlSoltar(page, null);
    /* Cayó: el pedido cambió (suma la posición, o la espalda —una sola
     * posición por fila— se muda a la exacta del punto). */
    await expect
      .poll(
        async () => {
          /* La alarma de «posición poco usada» (2026-12-09) a veces tarda más
           * que la espera del ayudante común: se confirma en cuanto sale. */
          const si = page.getByTestId("alarma-posicion-confirmar");
          if (await si.isVisible()) await si.click();
          return (await claves(page)).join();
        },
        { message: `arrastre ${n + 1} a ${parte}` },
      )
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
      /* El escenario pasa bajo la barra del pie a propósito (8ff18db3, 23-nov: la
       * prenda no se achica; lo que importa no queda bajo la barra): se mide la
       * bandeja y la barra de la cámara, no la caja del escenario. */
      const barra = await page.getByRole("button", { name: /Generar mi bordado/i }).boundingBox();
      const tope = id === "prenda-activa" ? page.getByTestId("camara-de-la-prenda") : null;
      const q = tope ? (await tope.boundingBox())! : r;
      if (barra)
        expect(q.y + q.height, `${id} detrás de «Generar»`).toBeLessThanOrEqual(barra.y + 2);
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
      return {
        top: r.top,
        bottom: r.bottom,
        scrollTop: el.scrollTop,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        gen: gen?.top ?? null,
      };
    });
    expect(m.top).toBeGreaterThanOrEqual(0);
    /* «TAMAÑO Y AJUSTES» CON SCROLL PROPIO (DEFINIDO 2026-12-01, excepción a
     * 2026-11-24 noche 2 «sin doble scroll» sólo para este panel): el panel cabe
     * entre su tope y la barra de abajo; si su contenido es más alto, se recorre
     * adentro. Se comprueba que cabe y, abajo, que su primer y último control se
     * alcanzan a la vista y por encima de «Generar». */
    expect(m.bottom, "el panel cabe en la ventana").toBeLessThanOrEqual(h + 1);
    if (m.gen != null)
      expect(m.bottom, "el panel no pasa bajo la barra").toBeLessThanOrEqual(m.gen + 2);
    const controles = panel.locator("button:visible, input:visible, select:visible");
    const primero = controles.first();
    await primero.scrollIntoViewIfNeeded();
    await expect(primero).toBeInViewport({ ratio: 1 });
    const ultimo = controles.last();
    await ultimo.scrollIntoViewIfNeeded();
    await expect(ultimo).toBeInViewport({ ratio: 1 });
    const generar = await page.getByRole("button", { name: /Generar mi bordado/i }).boundingBox();
    if (generar) expect((await ultimo.boundingBox())!.y + 1).toBeLessThanOrEqual(generar.y);
    await page.screenshot({ path: info.outputPath(`tamano-abajo-${w}x${h}.png`) });
  });
}

/* NADA ENCIMA DE LA PREVISUALIZACIÓN (Diego, 2026-10-23): la bandeja de logos
 * no toca la tarjeta de la foto en ninguna de las cuatro pantallas reales
 * (1536×730 es la laptop de 24" con Windows al 125 %). */
test("la bandeja de logos no tapa la foto en los cuatro viewports", async ({ page }, info) => {
  await alEstudio(page);
  /* La bandeja encabeza el panel derecho desde el rediseño del 24-nov (f6a781ca,
   * DEFINIDO 2026-11-24 «panel derecho como ficha del bordado»); ya no es hija
   * del escenario. La regla —no tapar la foto— sigue. */
  const bandeja = page.getByTestId("logotipos-para-asignar").first();
  const foto = page.getByTestId("prenda-activa").first();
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
