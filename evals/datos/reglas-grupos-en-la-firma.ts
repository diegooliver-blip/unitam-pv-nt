import { PRENDAS } from "@/lib/catalogo-oficial";
import { ELECCION_INICIAL, type Eleccion, type Partida, type RenglonTalla } from "@/lib/calculo";
import { POSICION_DEFAULT } from "@/lib/bordado";
import { bordadosParaFirmarDe } from "@/lib/bordados-para-firmar";
import {
  huellaDeParams,
  paramsDeLaFirma,
  revisarFirma,
  type EntradaDeParams,
} from "@/lib/evidencia-preview";
import { conParcheEnElLogotipo } from "@/lib/personalizacion/escribir-en-el-logotipo";
import { activarGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import { esLogoNuevo, llaveDelLogoNuevo, logosNuevosDelPedido } from "@/lib/erp/plan-json";

/* GRUPOS DE PIEZAS EN LO FIRMADO (orden de Diego, 2026-12-09). La lista de
 * bordados que se firma ve TODOS los grupos de cada talla, con sus piezas; y lo
 * que es del LOGOTIPO (datos del alta, solicitud cerrada) se escribe en todos
 * sus usos, también en los grupos apartados. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const prenda = PRENDAS.find((p) => p.tallas.includes("CH") && p.tallas.includes("XL"));
if (!prenda) throw new Error("Ninguna prenda del catálogo tiene CH y XL");
const POS = POSICION_DEFAULT.clave;
const logo = (clave: string): Eleccion => ({ ...ELECCION_INICIAL, logo: clave, logoNombre: clave });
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
const entrada = (partidas: Partida[]): EntradaDeParams => ({
  bordados: bordadosParaFirmarDe(partidas),
  cantidades: partidas.flatMap((p) =>
    p.renglones.map((r) => ({ sku: r.sku, talla: r.talla, cantidad: r.cantidad })),
  ),
  tela: { tipo: null, colorClave: null, colorHex: null, procedencia: "PENDIENTE" },
  total: { moneda: "MXN", subtotal: 1000, tasaIva: 0.16, iva: 160, total: 1160, origen: "calculado-en-la-tablet" },
} as EntradaDeParams);
const hex = async (ps: Partida[]) => (await huellaDeParams(paramsDeLaFirma(entrada(ps)))).hex;

async function main() {
  /* CH: 10 piezas → 7 con LOGO-A (grupo activo g1) y 3 con LOGO-B (apartado g2). */
  const ch = (apartado: Record<string, Eleccion>, piezas = 3): RenglonTalla => ({
    ...renglon("CH", 10, { [POS]: logo("LOGO-A") }),
    grupos: [{ id: "g2", cantidad: piezas, elecciones: apartado }],
    grupoActivo: "g1",
  });
  const pedido = [partida([ch({ [POS]: logo("LOGO-B") }), renglon("XL", 5, { [POS]: logo("LOGO-A") })])];

  console.log("\nLa lista que se firma ve todos los grupos");
  const lista = bordadosParaFirmarDe(pedido);
  const deCH = lista.filter((b) => b.talla === "CH");
  comprobar("CH lista sus DOS grupos", deCH.length === 2, JSON.stringify(deCH.map((b) => [b.grupo, b.logo, b.piezas])));
  comprobar("el grupo activo: LOGO-A en 7 piezas", deCH.some((b) => b.grupo === "g1" && b.logo === "LOGO-A" && b.piezas === 7));
  comprobar("el grupo apartado: LOGO-B en 3 piezas", deCH.some((b) => b.grupo === "g2" && b.logo === "LOGO-B" && b.piezas === 3));
  const deXL = lista.filter((b) => b.talla === "XL");
  comprobar("una talla sin grupos sale como siempre (sin `grupo` ni `piezas`)", deXL.length === 1 && !("grupo" in deXL[0]!) && !("piezas" in deXL[0]!));
  const params = paramsDeLaFirma(entrada(pedido));
  comprobar("los dos grupos entran al params.json que se hashea", params.bordados.filter((b) => b.talla === "CH" && b.piezas != null).length === 2);

  console.log("\nCambiar un grupo APARTADO cambia la huella y tira la firma");
  const base = await hex(pedido);
  const otroLogo = [partida([ch({ [POS]: logo("LOGO-C") }), pedido[0]!.renglones[1]!])];
  comprobar("otro logotipo en el grupo apartado: otra huella", (await hex(otroLogo)) !== base);
  const otrasPiezas = [partida([ch({ [POS]: logo("LOGO-B") }, 4), pedido[0]!.renglones[1]!])];
  comprobar("pasar una pieza de un grupo al otro: otra huella (el total de la talla no cambió)", (await hex(otrasPiezas)) !== base);
  const sinApartado = [partida([ch({}), pedido[0]!.renglones[1]!])];
  comprobar("quitarle el bordado al grupo apartado: otra huella", (await hex(sinApartado)) !== base);
  const rev = revisarFirma({ firmadoCon: params, ahora: paramsDeLaFirma(entrada(otroLogo)), hayTrazo: true });
  comprobar("la revisión pide volver a firmar y dice qué cambió", rev.hayQueVolverAFirmar && Boolean(rev.aviso), rev.aviso ?? "");
  const revPiezas = revisarFirma({ firmadoCon: params, ahora: paramsDeLaFirma(entrada(otrasPiezas)), hayTrazo: true });
  comprobar("mover piezas entre grupos también, y lo nombra", revPiezas.hayQueVolverAFirmar && Boolean(revPiezas.aviso), revPiezas.aviso ?? "");
  const activado = [partida([activarGrupo(pedido[0]!.renglones[0]!, "g2"), pedido[0]!.renglones[1]!])];
  comprobar("cambiar de grupo en el estudio NO cambia la huella", (await hex(activado)) === base);

  console.log("\nCompatibilidad: un pedido sin grupos firma lo mismo que antes");
  const viejo = [partida([renglon("CH", 10, { [POS]: logo("LOGO-A") })])];
  const pv = paramsDeLaFirma(entrada(viejo));
  comprobar("ningún bordado trae `grupo` ni `piezas`", pv.bordados.every((b) => !("grupo" in b) && !("piezas" in b)));

  console.log("\nLo que es del LOGOTIPO se escribe en todos los grupos");
  const nuevo: Eleccion = { ...ELECCION_INICIAL, arteDelCliente: true, logo: "ARTE", logoNombre: "data:image/png;base64,AAAA" };
  const conNuevo = [
    partida([
      { ...renglon("CH", 10, { [POS]: logo("LOGO-A") }), grupos: [{ id: "g2", cantidad: 3, elecciones: { [POS]: nuevo } }], grupoActivo: "g1" },
      renglon("XL", 5, { [POS]: nuevo }),
    ]),
  ];
  const llave = llaveDelLogoNuevo(nuevo);
  const esEste = (e: Eleccion) => esLogoNuevo(e) && llaveDelLogoNuevo(e) === llave;
  comprobar("el logotipo nuevo del grupo apartado sí aparece entre las altas", logosNuevosDelPedido(conNuevo).some((l) => l.llave === llave));
  const escritas = conParcheEnElLogotipo(conNuevo, esEste, () => ({ descripcion: "LOGO DE PRUEBA", solicitudCerrada: "h1" }));
  const [rCH, rXL] = escritas[0]!.renglones as [RenglonTalla, RenglonTalla];
  comprobar("llega al grupo APARTADO de CH sin activarlo", rCH.grupos?.[0]?.elecciones[POS]?.descripcion === "LOGO DE PRUEBA" && rCH.grupos[0].elecciones[POS]?.solicitudCerrada === "h1");
  comprobar("y a la talla sin grupos", rXL.elecciones[POS]?.descripcion === "LOGO DE PRUEBA");
  comprobar("no toca el otro logotipo del grupo activo", rCH.elecciones === conNuevo[0]!.renglones[0]!.elecciones);
  comprobar("no mueve grupos ni piezas", rCH.grupoActivo === "g1" && rCH.grupos?.[0]?.cantidad === 3 && rCH.cantidad === 10);
  comprobar("sin coincidencias devuelve LAS MISMAS partidas", conParcheEnElLogotipo(conNuevo, () => false, () => ({ descripcion: "x" })) === conNuevo);
  comprobar("un parche `null` no escribe", conParcheEnElLogotipo(conNuevo, esEste, () => null) === conNuevo);

  console.log(fallas === 0 ? "\nGRUPOS EN LA FIRMA: todo en orden" : `\nGRUPOS EN LA FIRMA: ${fallas} falla(s)`);
  process.exit(fallas === 0 ? 0 : 1);
}
void main();
