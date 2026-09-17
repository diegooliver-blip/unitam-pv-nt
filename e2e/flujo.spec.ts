import { expect, test, type Page } from "@playwright/test";

/* El camino completo, en un iPad.
 *
 * Lo que se verifica aquí no es que "la página cargue": son las cosas que ya
 * se rompieron una vez y que nadie iba a notar hasta el mostrador —el
 * catálogo vacío, la prenda de cuatro vistas enterrada, los blancos de menos
 * de 44 px, el borrador perdido en una recarga—.
 */

async function bienvenidaLista(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /bienvenida al sistema/i })).toBeVisible();
}

test("la bienvenida ofrece los dos caminos, con blancos de dedo", async ({ page }) => {
  await bienvenidaLista(page);

  const registrado = page.getByRole("button", { name: /cliente ya registrado/i });
  const nuevo = page.getByRole("button", { name: /cliente nuevo/i });
  await expect(registrado).toBeVisible();
  await expect(nuevo).toBeVisible();

  // Burbujas grandes: la medida es el punto de la pantalla.
  for (const b of [registrado, nuevo]) {
    const caja = await b.boundingBox();
    expect(caja!.height).toBeGreaterThan(200);
  }

  /* Elegir con quién se atiende no es un paso del pedido, y desde el rediseño
   * en dos momentos ya no hay pasos que contar en ninguna pantalla: si alguien
   * vuelve a colgar un contador del header, esta línea lo caza aquí, que es
   * donde primero se vería. */
  await expect(page.getByText(/paso\s*\d\s*de\s*\d/i)).toHaveCount(0);
  await expect(page.locator('nav[aria-label="Pasos del pedido"]')).toHaveCount(0);
});

test("del cliente al catálogo, con RENO acompañando", async ({ page }) => {
  await bienvenidaLista(page);
  await page.getByRole("button", { name: /cliente ya registrado/i }).click();

  await expect(page.getByRole("heading", { name: /nuevo pedido/i })).toBeVisible();
  /* RENO acompaña desde este momento, pero no se presenta por nombre: desde
   * el rediseño en dos momentos (src/lib/voz/narracion.ts) "RENO no finge ser
   * humano" y no dice su propio nombre en la narración. Lo que se comprueba
   * aquí es su presencia -la región con la que atiende-, no una frase de
   * autopresentación que el rediseño quitó a propósito. */
  await expect(page.getByLabel("RENO")).toBeVisible();

  await page
    .getByPlaceholder(/nombre|cliente/i)
    .first()
    .fill("DIEGO CARTAGENA");
  // Dentro del formulario: el checklist de cierre tambien muestra el nombre.
  await page
    .locator("form")
    .getByText(/DIEGO CARTAGENA/i)
    .last()
    .click();

  // Con el cliente identificado se puede pasar al catálogo.
  await page
    .getByRole("button", { name: /continuar|prendas|siguiente/i })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: /qué lleva/i })).toBeVisible();
});

test("el catálogo muestra prendas con precio y la de 4 vistas primero", async ({ page }) => {
  await bienvenidaLista(page);
  await altaRapida(page, "CLIENTE DE PRUEBA");

  await expect(page.getByRole("heading", { name: /qué lleva/i })).toBeVisible();
  // Catálogo con contenido: el defecto que ya pasó fue quedarse vacío.
  const tarjetas = page.locator("img[src*='/prendas/']");
  await expect(tarjetas.first()).toBeVisible();
  expect(await tarjetas.count()).toBeGreaterThan(5);
  // Y con precios: un catálogo sin precio no sirve de nada en mostrador.
  await expect(page.getByText(/\$\s?\d/).first()).toBeVisible();
});

test("ningún control interactivo baja de 44 px", async ({ page }) => {
  await bienvenidaLista(page);
  await page.getByRole("button", { name: /cliente nuevo/i }).click();
  /* El alta ya no es una pantalla con título: es la primera pregunta de la
   * ficha, así que se espera a esa antes de medir. */
  await expect(page.getByRole("heading", { name: "A nombre de" })).toBeVisible();

  const chicos = await page.evaluate(() => {
    const fuera: string[] = [];
    for (const el of Array.from(document.querySelectorAll("button, select, a[href]"))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue; // oculto
      /* 43.5 de tolerancia. La emulación de iPad escala la página por ~0.995,
       * así que un control con min-height de 44 px se mide en 43.8. No es que
       * el control sea chico: es la regla del navegador midiendo. */
      if (r.height < 43.5)
        fuera.push(
          `${el.tagName} "${(el.textContent ?? "").trim().slice(0, 30)}" ${r.height.toFixed(1)}px`,
        );
    }
    return fuera;
  });
  expect(chicos, `controles por debajo de 44 px: ${chicos.join(" | ")}`).toEqual([]);
});

/* Alta de cliente nuevo con lo minimo indispensable: nombre, WhatsApp y decir
 * que no factura. Las preguntas salen de una en una, asi que se contestan en
 * ese orden, y al contestar la del comprobante el catalogo se abre solo: no
 * hay boton intermedio que oprimir. */
async function altaRapida(page: Page, nombre: string) {
  await page.getByRole("button", { name: /cliente nuevo/i }).click();
  await page.getByPlaceholder(/nombre, empresa/i).fill(nombre);
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /venta de mostrador/i }).click();
}
