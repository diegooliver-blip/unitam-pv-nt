import { expect, test, type Page } from "@playwright/test";
import {
  clienteNuevo,
  alCarrito,
  pasarPrendas,
  alTamanoEnLaPrenda,
  letraYColorDelTexto,
  asignarPosicion,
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

test("Al carrito se queda en el catálogo, y el carrito lleva a pagar", async ({ page }) => {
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

  /* Un solo diseño a todas las marcadas, de cualquier familia. Desde el
   * 2026-10-14 la bata recibe el texto en la posición EQUIVALENTE de su propio
   * catálogo del ERP (`reglas/posiciones-por-familia.md`), no la misma clave
   * a ciegas; ya no hay «posición sin confirmar». */
  await carrito(page)
    .getByRole("button", { name: "Aplicar el mismo bordado a todas las prendas" })
    .click();
  await expect(carrito(page).getByText(/posición sin confirmar en el catálogo/)).toHaveCount(0);
  await expect(carrito(page).getByText(/“UNITAM”/)).toHaveCount(2);
  await expect(carrito(page).getByText("Falta definir el bordado")).toHaveCount(0);

  /* Aún sin generar: pagar regresa al estudio para generar (toque 4), una
   * vez por cada bordado que el cliente todavía no ha visto. */
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  const cierre = page.getByRole("heading", { name: /revisa tu bordado y cierra/i });
  const estudio = page.getByRole("heading", { name: /personaliza el bordado/i });
  await expect(estudio).toBeVisible();
  for (let i = 0; i < 3 && (await cierre.count()) === 0; i++) {
    await expect(estudio).toBeVisible();
    await pasarPrendas(page);
    // Sub-pasos del estudio: «Listo» y «Siguiente» hasta el tamaño (ahí sale GENERAR).
    await alTamanoEnLaPrenda(page, "Pecho izquierdo");
    await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
    await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
    await expect(cierre.or(estudio)).toBeVisible();
  }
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
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  // Sub-pasos del estudio: «Listo» y «Siguiente» hasta el tamaño (ahí sale GENERAR).
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
  await expect(page.getByRole("heading", { name: /revisa tu bordado y cierra/i })).toBeVisible();
  /* El cuadro «N de M prendas llevan bordado» vive en el carrito, que el
   * «Editar» del cierre abre (el «Pedido» del cierre es de sólo lectura). */
  await page.getByTestId("cierre-editar-pedido").click();
  const hoja = carrito(page);
  await expect(hoja.getByText(`1 de ${PEDIDO.length} prendas llevan bordado`)).toBeVisible();

  await hoja.getByTestId("aplicar-a-todas-las-familias").click();
  /* Todas quedan marcadas; las familias sin posición en el catálogo lo dicen. */
  await expect(
    hoja.getByText(`${PEDIDO.length} de ${PEDIDO.length} prendas llevan bordado`),
  ).toBeVisible();
});
