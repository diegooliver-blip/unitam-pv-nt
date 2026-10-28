log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 24,
    cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EQPRUEBAS" },
    navegar: true,
    prendas: [
      {
        busqueda: "polo",
        nombre: /PLAYERA TIPO POLO/i,
        filtro: /PLAYERA TIPO POLO/i,
        tallas: { "#1": 3, "#2": 2 },
        bordado: {
          nuevos: ["demo:bimbo_logo.jpg", "demo:starbucks-coffee-logo.gif"],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Manga derecha"],
          ],
        },
      },
      {
        busqueda: "gorra",
        nombre: /GORRA/i,
        tallas: { "#0": 4 },
        bordado: { nuevos: [], colocar: [[0, "Frente centrado"]] },
      },
    ],
  }),
);
