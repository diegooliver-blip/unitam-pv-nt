import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { clienteNuevo, abrirTalla } from "./entrar";

/* VARIAS POSICIONES EN LA MISMA PRENDA · cada una con su tamaño, todas a la
 * vista.
 *
 * Lo que se reportó: con tres posiciones marcadas no se podía elegir el tamaño
 * de cada una, la prenda sólo pintaba la enfocada, las miniaturas de las
 * cuatro vistas eran la foto lisa y la etiqueta de arriba decía «pecho
 * izquierdo» aunque se estuviera viendo la espalda.
 *
 * Aquí: pecho izquierdo, espalda y manga; un logotipo del índice; «mismo
 * logotipo en todas» encendido; un tamaño distinto en cada posición; y en cada
 * vista, sus bordados, su etiqueta y sus datos. */

const CAPTURAS = process.env["CAPTURAS_POSICIONES"] ?? path.join("test-results", "posiciones");

async function capturar(page: Page, nombre: string, foco?: string) {
  if (foco) await page.getByTestId(foco).first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(CAPTURAS, `posiciones-${nombre}.png`) });
}

test.beforeEach(() => {
  test.slow();
});

test("tres posiciones, un tamaño cada una, el mismo logotipo y todas en sus vistas", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  /* Un polo: es la prenda que el catálogo de posiciones del ERP cubre. */
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();

  /* ── LOGOTIPO PRIMERO (Diego, 2026-10-15): un logotipo del índice ────── */
  const panel = page.getByTestId("posiciones-del-bordado");
  /* En 4.1 «Logotipo» solo está la pregunta; el panel de tamaños por
   * posición vive en 4.3 «Tamaño». */
  await expect(panel).toHaveCount(0);
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = page.getByTestId("resultado-seguir");
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();

  /* ── 4.2 LAS TRES POSICIONES con el logotipo tocado ───────────────────── */
  const logo = page.getByTestId("logotipo-para-asignar").first();
  await expect(logo).toContainText("Sin posición");
  await logo.click();
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await expect(logo).not.toContainText("Sin posición");
  await page.getByTestId("parte-Espalda").click();
  await page.getByTestId("parte-Manga-derecha").click();
  for (const parte of ["Pecho-izquierdo", "Espalda", "Manga-derecha"])
    await expect(page.getByTestId(`parte-${parte}`)).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("continuar-posiciones").click();
  await expect(page.getByRole("button", { name: /GENERAR MI BORDADO/i })).toBeVisible();
  await expect(panel).toBeVisible();
  await expect(panel.locator("li")).toHaveCount(3);
  const pecho = panel.getByTestId("posicion-Pecho-izquierdo");
  const espalda = panel.getByTestId("posicion-Espalda");
  const manga = panel.getByTestId("posicion-Manga-derecha");

  /* ── EL MISMO LOGOTIPO EN LAS TRES: tocado en 4.2, cada posición nueva lo
   * lleva (antes lo copiaba el interruptor «mismo logotipo en todas»). ──── */
  await expect(pecho).not.toContainText("Todavía sin logotipo");
  await expect(espalda).not.toContainText("Todavía sin logotipo");
  await expect(manga).not.toContainText("Todavía sin logotipo");

  /* ── UN TAMAÑO DISTINTO EN CADA POSICIÓN ─────────────────────────────── */
  await pecho.getByRole("radio", { name: /Chico/ }).click();
  await espalda.getByRole("radio", { name: /Grande/ }).click();
  await manga.getByRole("radio", { name: /Mediano/ }).click();
  await expect(pecho).toHaveAttribute("data-tamano", "chico");
  await expect(espalda).toHaveAttribute("data-tamano", "grande");
  await expect(manga).toHaveAttribute("data-tamano", "mediano");
  /* Cada posición mide lo suyo: la espalda grande no mide lo que el pecho chico. */
  const cmPecho = Number(await pecho.getAttribute("data-cm"));
  const cmEspalda = Number(await espalda.getAttribute("data-cm"));
  expect(cmEspalda).toBeGreaterThan(cmPecho);
  await capturar(page, "1-panel");

  /* ── LAS MINIATURAS VAN BORDADAS, cada vista con lo suyo ──────────────── */
  /* «¿Dónde va el bordado?» ya no se pliega (v39): la prenda grande está
   * siempre a la vista, no hay que reabrir nada para mirarla. */
  const vistas = page.getByTestId("vistas-de-la-prenda");
  const mini = (v: string) =>
    vistas.getByTestId(`miniatura-${v}`).getByTestId("bordado-en-miniatura");
  await expect(mini("Frente")).toHaveCount(1);
  await expect(mini("Espalda")).toHaveCount(1);
  await expect(mini("Lateral-derecho")).toHaveCount(1);
  await expect(mini("Frente")).toHaveAttribute("data-posicion", "Pecho izquierdo");
  await expect(mini("Espalda")).toHaveAttribute("data-posicion", "Espalda");
  await expect(mini("Lateral-derecho")).toHaveAttribute("data-posicion", "Manga derecha");

  /* ── Y LA ETIQUETA SIGUE A LA VISTA ──────────────────────────────────── */
  const etiqueta = page.getByTestId("etiqueta-de-la-vista");
  const datos = page.getByTestId("datos-de-la-vista");

  await vistas.getByRole("button", { name: "Frente" }).click();
  await expect(etiqueta).toHaveText(/· Pecho izquierdo$/);
  await expect(datos).toContainText("Pecho izquierdo · Chico");
  /* El logotipo del pecho se dibuja en el frente. No tiene por qué ser el
   * enfocado: en 4.3 elegir la fila de un tamaño enfoca su posición (aquí, la
   * manga, la última que se tocó), y la vista a mano no cambia el foco. */
  await expect(
    page.locator('[data-testid$="-en-la-prenda"][data-posicion="Pecho izquierdo"] img'),
  ).toBeVisible();
  await capturar(page, "2-frente", "etiqueta-de-la-vista");

  await vistas.getByRole("button", { name: "Espalda" }).click();
  await expect(etiqueta).toHaveText(/· Espalda$/);
  await expect(datos).toContainText("Espalda · Grande");
  await expect(datos).not.toContainText("Pecho izquierdo");
  await expect(
    page.locator('[data-testid$="-en-la-prenda"][data-posicion="Espalda"] img'),
  ).toBeVisible();
  await capturar(page, "3-espalda", "etiqueta-de-la-vista");

  await vistas.getByRole("button", { name: "Lateral derecho" }).click();
  await expect(etiqueta).toHaveText(/· Manga derecha$/);
  await expect(datos).toContainText("Manga derecha · Mediano");
  await expect(
    page.locator('[data-testid$="-en-la-prenda"][data-posicion="Manga derecha"] img'),
  ).toBeVisible();
  await capturar(page, "4-manga", "etiqueta-de-la-vista");
});
