import { expect, test } from "@playwright/test";
import { alCarrito, clienteNuevo, marcarDesdeElCarrito } from "./entrar";

/* v44 · MEDIDA LIBRE DEL LOGOTIPO CON LÍMITE DEL BASTIDOR (Diego, 2026-10-15).
 *
 * Por el camino de Diego (carrito → «Personalizar bordado» → 4.1 → 4.2 → 4.3):
 * en el inspector de 4.3 se escriben «Alto (cm)» y «Ancho (cm)»;
 *   · una medida válida se clasifica sola en el tamaño del ERP y deja generar;
 *   · una que rebasa la posición en la talla saca la leyenda en ROJO y
 *     «Generar mi bordado personalizado» queda deshabilitado;
 *   · al corregirla, se habilita.
 * Lógica: `src/lib/medida-libre.ts`; eval `reglas-medida-libre.ts`. */

test.beforeEach(() => {
  test.slow();
});

test("medida libre: clasifica, bloquea fuera del bastidor y se corrige", async ({ page }, info) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6316C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await marcarDesdeElCarrito(page, /POLO/i);

  /* 4.1 Logotipo del índice. */
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = page.getByTestId("resultado-seguir");
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();

  /* 4.2 Dónde va. */
  await page.getByTestId("logotipo-para-asignar").first().click();
  /* «+ posiciones» va plegado (15-oct): se abre antes de elegir una de las más usadas. */
  await page.getByTestId("mas-posiciones-Pecho-izquierdo").click();
  await page.getByTestId("posicion-top").and(page.locator(":enabled")).first().click();
  await page.getByTestId("continuar-posiciones").click();

  /* 4.3 Tamaño: los dos campos. */
  const alto = page.getByTestId("medida-libre-alto");
  const ancho = page.getByTestId("medida-libre-ancho");
  await expect(alto).toBeVisible();
  await expect(alto).toHaveAttribute("inputmode", "decimal");
  const generar = page.getByTestId("generar-bordado");
  const error = page.getByTestId("medida-libre-error");

  /* Válida: 5 × 3 cm → Chico, sin rojo, deja generar. */
  await alto.fill("3");
  await ancho.fill("5");
  await expect(page.getByTestId("medida-libre-clase")).toHaveText(/Entra en Chico/);
  await expect(
    page.locator('[data-testid="tamano-segmento"][data-tamano="chico"]'),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(error).toHaveCount(0);
  await expect(page.getByTestId("medida-del-tamano")).toContainText("5.0 × 3.0 cm");
  await expect(generar).toBeEnabled();

  /* Fuera del bastidor: 60 × 60 cm. */
  await alto.fill("60");
  await ancho.fill("60");
  await expect(error).toBeVisible();
  await expect(error).toContainText(
    /No se puede poner 60×60 cm en este bastidor: el máximo en .+ talla .+ es /,
  );
  const color = await error.evaluate((el) => getComputedStyle(el).color);
  const [r, g, b] = (color.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  expect(r).toBeGreaterThan(150);
  expect(g).toBeLessThan(110);
  expect(b).toBeLessThan(110);
  await expect(alto).toHaveAttribute("aria-invalid", "true");
  await expect(generar).toBeDisabled();
  await expect(page.getByTestId("medida-bloquea-generar")).toBeVisible();
  /* «Para levantar · N/M» se quitó del menú (Diego, 2026-10-16); el bloqueo
   * sigue: rojo + «Generar» deshabilitado + aviso de que la medida bloquea. */
  await expect(page.getByTestId("para-levantar")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath(`medida-libre-rojo-${info.project.name}.png`) });

  /* Corregida: 10 × 6 → se habilita. */
  await alto.fill("6");
  await ancho.fill("10");
  await expect(error).toHaveCount(0);
  await expect(generar).toBeEnabled();
  await expect(page.getByTestId("medida-bloquea-generar")).toHaveCount(0);
});
