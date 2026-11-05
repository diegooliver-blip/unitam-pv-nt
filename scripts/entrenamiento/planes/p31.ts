/* 5-nov · gorra con logotipo nuevo: debe nacer en «Bordado dry action» y mandarse. */
log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 31,
    cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EQPRUEBAS" },
    prendas: [
      {
        busqueda: "gorra",
        nombre: /GORRA/i,
        filtro: /GORRA/i,
        tallas: { "#0": 3 },
        bordado: { nuevos: ["demo:starbucks-coffee-logo.gif"], colocar: [[0, "Frente centrado"]] },
      },
    ],
  }),
);
