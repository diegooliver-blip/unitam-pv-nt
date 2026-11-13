/* 5-nov · sólo DIGITALIZACIÓN pendiente (sin prenda, sin logotipo). */
await page.goto("https://unitam-pv-nt.vercel.app/");
await e.esperarHidratado(page);
const descartar = page.getByRole("alertdialog").getByRole("button", { name: /descartar/i });
const burbuja = page.locator("#burbuja-registrado");
for (let i = 0; i < 4 && !(await burbuja.isVisible().catch(() => false)); i++) {
  if (await descartar.isVisible().catch(() => false)) await descartar.click();
  else await page.getByRole("button", { name: "Volver al inicio" }).click();
  await page.waitForTimeout(1200);
}
await burbuja.click({ force: true });
await page.getByRole("textbox", { name: /a nombre de qui/i }).fill("EQUIPO DE PRUEBAS");
await page.locator("form").getByText("EQPRUEBAS", { exact: true }).click({ timeout: 30_000 });
await page.waitForTimeout(3500);
await page.getByRole("button", { name: /sí, son sus datos/i }).click();
await expect(page.getByPlaceholder(/Buscar: playera, polo/i)).toBeVisible({ timeout: 20_000 });
const tarjeta = page.getByTestId("tarjeta-digitalizacion");
await tarjeta.scrollIntoViewIfNeeded();
log("tarjeta", (await tarjeta.innerText()).replace(/\s+/g, " "));
await tarjeta.click();
await page.getByTestId("digitalizacion-con-logo").click();
await page.setInputFiles(
  '[data-testid="de-donde-sale"] input[type="file"]',
  "e2e/fixtures/formatos/logo.png",
);
const resultado = page.getByTestId("resultado-del-logotipo");
await expect(resultado).toBeVisible({ timeout: 120_000 });
await foto("p35-01-resultado");
await resultado.getByTestId("resultado-corregir").click();
await expect(page.getByTestId("estudio-de-arreglo")).toBeVisible();
await page.getByTestId("arreglo-guardar").click();
await expect(page.getByTestId("hoja-digitalizacion")).toHaveAttribute("data-paso", "planeado");
log(
  "planeado",
  (await page.getByTestId("hoja-digitalizacion").innerText()).replace(/\s+/g, " ").slice(0, 300),
);
const desc = page.getByTestId("descripcion-del-logotipo");
await expect(desc).toBeVisible({ timeout: 15_000 });
await desc.fill("PRUEBA DIGIT");
await page.waitForTimeout(800);
log(
  "hoja",
  (await page.getByTestId("hoja-digitalizacion").innerText()).replace(/\s+/g, " ").slice(0, 900),
);
await foto("p35-02-planeado");
await page.getByTestId("digitalizacion-agregar").click();
await page.getByRole("button", { name: /Ver carrito y continuar/ }).click();
await page.waitForTimeout(1500);
await foto("p35-03-carrito");
await page.getByRole("button", { name: "Pagar ahora" }).click();
await page.waitForTimeout(2000);
await e.confirmarTelaDeMuestra(page);
log(
  "FOLIO",
  await p.cerrar(page, foto, log, { n: 35, cliente: { busqueda: "", clave: "" }, prendas: [] }),
);
