import { expect, test, type Page } from "@playwright/test";
import {
  clienteNuevo,
  alCarrito,
  abrirTalla,
  cerrarFicha,
  pasarPrendas,
  alTamanoEnLaPrenda,
  letraYColorDelTexto,
  asignarPosicion,
  confirmarBorrado,
} from "./entrar";

/* EL CARRITO ES EL CENTRO DEL PEDIDO, no el estudio de bordado.
 *
 * Lo que se reportó: «Al carrito» mandaba solo a «Personaliza el bordado» y no
 * había forma de agregar la segunda prenda sin ir y volver. Aquí se comprueba
 * el camino correcto: agregar varias prendas sin salir del catálogo, abrir el
 * carrito, decidir cuáles llevan bordado, copiar el mismo a todas y pagar. */

/* Tres familias CON foto: desde el 2026-10-13 lo que no tiene foto no se
 * ofrece (`seOfrece`), y el pantalón todavía no tiene ninguna. */
const PEDIDO = [
  { sku: "CACSMC0A2979C", piezas: 1, nombre: /CAMISA CASUAL/i },
  { sku: "BAISTCBA6830U", piezas: 3, nombre: /BATA 3\/4/i },
  { sku: "PLCSCR0A3715U", piezas: 3, nombre: /PLAY C\/RED/i },
] as const;

const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);
const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

test.beforeEach(() => {
  test.slow();
});

/* Lo que mide la página: la ventana y `.armazon__momento`, que es quien
 * desplaza el paso. */
const scrollDe = (page: Page) =>
  page.evaluate(() => ({
    ventana: window.scrollY,
    momento: document.querySelector(".armazon__momento")?.scrollTop ?? 0,
  }));

test("Al carrito se queda en la ficha y el catálogo conserva su scroll", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE CARRITO");
  /* «Al carrito» NO saca de la ficha ni mueve la página (Diego, 2026-10-16);
   * al cerrarla, el catálogo vuelve a la búsqueda y al scroll de antes. */
  await buscador(page).fill("camisa");
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    document.querySelector(".armazon__momento")?.scrollTo({ top: 120 });
    window.scrollTo(0, 120);
  });
  const antes = await scrollDe(page);
  await page.getByTestId("tarjeta-prenda").first().click();
  await abrirTalla(page);
  await page
    .getByLabel(/Cantidad exacta talla/i)
    .first()
    .fill("1");
  const enLaFicha = await scrollDe(page);
  await page.getByRole("button", { name: "Al carrito" }).click();
  await expect(page.getByTestId("ficha-agregado")).toHaveText("Agregado al carrito · 1 pieza");
  await expect(page.locator("section.prendas-hoja")).toBeVisible();
  await expect(page.getByRole("button", { name: "Al carrito" })).toBeDisabled();
  expect(await scrollDe(page)).toEqual(enLaFicha);
  await cerrarFicha(page);
  await expect(buscador(page)).toHaveValue("camisa");
  await page.waitForTimeout(300);
  expect(await scrollDe(page)).toEqual(antes);
});

test("Al carrito agrega varias prendas, y el carrito lleva a pagar", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE CARRITO");
  for (const p of PEDIDO) {
    await alCarrito(page, p.sku, p.piezas);
    /* Ni una sola vez salta al estudio. */
    await expect(buscador(page)).toBeVisible();
    await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toHaveCount(0);
  }

  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  const hoja = carrito(page);
  await expect(hoja).toBeVisible();
  /* El resumen completo: cada modelo, y el IVA de la sucursal. */
  for (const p of PEDIDO) await expect(hoja.getByText(p.sku, { exact: true })).toBeVisible();
  await expect(hoja.getByText(/IVA \d+ %/)).toBeVisible();

  /* Sin bordado marcado, pagar lleva directo al cierre. */
  await hoja.getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByRole("heading", { name: /revisa y cierra/i })).toBeVisible();
  /* Y desde el cierre se puede decidir lo mismo: su «Pedido» es de sólo
   * lectura y «Editar» abre el carrito, donde vive Lleva / Sin bordado. */
  await page.getByTestId("cierre-editar-pedido").click();
  await expect(carrito(page).getByRole("radio", { name: "Lleva bordado" })).toHaveCount(
    PEDIDO.length,
  );
});

/* QUITAR UNA PRENDA SIEMPRE SE PREGUNTA (Diego, 2026-10-16), aunque no lleve
 * bordado: «Conservar» la deja, la acción en rojo la quita. */
test("quitar una prenda del carrito pide confirmación", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE QUITAR");
  await alCarrito(page, PEDIDO[0].sku, 1);
  await alCarrito(page, PEDIDO[1].sku, 3);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  const hoja = carrito(page);
  const quitar = hoja.getByRole("button", { name: /^Quitar .+ del carrito$/ }).first();
  await quitar.click();
  await expect(page.getByRole("alertdialog")).toContainText(/¿Quitar .+\? Se pierden? \d+ pieza/);
  await page.getByRole("button", { name: "Conservar" }).click();
  await expect(hoja.getByText(PEDIDO[0].sku, { exact: true })).toBeVisible();
  await quitar.click();
  await confirmarBorrado(page);
  await expect(hoja.getByText(PEDIDO[0].sku, { exact: true })).toHaveCount(0);
  await expect(hoja.getByText(PEDIDO[1].sku, { exact: true })).toBeVisible();
});

test("se marca qué lleva bordado, se copia a todas y se paga", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE CARRITO");
  for (const p of PEDIDO) await alCarrito(page, p.sku, p.piezas);

  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  const hoja = carrito(page);
  const radios = hoja.getByRole("radio", { name: "Lleva bordado" });
  /* Prender la primera prenda manda directo a personalizarla. */
  await radios.nth(0).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();
  /* Con varias prendas, la primera pregunta es cuáles llevan bordado. */
  await pasarPrendas(page);
  await page.getByRole("button", { name: "Un texto" }).click();
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  /* Desde el 2026-10-15 el bordado no está definido hasta que tiene posición
   * (4.2 Dónde va; `src/lib/logo-sin-posicion.ts`): sin ella no se cobra ni
   * viaja al NT, y el carrito lo seguiría pidiendo. */
  await page.getByTestId("siguiente-al-tamano").click();
  await asignarPosicion(page, "Pecho izquierdo");

  /* Con un bordado ya definido, prender otra prenda se queda en el carrito. */
  await page.getByTitle("Ver lo que llevas en el carrito").click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(1).click();
  await expect(carrito(page)).toBeVisible();
  await expect(carrito(page).getByText("Falta definir el bordado")).toHaveCount(1);

  /* UN solo botón (Diego, 2026-10-15): con marcadas sin definir «Pagar ahora»
   * no aparece; el bordado se copia a todas con el de todas las familias. */
  await expect(carrito(page).getByRole("button", { name: "Pagar ahora" })).toHaveCount(0);
  await carrito(page).getByTestId("aplicar-a-todas-las-familias").click();
  /* «Pagar ahora» va SIEMPRE al resumen (2026-10-15, 32b414b): las copias que el
   * cliente aún no ha visto generadas se resuelven desde la alarma del cierre
   * (resolver y volver; ver e2e/v43-alarma-lleva-y-regresa.spec.ts). */
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /revisa tu bordado y cierra/i })).toBeVisible();
});

test("un bordado se aplica a todas las familias desde Revisa y cierra", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE CARRITO");
  for (const p of PEDIDO) await alCarrito(page, p.sku, p.piezas);

  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  /* Solo la primera lleva bordado: se define y se va al cierre. */
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();
  await pasarPrendas(page);
  await page.getByRole("button", { name: "Un texto" }).click();
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);

  await page.getByTitle("Ver lo que llevas en el carrito").click();
  /* Falta definirlo: el único botón es «Personalizar el bordado (1 falta)». */
  await carrito(page).getByTestId("personalizar-el-bordado").click();
  // Sub-pasos del estudio: «Listo» y «Siguiente» hasta el tamaño (ahí sale GENERAR).
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
  await expect(page.getByRole("heading", { name: /revisa tu bordado y cierra/i })).toBeVisible();
  /* Lleva / Sin bordado vive en el carrito, que el «Editar» del cierre abre
   * (el «Pedido» del cierre es de sólo lectura). El recuadro «N de M prendas
   * llevan bordado» salió del carrito (Diego, 2026-10-16): se cuentan los
   * «Lleva bordado» marcados. */
  await page.getByTestId("cierre-editar-pedido").click();
  const hoja = carrito(page);
  const marcadas = hoja.getByRole("radio", { name: "Lleva bordado", checked: true });
  await expect(marcadas).toHaveCount(1);

  await hoja.getByTestId("aplicar-a-todas-las-familias").click();
  /* Todas quedan marcadas; las familias sin posición en el catálogo lo dicen. */
  await expect(marcadas).toHaveCount(PEDIDO.length);
});
