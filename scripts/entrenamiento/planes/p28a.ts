await page.goto("https://unitam-pv-nt.vercel.app/");
await e.esperarHidratado(page);
const descartar = page.getByRole("alertdialog").getByRole("button", { name: /descartar/i });
const burbuja = page.locator("#burbuja-registrado");
for (let i = 0; i < 4 && !(await burbuja.isVisible().catch(() => false)); i++) {
  if (await descartar.isVisible().catch(() => false)) await descartar.click();
  else await page.getByRole("button", { name: "Volver al inicio" }).click();
  await page.waitForTimeout(1200);
}
await e.elegirCamino(page, "nuevo");
const campo = page.getByPlaceholder(/nombre, empresa/i);
await campo.fill("PRUEBA PLATAFORMA FACTURA 2810 B");
await campo.press("Enter");
const tel = page.getByPlaceholder("833 123 4567");
await expect(tel).toBeVisible();
await tel.fill("8331122810");
await page.getByRole("button", { name: /con factura/i }).click();
await page.waitForTimeout(2000);
await foto("p28-01-con-factura");
log((await page.locator("main").innerText()).replace(/\n+/g, " | ").slice(0, 800));
log(
  await page
    .locator("main input, main select, main button")
    .evaluateAll((xs) =>
      xs.map(
        (x) =>
          `${x.tagName}:${x.getAttribute("placeholder") ?? x.getAttribute("aria-label") ?? x.textContent?.trim().slice(0, 30)}`,
      ),
    ),
);
