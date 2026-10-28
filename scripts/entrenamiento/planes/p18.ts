log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 18,
    cliente: { busqueda: "PUBLICO EN GENERAL", clave: "OBRE409628" },
    prendas: [
      {
        busqueda: "chamarra",
        filtro: /ROMPEVIENTOS/i,
        nombre: /CHAMARRA/i,
        tallas: { "#1": 2, "#2": 1 },
        bordado: {
          nuevos: ["05", "07"],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Espalda"],
          ],
          tamanos: [["Espalda", "Grande"]],
        },
      },
      {
        busqueda: "sudadera",
        nombre: /SUDADERA/i,
        tallas: { "#1": 2 },
        bordado: {
          nuevos: [],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Espalda"],
          ],
          tamanos: [["Espalda", "Grande"]],
        },
      },
    ],
  }),
);
