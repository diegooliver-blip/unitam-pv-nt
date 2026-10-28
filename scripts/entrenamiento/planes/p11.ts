log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 11,
    cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EPR000106NW6-N" },
    prendas: [
      {
        busqueda: "polo",
        filtro: /NEGRO CH$|CAB NEGRO/i,
        nombre: /PLAYERA TIPO POLO/i,
        tallas: { CH: 20, "0L": 20, XL: 15, "2L": 5 },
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
        busqueda: "gorra",
        nombre: /GORRA/i,
        tallas: { "#0": 20 },
        bordado: {
          nuevos: [],
          colocar: [[0, "Frente centrado"]],
          medidaLibre: { parte: "Frente centrado", ancho: 8 },
        },
      },
    ],
    cobro: { pagoTotal: true },
  }),
);
