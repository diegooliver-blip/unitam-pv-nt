const rfc = page.getByPlaceholder("XAXX010101000");
await rfc.fill("PPF2810287A1");
await page.waitForTimeout(800);
await page.getByRole("button", { name: "Seguir", exact: true }).click();
await page.waitForTimeout(2500);
await foto("p28-02-tras-rfc");
log((await page.locator("main").innerText()).replace(/\n+/g, " | ").slice(0, 900));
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
