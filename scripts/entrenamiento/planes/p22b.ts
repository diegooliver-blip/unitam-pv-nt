const plan = { n: 22, cliente: { busqueda: "", clave: "" }, prendas: [] };
await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
await page.waitForTimeout(1500);
await foto("p22-04-carrito");
await page.getByRole("button", { name: /Pagar ahora/ }).click();
await page.waitForTimeout(4000);
await foto("p22-05-tras-pagar");
log((await page.locator("main").innerText()).replace(/\n+/g, " | ").slice(0, 900));
