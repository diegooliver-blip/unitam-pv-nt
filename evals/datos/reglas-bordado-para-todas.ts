import { PRENDAS } from "@/lib/catalogo-oficial";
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
  /* DECISIÓN DEL NEGOCIO (2026-09-29): el mismo logotipo va a TODAS las
   * prendas. La prenda sin catálogo recibe las mismas posiciones, lista, y se
   * avisa que su posición no está confirmada (antes quedaba sin bordado). */
  const rBata = reparto.find((r) => r.familia.clase === sinCatalogo.clase);
  comprobar(
    "la prenda sin catálogo recibe las mismas posiciones del origen",
    Object.keys(o!.renglones[0]!.elecciones).sort().join() === [pecho, espalda].sort().join() &&
      rBata?.como === "misma-posicion",
  );
  comprobar(
    "y queda lista (generada), sin «verifica este bordado»",
    Object.values(o!.renglones[0]!.elecciones).every((e) => e.generado) &&
      !porVerificar(nuevas).some((p) => p.id === o!.id),
  );
  comprobar("y se avisa que su posición está sin confirmar", rBata?.posicionSinValidar === true);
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
    comprobar(
      "la de otra familia recibe la posición ya generada",
      Object.keys(o.renglones[0]!.elecciones).join() === espalda &&
        Object.values(o.renglones[0]!.elecciones).every((e) => e.generado),
    );
    comprobar("el reparto la declara heredada", r?.heredaGenerado === true);
    comprobar(
      "su catálogo confirma la espalda: sin aviso de posición",
      r?.posicionSinValidar === false,
    );
    comprobar("nadie queda «Verifica este bordado»", porVerificar(nuevas).length === 0);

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
    comprobar(
      "el polo recibe el mismo logotipo en las mismas posiciones",
      Object.keys(nuevas[1]!.renglones[0]!.elecciones).sort().join() ===
        [pecho, derecho].sort().join(),
    );
    comprobar(
      "el reparto lo declara «misma posición» y sin confirmar en su catálogo",
      r?.como === "misma-posicion" && r.posicionSinValidar === true,
    );
    comprobar(
      "y el polo ya no queda pendiente de bordado",
      !marcadasSinBordado(nuevas).some((p) => p.id === destino.id),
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
    "la vacía recibe el logotipo del origen, lista",
    Object.values(nuevas[2]!.renglones[0]!.elecciones).length > 0 &&
      Object.values(nuevas[2]!.renglones[0]!.elecciones).every(
        (e) => e.logo === "IMSS" && e.generado,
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

console.log(fallas === 0 ? "\nBordado para todas: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
