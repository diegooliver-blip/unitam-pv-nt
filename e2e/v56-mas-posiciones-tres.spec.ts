import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  marcarDesdeElCarrito,
  aceptarRecodificacionSiAparece,
} from "./entrar";

/* v56 · «MÁS POSICIONES» CON LAS 3 MÁS USADAS (Diego, 2026-10-21; sustituye
 * el «+ posiciones (N)» con top-5 por parte del 15-oct).
 *
 * 1) Primero las posiciones principales de la prenda, en su orden de
 *    importancia (espalda, pecho derecho, mangas, cuellos…).
 * 2) «Más posiciones» abre SÓLO las 3 sub-posiciones más usadas de todas las
 *    principales (6 meses; mientras ese dato esté pendiente, num_usos del
 *    catálogo, y lo dice).
 * 3) Hasta abajo «Más sub posiciones» abre todas las demás, agrupadas por su
 *    posición principal. */

test.beforeEach(() => {
  test.slow();
});

async function alDondeVa(page: Page) {
  await clienteNuevo(page, "CLIENTE DE PRUEBA");
  await alCarrito(page, "PLCSTPCJ6316C", 2);
  await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
  await marcarDesdeElCarrito(page, /POLO/i);
  await page.getByTestId("ver-indice").click();
  await page.getByPlaceholder(/IMSS, PEMEX, TELCEL/).fill("IMSS");
  await page.locator('[data-testid="de-donde-sale"] ul button').first().click({ timeout: 15_000 });
  await aceptarRecodificacionSiAparece(page);
  const siguiente = page.getByTestId("siguiente-al-tamano");
  const seguir = page.getByTestId("resultado-seguir");
  const hilos = page.getByTestId("hilos-continuar");
  await expect(siguiente.or(seguir).or(hilos).first()).toBeVisible({ timeout: 15_000 });
  if (await seguir.isVisible()) await seguir.click();
  if (await hilos.isVisible()) {
    await expect(hilos).toBeEnabled({ timeout: 15_000 });
    await hilos.click();
  } else await siguiente.click();
  await expect(page.getByTestId("continuar-posiciones")).toBeVisible();
}

/** Dónde quedó dibujado el logotipo: centro de su caja en % de la foto. */
async function puntoDelLogo(page: Page) {
  const logo = page.getByTestId("logo-sobre-la-prenda");
  await expect(logo).toBeVisible();
  return logo.evaluate((el) => {
    const marca = el.closest<HTMLElement>('[style*="top"]')!;
    const foto = marca.offsetParent as HTMLElement;
    const a = el.getBoundingClientRect();
    const f = foto.getBoundingClientRect();
    return {
      x: Math.round(((a.left + a.width / 2 - f.left) / f.width) * 1000) / 10,
      y: Math.round(((a.top + a.height / 2 - f.top) / f.height) * 1000) / 10,
    };
  });
}

test("principales → «Más posiciones» con 3 → «Más sub posiciones» por principal", async ({
  page,
}, info) => {
  await alDondeVa(page);

  /* 1) Las principales en su orden de importancia. */
  const orden = [
    "Espalda",
    "Pecho-derecho",
    "Pecho-izquierdo",
    "Manga-derecha",
    "Manga-izquierda",
    "Cuello-derecho",
    "Cuello-izquierdo",
    "Frente-centrado",
  ];
  const filas = await page
    .locator('[role="switch"][data-testid^="parte-"]')
    .evaluateAll((bs) => bs.map((b) => b.getAttribute("data-testid")!.slice("parte-".length)));
  const principales = filas.filter((f) => orden.includes(f));
  expect(principales.length).toBeGreaterThan(1);
  expect(principales).toEqual([...principales].sort((a, b) => orden.indexOf(a) - orden.indexOf(b)));
  expect(filas.slice(0, principales.length)).toEqual(principales);
  /* Ya no hay «+ posiciones» por parte. */
  await expect(page.locator('[data-testid^="mas-posiciones-"]')).toHaveCount(1);

  /* 2) Plegado; al abrir, SÓLO 3, numeradas, y la línea honesta del orden. */
  const mas = page.getByTestId("mas-posiciones-prenda");
  await expect(mas).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("posicion-top")).toHaveCount(0);
  await mas.click();
  const top = page.getByTestId("posicion-top");
  await expect(top).toHaveCount(3);
  expect(await top.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-rango")))).toEqual([
    "1",
    "2",
    "3",
  ]);
  for (const f of await top.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-fila")!)))
    expect(orden).toContain(f.replace(/\s+/g, "-"));
  const pendiente: boolean = JSON.parse(
    readFileSync("datos-reales/derivados/uso-reciente-6m.json", "utf8"),
  )._meta.pendiente;
  await expect(page.getByTestId("top-posiciones")).toHaveAttribute(
    "data-fuente",
    pendiente ? "catalogo" : "seis-meses",
  );
  if (pendiente)
    await expect(page.getByTestId("orden-por-catalogo")).toContainText("uso de 6 meses pendiente");
  else await expect(page.getByTestId("orden-por-catalogo")).toHaveCount(0);
  await expect(page.getByTestId("posicion-especifica")).toHaveCount(0);

  /* 3) «Más sub posiciones» va hasta abajo, después de las 3, y abre el
   * resto agrupado por su principal, sin repetir las del top. */
  const sub = page.getByTestId("mas-sub-posiciones");
  await expect(sub).toContainText(/Más sub posiciones \(\d+\)/);
  const n = Number((await sub.innerText()).match(/\((\d+)\)/)?.[1]);
  const despuesDelTop = await page.getByTestId("top-posiciones").evaluate((g) => {
    const hijos = [...g.children];
    const ultimaTop = hijos.map((h) => h.getAttribute("data-testid")).lastIndexOf("posicion-top");
    const i = hijos.findIndex((h) => h.getAttribute("data-testid") === "mas-sub-posiciones");
    return i > ultimaTop;
  });
  expect(despuesDelTop).toBe(true);
  const clavesTop = await top.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-clave")!));
  await sub.click();
  const resto = page.getByTestId("posicion-especifica");
  await expect(resto).toHaveCount(n);
  const clavesResto = await resto.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-clave")!));
  for (const k of clavesTop) expect(clavesResto).not.toContain(k);
  const grupos = page.getByTestId("sub-posiciones-de");
  expect(await grupos.count()).toBeGreaterThan(0);
  for (const g of await grupos.all()) {
    const fila = (await g.getAttribute("data-fila"))!;
    await expect(g.getByTestId("region-de-la-fila")).toHaveText(fila);
    for (const f of await g
      .getByTestId("posicion-especifica")
      .evaluateAll((bs) => bs.map((b) => b.getAttribute("data-fila"))))
      expect(f).toBe(fila);
  }
  await page.screenshot({ path: info.outputPath("mas-sub-posiciones.png") });

  /* Elegir una del resto la asigna a su principal y cierra. */
  const elegida = resto.and(page.locator(":enabled")).first();
  const clave = (await elegida.getAttribute("data-clave"))!;
  const fila = (await elegida.getAttribute("data-fila"))!;
  await elegida.click();
  await expect(page.getByTestId("posicion-especifica")).toHaveCount(0);
  await expect(page.getByTestId(`parte-${fila.replace(/\s+/g, "-")}`)).toHaveAttribute(
    "aria-checked",
    "true",
  );
  const claves = await page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
      partidas: { renglones: { elecciones: Record<string, unknown> }[] }[];
    } | null;
    return Object.keys(b?.partidas[0]?.renglones[0]?.elecciones ?? {});
  });
  expect(claves).toContain(clave);
  void puntoDelLogo;
});
