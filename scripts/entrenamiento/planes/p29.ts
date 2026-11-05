/* 5-nov · polo con UN logotipo nuevo en pecho izquierdo y el mismo en espalda a
 * otro tamaño → 2 digitalizaciones. */
log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 29,
    cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EQPRUEBAS" },
    prendas: [
      {
        busqueda: "polo",
        nombre: /PLAYERA TIPO POLO/i,
        filtro: /PLAYERA TIPO POLO/i,
        tallas: { "#1": 2 },
        bordado: {
          nuevos: ["demo:bimbo_logo.jpg"],
          colocar: [
            [0, "Pecho izquierdo"],
            [0, "Espalda"],
          ],
          tamanos: [
            ["Pecho izquierdo", "Chico"],
            ["Espalda", "Grande"],
          ],
        },
      },
    ],
  }),
);
