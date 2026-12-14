import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  claveDelTextoSiFalta,
  colocarTexto,
  clienteNuevo,
  letraYColorDelTexto,
  sinCompuertaPorOmision,
} from "./entrar";

/* v114 · «ASÍ SE BORDA CADA NOMBRE» EN EL RESUMEN (Diego, 2026-12-14: «en el
 * caso de que se agregan digamos 10 prendas, y cada una lleva un nombre bordado
 * diferente, quiero que en el resumen del pedido se vea la previsualización de
 * cómo se va a bordar cada uno de los 10 nombres»).
 *
 * 4 piezas con 4 nombres distintos (pegados con «Pegar lista») → la hoja del
 * pedido enseña la sección abierta con 4 miniaturas dibujadas por el motor de
 * la previa, cada una con su talla, su número de pieza y su texto.
 * Lógica pura: evals/datos/reglas-cada-nombre-en-el-resumen.ts. */

const carrito = (page: Page) => page.getByTestId("panel-del-pedido");
const NOMBRES = ["ANA LÓPEZ", "LUIS", "MARÍA JOSÉ", "ÓSCAR"];

test("4 piezas con 4 nombres: 4 miniaturas con sus 4 textos en el resumen", async ({
  page,
}, info) => {
  test.slow();
  const errores: string[] = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await clienteNuevo(page, "CLIENTE NOMBRES V114");
  await sinCompuertaPorOmision(page);
  await alCarrito(page, "CACSML0A2203C", NOMBRES.length);
  await page.getByTestId("ver-pedido-y-continuar").click();
  await carrito(page).getByRole("button", { name: "Pagar ahora" }).click();
  const hoja = page.getByTestId("hoja-del-pedido");
  await expect(hoja).toBeVisible();
  /* Sin texto por pieza la sección no existe. */
  await expect(hoja.getByTestId("asi-se-borda-cada-nombre")).toHaveCount(0);

  /* El estudio de ESTA prenda, en ventana (mismo camino que c37). */
  await page.getByTestId("hoja-personalizar-prenda").first().click();
  const ventana = page.getByTestId("estudio-de-la-prenda");
  await expect(ventana).toBeVisible();
  await ventana.getByTestId("que-va-texto").click();
  await claveDelTextoSiFalta(page);
  await colocarTexto(page, { pecho: "izquierdo" });
  await ventana.getByLabel("Texto que va bordado").fill("NOMBRE");
  await letraYColorDelTexto(page);

  /* Texto distinto por prenda + «Pegar lista»: un nombre por renglón. */
  await ventana.getByTestId("renglon-1").getByTestId("nombre-por-pieza").check();
  await expect(ventana.locator('[data-testid^="nombre-pieza-"]')).toHaveCount(NOMBRES.length);
  await ventana.getByTestId("pegar-lista").click();
  await ventana.getByTestId("lista-de-nombres").fill(NOMBRES.join("\n"));
  await ventana.getByTestId("repartir-lista").click();
  await expect(ventana.getByTestId("cuenta-nombres")).toHaveText(
    `${NOMBRES.length} de ${NOMBRES.length} con texto`,
  );

  /* De vuelta a la hoja: «Listo» guarda y cierra la ventana del estudio
   * (Escape no la cierra). */
  await ventana.getByTestId("estudio-de-la-prenda-listo").click();
  await expect(ventana).toHaveCount(0);

  const seccion = hoja.getByTestId("asi-se-borda-cada-nombre");
  await expect(seccion).toHaveCount(1);
  await seccion.scrollIntoViewIfNeeded();
  /* Nace ABIERTA, con el conteo en el encabezado. */
  await expect(seccion.locator("details")).toHaveAttribute("open", "");
  await expect(seccion.getByTestId("cada-nombre-conteo")).toHaveText(
    `${NOMBRES.length} nombres · ${NOMBRES.length} piezas`,
  );
  await expect(seccion).toHaveAttribute("data-faltan", "0");

  /* 4 piezas, 4 miniaturas, 4 textos, en el orden de la lista. */
  const piezas = seccion.getByTestId("cada-nombre-pieza");
  await expect(piezas).toHaveCount(NOMBRES.length);
  await expect(seccion.getByTestId("cada-nombre-falta")).toHaveCount(0);
  const minis = seccion.getByTestId("cada-nombre-mini");
  await expect(minis).toHaveCount(NOMBRES.length);
  await expect(seccion.getByTestId("cada-nombre-texto")).toHaveText(NOMBRES);
  for (const [i, nombre] of NOMBRES.entries()) {
    const pieza = piezas.nth(i);
    await expect(pieza).toHaveAttribute("data-pieza", String(i + 1));
    await expect(pieza.getByTestId("cada-nombre-rotulo")).toContainText(`pieza ${i + 1}`);
    await expect(pieza.getByTestId("cada-nombre-rotulo")).toContainText(
      (await pieza.getAttribute("data-talla")) ?? "¿talla?",
    );
    const mini = minis.nth(i);
    await expect(mini).toHaveAttribute("aria-label", new RegExp(`«${nombre}»`));
    /* Dibujada de verdad (por tandas) y por el motor de la previa: el dibujo
     * trae el nombre de ESA pieza, no el de la primera. */
    await expect(mini).toHaveAttribute("data-dibujada", "si", { timeout: 15_000 });
    const dibujo = mini.locator("[data-texto-bordado]");
    await expect(dibujo).toHaveCount(1);
    const caja = await dibujo.boundingBox();
    expect(caja?.width ?? 0).toBeGreaterThan(8);
    expect(caja?.height ?? 0).toBeGreaterThan(4);
  }
  /* Las 4 terminan pasando por el bordado en satín (no se quedan en el plano). */
  await expect(seccion.locator('[data-texto-bordado="motor"]')).toHaveCount(NOMBRES.length, {
    timeout: 30_000,
  });
  /* Nombres de largo distinto, misma escala: no todas miden lo mismo. */
  const anchos = await seccion
    .locator("[data-texto-bordado]")
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
  expect(new Set(anchos).size).toBeGreaterThan(1);
  await page.screenshot({ path: info.outputPath("v114-cada-nombre.png") });

  /* Se pliega y se vuelve a abrir sin perder nada. */
  await seccion.locator("summary").click();
  await expect(piezas.first()).toBeHidden();
  await seccion.locator("summary").click();
  await expect(minis).toHaveCount(NOMBRES.length);
  expect(errores).toEqual([]);
});
