import { PRENDAS } from "@/lib/catalogo-oficial";
import { posicionesParaDibujar } from "../../src/lib/calibracion-de-dibujo";
import {
  ELECCION_INICIAL,
  calcularTotales,
  partidasConBordado,
  recodificacionesConPrecio,
  serviciosDe,
  type Eleccion,
  type Opciones,
  type Partida,
  type RenglonTalla,
} from "@/lib/calculo";
import { POSICION_DEFAULT } from "@/lib/bordado";
import { bancoDelPedido } from "@/lib/banco-de-logotipos";
import {
  conCopiasGeneradas,
  copiasConArteYaVisto,
  disenosYaVistos,
  partidasConPendienteReal,
} from "@/lib/copias-ya-vistas";
import { cargosDeDigitalizacion } from "@/lib/digitalizacion";
import { bordaLaManga, esPosicionDeManga } from "@/lib/manga-del-renglon";
import { POSICIONES_BORDADO } from "@/lib/datos-reales";
import { gruposPorBordado } from "@/lib/pdf/render-prenda";
import { soloLoQueSeCotiza } from "@/lib/reno/cotizar";
import { generadasConElArte } from "@/lib/editar-logotipo";
import { recodificacionesDelPedido } from "@/lib/erp/recodificacion";
import { bordadosConHilos, conMapaEnLaPartida } from "@/lib/hilo-por-prenda";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import { bordadosDeLaTalla } from "@/lib/edicion-pedido";
import { readFileSync } from "node:fs";
import {
  activarGrupo,
  previasPorGrupo,
  separarPiezas,
} from "@/lib/personalizacion/grupos-de-piezas";

/* LOS LECTORES VEN TODOS LOS GRUPOS (2026-12-09). Un logotipo que sólo vive en
 * un grupo APARTADO de la talla (no en `r.elecciones`) lo ven el banco, la
 * recodificación, el aviso de «Editar logotipo», los hilos, las copias ya
 * vistas y la previa por grupo de la hoja. Y sin grupos, la salida de antes. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const prenda = PRENDAS.find((p) => p.tallas.includes("CH") && p.tallas.includes("XL"));
if (!prenda) throw new Error("Ninguna prenda del catálogo tiene CH y XL");
const POS = POSICION_DEFAULT;
const logo = (clave: string, mas: Partial<Eleccion> = {}): Eleccion => ({
  ...ELECCION_INICIAL,
  logo: clave,
  logoNombre: clave,
  ...mas,
});
const renglon = (talla: string, cantidad: number, elecciones = {}): RenglonTalla => ({
  sku: `${prenda.sku}${talla}`,
  talla,
  cantidad,
  precio: 100,
  manga: "Original",
  recorte: false,
  elecciones,
});
const partida = (renglones: RenglonTalla[]): Partida => ({
  id: "p1",
  grupo: "p1",
  modelo: prenda.sku,
  descripcion: prenda.descripcion,
  color: prenda.color,
  genero: prenda.genero,
  material: prenda.material,
  mangaBase: prenda.manga,
  lista: "MENUDEO",
  mc: false,
  express: false,
  costoCintas: 0,
  renglones,
});
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const REC = { deSucursal: "CENTRO", cveLogo: "LN-OTRA" };
const A = { [POS]: logo("LOGO-A", { generado: true }) };
const B = { [POS]: logo("LN-OTRA", { recodificar: REC, generado: true }) };

/* CH 10: 7 con A (activo) y 3 con B (apartado). B sólo vive en `r.grupos`. */
let ch = separarPiezas(renglon("CH", 10, A), 3);
ch = { ...ch, elecciones: B };
ch = activarGrupo(ch, "g1");
const conGrupos = partida([ch, renglon("XL", 5, A)]);
const sinGrupos = partida([renglon("CH", 10, A), renglon("XL", 5, A)]);
const todoB = partida([renglon("CH", 10, B)]);

console.log("\nEl escenario");
comprobar("el activo lleva A", ch.elecciones[POS]?.logo === "LOGO-A");
comprobar(
  "B sólo vive en un grupo apartado",
  ch.grupos?.length === 1 && ch.grupos[0]!.elecciones[POS]?.logo === "LN-OTRA",
);

console.log("\nRECODIFICACIÓN · un logotipo sólo en un grupo apartado cuenta igual");
{
  const r = recodificacionesDelPedido([conGrupos]);
  comprobar("la ve", r.length === 1 && r[0]!.cveLogo === "LN-OTRA");
  comprobar("igual que si estuviera en el activo", igual(r, recodificacionesDelPedido([todoB])));
  comprobar(
    "con precio: la misma lista ($0)",
    igual(recodificacionesConPrecio([conGrupos]), recodificacionesConPrecio([todoB])),
  );
  comprobar(
    "sin grupos: ninguna, como siempre",
    recodificacionesDelPedido([sinGrupos]).length === 0,
  );
  comprobar("sin grupos, con B en el activo: una", recodificacionesDelPedido([todoB]).length === 1);
  const apagado = partidasConBordado([conGrupos], false);
  comprobar(
    "bordado apagado: tampoco los grupos apartados",
    recodificacionesDelPedido(apagado).length === 0 && serviciosDe(apagado).length === 0,
  );
  const viejo = partidasConBordado([sinGrupos], false);
  comprobar(
    "bordado apagado sin grupos: la forma de siempre",
    igual(viejo[0]!.renglones[0], { ...sinGrupos.renglones[0], elecciones: {} }),
  );
  const op: Opciones = {
    surtirParcial: false,
    prendasDanadas: false,
    todoMC: false,
    ivaDesglosado: false,
    incluirLogo: false,
    incluirCinta: false,
  };
  const liso = partida([renglon("CH", 10), renglon("XL", 5)]);
  comprobar(
    "bordado apagado: el total es el de las prendas lisas (nada del grupo apartado se cobra)",
    calcularTotales([conGrupos], op, "NORTE").total === calcularTotales([liso], op, "NORTE").total,
    `${calcularTotales([conGrupos], op, "NORTE").total} vs ${calcularTotales([liso], op, "NORTE").total}`,
  );
}

console.log("\nBANCO DE LOGOTIPOS");
{
  const b = bancoDelPedido([conGrupos]).map((x) => x.huella);
  comprobar(
    "ve el logotipo del grupo apartado",
    b.includes("LN-OTRA") && b.includes("LOGO-A"),
    b.join(","),
  );
  comprobar(
    "sin grupos: igual que antes",
    igual(
      bancoDelPedido([sinGrupos]).map((x) => x.huella),
      ["LOGO-A"],
    ),
  );
}

console.log("\nEDITAR LOGOTIPO · el aviso cuenta todas las apariciones");
{
  comprobar(
    "cuenta la generada del grupo apartado",
    igual(generadasConElArte([conGrupos], "LN-OTRA"), { prendas: 1, posiciones: 1 }),
  );
  comprobar(
    "A: activo de CH + XL",
    igual(generadasConElArte([conGrupos], "LOGO-A"), { prendas: 1, posiciones: 2 }),
  );
  comprobar(
    "sin grupos: como antes",
    igual(generadasConElArte([sinGrupos], "LOGO-A"), { prendas: 1, posiciones: 2 }),
  );
}

console.log("\nHILOS · el mapa es del logotipo");
{
  const mapa: MapaDeHilos = { areas: [], confirmado: true, catalogoDemo: false };
  const vistos = bordadosConHilos(conGrupos).map((x) => x.eleccion.logo);
  comprobar(
    "se ven los dos logotipos de la misma posición",
    igual(vistos, ["LOGO-A", "LN-OTRA"]),
    vistos.join(","),
  );
  const con = conMapaEnLaPartida(conGrupos, POS, "LN-OTRA", mapa);
  comprobar(
    "el mapa llega al grupo apartado",
    con.renglones[0]!.grupos?.[0]!.elecciones[POS]?.mapaHilos === mapa,
  );
  comprobar(
    "y no toca al otro logotipo",
    con.renglones[0]!.elecciones[POS]?.mapaHilos === undefined &&
      con.renglones[1] === conGrupos.renglones[1],
  );
  const conA = conMapaEnLaPartida(sinGrupos, POS, "LOGO-A", mapa);
  comprobar(
    "sin grupos: el mismo resultado de antes",
    igual(
      conA.renglones,
      sinGrupos.renglones.map((r) => ({
        ...r,
        elecciones: { [POS]: { ...r.elecciones[POS], mapaHilos: mapa } },
      })),
    ),
  );
  comprobar("sin grupos: una entrada por posición", bordadosConHilos(sinGrupos).length === 1);
}

console.log("\nCOPIAS YA VISTAS");
{
  comprobar("lo generado en un grupo apartado ya se vio", disenosYaVistos([conGrupos]).size === 2);
  const sinGenerar = partida([
    { ...ch, grupos: [{ ...ch.grupos![0]!, elecciones: { [POS]: logo("NUEVO") } }] },
  ]);
  comprobar(
    "grupo apartado con arte que nadie generó: pendiente real",
    partidasConPendienteReal([sinGenerar]).length === 1,
  );
  comprobar("todo generado: sin pendientes", partidasConPendienteReal([conGrupos]).length === 0);
  comprobar(
    "sin grupos: sin pendientes, como antes",
    partidasConPendienteReal([sinGrupos]).length === 0,
  );
}

console.log("\nLA HOJA · una previa por grupo");
{
  const p = previasPorGrupo(conGrupos);
  comprobar("sin grupos: ninguna (la previa de siempre)", previasPorGrupo(sinGrupos).length === 0);
  comprobar("dos previas: A y B", p.length === 2, p.map((x) => x.rotulo).join(" | "));
  comprobar(
    "A junta el activo de CH y la XL",
    p[0]?.rotulo === "12 piezas · CH 7 · XL 5" && p[0]?.que === "con logotipo A",
    p[0]?.rotulo,
  );
  comprobar(
    "B: «3 piezas · CH»",
    p[1]?.rotulo === "3 piezas · CH" && p[1]?.que === "con logotipo B",
    p[1]?.rotulo,
  );
  comprobar(
    "cada previa lleva las elecciones de SU grupo",
    p[1]?.elecciones[POS]?.logo === "LN-OTRA",
  );
  comprobar(
    "Σ piezas de las previas = piezas de la prenda",
    p.reduce((a, x) => a + x.piezas, 0) === 15,
  );
  const uno = previasPorGrupo(partida([separarPiezas(renglon("CH", 4, A), 1)]));
  comprobar(
    "singular y grupo sin bordado",
    uno.some((x) => x.rotulo === "1 pieza · CH" && x.que === "sin bordado"),
    uno.map((x) => x.rotulo).join(" | "),
  );
}

console.log("\nBARRIDO FINAL · digitalización, previas del PDF, manga, cotizador, copias");
{
  const NUEVO = {
    [POS]: logo("data:image/png;base64,AAAA", {
      arteDelCliente: true,
      logoNombre: "data:image/png;base64,AAAA",
    }),
  };
  let r2 = separarPiezas(renglon("CH", 10, A), 3);
  r2 = activarGrupo({ ...r2, elecciones: NUEVO }, "g1");
  const apartado = partida([r2]);
  const enElActivo = partida([renglon("CH", 10, NUEVO)]);
  const d = cargosDeDigitalizacion([apartado]);
  comprobar(
    "digitalización: el logotipo nuevo de un grupo apartado genera su cargo",
    d.length > 0 &&
      igual(
        d.map((x) => x.id),
        cargosDeDigitalizacion([enElActivo]).map((x) => x.id),
      ),
    String(d.length),
  );
  comprobar(
    "digitalización sin grupos: como antes",
    igual(
      cargosDeDigitalizacion([sinGrupos]),
      cargosDeDigitalizacion([partida([renglon("CH", 10, A), renglon("XL", 5, A)])]),
    ),
  );

  const g = gruposPorBordado(conGrupos);
  comprobar(
    "previas del PDF: una por cada bordado distinto, también el apartado",
    g.length === 2 && g[1]!.renglon.elecciones[POS]?.logo === "LN-OTRA",
    String(g.length),
  );
  comprobar(
    "previas del PDF: las tallas no se repiten",
    igual(g[0]!.tallas, ["CH", "XL"]) && igual(g[1]!.tallas, ["CH"]),
    JSON.stringify(g.map((x) => x.tallas)),
  );
  const gs = gruposPorBordado(sinGrupos);
  comprobar(
    "previas del PDF sin grupos: una, con el renglón de siempre",
    gs.length === 1 &&
      gs[0]!.renglon === sinGrupos.renglones[0] &&
      igual(gs[0]!.tallas, ["CH", "XL"]),
  );

  const manga = POSICIONES_BORDADO.map((x) => x.clave).find(esPosicionDeManga);
  if (!manga) comprobar("hay una posición de manga en el catálogo", false);
  else {
    let rm = separarPiezas(renglon("CH", 10, A), 3);
    rm = activarGrupo({ ...rm, elecciones: { [manga]: logo("LOGO-A") } }, "g1");
    comprobar(
      "manga: el bordado en la manga de un grupo apartado cuenta",
      bordaLaManga(partida([rm])) === true,
    );
    comprobar(
      "manga sin grupos: como antes",
      bordaLaManga(sinGrupos) === false &&
        bordaLaManga(partida([renglon("CH", 2, { [manga]: logo("LOGO-A") })])) === true,
    );
  }

  const op: Opciones = {
    surtirParcial: false,
    prendasDanadas: false,
    todoMC: false,
    ivaDesglosado: false,
    incluirLogo: true,
    incluirCinta: false,
  };
  const cot = soloLoQueSeCotiza({
    etiqueta: "x",
    partidas: [conGrupos],
    opciones: op,
    sucursal: "NORTE",
  });
  const rs = cot.partidas[0]!.renglones;
  comprobar(
    "cotizador: cada grupo viaja como su renglón",
    rs.length === 3 &&
      igual(
        rs.map((x) => x.cantidad),
        [7, 3, 5],
      ) &&
      rs[1]!.elecciones[POS]?.logo === "LN-OTRA",
    JSON.stringify(rs.map((x) => x.cantidad)),
  );
  comprobar(
    "cotizador sin grupos: los renglones de siempre",
    soloLoQueSeCotiza({ etiqueta: "x", partidas: [sinGrupos], opciones: op, sucursal: "NORTE" })
      .partidas[0]!.renglones.length === 2,
  );

  /* A ya se vio (activo de CH); el apartado lleva A en otra posición, sin generar. */
  const OTRA = POSICIONES_BORDADO.map((x) => x.clave).find((c) => c !== POS)!;
  let rc = separarPiezas(renglon("CH", 10, A), 3);
  rc = activarGrupo({ ...rc, elecciones: { [OTRA]: logo("LOGO-A") } }, "g1");
  const conCopia = partida([rc]);
  const copias = copiasConArteYaVisto([conCopia]);
  comprobar(
    "copias: la del grupo apartado se cuenta, con su llave de grupo",
    copias.length === 1 && copias[0]!.apartado === true && copias[0]!.llave.includes("#g2"),
    JSON.stringify(copias.map((c) => c.llave)),
  );
  const marcada = conCopiasGeneradas(conCopia, copias);
  comprobar(
    "copias: se marca generada en el grupo apartado",
    marcada.renglones[0]!.grupos?.[0]!.elecciones[OTRA]?.generado === true &&
      marcada.renglones[0]!.elecciones === conCopia.renglones[0]!.elecciones,
  );
  comprobar(
    "copias: ya marcada, no queda ninguna ni pendiente real",
    copiasConArteYaVisto([marcada]).length === 0 &&
      partidasConPendienteReal([marcada]).length === 0,
  );
  comprobar(
    "copias: sin copias suyas, la misma partida",
    conCopiasGeneradas(sinGrupos, copias) === sinGrupos,
  );
  const activa = partida([renglon("CH", 10, A), renglon("XL", 5, { [OTRA]: logo("LOGO-A") })]);
  const ca = copiasConArteYaVisto([activa]);
  comprobar(
    "copias sin grupos: la llave y la forma de siempre",
    ca.length === 1 && ca[0]!.apartado === undefined && !ca[0]!.llave.includes("#"),
  );
}

console.log(
  "\nPREVIA DEL GRUPO SIN BORDADO · un logotipo estacionado («sin posición») no se pinta",
);
{
  /* El defecto del 2026-12-09: se sube el logotipo (queda estacionado en g1),
   * se separan 3 «sin bordado» y el logotipo se pone sólo en esas 3. La previa
   * rotulada «7 piezas · sin bordado» pintaba el logotipo estacionado. */
  const ESTACIONADO = { [POS]: logo("LOGO-A", { sinPosicion: true }) };
  let r = separarPiezas(renglon("CH", 10, ESTACIONADO), 3);
  r = { ...r, elecciones: A };
  const pv = previasPorGrupo(partida([r]));
  const sin = pv.find((x) => x.que === "sin bordado");
  const con = pv.find((x) => x.que !== "sin bordado");
  comprobar(
    "dos previas: 7 sin bordado y 3 con logotipo",
    pv.length === 2 && sin?.piezas === 7 && con?.piezas === 3,
    pv.map((x) => `${x.rotulo} ${x.que}`).join(" | "),
  );
  comprobar(
    "la del grupo sin bordado no dibuja NADA",
    !!sin && posicionesParaDibujar(sin.elecciones, sin.sku).length === 0,
    String(sin && posicionesParaDibujar(sin.elecciones, sin.sku).length),
  );
  const deA = posicionesParaDibujar(A, r.sku).length;
  comprobar(
    "la del grupo con logotipo dibuja lo suyo",
    !!con && posicionesParaDibujar(con.elecciones, con.sku).length === deA,
    `${deA} posición(es)`,
  );
  comprobar(
    "sin estacionadas: las mismas posiciones de siempre",
    posicionesParaDibujar({ ...A }, r.sku).length === deA,
  );
  /* Con una prenda y una clave REALES (la camisa y el pecho izquierdo del
   * recorrido v110), para que la regla no pase en vacío. */
  const SKU_REAL = "CACSML0A2203C";
  const puesto = posicionesParaDibujar({ "0803OO": logo("LOGO-A") }, SKU_REAL).length;
  const estacionado = posicionesParaDibujar(
    { "0803OO": logo("LOGO-A", { sinPosicion: true }) },
    SKU_REAL,
  ).length;
  comprobar("prenda real: el logotipo puesto se dibuja", puesto === 1, String(puesto));
  comprobar(
    "prenda real: el mismo logotipo estacionado NO se dibuja",
    estacionado === 0,
    String(estacionado),
  );
}

console.log(
  "\nQUITAR UNA TALLA · la confirmación cuenta los bordados de TODOS sus grupos (auditoría 2026-12-09)",
);
{
  /* CH: el activo va SIN bordado; el único bordado vive en el grupo apartado. */
  let r = separarPiezas(renglon("CH", 10, A), 3);
  r = activarGrupo({ ...r, elecciones: {} }, "g2");
  comprobar(
    "el escenario: el activo no lleva nada",
    Object.keys(r.elecciones).length === 0 && r.grupos?.length === 1,
  );
  comprobar(
    "cuenta el bordado del grupo apartado (antes decía 0)",
    bordadosDeLaTalla(r) === 1,
    String(bordadosDeLaTalla(r)),
  );
  comprobar(
    "dos grupos con bordados distintos: 2",
    bordadosDeLaTalla(ch) === 2,
    String(bordadosDeLaTalla(ch)),
  );
  comprobar(
    "sin grupos: lo de siempre",
    bordadosDeLaTalla(renglon("CH", 10, A)) === 1 && bordadosDeLaTalla(renglon("CH", 10)) === 0,
  );
  const editor = readFileSync(
    new URL("../../src/components/EditorDePartida.tsx", import.meta.url),
    "utf8",
  );
  comprobar(
    "el editor de la prenda lo usa en la confirmación y en «lleva bordado»",
    (editor.match(/bordadosDeLaTalla\(r\)/g) ?? []).length === 2 &&
      !editor.includes("bordadosDeRenglon"),
  );
}

console.log(
  fallas === 0 ? "\nGRUPOS · LECTORES: todo en orden" : `\nGRUPOS · LECTORES: ${fallas} falla(s)`,
);
process.exit(fallas === 0 ? 0 : 1);
