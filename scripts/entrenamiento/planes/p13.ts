log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 13,
    cliente: { busqueda: "CLIENTE PRUEBA PLATAFORMA", clave: "CLIENPRUEBPLATA" },
    prendas: [
      {
        busqueda: "overol",
        nombre: /OVEROL/i,
        tallas: { "#1": 3, "#4": 2 },
        bordado: {
          nuevos: ["03", "07", "06"],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Espalda"],
            [2, "Pecho derecho"],
          ],
          tamanos: [["Espalda", "Grande"]],
        },
      },
      {
        busqueda: "sudadera",
        nombre: /SUDADERA/i,
        tallas: { "#0": 2, "#1": 2 },
        bordado: { nuevos: [], colocar: [[1, "Espalda"]], tamanos: [["Espalda", "Grande"]] },
      },
    ],
  }),
);
