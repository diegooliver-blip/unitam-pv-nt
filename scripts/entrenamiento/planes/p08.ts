const folio = await p.correr(page, foto, log, {
  n: 8,
  cliente: { busqueda: "PUBLICO EN GENERAL", clave: "OBRE409628" },
  prendas: [
    {
      busqueda: "camisa",
      filtro: /OXFORD/i,
      nombre: /CAMISA/i,
      tallas: { "#0": 2, "#2": 2 },
      bordado: {
        nuevos: ["02", "07"],
        colocar: [
          [0, "Pecho izquierdo"],
          [1, "Espalda"],
        ],
        tamanos: [["Espalda", "Mediano"]],
      },
    },
    {
      busqueda: "polo",
      filtro: /AZUL REY/i,
      nombre: /POLO/i,
      tallas: { CH: 4, "0M": 4, "0L": 2 },
      bordado: {
        nuevos: [],
        colocar: [
          [0, "Pecho izquierdo"],
          [1, "Manga izquierda"],
        ],
      },
    },
  ],
});
log("FOLIO", folio);
