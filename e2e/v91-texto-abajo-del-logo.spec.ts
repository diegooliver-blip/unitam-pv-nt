import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import {
  alCarrito,
  alTamanoEnLaPrenda,
  clienteNuevo,
  cruzarElMarcado,
  elegirLogotipo,
  letraYColorDelTexto,
  sinCompuertaPorOmision,
  colocarTexto,
  aceptarLogotipo,
  logotipoListo,
  personalizarDelCarrito,
} from "./entrar";

/* v91 · TEXTO DE 2 RENGLONES ABAJO DEL LOGOTIPO (Diego, ola 24-nov, vuelta 2;
 * reproducido en producción con ERP vivo). Antes sólo había zona tocable
 * ARRIBA del logotipo y, arrastrado abajo, el texto conservaba la clave «arriba
 * del logo» (0806LF). Ahora: zona arriba y zona abajo; tocar la de abajo deja
 * la clave de abajo (en la camisa, 0806HQ: el ERP no tiene «abajo del logo» de
 * 2 textos y la pantalla lo dice); cruzar el logotipo cambia la clave; el plan
 * de «Simular envío» lleva la clave de abajo y la observación «abajo del
 * logotipo, a 5 cm». Nunca «Levantar». */

const CAPTURAS =
  process.env.CAPTURAS_V91 ??
  "C:/Users/SISTEM~1/AppData/Local/Temp/claude/8b89d31a2f6aa6e0/03539d75-2bdd-40fd-aa0f-70cfeaae42eb/scratchpad";
const carrito = (page: Page) => page.getByTestId("panel-del-pedido");

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

test("camisa: logo pecho izq + texto 2 renglones ABAJO tocando la zona de abajo", async ({
  page,
}, info) => {
  const pref = `${CAPTURAS}/prod2b-${info.project.name}`;
  await clienteNuevo(page, "CLIENTE TEXTO ABAJO V91");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "CACSML0A2203C");
  await page.getByTestId("ver-pedido-y-continuar").click();
  await personalizarDelCarrito(carrito(page)).click();
  await expect(page.getByTestId("que-va-en-la-posicion")).toBeVisible({ timeout: 15_000 });
  await elegirLogotipo(page);
  const d = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 180,
    y: 200,
    w: 240,
    h: 180,
    color: "#c0392b",
  });
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(d.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  await aceptarLogotipo(page);
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  /* v46 (DEFINIDO 2026-12-01): «+ Texto en el pecho» del estudio escribe el texto
   * dentro del estudio, sin la prenda de zonas. Esta prueba es de las zonas
   * arriba/abajo del logotipo, que siguen en el paso «Logotipo»: se va ahí. */
  /* La tira «Logotipo · Estudio · Revisar» ya no se pinta dentro del estudio
   * (Diego, 2026-12-02): al logotipo se vuelve con el «Atrás» de la pantalla,
   * que abre la tarjeta «Así quedó tu logotipo» con su «Agregar texto»
   * (2026-12-15). */
  await page.getByRole("button", { name: "Atrás", exact: true }).first().click();
  await expect(page.getByTestId("tarjeta-de-regreso")).toBeVisible();
  await page.getByTestId("agregar-texto").click();
  await page.getByTestId("clave-texto-LG007A").click();

  /* 1 · Zona arriba Y zona abajo del logotipo en el pecho izquierdo. */
  const prenda = page.getByTestId("prenda-del-texto");
  await expect(prenda).toBeVisible();
  const zona = (l: "arriba" | "abajo") =>
    page.locator(
      `[data-testid="zona-del-texto"][data-lado="izquierdo"][data-lado-del-logo="${l}"]:enabled`,
    );
  /* Si el texto ya entró en una clave del pecho izquierdo, falta la zona de su lado. */
  /* Antes de elegir, la prenda ofrece ambos lados (vuelta 5: pregunta dónde). */
  await expect(prenda).toHaveAttribute("data-elegido", "no");
  await expect(page.getByTestId("texto-donde-va")).toBeVisible();
  await expect(zona("arriba")).toHaveCount(1);
  await expect(zona("abajo")).toHaveCount(1);
  await page.screenshot({ path: `${pref}-1-zonas.png` });

  /* 2 · Tocar la zona de ABAJO: clave de abajo (0806HQ), lado abajo, aviso. */
  await zona("abajo").click();
  await expect(prenda).toHaveAttribute("data-en-su-lugar", "si");
  await expect(prenda).toHaveAttribute("data-clave", "0806HQ");
  const colocado = page.getByTestId("texto-colocado");
  await expect(colocado).toHaveAttribute("data-lado", "abajo");
  await expect(page.getByTestId("aviso-lado-del-logo")).toContainText("0806HQ");
  /* Elegido: sólo ese lugar, ninguna otra zona pintada. */
  await expect(page.getByTestId("zona-del-texto")).toHaveCount(0);
  await page.getByTestId("texto-renglon-1").fill("JUAN PEREZ");
  await page.getByTestId("texto-renglon-2").fill("VENTAS");
  await letraYColorDelTexto(page);

  /* 3 · Cruzar el logotipo con el teclado: arriba → 0806LF; de vuelta → 0806HQ. */
  await colocado.focus();
  for (let k = 0; k < 30 && (await prenda.getAttribute("data-clave")) !== "0806LF"; k++) {
    await page.getByTestId("texto-colocado").focus();
    await page.keyboard.press("ArrowUp");
  }
  await expect(prenda).toHaveAttribute("data-clave", "0806LF");
  await expect(page.getByTestId("texto-colocado")).toHaveAttribute("data-lado", "arriba");
  await expect(page.getByTestId("aviso-lado-del-logo")).toHaveCount(0);
  /* «Cambiar» → abajo regresa a 0806HQ. */
  await colocarTexto(page, { pecho: "izquierdo", delLogo: "abajo" });
  await expect(prenda).toHaveAttribute("data-clave", "0806HQ");
  await expect(page.getByTestId("texto-colocado")).toHaveAttribute("data-lado", "abajo");

  /* 4 · Abajo a 5 cm (flecha abajo aleja). */
  for (let k = 0; k < 25; k++) {
    const c = page.getByTestId("texto-colocado");
    const s = Number(await c.getAttribute("data-separacion"));
    if (s === 5) break;
    await c.focus();
    await page.keyboard.press(s < 5 ? "ArrowDown" : "ArrowUp");
  }
  await expect(page.getByTestId("texto-colocado")).toHaveAttribute("data-separacion", "5");
  await expect(page.getByTestId("texto-colocado")).toHaveAttribute("data-lado", "abajo");
  await expect(prenda).toHaveAttribute("data-clave", "0806HQ");
  await page.screenshot({ path: `${pref}-2-abajo-5cm.png` });

  /* 5 · Hasta «Simular envío»: clave HQ y la observación de abajo a 5 cm. */
  await page.getByRole("button", { name: /Siguiente: dónde va/i }).click();
  await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
  await page.getByRole("button", { name: /Revisar y firmar/i }).click({ timeout: 60_000 });
  await expect(page.getByTestId("resumen-costos")).toBeVisible({ timeout: 20_000 });
  /* 5b · Super Fast en la hoja: su renglón explícito junto a los logotipos
   * (+$40 por logotipo × pieza y +$50 por la digitalización del arte nuevo, con IVA), y los renglones suman el total. */
  const fast = page.getByTestId("hoja-pedido-fast");
  await expect(fast).toBeEnabled();
  {
    const dinero = (s: string) => Number(s.replace(/[^\d.-]/g, ""));
    const total0 = dinero(await page.getByTestId("hoja-total").innerText());
    await fast.check();
    const renglon = page.getByTestId("hoja-renglon-fast");
    await expect(renglon).toContainText("Super Fast · 2 logotipos · 1 digitalización");
    await expect(renglon).toContainText("+$130.00");
    await expect
      .poll(async () => dinero(await page.getByTestId("hoja-total").innerText()) - total0)
      .toBeCloseTo(130, 1);
    const tabla = page.locator(".hoja-tabla--resumen tbody");
    const filas = await tabla
      .locator("tr:not(.hoja-resumen__hijo)")
      .evaluateAll((trs) => trs.map((tr) => tr.lastElementChild?.textContent ?? ""));
    const suma = filas.reduce((s, x) => s + dinero(x), 0);
    expect(suma).toBeCloseTo(dinero(await page.getByTestId("hoja-total").innerText()), 1);
    await renglon.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${pref}-4-hoja-fast.png` });
  }
  await page.getByTestId("simular-punto-de-venta").click();
  const plan = page.getByTestId("plan-punto-de-venta");
  await expect(plan).toBeVisible();
  const txt = (await plan.getByTestId("plan-json").textContent()) ?? "";
  expect(txt).toMatch(/Bordados CACSML0A2203C 0806HQ: Texto 1 y 2 abajo del logotipo, a 5 cm/);
  expect(txt).not.toMatch(/0806LF/);
  expect(txt).toMatch(/"cvePosic":\s*"HQ"/);
  expect(txt).not.toMatch(/"cvePosic":\s*"LF"/);
  await page.screenshot({ path: `${pref}-3-simular.png` });
});
