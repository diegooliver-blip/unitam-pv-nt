import { PRENDAS } from "@/lib/catalogo-oficial";
import * as GRUPOS from "@/lib/bordado-para-todas";
import { ELECCION_INICIAL, type Partida } from "@/lib/calculo";
import { POSICION_DEFAULT, POSICIONES_PREVIA } from "@/lib/bordado";
import {
  agruparPorFamilia,
  familiaDeBordado,
  llevaBordado,
  marcadasSinBordado,
  marcarBordadoEn,
  origenDelBordado,
  origenGenerado,
  porVerificar,
  replicarBordado,
} from "@/lib/bordado-para-todas";
import { huellasDelPedido, llaveDeEleccion, revisarLoFirmado } from "@/lib/evidencia-preview";
import { posicionesQueNoCaben } from "@/lib/erp/familia";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import {
  fichasConArte,
  podarDecisiones,
  recordarArteVectorial,
} from "@/components/flujo/ficha-del-pedido";
import type { ArteVectorial } from "@/lib/arte-vectorial";
import type { Eleccion } from "@/lib/calculo";

/* Qué prendas llevan bordado, y el mismo bordado para todas, adaptado por
 * familia. La familia es la Clasificacion del ERP (erp/familia.ts) más la manga. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* Prendas reales del catálogo. */
const corta = PRENDAS.filter((p) => p.clase === "PT_PLAYERA" && /corta/i.test(p.manga));
const larga = PRENDAS.find((p) => p.clase === "PT_PLAYERA" && /larga/i.test(p.manga))!;
const bata = PRENDAS.find((p) => p.clase === "PT_BATA")!;
/* Con el volcado real de pvuPosicionPrenda (2026-10-02) la bata YA tiene catálogo
 * (498 de 512 prendas lo tienen). La prenda «sin catálogo» se toma de las 14 que
 * siguen sin posiciones: una hospitalaria JQCS… (PT_HOSPITA), no un calzado. */
const sinCatalogo = PRENDAS.find(
  (p) => p.clase === "PT_HOSPITA" && posicionesDeLaPrenda(p.sku).origen === "sin-datos",
)!;

/** ¿La clave es una posición del catálogo del ERP de esa prenda? */
const delCatalogo = (sku: string, clave: string) =>
  posicionesDeLaPrenda(sku, { soloBordado: true }).posiciones.some(
    (p) => `${p.linea}${p.sublinea}${p.clave}` === clave,
  );

let n = 0;
function partida(
  p: (typeof PRENDAS)[number],
  con?: Record<string, typeof ELECCION_INICIAL>,
): Partida {
  const talla = p.tallas[0] ?? "0M";
  return {
    id: `p${++n}`,
    grupo: `p${n}`,
    modelo: p.sku,
    descripcion: p.descripcion,
    color: p.color,
    genero: p.genero,
    material: p.material,
    mangaBase: p.manga,
    lista: "MENUDEO",
    mc: false,
    express: false,
    costoCintas: 0,
    renglones: [
      {
        sku: `${p.sku}-${talla}`,
        talla,
        cantidad: 3,
        precio: 100,
        manga: "Original",
        recorte: false,
        elecciones: con ?? {},
      },
    ],
  };
}

const pecho = POSICION_DEFAULT.clave;
const espalda = POSICIONES_PREVIA.find((x) => x.nombre === "Espalda")!.clave;
const logo = { ...ELECCION_INICIAL, logo: "IMSS", logoNombre: "IMSS", generado: true };

console.log("\nLleva / no lleva");
{
  const lisa = partida(corta[0]!);
  const bordada = partida(corta[1]!, { [pecho]: logo });
  comprobar("sin marca y sin bordado, no lleva", !llevaBordado(lisa));
  comprobar("sin marca y con bordado, lleva", llevaBordado(bordada));
  const marcada = marcarBordadoEn(lisa, true);
  comprobar(
    "marcada sin bordado cuenta como pendiente",
    marcadasSinBordado([marcada]).length === 1,
  );
  /* 2026-11-23 · sin «Lleva bordado» en el carrito: lo empezado sin posición
   * (estacionado en 4.1) cuenta como pendiente y frena el pago. */
  const empezada = partida(corta[2] ?? corta[0]!, {
    [pecho]: { ...logo, generado: false, sinPosicion: true },
  });
  comprobar(
    "sin marca, logotipo empezado sin posición: lleva y queda pendiente",
    llevaBordado(empezada) && marcadasSinBordado([empezada]).length === 1,
  );
  comprobar("sin marca y lisa, no queda pendiente", marcadasSinBordado([lisa]).length === 0);
  const quitada = marcarBordadoEn(bordada, false);
  comprobar(
    "desmarcar quita los bordados (no se cobra lo que no lleva)",
    !llevaBordado(quitada) && Object.keys(quitada.renglones[0]!.elecciones).length === 0,
  );
}

console.log("\nFamilias");
{
  const a = familiaDeBordado(partida(corta[0]!));
  const b = familiaDeBordado(partida(larga));
  const c = familiaDeBordado(partida(bata));
  comprobar(
    "manga corta y manga larga son familias distintas",
    a.clave !== b.clave,
    `${a.nombre} / ${b.nombre}`,
  );
  comprobar("playera y bata son familias distintas", a.clave !== c.clave);
  comprobar(
    "dos playeras de manga corta, la misma familia",
    agruparPorFamilia([partida(corta[0]!), partida(corta[1]!)]).length === 1,
  );
}

console.log("\nEl mismo bordado para todas");
{
  const origen = partida(corta[0]!, { [pecho]: logo, [espalda]: { ...logo } });
  const hermana = marcarBordadoEn(partida(corta[1]!), true);
  const deOtra = marcarBordadoEn(partida(sinCatalogo), true);
  const lisa = partida(larga);
  const todas = [origen, hermana, deOtra, lisa];
  comprobar(
    "el origen es la primera marcada con bordado",
    origenDelBordado(todas)?.id === origen.id,
  );

  const { partidas: nuevas, reparto } = replicarBordado(todas, origen.id);
  const [, h, o, l] = nuevas;
  comprobar(
    "la hermana de familia recibe las mismas posiciones",
    Object.keys(h!.renglones[0]!.elecciones).sort().join() === [pecho, espalda].sort().join(),
  );
  comprobar(
    "misma familia y origen generado: la hermana hereda «generado» (misma vista previa)",
    Object.values(h!.renglones[0]!.elecciones).every((e) => e.generado) &&
      reparto.find((r) => r.partidas.includes(h!.id))?.heredaGenerado === true,
  );
  comprobar(
    "el origen sigue generado después de aplicar",
    Object.values(nuevas[0]!.renglones[0]!.elecciones).every((e) => e.generado),
  );
  /* 2026-10-14 (Diego): NUNCA A CIEGAS. La prenda sin posiciones en el ERP ya
   * no recibe las del origen: queda «para revisar» con su motivo
   * (`reglas/posiciones-por-familia.md`). Antes (2026-09-29) se copiaban. */
  const rBata = reparto.find((r) => r.familia.clase === sinCatalogo.clase);
  comprobar(
    "la prenda sin catálogo NO recibe posiciones a ciegas",
    Object.keys(o!.renglones[0]!.elecciones).length === 0 && rBata?.como === "por-equivalencia",
  );
  comprobar(
    "queda «para revisar» con su motivo, y sigue pendiente de bordado a la vista",
    Boolean(rBata?.revisar?.some((r) => r.partidaId === o!.id && r.motivo.length > 0)) &&
      marcadasSinBordado(nuevas).some((p) => p.id === o!.id),
  );
  comprobar("la no marcada no se toca", l === lisa);
  comprobar("el reparto dice una línea por familia marcada", reparto.length === 2);
  comprobar(
    "la prenda sin catálogo de posiciones se declara sin verificar",
    rBata?.medidaSinVerificar === true,
  );
}

console.log("\nOtra familia queda por verificar; origen sin generar no hereda");
{
  /* Un polo con catálogo SÍ tiene la espalda: recibe la posición y, como es el
   * mismo logotipo ya generado, queda listo (decisión del negocio 2026-09-29). */
  const polo = PRENDAS.find(
    (p) =>
      posicionesDeLaPrenda(p.sku, { soloBordado: true }).origen === "catalogo-de-la-prenda" &&
      posicionesQueNoCaben({ sku: p.sku, clase: p.clase }, [{ clavePosicion: espalda }]).length ===
        0,
  );
  comprobar("hay un polo con catálogo que admite la espalda", Boolean(polo));
  if (polo) {
    const origen = partida(corta[0]!, { [espalda]: logo });
    const hermana = marcarBordadoEn(partida(corta[1]!), true);
    const otra = marcarBordadoEn(partida(polo), true);
    const { partidas: nuevas, reparto } = replicarBordado([origen, hermana, otra], origen.id);
    const o = nuevas[2]!;
    const r = reparto.find((x) => x.partidas.includes(otra.id));
    /* 2026-10-14: se traduce a la espalda DE SU CATÁLOGO. Si la clave es la
     * misma hereda «generado»; si cambió, el cliente no la ha visto y queda
     * por verificar. */
    const claves = Object.keys(o.renglones[0]!.elecciones);
    comprobar(
      "la de otra familia recibe una espalda de su propio catálogo del ERP",
      claves.length === 1 && delCatalogo(polo.sku, claves[0]!) && r?.como === "por-equivalencia",
      claves.join(),
    );
    const misma = claves[0] === espalda;
    comprobar(
      "hereda «generado» sólo si la clave no cambió",
      Object.values(o.renglones[0]!.elecciones).every((e) => e.generado === misma) &&
        porVerificar(nuevas).some((p) => p.id === o.id) === !misma,
    );
    comprobar("el reparto declara el origen generado", r?.heredaGenerado === true);

    /* Candado 1: sin generar el origen, ninguna copia nace generada. */
    const crudo = partida(corta[0]!, { [espalda]: { ...logo, generado: false } });
    const h2 = marcarBordadoEn(partida(corta[1]!), true);
    comprobar("un origen sin generar no cuenta como generado", !origenGenerado(crudo));
    const sin = replicarBordado([crudo, h2], crudo.id);
    comprobar(
      "origen sin generar: la misma familia NO hereda",
      sin.partidas.every((p) =>
        p.renglones.every((x) => Object.values(x.elecciones).every((e) => !e.generado)),
      ) && sin.reparto.every((x) => !x.heredaGenerado),
    );

    /* Una talla del origen con otro diseño: lo que se copia no es todo lo que
     * el cliente vio, así que tampoco se hereda. */
    const mixto = partida(corta[0]!, { [espalda]: logo });
    mixto.renglones.push({
      ...mixto.renglones[0]!,
      sku: `${mixto.modelo}-OTRA`,
      elecciones: { [espalda]: { ...logo, logo: "OTRO", logoNombre: "OTRO" } },
    });
    comprobar("origen con tallas de distinto diseño no se hereda", !origenGenerado(mixto));
  }
}

console.log("\nLa firma cubre también lo heredado");
{
  const origen = partida(corta[0]!, { [pecho]: logo });
  const hermana = marcarBordadoEn(partida(corta[1]!), true);
  const { partidas: nuevas } = replicarBordado([origen, hermana], origen.id);
  const h = nuevas[1]!;
  const llave = llaveDeEleccion(h.id, h.renglones[0]!.sku, pecho);
  const firmadoSobre = huellasDelPedido(nuevas);
  comprobar("la huella de la firma incluye el bordado heredado", llave in firmadoSobre);
  comprobar(
    "y es la misma que la del origen (misma vista previa)",
    firmadoSobre[llave]?.preview ===
      firmadoSobre[llaveDeEleccion(origen.id, origen.renglones[0]!.sku, pecho)]?.preview,
  );
  const cambiado = nuevas.map((p) =>
    p.id !== h.id
      ? p
      : {
          ...p,
          renglones: p.renglones.map((r) => ({
            ...r,
            elecciones: { [pecho]: { ...r.elecciones[pecho]!, logo: "OTRO", logoNombre: "OTRO" } },
          })),
        },
  );
  const rev = revisarLoFirmado(firmadoSobre, huellasDelPedido(cambiado));
  comprobar(
    "cambiar después un heredado invalida la firma, en esa llave",
    rev.invalida && rev.llaves.includes(llave),
  );
}

console.log("\nLa posición de la familia manda en su familia");
{
  const origen = partida(corta[0]!, { [pecho]: logo });
  const bataConEspalda = partida(bata, {
    [espalda]: {
      ...ELECCION_INICIAL,
      modo: "texto",
      texto: { ...ELECCION_INICIAL.texto, texto: "X" },
    },
  });
  const otraBata = marcarBordadoEn(partida(bata), true);
  const { partidas: nuevas, reparto } = replicarBordado(
    [origen, bataConEspalda, otraBata],
    origen.id,
  );
  comprobar(
    "las dos batas quedan en la espalda, iguales entre sí",
    nuevas.slice(1).every((p) => Object.keys(p.renglones[0]!.elecciones).join() === espalda),
  );
  comprobar(
    "con el diseño del origen",
    nuevas.slice(1).every((p) => p.renglones[0]!.elecciones[espalda]?.logo === "IMSS"),
  );
  comprobar(
    "y el reparto lo declara",
    reparto.find((r) => r.familia.clase === "PT_BATA")?.como === "de-la-familia",
  );
}

console.log("\nSin posición en el catálogo de la prenda, no se hereda ni se inventa");
{
  /* El NT busca la posición por tipo de prenda y talla exactos, sin herencia
   * (UscPedidosEdit.cs:2415, :2469-2489, :2367-2388). Un polo con catálogo que
   * no tiene ninguna de las posiciones del origen no recibe una por omisión. */
  /* Desde el volcado real (2026-10-02) también las batas tienen catálogo y a
   * la primera le falta el pecho: hay que pedir un POLO de verdad (otra familia
   * que el origen, que es bata), o sale una bata de la misma familia y no hay reparto. */
  const polo = PRENDAS.find(
    (p) =>
      p.clase === "PT_PLAYERA" &&
      posicionesDeLaPrenda(p.sku, { soloBordado: true }).origen === "catalogo-de-la-prenda" &&
      posicionesQueNoCaben({ sku: p.sku, clase: p.clase }, [{ clavePosicion: pecho }]).length > 0,
  );
  comprobar("hay un polo con catálogo que no tiene el pecho izquierdo", Boolean(polo));
  if (polo) {
    const derecho = POSICIONES_PREVIA.find((x) => x.nombre === "Pecho derecho")!.clave;
    const origen = partida(bata, { [pecho]: logo, [derecho]: { ...logo } });
    const destino = marcarBordadoEn(partida(polo), true);
    const { partidas: nuevas, reparto } = replicarBordado([origen, destino], origen.id);
    const r = reparto.find((x) => x.partidas.includes(destino.id));
    /* El NT busca la posición exacta por tipo de prenda y la rechazaría: por
     * eso se AVISA. Pero el pedido ya no deja al polo sin bordado. */
    /* 2026-10-14: ninguna posición fuera de su catálogo. O se traduce a las
     * suyas, o queda «para revisar» con motivo. */
    const claves = Object.keys(nuevas[1]!.renglones[0]!.elecciones);
    const paraRevisar = r?.revisar?.find((x) => x.partidaId === destino.id);
    comprobar(
      "el polo sólo recibe posiciones de su catálogo, o queda para revisar con motivo",
      r?.como === "por-equivalencia" &&
        (paraRevisar
          ? claves.length === 0 && paraRevisar.motivo.length > 0
          : claves.length > 0 && claves.every((c) => delCatalogo(polo.sku, c))),
      paraRevisar?.motivo ?? claves.join(),
    );
  }
}

console.log("\nPagar llena solo las vacías (soloVacias)");
{
  /* «Pagar ahora» con un bordado generado y prendas marcadas sin bordado: las
   * vacías reciben el logotipo del origen; una que ya lleva OTRO logotipo no se
   * pisa (`routes/index.tsx`, `pagar`). */
  const origen = partida(corta[0]!, { [pecho]: logo });
  const otroLogo = { ...logo, logo: "PEMEX", logoNombre: "PEMEX" };
  const conSuyo = partida(corta[1]!, { [espalda]: otroLogo });
  const vacia = marcarBordadoEn(partida(bata), true);
  const { partidas: nuevas } = replicarBordado([origen, conSuyo, vacia], origen.id, {
    soloVacias: true,
  });
  comprobar(
    "la que ya llevaba otro logotipo lo conserva",
    Object.values(nuevas[1]!.renglones[0]!.elecciones).every((e) => e.logo === "PEMEX"),
  );
  comprobar(
    "la vacía recibe el logotipo del origen en posiciones de su catálogo",
    Object.values(nuevas[2]!.renglones[0]!.elecciones).length > 0 &&
      Object.entries(nuevas[2]!.renglones[0]!.elecciones).every(
        ([c, e]) => e.logo === "IMSS" && delCatalogo(bata.sku, c),
      ),
  );
}

console.log("\nSin origen no se copia nada");
{
  const a = marcarBordadoEn(partida(corta[0]!), true);
  const r = replicarBordado([a], a.id);
  comprobar("sin bordado definido el reparto sale vacío", r.reparto.length === 0);
}

console.log("\nEl vector del cierre se busca por el arte, no por el lugar");
{
  /* «El mismo logotipo en todas» deja la copia con SU tamaño: la ficha la
   * agrupa aparte (arte × tamaño × técnica) y sus lugares nunca pasaron por el
   * trazo. El cierre tiene que encontrar el vector del origen y reescalarlo. */
  const foto = `data:image/png;base64,${"iVBORw0KGgo".padEnd(400, "A")}`;
  const medida = (anchoCm: number, altoCm: number) =>
    ({ anchoCm, altoCm, posicionAjuste: "" }) as unknown as Eleccion["arte"];
  const delCliente = { ...logo, logo: "ARTE-CLIENTE", logoNombre: foto, arteDelCliente: true };
  const origen = { ...delCliente, tamano: "chico" as const, arte: medida(8, 4) };
  const copia = { ...delCliente, tamano: "grande" as const, arte: medida(20, 10) };
  const p = partida(corta[0]!, { [pecho]: origen, [espalda]: copia });
  const vector = {
    vector: {
      svg: '<svg width="80mm" height="40mm" viewBox="0 0 80 40"></svg>',
      anchoMm: 80,
      altoMm: 40,
      nodos: 1,
      capas: [],
    },
  } as unknown as ArteVectorial;
  recordarArteVectorial(p.id, pecho, vector);
  const conArte = fichasConArte([p]);
  comprobar("la copia a otro tamaño sale como otro logotipo", conArte.length === 2);
  const deLaCopia = conArte.find((f) => f.logotipo.eleccion.tamano === "grande")?.arte;
  comprobar(
    "la copia encuentra el vector del origen",
    deLaCopia?.estado === "vector",
    deLaCopia?.estado,
  );
  comprobar(
    "y lo declara a SU medida (200 × 100 mm), no a la del origen",
    deLaCopia?.estado === "vector" &&
      deLaCopia.arte.vector.anchoMm === 200 &&
      deLaCopia.arte.vector.altoMm === 100 &&
      deLaCopia.arte.vector.svg.includes('width="200mm" height="100mm"'),
  );
  const delOrigen = conArte.find((f) => f.logotipo.eleccion.tamano === "chico")?.arte;
  comprobar(
    "el origen conserva su vector a su medida",
    delOrigen?.estado === "vector" && delOrigen.arte.vector.anchoMm === 80,
  );
  podarDecisiones([p.id]);
  comprobar(
    "podar con la partida viva no tira su vector",
    fichasConArte([p]).every((f) => f.arte.estado === "vector"),
  );

  /* Sin nada anotado y con la foto en el pedido: el cierre la vuelve a trazar. */
  const retomada = partida(corta[0]!, { [pecho]: origen });
  const perdido = fichasConArte([retomada])[0]?.arte;
  comprobar(
    "sin vector anotado y con foto, es reconstruible",
    perdido?.estado === "sin-portal" && perdido.reconstruible,
  );

  /* Un logotipo del catálogo del ERP no es «sin vector»: ya está en el NT. */
  const catalogo = partida(corta[0]!, { [pecho]: { ...logo, generado: false } });
  const delErp = fichasConArte([catalogo])[0]?.arte;
  comprobar(
    "el logotipo del catálogo sale como catálogo, con su código",
    delErp?.estado === "catalogo" && delErp.codigo === "IMSS",
    delErp?.estado,
  );
}

console.log("\nMisma familia no es mismo catálogo (2026-11-18)");
{
  /* La bata BACSCC0D0304D es PT_RESTAUR, como la filipina FICSCV0L2808C, pero su
   * catálogo del ERP no trae la 0803QQ (pecho izquierdo de la filipina): antes la
   * recibía tal cual («del-origen») y no se dibujaba ni la aceptaba el NT. Ahora
   * se traduce a una posición de SU catálogo.
   *
   * 2026-12-04 · bitácora de ingenieros, PRE-01: el origen era la filipina
   * FICSCC0L2808U. Su descripción ya sale de IV00101 («FILIPINA BASICA UNISEX ML
   * CUELLO CRUZADO…») y ese ML la pasa a la familia de manga larga: dejó de ser
   * hermana de la bata, que no declara manga. El caso se prueba con la
   * FICSCV0L2808C, que sí comparte familia con la bata y sí trae la 0803QQ. */
  const filiML = PRENDAS.find((p) => p.sku === "FICSCC0L2808U");
  const fili = PRENDAS.find((p) => p.sku === "FICSCV0L2808C");
  const bataR = PRENDAS.find((p) => p.sku === "BACSCC0D0304D");
  if (!fili || !bataR || !filiML)
    comprobar("existen FICSCV0L2808C, FICSCC0L2808U y BACSCC0D0304D", false);
  else {
    comprobar(
      "la filipina ML del ERP es de manga larga: otra familia que la bata",
      familiaDeBordado(partida(filiML)).manga === "Larga" &&
        familiaDeBordado(partida(filiML)).clave !== familiaDeBordado(partida(bataR)).clave,
      familiaDeBordado(partida(filiML)).clave,
    );
    comprobar("el origen trae la 0803QQ en su catálogo", delCatalogo(fili.sku, "0803QQ"));
    const o = partida(fili, { "0803QQ": { ...logo } });
    const h = marcarBordadoEn(partida(bataR), true);
    comprobar(
      "son de la misma familia de bordado",
      familiaDeBordado(o).clave === familiaDeBordado(h).clave,
    );
    comprobar("la bata no trae la 0803QQ en su catálogo", !delCatalogo(bataR.sku, "0803QQ"));
    const [, hb] = replicarBordado([o, h], o.id).partidas;
    const puestas = Object.keys(hb!.renglones[0]!.elecciones);
    comprobar(
      "la hermana recibe una posición de SU catálogo, no la del origen",
      puestas.length === 1 && puestas[0] !== "0803QQ" && delCatalogo(bataR.sku, puestas[0]!),
      puestas.join(),
    );
  }
}

/* GRUPOS DE PIEZAS (orden de Diego, 2026-12-09): «a todas» escribe en el grupo
 * ACTIVO de cada talla del destino y NUNCA pisa ni borra los apartados; la
 * prenda con grupos lo dice en su ficha (`AVISO_DE_GRUPOS`). */
console.log("\nGrupos de piezas: sólo el grupo en edición, los apartados intactos");
{
  const o = partida(corta[0]!, { [pecho]: logo });
  const lisa = partida(corta[1]!);
  const apartado = { id: "g2", cantidad: 1, elecciones: { [pecho]: { ...{ ...logo, logo: "PEMEX", logoNombre: "PEMEX" } } } };
  const d = {
    ...lisa,
    renglones: lisa.renglones.map((r) => ({ ...r, grupos: [apartado], grupoActivo: "g1" })),
  };
  const sinGrupos = { ...lisa, id: "sin-grupos" };
  const res = replicarBordado([o, d, sinGrupos].map((p) => marcarBordadoEn(p, true)), o.id);
  const puesta = res.partidas.find((p) => p.id === d.id)!;
  const r = puesta.renglones[0]!;
  comprobar("el grupo activo del destino recibe el logotipo del origen", Object.values(r.elecciones).some((e) => e.logo === logo.logo), JSON.stringify(Object.keys(r.elecciones)));
  comprobar("el grupo apartado queda INTACTO (misma referencia, mismas piezas)", r.grupos?.length === 1 && r.grupos[0] === apartado && r.grupoActivo === "g1");
  comprobar("la cantidad de la talla no se mueve", r.cantidad === lisa.renglones[0]!.cantidad);
  const leyendas = (puesta.noAplicado ?? []).map(GRUPOS.leyendaDeRestriccion);
  comprobar("la ficha dice «tiene grupos de piezas: se aplicó sólo al grupo en edición»", leyendas.some((l) => /tiene grupos de piezas: se aplicó sólo al grupo en edición$/.test(l)), leyendas.join(" | "));
  const otra = res.partidas.find((p) => p.id === "sin-grupos")!;
  comprobar("una prenda SIN grupos no lleva ese aviso", !(otra.noAplicado ?? []).includes(GRUPOS.AVISO_DE_GRUPOS));
  comprobar("el origen tampoco", !(res.partidas.find((p) => p.id === o.id)!.noAplicado ?? []).includes(GRUPOS.AVISO_DE_GRUPOS));
  const desmarcada = GRUPOS.marcarBordadoEn(puesta, false);
  comprobar("desmarcar vacía el grupo activo y NO borra el apartado", Object.keys(desmarcada.renglones[0]!.elecciones).length === 0 && desmarcada.renglones[0]!.grupos?.[0] === apartado);
  comprobar("y la prenda sigue llevando bordado (el del grupo apartado se cobra)", desmarcada.llevaBordado === true && GRUPOS.tieneBordadoDefinido(desmarcada));
  const soloApartado = { ...d, llevaBordado: undefined } as unknown as Partida;
  comprobar("bordado sólo en un grupo apartado: la prenda lleva bordado", GRUPOS.llevaBordado(soloApartado) && GRUPOS.tieneBordadoDefinido(soloApartado));
  const quitada = GRUPOS.sinBordadoEn(puesta, Object.keys(r.elecciones)[0] ?? "");
  comprobar("quitar el bordado del grupo en edición no toca el apartado ni apaga la prenda", quitada.renglones[0]!.grupos?.[0] === apartado && quitada.llevaBordado !== false);
}

console.log(fallas === 0 ? "\nBordado para todas: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
