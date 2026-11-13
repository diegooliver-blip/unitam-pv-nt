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
await page.getByTestId("digitalizacion-pendiente").click();
await page.getByTestId("digitalizacion-tamano").filter({ hasText: "Mediano" }).click();
await foto("p32-02-pendiente");
await page.getByTestId("digitalizacion-agregar").click();
await page.getByRole("button", { name: /Ver carrito y continuar/ }).click();
await page.waitForTimeout(1500);
await foto("p32-03-carrito");
await page.getByRole("button", { name: "Pagar ahora" }).click();
await page.waitForTimeout(2000);
log(
  "FOLIO",
  await p.cerrar(page, foto, log, { n: 32, cliente: { busqueda: "", clave: "" }, prendas: [] }),
);
