log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 15,
    cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EQPRUEBAS" },
    prendas: [
      {
        busqueda: "vino",
        filtro: /CAB-VINO/i,
        nombre: /PLAYERA TIPO POLO/i,
        tallas: { "#0": 4, "#1": 4 },
        bordado: {
          nuevos: ["07", "05"],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Manga derecha"],
          ],
          fast: true,
          nota: "Centrar 1 cm abajo de la costura del hombro; hilos como la muestra",
        },
      },
      { busqueda: "camisa", filtro: /GAB LIGERA/i, nombre: /CAMISA/i, tallas: { "#2": 2 } },
      { busqueda: "filipina", filtro: /BASICA/i, nombre: /FILIPINA/i, tallas: { "#1": 2 } },
    ],
    aplicarATodas: true,
  }),
);
