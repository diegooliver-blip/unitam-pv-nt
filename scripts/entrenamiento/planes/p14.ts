log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 14,
    cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "QUIPODEPRUEBAS" },
    prendas: [
      {
        busqueda: "polo",
        filtro: /DAMA/i,
        nombre: /POLO/i,
        tallas: { "#0": 3, "#1": 3, "#2": 3 },
        lista: "MEDIO MAYOREO",
        bordado: {
          nuevos: ["01", "02"],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Espalda"],
          ],
          tamanos: [["Espalda", "Grande"]],
        },
      },
      {
        busqueda: "bata",
        filtro: /CORTA/i,
        nombre: /BATA/i,
        tallas: { "#0": 2, "#2": 2 },
        bordado: { nuevos: [], colocar: [[0, "Pecho izquierdo"]] },
      },
    ],
    cobro: {
      factura: { regimen: "601 · General de Ley Personas Morales", uso: "G03 · Gastos en general" },
    },
  }),
);
