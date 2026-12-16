import { expect, test, type Page } from "@playwright/test";
import {
  personalizarDelCarrito,
  clienteNuevo,
  alCarrito,
  marcarDesdeElCarrito,
  pasarPrendas,
} from "./entrar";

/* QUÉ PRENDAS LLEVAN BORDADO · YA NO ES UNA PREGUNTA DEL ESTUDIO (v39).
 *
 * Fue el paso 1 («¿Qué prendas van a llevar bordado?», selección múltiple).
 * Se quitó: el estudio abre directo en «¿Dónde va el bordado?» sobre la
 * prenda con la que se llegó, o la primera marcada, o la primera del pedido.
 * La marca sigue siendo UNA sola, la «lleva bordado» del carrito y del cierre
 * (`marcarBordado` en `pedido-erp.tsx`); cuáles más reciben el bordado se
 * decide en el cierre (`pagar()` en `routes/index.tsx`). */

const PEDIDO = [
  { sku: "CAVSML0F4301C", piezas: 1, nombre: /CAMISA DE VESTIR/i },
  { sku: "BAHSMCCC4202D", piezas: 3, nombre: /BATA CORTA/i },
  /* Tercera familia: el pantalón PAISCR0A19 ya no se ofrece (sin foto,
   * `seOfrece`, 2026-10-13); la gorra ocupa su lugar. */
  { sku: "GOCSTP0A2801U", piezas: 3, nombre: /GORRA TIPO POLO/i },
] as const;

/** Capturas de evidencia, solo si se pide una carpeta. */
async function capturar(page: Page, nombre: string) {
  const dir = process.env["CAPTURAS_DIR"];
  if (dir) await page.screenshot({ path: `${dir}/${nombre}.png` });
}

test.beforeEach(() => {
  test.slow();
});

test("el estudio no pregunta qué prendas: abre en la prenda con la que se llegó", async ({
  page,
}) => {
  await clienteNuevo(page, "CLIENTE VARIAS PRENDAS");
  for (const p of PEDIDO) await alCarrito(page, p.sku, p.piezas);

  /* Sin ninguna marcada, «Personalizar el bordado» abre en la PRIMERA del
   * pedido, y abre directo en «¿Dónde va el bordado?». */
  await page.getByTestId("ver-pedido-y-continuar").click();
  await /* UN solo botón (Diego, 2026-10-15): sin marcadas no hay «Personalizar el
   * bordado»; marcar «Lleva bordado» en la PRIMERA abre el estudio en ella. */
  personalizarDelCarrito(page.getByTestId("panel-del-pedido")).click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  await pasarPrendas(page);
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute(
    "data-descripcion",
    PEDIDO[0].nombre,
  );
  /* Ni tarjetas de prendas ni «Seguir»: la prenda grande ya está a la vista. */
  await expect(page.getByTestId("prenda-a-bordar")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Seguir", exact: true })).toHaveCount(0);
  await capturar(page, "1-estudio-directo");
});

test("el renglón de una prenda del carrito abre el estudio en ella", async ({ page }) => {
  test.fixme(
    true,
    "2026-12-15: el carrito ya no trae botón por renglón (un solo «Personalizar logotipo» desde el " +
      "2026-11-30) ni recuerda la última prenda abierta (`ultimaMarcada` es null fijo en " +
      "SeleccionBordado.tsx): la prenda se cambia en la lista «Prenda» del estudio (e2e v113).",
  );
  await clienteNuevo(page, "CLIENTE VARIAS PRENDAS");
  for (const p of PEDIDO) await alCarrito(page, p.sku, p.piezas);
  await page.getByTestId("ver-pedido-y-continuar").click();

  /* Se marca la BATA en el carrito: el estudio abre EN la bata, la prenda con
   * la que se llegó, sin preguntar nada antes. */
  await marcarDesdeElCarrito(page, PEDIDO[1].nombre);
  await pasarPrendas(page);
  await capturar(page, "2-en-la-bata");

  /* Y el botón grande del carrito vuelve a la bata (la última cuyo estudio se
   * abrió desde su renglón), no a la primera del pedido. Desde el 2026-11-23
   * no hay «Lleva bordado» que leer: la bata sigue lisa (sin bordado
   * definido) y su renglón ofrece «Personalizar logotipo». */
  await page.getByTestId("abrir-pedido").click();
  const hoja = page.getByTestId("panel-del-pedido");
  await expect(
    hoja
      .getByTestId("carrito-partida")
      .filter({ hasText: PEDIDO[1].nombre })
      .getByRole("button", { name: "Personalizar logotipo" }),
  ).toBeVisible();
  await hoja
    .getByTestId("personalizar-el-bordado")
    .or(hoja.getByTestId("editar-logotipo-nuevo"))
    .click();
  await pasarPrendas(page);
  await expect(page.getByTestId("prenda-activa")).toHaveAttribute(
    "data-descripcion",
    PEDIDO[1].nombre,
  );
  await capturar(page, "3-de-vuelta-en-la-bata");
});
