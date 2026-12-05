import { PRENDAS } from "@/lib/catalogo-oficial";
import {
  aceptaMangaCortaPorClase,
  ARREGLO_INTERNO,
  bordadosEnZonaDeCorte,
  CLASES_QUE_ACEPTAN_CORTE,
  CLASES_SIN_CORTE,
  permiteMC,
  puedeCortarLaManga,
  REGIONES_QUE_TOCA_EL_CORTE,
  revisarAntesDeCortar,
  SKUS_SIN_CORTE,
  TEXTO_LINEA_DE_ORO,
  TIPOS_PRENDA_SIN_CORTE,
  type PrendaParaCortar,
} from "@/lib/erp/corte-de-manga";
import { esMangaLarga, ofreceRecorteDeManga } from "@/lib/manga-de-la-prenda";
import {
  AVISO_CORTE_EN_POSICION,
  avisoDeCorteDeManga,
  posicionEnZonaDeCorte,
  tallasConCorteEnConflicto,
} from "@/lib/manga-del-renglon";
import { POSICIONES_PREVIA } from "@/lib/bordado";
import { ELECCION_INICIAL, type Eleccion, type Partida, type RenglonTalla } from "@/lib/calculo";

/* Corte de manga.
 * spu_Productos_Pedidos_Grd.sql:24-30 · PedidoItem.cs:618-624
 * EditorPedido.cs:1500-1512, :2112-2130 · spu_RegionesPrendaPosic_Sel.sql:49-52 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const del = (sku: string): PrendaParaCortar => {
  /* PRE-01 (2026-12-04): ya no hay tarjetas de modelo (10); una clave de 10
   * se resuelve al primer artículo de ese modelo. */
  const p = PRENDAS.find((x) => x.sku === sku) ?? PRENDAS.find((x) => x.sku.startsWith(sku))!;
  return { sku: p.sku, clase: p.clase, descripcion: p.descripcion };
};

console.log("\nPermiteMC es un CASE, no una columna · spu_Productos_Pedidos_Grd.sql:24-30");
{
  const oro = del("BLVSML0F4301D");
  comprobar("la blusa línea de oro real del catálogo da 2", permiteMC(oro) === 2, oro.descripcion);
  const v = puedeCortarLaManga(oro);
  comprobar("se puede cortar, pero pide confirmación", v.sePuedeCortar && v.pideConfirmacion);
  comprobar("y el motivo es el texto literal del NT", v.motivo === TEXTO_LINEA_DE_ORO);
  comprobar("que sigue diciendo lo que decía", TEXTO_LINEA_DE_ORO.includes("no quedan bien"));
}
comprobar(
  "el ELSE es 1: lo que no está prohibido se permite",
  permiteMC({ sku: "CACSMC0A2203C", clase: "PT_CAMISA", descripcion: "CAMISA CASUAL MC" }) === 1,
);
comprobar(
  "Fort Lauderdale en camisa da 0",
  permiteMC({
    sku: "CAXXXX0A0001C",
    clase: "PT_CAMISA",
    descripcion: "CAMISA FORT LAUDERDALE ML",
  }) === 0,
);
comprobar(
  "la filipina de restaurante da 0",
  permiteMC({ sku: "REXXXX0A0001U", clase: "PT_RESTAUR", descripcion: "FILIPINA CHEF ML" }) === 0,
);
comprobar("una playera da 0 por su clase", permiteMC(del("PLCSTPCJ6316C")) === 0);
comprobar("las nueve clases excluidas siguen siendo nueve", CLASES_SIN_CORTE.length === 9);
{
  comprobar("los cuatro SKU excluidos a mano son cuatro", SKUS_SIN_CORTE.length === 4);
  for (const sku of SKUS_SIN_CORTE) {
    comprobar(
      `${sku} da 0 aunque su clase lo permitiría`,
      permiteMC({ sku, clase: "PT_BATA", descripcion: "BATA CUALQUIERA" }) === 0,
    );
  }
  comprobar(
    "la granularidad es el SKU de 13, no la talla",
    permiteMC({ sku: "BAHSDD0I6502D0M", clase: "PT_BATA", descripcion: "BATA" }) === 0,
  );
}
comprobar(
  "los tipos de prenda excluidos son 98 y 99",
  TIPOS_PRENDA_SIN_CORTE.join(",") === "98,99",
);
comprobar(
  "un Id_TipoPrenda 98 da 0",
  permiteMC({
    sku: "CACSMC0A2203C",
    clase: "PT_CAMISA",
    descripcion: "CAMISA",
    idTipoPrenda: 98,
  }) === 0,
);
comprobar(
  "el orden del CASE importa: la línea de oro gana antes de llegar al resto",
  permiteMC({ sku: SKUS_SIN_CORTE[0]!, clase: "PT_BLUSA", descripcion: "BLUSA LINEA DE ORO" }) ===
    2,
);
comprobar(
  "la descripción con sufijo de color se recorta como en el SQL",
  permiteMC({
    sku: "BLXXXX0A0001D",
    clase: "PT_BLUSA",
    descripcion: "BLUSA DE VESTIR LINEA DE ORO 02D",
    descripcionSinColor: false,
  }) === 2,
);

console.log("\nY hay un segundo filtro, más restrictivo · PedidoItem.cs:618-624");
comprobar("son seis clases", CLASES_QUE_ACEPTAN_CORTE.length === 6);
comprobar("una camisa acepta", aceptaMangaCortaPorClase("PT_CAMISA"));
comprobar("con espacios y minúsculas también", aceptaMangaCortaPorClase(" pt_bata "));
{
  const bermuda = del("BECSBL0A19");
  comprobar("la bermuda no está en ninguna exclusión del CASE", permiteMC(bermuda) === 1);
  const v = puedeCortarLaManga(bermuda);
  comprobar("y aun así no se le corta la manga", !v.sePuedeCortar);
  comprobar("porque su clase no está entre las seis", !v.aceptaPorClase);
  comprobar("el motivo se dice en mostrador", !v.motivo.includes("PT_"), v.motivo);
}
{
  const v = puedeCortarLaManga({ sku: "CACSMC0A2203C", clase: "PT_CAMISA", descripcion: "CAMISA" });
  comprobar("una camisa normal sí", v.sePuedeCortar && !v.pideConfirmacion);
  comprobar("pero falta el Id_TipoPrenda, y se declara", v.incierto);
  const conDato = puedeCortarLaManga({
    sku: "CACSMC0A2203C",
    clase: "PT_CAMISA",
    descripcion: "CAMISA",
    idTipoPrenda: 1,
  });
  comprobar("con el dato ya no es incierto", !conDato.incierto);
  const prohibida = puedeCortarLaManga(del("PLCSTPCJ6316C"));
  comprobar("un 0 no deja nada incierto que preguntar", !prohibida.incierto);
}

console.log("\nNo se le cobra al cliente");
comprobar(
  "el arreglo interno es MC / BASTILLA DE MANGA",
  ARREGLO_INTERNO.clave === "MC" && ARREGLO_INTERNO.nombre === "BASTILLA DE MANGA",
);
comprobar(
  "el veredicto no trae precio ni importe de ninguna clase",
  !Object.keys(puedeCortarLaManga(del("BLVSML0F4301D"))).some((k) =>
    /precio|importe|costo/i.test(k),
  ),
);

console.log("\nEl hueco: bordar una manga que se va a cortar · EditorPedido.cs:2112-2130");
comprobar("el corte toca manga y puño", REGIONES_QUE_TOCA_EL_CORTE.join(",") === "manga,puno");
{
  /* Descripciones reales del catálogo de posiciones del ERP. */
  const manga = {
    clavePosicion: "08014C",
    descripcionPosicion: "BORDAR LOGOTIPO MANGA DERECHA A 2CM DE COSTURA DE BASTILLA",
  };
  const espalda = {
    clavePosicion: "080198",
    descripcionPosicion: "BORDAR LOGOTIPO CENTRADO EN ESPALDA A 9 CM. DEL CUELLO",
  };
  const pecho = {
    clavePosicion: "0801BX",
    descripcionPosicion: "BORDAR LOGOTIPO EN PECHO CENTRADO A 3 CM DE LA PLAQUETA",
  };
  const puno = {
    clavePosicion: "0801ZZ",
    descripcionPosicion: "CONTORNO DE LA MANGA SOBRE EL ELASTICO",
  };

  const sinCorte = bordadosEnZonaDeCorte([manga, espalda], false);
  comprobar(
    "sin corte marcado no se asusta a nadie",
    !sinCorte.hayConflicto && sinCorte.aviso === "",
  );

  const r = bordadosEnZonaDeCorte([manga, espalda, pecho, puno], true);
  comprobar("con corte, la manga y el puño quedan en conflicto", r.conflictos.length === 2);
  comprobar("y la espalda y el pecho quedan a salvo", r.aSalvo.length === 2);
  comprobar(
    "la región sale de regiones-de-bordado, no de otra clasificación",
    r.conflictos
      .map((c) => c.region)
      .sort()
      .join(",") === "manga,puno",
  );
  comprobar("el aviso nombra las posiciones", r.aviso.includes("MANGA DERECHA"), r.aviso);
  comprobar(
    "cada conflicto trae el índice con el que se actúa",
    r.conflictos.map((c) => c.indice).join(",") === "0,3",
    r.conflictos.map((c) => c.indice).join(","),
  );
  comprobar(
    "y el bordado es el MISMO objeto que llegó, no una copia",
    r.conflictos[0]!.bordado === manga && r.conflictos[1]!.bordado === puno,
  );
  comprobar(
    "los que quedan a salvo también se pueden devolver",
    r.aSalvo.map((b) => b.indice).join(",") === "1,2" &&
      r.aSalvo[0]!.bordado === espalda &&
      r.aSalvo[1]!.bordado === pecho,
  );
  comprobar("y ofrece la salida", r.aviso.includes("Muévelos"));
  comprobar(
    "cada conflicto explica qué se pierde",
    r.conflictos.every((c) => c.aviso.includes("se pierde")),
  );

  /* Dos logotipos en la MISMA posición: misma clave y misma descripción. Es el
   * caso que rompe casar por texto, y el que obliga a llevar índice. */
  const mangaLogoA = { ...manga, idLogotipo: "L-001" };
  const mangaLogoB = { ...manga, idLogotipo: "L-002" };
  const repetidos = bordadosEnZonaDeCorte([mangaLogoA, mangaLogoB], true);
  comprobar(
    "dos bordados en la misma posición son dos conflictos",
    repetidos.conflictos.length === 2,
  );
  comprobar(
    "y se distinguen por índice, no por descripción",
    repetidos.conflictos[0]!.indice === 0 && repetidos.conflictos[1]!.indice === 1,
  );
  comprobar(
    "la etiqueta suma el logotipo cuando se sabe cuál es",
    repetidos.conflictos[0]!.etiqueta.endsWith("L-001") &&
      repetidos.conflictos[1]!.etiqueta.endsWith("L-002"),
    repetidos.conflictos[0]!.etiqueta,
  );

  const soloSanos = bordadosEnZonaDeCorte([espalda, pecho], true);
  comprobar("un bordado que no toca la manga no estorba el corte", !soloSanos.hayConflicto);
  comprobar("revisarAntesDeCortar contesta lo mismo", revisarAntesDeCortar([manga]).hayConflicto);
  comprobar("sin bordados no hay nada que revisar", !bordadosEnZonaDeCorte([], true).hayConflicto);
  comprobar(
    "sin corte marcado, los bordados salen igual de señalados",
    bordadosEnZonaDeCorte([manga, espalda], false)
      .aSalvo.map((b) => b.indice)
      .join(",") === "0,1",
  );
}

/* LA FICHA DEL PASO 2 · dónde sale «Recortar a corta» (manga-de-la-prenda.ts).
 * Reportado: la opción salía en playeras (que el NT prohíbe) y faltaba en las
 * camisas ML, porque solo se miraba el campo `manga`. */
{
  const largas = PRENDAS.filter(esMangaLarga);
  const ofrecidas = PRENDAS.filter(ofreceRecorteDeManga);
  comprobar(
    "ninguna playera ofrece recorte (spu_Productos_Pedidos_Grd.sql:27)",
    !ofrecidas.some((p) => p.clase.trim().toUpperCase() === "PT_PLAYERA"),
  );
  comprobar(
    "toda prenda que ofrece recorte pasa el CASE y el filtro por clase",
    ofrecidas.every((p) => puedeCortarLaManga(p).sePuedeCortar),
  );
  comprobar(
    "la manga larga escrita solo en la descripción (ML) también cuenta",
    largas.some((p) => p.manga === "" && p.descripcion.split(" ").includes("ML")),
  );
  comprobar(
    "una camisa ML de catálogo ofrece el recorte",
    ofrecidas.some((p) => p.clase.trim().toUpperCase() === "PT_CAMISA"),
    `${ofrecidas.length} prendas lo ofrecen`,
  );
  comprobar(
    "ninguna de manga corta ofrece recorte",
    !ofrecidas.some((p) => /corta/i.test(p.manga)),
  );
}

/* EL PASO 3 · avisoDeCorteDeManga (corte-de-manga.ts). Avisa, no bloquea:
 * el ERP no bloquea ni avisa (EditorPedido.cs:2112-2130). */
console.log("\nEl paso 3 avisa del bordado en la manga que se corta");
{
  const mangaP = POSICIONES_PREVIA.find((p) => p.nombre === "Manga")!;
  const pechoP = POSICIONES_PREVIA.find((p) => p.nombre === "Pecho izquierdo")!;
  comprobar("hay posición de manga en el flujo rápido", Boolean(mangaP), mangaP?.descripcion);
  comprobar("la manga está en la zona del corte", posicionEnZonaDeCorte(mangaP.clave));
  comprobar("el pecho no", !posicionEnZonaDeCorte(pechoP.clave));
  const logo: Eleccion = { ...ELECCION_INICIAL, logo: "L-001" };
  const vacia: Eleccion = { ...ELECCION_INICIAL };
  const r = (recorte: boolean, elecciones: Record<string, Eleccion>) =>
    ({ recorte, elecciones }) as Pick<RenglonTalla, "recorte" | "elecciones">;

  const con = avisoDeCorteDeManga(r(true, { [mangaP.clave]: logo, [pechoP.clave]: logo }));
  comprobar(
    "recorte + logo en manga: avisa",
    con.hayConflicto && con.aviso === AVISO_CORTE_EN_POSICION,
  );
  comprobar("señala solo la manga", con.claves.join(",") === mangaP.clave, con.claves.join(","));
  comprobar("y no bloquea: el ERP tampoco", con.bloquea === false);
  comprobar(
    "sin recorte no avisa",
    !avisoDeCorteDeManga(r(false, { [mangaP.clave]: logo })).hayConflicto,
  );
  comprobar(
    "posición de manga marcada pero vacía no cuenta como bordado",
    !avisoDeCorteDeManga(r(true, { [mangaP.clave]: vacia })).hayConflicto,
  );
  comprobar(
    "un texto en la manga sí cuenta",
    avisoDeCorteDeManga(
      r(true, { [mangaP.clave]: { ...vacia, texto: { ...vacia.texto, texto: "ANA" } } }),
    ).hayConflicto,
  );
  comprobar(
    "recorte con bordado solo en pecho: nada que avisar",
    !avisoDeCorteDeManga(r(true, { [pechoP.clave]: logo })).hayConflicto,
  );
  comprobar(
    "las elecciones se pueden pasar aparte del renglón",
    avisoDeCorteDeManga(r(true, {}), { [mangaP.clave]: logo }).hayConflicto,
  );
  const partida = {
    id: "p1",
    modelo: "M1",
    renglones: [
      { talla: "M", cantidad: 2, recorte: true, elecciones: { [mangaP.clave]: logo } },
      { talla: "G", cantidad: 0, recorte: true, elecciones: { [mangaP.clave]: logo } },
      { talla: "XL", cantidad: 1, recorte: false, elecciones: { [mangaP.clave]: logo } },
    ],
  } as unknown as Partida;
  const t = tallasConCorteEnConflicto([partida]);
  comprobar(
    "el pedido nombra solo las tallas con piezas y recorte",
    t.length === 1 && t[0]!.talla === "M",
    t.map((x) => x.talla).join(","),
  );
}

/* v41 · los cuatro casos del prompt: regla 1, regla 0, OVEROL y sin regla. */
{
  const camisa = puedeCortarLaManga({
    sku: "CACSML0A2203C",
    clase: "PT_CAMISA",
    descripcion: "CAMISA",
  });
  comprobar("v41 · regla 1 (camisa) se puede cortar", camisa.sePuedeCortar, camisa.motivo);
  const playera = puedeCortarLaManga({
    sku: "PLCSTPCJ6316C",
    clase: "PT_PLAYERA",
    descripcion: "PLAYERA",
  });
  comprobar("v41 · regla 0 (playera) no se puede cortar", !playera.sePuedeCortar);
  const overol = puedeCortarLaManga({
    sku: "OVHSML0A0101C",
    clase: "PT_OVEROL",
    descripcion: "OVEROL",
  });
  comprobar(
    "v41 · OVEROL nunca se corta, aunque el ERP lo permita",
    !overol.sePuedeCortar &&
      /overoles/i.test(overol.motivo) &&
      aceptaMangaCortaPorClase("PT_OVEROL"),
    overol.motivo,
  );
  const sinRegla = puedeCortarLaManga({ sku: "XX000000000", clase: "", descripcion: "SIN CLASE" });
  comprobar(
    "v41 · sin regla (sin clase) no se corta: fallo seguro",
    !sinRegla.sePuedeCortar,
    sinRegla.motivo,
  );
}

console.log(fallas === 0 ? "\nCorte de manga: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
