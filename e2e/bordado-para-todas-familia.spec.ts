import { expect, test, type Page } from "@playwright/test";
import {
  clienteNuevo,
  alCarrito,
  firmarYLevantar,
  pasarPrendas,
  letraYColorDelTexto,
} from "./entrar";

/* «APLICAR BORDADO A TODAS LAS FAMILIAS» · lo que se hereda y lo que no.
 *
 * Dentro de la familia del origen (misma clasificación ERP y misma manga) la
 * copia es la misma vista previa que el cliente ya vio: hereda el «generado»
 * y «Pagar ahora» va directo al cierre, sin volver al estudio. Una prenda de
 * otra familia recibe el MISMO logotipo en las MISMAS posiciones y también
 * queda lista: ya no hay «Verifica este bordado».
 * La firma sigue en el cierre, sobre todo el pedido. Ver
 * `src/lib/bordado-para-todas.ts`. */

/** Tres camisas casuales de manga larga: PT_CAMISA · manga larga. */
const CAMISAS = ["CACSML0A2203C", "CACSML0A2245C", "CACSML0A2284C"] as const;
/** Polo con catálogo de posiciones que admite la espalda: PT_PLAYERA. */
const POLO = "PLCSTPCJ6316C";

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });
const estudio = (page: Page) => page.getByRole("heading", { name: /personaliza el bordado/i });
const cierre = (page: Page) =>
  page.getByRole("heading", { name: /revisa y cierra|revisa tu bordado y cierra/i });

/** Borda la primera prenda con un texto en `parte`, lo genera (toque 4) y
 *  abre el carrito para aplicarlo a todas las familias. */
async function bordarGenerarYAplicar(page: Page, parte: string) {
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await expect(estudio(page)).toBeVisible();
  await pasarPrendas(page);
  await page.getByTestId(`parte-${parte}`).click();
  await page.getByTestId("continuar-posiciones").click();
  await page.getByRole("button", { name: "Un texto" }).click();
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  // Sub-pasos del estudio: del logotipo se pasa al tamaño con «Siguiente».
  if (await page.getByTestId("siguiente-al-tamano").isVisible())
    await page.getByTestId("siguiente-al-tamano").click();
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });

  await page.getByTitle("Ver lo que llevas en el carrito").click();
  await expect(carrito(page)).toBeVisible();
  await carrito(page).getByTestId("aplicar-a-todas-las-familias").click();
}

test.beforeEach(() => {
  test.slow();
});

test("misma familia: se genera una vez, se aplica a todas y se paga sin volver al estudio", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE MISMA FAMILIA");
  for (const sku of CAMISAS) await alCarrito(page, sku, 2);

  await bordarGenerarYAplicar(page, "Pecho-izquierdo");
  const hoja = carrito(page);
  await expect(hoja.getByText(`3 de 3 prendas llevan bordado`)).toBeVisible();
  await expect(hoja.getByText(/lista, misma vista previa/)).toBeVisible();
  /* Ninguna de la misma familia pide verificarse. */
  await expect(hoja.getByTestId("verifica-este-bordado")).toHaveCount(0);

  /* «Pagar ahora» llega a Revisa y cierra, sin pasar por el estudio. */
  await hoja.getByRole("button", { name: "Pagar ahora" }).click();
  await expect(cierre(page)).toBeVisible();
  await expect(estudio(page)).toHaveCount(0);

  /* La firma y el folio siguen existiendo, en su orden. */
  await firmarYLevantar(page);
});

test("otra familia: recibe el mismo bordado, sin «Verifica este bordado», y se paga sin volver al estudio", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE MISMA FAMILIA");
  await alCarrito(page, CAMISAS[0], 2);
  await alCarrito(page, CAMISAS[1], 2);
  await alCarrito(page, POLO, 2);

  await bordarGenerarYAplicar(page, "Espalda");
  const hoja = carrito(page);
  /* El polo —otra familia— lleva el mismo logotipo en la misma posición. */
  await expect(hoja.getByText(`3 de 3 prendas llevan bordado`)).toBeVisible();
  await expect(hoja.getByText("Falta definir el bordado")).toHaveCount(0);
  await expect(hoja.getByTestId("verifica-este-bordado")).toHaveCount(0);

  /* «Pagar ahora» llega a Revisa y cierra, sin pasar por el estudio. */
  await hoja.getByRole("button", { name: "Pagar ahora" }).click();
  await expect(cierre(page)).toBeVisible();
  await expect(estudio(page)).toHaveCount(0);
});
