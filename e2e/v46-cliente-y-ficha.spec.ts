import { expect, test } from "@playwright/test";
import { abrirAltaClasica, elegirCamino, entrar, escribirCorreo } from "./entrar";

/* Diego, 2026-10-09 — su mismo camino: «Ya es cliente» → buscar → tocarlo.
 *
 * 1. «¿A nombre de quién?» ya no dice cuántos clientes hay en la base.
 * 2. Tocar al cliente abre su resumen y SE QUEDA ahí hasta «Sí, son sus
 *    datos»; antes la pantalla brincaba sola al catálogo. Desde el 2026-11-06
 *    (Diego) búsqueda y datos son UNA pantalla: la tarjeta sale bajo la
 *    búsqueda con nombre completo, correo y teléfono, y nada más.
 * 3. La hoja de la prenda: ficha desplegada, precio por pieza, sin
 *    «Incluir descontinuados», sin «Precio de la lista del 10-sep» ni
 *    «Corrida sin confirmar», y la talla centrada en su botón. */

test.beforeEach(() => {
  test.slow();
});

test("cliente registrado: búsqueda y tarjeta en una pantalla antes del catálogo", async ({
  page,
}) => {
  await entrar(page);
  await elegirCamino(page, "registrado");
  await expect(page.getByText(/tres letras ya aparecen sus coincidencias/i)).toBeVisible();
  await expect(page.getByText(/clientes en la base/i)).toHaveCount(0);

  /* Sin cliente elegido no se sigue, y se dice por qué. */
  const seguir = page.getByRole("button", { name: /sí, son sus datos/i });
  await expect(seguir).toBeDisabled();
  await expect(page.getByTestId("motivo-no-sigue")).toContainText(/busca al cliente/i);

  const campo = page.getByPlaceholder(/nombre, empresa/i);
  await campo.fill("cartagena");
  await page
    .getByRole("button", { name: /DIEGO CARTAGENA/i })
    .first()
    .click();

  /* La tarjeta aparece AHÍ MISMO, bajo la búsqueda, y NO se va sola. Sólo
   * nombre completo, correo y teléfono; lo que falte, dicho, no inventado. */
  const tarjeta = page.getByTestId("tarjeta-del-cliente");
  await expect(tarjeta).toBeVisible();
  await expect(campo).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(tarjeta).toBeVisible();
  await expect(page.getByTestId("tarjeta-nombre")).toContainText(/DIEGO CARTAGENA/i);
  await expect(tarjeta.locator(".cliente-ficha__datos dt")).toHaveText([
    "Correo electrónico",
    "Teléfono",
  ]);
  /* 2026-12-28 (Diego): debajo, para reconocerlo, dónde se registró, RFC,
   * C.P. fiscal, régimen y sus direcciones (sustituye «SOLO ESO» del 2026-11-06). */
  await expect(page.getByTestId("reconocer-cliente").locator("dt")).toHaveText([
    "Registrado en",
    "RFC",
    "C.P. fiscal",
    "Régimen fiscal",
  ]);
  await expect(tarjeta).not.toContainText(/consultando el erp/i, { timeout: 15_000 });
  await expect(page.getByRole("heading", { name: "¿Son sus datos?" })).toHaveCount(0);
  /* v49 (Diego 2026-12-02): la tarjeta confirma «Cliente identificado» y la
   * pantalla ya no enseña su última compra ni las anteriores. */
  await expect(page.getByTestId("cliente-identificado")).toHaveText(/cliente identificado/i);
  await expect(page.getByTestId("repetir-ultimo")).toHaveCount(0);
  await expect(page.getByText(/buscando su última compra/i)).toHaveCount(0);
  await expect(page.getByTestId("motivo-no-sigue")).toHaveCount(0);
  await page.screenshot({ path: "test-results/v46-tarjeta-del-cliente.png" });

  await page.getByRole("button", { name: /sí, son sus datos/i }).click();
  await expect(page.locator("img[src*='/prendas/']").first()).toBeVisible();
  await expect(page.getByTestId("incluir-descontinuados")).toHaveCount(0);

  /* La hoja de la prenda. */
  await page.locator("img[src*='/prendas/']").first().click();
  await expect(page.getByTestId("ficha-de-la-prenda")).toBeVisible();
  await expect(page.getByTestId("precio-unitario")).toContainText(/\$[\d,]+\.\d{2}/);
  await expect(page.getByTestId("precio-unitario")).toContainText(/por pieza/);
  await expect(page.getByText(/precio de la lista del 10-sep/i)).toHaveCount(0);
  await expect(page.getByText(/corrida sin confirmar/i)).toHaveCount(0);

  /* La talla al centro de su botón: el centro del número coincide con el del botón. */
  const chip = page.getByTestId("chip-talla").first();
  await expect(chip).toBeVisible();
  const caja = (await chip.boundingBox())!;
  const num = (await chip.locator("span").first().boundingBox())!;
  expect(Math.abs(num.x + num.width / 2 - (caja.x + caja.width / 2))).toBeLessThan(3);
  expect(Math.abs(num.y + num.height / 2 - (caja.y + caja.height / 2))).toBeLessThan(3);
  await page.screenshot({ path: "test-results/v46-hoja-de-prenda.png" });
});

/* TELÉFONO O CORREO, UNO DE LOS DOS (Diego, 2026-11-13). Sustituye el correo
 * obligatorio del 2026-11-06. */
test("cliente nuevo: con WhatsApp el correo se puede dejar vacío", async ({ page }) => {
  await entrar(page);
  await abrirAltaClasica(page); // comentario 14: el alta se abre con «Atrás» desde el catálogo

  /* Nombre: «Seguir» apagado con el motivo a la vista. */
  const seguir = page.getByRole("button", { name: "Seguir" });
  await expect(seguir).toBeDisabled();
  await expect(page.getByTestId("motivo-no-sigue")).toContainText(/falta el nombre/i);
  const nombre = page.getByPlaceholder(/nombre, empresa/i);
  await nombre.fill("CLIENTE SIN CORREO");
  await expect(seguir).toBeEnabled();
  await nombre.press("Enter");

  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByPlaceholder("833 123 4567").press("Enter"); // C44: sólo «Seguir»/Enter avanza

  /* Correo vacío: ya puede seguir. Mal escrito, no. */
  const correo = page.getByPlaceholder("correo@delcliente.com");
  await expect(correo).toBeVisible();
  await correo.fill("cliente@");
  await expect(seguir).toBeDisabled();
  await expect(page.getByTestId("motivo-no-sigue")).toContainText(/forma de correo/i);
  await correo.fill("");
  await expect(seguir).toBeEnabled();
  await seguir.click();
  await expect(page.getByRole("button", { name: /venta de mostrador/i })).toBeVisible();
});

test("cliente nuevo: sin WhatsApp el correo es obligatorio", async ({ page }) => {
  await entrar(page);
  await abrirAltaClasica(page); // comentario 14: el alta se abre con «Atrás» desde el catálogo
  const nombre = page.getByPlaceholder(/nombre, empresa/i);
  await nombre.fill("CLIENTE SIN WHATSAPP");
  await nombre.press("Enter");

  await page.getByTestId("sin-whatsapp").click();
  const seguir = page.getByRole("button", { name: "Seguir" });
  /* C44: la burbuja selecciona y se queda; «Seguir» pasa al correo. */
  await expect(page.getByTestId("sin-whatsapp")).toHaveAttribute("aria-pressed", "true");
  await seguir.click();
  const correo = page.getByPlaceholder("correo@delcliente.com");
  await expect(correo).toBeVisible();
  await expect(seguir).toBeDisabled();
  await expect(page.getByTestId("motivo-no-sigue")).toContainText(/único contacto/i);
  await expect(page.getByRole("button", { name: /venta de mostrador/i })).toHaveCount(0);

  await escribirCorreo(page, "cliente@ejemplo.com");
  await expect(page.getByRole("button", { name: /venta de mostrador/i })).toBeVisible();
});
