const folio = await p.correr(page, foto, log, {
  n: 9,
  cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EQPRUEBAS" },
  prendas: [
    {
      busqueda: "bata",
      filtro: /3\/4/i,
      nombre: /BATA/i,
      tallas: { "#1": 2, "#3": 3 },
      lista: "MEDIO MAYOREO",
      bordado: {
        nuevos: ["03", "06", "01"],
        colocar: [
          [0, "Pecho izquierdo"],
          [1, "Pecho derecho"],
          [2, "Espalda"],
        ],
        tamanos: [
          ["Espalda", "Grande"],
          ["Pecho derecho", "Chico"],
        ],
      },
    },
    {
      busqueda: "filipina",
      filtro: /ULTRA/i,
      nombre: /FILIPINA/i,
      tallas: { "#0": 2, "#1": 2 },
      bordado: {
        nuevos: [],
        colocar: [
          [0, "Pecho izquierdo"],
          [2, "Manga izquierda"],
        ],
      },
    },
  ],
  cobro: { pagoTotal: true },
});
log("FOLIO", folio);
