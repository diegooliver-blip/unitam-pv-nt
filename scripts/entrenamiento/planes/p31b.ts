/* La gorra no tiene vistas laterales: se cierra el visor y se sigue al cierre. */
await page.keyboard.press("Escape");
await page.waitForTimeout(600);
const desglose = page.getByRole("button", { name: /Ver desglose y firmar/i });
if (!(await desglose.isVisible().catch(() => false))) await page.mouse.click(1492, 34);
await page.waitForTimeout(600);
await desglose.click();
await page.waitForTimeout(3000);
log(
  "FOLIO",
  await p.cerrar(page, foto, log, { n: 31, cliente: { busqueda: "", clave: "" }, prendas: [] }),
);
