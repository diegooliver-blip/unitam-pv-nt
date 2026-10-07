import { expect, test, type Page } from "@playwright/test";
import { cruzarElMarcado } from "./entrar";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* VER DE CERCA · el logotipo tratado, hasta 2500 %.
 *
 * Lo que se demuestra: el visor pinta el TRAZO (un <svg>, no un <img>
 * escalado), llega a 2500 %, se mueve arrastrando (cambia el viewBox), deja
 * ver el original en el mismo encuadre y se cierra con Esc. */

const CAPTURAS = process.env.ZOOM_CAPTURAS;

test.beforeEach(() => {
  test.slow();
});

async function subirLogo(page: Page) {
  await page.goto("/logotipo");
  await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 300;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 600, 300);
    x.fillStyle = "rgb(196,30,42)";
    x.beginPath();
    x.arc(180, 150, 90, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(320, 60, 180, 180);
    return c.toDataURL("image/png");
  });
  await page.setInputFiles('input[type="file"]', {
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
}

test("ver de cerca llega a 2500 % sobre el trazo, se mueve, compara y cierra", async ({ page }) => {
  await subirLogo(page);
  const r = page.getByTestId("resultado-del-logotipo");
  const estado = await r.getAttribute("data-estado");
  console.log(`estado del resultado: ${estado}`);
  await r.getByTestId("abrir-zoom-extremo").click();

  const visor = page.getByTestId("zoom-extremo");
  await expect(visor).toBeVisible();
  await expect(visor).toHaveAttribute("aria-modal", "true");
  const indicador = visor.getByTestId("zoom-indicador");
  await expect(indicador).toHaveText("100 %");
  const lienzo = visor.getByTestId("zoom-lienzo");
  await expect(lienzo).toBeVisible();

  if (estado === "listo") {
    /* EL CONTENIDO ES EL TRAZO: un svg dentro del lienzo, ninguna <img>. */
    await expect(visor.getByTestId("zoom-capa-vector").locator("svg")).toHaveCount(1);
    await expect(visor.locator("img")).toHaveCount(0);
    await expect(visor.getByTestId("zoom-sin-vector")).toHaveCount(0);
  } else {
    await expect(visor.getByTestId("zoom-sin-vector")).toContainText(
      "Sin vector: esto es la imagen, no el trazo",
    );
  }
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/zoom-100.png` });
  console.log(
    "MEDIDAS",
    await page.evaluate(async () => {
      const g = document.querySelector('[data-testid="zoom-capa-vector"] svg');
      const lienzo = document.querySelector('[data-testid="zoom-lienzo"]') as SVGSVGElement;
      const hijos = g ? Array.from(g.querySelectorAll("path,rect,circle,polygon")).slice(0, 3) : [];
      const bb = hijos.map((h) => {
        const b = (h as SVGGraphicsElement).getBBox();
        return [b.x, b.y, b.width, b.height].map((n) => Math.round(n * 10) / 10);
      });
      return JSON.stringify({
        vb: g?.getAttribute("viewBox"),
        w: g?.getAttribute("width"),
        h: g?.getAttribute("height"),
        lienzo: lienzo?.getAttribute("viewBox"),
        attrs: g ? Array.from(g.attributes).map((x) => `${x.name}=${x.value.slice(0, 40)}`) : [],
        transform: hijos.map(
          (h) => h.getAttribute("transform") ?? h.parentElement?.getAttribute("transform"),
        ),
        bb,
        raster: (() => {
          const i = document.querySelector(
            'img[alt="Tu logotipo sin fondo"]',
          ) as HTMLImageElement | null;
          return i ? [i.naturalWidth, i.naturalHeight] : null;
        })(),
      });
    }),
  );

  /* DOBLE TOQUE SOBRE UN FILO: la orilla izquierda de la caja de contenido,
   * a media altura, es la orilla del círculo. 100 → 400 → 2500 %, acercando
   * alrededor del punto tocado. */
  const contenido = visor.getByTestId(
    estado === "listo" ? "zoom-capa-vector" : "zoom-capa-original",
  );
  const bc = (await contenido.boundingBox())!;
  const filo = { x: bc.x + 1, y: bc.y + bc.height / 2 };
  await page.mouse.dblclick(filo.x, filo.y);
  await expect(indicador).toHaveText("400 %");
  await page.mouse.dblclick(filo.x, filo.y);
  await expect(indicador).toHaveText("2500 %");

  /* ARRASTRAR MUEVE EL ENCUADRE: el filo, del punto tocado al centro. */
  const vb0 = await lienzo.getAttribute("viewBox");
  const caja = (await lienzo.boundingBox())!;
  const centro = { x: caja.x + caja.width / 2, y: caja.y + caja.height / 2 };
  await page.mouse.move(filo.x, filo.y);
  await page.mouse.down();
  await page.mouse.move(centro.x, centro.y, { steps: 8 });
  await page.mouse.up();
  await expect(lienzo).not.toHaveAttribute("viewBox", vb0!);

  /* «−» y «+» acercan sobre el centro: el filo no se mueve. Conteo real. */
  await visor.getByTestId("zoom-menos").click();
  await expect(indicador).not.toHaveText("2500 %");
  const mas = visor.getByTestId("zoom-mas");
  let toques = 0;
  while ((await indicador.textContent()) !== "2500 %" && toques < 12) {
    await mas.click();
    toques++;
  }
  await expect(indicador).toHaveText("2500 %");
  await expect(mas).toBeDisabled();
  console.log(`toques: 2 dobles toques a 2500 %; «+» desde 1563 %: ${toques}`);
  const vb1 = await lienzo.getAttribute("viewBox");
  console.log(`viewBox a 2500 % sobre el filo: ${vb1}`);
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/zoom-2500-tratado.png` });

  if (estado === "listo") {
    /* «ORIGINAL» CAMBIA LA CAPA Y CONSERVA EL ENCUADRE. */
    await visor.getByTestId("zoom-ver-original").click();
    await expect(lienzo).toHaveAttribute("data-capa", "original");
    await expect(visor.getByTestId("zoom-capa-vector")).toHaveCount(0);
    await expect(lienzo.locator("image")).toHaveCount(1);
    await expect(lienzo).toHaveAttribute("viewBox", vb1!);
    await expect(indicador).toHaveText("2500 %");
    const img = lienzo.locator("image");
    console.log(
      "original colocado:",
      await Promise.all(["x", "y", "width", "height"].map((a) => img.getAttribute(a))),
    );
    if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/zoom-2500-original.png` });
  }

  /* EL DESLIZADOR REGRESA A 100 %. */
  await visor.getByTestId("zoom-deslizador").fill("0");
  await expect(indicador).toHaveText("100 %");

  /* ESC CIERRA. */
  await page.keyboard.press("Escape");
  await expect(visor).toHaveCount(0);
  await expect(r).toBeVisible();
});
