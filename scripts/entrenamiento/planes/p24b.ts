const plan = {
  n: 24,
  cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EQPRUEBAS" },
  prendas: [],
  navegar: true,
};
await p.bordar(
  page,
  { nuevos: [], colocar: [[0, "Frente centrado"]] },
  true,
  foto,
  log,
  "p24-04-gorra",
);
log("FOLIO", await p.cerrar(page, foto, log, plan));
