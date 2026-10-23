import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  marcarDesdeElCarrito,
  aceptarRecodificacionSiAparece,
} from "./entrar";

/* v56 · «MÁS POSICIONES» DENTRO DE CADA POSICIÓN PRINCIPAL (Diego, 2026-10-21;
 * corrige el botón único de la prenda con el top-3 global de esa mañana).
 * Como el clic derecho del punto de venta:
 *
 * 1) Las principales de la prenda en su orden (espalda, pechos, mangas,
 *    cuellos…), cada una con su interruptor.
 * 2) Debajo de CADA principal, su propio «Más posiciones»: SÓLO las
 *    sub-posiciones más usadas DE ESA principal (6 en espalda, 3 en las
 *    demás; 6 meses, o num_usos del catálogo mientras falte, y lo dice).
 * 3) Ahí mismo, «Más sub posiciones» abre todas las demás DE ESA principal.
 *
 * 23-oct (Diego, reemplaza el 6/3): en TODAS, sólo las 2 más usadas DE ESTA
 * prenda (uso-por-prenda-6m.json) y un tercer renglón «Más subposiciones» que
 * abre TODAS, en orden de popularidad. Y cada fila dice en rojo la medida
 * máxima de la posición para este modelo y talla, o el hueco. */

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

test("cada principal con su «Más posiciones» (2 más usadas) y «Más subposiciones» con todas", async ({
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
  /* Ya no hay botón único para la prenda: cada principal trae el suyo. */
  await expect(page.getByTestId("mas-posiciones-prenda")).toHaveCount(0);
  await expect(page.getByTestId("mas-posiciones-Espalda")).toBeVisible();
  await expect(page.getByTestId("mas-posiciones-Pecho-derecho")).toBeVisible();

  const pendiente: boolean = JSON.parse(
    readFileSync("datos-reales/derivados/uso-reciente-6m.json", "utf8"),
  )._meta.pendiente;

  /* 2) Espalda: plegada; al abrir, SÓLO 6, numeradas, todas de Espalda. */
  const masEspalda = page.getByTestId("mas-posiciones-Espalda");
  await expect(masEspalda).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("posicion-top")).toHaveCount(0);
  await masEspalda.click();
  const top = page.getByTestId("posicion-top");
  await expect(top).toHaveCount(2);
  expect(await top.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-rango")))).toEqual([
    "1",
    "2",
  ]);
  for (const f of await top.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-fila"))))
    expect(f).toBe("Espalda");
  const grupoTop = page.locator('[data-testid="top-posiciones"][data-fila="Espalda"]');
  await expect(grupoTop).toHaveAttribute("data-fuente", pendiente ? "catalogo" : "seis-meses");
  await expect(page.getByTestId("posicion-especifica")).toHaveCount(0);

  /* 3) «Más sub posiciones» de Espalda, después de sus 6, abre SÓLO las demás
   * de Espalda, sin repetir las del top. */
  const sub = page.locator('[data-testid="mas-sub-posiciones"][data-fila="Espalda"]');
  await expect(sub).toContainText(/Más subposiciones \(\d+\)/);
  const n = Number((await sub.innerText()).match(/\((\d+)\)/)?.[1]);
  const despuesDelTop = await grupoTop.evaluate((g) => {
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
  for (const f of await resto.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-fila"))))
    expect(f).toBe("Espalda");
  const clavesResto = await resto.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-clave")!));
  /* TODAS, en orden de popularidad: empiezan por las 2 del top. */
  expect(clavesResto.slice(0, 2)).toEqual(clavesTop);
  await expect(top).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("mas-sub-posiciones-espalda.png") });

  /* Pecho derecho: su propio «Más posiciones» con SÓLO 3, todas suyas. */
  await page.getByTestId("mas-posiciones-Pecho-derecho").click();
  await expect(page.getByTestId("posicion-especifica")).toHaveCount(0);
  await expect(top).toHaveCount(2);
  for (const f of await top.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-fila"))))
    expect(f).toBe("Pecho derecho");
  if (pendiente)
    await expect(page.getByTestId("orden-por-catalogo")).toContainText("uso de 6 meses pendiente");
  else await expect(page.getByTestId("orden-por-catalogo")).toHaveCount(0);
  await page.locator('[data-testid="mas-sub-posiciones"][data-fila="Pecho derecho"]').click();
  await expect(resto.first()).toBeVisible();
  for (const f of await resto.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-fila"))))
    expect(f).toBe("Pecho derecho");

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
  /* LEYENDA EN ROJO: medida máxima por posición, o hueco declarado. */
  const leyendas = page.getByTestId("medida-maxima-de-la-posicion");
  expect(await leyendas.count()).toBeGreaterThan(0);
  for (const t of await leyendas.allInnerTexts())
    expect(t).toMatch(
      /^Para este modelo, la medida máxima en esta posición es |^Medida máxima pendiente/,
    );
  void puntoDelLogo;
});
