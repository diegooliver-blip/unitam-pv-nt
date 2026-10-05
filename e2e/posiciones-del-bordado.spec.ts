import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { clienteNuevo, abrirTalla, alTamanoEnLaPrenda } from "./entrar";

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

  /* ── LAS TRES POSICIONES, y el foco de vuelta en el pecho ─────────────── */
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await page.getByTestId("parte-Espalda").click();
  await page.getByTestId("parte-Manga-derecha").click();
  for (const parte of ["Pecho-izquierdo", "Espalda", "Manga-derecha"])
    await expect(page.getByTestId(`parte-${parte}`)).toHaveAttribute("aria-checked", "true");
  /* «¿Qué va?» es su propia sección (v39): se llega con «Listo». Tocar una
   * parte encendida la APAGA; para trabajar otra está su pestaña «Editar». */
  await expect(page.getByTestId("continuar-posiciones")).toContainText("las 3 posiciones");
  await page.getByTestId("continuar-posiciones").click();
  await page.getByRole("button", { name: "Editar Pecho izquierdo" }).click();
  const panel = page.getByTestId("posiciones-del-bordado");
  await expect(page.getByTestId("paso-3")).toContainText("¿Qué va en pecho izquierdo?");
  /* Sub-pasos (af102ae): en «Logotipo» solo está la pregunta; el panel de
   * tamaños por posición vive en «Tamaño en la prenda». */
  await expect(panel).toHaveCount(0);

  /* ── UN LOGOTIPO DEL ÍNDICE en el pecho ──────────────────────────────── */
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await alTamanoEnLaPrenda(page);
  await expect(panel).toBeVisible();
  await expect(panel.locator("li")).toHaveCount(3);
  const pecho = panel.getByTestId("posicion-Pecho-izquierdo");
  const espalda = panel.getByTestId("posicion-Espalda");
  const manga = panel.getByTestId("posicion-Manga-derecha");
  await expect(espalda).toContainText("Todavía sin logotipo");

  /* ── MISMO LOGOTIPO EN TODAS: se copia, cada una con su tamaño ────────── */
  const interruptor = page.getByTestId("mismo-logo-en-todas");
  await interruptor.click();
  await expect(interruptor).toHaveAttribute("aria-checked", "true");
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
  await expect(page.getByTestId("logo-sobre-la-prenda")).toBeVisible();
  await capturar(page, "2-frente", "etiqueta-de-la-vista");

  await vistas.getByRole("button", { name: "Espalda" }).click();
  await expect(etiqueta).toHaveText(/· Espalda$/);
  await expect(datos).toContainText("Espalda · Grande");
  await expect(datos).not.toContainText("Pecho izquierdo");
  await expect(
    page.locator('[data-testid="bordado-en-la-prenda"][data-posicion="Espalda"]'),
  ).toBeVisible();
  await capturar(page, "3-espalda", "etiqueta-de-la-vista");

  await vistas.getByRole("button", { name: "Lateral derecho" }).click();
  await expect(etiqueta).toHaveText(/· Manga derecha$/);
  await expect(datos).toContainText("Manga derecha · Mediano");
  await expect(
    page.locator('[data-testid="bordado-en-la-prenda"][data-posicion="Manga derecha"]'),
  ).toBeVisible();
  await capturar(page, "4-manga", "etiqueta-de-la-vista");

  /* ── APAGADO, cada una vuelve a llevar lo suyo: nada se copia ─────────── */
  await interruptor.click();
  await expect(interruptor).toHaveAttribute("aria-checked", "false");
});
