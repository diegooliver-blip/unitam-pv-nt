const folio = await p.correr(page, foto, log, {
  n: 10,
  cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EPR000106NW6-CI" },
  prendas: [
    {
      busqueda: "camisa",
      filtro: /LINEA EJEC|EJEC/i,
      nombre: /CAMISA/i,
      tallas: { "#2": 3, "#4": 3, "#6": 2 },
      lista: "DISTRIBUIDOR",
      bordado: {
        nuevos: ["05", "04"],
        colocar: [
          [0, "Pecho izquierdo"],
          [1, "Manga derecha"],
        ],
      },
    },
    {
      busqueda: "chamarra",
      filtro: /UNION/i,
      nombre: /CHAMARRA/i,
      tallas: { "#1": 2, "#2": 2 },
      lista: "DISTRIBUIDOR",
      bordado: {
        nuevos: [],
        colocar: [
          [0, "Pecho izquierdo"],
          [1, "Espalda"],
        ],
        tamanos: [["Espalda", "Grande"]],
      },
    },
    {
      busqueda: "chaleco",
      nombre: /CHALECO/i,
      tallas: { "#0": 6 },
      bordado: { nuevos: [], colocar: [[1, "Espalda"]], tamanos: [["Espalda", "Mediano"]] },
    },
  ],
});
log("FOLIO", folio);
