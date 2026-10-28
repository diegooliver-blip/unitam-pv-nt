await page.getByPlaceholder("89000").fill("89000");
await page.waitForTimeout(600);
await page.getByRole("button", { name: "Seguir", exact: true }).click();
await page.waitForTimeout(2500);
await foto("p28-03-tras-cp");
log((await page.locator("main").innerText()).replace(/\n+/g, " | ").slice(0, 1200));
log(
  await page
    .locator("main input, main select, main button")
    .evaluateAll((xs) =>
      xs.map(
        (x) =>
          `${x.tagName}:${x.getAttribute("placeholder") ?? x.getAttribute("aria-label") ?? x.textContent?.trim().slice(0, 40)}`,
      ),
    ),
);
