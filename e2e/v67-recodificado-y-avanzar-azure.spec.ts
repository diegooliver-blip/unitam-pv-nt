import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  aceptarRecodificacionSiAparece,
  clienteNuevo,
  elegirAlSoltar,
  sinCompuertaPorOmision,
} from "./entrar";

/* v67 · EL 4.1 DEL LOGOTIPO DE LA BASE Y AVANZAR EN AZURE (Diego, 2026-10-24).
 *  - Logotipo de la base (recodificado): vista grande; sin «Cambiar logotipo»;
 *    «Ajustar logotipo» ya no (2026-11-13); «+ Agrega otro logotipo» flotante;
 *    «Siguiente: dónde va» grande y azure.
 *  - Todo botón de avanzar es azure (`data-avanza`).
 *  - Arrastrar a una posición OCUPADA (pecho izquierdo) la reemplaza, también
 *    desde «Tamaño y ajustes»; los círculos de las ocupadas se apagan.
 *  - Alto/ancho más chicos y «¿Algo más específico?» más grande.
 *  - Posición marcada sin logotipo: «Generar» pregunta antes (Sí asigna). */

test.use({ viewport: { width: 1536, height: 730 } });
test.beforeEach(() => test.slow());
const AZURE = "rgb(25, 121, 195)";
const fondo = (page: Page, sel: string) =>
  page
    .locator(sel)
    .first()
    .evaluate((b) => getComputedStyle(b).backgroundColor);

async function logoDeLaBase(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
}

test("4.1 del logotipo de la base: vista grande, sin Ajustar logotipo, + flotante y Siguiente azure", async ({
  page,
}) => {
  await logoDeLaBase(page);
  const vista = page.getByTestId("vista-del-logotipo-elegido");
  await expect(vista).toBeVisible();
  expect((await vista.boundingBox())!.height).toBeGreaterThanOrEqual(150);
  await expect(page.getByText("Cambiar logotipo")).toHaveCount(0);
  /* «Ajustar logotipo» se retiró con su «Ajuste del bordado» (Diego, 2026-11-13);
   * en su lugar, quitarlo de esta posición. */
  await expect(page.getByTestId("abrir-hilos")).toHaveCount(0);
  await expect(page.getByText("Ajustar logotipo", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Ajuste del bordado")).toHaveCount(0);
  await expect(page.getByTestId("quitar-de-la-posicion")).toHaveCount(1);
  const otro = page.getByTestId("agregar-otro-logotipo");
  await expect(otro).toHaveAccessibleName("Agregar otro logotipo");
  await expect(otro.locator(".agregar-otro__leyenda")).toHaveText("Agrega otro logotipo");
  const seguir = page.getByTestId("siguiente-al-tamano");
  expect(await fondo(page, '[data-testid="siguiente-al-tamano"]')).toBe(AZURE);
  /* Desde 2026-12-01 (noche) vive en la barra única de abajo, de un renglón:
   * botón de 48 px (blanco de dedo), ya no la bandeja de 64 px. */
  expect(await seguir.evaluate((b) => !!b.closest(".estudio-acciones"))).toBe(true);
  expect((await seguir.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  await page.screenshot({ path: test.info().outputPath("v67-recodificado.png") });
});

test("estudio: arrastrar a pecho izquierdo (libre y luego ocupado) desde Tamaño y ajustes", async ({
  page,
}) => {
  await logoDeLaBase(page);
  await page.getByTestId("siguiente-al-tamano").click();
  await expect(page.getByTestId("logotipo-para-asignar").first()).toBeVisible();
  await page.locator(".estudio-pestana", { hasText: "Tamaño y ajustes" }).click();
  await page.waitForTimeout(400);
  const pecho = page.locator('[data-punto-parte="Pecho izquierdo"]').first();
  const arrastrar = async () => {
    await expect(page.locator(".prenda-lente[data-al-soltar='si']")).toHaveCount(0, {
      timeout: 5_000,
    });
    const a = (await page.getByTestId("logotipo-para-asignar").first().boundingBox())!;
    const b = (await pecho.boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 15, a.y + a.height / 2 - 15, { steps: 3 });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 14 });
    await expect(
      page.locator('[data-punto-parte="Pecho izquierdo"][data-soltar-sobre]'),
    ).toHaveCount(1);
    await page.mouse.up();
    /* Soltar pregunta la posición exacta del pecho LIBRE (DEFINIDO 2026-11-25
     * noche); en el pecho ya OCUPADO no hay pregunta y la prenda se acerca 1.6 s
     * al soltar. Se espera lo que pase primero —el menú o el acercamiento—, no
     * los 2 s de `elegirAlSoltar` a ciegas, que se comían el acercamiento. */
    const menu = page.getByTestId("menu-del-punto");
    const acercada = page.locator(".prenda-lente[data-al-soltar='si']");
    await expect(menu.or(acercada).first()).toBeVisible();
    if (await menu.isVisible()) await elegirAlSoltar(page, "Pecho izquierdo");
    await expect(acercada).toHaveCount(1);
  };
  await arrastrar();
  /* Ya ocupado: su círculo se apaga… */
  const ocupada = page.locator(
    '[data-testid="posicion-ocupada-en-la-prenda"][data-posicion="Pecho izquierdo"]',
  );
  await expect(ocupada).toHaveCount(1);
  expect(await ocupada.evaluate((n) => getComputedStyle(n).opacity)).toBe("0");
  /* …y aun así recibe otro arrastre (el fallo que reportó Diego). */
  await arrastrar();

  /* Alto/ancho GRANDES desde v47 (Diego, 2-dic: «Tamaño y ajustes mal
   * dimensionado, no se puede ajustar nada») y la nota grande. */
  const campo = page.getByTestId("medida-libre-alto");
  if (await campo.count())
    expect((await campo.first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect((await page.getByTestId("nota-del-bordado").boundingBox())!.height).toBeGreaterThanOrEqual(
    56,
  );
  expect(await fondo(page, '[data-testid="generar-bordado"]')).toBe(AZURE);
});

test("posición marcada sin logotipo: pregunta y «Sí» se la asigna", async ({ page }) => {
  await logoDeLaBase(page);
  await page.getByTestId("siguiente-al-tamano").click();
  await expect(page.getByTestId("logotipo-para-asignar").first()).toBeVisible();
  /* Una posición marcada sin logotipo (la deja así, p. ej., la hoja de la
   * prenda o un pedido anterior): se escribe en el borrador y se recarga. */
  await page.locator(".estudio-pestana", { hasText: "Tamaño y ajustes" }).click();
  await page.waitForTimeout(400);
  /* SUBIR NO ES ASIGNAR (Diego, 2026-10-26): el logotipo de la base ya no
   * llega puesto en ninguna parte, así que para tener DOS posiciones se
   * arrastra a dos puntos libres (antes bastaba uno: el otro venía solo). */
  const soltarEn = async (libre: ReturnType<Page["locator"]>) => {
    const a = (await page.getByTestId("logotipo-para-asignar").first().boundingBox())!;
    const b = (await libre.boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 15, a.y + a.height / 2 - 15, { steps: 3 });
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 14 });
    await page.mouse.up();
    /* Soltar pregunta la posición exacta (DEFINIDO 2026-12-02): la primera. */
    const menu = page.getByTestId("menu-del-punto");
    const pregunta = await menu
      .waitFor({ state: "visible", timeout: 1500 })
      .then(() => true)
      .catch(() => false);
    if (pregunta) await menu.getByTestId("menu-del-punto-renglon").first().click();
  };
  const elecciones = () =>
    page.evaluate(
      () =>
        Object.keys(
          JSON.parse(localStorage.getItem("unitam:borrador") ?? "null")?.partidas[0]?.renglones[0]
            ?.elecciones ?? {},
        ).length,
    );
  await soltarEn(page.locator('button[data-punto-parte="Pecho izquierdo"]').first());
  await expect.poll(elecciones).toBe(1);
  await expect(page.locator(".prenda-lente[data-al-soltar='si']")).toHaveCount(0, {
    timeout: 5_000,
  });
  await soltarEn(
    page
      .locator(
        'button[data-punto-parte]:not([data-testid="posicion-ocupada-en-la-prenda"]):not([data-punto-parte="Pecho izquierdo"])',
      )
      .first(),
  );
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          Object.keys(
            JSON.parse(localStorage.getItem("unitam:borrador") ?? "null")?.partidas[0]?.renglones[0]
              ?.elecciones ?? {},
          ).length,
      ),
    )
    .toBe(2);
  await page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem("unitam:borrador")!);
    const el = g.partidas[0].renglones[0].elecciones as Record<string, Record<string, unknown>>;
    const [clave, e] = Object.entries(el)[1]!;
    el[clave] = {
      ...e,
      logo: "",
      logoNombre: "",
      arteDelCliente: false,
      arte: undefined,
      recodificar: null,
    };
    localStorage.setItem("unitam:borrador", JSON.stringify(g));
  });
  /* La compuerta «Logotipo · Texto» de la posición vacía queda DETRÁS de la
   * pregunta: el contestador automático de la batería tocaría «Logotipo» bajo
   * el velo y colgaría la prueba. Aquí la contesta la pregunta. */
  await sinCompuertaPorOmision(page);
  await page.reload();
  /* Al volver, el 4.1 enfoca la primera posición (ya con logotipo); tocar la
   * vacía en «Posiciones del bordado» —«Todavía sin logotipo»— abre su 4.1 y
   * pregunta. */
  const pregunta = page.getByTestId("posicion-sin-logotipo");
  const vacia = page
    .getByRole("navigation", { name: "Posiciones del bordado" })
    .getByRole("button")
    .filter({ hasText: "Todavía sin logotipo" });
  /* V12: si al volver ya queda enfocada la vacía (aria-pressed), la pregunta
   * sale sola con su velo encima; si no, se toca. */
  await expect(vacia).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(800);
  if (!(await pregunta.isVisible())) await vacia.click();
  await expect(pregunta).toBeVisible();
  await expect(pregunta).toContainText("¿Se lo quieres asignar?");
  await page.screenshot({ path: test.info().outputPath("v67-pregunta.png") });
  await page.getByTestId("posicion-sin-logotipo-si").click();
  await expect(pregunta).toHaveCount(0);
  /* El borrador se guarda al dejar de tocar (400 ms, `borradorGuardado`): se
   * espera al hecho en vez de leerlo en el mismo instante del «Sí». */
  const llevan = () =>
    page.evaluate(() => {
      const g = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
        partidas: { renglones: { elecciones: Record<string, { logo?: string } | undefined> }[] }[];
      } | null;
      return Object.values(g?.partidas[0]?.renglones[0]?.elecciones ?? {}).filter((e) => e?.logo)
        .length;
    });
  await expect.poll(llevan).toBeGreaterThanOrEqual(2);
});
