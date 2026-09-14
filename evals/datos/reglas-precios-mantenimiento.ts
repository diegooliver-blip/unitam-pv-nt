import {
  ORDEN_VISUAL_PANTALLA,
  ORDEN_COLUMNAS_EXCEL,
  COLUMNAS_EXCEL,
  PRIMERA_FILA_DE_DATOS,
  columnaExcelDe,
  desajusteExcelContraPantalla,
  avisoDeOrdenDeColumnas,
  interpretarPrecio,
  suerteEnElERP,
  leerPegado,
  COLUMNAS_QUE_ESPERA_EL_PEGADO,
  LISTAS_QUE_CAPTURA_EL_PEGADO_DEL_ERP,
  LISTA_QUE_EL_PEGADO_OLVIDA,
  MENSAJE_ERP_SIN_TALLA,
  revisarGuardado,
  revisarCambioDeTipo,
  accionesDePestana,
  NOMBRE_EN_PANTALLA,
  BRECHAS_DECLARADAS,
  type CambioDePrecios,
  type RenglonDeTalla,
} from "@/lib/precios-mantenimiento";

/* Mantenimiento de precios · modulo Precios del ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nUn precio se lee como lo escribe una persona, no como lo escribe una maquina");
const conPesos = interpretarPrecio("$1,234.56");
comprobar("$1,234.56 se entiende", conPesos.ok && conPesos.valor === 1234.56);
const pelon = interpretarPrecio("1234.56");
comprobar("1234.56 se entiende", pelon.ok && pelon.valor === 1234.56);
const conEspacios = interpretarPrecio("  1,234.56  ");
comprobar("  1,234.56  con espacios se entiende", conEspacios.ok && conEspacios.valor === 1234.56);
const soloComa = interpretarPrecio("1,234");
comprobar(
  "1,234 se entiende como mil doscientos treinta y cuatro",
  soloComa.ok && soloComa.valor === 1234,
);
const centavos = interpretarPrecio("267.24");
comprobar("267.24 conserva los centavos", centavos.ok && centavos.valor === 267.24);
const cero = interpretarPrecio("0");
comprobar("0 es un numero valido (otra cosa es que se pueda guardar)", cero.ok && cero.valor === 0);

console.log("\nY lo que no es un precio se rechaza diciendo por que");
const basura = interpretarPrecio("no se, preguntale a Lupita");
comprobar("texto basura se rechaza", !basura.ok);
comprobar("y lo dice con el texto a la vista", !basura.ok && basura.motivo.includes("Lupita"));
const vacio = interpretarPrecio("");
comprobar("vacio se rechaza", !vacio.ok);
comprobar("y dice que falta", !vacio.ok && vacio.motivo.includes("Falta"));
comprobar("solo espacios se rechaza", !interpretarPrecio("   ").ok);
comprobar("nulo se rechaza", !interpretarPrecio(null).ok);
comprobar("negativo se rechaza", !interpretarPrecio("-50.00").ok);
const tresDecimales = interpretarPrecio("267.245");
comprobar("tres decimales se rechaza", !tresDecimales.ok);
comprobar(
  "y explica que un precio llega a centavos",
  !tresDecimales.ok && tresDecimales.motivo.includes("centavos"),
);
comprobar("un SKU pegado en la casilla del precio se rechaza", !interpretarPrecio("BAISMC0C42").ok);

console.log("\nDEFECTO HEREDADO: el pegado del ERP viejo no aguanta ningun precio real");
comprobar("$1,234.56 truena en el ERP", suerteEnElERP("$1,234.56").resultado === "truena");
comprobar("1,234.56 truena en el ERP", suerteEnElERP("1,234.56").resultado === "truena");
comprobar(
  "267.24 tambien truena: el punto decimal",
  suerteEnElERP("267.24").resultado === "truena",
);
const suerte = suerteEnElERP("267.24");
comprobar(
  "y nombra el motivo",
  suerte.resultado === "truena" && suerte.motivo.includes("centavos"),
);
const entero = suerteEnElERP("267");
comprobar("solo el entero pelon pasaba", entero.resultado === "pasa" && entero.entero === 267);
comprobar(
  "lo que el ERP rechazaba, la plataforma nueva si lo lee",
  suerteEnElERP("$1,234.56").resultado === "truena" && interpretarPrecio("$1,234.56").ok,
);

console.log("\nEl orden del Excel NO es el orden de la pantalla: la trampa");
comprobar("son 8 columnas: SKU mas siete listas", COLUMNAS_EXCEL.length === 8);
comprobar("la A es el SKU", COLUMNAS_EXCEL[0]?.contenido === "SKU");
comprobar("y de la B a la H van los siete precios", ORDEN_COLUMNAS_EXCEL.length === 7);
comprobar("la pantalla tambien muestra siete", ORDEN_VISUAL_PANTALLA.length === 7);
comprobar("los datos empiezan en la fila 2", PRIMERA_FILA_DE_DATOS === 2);

comprobar("B es MENUDEO", columnaExcelDe("MENUDEO") === "B");
comprobar("C es MEDIO MAYOREO", columnaExcelDe("MEDIO MAYOREO") === "C");
comprobar("D es MAYOREO", columnaExcelDe("MAYOREO") === "D");
comprobar("E es DISTRIBUIDOR", columnaExcelDe("DISTRIBUIDOR") === "E");
comprobar("F es FL DISTRIBUIDOR", columnaExcelDe("FL DISTRIBUIDOR") === "F");
comprobar("G es PLATINO", columnaExcelDe("PLATINO") === "G");
comprobar("H es PROMOCION", columnaExcelDe("APROMOCION") === "H");

const desajuste = desajusteExcelContraPantalla();
comprobar(
  "los dos ordenes NO coinciden",
  desajuste.length > 0,
  desajuste.map((d) => `pos ${d.posicion}`).join(" "),
);
comprobar("las primeras cinco posiciones si coinciden", !desajuste.some((d) => d.posicion <= 5));
comprobar("el desajuste esta en las dos ultimas", desajuste.length === 2);
comprobar(
  "la pantalla muestra PROMOCION en la 6 y el archivo trae Platino",
  desajuste.some(
    (d) => d.posicion === 6 && d.enPantalla === "APROMOCION" && d.enExcel === "PLATINO",
  ),
);
comprobar(
  "la pantalla muestra PLATINO en la 7 y el archivo trae Promocion",
  desajuste.some(
    (d) => d.posicion === 7 && d.enPantalla === "PLATINO" && d.enExcel === "APROMOCION",
  ),
);
const aviso = avisoDeOrdenDeColumnas();
comprobar("hay aviso escrito para quien carga el archivo", aviso !== "");
comprobar("nombra la columna G", aviso.includes("columna G"));
comprobar("nombra la columna H", aviso.includes("columna H"));
comprobar("y usa el rotulo PROMOCION, no la clave APROMOCION", !aviso.includes("APROMOCION"));
comprobar(
  "PROMOCION es como se rotula en la pantalla",
  NOMBRE_EN_PANTALLA["APROMOCION"] === "PROMOCION",
);

console.log("\nPegado desde portapapeles: PROMOCION no se queda en cero en silencio");
comprobar("el ERP avanza de siete en siete", COLUMNAS_QUE_ESPERA_EL_PEGADO === 7);
comprobar("pero solo capturaba seis precios", LISTAS_QUE_CAPTURA_EL_PEGADO_DEL_ERP.length === 6);
comprobar(
  "la que se le olvidaba es PROMOCION",
  LISTA_QUE_EL_PEGADO_OLVIDA === "APROMOCION" &&
    !LISTAS_QUE_CAPTURA_EL_PEGADO_DEL_ERP.includes("APROMOCION"),
);

const seisColumnas = leerPegado("BAISMC0C42\t267.24\t239.66\t219.83\t210.34\t205.00\t198.50");
const f6 = seisColumnas.filas[0];
comprobar("lee el SKU", f6?.sku === "BAISMC0C42");
comprobar("llena las seis listas que vienen", Object.keys(f6?.precios ?? {}).length === 6);
comprobar("PROMOCION queda declarada SIN DATO", f6?.sinDato.includes("APROMOCION") === true);
comprobar("y NO en cero", f6?.precios["APROMOCION"] === undefined);
comprobar(
  "con aviso a la vista",
  seisColumnas.avisos.some((a) => a.includes("PROMOCION")),
);
comprobar(
  "el aviso dice que esa lista se queda como esta",
  seisColumnas.avisos.some((a) => a.includes("no se guarda en cero")),
);

const sieteColumnas = leerPegado(
  "BAISMC0C42\t267.24\t239.66\t219.83\t210.34\t205.00\t198.50\t180.00",
);
const f7 = sieteColumnas.filas[0];
comprobar("con las siete columnas si llena PROMOCION", f7?.precios["APROMOCION"] === 180);
comprobar("y ya no hay aviso de faltante", sieteColumnas.avisos.length === 0);
comprobar(
  "la septima columna es Promocion y la sexta Platino, como en el archivo",
  f7?.precios["PLATINO"] === 198.5,
);

const conSignos = leerPegado(
  "SECSP25D06\t$1,234.56\t714.66\t662.93\t611.21\t600.00\t590.00\t580.00",
);
comprobar(
  "un precio con signo de pesos se lee bien",
  conSignos.filas[0]?.precios["MENUDEO"] === 1234.56,
);

const conBasura = leerPegado(
  "SECSP25D06\tcomo 700\t714.66\t662.93\t611.21\t600.00\t590.00\t580.00",
);
comprobar("un precio ilegible se reporta", conBasura.filas[0]?.problemas.length === 1);
comprobar(
  "nombrando el SKU y la lista",
  conBasura.filas[0]?.problemas[0]?.includes("SECSP25D06") === true,
);
comprobar("y no se guarda a medias", conBasura.filas[0]?.precios["MENUDEO"] === undefined);

const dos = leerPegado(
  "BAISMC0C42\t267.24\t239.66\t219.83\t210.34\t205.00\t198.50\t180.00\nSECSP25D06\t775.00\t714.66\t662.93\t611.21\t600.00\t590.00\t580.00",
);
comprobar("dos renglones se leen como dos", dos.filas.length === 2);
comprobar("renglones en blanco se ignoran", leerPegado("\n\n   \n").filas.length === 0);
comprobar("pegado vacio no truena", leerPegado("").filas.length === 0);

console.log("\nGuardar: sin talla marcada no se escribe nada");
comprobar(
  "el mensaje del ERP esta registrado",
  MENSAJE_ERP_SIN_TALLA === "Debe marcar por lo menos una talla",
);

const TALLAS: RenglonDeTalla[] = [
  { sku: "BAISMC0C42", talla: "44", marcada: false },
  { sku: "BAISMC0C42", talla: "46", marcada: false },
  { sku: "BAISMC0C42", talla: "48", marcada: false },
];
const BASE: CambioDePrecios = {
  sku: "BAISMC0C42",
  tallas: TALLAS,
  listas: { MENUDEO: { encendida: true, texto: "289.90" } },
  confirmado: true,
};

const sinTalla = revisarGuardado(BASE);
comprobar("sin ninguna talla marcada se bloquea", !sinTalla.puedeGuardar);
comprobar(
  "y se explica que el precio va por talla",
  sinTalla.problemas.some((p) => p.includes("por talla")),
);

const conDos: CambioDePrecios = {
  ...BASE,
  tallas: [
    { sku: "BAISMC0C42", talla: "44", marcada: true },
    { sku: "BAISMC0C42", talla: "46", marcada: false },
    { sku: "BAISMC0C42", talla: "48", marcada: true },
  ],
};
const ok = revisarGuardado(conDos);
comprobar("con dos tallas marcadas se puede guardar", ok.puedeGuardar, ok.problemas.join(" | "));
comprobar("viajan solo las dos marcadas", ok.renglones.length === 2);
comprobar(
  "y viajan con su talla, no con el modelo",
  ok.renglones.map((r) => r.talla).join(",") === "44,48",
);

console.log("\nGuardar: apagar una lista NO es ponerla en cero");
comprobar("solo se escribe MENUDEO", Object.keys(ok.aEscribir).join(",") === "MENUDEO");
comprobar("con su valor", ok.aEscribir["MENUDEO"] === 289.9);
comprobar("las otras seis quedan sin tocar", ok.sinTocar.length === 6);
comprobar("PROMOCION entre ellas", ok.sinTocar.includes("APROMOCION"));

const apagadaConTexto = revisarGuardado({
  ...conDos,
  listas: {
    MENUDEO: { encendida: true, texto: "289.90" },
    MAYOREO: { encendida: false, texto: "219.83" },
  },
});
comprobar(
  "una lista apagada no se escribe aunque tenga precio escrito",
  apagadaConTexto.aEscribir["MAYOREO"] === undefined,
);
comprobar("se declara sin tocar", apagadaConTexto.sinTocar.includes("MAYOREO"));

const prendidaEnCero = revisarGuardado({
  ...conDos,
  listas: {
    MENUDEO: { encendida: true, texto: "289.90" },
    MAYOREO: { encendida: true, texto: "0.00" },
  },
});
comprobar("una lista prendida en 0.00 se bloquea", !prendidaEnCero.puedeGuardar);
comprobar(
  "y se explica la diferencia con apagarla",
  prendidaEnCero.problemas.some((p) => p.includes("apague el interruptor")),
);

const sinNinguna = revisarGuardado({ ...conDos, listas: {} });
comprobar("sin ninguna lista prendida se bloquea", !sinNinguna.puedeGuardar);
comprobar(
  "porque no habria nada que guardar",
  sinNinguna.problemas.some((p) => p.includes("nada que guardar")),
);

const ilegible = revisarGuardado({
  ...conDos,
  listas: { MENUDEO: { encendida: true, texto: "como 290" } },
});
comprobar("una lista prendida con texto ilegible se bloquea", !ilegible.puedeGuardar);
comprobar(
  "nombrando la lista por su rotulo de pantalla",
  ilegible.problemas.some((p) => p.startsWith("MENUDEO:")),
);

console.log("\nGuardar: nada se escribe sin decir que si");
const sinConfirmar = revisarGuardado({ ...conDos, confirmado: false });
comprobar("sin confirmar se bloquea", !sinConfirmar.puedeGuardar);
comprobar(
  "y se pide la confirmacion",
  sinConfirmar.problemas.some((p) => p.includes("confirmar")),
);

console.log("\nCambio de tipo: misma talla marcada, misma confirmacion");
comprobar(
  "sin talla marcada no se cambia el tipo",
  !revisarCambioDeTipo(TALLAS, true).puedeGuardar,
);
comprobar(
  "sin confirmar tampoco",
  !revisarCambioDeTipo([{ sku: "BAISMC0C42", talla: "44", marcada: true }], false).puedeGuardar,
);
const tipoOk = revisarCambioDeTipo([{ sku: "BAISMC0C42", talla: "44", marcada: true }], true);
comprobar("con talla marcada y confirmado si", tipoOk.puedeGuardar);
comprobar("y viaja la talla", tipoOk.renglones[0]?.talla === "44");

console.log("\nCada pestana hace lo suyo, y solo lo suyo");
const porArticulo = accionesDePestana("PRECIOS_POR_ARTICULO");
comprobar("por articulo: guarda", porArticulo.guardar);
comprobar("por articulo: cambia tipo", porArticulo.cambiarTipo);
comprobar("por articulo: NO carga archivo", !porArticulo.cargarArchivo);
comprobar("por articulo: NO exporta", !porArticulo.exportar);

const masiva = accionesDePestana("CARGA_MASIVA");
comprobar("carga masiva: guarda", masiva.guardar);
comprobar("carga masiva: carga archivo", masiva.cargarArchivo);
comprobar("carga masiva: NO cambia tipo", !masiva.cambiarTipo);

const lista = accionesDePestana("LISTA_DE_PRECIOS");
comprobar("lista de precios: solo consulta y exporta", lista.exportar);
comprobar("lista de precios: NO guarda", !lista.guardar);
comprobar("lista de precios: NO carga archivo", !lista.cargarArchivo);
comprobar("lista de precios: NO cambia tipo", !lista.cambiarTipo);

console.log("\nLo que no tenemos, escrito");
comprobar("hay brechas declaradas", BRECHAS_DECLARADAS.length === 3);
comprobar(
  "la marca de talla descontinuada esta declarada",
  BRECHAS_DECLARADAS.some((b) => b.includes("descontinuada")),
);
comprobar(
  "la plantilla de Excel esta declarada",
  BRECHAS_DECLARADAS.some((b) => b.includes("plantilla de Excel")),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
