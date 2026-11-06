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
 *   · (2026-11-06) proporción fija y AJUSTE AUTOMÁTICO AL ARO: lo que se pasa
 *     se baja al máximo del aro (aviso discreto), el aro se dibuja sobre el
 *     logotipo y la rueda lo agranda/achica siempre dentro del aro.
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

  /* 2026-11-06 · PROPORCIÓN FIJA: escribir Ancho 5 recalcula Alto con la
   * proporción del logotipo → Chico, sin rojo, deja generar. */
  await ancho.fill("5");
  await expect(page.getByTestId("medida-libre-clase")).toHaveText(/Entra en Chico/);
  await expect
    .poll(async () => Number(await alto.inputValue()))
    .toBeCloseTo(Math.round((5 / real) * 10) / 10, 1);
  await expect(
    page.locator('[data-testid="tamano-segmento"][data-tamano="chico"]'),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(error).toHaveCount(0);
  await expect(generar).toBeEnabled();

  /* 2026-11-06 · AJUSTE AUTOMÁTICO AL ARO: 60 cm de ancho no bloquea, se baja
   * al máximo que cabe en el aro de la posición (talla más restrictiva), con
   * la misma proporción, y se avisa en texto discreto. */
  await ancho.fill("60");
  const ajustado = page.getByTestId("medida-ajustada-al-aro");
  await expect(ajustado).toBeVisible();
  await expect(ajustado).toContainText(/Ajustado al aro de .+ talla .+: máx /);
  await expect(error).toHaveCount(0);
  await expect(generar).toBeEnabled();
  const maxAncho = Number(await ancho.inputValue());
  const maxAlto = Number(await alto.inputValue());
  expect(maxAncho).toBeLessThan(60);
  expect(Math.abs(maxAncho / maxAlto - real) / real).toBeLessThan(0.05);
  info.annotations.push({
    type: "ajustado-al-aro",
    description: `${maxAncho}x${maxAlto} · ${await ajustado.innerText()}`,
  });

  /* El contorno del aro sobre el logotipo enfocado de la prenda. */
  const aro = page.getByTestId("aro-de-la-posicion");
  await expect(aro).toBeVisible();
  const logo = page.locator('[data-rueda-medida="si"]');
  await expect(logo).toHaveCount(1);
  const cajaAro = (await aro.boundingBox())!;
  const cajaLogo = (await page.getByTestId("logo-sobre-la-prenda").boundingBox())!;
  /* Al máximo, el logotipo queda DENTRO del aro (1 px de holgura de dibujo). */
  expect(cajaLogo.width).toBeLessThanOrEqual(cajaAro.width + 1);
  expect(cajaLogo.height).toBeLessThanOrEqual(cajaAro.height + 1);

  /* RUEDA SOBRE EL LOGOTIPO: no desplaza la página; arriba en el tope no pasa
   * del aro; abajo achica en pasos finos con la proporción fija. */
  const caja = (await logo.boundingBox())!;
  await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
  const scroll0 = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(200);
  expect(Number(await ancho.inputValue())).toBe(maxAncho);
  await expect(aro).toHaveAttribute("data-activo", "si");
  for (let i = 0; i < 3; i++) {
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(120);
  }
  await expect
    .poll(async () => Math.max(Number(await ancho.inputValue()), Number(await alto.inputValue())))
    .toBeCloseTo(Math.max(maxAncho, maxAlto) - 0.6, 1);
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll0);
  await expect(ajustado).toHaveCount(0);
  await page.screenshot({ path: info.outputPath(`medida-aro-${info.project.name}.png`) });
});
