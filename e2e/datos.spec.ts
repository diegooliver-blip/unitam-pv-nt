import { expect, test } from "@playwright/test";

/* v31 · que el conteo de procedencia sea verdadero en la app corriendo.
 *
 * El REGISTRO-DE-DATOS.md puede decir lo que sea; esto prueba que el número que
 * ve quien abre la plataforma sale del mismo censo que usa el código.
 */

/* LA RUTA SÓLO EXISTE EN DESARROLLO (M8). Contra el build de producción
 * contesta 404: la prueba se salta diciéndolo, igual que la del banco. */
test.beforeEach(async ({ page }) => {
  await page.goto("/datos");
  const esDev = await page
    .getByRole("heading", { name: /procedencia de los datos/i })
    .waitFor({ timeout: 10_000 })
    .then(() => true)
    .catch(() => false);
  test.skip(!esDev, "/datos sólo existe con el servidor de desarrollo");
});

test("el tablero de procedencia abre con el conteo REAL / PENDIENTE / DEMO", async ({ page }) => {
  await page.goto("/datos");

  await expect(page.getByRole("heading", { name: /procedencia de los datos/i })).toBeVisible();

  // Los tres estados, y ningún cuarto.
  for (const estado of ["REAL", "PENDIENTE", "DEMO"]) {
    await expect(page.getByText(estado, { exact: true }).first()).toBeVisible();
  }

  // El conteo de la tarjeta coincide con las filas de esa clase en la tabla.
  const conteos = await page.evaluate(() => {
    const celdas = Array.from(document.querySelectorAll("tbody td:nth-child(3)"));
    const filas: Record<string, number> = { REAL: 0, PENDIENTE: 0, DEMO: 0 };
    for (const c of celdas) {
      const t = (c.textContent ?? "").trim();
      if (t in filas) filas[t] = (filas[t] ?? 0) + 1;
    }
    const tarjetas: Record<string, number> = {};
    for (const caja of Array.from(document.querySelectorAll("main > div > div"))) {
      const rotulo = caja.querySelector("p")?.textContent?.trim() ?? "";
      const numero = Number(caja.querySelectorAll("p")[1]?.textContent?.trim());
      if (rotulo) tarjetas[rotulo] = numero;
    }
    return { filas, tarjetas };
  });

  expect(conteos.tarjetas).toEqual(conteos.filas);
  // Y no es un tablero vacío: hay datos de los tres tipos.
  expect(conteos.filas["REAL"]).toBeGreaterThan(0);
  expect(conteos.filas["PENDIENTE"]).toBeGreaterThan(0);
  expect(conteos.filas["DEMO"]).toBeGreaterThan(0);
});

test("todo dato REAL trae su fuente y ningún PENDIENTE finge tenerla", async ({ page }) => {
  await page.goto("/datos");

  const sinFuente = await page.evaluate(() => {
    const malos: string[] = [];
    for (const fila of Array.from(document.querySelectorAll("tbody tr"))) {
      const celdas = fila.querySelectorAll("td");
      const dato = (celdas[0]?.textContent ?? "").trim();
      const estado = (celdas[2]?.textContent ?? "").trim();
      const fuente = (celdas[3]?.textContent ?? "").trim();
      if (estado === "REAL" && (fuente === "" || fuente === "—"))
        malos.push(`REAL sin fuente: ${dato}`);
      if (estado !== "REAL" && fuente !== "—" && fuente !== "")
        malos.push(`${estado} con fuente: ${dato}`);
    }
    return malos;
  });

  expect(sinFuente, sinFuente.join(" | ")).toEqual([]);
});
