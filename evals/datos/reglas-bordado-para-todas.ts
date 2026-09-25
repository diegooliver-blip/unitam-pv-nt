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
  replicarBordado,
} from "@/lib/bordado-para-todas";
import { posicionesQueNoCaben } from "@/lib/erp/familia";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";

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
  const deOtra = marcarBordadoEn(partida(bata), true);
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
    "lo copiado nace sin generar (la vista previa y la firma se vuelven a pedir)",
    nuevas.every((p) =>
      p.renglones.every((r) => Object.values(r.elecciones).every((e) => !e.generado)),
    ),
  );
  comprobar(
    "la bata sin catálogo de posiciones no hereda las del origen (el NT la bloquea)",
    Object.keys(o!.renglones[0]!.elecciones).length === 0 &&
      reparto.find((r) => r.familia.clase === "PT_BATA")?.como === "sin-posicion",
  );
  comprobar("la no marcada no se toca", l === lisa);
  comprobar("el reparto dice una línea por familia marcada", reparto.length === 2);
  comprobar(
    "la bata sin catálogo de posiciones se declara sin verificar",
    reparto.find((r) => r.familia.clase === "PT_BATA")?.medidaSinVerificar === true,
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
  const polo = PRENDAS.find(
    (p) =>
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
    comprobar(
      "el polo queda sin posición (no hereda la de la bata ni la de por omisión)",
      Object.keys(nuevas[1]!.renglones[0]!.elecciones).length === 0,
    );
    comprobar(
      "el reparto lo declara «sin posición»",
      r?.como === "sin-posicion" && r.posiciones.length === 0,
    );
    comprobar(
      "y el polo sigue marcado como pendiente de bordado",
      marcadasSinBordado(nuevas).some((p) => p.id === destino.id),
    );
  }
}

console.log("\nSin origen no se copia nada");
{
  const a = marcarBordadoEn(partida(corta[0]!), true);
  const r = replicarBordado([a], a.id);
  comprobar("sin bordado definido el reparto sale vacío", r.reparto.length === 0);
}

console.log(fallas === 0 ? "\nBordado para todas: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
