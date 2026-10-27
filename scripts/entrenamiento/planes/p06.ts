const folio = await p.correr(page, foto, log, {
  n: 6,
  cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EPR000106NW6-1" },
  prendas: [
    {
      busqueda: "camisa",
      filtro: /OXFORD/i,
      nombre: /CAMISA/i,
      tallas: { "#1": 3, "#3": 3, "#9": 1 },
      lista: "DISTRIBUIDOR",
      bordado: {
        nuevos: ["06", "02"],
        colocar: [
          [0, "Pecho izquierdo"],
          [1, "Espalda"],
        ],
        tamanos: [["Espalda", "Mediano"]],
      },
    },
    {
      busqueda: "blusa",
      nombre: /BLUSA/i,
      tallas: { "#1": 2, "#2": 2 },
      bordado: { nuevos: [], colocar: [[0, "Pecho derecho"]] },
    },
    {
      busqueda: "gorra",
      nombre: /GORRA/i,
      tallas: { "#0": 5 },
      bordado: {
        nuevos: ["05"],
        colocar: [[0, "Frente centrado"]],
        medidaLibre: { parte: "Frente centrado", ancho: 9 },
      },
    },
  ],
  cobro: { pagoTotal: true },
});
log("FOLIO", folio);
