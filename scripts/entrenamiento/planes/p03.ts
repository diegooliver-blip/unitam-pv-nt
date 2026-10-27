const folio = await p.correr(page, foto, log, {
  n: 3,
  cliente: { busqueda: "CLIENTE PRUEBA PLATAFORMA", clave: "CLIENPRUEBPLATA" },
  prendas: [
    {
      busqueda: "sudadera",
      nombre: /SUDADERA/i,
      tallas: { "#1": 4, "#2": 4, "#4": 2 },
      bordado: {
        nuevos: ["07", "01"],
        colocar: [
          [0, "Espalda"],
          [1, "Pecho izquierdo"],
        ],
        tamanos: [
          ["Espalda", "Grande"],
          ["Pecho izquierdo", "Chico"],
        ],
      },
    },
    {
      busqueda: "overol",
      nombre: /OVEROL/i,
      tallas: { "#2": 2, "#3": 1 },
      bordado: {
        nuevos: [],
        colocar: [
          [1, "Pecho izquierdo"],
          [0, "Espalda"],
        ],
        tamanos: [["Espalda", "Mediano"]],
        medidaLibre: { parte: "Pecho izquierdo", ancho: 9 },
      },
    },
  ],
});
log("FOLIO", folio);
