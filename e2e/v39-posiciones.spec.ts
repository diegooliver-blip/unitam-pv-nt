import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, clienteNuevo, letraYColorDelTexto } from "./entrar";

/* v39 · CADA POSICIÓN SE APLICA, Y SE VE.
 *
 * La regresión que esto vigila (H5/H6): las partes del catálogo del ERP
 * —cuello, parte baja, costado, puño— se guardaban en el pedido pero ninguna
 * pieza que dibuja las sabía resolver, así que la prenda caía al pecho y el
 * cuello «no se aplicaba». Ahora todo pasa por `mapa-de-posiciones.ts`.
 *
 * Aquí se enciende CADA parte que ofrece un polo (el que el catálogo de
 * posiciones del ERP cubre), y de cada una se afirma:
 *   · su interruptor queda encendido,
 *   · la prenda la enseña: cambia a la vista que le toca y la marca está ahí,
 *   · el pedido la guardó (el borrador lleva su clave en las elecciones).
 * Y al final, apagar una la quita del pedido y de la prenda. */

test.beforeEach(() => {
  test.slow();
});

/** LOGOTIPO PRIMERO (Diego, 2026-10-15): el estudio abre en 4.1; «Dónde va»
 *  (4.2) llega tras elegir qué se borda. Un texto basta para llegar. */
async function alDondeVa(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Un texto" }).click();
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  await page.getByTestId("siguiente-al-tamano").click();
  await expect(page.getByTestId("continuar-posiciones")).toBeVisible();
}

/** Las claves de posición que el borrador guardó en la primera partida. */
async function clavesEnElPedido(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
      partidas: { renglones: { elecciones: Record<string, unknown> }[] }[];
    } | null;
    const r = b?.partidas[0]?.renglones[0];
    return r ? Object.keys(r.elecciones) : [];
  });
}

test("cada posición, de las de siempre y de las del catálogo, se aplica y se ve", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE POSICIONES");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();
  await alDondeVa(page);

  /* Sin la pregunta «¿en cuál vas a bordar?»: directo a dónde va. */
  await expect(page.getByText("¿Qué prendas van a llevar bordado?")).toHaveCount(0);
  await expect(page.getByTestId("paso-2")).toHaveAttribute("data-estado", "abierto");
  /* Desde 2026-10-13 bolsa, bajo la bolsa, inferior y puño viven en el
   * «+posiciones» de su pecho o su manga: puede no quedar «Más partes». */
  if (await page.getByTestId("mas-partes").count()) await page.getByTestId("mas-partes").click();

  const interruptores = page.getByTestId("paso-2").getByRole("switch");
  const nombres = (await interruptores.allInnerTexts()).map((t) => t.split("\n")[0]!.trim());
  /* Las cinco de siempre y, del catálogo del polo, los dos lados del cuello. */
  for (const n of [
    "Pecho izquierdo",
    "Espalda",
    "Manga derecha",
    "Manga izquierda",
    "Cuello izquierdo",
    "Cuello derecho",
  ]) {
    expect(nombres).toContain(n);
  }

  const aplicadas: string[] = [];
  for (const nombre of nombres) {
    const sw = page.getByTestId(`parte-${nombre.replace(/\s+/g, "-")}`);
    await sw.click();
    await expect(sw).toHaveAttribute("aria-checked", "true");
    aplicadas.push(nombre);

    /* La prenda la enseña: la marca enfocada es ESA posición… */
    const marca = page.getByTestId("posicion-enfocada-en-la-prenda");
    await expect(marca).toHaveAttribute("data-posicion", nombre);
    await expect(marca).toBeVisible();
    /* …y la etiqueta de la vista la nombra (cambió sola a su vista). */
    await expect(page.getByTestId("etiqueta-de-la-vista")).toContainText(nombre);

    /* El pedido la guardó, junto con todas las anteriores. */
    await expect.poll(async () => (await clavesEnElPedido(page)).length).toBe(aplicadas.length);
  }

  /* «Espalda» es UNA sola fila (Diego, 2026-10-07): cuello, alta y baja de
   * atrás viven en su «+posiciones», no hay filas sueltas. Apagarla baja del
   * pedido TODAS sus posiciones de atrás y la marca de la prenda. */
  expect(nombres).not.toContain("Cuello espalda");
  expect(nombres).not.toContain("Espalda baja");
  const espalda = page.getByTestId("parte-Espalda");
  await espalda.click();
  await expect(espalda).toHaveAttribute("aria-checked", "false");
  await expect.poll(async () => (await clavesEnElPedido(page)).length).toBe(aplicadas.length - 1);
  await expect(page.locator('[data-posicion="Espalda"].prenda-marca')).toHaveCount(0);

  /* Apagar otra la quita del pedido y de la prenda. */
  const manga = page.getByTestId("parte-Manga-derecha");
  await manga.click();
  await expect(manga).toHaveAttribute("aria-checked", "false");
  await expect.poll(async () => (await clavesEnElPedido(page)).length).toBe(aplicadas.length - 2);
  await expect(page.locator('[data-posicion="Manga derecha"].prenda-marca')).toHaveCount(0);
});

test("el cuello acerca la prenda y señala dónde va el bordado", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE CUELLO");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await alDondeVa(page);

  const lente = page.locator(".prenda-lente");
  await expect(lente).not.toHaveAttribute("data-acercada", "si");
  await page.getByTestId("parte-Cuello-izquierdo").click();
  await expect(lente).toHaveAttribute("data-acercada", "si");
  /* LOGOTIPO PRIMERO (2026-10-15): la posición ya no llega vacía —el pin
   * «Logo aquí» solo se pinta en una posición sin nada—: lo que la señala
   * ahora es el bordado mismo, dibujado en el cuello acercado. */
  await expect(
    page.getByRole("button", { name: /^Cuello izquierdo: Texto: .UNITAM./ }),
  ).toBeVisible();

  /* Al apagarlo, la prenda vuelve a la vista entera. */
  await page.getByTestId("parte-Cuello-izquierdo").click();
  await expect(lente).not.toHaveAttribute("data-acercada", "si");
});

test("«+posiciones» enseña las tres posiciones exactas más usadas del ERP y se elige una", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE POSICION EXACTA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.getByRole("button", { name: "Bordar", exact: true }).click();
  await alDondeVa(page);

  /* El cuello izquierdo de la polo es la región 524/533 del ERP: sus
   * posiciones exactas son 07-MY, 03-2U y 03-B3 (pvuPosicionPrenda). */
  /* «+posiciones» solo aparece en la parte encendida (auditoría UX #9). */
  await page.getByTestId("parte-Cuello-izquierdo").click();
  await page.getByTestId("mas-posiciones-Cuello-izquierdo").click();
  const opciones = page.getByTestId("posicion-especifica");
  await expect(opciones).toHaveCount(3);
  await expect(opciones.first()).toContainText("La más usada");
  await expect(opciones.nth(1)).toContainText(/pico del cuello/i);

  /* Elegir otra exacta mueve la parte a ESA posición. */
  await opciones.nth(1).click();
  await expect(opciones.nth(1)).toHaveAttribute("aria-checked", "true");
  const sw = page.getByTestId("parte-Cuello-izquierdo");
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await expect(sw).toContainText(/pico del cuello/i);
  await expect.poll(() => clavesEnElPedido(page)).toEqual(["08032U"]);

  /* Cambiar a otra exacta muda la elección; no deja dos. */
  await opciones.nth(2).click();
  await expect.poll(() => clavesEnElPedido(page)).toEqual(["0803B3"]);

  /* «¿Qué va?» es otra sección: la lista se va y vuelve con «Posiciones». */
  await page.getByTestId("continuar-posiciones").click();
  await expect(page.getByTestId("tira-de-posiciones")).toBeVisible();
  await expect(page.getByTestId("paso-2")).toHaveCount(0);
  await expect(page.getByTestId("paso-3")).toContainText("¿Qué va en cuello izquierdo?");
  await page.getByTestId("volver-posiciones").click();
  await expect(page.getByTestId("paso-2")).toBeVisible();
  await expect(page.getByTestId("paso-3")).toHaveCount(0);
});
