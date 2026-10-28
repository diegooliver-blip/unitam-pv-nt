log(
  "FOLIO",
  await p.correr(page, foto, log, {
    n: 25,
    cliente: { busqueda: "EQUIPO DE PRUEBAS", clave: "EPR000106NW6-N" },
    navegar: true,
    prendas: [
      {
        busqueda: "camisa oxford",
        nombre: /CAMISA/i,
        tallas: { "#1": 2, "#3": 2 },
        lista: "DISTRIBUIDOR",
        bordado: {
          nuevos: ["demo:Kentucky-Fried-Chicken.jpg", "demo:New-Balance-Logo.png"],
          colocar: [
            [0, "Pecho izquierdo"],
            [1, "Espalda"],
          ],
          tamanos: [["Espalda", "Grande"]],
        },
      },
      {
        busqueda: "filipina",
        nombre: /FILIPINA/i,
        tallas: { "#1": 3 },
        lista: "DISTRIBUIDOR",
        bordado: { nuevos: [], colocar: [[0, "Pecho izquierdo"]] },
      },
    ],
  }),
);
