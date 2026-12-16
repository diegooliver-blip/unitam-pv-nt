import { expect, test, type Page } from "@playwright/test";
import {
  claveDelTextoSiFalta,
  elegirTexto,
  sinCompuertaPorOmision,
  alCarrito,
  clienteNuevo,
  pasarPrendas,
  letraYColorDelTexto,
  alTamanoEnLaPrenda,
  personalizarDelCarrito,
} from "./entrar";

/* 7-C · EDICIÓN TOTAL DESDE EL CARRITO. Se arma un pedido real, se le pone un
 * bordado de texto, y desde el carrito se sube una pieza (el total cambia) y se
 * cambia el color de la prenda: el bordado tiene que seguir ahí. Ver
 * `src/components/EditorDePartida.tsx` y `src/lib/edicion-pedido.ts`. */

const CAMISA = "CACSML0A2203C";
const carrito = (page: Page) => page.getByTestId("panel-del-pedido");

async function abrirCarrito(page: Page) {
  if (!(await carrito(page).isVisible())) await page.getByTestId("abrir-pedido").click();
  await expect(carrito(page)).toBeVisible();
}

test.beforeEach(() => {
  test.slow();
});

test("carrito: subir cantidad recalcula el total y cambiar color conserva el bordado", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE EDICION TOTAL");
  await alCarrito(page, CAMISA, 2);

  await page.getByTestId("ver-pedido-y-continuar").click();
  await expect(carrito(page)).toBeVisible();
  await personalizarDelCarrito(carrito(page)).click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  await pasarPrendas(page);
  await sinCompuertaPorOmision(page);
  await elegirTexto(page, null);
  await claveDelTextoSiFalta(page);
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  // Logotipo primero (15-oct): luego «Dónde va» y el tamaño.
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });

  await abrirCarrito(page);
  const hoja = carrito(page);
  /* v48 (Diego 2026-12-02): el carrito ya no lleva los contadores «Prendas ·
   * Logotipos · Digitalizaciones»; las piezas se leen en la cuenta del
   * encabezado y el total en el pie. */
  await expect(hoja.getByTestId("contadores-carrito")).toHaveCount(0);
  const piezas = hoja.locator("header .flip-num");
  await expect(piezas).toContainText("2 pzas");

  /* Subir una pieza: la cuenta y el total cambian al instante. */
  const total = hoja.locator("footer dl > div").last();
  const antes = (await total.textContent()) ?? "";
  await hoja
    .getByRole("button", { name: /Una pieza más de la talla/ })
    .first()
    .click();
  await expect(piezas).toContainText("3 pzas");
  await expect(total).not.toHaveText(antes);

  /* Cambiar el color: otra variante del mismo genérico. */
  const selector = hoja.getByLabel("Modelo o color de la prenda");
  const opciones = await selector
    .locator("option")
    .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  const otra = opciones.find((v) => v !== CAMISA);
  expect(otra, "la camisa tiene otra variante").toBeTruthy();
  await selector.selectOption(otra!);
  await expect(hoja.getByText(otra!, { exact: true })).toBeVisible();
  /* El bordado sigue: el texto, el contador de logotipos y las piezas. */
  await expect(hoja.getByLabel("Bordados de la prenda")).toContainText("UNITAM");
  await expect(piezas).toContainText("3 pzas");
  await expect(
    hoja.locator(
      '[data-testid="estado-logotipo-partida"]:is([data-estado="definido"], [data-estado="falta"])',
    ),
  ).toHaveCount(1);
});
