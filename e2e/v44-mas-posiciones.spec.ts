import { expect, test, type Page } from "@playwright/test";
import {
  alCarrito,
  clienteNuevo,
  marcarDesdeElCarrito,
  aceptarRecodificacionSiAparece,
} from "./entrar";

/* v44 · «+ POSICIONES (N)» PLEGADO CON LAS 5 MÁS USADAS (Diego, 2026-10-15).
 *
 * «Regresa el botón de +POSICIONES. No me gusta que estén todas las
 * sub-posiciones ya desplegadas… que se desplieguen desde el botón, y que me
 * indique cuáles son las 5 más utilizadas… y que el logotipo se acomode.»
 *
 * Polo PLCSTPCJ6316C, «Pecho izquierdo»: plegado por omisión → abrir → 5
 * marcadas 1..5 por usos del ERP → elegir la 1.ª y luego la 3.ª → el logotipo
 * se dibuja en el punto de CADA sub-posición (medido en % sobre la prenda). */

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

test("plegado → top-5 numerado → la 3.ª se dibuja en su punto", async ({ page }, info) => {
  await alDondeVa(page);

  /* La tarjeta flotante del logotipo nunca enseña un cuadro vacío: o su
   * miniatura cargó de verdad, o no hay miniatura (sólo el nombre). */
  const tarjeta = page.getByTestId("logotipo-para-asignar").first();
  await expect(tarjeta).toBeVisible();
  await expect
    .poll(
      () =>
        tarjeta.evaluate((t) => {
          const i = t.querySelector("img");
          if (!i) return "sin-miniatura";
          if (!i.complete) return "cargando";
          return i.naturalWidth > 0 && getComputedStyle(i).display !== "none"
            ? "con-imagen"
            : "rota";
        }),
      { timeout: 10_000 },
    )
    .toMatch(/^(con-imagen|sin-miniatura)$/);

  const mas = page.getByTestId("mas-posiciones-Pecho-izquierdo");
  await expect(mas).toHaveAttribute("aria-expanded", "false");
  await expect(mas).toContainText(/\+ posiciones \(\d+\)/);
  await expect(page.getByTestId("posicion-top")).toHaveCount(0);
  await expect(page.getByTestId("posicion-especifica")).toHaveCount(0);

  await mas.click();
  const top = page.getByTestId("top-posiciones-Pecho-izquierdo").getByTestId("posicion-top");
  await expect(top).toHaveCount(5);
  expect(await top.evaluateAll((bs) => bs.map((b) => b.getAttribute("data-rango")))).toEqual([
    "1",
    "2",
    "3",
    "4",
    "5",
  ]);
  await expect(top.first()).toContainText("Más usada");
  await expect(top.nth(2)).toContainText("3.ª más usada");
  await page.screenshot({ path: info.outputPath("mas-posiciones-abierto.png") });

  const primera = (await top.first().getAttribute("data-clave"))!;
  const tercera = (await top.nth(2).getAttribute("data-clave"))!;
  await top.first().click();
  await expect(page.getByTestId("posicion-top")).toHaveCount(0);
  const p1 = await puntoDelLogo(page);

  await mas.click();
  await top.nth(2).click();
  await expect(page.getByTestId("posicion-top")).toHaveCount(0);
  const claves = await page.evaluate(() => {
    const b = JSON.parse(localStorage.getItem("unitam:borrador") ?? "null") as {
      partidas: { renglones: { elecciones: Record<string, unknown> }[] }[];
    } | null;
    return Object.keys(b?.partidas[0]?.renglones[0]?.elecciones ?? {});
  });
  expect(claves).toContain(tercera);
  expect(claves).not.toContain(primera);
  await expect(page.getByTestId("parte-Pecho-izquierdo")).toHaveAttribute("aria-checked", "true");
  const p3 = await puntoDelLogo(page);
  console.log(`1.ª ${primera} → ${JSON.stringify(p1)} · 3.ª ${tercera} → ${JSON.stringify(p3)}`);
  /* Mismo lado del pecho, distinta altura: la 3.ª no cae donde la 1.ª. */
  expect(Math.abs(p3.x - p1.x)).toBeLessThan(3);
  expect(Math.abs(p3.y - p1.y)).toBeGreaterThan(2);
  await expect(page.getByTestId("etiqueta-de-la-vista")).toContainText("Pecho izquierdo");
});
