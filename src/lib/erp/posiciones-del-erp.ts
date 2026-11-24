import type {
  MedidaDelErp,
  PosicionDelErp,
  PosicionesDelErp,
  VistaDelErp,
} from "./contrato-bridge";
import {
  armarFilaConEspecificas,
  esPosicionDeTexto,
  filaDeRegionDelErp,
  filaDeLaFamilia,
  ordenEnLaFamilia,
  ORDEN_DE_FILAS,
  usosDeClave,
  type PosicionDelMapa,
  type PosicionEspecifica,
} from "@/lib/mapa-de-posiciones";
import { SUBLINEAS_QUE_NO_SE_BORDAN, genericoDeSku } from "@/lib/posiciones-de-la-prenda";
import { clavePosicion, posicionesDadasDeBajaDelModelo } from "@/lib/ajuste-logo";

/* LAS FILAS DE «¿DÓNDE VA?» DESDE EL ERP (v42) · funciones puras.
 *
 * Con el bridge vivo (o su copia), las regiones y posiciones de la prenda
 * salen de `Spu_RegionesPrendaPosic_Sel` (por cada vista de
 * `Spu_VistasClase_Lkp`), no de la copia fija
 * `datos-reales/derivados/regiones-por-prenda.json`. Sin bridge, nada de esto
 * corre y el mapa es exactamente el de `mapa-de-posiciones.ts`.
 *
 * QUÉ SE TOMA DEL ERP:
 *  - Qué filas hay: cada región del ERP se traduce a su fila por el NOMBRE
 *    («Manga Izquierda» → «Manga izquierda»), con la misma lectura que la
 *    copia (`filaDeRegionDelErp`). Sólo las que el ERP trae con posiciones,
 *    también las cinco de siempre (Diego, 2026-10-08).
 *  - Las posiciones exactas («+posiciones») de cada fila: las de su región
 *    (`idRegion`), ordenadas con un criterio inyectable (por omisión
 *    `EnListado` primero, luego `num_usos`, luego el orden del ERP); la
 *    pantalla las enseña todas, sin las de «TEXTO» para un logotipo y sólo
 *    ésas para un texto (`delTipoDeBordado`, UscImagenPrendaPosicion.cs:297-310).
 *  - La medida máxima por talla (diámetro / ancho / alto) de cada posición.
 *
 * QUÉ NO: las coordenadas. `PoscTop`/`PoscLeft` son píxeles sobre la imagen
 * de la vista del ERP, no sobre la foto de la prenda; el pin sigue en el
 * encuadre calibrado de `mapa-de-posiciones.ts`. Ni siquiera se usan para
 * ordenar: el orden de las filas es el de la lista de mostrador.
 *
 * DEPURAR: la eval `evals/datos/reglas-posiciones-del-erp.ts` corre esto
 * contra el recorte real `bridge/fixtures/Spu_RegionesPrendaPosic_Sel.json`.
 */

/** Lo que contestó /erp/posiciones para UNA vista de la prenda. */
export type VistaConPosiciones = {
  vista: Pick<VistaDelErp, "descripcion" | "archivo">;
  datos: PosicionesDelErp;
};

/** La clave completa con que la plataforma guarda una posición: línea +
 *  sublínea + clave (`0803P5`), la misma de `clavePosicion`. */
export const claveCompletaDelErp = (p: Pick<PosicionDelErp, "lin" | "subLin" | "clave">) =>
  `${p.lin.trim()}${p.subLin.trim()}${p.clave.trim()}`;

const normal = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

/** ¿La vista es la de atrás? Lo dice su nombre («Vista Espalda»). */
export const esVistaDeAtras = (v: Pick<VistaDelErp, "descripcion" | "archivo">) =>
  /ESPALDA|TRASER|ATRAS/.test(normal(`${v.descripcion} ${v.archivo}`));

const seBorda = (p: PosicionDelErp) =>
  !(SUBLINEAS_QUE_NO_SE_BORDAN as readonly string[]).includes(p.subLin.trim());
const usosDe = (p: PosicionDelErp) => usosDeClave(`${p.subLin.trim()}${p.clave.trim()}`);

/* «+posiciones» enseñaba las 5 más usadas (Diego, 2026-10-05). Desde el
 * 2026-10-08 enseña TODAS las de la región, como el menú del clic derecho del
 * ERP sobre el punto (`UscImagenPrendaPosicion.cs:355-370`), la más usada
 * primero. */

/** Un criterio de orden entre dos posiciones del ERP (negativo = `a` antes).
 *  Inyectable: el orden exacto del NT («agregar posiciones», por clave de
 *  posición, línea y sublínea) se está extrayendo de su código fuente; hasta
 *  entonces rige `ordenPorOmision`. */
export type CriterioDeOrden = (a: PosicionDelErp, b: PosicionDelErp) => number;

/** PROVISIONAL hasta tener el orden del NT: `EnListado` primero; luego la más
 *  usada (`num_usos` del catálogo por sublínea + clave). Empates: el orden en
 *  que vino del ERP (el sort es estable). */
export const ordenPorOmision: CriterioDeOrden = (a, b) => {
  const enListado = (p: PosicionDelErp) => (p.enListado != null && p.enListado > 0 ? 0 : 1);
  return enListado(a) - enListado(b) || (usosDe(b) ?? -1) - (usosDe(a) ?? -1);
};

/** «LAS 5 MÁS USADAS» (Diego, 2026-10-05): el orden sale del grid de
 *  «agregar posiciones» del NT, `spu_Posiciones_Grd`, cuyo `Agregado` cuenta
 *  en cuántas prendas de la clase está dada de alta cada clave de posición +
 *  línea + sublínea (COUNT sobre pvuPosicionPrenda). Mayor `Agregado` primero;
 *  empates: la marca `EnListado` (principal) y luego el orden del ERP. Una
 *  posición sin dato en el grid va al final. */
export function porMasUsadas(agregados: ReadonlyMap<string, number>): CriterioDeOrden {
  const de = (p: PosicionDelErp) => agregados.get(claveCompletaDelErp(p)) ?? -1;
  const enListado = (p: PosicionDelErp) => (p.enListado != null && p.enListado > 0 ? 0 : 1);
  return (a, b) => de(b) - de(a) || enListado(a) - enListado(b);
}

/** El mapa clave completa → `Agregado` desde la respuesta del grid. */
export function agregadosPorClave(
  filas: readonly { lin: string; subLin: string; clave: string; agregado: number }[],
): Map<string, number> {
  const m = new Map<string, number>();
  for (const f of filas) {
    const k = claveCompletaDelErp(f);
    m.set(k, Math.max(m.get(k) ?? 0, f.agregado));
  }
  return m;
}

/** Una posición por clave completa (línea + sublínea + clave): el ERP trae
 *  0801WJ dos veces en la manga izquierda de la camisa 13 (ids 493 y 511). */
export function sinRepetidas(ps: readonly PosicionDelErp[]): PosicionDelErp[] {
  const vistas = new Set<string>();
  return ps.filter((p) => {
    const k = claveCompletaDelErp(p);
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
}

export function ordenarPosicionesDelErp(
  ps: readonly PosicionDelErp[],
  criterio: CriterioDeOrden = ordenPorOmision,
): PosicionDelErp[] {
  return ps
    .map((p, i) => ({ p, i }))
    .sort((a, b) => criterio(a.p, b.p) || a.i - b.i)
    .map((x) => x.p);
}

/** La medida máxima de una posición en una talla, tal como la tiene el ERP. */
export type MedidaMaximaDelErp = {
  talla: string;
  diametro: number | null;
  ancho: number | null;
  alto: number | null;
};

/** La medida de la posición `claveCompleta` en `talla`. Sin talla, la mayor
 *  de todas. `null` si el ERP no la tiene tabulada (nunca se estima). */
export function medidaDelErp(
  medidas: readonly MedidaDelErp[],
  claveCompleta: string,
  talla?: string | null,
): MedidaMaximaDelErp | null {
  const deLaClave = medidas.filter((m) => claveCompletaDelErp(m) === claveCompleta);
  const t = (talla ?? "").trim().toUpperCase();
  const filas = t ? deLaClave.filter((m) => m.talla.trim().toUpperCase() === t) : deLaClave;
  if (filas.length === 0) return null;
  const mayor = [...filas].sort((a, b) => (ladoMayorCm(b) ?? 0) - (ladoMayorCm(a) ?? 0))[0]!;
  return { talla: mayor.talla, diametro: mayor.diametro, ancho: mayor.ancho, alto: mayor.alto };
}

/** El máximo con que hoy trabaja la pantalla (`maxCm`): el diámetro si es
 *  circular; si no, el ancho (la misma lectura que la copia fija). */
export function ladoMayorCm(
  m: Pick<MedidaMaximaDelErp, "diametro" | "ancho"> | null | undefined,
): number | null {
  if (!m) return null;
  return m.diametro ?? m.ancho ?? null;
}

function legible(d: string): string {
  const t = d.replace(/\s+/g, " ").trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Sublíneas de logotipo bordado: con éstas se enciende una fila nueva. */
const DE_LOGOTIPO = ["01", "03"];

export type FilasDelErp = {
  filas: PosicionDelMapa[];
  /** Regiones del ERP que no se saben dibujar sobre la foto (se omiten, y se
   *  dicen aquí para depurar). */
  regionesSinFila: string[];
};

/** Del payload del ERP (todas las vistas de la prenda) a las filas del mapa.
 *  `copia` son las filas de `posicionesDelMapa(sku)`: sólo se devuelven tal
 *  cual si el ERP no trae ni una región. */
export function filasDelErp(
  copia: readonly PosicionDelMapa[],
  vistas: readonly VistaConPosiciones[],
  talla?: string | null,
  criterio: CriterioDeOrden = ordenPorOmision,
  /** El SKU: el pico del cuello se encuadra por clase de prenda. */
  sku?: string,
): FilasDelErp {
  const porFila = new Map<string, PosicionDelErp[]>();
  /** Fila → sus regiones del ERP (la propia y las de su familia), en orden. */
  const regionesDeFila = new Map<
    string,
    { nombre: string; miembro: string; posiciones: PosicionDelErp[] }[]
  >();
  const regionesSinFila: string[] = [];
  const medidas = vistas.flatMap((v) => v.datos.medidas);
  /* DADAS DE BAJA NO SE OFRECEN (Diego, 2026-10-28: PB rechazado por «0803O9
   * no está dada de alta en el ERP para CAEJSMLB5502C»). El SP de posiciones
   * del ERP vivo trae también las de estatus 2 de la clase; el catálogo local
   * (`posicionesDadasDeBajaDelModelo`, pvuPosicionPrenda) sabe cuáles están de
   * baja para ESTE modelo, y el NT las rechaza al levantar. */
  const deBaja = new Set(
    sku ? posicionesDadasDeBajaDelModelo(genericoDeSku(sku)).map(clavePosicion) : [],
  );
  for (const v of vistas) {
    const atras = esVistaDeAtras(v.vista);
    for (const r of v.datos.regiones) {
      const miembro = filaDeRegionDelErp(r.nombre, atras);
      if (!miembro) {
        regionesSinFila.push(r.nombre);
        continue;
      }
      /* UN PUNTO POR REGIÓN (Diego, 2026-11-24; reemplaza `FAMILIA_DE` del
       * 2026-10-13 para el pecho): bolsa, bajo la bolsa e inferior son su
       * propio punto, como en el NT (`lib/puntos-por-region.ts`). El puño
       * sigue en su manga aquí porque ya pinta su punto propio (`puntosDePuno`). */
      const nombre = /^Pu.o/.test(miembro) ? filaDeLaFamilia(miembro) : miembro;
      const suyas = v.datos.posiciones.filter(
        (p) => p.idRegion === r.idRegion && !deBaja.has(claveCompletaDelErp(p)),
      );
      porFila.set(nombre, [...(porFila.get(nombre) ?? []), ...suyas]);
      regionesDeFila.set(nombre, [
        ...(regionesDeFila.get(nombre) ?? []),
        { nombre: legible(r.nombre), miembro, posiciones: suyas },
      ]);
    }
  }
  if (porFila.size === 0) return { filas: [...copia], regionesSinFila };

  const filas: PosicionDelMapa[] = [];
  for (const nombre of ORDEN_DE_FILAS) {
    const lista = porFila.get(nombre);
    if (!lista || lista.length === 0) {
      /* El ERP no trae la región, o la trae SIN posiciones: no hay posición
       * del ERP que ofrecer y la fila no va, tampoco las cinco de siempre
       * (Diego, 2026-10-08: sólo posiciones del ERP). */
      continue;
    }
    const bordables = lista.filter(seBorda);
    const ordenadas = sinRepetidas(ordenarPosicionesDelErp(bordables, criterio));
    /* «+posiciones» por región: la propia primero, luego su familia. */
    const regiones = [...(regionesDeFila.get(nombre) ?? [])].sort(
      (a, b) => ordenEnLaFamilia(nombre, a.miembro) - ordenEnLaFamilia(nombre, b.miembro),
    );
    const grupos = regiones
      .map((g) => ({
        nombre: g.nombre,
        especificas: sinRepetidas(
          ordenarPosicionesDelErp(g.posiciones.filter(seBorda), criterio),
        ).map((p) => ({
          clave: claveCompletaDelErp(p),
          descripcion: legible(p.descripcion),
          usos: usosDe(p),
        })),
      }))
      .filter((g) => g.especificas.length > 0);
    /* La fila se enciende con una posición de SU región si la tiene. */
    const propias = new Set(
      regiones
        .filter((g) => g.miembro === nombre)
        .flatMap((g) => g.posiciones.map(claveCompletaDelErp)),
    );
    const candidatas = propias.size
      ? ordenadas.filter((p) => propias.has(claveCompletaDelErp(p)))
      : ordenadas;
    /* «+posiciones»: TODAS las de la región ordenadas por el criterio (con el
     * grid de «agregar posiciones», las más usadas primero: `porMasUsadas`); la
     * pantalla enseña las `POSICIONES_A_LA_VISTA` (5) primeras. */
    const especificas: PosicionEspecifica[] = ordenadas.map((p) => ({
      clave: claveCompletaDelErp(p),
      descripcion: legible(p.descripcion),
      usos: usosDe(p),
    }));
    /* Un logotipo no se enciende en una de «TEXTO» (UscImagenPrendaPosicion.cs:305);
     * el filtro de «+posiciones» por tipo de bordado lo hace la pantalla
     * (`delTipoDeBordado`), igual con el ERP vivo que con la copia. */
    const logo = candidatas.filter(
      (p) => DE_LOGOTIPO.includes(p.subLin.trim()) && !esPosicionDeTexto(p.descripcion),
    );
    const rep =
      logo[0] ??
      candidatas.find((p) => !esPosicionDeTexto(p.descripcion)) ??
      candidatas[0] ??
      ordenadas[0] ??
      lista[0];
    if (!rep) continue;
    const claveRep = rep ? claveCompletaDelErp(rep) : "";
    const fila = armarFilaConEspecificas(
      nombre,
      {
        clave: claveRep,
        descripcion: rep?.descripcion ?? "",
        maxCm: rep ? ladoMayorCm(medidaDelErp(medidas, claveRep, talla)) : null,
      },
      especificas,
      lista.map(claveCompletaDelErp),
      lista.length > 0 && bordables.length === 0,
      sku,
      grupos,
    );
    if (fila) filas.push(fila);
  }
  /* LA GORRA SIN FRENTE (entrenamiento de pedidos, 2026-10-27). Sus regiones
   * vivas (Frente, Frente der./izq., Derecho, Izquierdo) todavía no tienen fila
   * en la foto (`filaDeRegionDelErp`) y sólo quedaba «Espalda». Mientras eso se
   * calibra, las filas que el ERP vivo no pudo dibujar salen de la copia del
   * mismo catálogo del ERP (volcado de pvuPosicionPrenda), no se inventan. */
  /* Sólo cuando la foto no sabe dibujar la MAYORÍA de las regiones vivas (la
   * gorra: 5 de 6). Un puño sin fila en la camisa no trae de vuelta las cinco
   * de siempre (Diego, 2026-10-08: sólo posiciones del ERP). */
  if (regionesSinFila.length > filas.length) {
    const vivas = new Set(filas.map((f) => f.nombre));
    for (const f of copia) if (!vivas.has(f.nombre)) filas.push(f);
    filas.sort((a, b) => ORDEN_DE_FILAS.indexOf(a.nombre) - ORDEN_DE_FILAS.indexOf(b.nombre));
  }
  return { filas, regionesSinFila };
}
