import { expect, test, type Page } from "@playwright/test";
import {
  abrirTalla,
  altaRapida,
  alTamanoEnLaPrenda,
  cruzarElMarcado,
  entrar,
  irAlCierre,
} from "./entrar";

/* v44 · OLA 2 · LOTE A (cierre y catálogo).
 *  S-H3: en 810×1080 el texto de la firma se rebanaba a media línea en el
 *        borde de abajo del resumen. Ahora la banda cuelga un desvanecido de
 *        16 px y lo que se lleva a la vista se detiene debajo de él.
 *  H18:  en 1536×730 el nombre de la tarjeta del catálogo se cortaba a 2
 *        renglones antes del color/modelo; ahora llega a 3, sin encimarse. */

test.beforeEach(({ page }) => cruzarElMarcado(page));

async function artePng(page: Page): Promise<string> {
  return page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 400;
    const x = c.getContext("2d")!;
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, 600, 400);
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(120, 110, 120, 180);
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(240, 110, 240, 180);
    return c.toDataURL("image/png");
  });
}

async function hastaLaFirma(page: Page) {
  await entrar(page);
  await altaRapida(page, "CLIENTE FIRMA VERTICAL");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page)).fill("2");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  const png = await artePng(page);
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("resultado-seguir").click();
  await page.getByTestId("hilos-continuar").click();
  await alTamanoEnLaPrenda(page, "Pecho izquierdo");
  await page.getByRole("button", { name: /generar mi bordado personalizado/i }).click();
  const seguir = page.getByRole("button", { name: /revisar y firmar/i });
  await expect(seguir).toBeVisible({ timeout: 30_000 });
  await seguir.click();
  await irAlCierre(page, "firma");
}

test.describe("S-H3 · firma en 810×1080", () => {
  test.use({ viewport: { width: 810, height: 1080 }, hasTouch: true });

  test("el texto de la firma no se rebana bajo el resumen", async ({ page }) => {
    test.slow();
    await hastaLaFirma(page);
    const casilla = page.getByTestId("consentimiento-casilla");
    await expect(casilla).toBeAttached();

    const medida = await casilla.evaluate((el) => {
      const caja = el.closest("label") ?? el;
      caja.scrollIntoView({ block: "start" });
      const momento = el.closest(".armazon__momento")!;
      const cabeza = document.querySelector(".armazon-cabeza")!;
      const velo = getComputedStyle(cabeza, "::after");
      return {
        momentoArriba: momento.getBoundingClientRect().top,
        resumenAbajo: cabeza.getBoundingClientRect().bottom,
        casillaArriba: caja.getBoundingClientRect().top,
        recorrido: momento.scrollTop,
        veloFondo: velo.backgroundImage,
        veloAlto: parseFloat(velo.height) || 0,
        veloEventos: velo.pointerEvents,
      };
    });

    // El momento empieza debajo del resumen: nada se dibuja detrás de él.
    expect(medida.momentoArriba).toBeGreaterThanOrEqual(medida.resumenAbajo - 1);
    // El borde lleva un desvanecido de 16 px que no estorba al toque.
    expect(medida.veloFondo).toContain("gradient");
    expect(medida.veloAlto).toBeGreaterThanOrEqual(16);
    expect(medida.veloEventos).toBe("none");
    // Lo que se lleva a la vista se detiene debajo del desvanecido, no en el borde.
    if (medida.recorrido > 0) {
      expect(medida.casillaArriba).toBeGreaterThanOrEqual(medida.momentoArriba + 15);
    }
  });
});

test.describe("H18 · catálogo en 1536×730", () => {
  test.use({ viewport: { width: 1536, height: 730 } });

  /* 2026-11-19 (Diego): la tarjeta con foto ya no llevaba nombre. SUSTITUIDO el
   * 2026-11-30 («El catálogo como tienda», DEFINIDO): tarjeta de vitrina con la
   * foto arriba y EL NOMBRE (manda) con el precio en chico. Lo que sigue vivo de
   * H18: a 1536×730 ninguna tarjeta se encima ni se le sale la información. */
  test("la tarjeta con foto lleva su nombre y no se enciman", async ({ page }) => {
    await entrar(page);
    await altaRapida(page, "CLIENTE CATALOGO");
    const fotos = page.locator('[data-testid="tarjeta-prenda"] .prendas-tarjeta__foto > img');
    await expect(fotos.first()).toBeVisible({ timeout: 20_000 });

    const datos = await page.evaluate(() => {
      const conFotoSinNombre = [
        ...document.querySelectorAll<HTMLElement>('[data-testid="tarjeta-prenda"]'),
      ].filter(
        (t) =>
          t.querySelector(".prendas-tarjeta__foto > img") &&
          !t.querySelector(".prendas-tarjeta__nombre")?.textContent?.trim(),
      ).length;
      const tarjetas = [...document.querySelectorAll<HTMLElement>(".prendas-tarjeta")]
        .map((t) => t.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0);
      let encimadas = 0;
      for (let i = 0; i < tarjetas.length; i++)
        for (let j = i + 1; j < tarjetas.length; j++) {
          const a = tarjetas[i]!;
          const b = tarjetas[j]!;
          const ancho = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const alto = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ancho > 1 && alto > 1) encimadas++;
        }
      const infoFuera = [...document.querySelectorAll<HTMLElement>(".prendas-tarjeta")].filter(
        (t) => {
          const info = t.querySelector(".prendas-tarjeta__info");
          if (!info) return false;
          return info.getBoundingClientRect().bottom > t.getBoundingClientRect().bottom + 1;
        },
      ).length;
      return {
        conFotoSinNombre,
        encimadas,
        infoFuera,
      };
    });

    expect(datos.conFotoSinNombre).toBe(0);
    expect(datos.encimadas).toBe(0);
    expect(datos.infoFuera).toBe(0);
  });
});
