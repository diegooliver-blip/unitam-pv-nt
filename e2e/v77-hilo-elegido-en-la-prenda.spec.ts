import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  abrirTalla,
  altaRapida,
  buscarHilo,
  cruzarElMarcado,
  elegirAlSoltar,
  entrar,
  logotipoListo,
} from "./entrar";
import { pngDeLogo } from "./logo-de-prueba";

/* v77 · EL HILO ELEGIDO EN EL ESTUDIO DE HILOS SE VE EN LA PRENDA (Diego,
 * 2026-11-16: «el color del hilo no se actualiza en la previsualización»).
 *
 * Una placa ROJA de cliente; en «Hilos y fondo» su zona se pone con un hilo
 * AZUL del catálogo. La vista bordada HD de la marca en el estudio y la de
 * «Revisar y confirmar» tienen que salir azules: el hilo que eligió una
 * persona manda sobre el color del arte. Antes salían rojas (sólo se
 * recoloreaban los cambios de la hoja 5.1 y el motor recibía el color del arte). */

test.use({ viewport: { width: 1080, height: 810 } });
test.beforeEach(({ page }) => cruzarElMarcado(page));

const SALIDA = resolve(process.env["VISTA_HD_SALIDA"] ?? "test-results/v77");
const HD = 'img[data-bordado-hd="si"]';
const MARCAS =
  '[data-testid="bordado-en-la-prenda"], [data-testid="posicion-enfocada-en-la-prenda"]';

/** El color promedio de la tinta saturada de una imagen ya cargada. */
const tinta = (img: Locator) =>
  img.evaluate(async (el: HTMLImageElement) => {
    await el.decode().catch(() => undefined);
    const c = document.createElement("canvas");
    c.width = el.naturalWidth;
    c.height = el.naturalHeight;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(el, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let r = 0,
      g = 0,
      b = 0,
      n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3]! < 128) continue;
      const mx = Math.max(d[i]!, d[i + 1]!, d[i + 2]!);
      const mn = Math.min(d[i]!, d[i + 1]!, d[i + 2]!);
      if (mx - mn < 40) continue;
      r += d[i]!;
      g += d[i + 1]!;
      b += d[i + 2]!;
      n++;
    }
    return n ? { r: r / n, g: g / n, b: b / n } : null;
  });

async function ponerAzul(page: Page) {
  const lienzo = page.getByTestId("hilos-gotero").locator(".hl-lienzo");
  await expect(lienzo).toHaveAttribute("data-listo", "si", { timeout: 15_000 });
  await buscarHilo(page, "azul");
  const primera = page.getByTestId("hilos-buscador").getByRole("option").first();
  await expect(primera).toBeVisible();
  /* La lista se filtra tras escribir: leída antes, la primera era la de la
   * carta completa (1145) y el hilo activo no era el azul. */
  await expect(primera).toContainText(/azul/i);
  const clave = (await primera.getAttribute("data-testid"))!.replace("hilo-catalogo-", "");
  const agregar = page.getByTestId("hilos-agregar");
  /* En frío (primera prueba tras levantar el servidor) el primer toque a la
   * opción a veces no fija el hilo activo: se vuelve a tocar hasta que quede. */
  await expect(async () => {
    await primera.click();
    if (await agregar.isEnabled()) await agregar.click();
    await expect(page.getByTestId("hilos-activo")).toContainText(clave, { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  /* Un punto de la placa roja (zona del arte). */
  const lupa = page.getByTestId("hilos-lupa");
  await lienzo.scrollIntoViewIfNeeded();
  const caja = (await lienzo.boundingBox())!;
  for (let fy = 0.3; fy <= 0.7; fy += 0.05)
    for (let fx = 0.25; fx <= 0.75; fx += 0.05) {
      const p = { x: caja.x + caja.width * fx, y: caja.y + caja.height * fy };
      await page.mouse.move(p.x, p.y);
      if (/^Zona/.test((await lupa.locator(".hl-lupa__zona").textContent()) ?? "")) {
        const anuncio = page.getByTestId("hilos-anuncio");
        for (let intento = 0; intento < 3; intento++) {
          await page.mouse.click(p.x, p.y);
          await page.waitForTimeout(400);
          if (await anuncio.textContent().then((t) => (t ?? "").includes(clave))) break;
          /* A veces el hilo activo aún no se fijaba: se vuelve a elegir. */
          await primera.click();
          await page.mouse.move(p.x, p.y);
        }
        await expect(anuncio).toContainText(`Zona puesta con ${clave}`);
        return clave;
      }
    }
  throw new Error("ningún punto del logotipo cae en una zona");
}

test("el hilo azul elegido en «Hilos y fondo» se ve en la marca del estudio y en revisar", async ({
  page,
}) => {
  test.setTimeout(300_000);
  mkdirSync(SALIDA, { recursive: true });
  await entrar(page);
  await altaRapida(page, "CLIENTE HILO ELEGIDO");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("PLCSMLCJ6302C");
  await page.locator("img[src*='/prendas/PLCSMLCJ6302C']").first().click();
  await (await abrirTalla(page, "CH")).fill("2");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const arte = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 150,
    y: 200,
    w: 300,
    h: 200,
    color: "#c0392b",
  });
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(arte.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
  /* v46 (DEFINIDO 2026-12-01): [Usar] va directo al estudio; los hilos se
   * eligen desde [Corregir] → «Hilos y fondo». */
  await page.getByTestId("tarjeta-corregir").click();
  await page.getByTestId("arreglo-hilos-y-fondo").click();
  await expect(page.getByTestId("seccion-hilos")).toBeVisible();
  await ponerAzul(page);
  await page.screenshot({ path: `${SALIDA}/1-hilos.png` });
  const continuar = page.getByTestId("hilos-continuar");
  await expect(continuar).toBeEnabled({ timeout: 15_000 });
  await continuar.click();

  const logo = page.getByTestId("logotipo-para-asignar").first();
  await expect(logo.or(page.locator(MARCAS).first())).toBeVisible({ timeout: 30_000 });
  if (await logo.isVisible().catch(() => false)) {
    if ((await logo.getAttribute("data-seleccionado")) !== "si") await logo.click();
    const parte = page.locator('[data-punto-parte="Pecho izquierdo"]').first();
    if ((await parte.getAttribute("data-puesta")) == null) {
      await parte.click();
      /* Tocar el punto pregunta la posición exacta (2026-12-04): la más usada. */
      await elegirAlSoltar(page, "Pecho izquierdo");
    }
    await expect(parte).toHaveAttribute("data-puesta", /.+/);
  }

  /* EL MISMO ARTE SIEMPRE (2026-11-17): el arte que recibe la vista HD es la
   * HD con alfa en TODAS las corridas, aunque la HD llegue después de salir de
   * «Hilos» (antes, ~1 de cada 4 se quedaba el PNG al ras de 299 × 199 opaco). */
  await expect
    .poll(
      () =>
        page
          .getByTestId("logo-sobre-la-prenda")
          .first()
          .evaluate(async (el: HTMLImageElement) => {
            await el.decode().catch(() => undefined);
            const c = document.createElement("canvas");
            c.width = el.naturalWidth;
            c.height = el.naturalHeight;
            const ctx = c.getContext("2d")!;
            ctx.drawImage(el, 0, 0);
            const d = ctx.getImageData(0, 0, c.width, c.height).data;
            let t = 0;
            for (let i = 3; i < d.length; i += 4) if (d[i]! < 128) t++;
            return t > 0;
          })
          .catch(() => false),
      { timeout: 30_000, message: "el arte del estudio trae alfa (fondo exterior quitado)" },
    )
    .toBe(true);

  /* EL ESTUDIO: la marca HD sobre la foto. */
  const marcaHD = page.locator(MARCAS).locator(HD).first();
  await expect(marcaHD).toBeAttached({ timeout: 60_000 });
  /* La capa HD se pinta en un worker: se espera a que tenga tinta en vez de
   * leerla una sola vez (leída a los 1.5 s salía vacía una de cada dos). */
  let enEstudio: Awaited<ReturnType<typeof tinta>> = null;
  await expect
    .poll(async () => (enEstudio = await tinta(page.locator(MARCAS).locator(HD).first())), {
      timeout: 30_000,
    })
    .not.toBeNull();
  await page.screenshot({ path: `${SALIDA}/2-estudio.png` });
  console.log(`estudio: ${JSON.stringify(enEstudio)}`);
  expect(enEstudio, "la marca del estudio tiene tinta").not.toBeNull();
  expect(enEstudio!.b, "la marca del estudio sale con el hilo azul, no roja").toBeGreaterThan(
    enEstudio!.r,
  );

  /* REVISAR Y CONFIRMAR. */
  await page.getByTestId("continuar-posiciones").click();
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const prenda = page.getByTestId("render-de-prenda").first();
  await expect(prenda.locator(HD).first()).toBeVisible({ timeout: 60_000 });
  let enRevisar: Awaited<ReturnType<typeof tinta>> = null;
  await expect
    .poll(async () => (enRevisar = await tinta(prenda.locator(HD).first())), { timeout: 30_000 })
    .not.toBeNull();
  await page.screenshot({ path: `${SALIDA}/3-revisar.png` });
  console.log(`revisar: ${JSON.stringify(enRevisar)}`);
  expect(enRevisar, "revisar tiene tinta").not.toBeNull();
  expect(enRevisar!.b, "revisar sale con el hilo azul, no roja").toBeGreaterThan(enRevisar!.r);
});
