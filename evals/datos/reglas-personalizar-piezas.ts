import { createHash } from "node:crypto";
import { anticipoDe } from "@/lib/anticipo";
import { clavePosicion } from "@/lib/ajuste-logo";
import { TEXTO_INICIAL } from "@/lib/bordado";
import {
  calcularTotales,
  CARGO_RECORTE_MANGA,
  ELECCION_INICIAL,
  type Eleccion,
  type Entrega,
  type Opciones,
  type Partida,
  type RenglonTalla,
} from "@/lib/calculo";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { POSICIONES_BORDADO } from "@/lib/datos-reales";
import { variantesDelModelo } from "@/lib/edicion-pedido";
import { armarPedidoPv } from "@/lib/erp/pedido-pv/armar";
import { esPosicionDeManga, posicionEnZonaDeCorte, seRecortaLaManga } from "@/lib/manga-del-renglon";
import { armarSolicitud } from "@/lib/pedido-solicitud";
import { gruposDe, renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import {
  lineasDelResumen,
  personalizarPiezas,
  SALIDA_DEJAR_IGUAL,
} from "@/lib/personalizacion/personalizar-piezas";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { SolicitudLevantarPedido } from "@/server/pedidos/contrato";
import { repositoriosEnMemoria } from "@/server/pedidos/repositorio";
import { levantarCon } from "@/server/pedidos/servicio";

/* PERSONALIZAR PIEZAS (comentario 17 de sucursal, 2026-12-21).
 * 10 piezas de una camisa de manga larga REAL del catálogo; todo con las
 * funciones reales, hasta el JSON del PV (`armarPedidoPv`). Nada toca el SQL. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");

/* Una prenda de manga larga que se deja cortar, con dos tallas con precio, una
 * posición de logotipo fuera de la manga y otra EN la zona del corte, y otro
 * color del mismo modelo. */
const elegida = PRENDAS.map((p) => {
  if (!seRecortaLaManga(p.sku) || p.tallas.length < 2) return null;
  const tallas = p.tallas.filter((t) => precioOficialDe(p.sku, t, "MENUDEO") > 0).slice(0, 2);
  if (tallas.length < 2) return null;
  const suyas = posicionesDeLaPrenda(p.sku, { soloBordado: true }).posiciones.filter(
    (x) => x.estatus !== 2 && x.sublinea === "03",
  );
  /* Fuera de la manga DE VERDAD (C47, comentario 18): `esPosicionDeManga` no
   * reconoce las claves propias de cada prenda (hueco ya reportado), y la
   * primera «no de manga» era 0803Y0 «LOGOTIPO EN MANGA DERECHA», que se
   * encima con la de manga del ejemplo; el servidor ahora lo rechaza. */
  const pecho = suyas.find(
    (x) => !esPosicionDeManga(clavePosicion(x)) && !/MANGA|NO USAR|TEXTO|NOMBRE/i.test(x.descripcion),
  );
  const otroColor = variantesDelModelo(p.sku).find(
    (v) => v.sku !== p.sku && v.color.trim() && tallas.every((t) => precioOficialDe(v.sku, t, "MENUDEO") > 0),
  );
  return pecho && otroColor ? { p, tallas, pecho: clavePosicion(pecho), otroColor }
    : null;
}).find((x) => x != null);
if (!elegida) throw new Error("Ninguna prenda de manga larga del catálogo sirve para el ejemplo");
const MODELO = elegida.p.sku;
const [T1, T2] = elegida.tallas as [string, string];
const POS = elegida.pecho;
/* La posición de manga sale del catálogo real de 131 posiciones, que es el
 * que `avisoDeCorteDeManga` sabe leer (las claves propias de cada prenda, como
 * 0803AR «MANGA DERECHA ARRIBA», hoy no las reconoce: hueco reportado). */
const enManga = POSICIONES_BORDADO.find((x) => x.sublinea === "01" && posicionEnZonaDeCorte(`08${x.sublinea}${x.clave}`));
if (!enManga) throw new Error("El catálogo de posiciones no trae ninguna de manga");
const POS_MANGA = `08${enManga.sublinea}${enManga.clave}`;
console.log(`Prenda ${MODELO} (${T1}, ${T2}) · pecho ${POS} · manga ${POS_MANGA} · otro color ${elegida.otroColor.sku}`);

const logo = (clave: string, pos = POS): Record<string, Eleccion> => ({
  [pos]: {
    ...ELECCION_INICIAL,
    logo: clave,
    logoNombre: `LOGO ${clave}`,
    arteDelCliente: false,
    tamano: "chico",
    tipo: "Bordado dry action",
    texto: { ...TEXTO_INICIAL },
    generado: true,
  },
});
const renglon = (talla: string, cantidad: number, elecciones: Record<string, Eleccion> = {}): RenglonTalla => ({
  sku: `${MODELO}-${talla}`,
  talla,
  cantidad,
  precio: precioOficialDe(MODELO, talla, "MENUDEO"),
  manga: "Original",
  recorte: false,
  elecciones,
});
const partida = (renglones: RenglonTalla[]): Partida => ({
  id: "par1",
  grupo: "par1",
  modelo: MODELO,
  descripcion: "CAMISA",
  color: "AZUL",
  genero: "",
  material: "",
  mangaBase: "Larga",
  lista: "MENUDEO",
  mc: false,
  express: false,
  costoCintas: 0,
  renglones,
});
const SKU1 = `${MODELO}-${T1}`;
const base = [partida([renglon(T1, 10, { ...logo("LN9001"), ...logo("LN9002", POS_MANGA) })])];

/* ── 1. Corte en 3 de 10 ──────────────────────────────────────────────── */
console.log("\n— 1. 10 piezas, corte de manga en 3 —");
const corte = personalizarPiezas({ partidas: base }, { partidaId: "par1", sku: SKU1, cantidad: 3 }, { manga: "Corta" });
const lineas = lineasDelResumen(corte.partidas[0]!);
comprobar("se aplicó y lo dice en palabras", corte.aplicado && corte.enPalabras === `3 piezas de ${T1} pasan a corte de manga`, corte.enPalabras);
comprobar(
  "dos líneas: 7 manga larga y 3 corte de manga",
  lineas.length === 2 &&
    lineas.some((l) => l.cantidad === 7 && l.manga === "manga larga") &&
    lineas.some((l) => l.cantidad === 3 && l.manga === "corte de manga"),
  lineas.map((l) => l.texto).join(" | "),
);
comprobar(
  "la lectura dice «7 × CAMISA AZUL T · manga larga»",
  lineas.some((l) => l.texto === `7 × CAMISA AZUL ${T1} · manga larga`) &&
    lineas.some((l) => l.texto === `3 × CAMISA AZUL ${T1} · corte de manga`),
);
comprobar(
  `costo = CARGO_RECORTE_MANGA × 3 = $${CARGO_RECORTE_MANGA * 3} («sin costo»)`,
  corte.costo.monto === CARGO_RECORTE_MANGA * 3 && corte.costo.texto === "sin costo",
);
const abiertos = renglonesPorGrupo(corte.partidas[0]!.renglones);
comprobar(
  "al cálculo salen 2 renglones: 7 sin recorte y 3 con recorte; Σ = 10",
  abiertos.length === 2 &&
    abiertos.some((r) => r.cantidad === 7 && !r.recorte) &&
    abiertos.some((r) => r.cantidad === 3 && r.recorte && r.manga === "Corta"),
);
comprobar(
  "el total no cambia (el corte es gratis)",
  calcularTotales(base, { surtirParcial: true, prendasDanadas: false, todoMC: false, ivaDesglosado: true, incluirLogo: true, incluirCinta: false }, "EJERCITO").total ===
    calcularTotales(corte.partidas, { surtirParcial: true, prendasDanadas: false, todoMC: false, ivaDesglosado: true, incluirLogo: true, incluirCinta: false }, "EJERCITO").total,
);
comprobar(
  "aviso de posiciones de manga en las 3 cortadas (avisa, no bloquea, no mueve el logo)",
  corte.avisoDeManga?.hayConflicto === true &&
    corte.avisoDeManga.bloquea === false &&
    corte.avisoDeManga.claves.includes(POS_MANGA) &&
    !corte.avisoDeManga.claves.includes(POS) &&
    gruposDe(corte.partidas[0]!.renglones[0]!).every((g) => POS_MANGA in g.elecciones),
);
comprobar("el pedido de entrada no se tocó", hash(base) === hash([partida([renglon(T1, 10, { ...logo("LN9001"), ...logo("LN9002", POS_MANGA) })])]));

/* ── 2. Color agotado ─────────────────────────────────────────────────── */
console.log("\n— 2. Cambiar a un color agotado —");
const agotado = personalizarPiezas(
  { partidas: base },
  { partidaId: "par1", sku: SKU1, cantidad: 2 },
  { modelo: elegida.otroColor.sku },
  { existencia: () => 0 },
);
comprobar(
  "bloqueado, con salida «Elegir otro color» y «Dejarlo como estaba», pedido igual",
  !agotado.aplicado &&
    agotado.bloqueo?.tipo === "agotado" &&
    agotado.bloqueo.salidas.includes("Elegir otro color") &&
    agotado.bloqueo.salidas.includes(SALIDA_DEJAR_IGUAL) &&
    agotado.partidas === base,
  agotado.bloqueo?.motivo,
);
const conColor = personalizarPiezas(
  { partidas: base },
  { partidaId: "par1", sku: SKU1, cantidad: 2 },
  { modelo: elegida.otroColor.sku },
  { existencia: () => 50 },
);
comprobar(
  "con existencia: 2 piezas pasan al otro color en su propia línea (8 + 2) con su bordado",
  conColor.aplicado &&
    conColor.existenciaVerificada &&
    conColor.partidas.length === 2 &&
    conColor.partidas[0]!.renglones[0]!.cantidad === 8 &&
    conColor.partidas[1]!.modelo === elegida.otroColor.sku &&
    conColor.partidas[1]!.renglones[0]!.cantidad === 2 &&
    POS in conColor.partidas[1]!.renglones[0]!.elecciones,
  conColor.enPalabras,
);
const sinErp = personalizarPiezas({ partidas: base }, { partidaId: "par1", sku: SKU1, cantidad: 2 }, { talla: T2 });
comprobar(
  "sin ERP vivo no hay tope y se dice; 2 pasan a la otra talla",
  sinErp.aplicado && !sinErp.existenciaVerificada && sinErp.avisos.some((a) => /no hay tope/.test(a)) &&
    sinErp.partidas[0]!.renglones.find((r) => r.talla === T2)?.cantidad === 2,
  sinErp.enPalabras,
);
/* Otro modelo: lo que no tiene lugar no se copia en silencio. */
const otroModelo = PRENDAS.find(
  (x) =>
    x.cotizable &&
    x.sku.slice(0, 10) !== MODELO.slice(0, 10) &&
    x.tallas.includes(T1) &&
    precioOficialDe(x.sku, T1, "MENUDEO") > 0 &&
    !posicionesDeLaPrenda(x.sku).posiciones.some((y) => clavePosicion(y) === POS),
);
if (otroModelo) {
  const m = personalizarPiezas({ partidas: base }, { partidaId: "par1", sku: SKU1, cantidad: 1 }, { modelo: otroModelo.sku });
  const llego = m.partidas.find((x) => x.modelo === otroModelo.sku);
  comprobar(
    `otro modelo (${otroModelo.sku}): la posición sin lugar se reporta y NO se copia`,
    m.aplicado && m.sinLugar.some((s) => s.posicion === POS) && !!llego && !(POS in llego.renglones[0]!.elecciones),
    m.sinLugar.map((s) => s.posicion).join(","),
  );
} else comprobar("hay un modelo sin esa posición para probar sinLugar", false);

/* ── 3. Una pieza con otro logo, y volver a igualarla ─────────────────── */
console.log("\n— 3. Una pieza con otro logo → su línea; igualarla → se junta —");
const juegoBase = base[0]!.renglones[0]!.elecciones;
const una = personalizarPiezas({ partidas: base }, { partidaId: "par1", sku: SKU1, cantidad: 1 }, { elecciones: logo("LN9009") });
const gs = gruposDe(una.partidas[0]!.renglones[0]!);
comprobar("9 + 1 en dos grupos y dos líneas", gs.length === 2 && gs.map((g) => g.cantidad).sort().join() === "1,9" && lineasDelResumen(una.partidas[0]!).length === 2);
const suya = gs.find((g) => g.cantidad === 1)!;
const igual = personalizarPiezas({ partidas: una.partidas }, { partidaId: "par1", sku: SKU1, grupoId: suya.id, cantidad: 1 }, { elecciones: juegoBase });
comprobar(
  "al igualarla se junta sola: un grupo de 10, sin `grupos`",
  igual.aplicado && gruposDe(igual.partidas[0]!.renglones[0]!).length === 1 && igual.partidas[0]!.renglones[0]!.grupos === undefined &&
    igual.partidas[0]!.renglones[0]!.cantidad === 10,
);
const vuelta = personalizarPiezas(
  { partidas: corte.partidas },
  { partidaId: "par1", sku: SKU1, grupoId: gruposDe(corte.partidas[0]!.renglones[0]!).find((g) => g.cantidad === 3)!.id, cantidad: 3 },
  { manga: "Original" },
);
comprobar(
  "quitar el corte a las 3 las regresa con las otras 7 (una línea)",
  vuelta.aplicado && lineasDelResumen(vuelta.partidas[0]!).length === 1 && vuelta.partidas[0]!.renglones[0]!.grupos === undefined,
  vuelta.enPalabras,
);

/* ── 4. Deshacer → hash exacto ────────────────────────────────────────── */
console.log("\n— 4. Deshacer —");
const antes = hash(base);
const respaldo = base; // `respaldar()` guarda la referencia de las partidas
personalizarPiezas({ partidas: base }, { partidaId: "par1", sku: SKU1, cantidad: 3 }, { manga: "Corta", talla: T2 });
comprobar("deshacer deja el pedido con el hash exacto de antes", hash(respaldo) === antes);

/* ── 5. Al NT ─────────────────────────────────────────────────────────── */
console.log("\n— 5. JSON al NT —");
const OPCIONES: Opciones = { surtirParcial: true, prendasDanadas: false, todoMC: false, ivaDesglosado: true, incluirLogo: true, incluirCinta: false };
const ENTREGA: Entrega = {
  tipo: "TIENDA", calle: "", numExt: "", numInt: "", colonia: "", codigoPostal: "", municipio: "", estado: "",
  atencionA: "", telefono: "", paqueteria: "TIENDA", fechaEntrega: "2026-12-24", fechaAceptada: true,
};
const ENC = {
  cliente: "CLIENTE DE PRUEBA", clienteClave: "C000123", rfc: "", correo: "", telefono: "8331234567", ordenCompra: "OC-77",
  agente: "AGENTE PRUEBA", sucursal: "EJERCITO", lista: "MENUDEO" as const, condicionPago: "CONTADO", tipoDocumento: "BO",
  montoApartado: 0, registrado: true, factura: false, regimenFiscal: "", usoCfdi: "", tipoPersona: "",
};
async function alNt(partidas: Partida[], llave: string) {
  const tablet = calcularTotales(partidas, OPCIONES, ENC.sucursal);
  const HEX = (c: string) => c.repeat(64);
  const cruda = await armarSolicitud(
    {
      encabezado: ENC, opciones: OPCIONES, partidas, entrega: ENTREGA, observaciones: "",
      pagos: [{ id: "p0", clave: "EF", importe: anticipoDe(tablet.total).montoMinimo, referencia: "", autorizacion: "" }],
      firma: "data:image/png;base64,iVBORw0KGgo=",
      evidencia: {
        folioProvisional: "EV000000000000001", sha256Preview: "SIN_SIMULADOR", sha256Posicion: HEX("a"), sha256Params: HEX("b"),
        params: "{}", payload: "{}", timestampCliente: "2026-09-27T12:00:00.000Z", hashCortoPosicion: "aaaaaaaa", hashCortoParams: "bbbbbbbb", avisos: [],
      },
      consentimiento: { texto: "Acepto el diseño.", version: "v1", aceptadoEn: "2026-09-27T11:59:00.000Z" },
      totalMostrado: tablet.total,
    },
    llave,
  );
  const forma = SolicitudLevantarPedido.safeParse(cruda);
  if (!forma.success) throw new Error(JSON.stringify(forma.error.issues).slice(0, 400));
  const repos = repositoriosEnMemoria();
  const res = await levantarCon(forma.data, repos, { requestId: "req", usuarioId: null, ahora: new Date("2026-09-27T12:00:00Z") });
  const registro = res.ok ? await repos.pedidos.porLlave(llave) : null;
  if (!registro) throw new Error(JSON.stringify(res).slice(0, 400));
  return armarPedidoPv({ registro }, { existencias: { [`${MODELO}${T1}`]: { tienda: 0, almacen: 100 } } }).json;
}
const LLAVE = "22222222-2222-4222-8222-222222222222";
const jCorte = await alNt(corte.partidas, LLAVE);
const prendas = jCorte.PedidoPartidas.filter((x) => x.clave === MODELO);
comprobar(
  "dos grupos que sólo difieren en la manga viajan en dos num_part (7 y 3)",
  prendas.length === 2 && new Set(prendas.map((x) => x.num_part)).size === 2 && prendas.map((x) => x.cantidad).sort().join() === "3,7",
  prendas.map((x) => `${x.num_part}:${x.talla}×${x.cantidad}`).join(" "),
);
const cortada = prendas.find((x) => x.cantidad === 3)!;
const nombres = jCorte.PedidoNombres.map((x) => x.nombre);
comprobar(
  "el renglón de manga corta dice partida, piezas y talla",
  nombres.includes(`MANGA CORTA ${cortada?.num_part}: 3 PZAS TALLA ${T1}`) && nombres.every((n) => n.length <= 50),
  nombres.join(" | "),
);

/* INVARIANTE: sin manga por grupo, el JSON no cambia. Se compara contra lo que
 * el escritor de ANTES producía: mismas partidas, la talla entera cortada (el
 * renglón «MANGA CORTA» a secas) y un pedido sin corte. */
const todaCortada = [partida([{ ...renglon(T1, 10, logo("LN9001")), manga: "Corta", recorte: true }])];
const jToda = await alNt(todaCortada, LLAVE);
comprobar(
  "talla ENTERA cortada: un num_part y «MANGA CORTA» a secas, como siempre",
  jToda.PedidoPartidas.filter((x) => x.clave === MODELO).length === 1 &&
    jToda.PedidoNombres.map((x) => x.nombre).join("|") === "MANGA CORTA",
  jToda.PedidoNombres.map((x) => x.nombre).join("|"),
);
/* Línea base: las huellas que da este mismo eval con el escritor de ANTES del
 * comentario 17 (partidas.ts, textos-entrega.ts y armar.ts de la rama
 * etiqueta `linea-base-servidor-21dic`, lo que corre en el servidor), medidas el
 * 2026-12-21 tras cambiar el ejemplo a una posición fuera de la manga (C47). Si el catálogo o los
 * precios cambian, se vuelven a medir contra el escritor anterior. */
const LINEA_BASE =
  process.env.LINEA_BASE_C17 ??
  '{"sinGrupos":"8182b92379ebe3da8ac5c5e0261731136186436324c2b33556e461ba59167168","tallaCortada":"6f3fd03a5e2031b07d3d392d28992dea26ddb247afa6616d032357eb23aef35c","gruposSinManga":"9339e5e0908802917519c1301d80ebff9d389dffb9c557ea128174159832089e"}';
const jBase = await alNt(base, LLAVE);
const jGrupos = await alNt(una.partidas, LLAVE);
const huellas = { sinGrupos: hash(jBase), tallaCortada: hash(jToda), gruposSinManga: hash(jGrupos) };
console.log(`  huellas del JSON: ${JSON.stringify(huellas)}`);
if (LINEA_BASE) comprobar("JSON idéntico a la línea base (sin overrides de manga)", LINEA_BASE === JSON.stringify(huellas), LINEA_BASE);

/* ── 6. 100 piezas < 50 ms ────────────────────────────────────────────── */
console.log("\n— 6. Rendimiento —");
const cien = [partida([renglon(T1, 60, logo("LN9001")), renglon(T2, 40, logo("LN9001"))])];
personalizarPiezas({ partidas: cien }, { partidaId: "par1", sku: SKU1, cantidad: 1 }, { manga: "Corta" });
const t0 = performance.now();
const r100 = personalizarPiezas({ partidas: cien }, { partidaId: "par1", sku: SKU1, cantidad: 25 }, { manga: "Corta", talla: T2 });
const ms = performance.now() - t0;
comprobar("100 piezas: personalizarPiezas < 50 ms", r100.aplicado && ms < 50, `${ms.toFixed(2)} ms`);
comprobar(
  "Σ piezas se conserva (100)",
  r100.partidas.reduce((a, p) => a + p.renglones.reduce((b, r) => b + r.cantidad, 0), 0) === 100,
);

console.log(fallas === 0 ? "\nTODO BIEN" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
