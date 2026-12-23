import { expect, test } from "@playwright/test";
import { abrirZoomYFondo, cruzarElMarcado, logotipoListo } from "./entrar";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { abrirTalla, asignarPosicion, clienteNuevo } from "./entrar";

/* EL FONDO DEL LOGOTIPO QUE CONTINÚA, EN EL 4.1 DEL PEDIDO (Diego, 2026-10-20;
 * sustituye los circulitos «Así lo dejamos / Así se va a bordar» del 07-oct).
 *
 * El resultado enseña UNA imagen, sin fondo por omisión. Desde el 2026-11-13
 * los fondos (Transparente · Claro · Oscuro) se eligen en el estudio de los
 * hilos, no en «¿Así está bien?». Elegir uno NO vuelve
 * a correr la foto, y el elegido es el arte que llega a los hilos y a la
 * prenda (`arte.fondoFinal`, `Logo.tsx`). */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FOTO = path.join(
  RAIZ,
  "evals/logos-de-prueba/fotos-malas/salida/tarjeta-perspectiva-0-foto.png",
);

test("4.1: una sola imagen; el fondo elegido es el que continúa, sin volver a correr la foto", async ({
  page,
}) => {
  test.skip(!existsSync(FOTO), `Falta la foto sintética (${FOTO}); se genera con el eval.`);
  test.setTimeout(240_000);

  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await page.getByPlaceholder(/Buscar: playera, polo/i).fill("POLO UNITAM");
  await page.locator("img[src*='/prendas/']").first().click();
  await (await abrirTalla(page, "CH")).fill("1");
  await page.locator("button[data-bordar]").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', FOTO);

  const resultado = logotipoListo(page);
  await expect(resultado).toBeVisible({ timeout: 120_000 });

  /* v46: la tarjeta «Así quedó» no lleva fondo; el transparente por omisión se
   * comprueba en el estudio de los hilos (`data-fondo-final`). */
  await expect(page.getByTestId("elegir-imagen-bordar")).toHaveCount(0);
  /* Los fondos ya NO están aquí (Diego, 2026-11-13): viven en el estudio de
   * los hilos, igual que el editor en vivo ya no se ofrece. */
  await expect(resultado.locator('[data-testid^="fondo-"]')).toHaveCount(0);
  await expect(resultado.getByTestId("editor-en-vivo")).toHaveCount(0);
  /* v46 (DEFINIDO 2026-12-01): los hilos se abren desde [Corregir]. */
  await page.getByTestId("tarjeta-corregir").click();
  await page.getByTestId("arreglo-hilos-y-fondo").click();
  const estudio = page.getByTestId("seccion-de-hilos-paso3");
  const hilos = estudio.locator(".hl-img:not(.hl-img--saliente)");
  await expect(hilos).toBeVisible({ timeout: 30_000 });
  await expect(estudio.getByTestId("hilos-fondos")).toHaveAttribute(
    "data-fondo-final",
    "transparente",
  );
  const srcSinFondo = await hilos.getAttribute("src");

  /* Oscuro: otra imagen (el logotipo sobre navy), sin volver a correr la foto. */
  await abrirZoomYFondo(page);
  await estudio.getByTestId("hilos-fondo-marino").click();
  await expect(estudio.getByTestId("hilos-fondos")).toHaveAttribute("data-fondo-final", "oscuro");
  await expect(page.getByTestId("estacion-de-bordado")).toHaveCount(0);
  await expect.poll(async () => hilos.getAttribute("src")).not.toBe(srcSinFondo);
  await page.getByTestId("hilos-continuar").click();
  /* LOGOTIPO PRIMERO (2026-10-15): tras los hilos viene 4.2 «Dónde va»; el
   * logotipo se pinta en la prenda en cuanto tiene posición. */
  await asignarPosicion(page, "Pecho izquierdo");
  const enPrenda = page.getByTestId("logo-sobre-la-prenda");
  await expect(enPrenda).toBeVisible({ timeout: 30_000 });
  /* Desde el comentario 23 (P23-R3) la previa del estudio va recoloreada con
   * los hilos sugeridos, así que su `src` ya no es literalmente el de la
   * prenda: se mide el FONDO que llegó a la prenda, en sus pixeles. La
   * esquina del arte es el fondo: oscuro (marino) y opaco, no transparente. */
  const esquina = await enPrenda.evaluate(async (img: HTMLImageElement) => {
    const i = new Image();
    i.src = img.src;
    await i.decode();
    const c = document.createElement("canvas");
    c.width = i.naturalWidth;
    c.height = i.naturalHeight;
    const x = c.getContext("2d")!;
    x.drawImage(i, 0, 0);
    return [...x.getImageData(2, 2, 1, 1).data];
  });
  expect(esquina[3], "fondo opaco").toBeGreaterThan(200);
  expect(esquina[0]! + esquina[1]! + esquina[2]!, "fondo oscuro").toBeLessThan(300);
});

/* «Marca tu logotipo» se cruza con «Usar toda la imagen» (imagen intacta). */
test.beforeEach(({ page }) => cruzarElMarcado(page));
