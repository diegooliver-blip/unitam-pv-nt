import { expect, test, type Page } from "@playwright/test";
import {
  clienteNuevo,
  alCarrito,
  pasarPrendas,
  irAlCierre,
  letraYColorDelTexto,
  alTamanoEnLaPrenda,
} from "./entrar";

/* v43 · LA ALARMA LLEVA A RESOLVER Y REGRESA (Diego, 2026-10-15 noche).
 *
 * El camino de Diego: un bordado generado en una camisa, y en el cierre
 * «Aplicar logotipo a todas las familias» lo copia a la polo (otra familia,
 * otra posición: el cliente NO la ha visto, `bordado-para-todas.ts` candado 1).
 * El cierre dice «Falta en Firma: Hay un bordado sin generar…». Tocarla lleva
 * al estudio de ESA prenda; al generar, vuelve solo al resumen y la alarma ya
 * no está. Qué resuelve qué: `src/lib/resolver-alarma.ts`. */

/* 2026-10-16 · Este camino ya NO produce la alarma: la copia de un arte que
 * el cliente ya vio la genera el resumen solo (`copias-ya-vistas.ts`, v51).
 * La alarma sólo queda para un arte que nadie ha generado; su destino lo
 * prueba `evals/datos/reglas-resolver-alarma.ts`. */
test.skip(true, "el caso de Diego ya no tiene alarma: ver v51-sin-alarma-falsa");

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

test.beforeEach(() => {
  test.slow();
});

/** El camino de Diego hasta tener un bordado copiado a otra familia sin ver. */
async function conBordadoSinGenerar(page: Page) {
  await clienteNuevo(page, "CLIENTE ALARMA");
  for (const sku of ["CACSML0A2203C", "PLCSTPCJ6316C"]) await alCarrito(page, sku);

  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(0).click();
  await pasarPrendas(page);
  await page.getByRole("button", { name: "Un texto" }).click();
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await expect(page.getByRole("heading", { name: /as[ií] van a quedar/i })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu bordado y cierra" })).toBeVisible();

  await page.getByTestId("cierre-editar-pedido").click();
  await carrito(page).getByRole("radio", { name: "Lleva bordado" }).nth(1).click();
  await carrito(page).getByRole("button", { name: "Cerrar el carrito" }).click();
  await page.getByRole("switch", { name: /Aplicar logotipo a todas las familias/ }).click();
  await page.getByTestId("confirmar-todas-las-familias").click();
}

/** Generar en ESA prenda (si el estudio abrió antes de 4.4, se avanza). */
async function generarAqui(page: Page) {
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible({ timeout: 15_000 });
  const generar = page.getByRole("button", { name: /GENERAR MI BORDADO/i });
  if (!(await generar.isVisible())) await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await generar.click();
}

test("tocar «bordado sin generar» lleva al estudio de esa prenda y regresa al resumen", async ({
  page,
}) => {
  await conBordadoSinGenerar(page);
  await irAlCierre(page, "levantar");
  const alarma = page.getByTestId("alarma-del-cierre").filter({ hasText: /sin generar/ });
  await expect(alarma).toBeVisible();

  /* Tocar la alarma: al estudio, con la barra «Resolviendo». */
  await alarma.click();
  await expect(page.getByTestId("barra-resolviendo")).toContainText(/Resolviendo/);
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible({ timeout: 15_000 });

  /* La barra no tapa el CARRITO. */
  const barra = (await page.getByTestId("barra-resolviendo").boundingBox())!;
  const carro = (await page.getByTitle("Ver lo que llevas en el carrito").boundingBox())!;
  const seCruzan =
    barra.x < carro.x + carro.width &&
    carro.x < barra.x + barra.width &&
    barra.y < carro.y + carro.height &&
    carro.y < barra.y + barra.height;
  expect(seCruzan).toBe(false);

  /* Generar en ESA prenda (si el estudio abrió antes de 4.4, se avanza). */
  const generar = page.getByRole("button", { name: /GENERAR MI BORDADO/i });
  if (!(await generar.isVisible())) await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await generar.click();

  /* Vuelve solo al resumen, y la alarma desapareció. */
  await expect(page.getByRole("heading", { name: "Revisa tu bordado y cierra" })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByTestId("barra-resolviendo")).toHaveCount(0);
  await irAlCierre(page, "levantar");
  await expect(
    page.getByTestId("alarma-del-cierre").filter({ hasText: /sin generar/ }),
  ).toHaveCount(0);
});

test("en la FIRMA la alarma también se toca, y regresa a la firma", async ({ page }) => {
  await conBordadoSinGenerar(page);
  await irAlCierre(page, "firma");
  const alarma = page
    .getByTestId("alarmas-de-la-firma")
    .getByTestId("alarma-del-cierre")
    .filter({ hasText: /sin generar/ });
  await expect(alarma).toBeVisible();
  await alarma.click();
  await expect(page.getByTestId("barra-resolviendo")).toContainText(/Resolviendo/);
  await expect(page.getByTestId("volver-al-resumen")).toHaveText(/Volver al resumen/);
  await generarAqui(page);

  /* Vuelve solo, al sub-paso de la firma, y ya no falta nada ahí. */
  await expect(page.getByTestId("cierre-ir-firma")).toHaveAttribute("aria-current", "step", {
    timeout: 20_000,
  });
  await expect(page.getByTestId("barra-resolviendo")).toHaveCount(0);
  await expect(
    page.getByTestId("alarma-del-cierre").filter({ hasText: /sin generar/ }),
  ).toHaveCount(0);
});

test("la CAMPANA va al paso exacto y regresa a donde estaba", async ({ page }) => {
  await conBordadoSinGenerar(page);
  await irAlCierre(page, "firma");
  await page.getByTestId("campana-de-alertas").click();
  await page
    .getByTestId("panel-de-alertas")
    .getByTestId("alerta")
    .filter({ hasText: /Firma del bordado/ })
    .click();
  /* Al estudio de ESA prenda (no al paso general), con la barra de regreso. */
  await expect(page.getByTestId("barra-resolviendo")).toContainText(/Resolviendo/);
  await generarAqui(page);
  await expect(page.getByTestId("cierre-ir-firma")).toHaveAttribute("aria-current", "step", {
    timeout: 20_000,
  });
  await expect(page.getByTestId("barra-resolviendo")).toHaveCount(0);
});
