import type { Eleccion, Manga, Partida, RenglonTalla } from "@/lib/calculo";

/* GRUPOS DE PIEZAS (orden de Diego, 2026-12-09) · puro.
 *
 * «Si en un pedido hay 30 prendas, 10 talla CH, 10 0L y 10 XL, quiero poder
 * personalizar cualquier cantidad de manera específica: sólo 3 de las CH, las
 * 0L diferente, 8 de las XL diferente, las 7 restantes de CH diferente, y
 * luego sólo 1 de la XL diferente.»
 *
 * CÓMO SE GUARDA. Antes: una talla (`RenglonTalla`) = un juego de bordados
 * (`elecciones`) para TODAS sus piezas. Ahora una talla se puede partir en
 * grupos {cantidad, elecciones}:
 *
 *   · `r.elecciones`   sigue siendo lo que el estudio lee y escribe: es el juego
 *                      del grupo ACTIVO de esa talla (`r.grupoActivo`, «g1» si
 *                      nadie lo dijo). Por eso el estudio no cambia.
 *   · `r.grupos`       los grupos APARTADOS de esa talla, cada uno con sus
 *                      piezas y su juego.
 *   · `r.cantidad`     sigue siendo el total de la talla (el carrito no cambia);
 *                      las piezas del activo son `cantidad − Σ apartados`.
 *   · `p.grupoEnEdicion` (sku) la talla cuyo grupo activo se está editando: con
 *                      él, lo que se pone en el estudio cae SÓLO en esa talla
 *                      (`fueraDelGrupoEnEdicion`); sin él, en todas, como siempre.
 *
 * COMPATIBILIDAD. Un renglón sin `grupos` es «un grupo por todo»: todas las
 * funciones lo devuelven TAL CUAL (la misma referencia) y nada cambia.
 *
 * INVARIANTES (los fija `evals/datos/reglas-grupos-de-piezas.ts`):
 *   1. Σ piezas de los grupos de una talla = cantidad de la talla.
 *   2. Cada grupo lleva un entero ≥ 1.
 *   3. Cambiar la cantidad de la talla reajusta sin borrar lo guardado
 *      (`gruposDe`, regla abajo).
 *   4. Un grupo puede quedar sin personalizar (`elecciones` vacío).
 *   5. Grupos con personalización idéntica se fusionan (`fusionarIguales`, y
 *      siempre al salir: `renglonesPorGrupo`).
 *
 * LOS MONTOS NO SE CALCULAN AQUÍ: `renglonesPorGrupo` abre cada grupo como un
 * renglón de la misma SKU con sus piezas y su juego, y el cálculo de siempre
 * (tablet y servidor) cobra cada bordado × las piezas de SU grupo. */

export type GrupoDePiezas = {
  /** «g1», «g2»…: el orden en que se crearon. */
  id: string;
  cantidad: number;
  elecciones: Record<string, Eleccion>;
  /** 2026-12-21 · CONTRATO POR PIEZA (comentarios 8 y 17): la manga y el
   *  recorte PROPIOS de este grupo. Ausentes = los de la talla. Un grupo cuya
   *  manga efectiva difiere de la de la talla no se fusiona con los demás y
   *  viaja como otra partida del NT (`firmaDeGrupo`, `variantesDeManga`). */
  manga?: Manga;
  recorte?: boolean;
};

/** La manga y el recorte EFECTIVOS de un grupo: los suyos o los de la talla. */
export const mangaDeGrupo = (
  r: Pick<RenglonTalla, "manga" | "recorte">,
  g: Pick<GrupoDePiezas, "manga" | "recorte">,
): { manga: Manga; recorte: boolean } => ({
  manga: g.manga ?? r.manga,
  recorte: g.recorte ?? r.recorte,
});

/** Lo que la manga propia le AGREGA a la huella de un grupo: "" si va con la
 *  de la talla (un pedido sin overrides conserva sus firmas byte a byte). */
export const varianteDeManga = (
  r: Pick<RenglonTalla, "manga" | "recorte">,
  g: Pick<GrupoDePiezas, "manga" | "recorte">,
): string => {
  const e = mangaDeGrupo(r, g);
  return e.manga === r.manga && e.recorte === r.recorte
    ? ""
    : `|manga:${e.manga}|recorte:${e.recorte ? 1 : 0}`;
};

/** La huella de un GRUPO: la de su juego más su manga propia, si la tiene. */
export const firmaDeGrupo = (
  r: Pick<RenglonTalla, "manga" | "recorte">,
  g: Pick<GrupoDePiezas, "manga" | "recorte" | "elecciones">,
): string => firmaDeElecciones(g.elecciones) + varianteDeManga(r, g);

export const ID_GRUPO_BASE = "g1";

export type GrupoVisto = GrupoDePiezas & {
  sku: string;
  talla: string;
  /** Sus elecciones son las de `r.elecciones` (lo que el estudio edita). */
  activo: boolean;
  /** Huella de su personalización; "" = sin personalizar. */
  firma: string;
};

/* ── La huella de una personalización ─────────────────────────────────── */

/* LA HUELLA SE CALCULA UNA VEZ POR ARTE (2026-12-09). Un arte en data URL pasa
 * del millón de caracteres y la huella lo recorre letra por letra; el cierre la
 * pedía miles de veces (cada lectura de grupos, en cada pintada) y la pantalla
 * se quedaba en blanco de 6 a 14 s con un logotipo subido y grupos de piezas.
 * Se guarda por texto: pocos artes por pedido, así que el tope es chico. */
const HUELLAS_GUARDADAS = new Map<string, string>();
const TOPE_DE_HUELLAS = 24;
const LARGO_QUE_SE_GUARDA = 2048;

/** FNV-1a de 32 bits: nombre estable de un texto largo (un arte en data URL). */
export function huellaCorta(texto: string): string {
  const largo = texto.length >= LARGO_QUE_SE_GUARDA;
  if (largo) {
    const ya = HUELLAS_GUARDADAS.get(texto);
    if (ya !== undefined) return ya;
  }
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i += 1) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  const huella = h.toString(16).padStart(8, "0");
  if (largo) {
    if (HUELLAS_GUARDADAS.size >= TOPE_DE_HUELLAS)
      HUELLAS_GUARDADAS.delete(HUELLAS_GUARDADAS.keys().next().value!);
    HUELLAS_GUARDADAS.set(texto, huella);
  }
  return huella;
}

/** La misma regla de `cuentaComoBordado` (calculo.ts), copiada para no importar
 *  en ejecución el módulo que importa a éste. */
const cuenta = (e: Eleccion | undefined): e is Eleccion =>
  Boolean(e && !e.sinPosicion && (e.logo || e.texto.texto.trim()));

/** Lo que hace IGUALES a dos personalizaciones: posiciones, logotipo o texto,
 *  técnica, tamaño, medida, hilos, letra, nombres por pieza y nota. `generado`
 *  no cuenta (es de la pantalla, no del bordado). "" = sin personalizar. */
export function firmaDeElecciones(elecciones: Record<string, Eleccion>): string {
  /* La firma de un juego que no cambió no se rehace: se reconoce por sus
   * MISMAS elecciones (el pedido nunca las muta, crea otras), y se comprueba
   * una por una para no devolver jamás la firma de un juego distinto. */
  const llaves = Object.keys(elecciones);
  const guardada = FIRMAS_GUARDADAS.get(elecciones);
  if (
    guardada &&
    guardada.llaves.length === llaves.length &&
    llaves.every((k, i) => guardada.llaves[i] === k && guardada.valores[i] === elecciones[k])
  )
    return guardada.firma;
  const firma = firmaSinGuardar(elecciones);
  FIRMAS_GUARDADAS.set(elecciones, { llaves, valores: llaves.map((k) => elecciones[k]!), firma });
  return firma;
}

const FIRMAS_GUARDADAS = new WeakMap<
  Record<string, Eleccion>,
  { llaves: string[]; valores: Eleccion[]; firma: string }
>();

function firmaSinGuardar(elecciones: Record<string, Eleccion>): string {
  const claves = Object.keys(elecciones)
    .filter((k) => cuenta(elecciones[k]))
    .sort();
  if (claves.length === 0) return "";
  return JSON.stringify(
    claves.map((k) => {
      const e = elecciones[k]!;
      const t = e.texto;
      return [
        k,
        e.modo,
        e.logo,
        e.arteDelCliente ? huellaCorta(e.logoNombre) : e.logoNombre,
        e.tamano,
        e.tipo,
        e.arte?.anchoCm ?? null,
        e.arte?.altoCm ?? null,
        e.mapaHilos ?? null,
        e.modo === "texto"
          ? [
              t.texto.trim(),
              t.fuente,
              t.colorHex,
              t.altoLetraCm,
              t.hiloClave,
              t.tipoLetra,
              t.clave ?? null,
              t.lado ?? null,
              t.separacionCm ?? null,
              t.porRenglon ?? null,
              t.nombresPorPieza ?? null,
            ]
          : null,
        (e.nota ?? "").trim(),
        e.recodificar ? [e.recodificar.deSucursal, e.recodificar.cveLogo] : null,
      ];
    }),
  );
}

/* ── Leer los grupos de una talla (con el reajuste) ───────────────────── */

const numDe = (id: string): number => Number(/^g(\d+)$/.exec(id)?.[1] ?? 0);
const entero = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

export const tieneGrupos = (r: Pick<RenglonTalla, "grupos">): boolean =>
  (r.grupos?.length ?? 0) > 0;

export const idDelActivo = (r: Pick<RenglonTalla, "grupoActivo">): string =>
  r.grupoActivo || ID_GRUPO_BASE;

export type Reajuste = {
  /** Los grupos como quedan con la cantidad de hoy, en orden de creación. */
  grupos: GrupoVisto[];
  /** Los que no caben (la talla tiene menos piezas que grupos): no se borran de
   *  lo guardado; vuelven si la cantidad sube. */
  sinLugar: GrupoDePiezas[];
};

/** LA REGLA DEL REAJUSTE, cuando el carrito cambia la cantidad de la talla:
 *
 *   · SUBE: las piezas nuevas entran al grupo ACTIVO (el que se ve en el estudio).
 *   · BAJA: se le quitan primero al activo, hasta dejarle 1; luego a los
 *     apartados: primero a los que van sin personalizar y después al más grande
 *     (en empate, al más reciente), sin bajar a ninguno de 1.
 *   · Si la talla queda con MENOS piezas que grupos, salen de la cuenta primero
 *     los sin personalizar y luego los más recientes; el activo nunca sale.
 *   · NADA SE BORRA de lo guardado: el reajuste se calcula al leer. Si la
 *     cantidad vuelve a subir, los grupos regresan con sus piezas.
 *
 * Con cantidad 0 la talla está fuera del pedido: no hay grupos que contar. */
export function reajustar(r: RenglonTalla): Reajuste {
  const total = entero(r.cantidad);
  const activoId = idDelActivo(r);
  const visto = (g: GrupoDePiezas, activo: boolean): GrupoVisto => ({
    ...g,
    sku: r.sku,
    talla: r.talla,
    activo,
    firma: firmaDeGrupo(r, g),
  });
  const guardados = (r.grupos ?? []).filter((g) => g.id !== activoId && entero(g.cantidad) >= 1);
  if (total === 0) return { grupos: [], sinLugar: guardados };
  let apartados = guardados.map((g) => ({ ...g, cantidad: entero(g.cantidad) }));
  const sinLugar: GrupoDePiezas[] = [];
  const sinPers = (g: GrupoDePiezas) => firmaDeGrupo(r, g) === "";
  /* Más grupos que piezas: salen sin personalizar primero, luego el más reciente. */
  while (apartados.length + 1 > total) {
    const fuera =
      [...apartados].filter(sinPers).sort((a, b) => numDe(b.id) - numDe(a.id))[0] ??
      [...apartados].sort((a, b) => numDe(b.id) - numDe(a.id))[0]!;
    sinLugar.push(guardados.find((g) => g.id === fuera.id)!);
    apartados = apartados.filter((g) => g.id !== fuera.id);
  }
  /* Sobran piezas apartadas: el activo se queda con 1 y se recorta el resto. */
  let sobra = apartados.reduce((a, g) => a + g.cantidad, 0) - (total - 1);
  while (sobra > 0) {
    const candidatos = apartados.filter((g) => g.cantidad > 1);
    const de =
      candidatos.filter(sinPers).sort((a, b) => b.cantidad - a.cantidad)[0] ??
      candidatos.sort((a, b) => b.cantidad - a.cantidad || numDe(b.id) - numDe(a.id))[0];
    if (!de) break;
    de.cantidad -= 1;
    sobra -= 1;
  }
  const delActivo = total - apartados.reduce((a, g) => a + g.cantidad, 0);
  const grupos = [
    visto(
      {
        id: activoId,
        cantidad: delActivo,
        elecciones: r.elecciones,
        ...(r.mangaDelActivo !== undefined ? { manga: r.mangaDelActivo } : {}),
        ...(r.recorteDelActivo !== undefined ? { recorte: r.recorteDelActivo } : {}),
      },
      true,
    ),
    ...apartados.map((g) => visto(g, false)),
  ].sort((a, b) => numDe(a.id) - numDe(b.id));
  return { grupos, sinLugar };
}

/** Los grupos de una talla. Sin `grupos` guardados: uno solo, por todo. */
export const gruposDe = (r: RenglonTalla): GrupoVisto[] => reajustar(r).grupos;

/* ── Operaciones (devuelven el renglón nuevo; nunca mutan) ─────────────── */

/** El renglón con sus grupos ya reajustados a la cantidad de hoy. */
function asentar(r: RenglonTalla, grupos: readonly GrupoDePiezas[], activoId: string) {
  const activo = grupos.find((g) => g.id === activoId) ?? grupos[0]!;
  /* La manga propia sólo se guarda si DIFIERE de la de la talla. */
  const propia = (g: GrupoDePiezas) => {
    const e = mangaDeGrupo(r, g);
    return {
      ...(e.manga !== r.manga ? { manga: e.manga } : {}),
      ...(e.recorte !== r.recorte ? { recorte: e.recorte } : {}),
    };
  };
  const limpio = (g: GrupoDePiezas): GrupoDePiezas => ({
    id: g.id,
    cantidad: g.cantidad,
    elecciones: g.elecciones,
    ...propia(g),
  });
  /* NADA SE BORRA (auditoría 2026-12-09): los grupos que hoy no caben
   * (`sinLugar`) se quedan guardados tal cual. Antes cualquier operación de
   * grupos los tiraba. No cuentan piezas ni viajan mientras no quepan: eso lo
   * decide `reajustar` al leer. */
  const enLaCuenta = new Set(grupos.map((g) => g.id));
  const sinLugar = reajustar(r).sinLugar.filter((g) => !enLaCuenta.has(g.id));
  const apartados = [
    ...grupos.filter((g) => g.id !== activo.id).map(limpio),
    ...sinLugar.map(limpio),
  ];
  const { grupos: _g, grupoActivo: _a, mangaDelActivo: _m, recorteDelActivo: _c, ...resto } = r;
  const delActivo = propia(activo);
  /* Un solo grupo por toda la talla: su manga propia ES la de la talla. */
  if (apartados.length === 0)
    return { ...resto, elecciones: activo.elecciones, ...delActivo } as RenglonTalla;
  return {
    ...resto,
    elecciones: activo.elecciones,
    grupos: apartados,
    grupoActivo: activo.id,
    ...(delActivo.manga !== undefined ? { mangaDelActivo: delActivo.manga } : {}),
    ...(delActivo.recorte !== undefined ? { recorteDelActivo: delActivo.recorte } : {}),
  } as RenglonTalla;
}

/** El renglón con ESTOS grupos (cada uno con sus piezas, su juego y su manga)
 *  y este activo: la puerta para los módulos del contrato por pieza
 *  (`combinaciones-de-hilo.ts`, `mover-piezas.ts`). No valida la suma: quien
 *  llama entrega grupos cuya suma es `r.cantidad`. */
export const renglonConGrupos = asentar;

/** El id del siguiente grupo de la talla. */
export const siguienteIdDeGrupo = (r: RenglonTalla): string => siguienteId(r);

/** PONER (o quitar) la manga propia de un grupo. `null` = la de la talla. Si
 *  queda igual a la de la talla no se guarda nada. */
export function cambiarMangaDeGrupo(
  r: RenglonTalla,
  id: string,
  cambio: { manga?: Manga | null; recorte?: boolean | null },
): RenglonTalla {
  const grupos = gruposDe(r);
  if (!grupos.some((g) => g.id === id)) return r;
  /* Sin grupos apartados el «grupo» es la talla entera: se escribe en ella. */
  if (grupos.length === 1) {
    const manga = cambio.manga ?? r.manga;
    const recorte = cambio.recorte ?? r.recorte;
    return manga === r.manga && recorte === r.recorte ? r : { ...r, manga, recorte };
  }
  return asentar(
    r,
    grupos.map((g) => {
      if (g.id !== id) return g;
      const { manga: m, recorte: c, ...resto } = g;
      const manga = cambio.manga === undefined ? m : (cambio.manga ?? undefined);
      const recorte = cambio.recorte === undefined ? c : (cambio.recorte ?? undefined);
      return {
        ...resto,
        ...(manga !== undefined ? { manga } : {}),
        ...(recorte !== undefined ? { recorte } : {}),
      };
    }),
    idDelActivo(r),
  );
}

const siguienteId = (r: RenglonTalla): string =>
  `g${Math.max(numDe(idDelActivo(r)), ...(r.grupos ?? []).map((g) => numDe(g.id)), 1) + 1}`;

/** Cuántas piezas se le pueden separar al grupo activo (le queda al menos 1). */
export const separables = (r: RenglonTalla): number =>
  Math.max(0, (gruposDe(r).find((g) => g.activo)?.cantidad ?? 0) - 1);

/** SEPARAR N piezas del grupo activo en un grupo NUEVO, que pasa a ser el
 *  activo (lo siguiente que se ponga en el estudio es para él). Nace sin
 *  personalizar, o con una copia del juego del que salió (`copiar`). Fuera de
 *  rango (n < 1 o no deja 1 en el origen) no hace nada. */
export function separarPiezas(r: RenglonTalla, n: number, copiar = false): RenglonTalla {
  if (!Number.isInteger(n) || n < 1 || n > separables(r)) return r;
  const grupos = gruposDe(r);
  const origen = grupos.find((g) => g.activo);
  const nuevo: GrupoDePiezas = {
    id: siguienteId(r),
    cantidad: n,
    /* Con `copiar`, la manga propia del grupo del que sale va con el juego. */
    ...(copiar && origen?.manga !== undefined ? { manga: origen.manga } : {}),
    ...(copiar && origen?.recorte !== undefined ? { recorte: origen.recorte } : {}),
    elecciones: copiar
      ? Object.fromEntries(
          Object.entries(r.elecciones).map(([k, e]) => [k, { ...e, generado: false }]),
        )
      : {},
  };
  return asentar(
    r,
    [...grupos.map((g) => (g.activo ? { ...g, cantidad: g.cantidad - n } : g)), nuevo],
    nuevo.id,
  );
}

/** Elegir qué grupo se edita: sus elecciones pasan a `r.elecciones` y las del
 *  que estaba activo se apartan. */
export function activarGrupo(r: RenglonTalla, id: string): RenglonTalla {
  const grupos = gruposDe(r);
  if (!grupos.some((g) => g.id === id) || idDelActivo(r) === id) return r;
  return asentar(r, grupos, id);
}

/** Cambiar las piezas de un grupo: lo que gana o suelta sale de (o va a) el
 *  grupo activo; si el que se cambia ES el activo, del primero de los otros.
 *  Nadie baja de 1: fuera de rango no hace nada. */
export function cambiarCantidadDeGrupo(r: RenglonTalla, id: string, cantidad: number) {
  const grupos = gruposDe(r);
  const g = grupos.find((x) => x.id === id);
  const otro = grupos.find((x) => x.id !== id && x.activo) ?? grupos.find((x) => x.id !== id);
  if (!g || !otro || !Number.isInteger(cantidad) || cantidad < 1) return r;
  const delta = cantidad - g.cantidad;
  if (delta === 0 || otro.cantidad - delta < 1) return r;
  return asentar(
    r,
    grupos.map((x) =>
      x.id === g.id
        ? { ...x, cantidad }
        : x.id === otro.id
          ? { ...x, cantidad: x.cantidad - delta }
          : x,
    ),
    idDelActivo(r),
  );
}

/** Deshacer un grupo: sus piezas regresan al activo (o, si se deshace el
 *  activo, al primero de los otros, que pasa a ser el activo). Su juego se pierde. */
export function quitarGrupo(r: RenglonTalla, id: string): RenglonTalla {
  const grupos = gruposDe(r);
  const g = grupos.find((x) => x.id === id);
  if (!g || grupos.length < 2) return r;
  const destino = grupos.find((x) => x.id !== id && x.activo) ?? grupos.find((x) => x.id !== id)!;
  return asentar(
    r,
    grupos
      .filter((x) => x.id !== id)
      .map((x) => (x.id === destino.id ? { ...x, cantidad: x.cantidad + g.cantidad } : x)),
    destino.id,
  );
}

/** Fusionar los grupos con personalización idéntica (el más antiguo absorbe;
 *  si uno de ellos era el activo, el fusionado sigue activo). */
export function fusionarIguales(r: RenglonTalla): RenglonTalla {
  const grupos = gruposDe(r);
  if (grupos.length < 2) return r;
  const juntos: GrupoVisto[] = [];
  for (const g of grupos) {
    const ya = juntos.find((x) => x.firma === g.firma);
    if (!ya) juntos.push({ ...g });
    else {
      ya.cantidad += g.cantidad;
      if (g.activo) ya.activo = true;
    }
  }
  if (juntos.length === grupos.length) return r;
  return asentar(r, juntos, juntos.find((g) => g.activo)!.id);
}

/** ¿Hay grupos que se pueden fusionar en esta talla? */
export const hayIguales = (r: RenglonTalla): boolean => {
  const f = gruposDe(r).map((g) => g.firma);
  return new Set(f).size < f.length;
};

/* ── La talla que se está editando ─────────────────────────────────────── */

/** Con una talla en edición (`p.grupoEnEdicion`), lo que el estudio pone o
 *  quita NO toca las demás tallas. Sin ella, todo como siempre. */
export const fueraDelGrupoEnEdicion = (
  p: Pick<Partida, "grupoEnEdicion" | "renglones">,
  r: Pick<RenglonTalla, "sku">,
): boolean => {
  const en = tallaEnEdicion(p);
  return en !== undefined && en !== r.sku;
};

/** LA TALLA EN EDICIÓN QUE DE VERDAD EXISTE (auditoría 2026-12-09). El candado
 *  sólo vale si su SKU sigue en la partida CON piezas: si la talla se quitó, se
 *  bajó a 0 o la prenda cambió de modelo, el candado apuntaba a nada y el
 *  estudio no escribía en ninguna talla. `undefined` = sin candado. */
export const tallaEnEdicion = (
  p: Pick<Partida, "grupoEnEdicion" | "renglones">,
): string | undefined =>
  p.grupoEnEdicion && p.renglones.some((r) => r.sku === p.grupoEnEdicion && r.cantidad > 0)
    ? p.grupoEnEdicion
    : undefined;

/** ¿Una talla que REVIVE (de 0 a más piezas) toma el bordado de una hermana
 *  viva? Sólo en una prenda SIN grupos, donde todas las tallas van iguales. Con
 *  grupos (o una talla en edición) cada talla lleva lo suyo: copiar la hermana
 *  pisaba el juego del grupo activo y bajar XL a 0 y subirla perdía su
 *  personalización (auditoría 2026-12-09). */
export const reviveConCopia = (
  p: Pick<Partida, "grupoEnEdicion" | "renglones">,
  r: Pick<RenglonTalla, "grupos">,
): boolean => !tieneGrupos(r) && !p.grupoEnEdicion && !p.renglones.some(tieneGrupos);

/** Cambia con el grupo que se edita: sirve de `key` para que el estudio se
 *  vuelva a montar al cambiar de grupo. "" sin grupos (la `key` de siempre). */
export const claveDeEdicion = (p: Pick<Partida, "renglones" | "grupoEnEdicion">): string =>
  p.grupoEnEdicion || p.renglones.some(tieneGrupos)
    ? `:${p.grupoEnEdicion ?? ""}:${p.renglones.map((r) => r.grupoActivo ?? "").join(",")}`
    : "";

/* ── Abrir los grupos para el cálculo y para el servidor ───────────────── */

/** Cada grupo como un renglón de la MISMA SKU, con sus piezas y su juego; los
 *  de personalización idéntica van juntos. Un renglón sin grupos sale TAL CUAL
 *  (la misma referencia): un pedido de antes se calcula y viaja igual. */
export function renglonesPorGrupo(renglones: readonly RenglonTalla[]): RenglonTalla[] {
  if (!renglones.some(tieneGrupos)) return renglones as RenglonTalla[];
  return renglones.flatMap((r) => {
    if (!tieneGrupos(r) || entero(r.cantidad) === 0) return [r];
    const { grupos: _g, grupoActivo: _a, mangaDelActivo: _m, recorteDelActivo: _c, ...base } = r;
    const juntos: GrupoVisto[] = [];
    for (const g of gruposDe(r)) {
      const ya = juntos.find((x) => x.firma === g.firma);
      if (ya) ya.cantidad += g.cantidad;
      else juntos.push({ ...g });
    }
    /* La manga del GRUPO viaja en su renglón (el cálculo cobra el corte por
     * las piezas de ese grupo). Sin manga propia, el renglón de siempre. */
    return juntos.map((g) => ({
      ...base,
      cantidad: g.cantidad,
      elecciones: g.elecciones,
      ...(g.manga !== undefined ? { manga: g.manga } : {}),
      ...(g.recorte !== undefined ? { recorte: g.recorte } : {}),
    }));
  });
}

/** La partida con sus grupos abiertos. Sin grupos, la misma referencia. */
export function partidaPorGrupos<T extends Pick<Partida, "renglones">>(p: T): T {
  const abiertos = renglonesPorGrupo(p.renglones);
  return abiertos === p.renglones ? p : { ...p, renglones: abiertos };
}

export const partidasPorGrupos = <T extends Pick<Partida, "renglones">>(ps: readonly T[]): T[] =>
  ps.some((p) => p.renglones.some(tieneGrupos)) ? ps.map(partidaPorGrupos) : (ps as T[]);

/* ── Todos los juegos de una talla (2026-12-09, cierre de la entrega) ──── */

/** La llave ESTABLE de un grupo para lo que se amarra por talla (la huella de
 *  lo firmado, `generado`): la SKU sola para el grupo base «g1» —un pedido sin
 *  grupos conserva sus llaves— y `SKU#g2`… para los demás. No depende de cuál
 *  grupo está activo: cambiar de grupo en el estudio no mueve ninguna llave. */
export const llaveDeGrupo = (sku: string, id: string): string =>
  id === ID_GRUPO_BASE ? sku : `${sku}#${id}`;

type RenglonConJuegos<E> = {
  sku: string;
  cantidad: number;
  elecciones: Readonly<Record<string, E>>;
  grupos?: readonly { id: string; cantidad: number; elecciones: Readonly<Record<string, E>> }[];
  grupoActivo?: string;
};

/** CADA juego de la talla (el activo y los apartados) con sus piezas y su llave
 *  estable. Sin grupos: uno solo, con la SKU por llave y todas las piezas. */
export function juegosDe<E>(r: RenglonConJuegos<E>): {
  llave: string;
  id: string;
  cantidad: number;
  activo: boolean;
  elecciones: Readonly<Record<string, E>>;
}[] {
  if (!r.grupos?.length)
    return [
      {
        llave: llaveDeGrupo(r.sku, r.grupoActivo || ID_GRUPO_BASE),
        id: r.grupoActivo || ID_GRUPO_BASE,
        cantidad: r.cantidad,
        activo: true,
        elecciones: r.elecciones,
      },
    ];
  return gruposDe(r as unknown as RenglonTalla).map((g) => ({
    llave: llaveDeGrupo(r.sku, g.id),
    id: g.id,
    cantidad: g.cantidad,
    activo: g.activo,
    elecciones: g.elecciones as unknown as Readonly<Record<string, E>>,
  }));
}

/** ESCRIBIR EN TODOS LOS JUEGOS de la talla: `f` recibe cada juego (el activo y
 *  cada apartado, también los que hoy no caben) con su llave estable y devuelve
 *  el juego nuevo, o EL MISMO si no lo toca. Si ninguno cambia, devuelve el
 *  mismo renglón. Para lo que es del PEDIDO y no del grupo que se edita: quitar
 *  un arte, marcar «generado», poner el arte vigente, adelgazar el borrador. */
export function conTodosLosJuegos(
  r: RenglonTalla,
  f: (elecciones: Record<string, Eleccion>, llave: string) => Record<string, Eleccion>,
): RenglonTalla {
  const activa = f(r.elecciones, llaveDeGrupo(r.sku, idDelActivo(r)));
  let cambio = activa !== r.elecciones;
  const grupos = r.grupos?.map((g) => {
    const e = f(g.elecciones, llaveDeGrupo(r.sku, g.id));
    if (e === g.elecciones) return g;
    cambio = true;
    return { ...g, elecciones: e };
  });
  if (!cambio) return r;
  return { ...r, elecciones: activa, ...(grupos ? { grupos } : {}) };
}

/** El tope de renglones por partida de la solicitud (`EsquemaPartida`,
 *  contrato.ts: `renglones … max(12)`). Con grupos, cada grupo distinto es un
 *  renglón: pasado el tope el servidor rechaza la solicitud. */
export const TOPE_DE_RENGLONES_POR_PARTIDA = 12;
export const renglonesQueViajan = (p: Pick<Partida, "renglones">): number =>
  renglonesPorGrupo(p.renglones).filter((r) => r.cantidad > 0).length;

/** El motivo que FRENA el cierre cuando una prenda pasa del tope (auditoría
 *  2026-12-09): antes sólo avisaba el panel de grupos y el servidor rechazaba
 *  después de firmar. `null` si cabe. */
export function motivoPorTopeDeRenglones(
  p: Pick<Partida, "renglones" | "descripcion" | "modelo">,
): string | null {
  const n = renglonesQueViajan(p);
  if (n <= TOPE_DE_RENGLONES_POR_PARTIDA) return null;
  return `${p.descripcion || p.modelo} lleva ${n} combinaciones de talla y grupo; el pedido admite ${TOPE_DE_RENGLONES_POR_PARTIDA} por prenda. Junta grupos en «Personalizar por grupos» o captura la prenda otra vez.`;
}

/** ¿Separar un grupo más en esta prenda pasaría del tope? Apaga «Separar». */
export const yaNoCabeOtroGrupo = (p: Pick<Partida, "renglones">): boolean =>
  renglonesQueViajan(p) >= TOPE_DE_RENGLONES_POR_PARTIDA;

/* ── Salida al ERP: sub-partidas ───────────────────────────────────────── */

/** EN EL NT LA PERSONALIZACIÓN ES DE LA PARTIDA (`pvPedKitLog` lleva `num_part`
 *  y `clave`, sin talla). Dos personalizaciones de la misma SKU+talla sólo
 *  caben como DOS PARTIDAS (dos `num_part`), que es como se captura en el
 *  escritorio: la misma prenda otra vez, en otro renglón.
 *
 *  Devuelve el sufijo que separa la llave de la partida del NT: "" para toda
 *  partida de la plataforma SIN tallas repetidas (un pedido de antes conserva
 *  sus `num_part`), y la huella de la personalización del renglón cuando la
 *  partida trae la misma SKU más de una vez (viene de grupos). Así cada
 *  `num_part` lleva UNA personalización y ninguna talla se repite dentro. */
export function sufijosDeSubpartida<
  R extends { partidaOrdinal: number; renglonOrdinal: number; sku: string },
>(
  renglones: readonly R[],
  bordadosDe: (r: R) => readonly unknown[],
  /** 2026-12-21 · Lo que distingue a un renglón ADEMÁS de sus bordados (la
   *  manga propia de su grupo: `variantesDeManga`). "" o ausente = la huella
   *  de siempre, byte a byte. */
  varianteDe?: (r: R) => string,
): (r: R) => string {
  const veces = new Map<string, number>();
  for (const r of renglones) {
    const k = `${r.partidaOrdinal}|${r.sku}`;
    veces.set(k, (veces.get(k) ?? 0) + 1);
  }
  const conGrupos = new Set(
    [...veces].filter(([, n]) => n > 1).map(([k]) => Number(k.split("|")[0])),
  );
  if (conGrupos.size === 0) return () => "";
  const sufijo = new Map<string, string>();
  const usados = new Set<string>();
  for (const r of renglones) {
    if (!conGrupos.has(r.partidaOrdinal)) continue;
    const firma = huellaCorta(
      JSON.stringify(
        [...bordadosDe(r)]
          .map((b) => {
            const { generado: _g, ...resto } = b as Record<string, unknown>;
            return JSON.stringify(resto);
          })
          .sort(),
      ) + (varianteDe?.(r) ?? ""),
    );
    /* Dos renglones iguales de la misma SKU (no deberían llegar: se fusionan al
     * salir) no comparten partida: la talla no se repite dentro de un num_part. */
    let s = `|g${firma}`;
    for (let i = 2; usados.has(`${r.partidaOrdinal}|${r.sku}${s}`); i += 1) s = `|g${firma}#${i}`;
    usados.add(`${r.partidaOrdinal}|${r.sku}${s}`);
    sufijo.set(`${r.partidaOrdinal}|${r.renglonOrdinal}`, s);
  }
  return (r) => sufijo.get(`${r.partidaOrdinal}|${r.renglonOrdinal}`) ?? "";
}

/** La variante por MANGA de cada renglón ya abierto por grupos, para
 *  `sufijosDeSubpartida`: "" salvo cuando la misma SKU de la misma partida
 *  viaja con mangas o recortes distintos (entonces `|manga:…|recorte:…`). Así
 *  dos grupos que sólo difieren en la manga no comparten `num_part`, y todo
 *  pedido sin manga por grupo conserva sus sufijos. */
export function variantesDeManga<
  R extends { partidaOrdinal: number; sku: string; manga: string; recorte: boolean },
>(renglones: readonly R[]): (r: R) => string {
  const vistas = new Map<string, Set<string>>();
  const v = (r: R) => `|manga:${r.manga}|recorte:${r.recorte ? 1 : 0}`;
  for (const r of renglones) {
    const k = `${r.partidaOrdinal}|${r.sku}`;
    vistas.set(k, (vistas.get(k) ?? new Set()).add(v(r)));
  }
  return (r) => ((vistas.get(`${r.partidaOrdinal}|${r.sku}`)?.size ?? 0) > 1 ? v(r) : "");
}

/* ── El resumen ────────────────────────────────────────────────────────── */

const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Cada logotipo distinto de la prenda con su letra (A, B, C… por aparición). */
export function letrasDeLogos(p: Pick<Partida, "renglones">): Map<string, string> {
  const letras = new Map<string, string>();
  for (const r of p.renglones)
    for (const g of gruposDe(r))
      for (const e of Object.values(g.elecciones)) {
        if (!cuenta(e) || e.modo === "texto") continue;
        const k = llaveDelLogo(e);
        if (!letras.has(k)) letras.set(k, LETRAS[letras.size] ?? `L${letras.size + 1}`);
      }
  return letras;
}

export const llaveDelLogo = (e: Eleccion): string =>
  e.arteDelCliente ? `arte:${huellaCorta(e.logoNombre)}` : e.logo || e.logoNombre;

/** «con logotipo A», «con logotipo A y B», «con texto», «con logotipo A y texto», «sin bordado». */
export function describirGrupo(
  elecciones: Record<string, Eleccion>,
  letras: ReadonlyMap<string, string>,
): string {
  const es = Object.values(elecciones).filter(cuenta);
  if (es.length === 0) return "sin bordado";
  const logos = [
    ...new Set(es.filter((e) => e.modo !== "texto").map((e) => letras.get(llaveDelLogo(e)) ?? "?")),
  ].sort();
  const textos = es.filter((e) => e.modo === "texto").length;
  const partes: string[] = [];
  if (logos.length > 0) partes.push(`logotipo ${logos.join(" y ")}`);
  if (textos > 0) partes.push("texto");
  return `con ${partes.join(" y ")}`;
}

export type ResumenDeTalla = {
  talla: string;
  sku: string;
  grupos: { id: string; cantidad: number; que: string; activo: boolean }[];
};

export function resumenPorTalla(p: Pick<Partida, "renglones">): ResumenDeTalla[] {
  const letras = letrasDeLogos(p);
  return p.renglones
    .filter((r) => r.cantidad > 0)
    .map((r) => ({
      talla: r.talla,
      sku: r.sku,
      grupos: gruposDe(r).map((g) => ({
        id: g.id,
        cantidad: g.cantidad,
        que: describirGrupo(g.elecciones, letras),
        activo: g.activo,
      })),
    }));
}

/** «CH: 3 con logotipo A · 7 con logotipo B · 0L: 10 con logotipo C · XL: 8 con texto · 1
 *  con logotipo C · 1 sin bordado». */
export function resumenDeGrupos(p: Pick<Partida, "renglones">): string {
  return resumenPorTalla(p)
    .map((t) => `${t.talla}: ${t.grupos.map((g) => `${g.cantidad} ${g.que}`).join(" · ")}`)
    .join(" · ");
}

/* ── Una previa por grupo (la hoja que se firma, 2026-12-09) ───────────── */

export type PreviaDeGrupo = {
  /** Estable para la `key`: la huella de la personalización ("" = sin bordado). */
  firma: string;
  /** La SKU de la primera talla que lo lleva (la previa se dibuja sobre ella). */
  sku: string;
  elecciones: Record<string, Eleccion>;
  piezas: number;
  /** «3 piezas · CH» · «18 piezas · CH 8 · 0L 10». */
  rotulo: string;
  /** «con logotipo A», «con texto», «sin bordado» (`describirGrupo`). */
  que: string;
};

/** CADA PERSONALIZACIÓN DISTINTA de la prenda con las piezas y tallas que la
 *  llevan, para enseñar UNA previa por cada una: con grupos, una sola previa
 *  haría creer que todas las piezas van igual, y eso es lo que se firma. Las
 *  tallas (y grupos) con personalización idéntica comparten previa. Sólo tallas
 *  con piezas. Sin grupos en la partida devuelve [] (la hoja pinta lo de siempre). */
export function previasPorGrupo(p: Pick<Partida, "renglones">): PreviaDeGrupo[] {
  if (!p.renglones.some(tieneGrupos)) return [];
  const letras = letrasDeLogos(p);
  const juntas: (PreviaDeGrupo & { tallas: { talla: string; n: number }[] })[] = [];
  for (const r of p.renglones) {
    if (entero(r.cantidad) === 0) continue;
    for (const g of gruposDe(r)) {
      let ya = juntas.find((x) => x.firma === g.firma);
      if (!ya) {
        ya = {
          firma: g.firma,
          sku: r.sku,
          elecciones: g.elecciones,
          piezas: 0,
          rotulo: "",
          que: describirGrupo(g.elecciones, letras),
          tallas: [],
        };
        juntas.push(ya);
      }
      ya.piezas += g.cantidad;
      const t = ya.tallas.find((x) => x.talla === r.talla);
      if (t) t.n += g.cantidad;
      else ya.tallas.push({ talla: r.talla, n: g.cantidad });
    }
  }
  return juntas.map(({ tallas, ...x }) => ({
    ...x,
    rotulo:
      `${x.piezas} ${x.piezas === 1 ? "pieza" : "piezas"} · ` +
      (tallas.length === 1 ? tallas[0]!.talla : tallas.map((t) => `${t.talla} ${t.n}`).join(" · ")),
  }));
}
