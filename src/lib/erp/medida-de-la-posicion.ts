import { buscarPosicion } from "@/lib/ajuste-logo";
import { revisarMedidaEnLaFila } from "@/lib/erp/aro-de-trabajo";

/* ¿CABE EL LOGOTIPO EN LA POSICIÓN, EN LAS TALLAS DE LA PARTIDA? · funciones puras.
 *
 * REGLA DEL ERP (Diego, 2026-10-08: «+posiciones» se filtra por medida como el NT).
 *
 * `Unitam.UI/SolicitudLogotipos/UscImagenPrendaPosicion.cs:312-321`: con el
 * logotipo ya medido, el clic derecho del pedido sólo ofrece las posiciones
 * para las que `ValidaMedidaPosicionTalla` devuelve `false`; si a la región no
 * le queda ninguna, el punto no se dibuja (`:355`).
 *
 * `Unitam.Core/SolicitudLogotipos/Models/ManualMedidasEditor.cs:2797-2869`
 * (`ValidaMedidaPosicionTalla`): recorre TODAS las tallas de la partida; para
 * cada una busca la medida de la posición en esa talla (`menuItem.Medidas` por
 * `IdTipoPrenda` + `Talla1`, `:2823-2824`). Si la encuentra y el logotipo la
 * excede (`ValidaMedida`), la posición se quita. Si la talla NO tiene medida
 * (`tallasNoEnc`, `:2851-2854`), no pasa nada: el aviso está comentado
 * (`:2856-2866`) y la posición se sigue ofreciendo — «posiciones sin medida en
 * talla SÍ seleccionables» (Diego, 2026-10-07).
 *
 * `ManualMedidasEditor.cs:599-683` (`ValidaMedida`), medida = lado mayor del logo:
 *   C_Diametro S, V_Diametro ""  → excede si lado mayor > Diametro
 *   C_Diametro S, V_Diametro "W" → excede si lado mayor > Ancho  o  alto > Alto
 *   C_Diametro S, V_Diametro "H" → excede si lado mayor > Alto   o  ancho > Ancho
 *   C_Diametro N                 → excede si ancho > Ancho  o  alto > Alto
 * Sin tolerancia ni redondeo: comparación estricta `>` en cm.
 *
 * NO REPLICADO (declarado): en los tres casos con aro, si el lado mayor cabe,
 * el ERP además revisa que cada PUNTO del contorno quede dentro del círculo del
 * aro (`:610-620`, `:630-640`, `:651-661`, con `HolguraAro`). Aquí no viajan los
 * puntos del contorno del ERP, así que sólo se compara la caja: un logo cuya
 * caja cabe pero cuyas esquinas salen del círculo el ERP lo quitaría y aquí no.
 * Tampoco: el caso `GetWH` sin medida (`:2830-2835`, quita la posición); aquí
 * el filtro sólo corre cuando el logo YA tiene ancho y alto en cm.
 * Un valor nulo en el ERP se trata como «sin medida» (no filtra); en el volcado
 * de 2026-10-08 ninguna fila trae nulo el lado que su modo compara.
 *
 * DEPURAR: `evals/datos/reglas-medida-de-la-posicion.ts` (casos reales
 * verificados por SQL contra pvuPosicionPrendaDetalle). */

/** La medida de UNA posición en UNA talla, con su modo de medir. */
export type MedidaDeTalla = {
  cDiametro: string | null | undefined;
  vDiametro: string | null | undefined;
  ancho: number | null;
  alto: number | null;
  diametro: number | null;
};

export type MedidaDelLogo = {
  anchoCm: number;
  altoCm: number;
  /** El contorno real del logotipo (cualquier escala): con aro, el NT prueba
   *  CADA PUNTO contra el círculo. Sin él se supone la caja llena. */
  forma?: readonly { x: number; y: number }[] | null | undefined;
};

/** `ValidaMedida` (ManualMedidasEditor.cs:599-683), sin la revisión de puntos.
 *  `true` excede, `false` cabe, `null` la posición no trae el lado que compara. */
export function excedeLaMedida(logo: MedidaDelLogo, m: MedidaDeTalla): boolean | null {
  const porLaCaja = excedeLaCaja(logo, m);
  if (porLaCaja !== false) return porLaCaja;
  /* 2026-12-14 · LOS PUNTOS CONTRA EL CÍRCULO DEL ARO (MME:610-620, :630-640,
   * :651-661), que aquí estaba declarado «NO REPLICADO». Sin esto el estudio
   * ofrecía 8.4 × 8.4 en un aro de 8.5 y el cierre —que sí lo revisa, como el
   * NT— lo rechazaba. Es la MISMA función del cierre (`aro-de-trabajo.ts`). */
  const rev = revisarMedidaEnLaFila(logo, m, logo.forma);
  return rev ? !rev.ok : false;
}

/** Sólo la caja (`ValidaMedida` sin la revisión de puntos). */
export function excedeLaCaja(logo: MedidaDelLogo, m: MedidaDeTalla): boolean | null {
  const ancho = logo.anchoCm;
  const alto = logo.altoCm;
  const lado = ancho > alto ? ancho : alto;
  const c = (m.cDiametro ?? "").trim().toUpperCase();
  const v = (m.vDiametro ?? "").trim().toUpperCase();
  const A = m.ancho;
  const H = m.alto;
  const D = m.diametro;
  if (c === "S" && v === "") return D == null ? null : lado > D;
  if (c === "S" && v === "W") return A == null || H == null ? null : lado > A || alto > H;
  if (c === "S" && v === "H") return A == null || H == null ? null : lado > H || ancho > A;
  if (c === "N") {
    if (A == null && H == null) return null;
    return (ancho > 0 && A != null && ancho > A) || (alto > 0 && H != null && alto > H);
  }
  /* Otro modo: el ERP no entra a ninguna rama y no marca exceso (`:603`, `:625`). */
  return false;
}

export type CabeEnLaPosicion = {
  cabe: boolean;
  /** Tallas de la partida donde el logotipo excede la medida. */
  tallasQueExceden: string[];
  /** Tallas de la partida sin medida registrada en esta posición. */
  tallasSinMedida: string[];
};

/** `ValidaMedidaPosicionTalla` (ManualMedidasEditor.cs:2797-2869): la posición
 *  se queda si en NINGUNA talla de la partida el logotipo excede su medida. */
export function cabeEnLaPosicion(
  logo: MedidaDelLogo,
  tallas: readonly string[],
  medidaEnTalla: (talla: string) => MedidaDeTalla | null,
): CabeEnLaPosicion {
  const tallasQueExceden: string[] = [];
  const tallasSinMedida: string[] = [];
  for (const t of [...new Set(tallas.map((x) => x.trim().toUpperCase()).filter(Boolean))]) {
    const m = medidaEnTalla(t);
    const excede = m ? excedeLaMedida(logo, m) : null;
    if (excede == null) tallasSinMedida.push(t);
    else if (excede) tallasQueExceden.push(t);
  }
  return { cabe: tallasQueExceden.length === 0, tallasQueExceden, tallasSinMedida };
}

/** ¿El logotipo tiene medida en cm? Sólo entonces corre el filtro (`:312`). */
export const logoMedido = (
  anchoCm: number | null | undefined,
  altoCm: number | null | undefined,
): MedidaDelLogo | null =>
  anchoCm != null && altoCm != null && anchoCm > 0 && altoCm > 0 ? { anchoCm, altoCm } : null;

/** Las posiciones de una lista que el ERP ofrecería con este logotipo y estas
 *  tallas (`UscImagenPrendaPosicion.cs:314-321`). Sin logo medido, todas. */
export function queCaben<T extends { clave: string }>(
  lista: readonly T[],
  logo: MedidaDelLogo | null,
  tallas: readonly string[],
  medidaDe: (clave: string, talla: string) => MedidaDeTalla | null,
): T[] {
  if (!logo) return [...lista];
  return lista.filter((x) => cabeEnLaPosicion(logo, tallas, (t) => medidaDe(x.clave, t)).cabe);
}

/** La medida desde el CATÁLOGO LOCAL (`matriz-posiciones.json`, volcado de
 *  pvuPosicionPrenda + pvuPosicionPrendaDetalle): la clave dentro del modelo. */
export function medidaDelCatalogo(
  clave: string,
  talla: string,
  modelo?: string | null,
): MedidaDeTalla | null {
  const p = buscarPosicion(clave, modelo);
  const m = p?.medidas[talla.trim().toUpperCase()];
  if (!p || !m) return null;
  return {
    cDiametro: p.cDiametro,
    vDiametro: p.vDiametro,
    ancho: m.ancho,
    alto: m.alto,
    diametro: m.diametro,
  };
}

/** Aviso en palabras de mostrador cuando la posición YA elegida deja de caber
 *  al cambiar el tamaño. No se cambia sola: lo decide quien atiende. */
export function avisoNoCabe(nombre: string, r: CabeEnLaPosicion): string {
  const tallas = r.tallasQueExceden.join(", ");
  return `Con este tamaño el logotipo ya no cabe en ${nombre.toLowerCase()} (talla${
    r.tallasQueExceden.length > 1 ? "s" : ""
  } ${tallas}). Hazlo más chico o escoge otra posición.`;
}
