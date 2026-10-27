const folio = await p.correr(page, foto, log, {
  n: 4,
  cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "QUIPODEPRUEBAS" },
  prendas: [
    {
      busqueda: "filipina",
      filtro: /BASICA/i,
      nombre: /FILIPINA/i,
      tallas: { "#0": 3, "#1": 3, "#2": 2 },
      lista: "MEDIO MAYOREO",
      bordado: {
        nuevos: ["05", "06"],
        colocar: [
          [0, "Pecho izquierdo"],
          [1, "Manga derecha"],
        ],
        tamanos: [["Manga derecha", "Chico"]],
      },
    },
    {
      busqueda: "chaleco",
      nombre: /CHALECO/i,
      tallas: { "#0": 4 },
      bordado: {
        nuevos: ["04"],
        colocar: [
          [0, "Espalda"],
          [1, "Pecho izquierdo"],
        ],
        tamanos: [["Espalda", "Grande"]],
      },
    },
    { busqueda: "polo", filtro: /ROJO/i, nombre: /POLO/i, tallas: { CH: 1, "0M": 1 } },
  ],
  cobro: { pagoTotal: true },
});
log("FOLIO", folio);
