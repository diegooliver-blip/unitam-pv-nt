import { clavePosicion } from "@/lib/ajuste-logo";
import { CARGO_RECORTE_MANGA, type Eleccion, type Manga, type Partida, type RenglonTalla } from "@/lib/calculo";
import {
  modeloBase,
  nombreDeVariante,
  prendaDe,
  problemasDeLaPartida,
  tallasDelModelo,
  variantesDelModelo,
} from "@/lib/edicion-pedido";
import {
  avisoDeCorteDeManga,
  recorteDelServidor,
  seRecortaLaManga,
  type AvisoDeCorteDeManga,
} from "@/lib/manga-del-renglon";
import {
  activarGrupo,
  cambiarMangaDeGrupo,
  describirGrupo,
  fusionarIguales,
  gruposDe,
  idDelActivo,
  letrasDeLogos,
  mangaDeGrupo,
  motivoPorTopeDeRenglones,
  renglonConGrupos,
  separarPiezas,
  siguienteIdDeGrupo,
} from "@/lib/personalizacion/grupos-de-piezas";
import { moverPiezas } from "@/lib/personalizacion/mover-piezas";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { precioOficialDe } from "@/lib/precio-de-partida";

/* PERSONALIZAR PIEZAS (comentario 17 de sucursal, 2026-12-21) · puro.
 *
 * «De estas 10 camisas, a 3 córtales la manga», «2 de las M van en rojo», «una
 * lleva otro logo». NO hay entidad «pieza»: se eligen N piezas de un grupo de
 * una talla y se les cambia algo; eso las SEPARA en su propia línea
 * (`separarPiezas`), y si vuelven a quedar iguales a otras se juntan solas
 * (`fusionarIguales`). Lo que se apoya en lo que ya existe:
 *
 *   manga / recorte  → `cambiarMangaDeGrupo` (misma elegibilidad de catálogo que
 *                      el paso 2: `seRecortaLaManga`; recorte deducido con
 *                      `recorteDelServidor`, nunca tecleado).
 *   modelo/color/talla → `moverPiezas`, con las revalidaciones que le faltaban
 *                      (P17-R4): existencias, precio, talla y POSICIONES del
 *                      destino. Lo que no tiene lugar en la prenda destino NO se
 *                      copia en silencio: sale en `sinLugar`.
 *
 * COBRO: el corte de manga cuesta `CARGO_RECORTE_MANGA` = $0 (`calculo.ts`,
 * Diego 2026-10-08: «el corte de manga es gratis, no lleva costo NUNCA»). Los
 * demás montos (precio de otra talla o color) los recalcula el servidor; aquí
 * sólo se exige que el destino TENGA precio.
 *
 * AVISO DE MANGA: por GRUPO, con `avisoDeCorteDeManga`. Avisa, no bloquea ni
 * mueve el logotipo: `datos-reales/` no trae medidas de manga corta (hueco
 * declarado en `manga-del-renglon.ts`).
 *
 * Nunca lanza: lo que no se puede deja el pedido IGUAL (misma referencia) y lo
 * dice en `bloqueo`, con las salidas que la pantalla ofrece. */

export type PiezasElegidas = {
  partidaId: string;
  sku: string;
  /** El grupo del que salen. Ausente = el activo de esa talla. */
  grupoId?: string;
  /** Cuántas piezas de ese grupo (1…las que tenga). El número es una CUENTA,
   *  no una identidad: las piezas de un grupo son indistinguibles. */
  cantidad: number;
};

export type CambioDePiezas = {
  /** "Corta" = corte de manga; "Original" = la de fábrica. */
  manga?: Manga;
  /** SKU del modelo destino (con o sin color). */
  modelo?: string;
  /** Nombre del color entre las variantes del modelo. */
  color?: string;
  talla?: string;
  /** Otro juego de bordados para esas piezas (lo arma el estudio existente). */
  elecciones?: Record<string, Eleccion>;
};

export type FuenteDeExistencias = (modelo: string, talla: string) => number | null | undefined;

export type BloqueoDePersonalizar = {
  tipo: "seleccion" | "agotado" | "precio" | "talla" | "corte" | "catalogo" | "tope";
  motivo: string;
  /** Lo que la pantalla ofrece para salir; la última siempre deja todo igual. */
  salidas: readonly string[];
};

export const SALIDA_DEJAR_IGUAL = "Dejarlo como estaba";

export type ResultadoDePersonalizar = {
  /** Las MISMAS partidas (misma referencia) si no se aplicó nada. */
  partidas: Partida[];
  aplicado: boolean;
  piezas: number;
  /** Qué cambió, en palabras de mostrador, para la franja con «Deshacer». */
  enPalabras: string;
  /** Dónde quedaron las piezas, para enfocar la pantalla o abrir el estudio. */
  destino?: { partidaId: string; sku: string };
  bloqueo?: BloqueoDePersonalizar;
  /** Bordados que la prenda destino no admite y por eso NO se copiaron. */
  sinLugar: { posicion: string; motivo: string }[];
  /** El aviso de posiciones de manga del GRUPO cortado (no bloquea). */
  avisoDeManga?: AvisoDeCorteDeManga;
  avisos: string[];
  /** El costo del cambio, para decirlo en el momento. */
  costo: { monto: number; texto: string };
  /** `false` = sin ERP en vivo no hay tope de existencias (y se dice). */
  existenciaVerificada: boolean;
};

const piezasEnPalabras = (n: number) => `${n} ${n === 1 ? "pieza" : "piezas"}`;
const pasan = (n: number) => (n === 1 ? "pasa" : "pasan");
const conContenido = (e: Eleccion | undefined): boolean =>
  Boolean(e && (e.logo || e.logoNombre || e.texto.texto.trim()));

/** La prenda destino del cambio (la misma resolución que `moverPiezas`). */
function prendaDestino(p: Partida, c: CambioDePiezas) {
  if (!c.modelo && !c.color) return { prenda: prendaDe(p.modelo), error: "" };
  let prenda = c.modelo ? prendaDe(c.modelo) : undefined;
  if (c.modelo && !prenda) {
    const variantes = variantesDelModelo(c.modelo);
    prenda = variantes.find((v) => v.sku === c.modelo) ?? (c.color ? undefined : variantes[0]);
  }
  if (c.color) {
    const color = c.color.trim().toUpperCase();
    prenda = variantesDelModelo(prenda?.sku ?? c.modelo ?? p.modelo).find(
      (v) => v.color.trim().toUpperCase() === color,
    );
    if (!prenda) return { prenda: undefined, error: `El modelo no tiene el color ${c.color}.` };
  }
  if (!prenda)
    return { prenda: undefined, error: `El modelo ${c.modelo} no está en el catálogo.` };
  return { prenda, error: "" };
}

/** Las posiciones del juego que la prenda `sku` no tiene en su catálogo. */
export function posicionesSinLugar(
  juego: Record<string, Eleccion>,
  sku: string,
): { posicion: string; motivo: string }[] {
  const suyas = new Set(posicionesDeLaPrenda(sku).posiciones.map((x) => clavePosicion(x)));
  return Object.keys(juego)
    .filter((k) => conContenido(juego[k]) && !suyas.has(k))
    .map((k) => ({
      posicion: k,
      motivo: `La posición ${k} no existe en ${sku}: ese bordado no se copió. Ponlo de nuevo en «Bordado».`,
    }));
}

const COSTO_SIN_CAMBIO = { monto: 0, texto: "" };
/** El costo del corte de manga, citando su origen (`CARGO_RECORTE_MANGA`). */
export const costoDelCorte = (piezas: number) => {
  const monto = CARGO_RECORTE_MANGA * piezas;
  return { monto, texto: monto === 0 ? "sin costo" : `$${monto.toFixed(2)}` };
};

export function personalizarPiezas(
  pedido: { partidas: readonly Partida[] },
  seleccion: PiezasElegidas,
  cambio: CambioDePiezas,
  opciones: { existencia?: FuenteDeExistencias } = {},
): ResultadoDePersonalizar {
  const mismas = pedido.partidas as Partida[];
  const base = {
    partidas: mismas,
    aplicado: false,
    piezas: 0,
    enPalabras: "",
    sinLugar: [],
    avisos: [],
    costo: COSTO_SIN_CAMBIO,
    existenciaVerificada: false,
  } satisfies ResultadoDePersonalizar;
  const bloquear = (
    tipo: BloqueoDePersonalizar["tipo"],
    motivo: string,
    salidas: readonly string[] = [],
  ): ResultadoDePersonalizar => ({
    ...base,
    bloqueo: { tipo, motivo, salidas: [...salidas, SALIDA_DEJAR_IGUAL] },
  });

  const p = mismas.find((x) => x.id === seleccion.partidaId);
  const r = p?.renglones.find((x) => x.sku === seleccion.sku);
  if (!p || !r) return bloquear("seleccion", "No se encontró la talla de esas piezas.");
  const g = gruposDe(r).find((x) => (seleccion.grupoId ? x.id === seleccion.grupoId : x.activo));
  if (!g) return bloquear("seleccion", "No se encontró el grupo de piezas.");
  const n = seleccion.cantidad;
  if (!Number.isInteger(n) || n < 1 || n > g.cantidad)
    return bloquear("seleccion", `Ese grupo tiene ${piezasEnPalabras(g.cantidad)}.`);

  /* ── A dónde van ─────────────────────────────────────────────────────── */
  const { prenda, error } = prendaDestino(p, cambio);
  if (error) return bloquear("catalogo", error, ["Elegir otro color"]);
  const modeloDestino = prenda?.sku ?? p.modelo;
  const talla = cambio.talla ?? r.talla;
  const otraPrenda = modeloDestino !== p.modelo;
  const seMueve = otraPrenda || talla !== r.talla;
  const actual = mangaDeGrupo(r, g);
  const manga = cambio.manga ?? actual.manga;
  const cambiaManga = cambio.manga !== undefined && cambio.manga !== actual.manga;
  const cambiaJuego = cambio.elecciones !== undefined;
  if (!seMueve && !cambiaManga && !cambiaJuego)
    return { ...base, enPalabras: "Esas piezas ya están así." };

  /* ── Revalidaciones del destino (P17-R4) ─────────────────────────────── */
  const salidaDeDestino = otraPrenda ? "Elegir otro color" : "Elegir otra talla";
  let existenciaVerificada = false;
  const avisos: string[] = [];
  if (seMueve) {
    const tallas = tallasDelModelo(modeloDestino);
    if (tallas.length > 0 && !tallas.includes(talla))
      return bloquear("talla", `La talla ${talla} no existe en ${prenda?.descripcion ?? modeloDestino}.`, [
        "Elegir otra talla",
      ]);
    if (precioOficialDe(modeloDestino, talla, p.lista) <= 0)
      return bloquear("precio", `Talla ${talla}: sin precio en la lista ${p.lista}.`, [
        salidaDeDestino,
      ]);
    const hay = opciones.existencia?.(modeloDestino, talla);
    if (hay == null) {
      avisos.push("Sin el ERP en vivo no hay tope de existencias: se verifica al levantar.");
    } else {
      existenciaVerificada = true;
      const yaPedidas = mismas
        .filter((x) => x.modelo === modeloDestino)
        .reduce((a, x) => a + (x.renglones.find((y) => y.talla === talla)?.cantidad ?? 0), 0);
      if (yaPedidas + n > hay) {
        const que = otraPrenda
          ? `${prenda ? nombreDeVariante(prenda) : modeloDestino} talla ${talla}`
          : `la talla ${talla}`;
        return bloquear(
          "agotado",
          hay <= 0
            ? `Agotado: no hay existencia de ${que}.`
            : `De ${que} hay ${hay} y el pedido llevaría ${yaPedidas + n}.`,
          [salidaDeDestino],
        );
      }
    }
  }
  /* El corte sólo en prendas de manga larga elegibles (regla de catálogo). */
  if (manga === "Corta" && (cambiaManga || seMueve) && !seRecortaLaManga(modeloDestino)) {
    if (cambiaManga)
      return bloquear("corte", "A esta prenda no se le corta la manga: no es de manga larga.");
    avisos.push("La prenda destino no es de manga larga: esas piezas van sin corte de manga.");
  }
  const mangaFinal: Manga = manga === "Corta" && !seRecortaLaManga(modeloDestino) ? "Original" : manga;
  const recorteFinal = recorteDelServidor(modeloDestino, mangaFinal);

  /* ── 1. Apartar esas piezas en su propio grupo (con su juego y su manga) ─ */
  const activoDeAntes = idDelActivo(r);
  let ren: RenglonTalla = r;
  let gid = g.id;
  if (n < g.cantidad) {
    const deG = activarGrupo(r, g.id);
    gid = siguienteIdDeGrupo(deG);
    ren = separarPiezas(deG, n, true);
    if (ren === deG) return bloquear("seleccion", "No se pudieron separar esas piezas.");
  }
  /* ── 2. Su juego: el nuevo, o el suyo sin lo que no cabe en el destino ── */
  const juegoDe = () => gruposDe(ren).find((x) => x.id === gid)?.elecciones ?? {};
  let juego = cambio.elecciones ?? juegoDe();
  const sinLugar = modeloBase(modeloDestino) === modeloBase(p.modelo) ? [] : posicionesSinLugar(juego, modeloDestino);
  if (sinLugar.length > 0) {
    const fuera = new Set(sinLugar.map((x) => x.posicion));
    juego = Object.fromEntries(Object.entries(juego).filter(([k]) => !fuera.has(k)));
  }
  if (cambiaJuego || sinLugar.length > 0) {
    const grupos = gruposDe(ren);
    ren =
      grupos.length === 1
        ? { ...ren, elecciones: juego }
        : renglonConGrupos(
            ren,
            grupos.map((x) => (x.id === gid ? { ...x, elecciones: juego } : x)),
            idDelActivo(ren),
          );
  }
  /* ── 3. Su manga ─────────────────────────────────────────────────────── */
  if (mangaFinal !== actual.manga || recorteFinal !== actual.recorte)
    ren = cambiarMangaDeGrupo(ren, gid, { manga: mangaFinal, recorte: recorteFinal });

  /* ── 4. Moverlas, o juntarlas con las que queden iguales ─────────────── */
  let partidas: Partida[];
  let destino = { partidaId: p.id, sku: r.sku };
  if (seMueve) {
    const conApartado = mismas.map((x) =>
      x === p ? { ...p, renglones: p.renglones.map((y) => (y === r ? ren : y)) } : x,
    );
    const movido = moverPiezas(
      { partidas: conApartado },
      { partidaId: p.id, sku: r.sku, grupoId: gid },
      n,
      {
        ...(otraPrenda ? { modelo: modeloDestino } : {}),
        ...(talla !== r.talla ? { talla } : {}),
      },
    );
    if (movido.movidas === 0)
      return bloquear("catalogo", movido.avisos[0] ?? "No se pudieron mover esas piezas.", [
        salidaDeDestino,
      ]);
    partidas = movido.partidas;
    if (movido.destino) destino = movido.destino;
    /* La talla de origen recupera su grupo activo y junta lo que quedó igual. */
    partidas = partidas.map((x) =>
      x.id !== p.id
        ? x
        : {
            ...x,
            renglones: x.renglones.map((y) => (y.sku === r.sku ? asentarOrigen(y, activoDeAntes) : y)),
          },
    );
  } else {
    partidas = mismas.map((x) =>
      x === p
        ? { ...p, renglones: p.renglones.map((y) => (y === r ? asentarOrigen(ren, activoDeAntes) : y)) }
        : x,
    );
  }

  /* ── 5. Lo que el resultado dejó inválido frena ANTES de escribir ────── */
  const pDestino = partidas.find((x) => x.id === destino.partidaId);
  for (const x of new Set([partidas.find((y) => y.id === p.id), pDestino])) {
    const tope = x ? motivoPorTopeDeRenglones(x) : null;
    if (tope) return bloquear("tope", tope);
  }
  if (pDestino && seMueve) {
    const mal = problemasDeLaPartida(pDestino).find(
      (x) =>
        (x.tipo === "existencia" || x.tipo === "precio" || x.tipo === "talla") &&
        x.motivo.includes(talla),
    );
    if (mal)
      return bloquear(
        mal.tipo === "existencia" ? "agotado" : mal.tipo === "precio" ? "precio" : "talla",
        mal.motivo,
        [salidaDeDestino],
      );
  }

  /* ── 6. En palabras ──────────────────────────────────────────────────── */
  const hechos: string[] = [];
  if (otraPrenda && prenda)
    hechos.push(
      modeloBase(prenda.sku) === modeloBase(p.modelo)
        ? `al color ${nombreDeVariante(prenda)}`
        : `al modelo ${prenda.descripcion || prenda.sku}`,
    );
  if (talla !== r.talla) hechos.push(`a talla ${talla}`);
  if (mangaFinal !== actual.manga)
    hechos.push(mangaFinal === "Corta" ? "a corte de manga" : "a manga larga, sin corte");
  if (cambiaJuego) hechos.push("a otro bordado");
  const cortadas = mangaFinal === "Corta" && recorteFinal;
  const avisoDeManga = cortadas
    ? avisoDeCorteDeManga({ recorte: true, elecciones: juego })
    : undefined;
  return {
    partidas,
    aplicado: true,
    piezas: n,
    enPalabras: `${piezasEnPalabras(n)} de ${r.talla} ${pasan(n)} ${hechos.join(", ")}`,
    destino,
    sinLugar,
    ...(avisoDeManga ? { avisoDeManga } : {}),
    avisos: [...avisos, ...(avisoDeManga?.hayConflicto ? [avisoDeManga.aviso] : [])],
    costo: mangaFinal !== actual.manga && cortadas ? costoDelCorte(n) : COSTO_SIN_CAMBIO,
    existenciaVerificada,
  };
}

/** Junta lo que quedó igual y devuelve el grupo activo de antes, si sigue. */
function asentarOrigen(r: RenglonTalla, activoDeAntes: string): RenglonTalla {
  const junto = fusionarIguales(r);
  return gruposDe(junto).some((x) => x.id === activoDeAntes)
    ? activarGrupo(junto, activoDeAntes)
    : junto;
}

/* ── Lectura agrupada (P17-R6) ─────────────────────────────────────────── */

export type LineaDelResumen = {
  partidaId: string;
  sku: string;
  talla: string;
  cantidad: number;
  /** "manga larga" | "corte de manga" | "" (prenda sin manga que cortar). */
  manga: string;
  cortada: boolean;
  /** «con logotipo A», «sin bordado»… (`describirGrupo`). */
  bordado: string;
  /** «8 × Camisa azul M · manga larga». */
  texto: string;
  /** Los grupos de la talla que esta línea junta (para «Personalizar pieza»). */
  grupos: string[];
};

/** Las líneas del resumen de UNA prenda: los grupos que se leen igual van en
 *  una sola línea. El bordado sólo se nombra si en la prenda hay más de uno. */
export function lineasDelResumen(
  p: Pick<Partida, "id" | "modelo" | "descripcion" | "color" | "renglones">,
): LineaDelResumen[] {
  const letras = letrasDeLogos(p);
  const deMangaLarga = seRecortaLaManga(p.modelo);
  const nombre = [p.descripcion || p.modelo, p.color].filter(Boolean).join(" ");
  const lineas: LineaDelResumen[] = [];
  for (const r of p.renglones) {
    if (r.cantidad <= 0) continue;
    for (const g of gruposDe(r)) {
      const m = mangaDeGrupo(r, g);
      const cortada = m.manga === "Corta" || m.recorte;
      const manga = cortada ? "corte de manga" : deMangaLarga ? "manga larga" : "";
      const bordado = describirGrupo(g.elecciones, letras);
      const ya = lineas.find(
        (x) => x.sku === r.sku && x.manga === manga && x.bordado === bordado,
      );
      if (ya) {
        ya.cantidad += g.cantidad;
        ya.grupos.push(g.id);
      } else
        lineas.push({
          partidaId: p.id,
          sku: r.sku,
          talla: r.talla,
          cantidad: g.cantidad,
          manga,
          cortada,
          bordado,
          texto: "",
          grupos: [g.id],
        });
    }
  }
  const variosBordados = new Set(lineas.map((x) => x.bordado)).size > 1;
  for (const x of lineas)
    x.texto = [
      `${x.cantidad} × ${nombre} ${x.talla}`,
      ...(x.manga ? [x.manga] : []),
      ...(variosBordados ? [x.bordado] : []),
    ].join(" · ");
  return lineas;
}
