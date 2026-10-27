const folio = await p.correr(page, foto, log, {
  n: 7,
  cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EPR000106NW6" },
  prendas: [
    {
      busqueda: "camisa",
      filtro: /MEZCLILLA/i,
      nombre: /CAMISA/i,
      tallas: { "36": 2, "38": 2, "52": 1 },
      bordado: {
        existente: "XI65",
        nuevos: ["04"],
        colocar: [
          [0, "Pecho izquierdo"],
          [1, "Espalda"],
        ],
        tamanos: [["Espalda", "Grande"]],
      },
    },
    {
      busqueda: "polo",
      filtro: /GRIS/i,
      nombre: /POLO/i,
      tallas: { CH: 3, XL: 3, "2L": 2 },
      bordado: {
        nuevos: ["01"],
        colocar: [
          [0, "Pecho derecho"],
          [2, "Espalda"],
        ],
        tamanos: [["Espalda", "Grande"]],
      },
    },
  ],
  cobro: {
    factura: { regimen: "601 · General de Ley Personas Morales", uso: "G03 · Gastos en general" },
  },
});
log("FOLIO", folio);
