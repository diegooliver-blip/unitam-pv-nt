log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 19,
    cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "QUIPODEPRUEBAS" },
    prendas: [
      {
        busqueda: "blusa",
        nombre: /BLUSA/i,
        tallas: { "#0": 2, "#2": 2, "#7": 1 },
        lista: "DISTRIBUIDOR",
        bordado: {
          nuevos: ["06", "05", "02"],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Manga izquierda"],
            [2, "Espalda"],
          ],
          tamanos: [["Espalda", "Mediano"]],
        },
      },
      {
        busqueda: "camisa",
        filtro: /OXFORD/i,
        nombre: /CAMISA/i,
        tallas: { "#1": 2 },
        lista: "DISTRIBUIDOR",
        bordado: {
          nuevos: [],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Manga derecha"],
          ],
        },
      },
    ],
    cobro: {
      factura: { regimen: "601 · General de Ley Personas Morales", uso: "G03 · Gastos en general" },
    },
  }),
);
