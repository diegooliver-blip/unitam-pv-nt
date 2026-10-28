log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 12,
    cliente: { busqueda: "PUBLICO EN GENERAL", clave: "OBRE409628" },
    prendas: [
      {
        busqueda: "blusa",
        nombre: /BLUSA/i,
        tallas: { "#0": 1, "#3": 2 },
        bordado: {
          nuevos: ["04", "05"],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Manga derecha"],
          ],
        },
      },
      {
        busqueda: "camisa",
        filtro: /MEZCLILLA/i,
        nombre: /CAMISA/i,
        tallas: { "40": 2 },
        bordado: {
          nuevos: [],
          colocar: [
            [0, "Pecho derecho"],
            [1, "Manga izquierda"],
          ],
        },
      },
    ],
  }),
);
