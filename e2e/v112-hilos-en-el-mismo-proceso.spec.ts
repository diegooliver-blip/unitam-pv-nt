import { expect, test, type Page } from "@playwright/test";
import { abrirTalla, clienteNuevo, cruzarElMarcado, pasarTuLogo } from "./entrar";

/* LOS HILOS, EN EL MISMO PROCESO DEL LOGOTIPO (Diego, 2026-12-14: «después de
 * subir el logotipo, hacer el recorte, en ese mismo proceso que escojan sus
 * hilos y que el estudio de hilos sea mucho más interactivo»).
 *
 * 1 · [Usar] de la tarjeta abre el estudio de hilos enseguida, con «Elegir
 *     después» que sigue al estudio sin tocar nada.
 * 2 · Tocar un color del logotipo enfoca su ficha (sin pintar) y abre «Cambiar
 *     por», con clave y nombre del catálogo; cambiarlo se ve en la previa. */

const CAPTURAS = process.env["CAPTURAS_HILOS"] ?? "";
const foto = async (page: Page, nombre: string) => {
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
};

test.beforeEach(({ page }) => cruzarElMarcado(page));

async function hastaLaTarjeta(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 400;
    c.height = 200;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 400, 200);
    x.fillStyle = "#C41E2A";
    x.fillRect(10, 20, 120, 160);
    x.fillStyle = "#1C3A7A";
    x.fillRect(140, 20, 120, 160);
    x.fillStyle = "#F6C82A";
    x.fillRect(270, 20, 120, 160);
    return c.toDataURL("image/png");
  });
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("tarjeta-del-logotipo")).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId("tarjeta-del-logotipo")).toContainText("3 hilos", {
    timeout: 20_000,
  });
}

test("[Usar] abre los hilos enseguida y «Elegir después» no bloquea", async ({ page }) => {
  test.slow();
  await hastaLaTarjeta(page);
  await foto(page, "1-tarjeta");
  await page.getByTestId("tarjeta-usar").click();
  await pasarTuLogo(page);
  const estudio = page.getByTestId("seccion-hilos");
  await expect(estudio).toBeVisible();
  await expect(estudio).toContainText("Ahora, los hilos de tu logotipo");
  await expect(page.locator(".hl-chip")).toHaveCount(3);
  await expect(page.getByTestId("hilos-estados")).toContainText("3 sugeridos");
  /* Cabe sin desplazar: los dos botones de salida a la vista. */
  await expect(page.getByTestId("hilos-continuar")).toBeInViewport();
  await expect(page.getByTestId("hilos-despues")).toBeInViewport();
  await foto(page, "2-hilos-encadenados");
  await page.getByTestId("hilos-despues").click();
  await expect(estudio).toHaveCount(0);
  await expect(page.getByTestId("tarjeta-del-logotipo")).toHaveCount(0);
  await foto(page, "5-despues-al-estudio");
});

/** El color del centro de cada franja en la IMAGEN de la previa (no en la
 *  pantalla: el velo del hilo enfocado atenúa las otras zonas por diseño). */
const franjas = (page: Page) =>
  page.evaluate(async () => {
    const img = new Image();
    img.src = document.querySelector<HTMLImageElement>(".hl-img:not(.hl-img--saliente)")!.src;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const x = c.getContext("2d")!;
    x.drawImage(img, 0, 0);
    return [0.17, 0.5, 0.83].map((f) => {
      const d = x.getImageData(Math.floor(c.width * f), Math.floor(c.height / 2), 1, 1).data;
      return [d[0]!, d[1]!, d[2]!];
    });
  });
const lejos = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i]!)));

test("tocar un color enfoca su ficha y cambiarlo se ve en la previa", async ({ page }) => {
  test.slow();
  await hastaLaTarjeta(page);
  await page.getByTestId("tarjeta-usar").click();
  await pasarTuLogo(page);
  await expect(page.locator(".hl-chip")).toHaveCount(3);
  const lienzo = page.locator(".hl-lienzo");
  await expect(lienzo).toHaveAttribute("data-listo", "si");
  const antes = await franjas(page);
  const caja = (await lienzo.boundingBox())!;
  /* El tercio izquierdo es el bloque rojo. */
  await page.mouse.click(caja.x + caja.width * 0.17, caja.y + caja.height * 0.5);
  const enfocada = page.locator('.hl-chip[data-enfocado="si"]');
  await expect(enfocada).toHaveCount(1);
  /* Enfocar no pinta: ningún hilo queda «cargado». */
  await expect(page.getByTestId("hilos-soltar")).toHaveCount(0);
  await expect(page.getByTestId("hilos-estados")).toContainText("3 sugeridos");
  await foto(page, "3-color-tocado");
  /* Comentario 23 (P23-R3): tocar el color abre además el selector único de
   * esa zona; ahí se cambia. Se elige el hilo cuyo color se aleja MÁS del que
   * hoy pinta la franja (con uno del mismo tono el cambio no se distinguiría),
   * entre los más parecidos y la carta del buscador, sin los que ya están en
   * el logotipo. */
  const selector = page.getByTestId("selector-de-hilo");
  await expect(selector).toBeVisible();
  const candidatos = await selector.evaluate((sel) => {
    const aRgb = (v: string) => {
      const d = document.createElement("div");
      d.style.color = v;
      document.body.appendChild(d);
      const c = getComputedStyle(d).color;
      d.remove();
      return (c.match(/\d+/g) ?? []).slice(0, 3).map(Number);
    };
    const parecidos = [
      ...sel.querySelectorAll<HTMLButtonElement>("button[data-testid^='selector-opcion-']"),
    ]
      .filter((b) => !b.disabled)
      .map((b) => ({
        testid: b.dataset["testid"]!,
        clave: b.dataset["testid"]!.replace("selector-opcion-", ""),
        rgb: aRgb(
          getComputedStyle(b.querySelector(".hl-muestra__hilo")!).getPropertyValue("--hebra"),
        ),
      }));
    const carta = [...sel.querySelectorAll<HTMLElement>("[data-testid^='hilo-catalogo-']")]
      .filter((li) => !li.querySelector(".hl-sello--ok") && li.querySelector(".hl-carrete__hilo"))
      .map((li) => ({
        testid: li.dataset["testid"]!,
        clave: li.dataset["testid"]!.replace("hilo-catalogo-", ""),
        rgb: aRgb(getComputedStyle(li.querySelector(".hl-carrete__hilo")!).backgroundColor),
      }));
    return [...parecidos, ...carta];
  });
  const cual = candidatos
    .map((c) => ({ ...c, d: c.rgb.length === 3 ? lejos(c.rgb, antes[0]!) : -1 }))
    .sort((a, b) => b.d - a.d)[0]!;
  expect(cual.d, "hay un hilo de otro color").toBeGreaterThan(15);
  const hilo = cual.rgb;
  const clave = cual.clave;
  /* Con clave y nombre del catálogo. */
  await expect(selector.getByTestId(cual.testid).locator(".hl-opcion__nombre")).not.toBeEmpty();
  await selector.getByTestId(cual.testid).click();
  await expect(selector).toBeHidden();
  await expect(page.getByTestId(`hilo-${clave}`)).toHaveAttribute("data-estado", "elegido");
  await expect(page.getByTestId("hilos-estados")).toContainText("1 elegido");
  await expect(page.getByTestId("hilos-estados")).toContainText("2 sugeridos");
  /* La previa es el arte recoloreado: la franja tocada queda del color del
   * hilo elegido y las otras dos (sugeridas) siguen como en el arte. Se leen
   * los pixeles: el `src` también cambia cuando llega el arte en alta, sin
   * que nadie haya cambiado un hilo, y por eso no prueba nada. */
  await expect
    .poll(async () => lejos((await franjas(page))[0]!, hilo), { timeout: 15_000 })
    .toBeLessThanOrEqual(10);
  const despues = await franjas(page);
  expect(lejos(despues[1]!, antes[1]!)).toBeLessThanOrEqual(10);
  expect(lejos(despues[2]!, antes[2]!)).toBeLessThanOrEqual(10);
  await foto(page, "4-hilo-cambiado");
  await expect(page.getByTestId("hilos-continuar")).toBeEnabled();
});
