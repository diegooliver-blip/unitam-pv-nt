const plan = {
  n: 7,
  cliente: { busqueda: "", clave: "" },
  prendas: [],
  cobro: {
    factura: { regimen: "601 · General de Ley Personas Morales", uso: "G03 · Gastos en general" },
  },
};
await p.bordar(
  page,
  {
    existente: "XI65",
    nuevos: ["04"],
    colocar: [
      [0, "Pecho izquierdo"],
      [1, "Espalda"],
    ],
    tamanos: [["Espalda", "Grande"]],
  },
  false,
  foto,
  log,
  "p07-03-camisa",
);
const aviso = page.getByTestId("tamano-no-alcanza");
log("aviso no alcanza visto:", await aviso.count());
const btn = page.getByRole("button", { name: "Personalizar esta prenda" }).nth(1);
await btn.scrollIntoViewIfNeeded();
await btn.click();
await page.waitForTimeout(3500);
await p.bordar(
  page,
  {
    nuevos: ["01"],
    colocar: [
      [0, "Pecho derecho"],
      [2, "Espalda"],
    ],
    tamanos: [["Espalda", "Grande"]],
  },
  true,
  foto,
  log,
  "p07-04-polo",
);
log("FOLIO", await p.cerrar(page, foto, log, plan));
