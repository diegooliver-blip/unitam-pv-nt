import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, clienteNuevo } from "./entrar";

/* V131 · VISTA PREVIA DEL LOGOTIPO (comentario 5 de sucursal, 2026-12-21).
 * Tocar un logotipo del buscador abre su vista previa; «Utilizar este
 * logotipo» sigue el aviso de recodificación de siempre; se desliza entre
 * resultados sin cerrar; «Regresar» deja la búsqueda intacta; «Enseñar al
 * cliente» no lleva datos internos; abre en menos de 300 ms.
 * ESCRITO SIN CORRER (2026-12-21): falta su primera corrida contra el sitio. */

async function alBuscador(page: Page) {
  await clienteNuevo(page, "CLIENTE VISTA PREVIA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await page.getByTestId("ver-indice").click();
  const todas = page.getByTestId("todas-las-sucursales");
  await todas.waitFor({ timeout: 15_000 });
  if ((await todas.getAttribute("aria-checked")) !== "true") await todas.click();
  await page.getByTestId("buscar-logotipo").fill("IMSS");
}

const renglones = (page: Page) => page.locator('[data-testid="logotipos-en-vivo"] [role="option"]');
const vista = (page: Page) => page.getByTestId("vista-previa-del-logotipo");

async function hayResultados(page: Page) {
  return renglones(page)
    .first()
    .waitFor({ timeout: 20_000 })
    .then(() => true)
    .catch(() => false);
}

test("tocar un logotipo abre su vista previa con los datos; no lo elige", async ({ page }) => {
  await alBuscador(page);
  test.skip(!(await hayResultados(page)), "Sin índice ni ERP: no hay resultados");
  const primero = renglones(page).first();
  const clave = (await primero.getByTestId("clave-de-logo").innerText()).trim();
  /* La miniatura visible ya cargó: la vista reusa esa misma imagen. */
  await primero
    .locator('[data-testid="miniatura-de-logo"][data-cargada="si"]')
    .waitFor({ timeout: 20_000 })
    .catch(() => {});
  const t0 = Date.now();
  await primero.click();
  await expect(vista(page)).toBeVisible();
  const ms = Date.now() - t0;
  console.log("V131 APERTURA ms", ms);
  expect(ms).toBeLessThan(300);
  await expect(page.getByTestId("vista-previa-clave")).toHaveText(clave);
  await expect(page.getByTestId("utilizar-este-logotipo")).toHaveText("Utilizar este logotipo");
  /* No se eligió nada: ni aviso de recodificación ni estudio. */
  await expect(page.getByTestId("aviso-recodificacion")).toHaveCount(0);
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  /* Ningún dato sale vacío. */
  for (const dd of await page.locator('[data-testid="vista-previa-datos"] dd').allInnerTexts())
    expect(dd.trim()).not.toBe("");
  const alto = await page
    .getByTestId("utilizar-este-logotipo")
    .evaluate((b) => b.getBoundingClientRect().height);
  expect(alto).toBeGreaterThanOrEqual(44);
});

test("«Utilizar este logotipo» sigue el aviso de recodificación igual que antes", async ({
  page,
}) => {
  await alBuscador(page);
  const recod = page.locator('[data-testid="logotipo-en-vivo"][data-estado="recodificacion"]');
  const hay = await recod
    .first()
    .waitFor({ timeout: 20_000 })
    .then(() => true)
    .catch(() => false);
  test.skip(!hay, "Sin bridge del ERP: no hay logotipos de otra sucursal");
  await recod.first().click();
  await expect(vista(page)).toBeVisible();
  await page.getByTestId("utilizar-este-logotipo").click();
  await expect(vista(page)).toHaveCount(0);
  await expect(page.getByTestId("aviso-recodificacion")).toBeVisible({ timeout: 15_000 });
});

test("deslizar entre cinco y regresar deja la búsqueda intacta", async ({ page }) => {
  await alBuscador(page);
  test.skip(!(await hayResultados(page)), "Sin índice ni ERP: no hay resultados");
  const cuantos = await renglones(page).count();
  test.skip(cuantos < 5, "Menos de cinco resultados");
  const claves = (await renglones(page).getByTestId("clave-de-logo").allInnerTexts()).map((t) =>
    t.trim(),
  );
  const lista = page.getByTestId("logotipos-en-vivo");
  await lista.evaluate((u) => (u.scrollTop = 120));
  /* Tocar el primer renglón lo trae a la vista (el navegador desplaza la
   * lista para poder tocarlo): lo que se compara es el desplazamiento CON LA
   * VISTA PREVIA ABIERTA contra el de después de regresar. */
  await renglones(page).first().click();
  const scroll = await lista.evaluate((u) => u.scrollTop);
  await expect(page.getByTestId("vista-previa-anterior")).toBeDisabled();
  for (let i = 1; i < 5; i++) {
    if (i % 2) await page.getByTestId("vista-previa-siguiente").click();
    else await page.keyboard.press("ArrowRight");
    await expect(vista(page)).toHaveAttribute("data-clave", claves[i]!.toUpperCase());
  }
  await expect(page.getByTestId("vista-previa-posicion")).toContainText(`5 de ${cuantos}`);
  /* Deslizar con el dedo regresa uno. */
  const caja = (await page.getByTestId("vista-previa-lienzo").boundingBox())!;
  await page.mouse.move(caja.x + caja.width * 0.3, caja.y + caja.height / 2);
  await page.mouse.down();
  await page.mouse.move(caja.x + caja.width * 0.7, caja.y + caja.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(vista(page)).toHaveAttribute("data-clave", claves[3]!.toUpperCase());
  await page.getByTestId("vista-previa-regresar").click();
  await expect(vista(page)).toHaveCount(0);
  await expect(page.getByTestId("buscar-logotipo")).toHaveValue("IMSS");
  expect(await lista.evaluate((u) => u.scrollTop)).toBe(scroll);
  expect(await renglones(page).count()).toBe(cuantos);
});

test("«Enseñar al cliente»: sólo el logotipo y su nombre", async ({ page }) => {
  await alBuscador(page);
  test.skip(!(await hayResultados(page)), "Sin índice ni ERP: no hay resultados");
  const primero = renglones(page).first();
  const clave = (await primero.getByTestId("clave-de-logo").innerText()).trim();
  await primero.click();
  const ensenar = page.getByTestId("ensenar-al-cliente");
  test.skip(
    !(await ensenar.isVisible().catch(() => false)),
    "El logotipo no tiene imagen publicada",
  );
  await ensenar.click();
  await expect(vista(page)).toHaveAttribute("data-modo", "cliente");
  const cliente = page.getByTestId("vista-previa-para-el-cliente");
  await expect(cliente.getByTestId("vista-previa-imagen")).toBeVisible();
  for (const interno of [
    "vista-previa-clave",
    "vista-previa-datos",
    "vista-previa-estatus",
    "vista-previa-sucursal",
    "utilizar-este-logotipo",
  ])
    await expect(page.getByTestId(interno)).toHaveCount(0);
  const texto = await cliente.innerText();
  expect(texto).not.toContain(clave);
  expect(texto).not.toMatch(/Solicitado|Autorizado|Cancelado/);
  await page.getByTestId("salir-de-ensenar-al-cliente").click();
  await expect(page.getByTestId("utilizar-este-logotipo")).toBeVisible();
});

test("catálogo: «Buscador de logotipos» abre la ventana sin pedido y avisa sin mandar nada", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE SIN PEDIDO");
  await page.getByTestId("abrir-buscador-de-logotipos").click();
  const ventana = page.getByTestId("ventana-buscador-de-logotipos");
  await expect(ventana).toBeVisible();
  const todas = ventana.getByTestId("todas-las-sucursales");
  if ((await todas.getAttribute("aria-checked")) !== "true") await todas.click();
  await ventana.getByTestId("buscar-logotipo").fill("IMSS");
  const opcion = ventana.locator('[role="option"]').first();
  const hay = await opcion
    .waitFor({ timeout: 20_000 })
    .then(() => true)
    .catch(() => false);
  test.skip(!hay, "Sin índice ni ERP: no hay resultados");
  await opcion.click();
  await expect(page.getByTestId("utilizar-este-logotipo")).toHaveText("Editar / Recodificar");
  await page.getByTestId("utilizar-este-logotipo").click();
  await expect(ventana.getByTestId("aviso-ajuste-sin-pedido")).toContainText(
    "pendiente de que Sistemas instale",
  );
  await expect(page.getByTestId("aviso-recodificacion")).toHaveCount(0);
});
