log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 16,
    cliente: { busqueda: "CLIENTE PRUEBA PLATAFORMA", clave: "CLIENPRUEBPLATA" },
    prendas: [
      {
        busqueda: "rosa",
        filtro: /DAMA-ROSA/i,
        nombre: /PLAYERA TIPO POLO/i,
        tallas: { "#0": 3, "#1": 3 },
        bordado: {
          nuevos: ["02", "04"],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Espalda"],
          ],
          tamanos: [["Espalda", "Mediano"]],
          fast: true,
        },
      },
    ],
  }),
);
