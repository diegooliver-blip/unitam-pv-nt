import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { cruzarElMarcado, logotipoListo, sembrarSesion } from "./entrar";

/* La reconstrucción es una función de servidor y desde el 2026-12-14 ninguna
 * contesta sin la sesión firmada: la tablet de la prueba trae la de pruebas. */
test.beforeEach(async ({ page }) => {
  await sembrarSesion(page);
  await cruzarElMarcado(page);
});

/* LA RECONSTRUCCIÓN POR IA, en el navegador de verdad, con el proveedor
 * SIMULADO (sin red ni costo).
 *
 * `playwright.config.ts` levanta el servidor con
 * `IMAGEN_IA_PROVEEDOR=simulado` e `IMAGEN_IA_SIMULADO_DIR=e2e/fixtures/reconstruccion`:
 * el simulado devuelve `<ancho>x<alto>.png` de esa carpeta según las medidas
 * de la foto que llega. `reconstruccion-foto-borrosa.png` mide 1203 × 901 (una
 * medida que ninguna otra prueba usa) y es el escudo de
 * `evals/logos-de-prueba/01-recorte.png` desenfocado: el pipeline dice
 * «volver a tomar» (borrosa). `reconstruccion/1203x901.png` es el MISMO escudo
 * limpio sobre blanco, que es lo que tendría que devolver el modelo.
 *
 * OJO con `reuseExistingServer`: un `vite preview` levantado a mano sin esas
 * dos variables contesta «no disponible» y esta prueba falla en la
 * comparación. */

const FOTO = readFileSync("e2e/fixtures/reconstruccion-foto-borrosa.png");

async function subirFotoBorrosa(page: Page) {
  await page.goto("/logotipo");
  await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();
  await page.setInputFiles('input[type="file"]', {
    name: "foto-borrosa.png",
    mimeType: "image/png",
    buffer: FOTO,
  });
}

test("foto que no alcanza → reconstrucción comparada con la foto → «Usar este»", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await subirFotoBorrosa(page);

  const comparacion = page.getByTestId("comparacion-reconstruida");
  await expect(comparacion).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId("etiqueta-reconstruido")).toContainText(
    "Reconstruido por IA a partir de tu foto — revisa que sea tu logotipo",
  );
  await expect(comparacion.getByRole("img", { name: "La foto que subiste" })).toBeVisible();
  await expect(
    comparacion.getByRole("img", { name: "El logotipo reconstruido a partir de tu foto" }),
  ).toBeVisible();
  await expect(page.getByTestId("reconstruccion-otra-foto")).toBeVisible();

  /* Nada se usa sin el «sí» del cliente: aún no hay arte listo. */
  await expect(page.getByText("Listo. Este logotipo ya se puede usar en el pedido.")).toHaveCount(
    0,
  );

  await page.getByTestId("reconstruccion-usar").click();

  const resultado = logotipoListo(page);
  await expect(resultado).toBeVisible({ timeout: 60_000 });
  await expect(resultado).not.toHaveAttribute("data-estado", "volver-a-tomar");
  await expect(page.getByTestId("marca-reconstruido")).toBeVisible();
  /* «Así llegó» sigue siendo la foto del cliente. */
  await expect(resultado.getByRole("img", { name: "La foto que subiste" })).toBeVisible();

  /* La procedencia llega a la ficha, declarada. */
  await expect(page.getByTestId("ficha-pendientes")).toContainText("ARTE RECONSTRUIDO POR IA", {
    timeout: 30_000,
  });
});
