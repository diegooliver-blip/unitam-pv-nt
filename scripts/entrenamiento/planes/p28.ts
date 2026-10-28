await page.getByRole("button", { name: /General de Ley Personas Morales/ }).click();
await expect(page.getByPlaceholder(/Buscar: playera, polo/i)).toBeVisible({ timeout: 20_000 });
log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 28,
    cliente: { busqueda: "", clave: "" },
    clienteListo: true,
    prendasListas: true,
    navegar: true,
    prendas: [
      {
        busqueda: "camisa oxford",
        nombre: /CAMISA/i,
        tallas: { "#2": 2 },
        bordado: {
          nuevos: ["demo:Tostitos-Logo.png", "demo:lglogo - copia.jpg"],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Pecho derecho"],
          ],
        },
      },
      {
        busqueda: "bata",
        filtro: /BATA/i,
        nombre: /BATA/i,
        tallas: { "#1": 2 },
        bordado: { nuevos: [], colocar: [[0, "Pecho izquierdo"]] },
      },
    ],
  }),
);
