log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 27,
    cliente: { busqueda: "", clave: "" },
    nuevo: { nombre: "PRUEBA PLATAFORMA ALTA 2810 A", telefono: "8331112810" },
    navegar: true,
    prendas: [
      {
        busqueda: "playera",
        filtro: /PLAYERA TIPO POLO/i,
        nombre: /PLAYERA TIPO POLO/i,
        tallas: { "#2": 3 },
        bordado: {
          nuevos: ["demo:logo nasa - copia.jpg"],
          colocar: [[0, "Pecho izquierdo"]],
        },
      },
    ],
  }),
);
