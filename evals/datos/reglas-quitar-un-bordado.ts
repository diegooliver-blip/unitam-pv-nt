import { createHash } from "node:crypto";
import { clavePosicion } from "@/lib/ajuste-logo";
import { TEXTO_INICIAL } from "@/lib/bordado";
import {
  calcularTotales,
  ELECCION_INICIAL,
  type Eleccion,
  type Opciones,
  type Partida,
  type RenglonTalla,
} from "@/lib/calculo";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { cargosDeDigitalizacion } from "@/lib/digitalizacion";
import { gruposDe, separarPiezas } from "@/lib/personalizacion/grupos-de-piezas";
import { lineasDelResumen } from "@/lib/personalizacion/personalizar-piezas";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { precioOficialDe } from "@/lib/precio-de-partida";
import {
  bordadosDeLaPrenda,
  piezasConElBordado,
  quitarDePiezas,
  quitarDeTodas,
  textoDeLoQuitado,
} from "@/lib/quitar-un-bordado";

/* QUITAR UN BORDADO DESDE EL RESUMEN (comentario 20 de sucursal, 2026-12-21).
 * La lógica pura de `quitar-un-bordado.ts` con una prenda REAL del catálogo. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");

/* Una prenda con precio y dos posiciones de logotipo distintas. */
const elegida = PRENDAS.map((p) => {
  const talla = p.tallas.find((t) => precioOficialDe(p.sku, t, "MENUDEO") > 0);
  if (!talla) return null;
  const pos = posicionesDeLaPrenda(p.sku, { soloBordado: true })
    .posiciones.filter((x) => x.estatus !== 2 && !/NO USAR|TEXTO|NOMBRE/i.test(x.descripcion))
    .map((x) => clavePosicion(x));
  const distintas = [...new Set(pos)];
  return distintas.length >= 3 ? { p, talla, pos: distintas } : null;
}).find((x) => x != null);
if (!elegida) throw new Error("Ninguna prenda del catálogo sirve para el ejemplo");
const MODELO = elegida.p.sku;
const T = elegida.talla;
const [P1, P2, P3] = elegida.pos as [string, string, string];
const SKU = `${MODELO}-${T}`;
console.log(`Prenda ${MODELO} talla ${T} · posiciones ${P1}, ${P2}, ${P3}`);

const logo = (clave: string, extra: Partial<Eleccion> = {}): Eleccion => ({
  ...ELECCION_INICIAL,
  logo: clave,
  logoNombre: `LOGO ${clave}`,
  arteDelCliente: false,
  tamano: "chico",
  tipo: "Bordado dry action",
  texto: { ...TEXTO_INICIAL },
  generado: true,
  ...extra,
});
const texto = (t: string): Eleccion => ({
  ...ELECCION_INICIAL,
  modo: "texto",
  logo: "",
  logoNombre: "",
  texto: { ...TEXTO_INICIAL, texto: t },
  generado: true,
});
/* Un arte del cliente: dispara la digitalización (D1, `digitalizacion.ts`). */
const nuevo = logo("ARTE-CLIENTE", { arteDelCliente: true, logoNombre: "data:image/png;base64,AAAA" });
const renglon = (cantidad: number, elecciones: Record<string, Eleccion>): RenglonTalla => ({
  sku: SKU,
  talla: T,
  cantidad,
  precio: precioOficialDe(MODELO, T, "MENUDEO"),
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
  llevaBordado: true,
  renglones,
});
const OPC: Opciones = { surtirParcial: true, prendasDanadas: false, todoMC: false, ivaDesglosado: true, incluirLogo: true, incluirCinta: false };
const total = (ps: Partida[]) => calcularTotales(ps, OPC, "EJERCITO").total;
const juego = (p: Partida) => p.renglones[0]!.elecciones;

/* ── 1. Dos bordados: se quita uno, el otro intacto ─────────────────────── */
console.log("\n— 1. dos bordados, se quita uno —");
const dos = partida([renglon(10, { [P1]: logo("LN9001"), [P2]: logo("LN9002") })]);
const lista = bordadosDeLaPrenda(dos);
comprobar("lista los dos con sus 10 piezas", lista.length === 2 && lista.every((b) => b.piezas === 10));
const otroAntes = hash(juego(dos)[P2]);
const sinUno = quitarDeTodas(dos, lista.find((b) => b.posicion === P1)!);
comprobar("se fue el de " + P1, !(P1 in juego(sinUno)));
comprobar("el otro, intacto (hash igual)", hash(juego(sinUno)[P2]) === otroAntes);
comprobar("la prenda sigue llevando bordado", sinUno.llevaBordado !== false);
comprobar("el total bajó", total([sinUno]) < total([dos]), `${total([dos])} → ${total([sinUno])}`);

/* ── 2. De 3 de 10 piezas → dos líneas ─────────────────────────────────── */
console.log("\n— 2. quitar de 3 de 10 piezas —");
const b1 = lista.find((b) => b.posicion === P1)!;
comprobar("contador por talla: 10 en " + T, piezasConElBordado(dos, b1)[0]?.cantidad === 10);
const tres = quitarDePiezas([dos], "par1", b1, [{ sku: SKU, cantidad: 3 }]);
const p3 = tres.partidas[0]!;
const lineas = lineasDelResumen(p3);
comprobar("se aplicó a 3 piezas", tres.motivo === null && tres.piezas === 3, tres.motivo ?? "");
comprobar(
  "dos líneas: 7 con los dos y 3 sin el de " + P1,
  lineas.length === 2 && lineas.some((l) => l.cantidad === 7) && lineas.some((l) => l.cantidad === 3),
  lineas.map((l) => l.texto).join(" | "),
);
const gs = gruposDe(p3.renglones[0]!);
comprobar(
  "el grupo de 3 no lleva " + P1 + " y sí " + P2,
  gs.some((g) => g.cantidad === 3 && !(P1 in g.elecciones) && P2 in g.elecciones) &&
    gs.some((g) => g.cantidad === 7 && P1 in g.elecciones),
);
comprobar("la lista ya cuenta 7 piezas con ese logo", bordadosDeLaPrenda(p3).find((b) => b.posicion === P1)?.piezas === 7);
comprobar("el pedido de entrada no se tocó", hash(dos) === hash(partida([renglon(10, { [P1]: logo("LN9001"), [P2]: logo("LN9002") })])));
const demas = quitarDePiezas([dos], "par1", b1, [{ sku: SKU, cantidad: 11 }]);
comprobar("pedir más piezas de las que hay no escribe nada", demas.partidas[0] === dos && demas.motivo !== null, demas.motivo ?? "");

/* ── 3. Quitar un texto ────────────────────────────────────────────────── */
console.log("\n— 3. quitar un texto —");
const conTexto = partida([renglon(4, { [P1]: logo("LN9001"), [P3]: texto("JUAN\nPÉREZ") })]);
const bt = bordadosDeLaPrenda(conTexto).find((b) => b.tipo === "texto");
comprobar("el texto se lista con su contenido", bt?.contenido === "JUAN / PÉREZ" && bt.posicion === P3, bt?.contenido);
const sinTexto = quitarDeTodas(conTexto, bt!);
comprobar("se quitó el texto y quedó el logo", !(P3 in juego(sinTexto)) && P1 in juego(sinTexto));

/* ── 4. El único uso de un logo nuevo: su digitalización sale sola ─────── */
console.log("\n— 4. digitalización ligada —");
const conNuevo = partida([renglon(5, { [P1]: nuevo, [P2]: logo("LN9002") })]);
const digAntes = cargosDeDigitalizacion([conNuevo]);
comprobar("con el arte nuevo hay digitalización", digAntes.length === 1, String(digAntes.length));
const bn = bordadosDeLaPrenda(conNuevo).find((b) => b.posicion === P1)!;
const sinNuevo = quitarDeTodas(conNuevo, bn);
comprobar("al quitarlo, la digitalización desaparece", cargosDeDigitalizacion([sinNuevo]).length === 0);
comprobar("y el total baja", total([sinNuevo]) < total([conNuevo]), `${total([conNuevo])} → ${total([sinNuevo])}`);
/* Quitarlo SOLO de algunas piezas: el arte sigue en uso, el cargo se queda. */
const algunas = quitarDePiezas([conNuevo], "par1", bn, [{ sku: SKU, cantidad: 2 }]);
comprobar("quitarlo de 2 de 5: la digitalización sigue", cargosDeDigitalizacion(algunas.partidas).length === 1);

/* ── 5. «De todas» también en los grupos apartados ──────────────────────── */
console.log("\n— 5. grupos apartados —");
const conGrupos: Partida = {
  ...dos,
  renglones: [separarPiezas(renglon(10, { [P1]: logo("LN9001"), [P2]: logo("LN9002") }), 4, true)],
};
comprobar("el ejemplo tiene dos grupos", gruposDe(conGrupos.renglones[0]!).length === 2);
const todas = quitarDeTodas(conGrupos, bordadosDeLaPrenda(conGrupos).find((b) => b.posicion === P1)!);
const r5 = todas.renglones[0]!;
comprobar(
  "ningún grupo conserva " + P1 + " (activo ni apartado)",
  gruposDe(r5).every((g) => !(P1 in g.elecciones)) && !(P1 in r5.elecciones),
);
comprobar("los grupos que quedaron iguales se juntan", gruposDe(r5).length === 1 && gruposDe(r5)[0]!.cantidad === 10);
/* Otro logotipo en la MISMA posición de un grupo es otro bordado: se queda. */
const mixto: Partida = {
  ...dos,
  renglones: [
    (() => {
      const r = separarPiezas(renglon(10, { [P1]: logo("LN9001") }), 4, true);
      const gid = gruposDe(r).find((g) => g.activo)!.id;
      return { ...r, elecciones: { [P1]: logo("LN7777") }, grupoActivo: gid };
    })(),
  ],
};
const bm = bordadosDeLaPrenda(mixto);
comprobar("dos logos distintos en la misma posición se listan aparte", bm.length === 2, bm.map((b) => `${b.contenido}×${b.piezas}`).join(", "));
const sin9001 = quitarDeTodas(mixto, bm.find((b) => b.eleccion.logo === "LN9001")!);
comprobar(
  "quitar LN9001 deja el LN7777 del otro grupo",
  bordadosDeLaPrenda(sin9001).length === 1 && bordadosDeLaPrenda(sin9001)[0]!.eleccion.logo === "LN7777",
);

/* ── 6. Quitar el único → prenda sin bordado ───────────────────────────── */
const uno = partida([renglon(2, { [P1]: logo("LN9001") })]);
const sinNada = quitarDeTodas(uno, bordadosDeLaPrenda(uno)[0]!);
comprobar("el único bordado: la prenda queda sin bordado", sinNada.llevaBordado === false && bordadosDeLaPrenda(sinNada).length === 0);

/* ── 7. Deshacer → hash exacto ─────────────────────────────────────────── */
/* `respaldar(que)` guarda la referencia de las partidas de antes; «Deshacer»
 * las repone tal cual. Las funciones nunca mutan su entrada. */
const respaldo = [dos];
const antes = hash(respaldo);
quitarDeTodas(dos, b1);
quitarDePiezas(respaldo, "par1", b1, [{ sku: SKU, cantidad: 3 }]);
comprobar("deshacer deja el pedido con el hash exacto de antes", hash(respaldo) === antes);

/* ── 8. El texto de la franja ──────────────────────────────────────────── */
const franja = textoDeLoQuitado({
  tipo: "logo",
  contenido: "LOGO LN9001",
  lugar: "Pecho izquierdo",
  piezas: 3,
  totalAntes: 1000,
  totalDespues: 850.5,
});
comprobar(
  "la franja dice qué, dónde, cuántas y el total",
  /^Se quitó el logotipo LOGO LN9001 del pecho izquierdo de 3 piezas · el total pasó de \$1,000\.00 a \$850\.50$/.test(franja),
  franja,
);
const franjaTexto = textoDeLoQuitado({ tipo: "texto", contenido: "JUAN", lugar: "Espalda", piezas: 1, totalAntes: 5, totalDespues: 5 });
comprobar("texto y una pieza", franjaTexto.startsWith("Se quitó el texto «JUAN» del espalda de 1 pieza · el total sigue en"), franjaTexto);

console.log(fallas === 0 ? "\nTODO EN VERDE" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
