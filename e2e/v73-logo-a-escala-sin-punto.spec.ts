import { expect, test, type Page } from "@playwright/test";
import { pngDeLogo } from "./logo-de-prueba";
import {
  alCarrito,
  clienteNuevo,
  cruzarElMarcado,
  marcarDesdeElCarrito,
  botonUsarLogotipo,
  cruzarLosHilos,
  elegirAlSoltar,
  logotipoListo,
} from "./entrar";

/* v73 · EL LOGOTIPO PUESTO, A SU TAMAÑO Y SIN PUNTO VERDE ENCIMA (Diego,
 * 2026-11-13: «se ven excesivamente chiquitos»; «quita el punto verde del
 * centro de esa posición, porque tapa mucho el logo»).
 *
 * Se mide en la app, no en la fórmula: la TINTA del logotipo pintado (px) y el
 * ancho del torso en la foto (px, silueta de la prenda en esa fila) se
 * convierten a cm con el ancho real del torso, y se comparan con el cm que el
 * bordado dice tener. Y en el rectángulo del logotipo no queda ningún punto
 * verde visible. */

test.beforeEach(({ page }) => {
  test.slow();
  return cruzarElMarcado(page);
});

const ENTRADA = '[data-testid="de-donde-sale"] input[type="file"]';

/* El torso de la polo PLCSTPCJ6310C, medido sobre su foto de frente (800×1200,
 * silueta bajo las axilas, filas 45–55 %): 59.3 % del ancho. A la escala del
 * estudio (`PCT_POR_CM_FRENTE` = 15/13 %/cm) son 51.4 cm. La medición de la
 * tinta se hace contra esa fracción de la foto pintada, no contra la fórmula. */
const TORSO_FRAC = 0.593;
const TORSO_CM = 51.4;

async function subir(page: Page) {
  const dataUrl = await pngDeLogo(page, {
    ancho: 600,
    alto: 600,
    x: 180,
    y: 200,
    w: 240,
    h: 180,
    color: "#c0392b",
  });
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles(ENTRADA, {
    name: "logo-1.png",
    mimeType: "image/png",
    buffer: Buffer.from(dataUrl.split(",")[1]!, "base64"),
  });
  await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
}

/** Mide sobre lo que se ve: tinta del logo, torso de la foto en esa fila, y
 *  todo punto verde visible dentro del rectángulo del logotipo. */
async function medir(page: Page, posicion: string) {
  return page.evaluate(async (pos) => {
    const marca = document.querySelector<HTMLElement>(
      `[data-testid="bordado-en-la-prenda"][data-posicion="${pos}"], [data-testid="posicion-enfocada-en-la-prenda"][data-posicion="${pos}"]`,
    );
    const img = marca?.querySelector("img");
    const foto = document.querySelector<HTMLImageElement>("img.prenda-foto");
    if (!marca || !img || !foto) return { error: "sin marca/img/foto" };
    await img.decode().catch(() => {});
    const ri = img.getBoundingClientRect();
    /* Tinta del logo: píxeles con alfa y que no son blanco. */
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const x = c.getContext("2d")!;
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width,
      x1 = -1;
    for (let yy = 0; yy < c.height; yy++)
      for (let xx = 0; xx < c.width; xx++) {
        const i = (yy * c.width + xx) * 4;
        if (d[i + 3]! > 40 && !(d[i]! > 235 && d[i + 1]! > 235 && d[i + 2]! > 235)) {
          if (xx < x0) x0 = xx;
          if (xx > x1) x1 = xx;
        }
      }
    const tintaPx = x1 >= x0 ? ((x1 - x0 + 1) / c.width) * ri.width : 0;
    /* Torso: silueta de la foto en la fila del centro del logotipo. */
    const rf = foto.getBoundingClientRect();
    const fc = document.createElement("canvas");
    fc.width = foto.naturalWidth;
    fc.height = foto.naturalHeight;
    const fx = fc.getContext("2d")!;
    fx.drawImage(foto, 0, 0);
    const s = Math.max(rf.width / fc.width, rf.height / fc.height);
    const offX = (rf.width - fc.width * s) / 2;
    const offY = (rf.height - fc.height * s) / 2;
    const filaPantalla = ri.top + ri.height / 2;
    const fy = Math.round((filaPantalla - rf.top - offY) / s);
    const fila = fx.getImageData(0, Math.max(0, Math.min(fc.height - 1, fy)), fc.width, 1).data;
    const fondo = [fila[0]!, fila[1]!, fila[2]!];
    const dist = (i: number) =>
      Math.abs(fila[i]! - fondo[0]!) +
      Math.abs(fila[i + 1]! - fondo[1]!) +
      Math.abs(fila[i + 2]! - fondo[2]!);
    let t0 = -1,
      t1 = -1;
    for (let xx = 0; xx < fc.width; xx++)
      if (dist(xx * 4) > 30 && fila[xx * 4 + 3]! > 40) {
        if (t0 < 0) t0 = xx;
        t1 = xx;
      }
    const torsoPx = t1 > t0 ? (t1 - t0 + 1) * s : 0;
    /* Puntos verdes visibles dentro del rectángulo del logotipo. */
    const verdes: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
      /* El img del logotipo TAMBIÉN se revisa: su aro de foco era el verde. */
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.width > Math.max(60, ri.width * 1.5)) continue;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (cx < ri.left || cx > ri.right || cy < ri.top || cy > ri.bottom) continue;
      let n: HTMLElement | null = el;
      let visible = true;
      while (n) {
        const cs = getComputedStyle(n);
        if (cs.opacity === "0" || cs.visibility === "hidden" || cs.display === "none") {
          visible = false;
          break;
        }
        n = n.parentElement;
      }
      if (!visible) continue;
      const cs = getComputedStyle(el);
      const verde = (v: string) => {
        const m = v.match(/rgba?\(([\d.]+), ([\d.]+), ([\d.]+)/);
        return !!m && +m[2]! > 120 && +m[2]! > +m[1]! + 40 && +m[2]! > +m[3]! + 10;
      };
      const antes = getComputedStyle(el, "::before");
      if (
        verde(cs.backgroundColor) ||
        verde(cs.borderTopColor) ||
        verde(cs.boxShadow) ||
        (cs.outlineStyle !== "none" && verde(cs.outlineColor)) ||
        (antes.content !== "none" && antes.opacity !== "0" && verde(antes.borderTopColor))
      )
        verdes.push(
          `${el.className} [${el.closest("[data-testid]")?.getAttribute("data-testid")}]`,
        );
    }
    return {
      anchoImgPx: ri.width,
      tintaPx,
      tintaFrac: tintaPx / ri.width,
      torsoPx,
      fotoPx: rf.width,
      fotoNatural: foto.naturalWidth,
      medida: img.getAttribute("data-medida"),
      arte: marca.style.getPropertyValue("--arte"),
      aria: marca.getAttribute("aria-label"),
      verdes,
    };
  }, posicion);
}

test("logotipo de cliente: tinta a su cm real y sin punto verde encima", async ({ page }) => {
  test.setTimeout(420_000);
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "polo", 2);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await marcarDesdeElCarrito(page, /POLO/i);
  await subir(page);
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = botonUsarLogotipo(page);
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  /* v46 (DEFINIDO 2026-12-01): [Usar] lleva directo al estudio; los hilos
   * sólo salen si la pantalla aún los ofrece. */
  if (await seguir.isVisible()) {
    await seguir.click();
    /* 2026-12-14: [Usar] encadena los hilos; «Elegir después» los cruza. */
    await cruzarLosHilos(page);
    const hayHilos = await hilos
      .waitFor({ state: "visible", timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (hayHilos) {
      await expect(hilos).toBeEnabled({ timeout: 15_000 });
      await hilos.click();
    }
  } else if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();

  const logo = page.getByTestId("logotipo-para-asignar").first();
  const punto = page.locator('[data-punto-parte="Pecho izquierdo"]');
  await expect(punto).toBeVisible();
  const de = (await logo.boundingBox())!;
  const a = (await punto.boundingBox())!;
  const [x0, y0] = [de.x + de.width / 2, de.y + de.height / 2];
  const [x1, y1] = [a.x + a.width / 2, a.y + a.height / 2];
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let k = 1; k <= 15; k++)
    await page.mouse.move(x0 + ((x1 - x0) * k) / 15, y0 + ((y1 - y0) * k) / 15);
  await page.mouse.up();
  /* Soltar pregunta la posición exacta del pecho (Diego, 30-nov): la más usada. */
  await elegirAlSoltar(page, "Pecho izquierdo");
  await expect(page.locator('[data-punto-parte="Pecho izquierdo"]').first()).toHaveAttribute(
    "data-puesta",
    /.+/,
  );
  await expect(page.locator('.prenda-lente[data-al-soltar="si"]')).toHaveCount(0, {
    timeout: 5_000,
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: test.info().outputPath("v73-pecho.png") });

  const m = await medir(page, "Pecho izquierdo");
  console.log("MEDIDA", JSON.stringify(m));
  expect(m.error).toBeUndefined();
  /* Sin punto verde dentro del logotipo de esa posición. */
  expect(m.verdes).toEqual([]);
  /* SIN CIRCULARIDAD: dos proporciones medidas por separado.
   *  - En pantalla: px de la tinta pintada / px del ancho de la foto pintada.
   *  - Declarada: cm que dice el bordado / cm que abarca la foto entera, con
   *    la referencia de la foto (torso 51.4 cm = 59.3 % de su ancho, medido
   *    sobre el archivo 800×1200; ver TORSO_FRAC/TORSO_CM arriba).
   * Ninguna sale de la fórmula del estudio; deben coincidir ±10 %. */
  const cm = Number((m.medida ?? "").split("x")[0]);
  const FOTO_CM = TORSO_CM / TORSO_FRAC;
  const enPantalla = m.tintaPx! / m.fotoPx!;
  const declarada = cm / FOTO_CM;
  console.log(
    `logo ${m.tintaPx!.toFixed(1)} px / foto ${m.fotoPx!.toFixed(1)} px = ${enPantalla.toFixed(4)} · ${cm} cm / ${FOTO_CM.toFixed(1)} cm = ${declarada.toFixed(4)}`,
  );
  expect(cm).toBeGreaterThan(0);
  expect(Math.abs(enPantalla / declarada - 1)).toBeLessThanOrEqual(0.1);
});
