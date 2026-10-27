/* Continuación del pedido 3 desde el overol (la tira cambió de orden al adoptar el 1.º). */
await h.colocar(page, 1, "Espalda");
await p.bordar(
  page,
  {
    nuevos: [],
    colocar: [],
    tamanos: [["Espalda", "Mediano"]],
    medidaLibre: { parte: "Pecho izquierdo", ancho: 9 },
  },
  true,
  foto,
  log,
  "p03-04-overol",
);
log(
  "FOLIO",
  await p.cerrar(page, foto, log, { n: 3, cliente: { busqueda: "", clave: "" }, prendas: [] }),
);
