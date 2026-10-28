const plan = { n: 21, cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EQPRUEBAS" }, prendas: [] };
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
await h.prenda(page, "polo azul marino", { CH: 3, "0M": 3 }, /CAB AZUL MARINO/i);
await page.getByRole("button", { name: /Ver carrito y continuar/i }).click();
await page.waitForTimeout(1500);
await e.marcarDesdeElCarrito(page, /PLAYERA TIPO POLO/i);
await page.waitForTimeout(1500);
await page.getByRole("button", { name: "Un texto" }).click();
await page.getByLabel("Texto que va bordado").fill("UNITAM PRUEBAS");
await page.waitForTimeout(800);
await foto("p21-03-texto");
log(
  "letras",
  await page
    .locator("body")
    .innerText()
    .then((t) => (t.match(/Tipo de letra[\s\S]{0,300}/) ?? [""])[0].replace(/\n+/g, " | ")),
);
await e.letraYColorDelTexto(page);
await page.waitForTimeout(800);
await foto("p21-04-texto-color");
await page.getByTestId("siguiente-al-tamano").click();
await page.waitForTimeout(1500);
await e.asignarPosicion(page, "Pecho izquierdo");
await page.waitForTimeout(1500);
await foto("p21-05-texto-tamano");
log((await page.getByTestId("panel-del-tamano").innerText()).replace(/\n+/g, " | ").slice(0, 700));
await page.getByRole("button", { name: /GENERAR MI BORDADO/i }).click();
await page.waitForTimeout(6000);
await page.getByText(/toca para ver 4 vistas/).click();
await page.waitForTimeout(2000);
await foto("p21-06-texto-vista");
await page.mouse.click(1492, 34);
await page.waitForTimeout(600);
await page.getByRole("button", { name: /Ver desglose y firmar/i }).click();
await page.waitForTimeout(3000);
log("FOLIO", await p.cerrar(page, foto, log, plan));
