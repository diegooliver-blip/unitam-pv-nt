const envio = page.getByTestId("envio-al-punto-de-venta");
const t1 = Date.now();
await envio.getByRole("button", { name: /Reintentar/ }).click();
await expect(
  page.getByTestId("envio-pv-listo").or(envio.getByRole("button", { name: /Reintentar/ })),
).toBeVisible({ timeout: 180_000 });
await page.waitForTimeout(1500);
await foto("p27-93-enviado");
log(
  `ENVÍO (${((Date.now() - t1) / 1000).toFixed(1)} s):`,
  (await envio.innerText()).replace(/\s+/g, " "),
);
