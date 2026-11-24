import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { alCarrito, clienteNuevo, marcarDesdeElCarrito, tocarPunto } from "./entrar";

/* v44 · MEDIDA LIBRE DEL LOGOTIPO CON LÍMITE DEL BASTIDOR (Diego, 2026-10-15).
 *
 * Por el camino de Diego (carrito → «Personalizar bordado» → 4.1 → 4.2 → 4.3):
 * en el inspector de 4.3 se escriben «Alto (cm)» y «Ancho (cm)»;
 *   · una medida válida se clasifica sola en el tamaño del ERP y deja generar;
 *   · (2026-10-16) llegan LLENOS con una medida sugerida que cae en un tamaño;
 *   · (2026-11-24, orden 11) una que NO cabe en la posición se queda escrita,
 *     sale en rojo y «Generar mi bordado personalizado» se DESHABILITA con su
 *     razón (sustituye «puedes continuar» del 16-oct y el ajuste automático
 *     al escribir del 06-nov);
 *   · (2026-11-06) proporción fija; el aro se dibuja sobre el logotipo y la
 *     rueda lo agranda/achica siempre dentro del aro (y regresa adentro).
 * Lógica: `src/lib/medida-libre.ts`; eval `reglas-medida-libre.ts`. */

test.beforeEach(() => {
  test.slow();
});

test("medida libre: sugerida llena; la que no cabe se ajusta sola a lo más cercano con mini ventana y la rueda sigue en el aro", async ({
  page,
}, info) => {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6316C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await marcarDesdeElCarrito(page, /POLO/i);

  /* 4.1 Logotipo SUBIDO: el del índice de otra sucursal tiene el tamaño fijo
   * desde el 2026-10-23, y aquí se prueba la medida libre. */
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "logo-unitam.png",
    mimeType: "image/png",
    buffer: readFileSync("public/logo-unitam.png"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await page.getByTestId("resultado-seguir").click();
  const hilos = page.getByTestId("hilos-continuar");
  await expect(hilos).toBeEnabled({ timeout: 15_000 });
  await hilos.click();

  /* 4.2 Dónde va. */
  await page.getByTestId("logotipo-para-asignar").first().click();
  /* La botonera de posiciones se fue (Diego, 24-nov, orden 9): el punto verde
   * del pecho izquierdo pone el logotipo en su posición más usada (de frente). */
  const nombreElegida = "Pecho izquierdo";
  await tocarPunto(page, nombreElegida);
  await page.getByTestId("continuar-posiciones").click();

  /* 4.3 Tamaño: los dos campos. */
  const alto = page.getByTestId("medida-libre-alto");
  const ancho = page.getByTestId("medida-libre-ancho");
  await expect(alto).toBeVisible();
  /* 4.3 ENSEÑA LA POSICIÓN QUE SE AJUSTA (barrido v44, 2026-11-16). La
   * primera de «Más posiciones» hoy es de la espalda: elegirla con la prenda de
   * frente gira y, pasado el pulso (1.6 s), regresaba al frente; en 4.3 el
   * logotipo medido no se veía ni se dibujaba su aro. Pasado el pulso, la
   * prenda sigue en la vista de la posición. */
  if (/espalda/i.test(nombreElegida)) {
    await page.waitForTimeout(2000);
    await expect(page.locator('button[title="Espalda"][aria-pressed="true"]')).toBeVisible();
  }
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
        /* EL LOGOTIPO, NO EL LIENZO (barrido v44, 2026-11-16): la imagen que
         * se pinta en la prenda puede traer margen transparente alrededor
         * (el arte final pasó de 4.9:1 a un lienzo de 3.75:1) y la medida es la
         * del logotipo. Se mide la caja de lo que no es transparente. */
        i.onload = () => {
          const c = document.createElement("canvas");
          c.width = i.naturalWidth;
          c.height = i.naturalHeight;
          const x = c.getContext("2d")!;
          x.drawImage(i, 0, 0);
          const d = x.getImageData(0, 0, c.width, c.height).data;
          let x0 = c.width,
            y0 = c.height,
            x1 = -1,
            y1 = -1;
          for (let y = 0; y < c.height; y++)
            for (let xx = 0; xx < c.width; xx++)
              if (d[(y * c.width + xx) * 4 + 3]! > 16) {
                if (xx < x0) x0 = xx;
                if (xx > x1) x1 = xx;
                if (y < y0) y0 = y;
                if (y > y1) y1 = y;
              }
          ok(x1 < 0 ? i.naturalWidth / i.naturalHeight : (x1 - x0 + 1) / (y1 - y0 + 1));
        };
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

  /* NO CABE → SE AJUSTA SOLO (Diego, 2026-11-24, vuelta 3; sustituye «se
   * queda escrito en rojo y no avanza» de la orden 11). Mientras se escribe,
   * 60 cm sale en rojo y «Generar» se apaga; al salir del campo se baja a lo
   * más cercano que cabe (misma proporción) y la mini ventana dice por qué,
   * lo pedido y lo que quedó. «Aceptar» la cierra. */
  await ancho.fill("60");
  await expect(error).toBeVisible();
  await expect(generar).toBeDisabled();
  await ancho.press("Tab");
  const ventana = page.getByTestId("medida-ajustada");
  await expect(ventana).toBeVisible();
  await expect(ventana).toHaveAttribute("role", "dialog");
  await expect(page.getByTestId("medida-ajustada-razon")).toContainText(
    /^En .+, talla .+, el ERP permite hasta .+; lo dejamos en [\d.]+ × [\d.]+ cm \(ancho × alto\) para conservar la proporción del logotipo\.$/,
  );
  await expect(page.getByTestId("medida-ajustada-pidio")).toContainText(/^60 × /);
  await expect(page.getByTestId("medida-ajustada-aceptar")).toBeFocused();
  await expect(error).toHaveCount(0);
  await expect(generar).toBeEnabled();
  await expect(page.getByTestId("medida-avisa-generar")).toHaveCount(0);
  const maxAncho = Number(await ancho.inputValue());
  const maxAlto = Number(await alto.inputValue());
  expect(maxAncho).toBeLessThan(60);
  expect(Math.abs(maxAncho / maxAlto - real) / real).toBeLessThan(0.05);
  await expect(page.getByTestId("medida-ajustada-quedo")).toHaveText(`${maxAncho} × ${maxAlto} cm`);
  info.annotations.push({
    type: "ajustado",
    description: `${maxAncho}x${maxAlto} · ${await page.getByTestId("medida-ajustada-razon").innerText()}`,
  });
  await page.screenshot({
    path: process.env.CAPTURA_MEDIDA ?? info.outputPath(`medida-ajusta-${info.project.name}.png`),
  });
  /* Escape (o «Aceptar») la cierra; se puede seguir editando. */
  await page.keyboard.press("Escape");
  await expect(ventana).toHaveCount(0);
  /* Editar otra vez a algo inválido vuelve a proponer (con la pausa). */
  await alto.fill("80");
  await expect(ventana).toBeVisible({ timeout: 4_000 });
  expect(Number(await ancho.inputValue())).toBe(maxAncho);
  await page.getByTestId("medida-ajustada-aceptar").click();
  await expect(ventana).toHaveCount(0);

  /* La rueda sobre el logotipo sigue acotada al aro: un paso hacia arriba en
   * el tope no lo saca, con el aviso discreto. */
  const logo = page.locator('[data-rueda-medida="si"]');
  await expect(logo).toHaveCount(1);
  const caja = (await logo.boundingBox())!;
  await page.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
  const scroll0 = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, -100);
  const ajustado = page.getByTestId("medida-ajustada-al-aro");
  await expect(ajustado).toBeVisible();
  await expect(ajustado).toContainText(/Ajustado al aro de .+ talla .+: máx /);
  await expect(generar).toBeEnabled();

  /* El contorno del aro sobre el logotipo enfocado de la prenda. */
  const aro = page.getByTestId("aro-de-la-posicion");
  await expect(aro).toBeVisible();
  const cajaAro = (await aro.boundingBox())!;
  const cajaLogo = (await page.getByTestId("logo-sobre-la-prenda").boundingBox())!;
  /* Al máximo, el logotipo queda DENTRO del aro (1 px de holgura de dibujo). */
  expect(cajaLogo.width).toBeLessThanOrEqual(cajaAro.width + 1);
  expect(cajaLogo.height).toBeLessThanOrEqual(cajaAro.height + 1);

  /* RUEDA SOBRE EL LOGOTIPO: no desplaza la página; arriba en el tope no pasa
   * del aro; abajo achica en pasos finos con la proporción fija. */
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
