import { PRENDAS } from "@/lib/catalogo-oficial";
import {
  ELECCION_INICIAL,
  bordadosDe,
  calcularTotales,
  costoBordadoDe,
  precioDeUnBordado,
  type Eleccion,
  type Opciones,
  type Partida,
  type RenglonTalla,
} from "@/lib/calculo";
import { POSICION_DEFAULT } from "@/lib/bordado";
import {
  activarGrupo,
  cambiarCantidadDeGrupo,
  claveDeEdicion,
  firmaDeElecciones,
  fueraDelGrupoEnEdicion,
  fusionarIguales,
  gruposDe,
  hayIguales,
  motivoPorTopeDeRenglones,
  partidaPorGrupos,
  quitarGrupo,
  reajustar,
  renglonesPorGrupo,
  renglonesQueViajan,
  resumenDeGrupos,
  reviveConCopia,
  separables,
  separarPiezas,
  sufijosDeSubpartida,
  tallaEnEdicion,
  tieneGrupos,
  TOPE_DE_RENGLONES_POR_PARTIDA,
  yaNoCabeOtroGrupo,
} from "@/lib/personalizacion/grupos-de-piezas";
import { conModeloNuevo, sinTalla } from "@/lib/edicion-pedido";
import { readFileSync } from "node:fs";

/* GRUPOS DE PIEZAS (orden de Diego, 2026-12-09): una talla se parte en grupos
 * por cantidad, cada uno con su personalización. El ejemplo de la orden, tal
 * cual: 30 prendas, 10 CH, 10 0L y 10 XL → 3 CH / 7 CH / 10 0L / 8 XL / 1 XL / 1 XL. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const TALLAS = ["CH", "0L", "XL"] as const;
const prenda = PRENDAS.find((p) => TALLAS.every((t) => p.tallas.includes(t)));
if (!prenda) throw new Error("Ninguna prenda del catálogo tiene CH, 0L y XL");

const logo = (clave: string): Eleccion => ({ ...ELECCION_INICIAL, logo: clave, logoNombre: clave });
const texto = (t: string): Eleccion => ({
  ...ELECCION_INICIAL,
  modo: "texto",
  texto: { ...ELECCION_INICIAL.texto, texto: t },
});
const POS = POSICION_DEFAULT;
const A = { [POS]: logo("LOGO-A") };
const B = { [POS]: logo("LOGO-B") };
const C = { [POS]: logo("LOGO-C") };
const T = { [POS]: texto("JUAN") };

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
/** Escribe en el grupo activo, como hace el estudio (`r.elecciones`). */
const poner = (r: RenglonTalla, elecciones: Record<string, Eleccion>): RenglonTalla => ({
  ...r,
  elecciones,
});
const suma = (r: RenglonTalla) => gruposDe(r).reduce((a, g) => a + g.cantidad, 0);
const cantidades = (r: RenglonTalla) =>
  gruposDe(r)
    .map((g) => g.cantidad)
    .join("/");

console.log("\nCOMPATIBILIDAD · un pedido de antes es «un grupo por todo»");
{
  const viejo = partida([renglon("CH", 10, A), renglon("0L", 10, A), renglon("XL", 10, A)]);
  const g = gruposDe(viejo.renglones[0]!);
  comprobar(
    "sin `grupos`: un solo grupo con todas las piezas",
    g.length === 1 && g[0]!.cantidad === 10,
  );
  comprobar("no «tiene grupos»", !viejo.renglones.some(tieneGrupos));
  comprobar(
    "abrir los grupos devuelve LOS MISMOS renglones",
    renglonesPorGrupo(viejo.renglones) === viejo.renglones,
  );
  comprobar("y la misma partida", partidaPorGrupos(viejo) === viejo);
  comprobar("la `key` del estudio no cambia", claveDeEdicion(viejo) === "");
  comprobar(
    "sin talla en edición el estudio escribe en todas",
    !fueraDelGrupoEnEdicion(viejo, viejo.renglones[1]!),
  );
  const unit = precioDeUnBordado(A[POS]!, POS, "MENUDEO");
  comprobar(
    "cobra el bordado × 30 piezas, como siempre",
    Math.abs(costoBordadoDe(viejo) - unit * 30) < 0.001,
    `${costoBordadoDe(viejo)}`,
  );
  const sub = sufijosDeSubpartida(
    viejo.renglones.map((r, i) => ({ partidaOrdinal: 1, renglonOrdinal: i + 1, sku: r.sku })),
    () => [],
  );
  comprobar(
    "al NT: sin SKU repetida no hay sub-partida (num_part de siempre)",
    sub({ partidaOrdinal: 1, renglonOrdinal: 1, sku: "x" }) === "",
  );
}

console.log("\nEL EJEMPLO DE DIEGO · 10 CH, 10 0L, 10 XL → 3/7 · 10 · 8/1/1");
let ch = renglon("CH", 10);
let l0 = renglon("0L", 10);
let xl = renglon("XL", 10);
{
  /* CH: las 10 llevan B; se separan 3 y a ésas se les pone A. */
  ch = poner(ch, B);
  ch = separarPiezas(ch, 3);
  comprobar(
    "separar 3 de CH: el grupo nuevo queda activo y sin bordado",
    gruposDe(ch).find((g) => g.activo)?.cantidad === 3 &&
      gruposDe(ch).find((g) => g.activo)?.firma === "",
  );
  ch = poner(ch, A);
  comprobar(
    "CH queda 7 con B y 3 con A",
    cantidades(ch) === "7/3" && suma(ch) === 10,
    cantidades(ch),
  );
  /* 0L: las 10 con C, sin grupos. */
  l0 = poner(l0, C);
  /* XL: 8 con texto, 1 con C, 1 sin nada. */
  xl = poner(xl, T);
  xl = poner(separarPiezas(xl, 1), C);
  xl = activarGrupo(xl, "g1");
  xl = separarPiezas(xl, 1);
  comprobar(
    "XL queda 8/1/1 y suma 10",
    cantidades(xl) === "8/1/1" && suma(xl) === 10,
    cantidades(xl),
  );
  comprobar(
    "un grupo de XL va sin personalizar",
    gruposDe(xl).filter((g) => g.firma === "").length === 1,
  );
}
const pedido = partida([ch, l0, xl]);
{
  const resumen = resumenDeGrupos(pedido);
  comprobar(
    "resumen",
    resumen ===
      "CH: 7 con logotipo A · 3 con logotipo B · 0L: 10 con logotipo C · XL: 8 con texto · 1 con logotipo C · 1 sin bordado",
    resumen,
  );
  const abiertos = renglonesPorGrupo(pedido.renglones);
  comprobar(
    "se abre en 6 renglones (3/7/10/8/1/1)",
    abiertos.length === 6,
    abiertos.map((r) => `${r.talla}:${r.cantidad}`).join(" "),
  );
  comprobar("las piezas siguen siendo 30", abiertos.reduce((a, r) => a + r.cantidad, 0) === 30);
  comprobar(
    "ningún renglón abierto arrastra `grupos`",
    abiertos.every((r) => !("grupos" in r) && !("grupoActivo" in r)),
  );
  comprobar(
    "la partida guardada sigue con 3 tallas y sus cantidades",
    pedido.renglones.map((r) => r.cantidad).join() === "10,10,10",
  );
  /* MONTOS: cada bordado × las piezas de SU grupo. */
  const u = (e: Record<string, Eleccion>) => precioDeUnBordado(e[POS]!, POS, "MENUDEO");
  const esperado = 7 * u(B) + 3 * u(A) + 10 * u(C) + 8 * u(T) + 1 * u(C);
  comprobar(
    "el bordado cobra por grupo (la pieza sin bordado no cobra)",
    Math.abs(costoBordadoDe(pedido) - esperado) < 0.001,
    `${costoBordadoDe(pedido)} vs ${esperado}`,
  );
  comprobar(
    "5 bordados distintos cuentan (no sólo los del grupo activo)",
    bordadosDe(pedido).length === 5,
    `${bordadosDe(pedido).length}`,
  );
  const opciones: Opciones = {
    surtirParcial: false,
    prendasDanadas: false,
    todoMC: false,
    ivaDesglosado: false,
    incluirLogo: true,
    incluirCinta: false,
  };
  const tot = calcularTotales([pedido], opciones, "NORTE");
  const totAbierto = calcularTotales([partidaPorGrupos(pedido)], opciones, "NORTE");
  comprobar(
    "totales con grupos = totales de los renglones abiertos (lo que calcula el servidor)",
    tot.total === totAbierto.total && tot.subtotalBordados === totAbierto.subtotalBordados,
    `${tot.total} vs ${totAbierto.total}`,
  );
  comprobar(
    "las prendas se cobran igual: 30 piezas",
    tot.prendas === 30 && tot.subtotalPrendas === 3000,
  );

  /* AL NT: una personalización por num_part, sin repetir talla dentro. */
  const rcs = abiertos.map((r, i) => ({ partidaOrdinal: 1, renglonOrdinal: i + 1, sku: r.sku, r }));
  const sub = sufijosDeSubpartida(rcs, (rc) =>
    Object.entries(rc.r.elecciones).map(([posicion, e]) => ({
      posicion,
      logo: e.logo,
      texto: e.texto.texto,
      generado: e.generado,
    })),
  );
  const partes = new Map<string, string[]>();
  for (const rc of rcs)
    partes.set(sub(rc), [...(partes.get(sub(rc)) ?? []), `${rc.r.talla}:${rc.r.cantidad}`]);
  comprobar(
    "5 sub-partidas: B, A, C (0L + 1 XL), texto, sin bordado",
    partes.size === 5,
    [...partes.values()].map((x) => x.join("+")).join(" | "),
  );
  comprobar(
    "el XL con logotipo C comparte partida con las 0L",
    [...partes.values()].some((x) => x.join("+") === "0L:10+XL:1"),
  );
  comprobar(
    "ninguna talla se repite dentro de una sub-partida",
    [...partes.values()].every((x) => new Set(x.map((y) => y.split(":")[0])).size === x.length),
  );
}

console.log("\nINVARIANTES");
{
  comprobar(
    "no se separa más de lo que deja 1 en el origen",
    separarPiezas(renglon("CH", 10), 10).grupos === undefined &&
      separables(renglon("CH", 10)) === 9,
  );
  comprobar(
    "ni cero, ni negativos, ni fracciones",
    [0, -1, 1.5].every((n) => !tieneGrupos(separarPiezas(renglon("CH", 10), n))),
  );
  comprobar("una talla de 1 pieza no se parte", separables(renglon("CH", 1)) === 0);
  const todos = [ch, xl].flatMap(gruposDe);
  comprobar(
    "todo grupo lleva un entero ≥ 1",
    todos.every((g) => Number.isInteger(g.cantidad) && g.cantidad >= 1),
  );
  const mas = cambiarCantidadDeGrupo(ch, "g1", 8);
  comprobar(
    "cambiar piezas de un grupo mueve con el activo: 8/2",
    cantidades(mas) === "8/2" && suma(mas) === 10,
    cantidades(mas),
  );
  comprobar("no deja a nadie en 0", cambiarCantidadDeGrupo(ch, "g1", 10) === ch);
  const act = activarGrupo(ch, "g1");
  comprobar(
    "activar otro grupo no cambia cantidades ni juegos",
    cantidades(act) === "7/3" && act.elecciones === B && gruposDe(act)[1]!.elecciones === A,
  );
  const sinG = quitarGrupo(ch, "g2");
  comprobar(
    "deshacer un grupo regresa sus piezas y deja la talla sin grupos",
    !tieneGrupos(sinG) && sinG.cantidad === 10 && sinG.elecciones === B,
  );
  const iguales = poner(separarPiezas(poner(renglon("CH", 10), A), 4), { [POS]: logo("LOGO-A") });
  comprobar("dos grupos con el mismo juego se detectan", hayIguales(iguales));
  const f = fusionarIguales(iguales);
  comprobar("y se fusionan en uno de 10", !tieneGrupos(f) && gruposDe(f)[0]!.cantidad === 10);
  comprobar(
    "al abrir, los iguales viajan juntos aunque nadie los fusione",
    renglonesPorGrupo([iguales]).length === 1 && renglonesPorGrupo([iguales])[0]!.cantidad === 10,
  );
  const enCh: Partida = { ...pedido, grupoEnEdicion: ch.sku };
  comprobar(
    "con CH en edición, el estudio no escribe en 0L ni XL",
    fueraDelGrupoEnEdicion(enCh, l0) &&
      fueraDelGrupoEnEdicion(enCh, xl) &&
      !fueraDelGrupoEnEdicion(enCh, ch),
  );
  comprobar(
    "cambiar de grupo cambia la `key` del estudio",
    claveDeEdicion(enCh) !==
      claveDeEdicion({ ...enCh, renglones: [activarGrupo(ch, "g1"), l0, xl] }),
  );
}

console.log("\nEL CARRITO CAMBIA LA CANTIDAD DE LA TALLA · reajuste sin perder grupos");
{
  /* XL: g1 8 con texto · g2 1 con C · g3 1 sin bordado (activo). */
  const sube = { ...xl, cantidad: 12 };
  comprobar(
    "sube a 12: las nuevas entran al grupo activo (8/1/3)",
    cantidades(sube) === "8/1/3" && suma(sube) === 12,
    cantidades(sube),
  );
  const baja = { ...xl, cantidad: 6 };
  comprobar(
    "baja a 6: se recorta el más grande, nadie baja de 1 (4/1/1)",
    cantidades(baja) === "4/1/1" && suma(baja) === 6,
    cantidades(baja),
  );
  const tres = { ...xl, cantidad: 3 };
  comprobar("baja a 3: quedan los tres grupos con 1", cantidades(tres) === "1/1/1");
  const dos = { ...activarGrupo(xl, "g1"), cantidad: 2 };
  const rd = reajustar(dos);
  comprobar(
    "baja a 2 con 3 grupos: sale de la cuenta el sin personalizar",
    rd.grupos.length === 2 &&
      rd.sinLugar.length === 1 &&
      rd.sinLugar[0]!.id === "g3" &&
      suma(dos) === 2,
  );
  comprobar(
    "lo guardado no se borra: al volver a 10 regresan 8/1/1",
    cantidades({ ...dos, cantidad: 10 }) === "8/1/1",
  );
  comprobar(
    "con cantidad 0 la talla no abre renglones de más",
    renglonesPorGrupo([{ ...xl, cantidad: 0 }]).length === 1,
  );
  for (const c of [1, 2, 3, 4, 5, 9, 10, 11, 40])
    comprobar(
      `cantidad ${c}: Σ grupos = cantidad y todos ≥ 1`,
      suma({ ...xl, cantidad: c }) === c &&
        gruposDe({ ...xl, cantidad: c }).every((g) => g.cantidad >= 1),
    );
}

/* ── AUDITORÍA 2026-12-09 ─────────────────────────────────────────────── */
const fuente = (ruta: string) => readFileSync(new URL(`../../${ruta}`, import.meta.url), "utf8");

console.log("\nH1 · EL CANDADO VIEJO NO MANDA · lo que se ve es donde se escribe");
{
  const enXl: Partida = { ...pedido, grupoEnEdicion: xl.sku };
  comprobar("candado vivo: `tallaEnEdicion` lo devuelve", tallaEnEdicion(enXl) === xl.sku);
  const enCero: Partida = { ...enXl, renglones: [ch, l0, { ...xl, cantidad: 0 }] };
  comprobar(
    "talla en edición bajada a 0: el candado no cuenta y el estudio escribe en las demás",
    tallaEnEdicion(enCero) === undefined &&
      !fueraDelGrupoEnEdicion(enCero, ch) &&
      !fueraDelGrupoEnEdicion(enCero, l0),
  );
  const fantasma: Partida = { ...pedido, grupoEnEdicion: "SKU-QUE-YA-NO-EXISTE" };
  comprobar(
    "candado a una SKU que ya no existe: se ignora (antes nada se escribía en toda la prenda)",
    pedido.renglones.every((r) => !fueraDelGrupoEnEdicion(fantasma, r)),
  );
  const sinXl = sinTalla(enXl, xl.sku);
  comprobar(
    "quitar la talla en edición limpia el candado",
    sinXl.grupoEnEdicion === undefined &&
      !("grupoEnEdicion" in sinXl) &&
      sinXl.renglones.length === 2,
  );
  comprobar("quitar OTRA talla lo conserva", sinTalla(enXl, l0.sku).grupoEnEdicion === xl.sku);
  const otra = PRENDAS.find(
    (p) => p.sku !== prenda.sku && TALLAS.every((t) => p.tallas.includes(t)),
  );
  if (!otra) comprobar("hay otra prenda con CH, 0L y XL", false);
  else {
    const { partida: nueva } = conModeloNuevo(enXl, otra);
    comprobar(
      "cambiar de modelo: el candado sigue a su talla en el modelo nuevo o se suelta; nunca queda la SKU vieja",
      nueva.grupoEnEdicion !== xl.sku &&
        (nueva.grupoEnEdicion === undefined ||
          nueva.renglones.some((r) => r.sku === nueva.grupoEnEdicion && r.talla === "XL")),
      String(nueva.grupoEnEdicion),
    );
  }
  const editor = fuente("src/components/flujo/paso3/Editor.tsx");
  comprobar(
    "el Editor previsualiza la talla del candado",
    /const candado = tallaEnEdicion\(partida\);\s*const sku =\s*candado \?\?/.test(editor),
  );
  comprobar(
    "y elegir otra talla en el estudio mueve el candado",
    /if \(candado && s !== candado[^)]*\)[^}]*grupoEnEdicion: s/s.test(editor),
  );
}

console.log("\nH3 · EL TOPE DE RENGLONES POR PRENDA FRENA EL CIERRE");
{
  /* 3 tallas × 5 grupos distintos = 15 renglones que viajan. */
  const partir = (talla: string, grupos: number) => {
    let r = renglon(talla, 10, { [POS]: logo(`L-${talla}-0`) });
    for (let i = 1; i < grupos; i += 1)
      r = poner(separarPiezas(activarGrupo(r, "g1"), 1), { [POS]: logo(`L-${talla}-${i}`) });
    return r;
  };
  const quince = partida(TALLAS.map((t) => partir(t, 5)));
  const doce = partida(TALLAS.map((t) => partir(t, 4)));
  comprobar(
    "15 combinaciones viajan",
    renglonesQueViajan(quince) === 15,
    String(renglonesQueViajan(quince)),
  );
  const m = motivoPorTopeDeRenglones(quince);
  comprobar(
    "pasado el tope hay motivo: qué prenda, cuántas y qué hacer",
    !!m &&
      m.includes(prenda.descripcion || prenda.sku) &&
      m.includes("15") &&
      m.includes(String(TOPE_DE_RENGLONES_POR_PARTIDA)) &&
      /Junta grupos/.test(m),
    m ?? "",
  );
  comprobar("el motivo no dice «carrito» ni «logo» suelto", !!m && !/carrito|\blogos?\b/i.test(m));
  comprobar(
    "en 12 exactos no hay motivo, pero ya no cabe otro grupo",
    motivoPorTopeDeRenglones(doce) === null && yaNoCabeOtroGrupo(doce),
  );
  comprobar(
    "el pedido del ejemplo (6) cabe y puede separar",
    motivoPorTopeDeRenglones(pedido) === null && !yaNoCabeOtroGrupo(pedido),
  );
  const cierre = fuente("src/lib/cierre.ts");
  comprobar(
    "`bloqueosConPaso` lo frena en el paso «pedido»",
    /const m = motivoPorTopeDeRenglones\(p\);\s*if \(m\) falta\("pedido", m\);/.test(cierre),
  );
  const panel = fuente("src/components/flujo/paso3/PersonalizarPorGrupos.tsx");
  comprobar(
    "«Separar» se apaga en el tope (los dos botones)",
    (panel.match(/disabled=\{max === 0 \|\| enElTope\}/g) ?? []).length === 2,
  );
}

console.log("\nH4 · REVIVIR UNA TALLA CON GRUPOS NO PISA SU JUEGO");
{
  const lisa = partida([renglon("CH", 10, A), renglon("XL", 0, B)]);
  comprobar(
    "prenda sin grupos: la talla que revive copia a la hermana (2026-11)",
    reviveConCopia(lisa, lisa.renglones[1]!),
  );
  comprobar("talla con grupos: no se copia", !reviveConCopia(pedido, { ...xl, cantidad: 0 }));
  comprobar(
    "prenda con grupos en otra talla: tampoco (cada talla lleva lo suyo)",
    !reviveConCopia(pedido, { ...l0, cantidad: 0 }),
  );
  comprobar(
    "con una talla en edición: tampoco",
    !reviveConCopia({ ...lisa, grupoEnEdicion: lisa.renglones[0]!.sku }, lisa.renglones[1]!),
  );
  comprobar(
    "`actualizarRenglon` lo consulta",
    /viva !== undefined &&[\s\S]{0,120}reviveConCopia\(p, r\)/.test(
      fuente("src/lib/pedido-erp.tsx"),
    ),
  );
}

console.log("\nH5 · UNA OPERACIÓN DE GRUPOS NO BORRA LOS QUE HOY NO CABEN");
{
  /* XL 8/1/1 bajada a 2 con g1 activo: g3 (sin bordado) queda sin lugar. */
  const dos = { ...activarGrupo(xl, "g1"), cantidad: 2 };
  comprobar(
    "el escenario: g3 sin lugar",
    reajustar(dos)
      .sinLugar.map((g) => g.id)
      .join() === "g3",
  );
  const tras = activarGrupo(dos, "g2");
  comprobar(
    "activar otro grupo conserva g3 guardado",
    tras.grupos?.some((g) => g.id === "g3") === true,
    (tras.grupos ?? []).map((g) => g.id).join(),
  );
  comprobar(
    "g3 sigue sin contar piezas ni viajar",
    suma(tras) === 2 &&
      gruposDe(tras).length === 2 &&
      renglonesPorGrupo([tras]).reduce((a, r) => a + r.cantidad, 0) === 2,
  );
  const vuelve = { ...tras, cantidad: 10 };
  comprobar(
    "al subir la cantidad, g3 regresa",
    gruposDe(vuelve).length === 3 && suma(vuelve) === 10,
    cantidades(vuelve),
  );
  /* El que no cabe lleva bordado: tampoco se pierde su juego. */
  const uno = { ...activarGrupo(xl, "g3"), cantidad: 1 };
  const guardados = reajustar(uno)
    .sinLugar.map((g) => g.id)
    .sort()
    .join();
  const mismo = activarGrupo(uno, "g3");
  comprobar(
    "con 1 pieza y 3 grupos: los dos apartados siguen guardados",
    guardados === "g1,g2" && mismo.grupos?.length === 2,
  );
}

/* LA FIRMA NO SE REHACE EN CADA LECTURA (2026-12-09): con un logotipo subido
 * (un data URL de más de un millón de caracteres) y grupos de piezas, el cierre
 * tardaba de 6 a 14 s en blanco porque la huella del arte se recorría miles de
 * veces. Guardarla no puede cambiar NUNCA lo que la firma dice. */
{
  const arte = `data:image/png;base64,${"Qk1h".repeat(400_000)}`;
  const subido = (nombre: string): Eleccion => ({
    ...ELECCION_INICIAL,
    logo: "ARTE-CLIENTE",
    logoNombre: nombre,
    arteDelCliente: true,
  });
  const juego = { [POSICION_DEFAULT]: subido(arte) };
  const primera = firmaDeElecciones(juego);
  const t0 = performance.now();
  let iguales = true;
  for (let i = 0; i < 3000; i += 1) {
    /* Otro objeto con el MISMO arte, como lo arma cada lectura del pedido. */
    if (firmaDeElecciones({ [POSICION_DEFAULT]: subido(arte) }) !== primera) iguales = false;
    if (firmaDeElecciones(juego) !== primera) iguales = false;
  }
  const ms = performance.now() - t0;
  comprobar(
    "6 000 firmas del mismo arte de 1.6 M: iguales y en menos de 1.5 s",
    iguales && ms < 1500,
    `${Math.round(ms)} ms`,
  );
  comprobar(
    "otro arte del mismo largo da otra firma",
    firmaDeElecciones({ [POSICION_DEFAULT]: subido(`${arte.slice(0, -1)}x`) }) !== primera,
  );
  /* El mismo juego con una elección cambiada no devuelve la firma vieja. */
  const mudable: Record<string, Eleccion> = { [POSICION_DEFAULT]: logo("A") };
  const antes = firmaDeElecciones(mudable);
  mudable[POSICION_DEFAULT] = logo("B");
  comprobar(
    "cambiar la elección de un juego cambia su firma",
    firmaDeElecciones(mudable) !== antes,
  );
}

console.log(
  fallas === 0 ? "\nGRUPOS DE PIEZAS: todo en orden" : `\nGRUPOS DE PIEZAS: ${fallas} falla(s)`,
);
process.exit(fallas === 0 ? 0 : 1);
