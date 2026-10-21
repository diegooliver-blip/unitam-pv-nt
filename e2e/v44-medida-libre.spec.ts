import { expect, test } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  marcarDesdeElCarrito,
  aceptarRecodificacionSiAparece,
} from "./entrar";

/* v44 · MEDIDA LIBRE DEL LOGOTIPO CON LÍMITE DEL BASTIDOR (Diego, 2026-10-15).
 *
 * Por el camino de Diego (carrito → «Personalizar bordado» → 4.1 → 4.2 → 4.3):
 * en el inspector de 4.3 se escriben «Alto (cm)» y «Ancho (cm)»;
 *   · una medida válida se clasifica sola en el tamaño del ERP y deja generar;
 *   · (2026-10-16) llegan LLENOS con una medida sugerida que cae en un tamaño;
 *   · una que rebasa la posición en la talla saca el AVISO (rojo sobre ámbar,
 *     «Puedes continuar, pero Bordados deberá revisarlo») y «Generar mi
 *     bordado personalizado» SIGUE habilitado (ya no bloquea);
 *   · al corregirla, el aviso se va.
 * Lógica: `src/lib/medida-libre.ts`; eval `reglas-medida-libre.ts`. */

test.beforeEach(() => {
  test.slow();
});

test("medida libre: sugerida llena, avisa fuera del bastidor sin bloquear y se corrige", async ({
  page,
}, info) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6316C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await marcarDesdeElCarrito(page, /POLO/i);

  /* 4.1 Logotipo del índice. */
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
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
  await page.locator('[data-testid^="mas-posiciones-"]').first().click();
  await page.getByTestId("posicion-top").and(page.locator(":enabled")).first().click();
  await page.getByTestId("continuar-posiciones").click();

  /* 4.3 Tamaño: los dos campos. */
  const alto = page.getByTestId("medida-libre-alto");
  const ancho = page.getByTestId("medida-libre-ancho");
  await expect(alto).toBeVisible();
  await expect(alto).toHaveAttribute("inputmode", "decimal");
  const generar = page.getByTestId("generar-bordado");
  const error = page.getByTestId("medida-libre-error");

  /* Sugerida (2026-10-16): los campos llegan llenos y caben en un tamaño. */
  await expect(alto).not.toHaveValue("");
  await expect(ancho).not.toHaveValue("");
  await expect(page.getByTestId("medida-libre-clase")).toHaveText(
    /Entra en (Chico|Mediano|Grande)/,
  );
  await expect(error).toHaveCount(0);
  await expect(generar).toBeEnabled();
  /* Chico: lado mayor ≤ el cm de la tarjeta Chico, «Entra en Chico» y la
   * proporción de la imagen real del logotipo (no cuadrada a ciegas). */
  await page.locator('[data-testid="tamano-segmento"][data-tamano="chico"]').click();
  const libre = page.getByTestId("medida-libre");
  await expect(libre).toHaveAttribute("data-tope-cm", /[0-9]/);
  const topeChico = Number(await libre.getAttribute("data-tope-cm"));
  const cmTarjeta = await page
    .locator('[data-testid="tamano-segmento"][data-tamano="chico"]')
    .innerText();
  expect(cmTarjeta).toContain(`${topeChico} cm`);
  await expect(page.getByTestId("medida-libre-clase")).toHaveText(/Entra en Chico/);
  await expect
    .poll(async () => Math.max(Number(await alto.inputValue()), Number(await ancho.inputValue())))
    .toBeLessThanOrEqual(topeChico);
  const src = await libre.getAttribute("data-arte-src");
  expect(src).toBeTruthy();
  const real = await page.evaluate(
    (u) =>
      new Promise<number>((ok) => {
        const i = new Image();
        i.onload = () => ok(i.naturalWidth / i.naturalHeight);
        i.onerror = () => ok(0);
        i.src = u;
      }),
    src!,
  );
  expect(real).toBeGreaterThan(0);
  const sugerida = Number(await ancho.inputValue()) / Number(await alto.inputValue());
  expect(Math.abs(sugerida - real) / real).toBeLessThan(0.05);
  info.annotations.push({
    type: "chico",
    description: `${await ancho.inputValue()}x${await alto.inputValue()} (tope ${topeChico}, proporción ${real.toFixed(2)})`,
  });
  await page.screenshot({
    path: info.outputPath(`medida-libre-sugerida-${info.project.name}.png`),
  });
  /* Cambiar de tamaño recalcula la sugerida mientras nadie escriba. */
  const antes = `${await alto.inputValue()}x${await ancho.inputValue()}`;
  const otro = page.locator('[data-testid="tamano-segmento"][aria-pressed="false"]').first();
  await otro.click();
  await expect(error).toHaveCount(0);
  await expect
    .poll(async () => `${await alto.inputValue()}x${await ancho.inputValue()}`)
    .not.toBe("");
  info.annotations.push({
    type: "sugerida",
    description: `${antes} → ${await alto.inputValue()}x${await ancho.inputValue()}`,
  });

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
  await expect(error).toContainText("Puedes continuar, pero Bordados deberá revisarlo");
  await expect(alto).toHaveAttribute("aria-invalid", "true");
  /* 2026-10-16: YA NO BLOQUEA. «Generar» habilitado y el aviso junto a él. */
  await expect(generar).toBeEnabled();
  await expect(page.getByTestId("medida-avisa-generar")).toBeVisible();
  /* Persistente: sigue ahí un momento después. */
  await page.waitForTimeout(1500);
  await expect(error).toBeVisible();
  /* «Para levantar · N/M» se quitó del menú (Diego, 2026-10-16). */
  await expect(page.getByTestId("para-levantar")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath(`medida-libre-rojo-${info.project.name}.png`) });

  /* Corregida: 10 × 6 → se habilita. */
  await alto.fill("6");
  await ancho.fill("10");
  await expect(error).toHaveCount(0);
  await expect(generar).toBeEnabled();
  await expect(page.getByTestId("medida-avisa-generar")).toHaveCount(0);
});
