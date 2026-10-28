import { expect, type Page } from "@playwright/test";

/* Ayudantes del entrenamiento de pedidos: lo que se repite de un pedido a otro. */

/** Pone piezas por talla en la ficha abierta: `{ CH: 2, "2L": 1 }`. */
export async function tallas(page: Page, porTalla: Record<string, number>) {
  const hoja = page.locator("section.prendas-hoja");
  for (const [clave, n] of Object.entries(porTalla)) {
    let t = clave;
    /* «#2» = la tercera talla de la rejilla, sea cual sea su nombre. */
    if (t.startsWith("#")) {
      const chips = page.getByTestId("chip-talla");
      /* Unitalla: no hay rejilla, sólo su campo. */
      if ((await chips.count()) === 0) {
        await hoja.locator('input[aria-label^="Cantidad exacta talla"]').first().fill(String(n));
        continue;
      }
      const chip = chips.nth(Math.min(Number(t.slice(1)), (await chips.count()) - 1));
      t = ((await chip.getAttribute("aria-label")) ?? "")
        .replace(/^Talla\s+/, "")
        .split(",")[0]!
        .trim();
    }
    const campo = hoja.locator(`input[aria-label="Cantidad exacta talla ${t}"]`);
    if (!(await campo.count()))
      await page
        .getByTestId("chip-talla")
        .and(page.getByRole("button", { name: new RegExp(`^Talla ${t}(,|$)`) }))
        .click();
    await campo.fill(String(n));
    await page.waitForTimeout(250);
  }
}

/** Busca en el catálogo y abre la tarjeta `i` (0 = primera) cuyo texto case con `filtro`. */
export async function abrirPrenda(page: Page, busqueda: string, filtro?: RegExp) {
  const buscador = page.getByPlaceholder(/Buscar: playera, polo/i);
  await buscador.fill(busqueda);
  await page.waitForTimeout(1500);
  /* Con un solo resultado la ficha se abre sola. */
  if (await page.locator("section.prendas-hoja").isVisible())
    return void (await page.waitForTimeout(2000));
  const tarjetas = page.locator("ul.grid > li");
  const t = filtro ? tarjetas.filter({ hasText: filtro }).first() : tarjetas.first();
  await t.locator("button").first().click();
  await expect(page.locator("section.prendas-hoja")).toBeVisible();
  await page.waitForTimeout(2500);
}

/** «Al carrito» y espera el aviso. */
export async function alCarrito(page: Page) {
  await page.getByRole("button", { name: "Al carrito" }).click();
  await expect(page.getByTestId("catalogo-agregado")).toContainText("Agregado al carrito");
}

const FOTOS = "evals/logos-de-prueba/entrenamiento-herramienta-logo/fotos";
/** Carpeta demo de Diego (50 logotipos). */
export const DEMO = `${process.env["USERPROFILE"]}/Pictures/IMAGENES ESCANEO DE PRENDAS VERSION DEMO`;
/** «01» = foto de entrenamiento; «demo:bimbo_logo.jpg» = de la carpeta demo. */
export const rutaDelLogo = (n: string) =>
  n.startsWith("demo:") ? `${DEMO}/${n.slice(5)}` : `${FOTOS}/${n}.jpeg`;

/** Desde cualquier pantalla: inicio → «Ya es cliente» → busca y elige por clave. */
export async function cliente(page: Page, busqueda: string, clave: string) {
  await page.getByRole("button", { name: "Volver al inicio" }).click();
  await page.waitForTimeout(800);
  const descartar = page.getByRole("alertdialog").getByRole("button", { name: /descartar/i });
  if (await descartar.count()) await descartar.click();
  await page.locator("#burbuja-registrado").click({ force: true });
  await page.getByRole("textbox", { name: /a nombre de qui/i }).fill(busqueda);
  await page.locator("form").getByText(clave, { exact: true }).click({ timeout: 30_000 });
  await page.getByRole("button", { name: /sí, son sus datos/i }).click();
  await expect(page.getByPlaceholder(/Buscar: playera, polo/i)).toBeVisible({ timeout: 20_000 });
}

/** Busca, abre, pone tallas y la manda al carrito. */
export async function prenda(
  page: Page,
  busqueda: string,
  porTalla: Record<string, number>,
  filtro?: RegExp,
) {
  await abrirPrenda(page, busqueda, filtro);
  const titulo = (await page.locator("section.prendas-hoja").innerText()).split("\n")[0]!.trim();
  await tallas(page, porTalla);
  await alCarrito(page);
  const cerrar = page
    .locator("section.prendas-hoja")
    .getByRole("button", { name: "Cerrar", exact: true });
  if (await cerrar.count()) await cerrar.click().catch(() => undefined);
  return titulo;
}

/** Sube una foto de entrenamiento en el 4.1 y espera el resultado. */
export async function subirLogo(page: Page, n: string, otro = false) {
  if (otro) await page.getByTestId("otro-logotipo").getByTestId("agregar-otro-logotipo").click();
  await page.waitForTimeout(800);
  await page
    .locator('[data-testid="de-donde-sale"] input[type="file"]')
    .setInputFiles(rutaDelLogo(n));
  await expect(page.getByTestId("resultado-del-logotipo")).toBeVisible({ timeout: 120_000 });
  await page.waitForTimeout(1500);
}

/** Del 4.1 (resultado o hilos) a la pestaña Posición. */
export async function alDondeVa(page: Page) {
  const seguir = page.getByTestId("resultado-seguir");
  const hilos = page.getByTestId("hilos-continuar");
  const siguiente = page.getByTestId("siguiente-al-tamano");
  if (await seguir.isVisible()) {
    await seguir.click();
    await page.waitForTimeout(1200);
  }
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else if (await siguiente.isVisible()) await siguiente.click();
  await expect(page.getByTestId("continuar-posiciones")).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1200);
}

/** Toma el logotipo `i` de la tira y lo pone en `parte` («Pecho izquierdo»). */
export async function colocar(page: Page, i: number, parte: string) {
  const tira = page.getByTestId("logotipo-para-asignar");
  const l = tira.nth(i);
  /* Se sigue al logotipo por su miniatura: al adoptar uno «de otra prenda» la
   * tira lo sube de lugar (27-oct). */
  const src = await l
    .locator("img")
    .first()
    .getAttribute("src")
    .catch(() => null);
  const antes = await tira.evaluateAll((xs) => xs.map((x) => x.getAttribute("data-seleccionado")));
  if ((await l.getAttribute("data-seleccionado")) !== "si") await l.click();
  await page.getByTestId(`parte-${parte.replace(/\s+/g, "-")}`).click();
  await page.waitForTimeout(900);
  const mismo = src ? tira.filter({ has: page.locator(`img[src="${src}"]`) }).first() : l;
  const texto = (await mismo.innerText()).replace(/\s+/g, " ");
  if (!texto.includes(parte))
    throw new Error(
      `colocar: el logo ${i + 1} no quedó en ${parte} (tira antes: ${antes.join(",")}; ahora: ${texto})`,
    );
}

/** Pestaña «Tamaño y ajustes»: pone `escalon` en la fila de `posicion`. */
export async function tamano(
  page: Page,
  posicion: string,
  escalon: "Chico" | "Mediano" | "Grande",
) {
  const panel = page.getByTestId("panel-del-tamano");
  if (!(await panel.isVisible())) {
    await page.getByTestId("continuar-posiciones").click();
    await expect(panel).toBeVisible();
  }
  await panel.locator(`[data-testid="fila-del-menu"][data-posicion="${posicion}"]`).click();
  await page.waitForTimeout(600);
  await panel.getByTestId("tamano-segmento").filter({ hasText: escalon }).click();
  await page.waitForTimeout(900);
  return {
    alto: await panel.getByTestId("medida-libre-alto").inputValue(),
    ancho: await panel.getByTestId("medida-libre-ancho").inputValue(),
    clase: await panel.getByTestId("medida-libre-clase").innerText(),
  };
}

/** Lo que dice cada fila del menú de tamaño. */
export async function filasDelTamano(page: Page) {
  return (
    await page.getByTestId("panel-del-tamano").getByTestId("fila-del-menu").allInnerTexts()
  ).map((x) => x.replace(/\s+/g, " "));
}

/** Cierre: tela de muestra, firma, cobro (anticipo o total), factura, levantar y mandar. */
export async function cerrarYMandar(
  page: Page,
  e: typeof import("../../e2e/entrar"),
  op: { pagoTotal?: boolean } = {},
) {
  await e.confirmarTelaDeMuestra(page);
  if (await e.hayFirmaEnElCierre(page)) await e.firmarElBordado(page);
  await e.cobrarLoDeHoy(page);
  if (op.pagoTotal) {
    const total = page.getByRole("button", { name: /Pago total/ });
    if (await total.count()) await total.click();
  }
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Levantar el pedido", exact: true }).click();
  await expect(page.getByRole("heading", { name: /pedido levantado/i })).toBeVisible({
    timeout: 30_000,
  });
  const envio = page.getByTestId("envio-al-punto-de-venta");
  await expect(envio).toBeVisible({ timeout: 20_000 });
  const t0 = Date.now();
  await page.getByTestId("mandar-al-punto-de-venta").click();
  await expect(
    page.getByTestId("envio-pv-listo").or(page.getByTestId("envio-pv-error")),
  ).toBeVisible({
    timeout: 180_000,
  });
  return {
    segundos: (Date.now() - t0) / 1000,
    texto: (await envio.innerText()).replace(/\s+/g, " "),
  };
}

/** Ida y vuelta desde el catálogo: el carrito del encabezado abre y cierra,
 *  «Regresar un paso» lleva a la ficha del cliente y «Sí, son sus datos»
 *  regresa al catálogo con el carrito intacto. Lanza si algo se pierde. */
export async function idaYVuelta(
  page: Page,
  foto: (n: string) => Promise<void>,
  log: (...a: unknown[]) => void,
  P: string,
) {
  const contar = async () => {
    await page.getByTitle("Ver lo que llevas en el carrito").click();
    const hoja = page.getByRole("dialog", { name: "Carrito del pedido" });
    await expect(hoja).toBeVisible();
    await page.waitForTimeout(800);
    const n = await hoja.getByLabel("Lista de precios de la prenda").count();
    const txt = (await hoja.innerText()).replace(/\s+/g, " ");
    await page.getByRole("button", { name: "Cerrar el carrito" }).click();
    await expect(hoja).toBeHidden();
    return { n, total: /Total[^$]*\$[\d,.]+/.exec(txt)?.[0] ?? txt.slice(-80) };
  };
  const antes = await contar();
  log("navegar · carrito del encabezado", antes);
  await page.getByTitle("Regresar un paso").click();
  await page.waitForTimeout(1500);
  await foto(`${P}-02a-atras-cliente`);
  /* Registrado: la credencial («Sí, son sus datos»). Nuevo: «¿Lleva factura?». */
  const si = page.getByRole("button", { name: /sí, son sus datos/i });
  const mostrador = page.getByRole("button", { name: /venta de mostrador/i });
  const regimen = page.getByRole("button", { name: /Clave 6\d\d/ }).first();
  await expect(si.or(mostrador).or(regimen)).toBeVisible({ timeout: 10_000 });
  log("navegar · atrás llevó a", (await page.locator("h1, h2").first().innerText()).trim());
  await ((await si.isVisible()) ? si : (await mostrador.isVisible()) ? mostrador : regimen).click();
  await expect(page.getByPlaceholder(/Buscar: playera, polo/i)).toBeVisible({ timeout: 20_000 });
  const despues = await contar();
  log("navegar · tras atrás y adelante", despues);
  if (despues.n !== antes.n || despues.total !== antes.total)
    throw new Error(
      `navegar: el carrito cambió (${JSON.stringify(antes)} → ${JSON.stringify(despues)})`,
    );
}
