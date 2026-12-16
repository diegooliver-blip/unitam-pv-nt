import { expect, test } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  alTamanoEnLaPrenda,
  clienteNuevo,
  confirmarPosicionPocoUsada,
  elegirAlSoltar,
} from "./entrar";

/* v62 · MANGA NO ES PUÑO (Diego, 2026-10-23: «las MANGAS son a la altura de
 * los HOMBROS y los PUÑOS son literal en la MUÑECA»).
 *
 * En manga larga, de frente: el punto de la manga va arriba (hombro/bíceps) y
 * el del puño abajo (muñeca), los dos del lado de la foto que corresponde a
 * quien porta la prenda (su derecha cae a la IZQUIERDA de la foto). Cada uno
 * tiene su nombre, y soltar un logotipo en el puño lo pone en el puño aunque la
 * manga ya lleve uno. En manga corta hay manga y no hay puño. */

test.beforeEach(() => test.slow());

async function alEstudio(page: import("@playwright/test").Page, prenda: string) {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill(prenda);
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await enReposo(page);
}

/** Colocar acerca la prenda 1.6 s y regresa sola (DEFINIDO 2026-10-30): los
 *  puntos se miden y se apuntan con la prenda entera. */
async function enReposo(page: import("@playwright/test").Page) {
  await expect(page.locator('.prenda-lente[data-acercada="si"]')).toHaveCount(0, {
    timeout: 5_000,
  });
}

/** Centro del punto en % de la caja de coordenadas de la foto. */
async function enLaFoto(page: import("@playwright/test").Page, nombre: string) {
  const punto = page.locator(
    `[data-testid="posicion-libre-en-la-prenda"][data-posicion="${nombre}"]`,
  );
  await expect(punto).toHaveCount(1);
  const caja = (await page.locator(".prenda-coordenadas").first().boundingBox())!;
  const b = (await punto.boundingBox())!;
  return {
    x: ((b.x + b.width / 2 - caja.x) / caja.width) * 100,
    y: ((b.y + b.height / 2 - caja.y) / caja.height) * 100,
  };
}

/* Soltar en una zona con 2 o más subposiciones libres PREGUNTA la exacta junto
 * al dedo (DEFINIDO 2026-11-25 noche, «Soltar pregunta la posición exacta»):
 * se elige `clave` si se da; si no, la primera (la más usada). */
async function arrastrarA(page: import("@playwright/test").Page, nombre: string, clave?: string) {
  const logo = page.getByTestId("logotipo-para-asignar").first();
  const destino = page.locator(
    `[data-testid="posicion-libre-en-la-prenda"][data-posicion="${nombre}"]`,
  );
  await enReposo(page);
  const a = (await logo.boundingBox())!;
  const b = (await destino.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 20, a.y + a.height / 2 - 20, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
  /* Sin menú (una sola subposición libre) la alarma «Posición poco usada»
   * (9-dic-2026) sale directa: se confirma, como lo haría quien atiende. */
  if (!(await elegirAlSoltar(page, clave ? null : nombre, clave)))
    await confirmarPosicionPocoUsada(page);
}

/** El atajo de la cámara: «Ver prenda completa» mientras está acercada y
 *  «Acercar a …» cuando ya regresó sola (DEFINIDO 2026-10-30). */
const zonaDeLaCamara = '[data-testid="ver-prenda-completa"],[data-testid="acercar-a-la-zona"]';

const elecciones = (page: import("@playwright/test").Page) =>
  page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
      partidas: { renglones: { elecciones: Record<string, unknown> }[] }[];
    } | null;
    return Object.keys(g?.partidas[0]?.renglones[0]?.elecciones ?? {});
  });

for (const [prenda, archivo] of [
  ["CACSML0A2203C", "camisa"],
  /* BLCSML0A2003D quedó sin tallas vivas en el ERP (2-dic): blusa ML hermana. */
  ["BLCSML0B5501D", "blusa"],
] as const) {
  test(`${archivo} manga larga: manga en el hombro, puño en la muñeca, cada uno con su nombre`, async ({
    page,
  }, info) => {
    await alEstudio(page, prenda);
    await page.waitForTimeout(800);
    await page.screenshot({ path: info.outputPath(`${archivo}-frente.png`) });
    for (const lado of ["derecha", "izquierda"] as const) {
      const manga = await enLaFoto(page, `Manga ${lado}`);
      const puno = await enLaFoto(page, `Puño ${lado === "derecha" ? "derecho" : "izquierdo"}`);
      /* Manga arriba (hombro/bíceps), puño abajo (muñeca). */
      expect(manga.y).toBeLessThan(45);
      expect(puno.y).toBeGreaterThan(65);
      /* Lado de quien la porta: su derecha, a la izquierda de la foto. */
      if (lado === "derecha") expect(Math.max(manga.x, puno.x)).toBeLessThan(50);
      else expect(Math.min(manga.x, puno.x)).toBeGreaterThan(50);
    }

    /* Manga primero, luego el puño del mismo lado: los dos quedan. */
    const antes = await elecciones(page);
    await arrastrarA(page, "Manga derecha");
    await expect.poll(async () => (await elecciones(page)).length).toBe(antes.length + 1);
    const conManga = await elecciones(page);
    await expect(page.locator(zonaDeLaCamara).first()).toHaveAttribute(
      "data-zona",
      "Manga derecha",
    );
    await page
      .getByTestId("ver-prenda-completa")
      .click({ timeout: 1_000 })
      .catch(() => {});
    await page.locator('[data-testid="vistas-de-la-prenda"] button[title="Frente"]').click();
    const punto = page.locator(
      '[data-testid="posicion-libre-en-la-prenda"][data-posicion="Puño derecho"]',
    );
    const clavePuno = (await punto.getAttribute("data-clave"))!;
    /* El bordado del puño se pinta DURANTE el acercamiento (1.6 s) y, en la
     * camisa, de frente ya no (su región es la vista lateral). En una máquina
     * lenta la aserción llegaba ya de regreso: se registra si llegó a pintarse. */
    await page.evaluate(() => {
      const w = window as unknown as { __punoPintado: boolean };
      w.__punoPintado = false;
      const sel =
        '[data-posicion="Puño derecho"]:is([data-testid="bordado-en-la-prenda"], [data-testid="posicion-enfocada-en-la-prenda"])';
      new MutationObserver(() => {
        if (document.querySelector(sel)) w.__punoPintado = true;
      }).observe(document.body, { subtree: true, childList: true, attributes: true });
    });
    await arrastrarA(page, "Puño derecho", clavePuno);
    await expect.poll(() => elecciones(page)).toContain(clavePuno);
    for (const k of conManga) expect(await elecciones(page)).toContain(k);
    /* El acercamiento y el bordado dicen «Puño derecho» (sin etiqueta sobre la
     * foto desde el 2026-10-23: la información vive en el panel). */
    await expect(page.locator(zonaDeLaCamara).first()).toHaveAttribute("data-zona", "Puño derecho");
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as { __punoPintado: boolean }).__punoPintado),
      )
      .toBe(true);
    await page.waitForTimeout(800);
    await page.screenshot({ path: info.outputPath(`${archivo}-acercamiento-puno.png`) });
    /* Regresa solo a los 1.6 s (DEFINIDO 2026-10-30); tocar sólo si sigue acercada. */
    await page
      .getByTestId("ver-prenda-completa")
      .click({ timeout: 1_000 })
      .catch(() => {});
    await expect(page.locator('.prenda-lente[data-acercada="si"]')).toHaveCount(0, {
      timeout: 5_000,
    });
    await page.screenshot({ path: info.outputPath(`${archivo}-manga-y-puno.png`) });
    /* Al regresar, la prenda vuelve a la vista en que se soltó (DEFINIDO
     * 2026-10-30). En la camisa el puño es región de la vista LATERAL
     * (`pvuVistasTiposPrenda`, puntos por región 2026-11-24): de frente no se
     * dibuja, pero sigue puesto y su miniatura lo enseña. */
    await expect(
      page
        .locator(
          '[data-posicion="Puño derecho"]:is([data-testid="bordado-en-la-prenda"], [data-testid="posicion-enfocada-en-la-prenda"], [data-testid="bordado-en-miniatura"])',
        )
        .first(),
    ).toBeAttached();
    await expect.poll(() => elecciones(page)).toContain(clavePuno);
  });
}

test("polo manga corta: manga en el hombro y sin puño", async ({ page }, info) => {
  await alEstudio(page, "PLCSTPCJ6341C");
  await page.waitForTimeout(800);
  await page.screenshot({ path: info.outputPath("polo-frente.png") });
  const der = await enLaFoto(page, "Manga derecha");
  const izq = await enLaFoto(page, "Manga izquierda");
  expect(der.y).toBeLessThan(45);
  expect(izq.y).toBeLessThan(45);
  expect(der.x).toBeLessThan(50);
  expect(izq.x).toBeGreaterThan(50);
  await expect(
    page.locator('[data-testid="posicion-libre-en-la-prenda"][data-posicion^="Puño"]'),
  ).toHaveCount(0);
});
