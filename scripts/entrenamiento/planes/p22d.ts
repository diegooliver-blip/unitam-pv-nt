const t = (await page.locator("main").innerText()).replace(/\n+/g, " | ");
const j = t.indexOf("Resumen del pedido");
log(t.slice(j, j + 1400));
log(
  "FOLIO",
  await p.cerrar(page, foto, log, { n: 22, cliente: { busqueda: "", clave: "" }, prendas: [] }),
);
