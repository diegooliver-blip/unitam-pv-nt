const plan = { n: 23, cliente: { busqueda: "", clave: "" }, prendas: [] };
for (let k = 0; k < 4; k++) {
  const g = page.getByRole("button", { name: /GENERAR MI BORDADO/i });
  if (await g.isVisible().catch(() => false)) {
    await g.click();
    await page.waitForTimeout(6000);
    const v = page.getByRole("button", { name: /Ver desglose y firmar/i });
    if (await v.isVisible().catch(() => false)) await v.click();
    await page.waitForTimeout(3000);
  }
  const alarma = page.getByText(/bordados? sin generar/).first();
  if (!(await alarma.isVisible().catch(() => false))) break;
  await alarma.click();
  await page.waitForTimeout(5000);
}
const t = (await page.locator("main").innerText()).replace(/\n+/g, " | ");
const j = t.indexOf("Resumen del pedido");
log(t.slice(j, j + 1300));
log("FOLIO", await p.cerrar(page, foto, log, plan));
