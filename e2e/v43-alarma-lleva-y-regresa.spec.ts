import { expect, test, type Page } from "@playwright/test";
import {
  claveDelTextoSiFalta,
  clienteNuevo,
  alCarrito,
  pasarPrendas,
  irAlCierre,
  letraYColorDelTexto,
  alTamanoEnLaPrenda,
  subPasoDelCierre,
  firmarElBordado,
} from "./entrar";

/* v43 · LA ALARMA LLEVA A RESOLVER Y REGRESA (Diego, 2026-10-15 noche).
 *
 * 2026-10-16: la copia de un arte que el cliente YA vio la genera el resumen
 * solo (`copias-ya-vistas.ts`, v51), así que ese camino ya no da alarma. La
 * alarma queda para el caso que sí la merece: un arte que NADIE ha generado.
 * Aquí: un texto definido en la camisa hasta «Tamaño en la prenda», sin tocar
 * GENERAR, y «Pagar ahora» (que ya no desvía al estudio). El cierre dice
 * «Falta en …: hay un bordado sin generar». Tocarla lleva al estudio de ESA
 * prenda con GENERAR a la mano —no a volver a analizar el logotipo—; al
 * generar, vuelve solo y la alarma ya no está. Qué resuelve qué:
 * `src/lib/resolver-alarma.ts` (`partidasConPendienteReal`). */

const carrito = (page: Page) => page.getByRole("dialog", { name: "Carrito del pedido" });

test.beforeEach(() => {
  test.slow();
});

/** Un bordado definido que nadie ha generado, y al resumen. */
async function conBordadoSinGenerar(page: Page) {
  await clienteNuevo(page, "CLIENTE ALARMA");
  await alCarrito(page, "CACSML0A2203C");

  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await carrito(page).getByTestId("personalizar-bordado-partida").nth(0).click();
  await pasarPrendas(page);
  await page.getByRole("button", { name: "Un texto" }).click();
  await claveDelTextoSiFalta(page);
  await page.getByLabel("Texto que va bordado").fill("UNITAM");
  await letraYColorDelTexto(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  /* NO se genera: se va a cobrar con el bordado sin ver. */
  await expect(page.getByRole("button", { name: /GENERAR MI BORDADO/i })).toBeVisible();
  await page.getByTitle("Ver lo que llevas en el carrito").click();
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  await expect(page.getByRole("heading", { name: /revisa (tu bordado )?y cierra/i })).toBeVisible({
    timeout: 20_000,
  });
}

/** El toque de la alarma cae en GENERAR de esa prenda, no en el logotipo. */
async function caeEnGenerar(page: Page) {
  await expect(page.getByTestId("barra-resolviendo")).toContainText(/Resolviendo/);
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: /GENERAR MI BORDADO/i })).toBeVisible();
  await expect(page.getByTestId("resultado-del-logotipo")).toHaveCount(0);
  await expect(page.getByTestId("de-donde-sale")).toHaveCount(0);
}

/** Generar en ESA prenda (si el estudio abrió antes de 4.4, se avanza). */
async function generarAqui(page: Page) {
  await expect(page.getByTestId("subpasos-del-estudio")).toBeVisible({ timeout: 15_000 });
  const generar = page.getByRole("button", { name: /GENERAR MI BORDADO/i });
  if (!(await generar.isVisible())) await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await generar.click();
}

/* RETIRADA (Diego, 2026-11-14): generar ya no es obligatorio, así que no hay alarma «sin generar» que tocar. */
test.skip("tocar «bordado sin generar» lleva al estudio de esa prenda y regresa al resumen", async ({
  page,
}) => {
  await conBordadoSinGenerar(page);
  await irAlCierre(page, "levantar");
  const alarma = page.getByTestId("alarma-del-cierre").filter({ hasText: /sin generar/ });
  await expect(alarma).toBeVisible();

  /* Tocar la alarma: al estudio, con la barra «Resolviendo». */
  await alarma.click();
  await caeEnGenerar(page);

  /* La barra no tapa el CARRITO. */
  const barra = (await page.getByTestId("barra-resolviendo").boundingBox())!;
  const carro = (await page.getByTitle("Ver lo que llevas en el carrito").boundingBox())!;
  const seCruzan =
    barra.x < carro.x + carro.width &&
    carro.x < barra.x + barra.width &&
    barra.y < carro.y + carro.height &&
    carro.y < barra.y + barra.height;
  expect(seCruzan).toBe(false);

  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();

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

/* RETIRADA (Diego, 2026-11-14): generar ya no es obligatorio, así que no hay alarma «sin generar» que tocar. */
test.skip("en la FIRMA la alarma también se toca, y regresa a la firma", async ({ page }) => {
  await conBordadoSinGenerar(page);
  await irAlCierre(page, "firma");
  const alarma = page
    .getByTestId("alarmas-de-la-firma")
    .getByTestId("alarma-del-cierre")
    .filter({ hasText: /sin generar/ });
  await expect(alarma).toBeVisible();
  await alarma.click();
  await caeEnGenerar(page);
  await expect(page.getByTestId("volver-al-resumen")).toHaveText(/Volver al resumen/);
  await generarAqui(page);

  /* Vuelve solo, al sub-paso de la firma, y ya no falta nada ahí. */
  await expect(subPasoDelCierre(page, "firma")).toBeVisible({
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
  await expect(subPasoDelCierre(page, "firma")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByTestId("barra-resolviendo")).toHaveCount(0);
});

/* GENERAR YA NO ES OBLIGATORIO (Diego, 2026-11-14: «quita la restricción de que
 * el cliente a huevo tiene que ver el bordado generado»). Sin generar, el cierre
 * no lanza la alarma «sin generar» y la firma se puede dar. */
test("sin generar: no hay alarma «sin generar» y se puede firmar", async ({ page }) => {
  await conBordadoSinGenerar(page);
  await expect(
    page.getByTestId("alarma-del-cierre").filter({ hasText: /sin generar/ }),
  ).toHaveCount(0);
  await irAlCierre(page, "firma");
  await expect(subPasoDelCierre(page, "firma")).toBeVisible({ timeout: 20_000 });
  await firmarElBordado(page);
  await expect(page.getByText(/bordado firmado por el cliente/i)).toBeVisible();
  await expect(
    page.getByTestId("alarma-del-cierre").filter({ hasText: /sin generar/ }),
  ).toHaveCount(0);
});
