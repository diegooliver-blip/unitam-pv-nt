log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 17,
    cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EPR000106NW6-1" },
    prendas: [
      {
        busqueda: "overol",
        filtro: /S\/CINT/i,
        nombre: /OVEROL/i,
        tallas: { "#2": 4 },
        lista: "DISTRIBUIDOR",
        bordado: {
          nuevos: ["01", "06", "03"],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Pecho derecho"],
            [2, "Espalda"],
          ],
          tamanos: [["Espalda", "Grande"]],
        },
      },
      {
        busqueda: "gorra",
        nombre: /GORRA/i,
        tallas: { "#0": 4 },
        bordado: {
          nuevos: [],
          colocar: [[1, "Frente centrado"]],
          medidaLibre: { parte: "Frente centrado", ancho: 10 },
        },
      },
    ],
    cobro: { pagoTotal: true },
  }),
);
