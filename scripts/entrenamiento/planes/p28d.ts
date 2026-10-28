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
