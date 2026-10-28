log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 26,
    cliente: { busqueda: "CLIENTE PRUEBA PLATAFORMA", clave: "CLIENPRUEBPLATA" },
    navegar: true,
    prendas: [
      {
        busqueda: "playera",
        filtro: /PLAYERA/i,
        nombre: /PLAYERA TIPO POLO/i,
        tallas: { "#1": 4, "#2": 4 },
        bordado: {
          nuevos: ["demo:NIVEA-logo - copia.png", "demo:cocalogo.png"],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Manga izquierda"],
          ],
        },
      },
      {
        busqueda: "blusa",
        filtro: /BLUSA/i,
        nombre: /BLUSA/i,
        tallas: { "#1": 2 },
      },
    ],
  }),
);
