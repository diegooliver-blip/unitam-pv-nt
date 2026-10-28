log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 20,
    cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EPR000106NW6-N" },
    prendas: [
      {
        busqueda: "polo vino",
        filtro: /CAB-VINO/i,
        nombre: /PLAYERA TIPO POLO/i,
        tallas: { "#0": 5, "#2": 5 },
        lista: "DISTRIBUIDOR",
        bordado: {
          nuevos: ["03", "06"],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Manga izquierda"],
          ],
        },
      },
      {
        busqueda: "camisa oxford",
        nombre: /CAMISA/i,
        tallas: { "#1": 3 },
        lista: "DISTRIBUIDOR",
        bordado: { nuevos: [], colocar: [[0, "Pecho izquierdo"]] },
      },
    ],
  }),
);
