import { revisarMedida, type FaltaMedida, type OpcionMediano } from "@/lib/limites-logo";

/* El aro manda la medida · Bordados, Pedidos y SolicitudLogotipos del ERP
 * (2026-09-11).
 *
 * El ARO es el bastidor: el marco redondo donde se tensa la prenda para que la
 * máquina pueda bordar. El manual de medidas dibuja el logotipo en PÍXELES
 * sobre la foto del arte, pero lo que sale de la máquina son CENTÍMETROS de
 * hilo. La HOLGURA es el puente entre los dos: cuántos píxeles de pantalla
 * valen un centímetro bordado. No es una constante, y por eso esta regla
 * existe: cada aro encuadra el arte a una escala distinta, así que el mismo
 * dibujo en el mismo número de píxeles mide 5.7 cm en el aro de 5.5 y 16.8 cm
 * en el de 28.
 *
 * QUÉ SE ROMPE SIN ESTO. Tomar la holgura equivocada no da un error en
 * pantalla: da un número creíble. El logotipo se manda a producción con una
 * medida que no es la que se vio, se borda a otra escala y la prenda se
 * reborda o se pierde. El cliente ya firmó el diseño que vio.
 *
 * Y HAY UN AGUJERO EN EL ERP QUE AQUÍ NO SE COPIA. Un aro que no está en la
 * lista devuelve holgura 0 (`ManualMedidasEditor.cs:1351-1356`) y el cálculo
 * divide entre cero de todos modos (`:1339` y `:1345`, sin guardia). Aquí no se
 * aproxima al aro más parecido ni se le pone un valor razonable: se declara que
 * con ese aro no se puede calcular la medida, y se dice por qué.
 */

/* ── 1. El aro y su holgura ──────────────────────────────────────────────── */

/** `ManualMedidasEditor.cs:1351-1356 — HolguraAro()`
 *
 *     int holgura = (this.aro == 5.5) ? 50 : (this.aro == 8.5) ? 35 :
 *                   (this.aro == 11) ? 32 : (this.aro == 13) ? 32 :
 *                   (this.aro == 28) ? 17 : 0;
 *
 * Los cinco aros que el ERP sabe convertir. Píxeles por centímetro bordado.
 * El 11 y el 13 comparten holgura 32: así está en el código del ERP y así se
 * deja; no se interpola nada entre ellos. */
export const HOLGURA_POR_ARO = [
  { aro: 5.5, holgura: 50 },
  { aro: 8.5, holgura: 35 },
  { aro: 11, holgura: 32 },
  { aro: 13, holgura: 32 },
  { aro: 28, holgura: 17 },
] as const;

/** Los diámetros de bastidor que el ERP reconoce, en centímetros. */
export const AROS_CONOCIDOS: readonly number[] = HOLGURA_POR_ARO.map((x) => x.aro);

/** Cuántos píxeles de pantalla son un centímetro bordado con este aro.
 *
 * `null` cuando el aro no está en la lista. No es lo mismo que cero: cero es lo
 * que el ERP devuelve y con eso se rompe. `null` dice «no se puede calcular». */
export function holguraDeAro(aro: number): number | null {
  const fila = HOLGURA_POR_ARO.find((x) => x.aro === aro);
  return fila ? fila.holgura : null;
}

export const aroConocido = (aro: number): boolean => holguraDeAro(aro) !== null;

/** Lo que hay que decirle a quien tiene un aro que el sistema no conoce. */
export function motivoAroDesconocido(aro: number): string {
  return `No se puede sacar la medida con un aro de ${aro} cm: el sistema solo sabe convertir los aros de ${AROS_CONOCIDOS.join(", ")} cm. Hay que preguntar a Bordados con qué bastidor se va a montar antes de prometer una medida.`;
}

/* ── 2. Se trunca, no se redondea ────────────────────────────────────────── */

/** `ManualMedidasEditor.cs:1028-1042 — Truncate(decimal d, byte decimals)`
 *
 * El ERP redondea y, si el redondeo subió, le resta una décima. Eso es cortar,
 * no redondear: 12.98 se queda en 12.9, no sube a 13.0.
 *
 * POR QUÉ IMPORTA LA DIFERENCIA. La medida que se captura es la que la máquina
 * intenta bordar y la que se compara contra el tope de la posición. Redondear
 * hacia arriba agranda el logotipo una décima que nadie midió, y una décima de
 * más es justo lo que hace que un bordado no entre en el bolsillo. Cortar
 * siempre se queda del lado seguro.
 *
 * El ajuste del ruido binario no es un redondeo disfrazado: una medida real es
 * un entero de píxeles entre 17, 32, 35 o 50, así que o cae exactamente en una
 * décima o se separa de ella por más de dos centésimas. Nada cae en medio. */
export function truncarUnDecimal(valor: number): number {
  if (!Number.isFinite(valor)) return 0;
  const decimas = valor * 10;
  const entera = Math.round(decimas);
  // 128.99999999999997 es 129: eso es ruido del binario, no una décima menos.
  const cortada = Math.abs(decimas - entera) < 1e-9 ? entera : Math.trunc(decimas);
  return cortada === 0 ? 0 : cortada / 10;
}

/* ── 3. Ancho y alto a partir del recuadro ───────────────────────────────── */

/** `ManualMedidasEditor.cs:1335-1347 — CalculaMedida(tipo, m1, m2)`
 *  y `:1760-1779 — CalculaMedidasLogotipo()`
 *
 *     decimal ancho = (Convert.ToDecimal(m2) - Convert.ToDecimal(m1)) / this.HolguraAro();
 *     return this.Truncate(anchoCalculado, 1);
 */
export type Medida =
  | { readonly calculada: true; readonly cm: number }
  | { readonly calculada: false; readonly porQueNo: string };

/** Una medida en centímetros a partir de dos coordenadas de pantalla.
 *
 * La coordenada final tiene que ir después de la inicial. El ERP no lo revisa y
 * con el recuadro al revés devuelve un ancho negativo, que después se guarda
 * como medida del logotipo. Un ancho negativo no es una medida chica: es un
 * recuadro mal trazado, y hay que volver a trazarlo. */
export function medidaEnCm(aro: number, inicio: number, fin: number): Medida {
  const holgura = holguraDeAro(aro);
  if (holgura === null) return { calculada: false, porQueNo: motivoAroDesconocido(aro) };
  if (!Number.isFinite(inicio) || !Number.isFinite(fin))
    return {
      calculada: false,
      porQueNo: "Faltan coordenadas del recuadro en el manual de medidas.",
    };
  if (fin < inicio)
    return {
      calculada: false,
      porQueNo:
        "El recuadro quedó al revés: el punto final está antes del inicial. Hay que volver a marcarlo sobre el arte.",
    };
  return { calculada: true, cm: truncarUnDecimal((fin - inicio) / holgura) };
}

/** Las cuatro coordenadas que el manual de medidas deja marcadas sobre el arte,
 *  en píxeles de pantalla. En el ERP salen de `listCoordenadas` (`:1767-1770`). */
export type Recuadro = {
  xIzquierda: number;
  xDerecha: number;
  yArriba: number;
  yAbajo: number;
};

export type MedidasLogotipo =
  | { readonly calculada: true; readonly ancho: number; readonly alto: number }
  | { readonly calculada: false; readonly porQueNo: string };

/** Ancho y alto del logotipo, en centímetros, con el aro con el que se trazó. */
export function medidasDelLogotipo(aro: number, recuadro: Recuadro): MedidasLogotipo {
  const ancho = medidaEnCm(aro, recuadro.xIzquierda, recuadro.xDerecha);
  if (!ancho.calculada) return { calculada: false, porQueNo: ancho.porQueNo };
  const alto = medidaEnCm(aro, recuadro.yArriba, recuadro.yAbajo);
  if (!alto.calculada) return { calculada: false, porQueNo: alto.porQueNo };
  return { calculada: true, ancho: ancho.cm, alto: alto.cm };
}

/** La medida que salió del aro, contra el tope del tamaño.
 *
 * Los topes ya viven en `limites-logo.ts` (`revisarMedida`) y no se repiten
 * aquí: esto solo los alimenta con lo que se acaba de calcular. Si la medida no
 * se pudo calcular no hay nada que comparar, y decirlo es trabajo de
 * `porQueNo`, no de un tope. */
export function revisarMedidasDelAro(
  tamano: string,
  medidas: MedidasLogotipo,
  opcion: OpcionMediano = "logo-pecho-espalda",
): FaltaMedida[] {
  if (!medidas.calculada) return [];
  return revisarMedida(tamano, medidas.ancho, medidas.alto, opcion);
}

/* ── 4. El logotipo es de la sucursal que lo dio de alta ─────────────────── */

/** `UscLogotipoEdit.cs:724-727`
 *
 *     if (logo.IdSucursal != this.EditorPedido.IdSucursal)
 *     { this.ShowMessage("No se puede elegir un logotipo de otra sucursal"); return; }
 *
 * POR QUÉ. El logotipo no es una imagen en un servidor: es una ponchada, un
 * archivo de puntadas que la sucursal mandó hacer, pagó y tiene montado en su
 * máquina. Elegir el de otra sucursal levanta un pedido que aquí no se puede
 * bordar, y nadie se entera hasta que llega a producción. */
export function motivoLogoDeOtraSucursal(
  sucursalDelLogotipo: string,
  sucursalDelPedido: string,
): string | null {
  const dueno = sucursalDelLogotipo.trim().toUpperCase();
  const aqui = sucursalDelPedido.trim().toUpperCase();
  // Sin saber de quién es el logotipo no se puede juzgar: eso es un hueco de
  // datos declarado, no un permiso. Ver SUCURSAL_DEL_INDICE_DE_LOGOTIPOS.
  if (!dueno || !aqui) return null;
  if (dueno === aqui) return null;
  return `Ese logotipo se dio de alta en ${dueno} y este pedido es de ${aqui}. La ponchada está en la máquina de ${dueno}: aquí no se puede bordar.`;
}

/** El índice de logotipos que trae la plataforma es, literalmente, el de una
 *  sola sucursal: `src/server/logotipos/indice.server.ts:1` dice «indice de logotipos de
 *  Sucursal Norte».
 *
 *  HUECO DECLARADO: no hay columna de sucursal por logotipo, así que hoy la
 *  única dueña que se puede afirmar es ésta. El día que el índice traiga varias
 *  sucursales, el dueño sale del renglón y no de esta constante. */
export const SUCURSAL_DEL_INDICE_DE_LOGOTIPOS = "NORTE";

/* ── 5. El cobro del texto va antes que el texto ─────────────────────────── */

/** `UscGridPedidosAdv.cs:789-836 — uiGridViewNombres_ValidatingEditor`
 *
 *     "Primero debes hacer el cobro para el texto 1"   (:810)
 *     "Primero debes hacer el cobro para el texto 2"   (:821)
 *     "Primero debes hacer el cobro para el texto 3"   (:832)
 *
 * POR QUÉ. El nombre bordado en la bata no es un campo de texto: es mano de
 * obra que se cobra por prenda. Si se captura el nombre sin la partida de cobro
 * de ese texto, el bordado se hace y no se factura. Por eso el ERP no deja
 * salir del campo hasta que el cobro existe: el orden es la única forma de que
 * no se olvide.
 *
 * Las dos excepciones son del ERP, no nuestras: la sucursal MATRIZ sale antes
 * de revisar nada (:789-792) y un renglón marcado como corte de manga también
 * (:797-800). */
export const SUCURSAL_SIN_ORDEN_DE_COBRO = "MATRIZ";

export type TextosDelBordado = {
  /** El nombre de la persona. `BordadoNombre.Nombre` en el ERP; cobra como texto 1. */
  texto1: string;
  /** El departamento. `BordadoNombre.NombreDepartamento`; cobra como texto 2. */
  texto2: string;
  /** `BordadoNombre.Texto3`; cobra como texto 3. */
  texto3: string;
};

export type RenglonConTexto = {
  sucursal: string;
  /** Renglón marcado como corte de manga: el ERP lo exenta. */
  mangaCorta: boolean;
  textos: TextosDelBordado;
  /** Las claves de texto de las partidas de cobro ya capturadas en la
   *  personalización de la partida (`Personalizacion[].Texto` del ERP). */
  cobros: readonly string[];
};

export type FaltaCobroTexto = { numero: 1 | 2 | 3; que: string };

/** El ERP pregunta `Texto.Contains("1")`, no `Texto == "1"`. Se reproduce tal
 *  cual porque así es como se comporta hoy en mostrador, pero queda dicho:
 *  una clave de cobro como «TEXTO 13» satisface a la vez el texto 1 y el 3. */
const cobroCubre = (cobros: readonly string[], numero: number): boolean =>
  cobros.some((c) => String(c ?? "").includes(String(numero)));

/** Qué textos se capturaron sin su partida de cobro. Vacío = se puede guardar. */
export function faltaCobroDeTexto(renglon: RenglonConTexto): FaltaCobroTexto[] {
  if (renglon.sucursal.trim().toUpperCase() === SUCURSAL_SIN_ORDEN_DE_COBRO) return [];
  if (renglon.mangaCorta) return [];

  const capturados: ReadonlyArray<[1 | 2 | 3, string]> = [
    [1, renglon.textos.texto1],
    [2, renglon.textos.texto2],
    [3, renglon.textos.texto3],
  ];

  const out: FaltaCobroTexto[] = [];
  for (const [numero, contenido] of capturados) {
    if (!contenido.trim()) continue;
    if (cobroCubre(renglon.cobros, numero)) continue;
    out.push({
      numero,
      que: `Falta la partida de cobro del texto ${numero}. Sin ella el texto se borda y no se cobra.`,
    });
  }
  return out;
}

export function motivoCobroTexto(faltan: readonly FaltaCobroTexto[]): string {
  if (faltan.length === 0) return "";
  const lista = faltan.map((f) => `texto ${f.numero}`);
  const ultimo = lista.pop()!;
  const texto = lista.length > 0 ? `${lista.join(", ")} y ${ultimo}` : ultimo;
  return `Primero hay que hacer el cobro del ${texto} en la personalización de la partida. El bordado del nombre es mano de obra: sin la partida se borda y no se cobra.`;
}

/* ── 6. Tocar la imagen borra el manual de medidas ───────────────────────── */

/** `AccionesLogotipos.cs:661, :704, :742, :787, :816`
 *
 *     "Esta acción eliminara la información capturada en el Manual de Medidas
 *      ¿Desea continuar?"
 *
 * POR QUÉ. Las posiciones, el ancho y la forma se trazaron ENCIMA de esa
 * imagen: son coordenadas de ese dibujo, no del logotipo en abstracto. Cambiada
 * la imagen, esas coordenadas dejan de significar nada, y lo peligroso es que
 * siguen viéndose bien. Un ancho de 8.4 cm heredado de otro arte es un número
 * que nadie midió y que nadie va a sospechar.
 *
 * La confirmación solo tiene sentido si hay algo que perder: el ERP la pide
 * únicamente cuando ya hay posiciones capturadas (`if (this.boLo.Posiciones.
 * Count > 0)`), y si no las hay cambia la imagen sin preguntar. */
export const ACCIONES_SOBRE_LA_IMAGEN = ["cambiar", "pegar", "cortar", "eliminar"] as const;
export type AccionSobreImagen = (typeof ACCIONES_SOBRE_LA_IMAGEN)[number];

export type ManualDeMedidas = {
  /** Claves de las posiciones marcadas sobre el arte. */
  posiciones: readonly string[];
  ancho: number;
  alto: number;
  /** `FormaLogotipo` del ERP. HUECO DECLARADO: no tenemos el catálogo de
   *  formas; solo sabemos que al limpiar el ERP la deja en 2 (`:708`, `:791`). */
  forma: number;
};

/** El valor al que el ERP regresa la forma cuando limpia el manual. */
export const FORMA_AL_LIMPIAR = 2;

/** El manual sin nada capturado.
 *
 * Se limpia COMPLETO. El ERP no lo hace parejo —solo «cambiar» pone el alto en
 * cero (`:665-666`); pegar, cortar y eliminar dejan el alto viejo— y ese alto
 * sobreviviente es exactamente la medida fantasma que esta regla existe para
 * evitar. Aquí no se conserva nada. */
export function manualLimpio(): ManualDeMedidas {
  return { posiciones: [], ancho: 0, alto: 0, forma: FORMA_AL_LIMPIAR };
}

export const hayAlgoQuePerder = (manual: ManualDeMedidas): boolean => manual.posiciones.length > 0;

/** Qué hay que preguntarle a la trabajadora antes de tocar la imagen.
 *  `null` = no hay nada capturado, se cambia sin preguntar. */
export function confirmacionDeImagen(
  manual: ManualDeMedidas,
  accion: AccionSobreImagen,
): string | null {
  if (!hayAlgoQuePerder(manual)) return null;
  const verbo =
    accion === "cambiar"
      ? "Cambiar"
      : accion === "pegar"
        ? "Pegar otra"
        : accion === "cortar"
          ? "Cortar la"
          : "Eliminar la";
  return `${verbo} imagen borra todo lo capturado en el manual de medidas: las ${manual.posiciones.length === 1 ? "posición" : `${manual.posiciones.length} posiciones`}, el ancho y la forma. Hay que volver a trazarlo sobre el arte nuevo. ¿Continuar?`;
}

/** El manual como queda después de tocar la imagen, ya confirmado. */
export function manualTrasTocarLaImagen(manual: ManualDeMedidas): ManualDeMedidas {
  return hayAlgoQuePerder(manual) ? manualLimpio() : manual;
}
