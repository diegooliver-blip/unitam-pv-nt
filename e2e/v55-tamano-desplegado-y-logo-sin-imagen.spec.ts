import { expect, test } from "@playwright/test";
import {
  aceptarRecodificacionSiAparece,
  alCarrito,
  clienteNuevo,
  marcarDesdeElCarrito,
} from "./entrar";

/* v55 · 4.3 DESPLEGADO Y LOGOTIPO SIN IMAGEN EN LA PRENDA (Diego, 2026-10-18).
 *
 * · «No me gusta el scroll en la selección de la posición, déjalas desplegadas
 *   por default»: la lista del menú de tamaño no tiene scroll propio.
 * · «Deja desplegado lo de nota para taller · pedido Fast»: abierta al entrar.
 * · «Extiende el menú… dimensionándolo con la previsualización de la prenda»:
 *   el menú mide por lo menos lo que la prenda.
 * · «No se ven los logotipos de otras sucursales… que se apliquen en la
 *   prenda»: un logotipo del catálogo SIN imagen publicada ya no desaparece;
 *   en la prenda queda su recuadro con la clave (la imagen real está pendiente
 *   de la URL del servidor de imágenes del NT). */

test.use({ viewport: { width: 1920, height: 1080 } });
test.beforeEach(() => test.slow());

test("4.3 sin scroll, nota abierta, menú a la altura de la prenda y logo sin imagen visible", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE DESPLEGADO");
  await alCarrito(page, "PLCSTPCJ6316C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await marcarDesdeElCarrito(page, /POLO/i);

  /* 4.1 · un logotipo del índice que NO tiene imagen publicada. */
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  const sinArte = page
    .locator('[data-testid="de-donde-sale"] ul button')
    .filter({ has: page.locator('[title="Este logotipo aún no tiene arte publicado"]') });
  await expect(sinArte.first()).toBeVisible({ timeout: 15_000 });
  const clave = (await sinArte.first().getByTestId("clave-de-logo").innerText()).trim();
  await sinArte.first().click();
  await aceptarRecodificacionSiAparece(page);
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = page.getByTestId("resultado-seguir");
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) await hilos.click();
  else await siguiente.click();

  /* 4.2 · en la prenda ya se ve su recuadro con la clave. */
  await page.getByTestId("logotipo-para-asignar").first().click();
  await page.getByTestId("mas-posiciones-prenda").click();
  /* Pecho izquierdo, como antes del 21-oct: las 3 más usadas pueden ser de otra
   * parte (espalda), con otra vista y otra altura de prenda. */
  const topPecho = page.locator(
    '[data-testid="posicion-top"][data-fila="Pecho izquierdo"]:enabled',
  );
  if (await topPecho.count()) await topPecho.first().click();
  else {
    await page.getByTestId("mas-sub-posiciones").click();
    await page
      .locator('[data-testid="sub-posiciones-de"][data-fila="Pecho izquierdo"]')
      .getByTestId("posicion-especifica")
      .and(page.locator(":enabled"))
      .first()
      .click();
  }
  await page.getByTestId("continuar-posiciones").click();

  /* 4.3 */
  const menu = page.getByTestId("panel-del-tamano");
  await expect(menu).toBeVisible();
  const recuadro = page.getByTestId("prenda-activa").getByTestId("logo-sin-imagen").first();
  await expect(recuadro).toBeVisible();
  await expect(recuadro).toContainText(clave);

  const lista = menu.getByRole("listbox", { name: "Logotipos del pedido" });
  const desborda = await lista.evaluate((l) => {
    const s = getComputedStyle(l);
    return { overflow: s.overflowY, max: s.maxHeight, sobra: l.scrollHeight - l.clientHeight };
  });
  expect(desborda.max).toBe("none");
  expect(desborda.sobra).toBeLessThanOrEqual(1);

  await expect(menu.locator("details.menu-tam__mas")).toHaveAttribute("open", "");
  await expect(menu.getByText("¿Algo más específico?")).toBeVisible();

  const altoMenu = (await menu.boundingBox())!.height;
  const altoPrenda = (await page.locator(".estudio-prenda-grande").first().boundingBox())!.height;
  expect(altoMenu).toBeGreaterThanOrEqual(altoPrenda - 2);
});
