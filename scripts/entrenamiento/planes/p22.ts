const plan = { n: 22, cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EQPRUEBAS" }, prendas: [] };
await page.goto("https://unitam-pv-nt.vercel.app/");
await e.esperarHidratado(page);
const burbuja = page.locator("#burbuja-registrado");
const descartar = page.getByRole("alertdialog").getByRole("button", { name: /descartar/i });
for (let i = 0; i < 4 && !(await burbuja.isVisible().catch(() => false)); i++) {
  if (await descartar.isVisible().catch(() => false)) await descartar.click();
  else await page.getByRole("button", { name: "Volver al inicio" }).click();
  await page.waitForTimeout(1200);
}
await burbuja.click({ force: true });
await page.getByRole("textbox", { name: /a nombre de qui/i }).fill("EQUIPO DE PRUEBAS");
await page.locator("form").getByText("EQPRUEBAS", { exact: true }).click({ timeout: 30000 });
await page.waitForTimeout(3000);
await page.getByRole("button", { name: /sí, son sus datos/i }).click();
await page.waitForTimeout(3000);
await foto("p22-02-compras-anteriores");
const tarjeta = page.locator("text=PB10605").first();
log(
  "compras",
  (await page.locator("main").innerText())
    .match(/Compras anteriores[\s\S]{0,400}/)?.[0]
    .replace(/\n+/g, " | "),
);
await tarjeta
  .locator("xpath=ancestor::*[.//button][1]")
  .getByRole("button", { name: /Comprar otra vez/ })
  .click();
await page.waitForTimeout(5000);
await foto("p22-03-tras-comprar-otra-vez");
log((await page.locator("body").innerText()).replace(/\n+/g, " | ").slice(0, 1500));
