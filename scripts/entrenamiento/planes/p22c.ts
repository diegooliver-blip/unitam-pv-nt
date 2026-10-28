const plan = { n: 22, cliente: { busqueda: "", clave: "" }, prendas: [] };
for (let k = 0; k < 4; k++) {
  const alarma = page.getByText(/bordados? sin generar/).first();
  if (!(await alarma.isVisible().catch(() => false))) break;
  log("alarma", await alarma.innerText());
  await alarma.click();
  await page.waitForTimeout(3500);
  await foto(`p22-06-generar-${k}`);
  const g1 = page.getByRole("button", { name: "Generar el bordado" });
  const g2 = page.getByRole("button", { name: /GENERAR MI BORDADO/i });
  if (await g1.isVisible().catch(() => false)) {
    await g1.click();
    await page.waitForTimeout(5000);
    const l = page
      .getByTestId("estudio-de-la-prenda")
      .getByRole("button", { name: "Listo", exact: true });
    if (await l.isVisible().catch(() => false)) await l.click();
  } else if (await g2.isVisible().catch(() => false)) {
    await g2.click();
    await page.waitForTimeout(6000);
    await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
  } else {
    log(
      "sin botón de generar; pantalla:",
      (await page.locator("body").innerText()).replace(/\n+/g, " | ").slice(0, 400),
    );
    break;
  }
  await page.waitForTimeout(3000);
}
log("FOLIO", await p.cerrar(page, foto, log, plan));
