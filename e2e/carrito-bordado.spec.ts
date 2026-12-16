import { expect, test, type Page } from "@playwright/test";
import {
  elegirTexto,
  sinCompuertaPorOmision,
  clienteNuevo,
  alCarrito,
  abrirTalla,
  pasarPrendas,
  alTamanoEnLaPrenda,
  letraYColorDelTexto,
  asignarPosicion,
  confirmarBorrado,
  personalizarDelCarrito,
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
  /* BAISTCBA6830U salió del catálogo vivo del ERP (2-dic): otra bata con tallas. */
  { sku: "BAISMC0C4210U", piezas: 3, nombre: /BATA/i },
  { sku: "PLCSCR0A3715U", piezas: 3, nombre: /PLAY C\/RED/i },
] as const;

const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);
const carrito = (page: Page) => page.getByTestId("panel-del-pedido");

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

test("Al carrito cierra la ficha y el catálogo conserva su scroll", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE CARRITO");
  /* «Al carrito» cierra la ficha sola (Diego, 2026-10-19; antes se quedaba,
   * 2026-10-16): el catálogo vuelve a la búsqueda y al scroll de antes y
   * avisa lo que entró. */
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
  await page.getByTestId("agregar-al-pedido").click();
  await expect(page.getByTestId("catalogo-agregado")).toContainText("Agregado al pedido");
  await expect(page.getByTestId("catalogo-agregado")).toContainText("1 pieza");
  await expect(page.locator("section.prendas-hoja")).toHaveCount(0);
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
    await expect(page.getByTestId("subpasos-del-estudio")).toHaveCount(0);
  }

  await page.getByTestId("ver-pedido-y-continuar").click();
  const hoja = carrito(page);
  await expect(hoja).toBeVisible();
  /* El resumen completo: cada modelo, y el IVA de la sucursal. */
  for (const p of PEDIDO) await expect(hoja.getByText(p.sku, { exact: true })).toBeVisible();
  await expect(hoja.getByText(/IVA \d+ %/)).toBeVisible();

  /* Sin bordado marcado, pagar lleva directo al cierre. */
  await hoja.getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByRole("heading", { name: /revisa y cierra/i })).toBeVisible();
  /* Y desde el cierre se puede bordar cualquiera: su «Pedido» es de sólo
   * lectura y «Editar» abre el carrito, donde cada prenda trae su botón al
   * estudio (sin «Lleva / Sin bordado» desde el 2026-11-23). */
  await page.getByTestId("cierre-editar-pedido").click();
  /* SIN BOTÓN POR PRENDA (Diego, 30-nov noche): cada prenda a la vista y UN
   * solo «Personalizar logotipo», el grande del carrito. */
  await expect(carrito(page).getByTestId("personalizar-bordado-partida")).toHaveCount(0);
  await expect(personalizarDelCarrito(carrito(page))).toBeVisible();
  await expect(carrito(page).getByTestId("carrito-partida")).toHaveCount(PEDIDO.length);
});

/* QUITAR UNA PRENDA SIEMPRE SE PREGUNTA (Diego, 2026-10-16), aunque no lleve
 * bordado: «Conservar» la deja, la acción en rojo la quita. */
test("quitar una prenda del carrito pide confirmación", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE QUITAR");
  await alCarrito(page, PEDIDO[0].sku, 1);
  await alCarrito(page, PEDIDO[1].sku, 3);
  await page.getByTestId("ver-pedido-y-continuar").click();
  const hoja = carrito(page);
  const quitar = hoja.getByRole("button", { name: /^Quitar .+ del pedido$/ }).first();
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

  await page.getByTestId("ver-pedido-y-continuar").click();
  const hoja = carrito(page);
  /* «Personalizar bordado» de la primera prenda manda directo a personalizarla. */
  await personalizarDelCarrito(hoja).click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  /* Con varias prendas, la primera pregunta es cuáles llevan bordado. */
  await pasarPrendas(page);
  /* «Un texto» es hoy la respuesta «Texto» de la compuerta, y su clave va
   * primero (nada preseleccionado): `elegirTexto` hace las dos cosas. */
  await sinCompuertaPorOmision(page);
  await elegirTexto(page, "LG006A");
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  /* Desde el 2026-10-15 el bordado no está definido hasta que tiene posición
   * (4.2 Dónde va; `src/lib/logo-sin-posicion.ts`): sin ella no se cobra ni
   * viaja al NT, y el carrito lo seguiría pidiendo. */
  await page.getByTestId("siguiente-al-tamano").click();
  await asignarPosicion(page, "Pecho izquierdo");

  /* Con un bordado ya definido, la primera lleva bordado y las demás siguen
   * lisas, cada una con su botón al estudio (sin «Lleva / Sin bordado»
   * desde el 2026-11-23). */
  await page.getByTestId("abrir-pedido").click();
  await expect(carrito(page)).toBeVisible();
  const llevan = carrito(page).locator(
    '[data-testid="estado-logotipo-partida"]:is([data-estado="definido"], [data-estado="falta"])',
  );
  await expect(llevan).toHaveCount(1);
  await expect(carrito(page).locator('[data-estado="falta"]')).toHaveCount(0);
  /* SIN BOTÓN POR PRENDA (Diego, 30-nov noche): cada prenda a la vista y UN
   * solo «Personalizar logotipo», el grande del carrito. */
  await expect(carrito(page).getByTestId("personalizar-bordado-partida")).toHaveCount(0);
  await expect(carrito(page).getByTestId("carrito-partida")).toHaveCount(PEDIDO.length);

  /* El bordado se copia a todas con el de todas las familias. */
  await carrito(page).getByTestId("aplicar-a-todas-las-familias").click();
  await expect(llevan).toHaveCount(PEDIDO.length);
  /* «Pagar ahora» va SIEMPRE al resumen (2026-10-15, 32b414b): las copias que el
   * cliente aún no ha visto generadas se resuelven desde la alarma del cierre
   * (resolver y volver; ver e2e/v43-alarma-lleva-y-regresa.spec.ts). */
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByTestId("subpasos-del-estudio")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /revisa tu bordado y cierra/i })).toBeVisible();
});

test("un bordado se aplica a todas las familias desde Revisa y cierra", async ({ page }) => {
  await clienteNuevo(page, "CLIENTE CARRITO");
  for (const p of PEDIDO) await alCarrito(page, p.sku, p.piezas);

  await page.getByTestId("ver-pedido-y-continuar").click();
  /* Solo la primera lleva bordado: se define y se va al cierre. */
  await personalizarDelCarrito(carrito(page)).click();
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible();
  await pasarPrendas(page);
  /* «Un texto» es hoy la respuesta «Texto» de la compuerta, y su clave va
   * primero (nada preseleccionado): `elegirTexto` hace las dos cosas. */
  await sinCompuertaPorOmision(page);
  await elegirTexto(page, "LG006A");
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);

  await page.getByTestId("abrir-pedido").click();
  /* EMPEZADO SIN POSICIÓN = PENDIENTE (2026-11-23): sin «Lleva bordado» en el
   * carrito, el texto ya escrito basta para que la prenda diga «Falta definir
   * el bordado» y «Pagar ahora» se frene; las otras, lisas, no cuentan. El
   * único botón es «Personalizar el bordado (1 falta)». */
  await expect(carrito(page).locator('[data-estado="falta"]')).toHaveCount(1);
  await expect(carrito(page).getByRole("button", { name: "Pagar ahora" })).toHaveCount(0);
  await expect(carrito(page).getByTestId("personalizar-el-bordado")).toContainText("1 falta");
  await carrito(page).getByTestId("personalizar-el-bordado").click();
  // Sub-pasos del estudio: «Listo» y «Siguiente» hasta el tamaño (ahí sale GENERAR).
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await page.getByRole("button", { name: /Revisar y firmar/i }).click();
  await expect(page.getByRole("heading", { name: /revisa tu bordado y cierra/i })).toBeVisible();
  /* Lleva / Sin bordado vive en el carrito, que el «Editar» del cierre abre
   * (el «Pedido» del cierre es de sólo lectura). El recuadro «N de M prendas
   * llevan bordado» salió del carrito (Diego, 2026-10-16): se cuentan los
   * «Lleva bordado» marcados. */
  await page.getByTestId("cierre-editar-pedido").click();
  const hoja = carrito(page);
  const marcadas = hoja.locator(
    '[data-testid="estado-logotipo-partida"]:is([data-estado="definido"], [data-estado="falta"])',
  );
  await expect(marcadas).toHaveCount(1);

  await hoja.getByTestId("aplicar-a-todas-las-familias").click();
  /* Todas quedan marcadas; las familias sin posición en el catálogo lo dicen. */
  await expect(marcadas).toHaveCount(PEDIDO.length);
});
