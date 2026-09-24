import {
  degradacionDelExpress,
  HORA_DE_CORTE,
  loQueTumbaElExpress,
  MARCA_PROPIEDAD_DE_CLIENTE,
  piezasDeLaCausa,
  remanenteDelTope,
  SKU_DIGITALIZACION,
  sucursalOfreceSuperFast,
  SUCURSALES_CON_SUPER_FAST,
  SUCURSALES_SIN_VETO_PROPIEDAD_DE_CLIENTE,
  TIPOS_DE_BORDADO,
  TIPOS_DE_IMPRESION,
  TOPES_DEL_DIA,
  veredictoSuperFast,
  type PedidoParaSuperFast,
  type PiezaDelPedido,
} from "@/lib/erp/super-fast";

/* Cuándo se cae el express.
 * EditorPedido.cs:3012-3129 · Spu_TopeSF.sql:12 · UscPedidosEdit.cs:303-307, :2755-2771
 * Spu_Pedidos_Ins_Upd.sql:309-312 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const prenda = (extra: Partial<PiezaDelPedido> = {}): PiezaDelPedido => ({
  sku: "PLCSTPCJ6316C",
  esPrenda: true,
  cantidad: 12,
  corteDeManga: false,
  cintas: 0,
  bordados: [{ idTipoLogotipo: 1, idTamano: 2, cantidad: 12 }],
  ...extra,
});

/* El tope se pasa a mano en las pruebas: la lista real está PENDIENTE y no se
 * inventa. Estas pruebas miden la REGLA, no el dato. */
const pedido = (extra: Partial<PedidoParaSuperFast> = {}): PedidoParaSuperFast => ({
  idSucursal: "MATRIZ",
  piezas: [prenda()],
  hora: 10,
  ...extra,
});

console.log("\nLos datos que NO tenemos van vacíos y marcados");
comprobar("los topes diarios están PENDIENTE", TOPES_DEL_DIA.length === 0);
comprobar("las sucursales con express también", SUCURSALES_CON_SUPER_FAST.length === 0);
comprobar(
  "y por eso la sucursal contesta null, no false",
  sucursalOfreceSuperFast("MATRIZ") === null,
);
{
  const v = veredictoSuperFast(pedido());
  comprobar("un pedido limpio no queda tumbado por lo que no se sabe", v.aplica, v.mensajeDelErp);
  comprobar("pero tampoco se puede prometer", !v.sePuedePrometer);
  comprobar("y se dice que es incierto", v.incierto);
  comprobar(
    "las causas sin dato se marcan",
    v.causas.filter((c) => c.sinDatos).length === 2,
    v.causas.map((c) => c.id).join(", "),
  );
}

console.log("\nNo hay veto por familia de prenda · ValidaSuperFast no lee Clasificacion");
{
  const gorra = veredictoSuperFast(pedido({ piezas: [prenda({ sku: "GOCSAJ0A1201U" })] }));
  comprobar("una gorra no tumba el express por ser gorra", gorra.aplica);
  comprobar(
    "y no aparece ninguna causa de familia",
    !gorra.causas.some((c) => c.que.includes("familia")),
  );
}

console.log("\nCorte de manga · EditorPedido.cs:3028-3035");
{
  const v = veredictoSuperFast(pedido({ piezas: [prenda({ corteDeManga: true })] }));
  comprobar("una pieza con corte de manga lo tumba", !v.aplica);
  comprobar(
    "con su causa nombrada",
    v.causas.some((c) => c.id === "corte-de-manga"),
  );
  comprobar(
    "y el mensaje del NT se reconstruye igual",
    v.mensajeDelErp.includes(", Contiene Manga Corta"),
    v.mensajeDelErp,
  );
  const causa = v.causas.find((c) => c.id === "corte-de-manga")!;
  comprobar("la causa dice qué pieza fue", piezasDeLaCausa(causa).length === 1);
  comprobar("y es una causa de piezas, no del pedido", causa.alcance === "piezas");
}

console.log("\nLa pieza señalada se puede identificar de vuelta, no solo leer");
{
  /* Dos partidas del MISMO modelo y color: la etiqueta es idéntica en las dos.
   * Si la pantalla casara por texto, quitaría la que no era. */
  const a = prenda({ descripcion: "CAMISA OXFORD BLANCA", corteDeManga: true });
  const b = prenda({ descripcion: "CAMISA OXFORD BLANCA" });
  const v = veredictoSuperFast(pedido({ piezas: [b, a] }));
  const señaladas = piezasDeLaCausa(v.causas.find((c) => c.id === "corte-de-manga")!);
  comprobar("se señala una sola pieza", señaladas.length === 1);
  comprobar(
    "la etiqueta no alcanza para distinguirlas",
    señaladas[0]!.etiqueta === "CAMISA OXFORD BLANCA",
  );
  comprobar("pero el índice apunta a la segunda, que es la del corte", señaladas[0]!.indice === 1);
  comprobar(
    "y el índice es el del pedido que llegó, no el de un arreglo filtrado",
    pedido({ piezas: [b, a] }).piezas[señaladas[0]!.indice] === a,
  );
  comprobar("el SKU viaja sin normalizar, tal cual llegó", señaladas[0]!.sku === a.sku);
}

console.log("\nCon piezas que no son prenda, el índice sigue apuntando bien");
{
  const concepto = prenda({ esPrenda: false, descripcion: "CARGO DE ENVÍO", bordados: [] });
  const conCintas = prenda({ cintas: 2, descripcion: "PLAYERA CON CINTAS" });
  const v = veredictoSuperFast(pedido({ piezas: [concepto, conCintas] }));
  const señaladas = piezasDeLaCausa(v.causas.find((c) => c.id === "cintas")!);
  comprobar("la causa de cintas señala la prenda, no el concepto", señaladas.length === 1);
  comprobar("y su índice es el del pedido completo", señaladas[0]!.indice === 1);
  comprobar("con su etiqueta para pantalla", señaladas[0]!.etiqueta === "PLAYERA CON CINTAS");
}

console.log("\nLas causas del pedido entero lo dicen en el tipo, sin campo vacío");
{
  const v = veredictoSuperFast(pedido({ prendasDaniadas: true, hora: 18 }));
  const delPedido = ["prendas-danadas", "sucursal-sin-super-fast", "paso-la-hora-de-corte"];
  comprobar(
    "prendas dañadas, sucursal y hora son del pedido",
    v.causas.filter((c) => delPedido.includes(c.id)).every((c) => c.alcance === "pedido"),
    v.causas.map((c) => `${c.id}:${c.alcance}`).join(", "),
  );
  comprobar(
    "y piezasDeLaCausa contesta vacío sin obligar a adivinar",
    v.causas.filter((c) => c.alcance === "pedido").every((c) => piezasDeLaCausa(c).length === 0),
  );
  comprobar(
    "ninguna causa de piezas viene vacía: si señala, señala algo",
    v.causas.every((c) => c.alcance === "pedido" || c.piezas.length > 0),
  );
}

console.log("\nPropiedad de cliente, con su excepción por sucursal · :3037-3047");
comprobar("la marca es PROPCLI", MARCA_PROPIEDAD_DE_CLIENTE === "PROPCLI");
comprobar(
  "las exentas son EJERCITO, RENO y NORTE",
  SUCURSALES_SIN_VETO_PROPIEDAD_DE_CLIENTE.join(",") === "EJERCITO,RENO,NORTE",
);
{
  const conProp = [prenda({ sku: "FOTOBOPROPCLI" })];
  const matriz = veredictoSuperFast(pedido({ piezas: conProp }));
  comprobar("en MATRIZ la prenda del cliente lo tumba", !matriz.aplica);
  comprobar(
    "y el NT lo escribe así",
    matriz.mensajeDelErp.includes(", Contiene Propiedad de Cliente"),
  );
  for (const suc of SUCURSALES_SIN_VETO_PROPIEDAD_DE_CLIENTE) {
    const v = veredictoSuperFast(pedido({ idSucursal: suc, piezas: conProp }));
    comprobar(`en ${suc} no lo tumba`, v.aplica);
  }
  const minusculas = veredictoSuperFast(pedido({ idSucursal: "reno", piezas: conProp }));
  comprobar("la excepción no depende de cómo se escriba la sucursal", minusculas.aplica);
}

console.log("\nCintas y bordado sin tamaño · :3067-3086");
{
  const cintas = veredictoSuperFast(pedido({ piezas: [prenda({ cintas: 3 })] }));
  comprobar(
    "las cintas lo tumban",
    !cintas.aplica && cintas.mensajeDelErp.includes(", Contiene Cintas"),
  );
  const cero = veredictoSuperFast(pedido({ piezas: [prenda({ cintas: 0 })] }));
  comprobar("cero cintas no", cero.aplica);
  const tamano = veredictoSuperFast(
    pedido({ piezas: [prenda({ bordados: [{ idTipoLogotipo: 1, idTamano: 0, cantidad: 4 }] })] }),
  );
  comprobar(
    "un bordado con IdTamano 0 lo tumba",
    !tamano.aplica && tamano.mensajeDelErp.includes("Tamaño no Permitido"),
  );
}

console.log("\nLos dos topes diarios · :3088-3100");
comprobar("bordados son los tipos 1, 2, 5 y 7", TIPOS_DE_BORDADO.join(",") === "1,2,5,7");
comprobar("impresiones y viniles son 3 y 8", TIPOS_DE_IMPRESION.join(",") === "3,8");
{
  const cabe = remanenteDelTope({ tipo: "bordados", hora: 10, tope: 500, acumulado: 100 });
  comprobar("como lo pregunta el pedido, el remanente es el tope entero", cabe.remanente === 500);
  const real = remanenteDelTope({
    tipo: "bordados",
    hora: 10,
    tope: 500,
    acumulado: 100,
    semantica: "remanente-real-del-dia",
  });
  comprobar("el remanente real sí descuenta lo acumulado", real.remanente === 400);
  const tarde = remanenteDelTope({
    tipo: "bordados",
    hora: 17,
    tope: 500,
    acumulado: 0,
    semantica: "remanente-real-del-dia",
  });
  comprobar(`después de las ${HORA_DE_CORTE}:00 el remanente real es 0`, tarde.remanente === 0);
  const pedidoTarde = remanenteDelTope({ tipo: "bordados", hora: 17, tope: 500 });
  comprobar(
    "pero el pedido no lo mira: LEN(@Tipo)=2 ignora la hora",
    pedidoTarde.remanente === 500 && !pedidoTarde.pasoLaHoraDeCorte,
  );
  const sinDato = remanenteDelTope({ tipo: "bordados", hora: 10 });
  comprobar(
    "sin la exportación de pvTopeSF no se inventa un tope",
    sinDato.remanente === null && sinDato.sinDatos,
  );
}
{
  const v = veredictoSuperFast(pedido({ hora: 18 }));
  comprobar(
    "pasada la hora de corte se advierte",
    v.causas.some((c) => c.id === "paso-la-hora-de-corte"),
  );
  comprobar("pero no se tumba el express, porque el NT tampoco lo tumba", v.aplica);
  comprobar(
    "y la advertencia no sale en la lista de lo que hay que quitar",
    !loQueTumbaElExpress(pedido({ hora: 18 })).some((c) => c.id === "paso-la-hora-de-corte"),
  );
}

console.log("\nLa condición de entrada y la excepción de digitalización · :3019-3022, :3103");
{
  const sinBordado = veredictoSuperFast(pedido({ piezas: [prenda({ bordados: [] })] }));
  comprobar(
    "«no hay bordado que entre» es del pedido, no de una pieza",
    sinBordado.causas.find((c) => c.id === "sin-bordado-apto")!.alcance === "pedido",
  );
  comprobar("sin un solo bordado apto no hay express", !sinBordado.aplica);
  comprobar(
    "con su causa propia",
    sinBordado.causas.some((c) => c.id === "sin-bordado-apto"),
  );
  const digi = veredictoSuperFast(
    pedido({ piezas: [prenda({ sku: `${SKU_DIGITALIZACION}001`, bordados: [] })] }),
  );
  comprobar(
    "un pedido de pura digitalización pasa siempre",
    digi.aplica && digi.soloDigitalizacion,
  );
  comprobar("y se puede prometer sin más datos", digi.sePuedePrometer);
  const digiConOtra = veredictoSuperFast(
    pedido({ piezas: [prenda({ sku: `${SKU_DIGITALIZACION}001`, bordados: [] }), prenda()] }),
  );
  comprobar("pero con otra partida ya no es pura digitalización", !digiConOtra.soloDigitalizacion);
}

console.log("\nPrendas dañadas + express no se puede ni guardar · Spu_Pedidos_Ins_Upd.sql:309-312");
{
  const v = veredictoSuperFast(pedido({ prendasDaniadas: true }));
  comprobar("bloquea el guardado", v.bloqueaGuardado);
  comprobar("y tumba el express", !v.aplica);
}

console.log("\nLa degradación se avisa ANTES · UscPedidosEdit.cs:2755-2771");
{
  const antes = pedido();
  const despues = pedido({ piezas: [prenda({ corteDeManga: true })] });
  const d = degradacionDelExpress(antes, despues);
  comprobar("marcar el corte degrada el pedido", d.degrada);
  comprobar(
    "y se dice qué causa es nueva",
    d.causasNuevas.some((c) => c.id === "corte-de-manga"),
  );
  comprobar("el aviso habla de la recotización", d.aviso.includes("tarifa normal"), d.aviso);
  const sinCambio = degradacionDelExpress(antes, pedido());
  comprobar("un cambio que no afecta no avisa nada", !sinCambio.degrada);
  const yaCaido = degradacionDelExpress(despues, despues);
  comprobar("lo que ya estaba caído no se vuelve a anunciar", !yaCaido.degrada);
}

console.log(fallas === 0 ? "\nSuper Fast: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
