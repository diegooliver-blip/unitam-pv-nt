import { clavePosicion, type PosicionDePrenda } from "@/lib/posicion-talla";

/* La personalización de una partida · `PedidoItemPersonalizacion` del ERP
 * (2026-09-14).
 *
 * Los otros módulos de logotipo tratan de la PIEZA —cuánto mide, qué hilos
 * lleva, quién la autoriza, cómo se da de alta—. Este trata del RENGLÓN: qué
 * queda escrito en la partida del pedido cuando una prenda sale bordada, qué se
 * copia del logotipo, qué se copia de la posición, qué se deriva y qué nunca se
 * captura.
 *
 * QUÉ SE ROMPE SIN ESTO, en el mostrador real:
 *
 * 1. EL BORDADO NO ES UNA PARTIDA APARTE: sube el precio de la prenda
 *    (`PedidoItem.cs:825-832` y `:844`). Cobrarlo como renglón suelto da el
 *    mismo total en el papel y un pedido que el ERP no puede recibir.
 * 2. LA MISMA POSICIÓN NO SE PUEDE OCUPAR DOS VECES en una partida
 *    (`PedidoItem.cs:1020-1032`). Sin esa guarda se mandan a producción dos
 *    logotipos encimados en el pecho izquierdo y la prenda se pierde.
 * 3. LA LISTA DE PRECIOS DEL BORDADO NO ES LA DE LA PRENDA. Se elige aparte y
 *    con tres reglas en orden (`UscLogotipoEdit.cs:805-841`). Usar la de la
 *    prenda cobra de menos a menudeo y de más a distribuidor.
 * 4. `EspecificacionPosic` ES LO QUE DECIDE SI UN BORDADO ES 3D. El ERP nunca
 *    le pregunta a nadie si el bordado va en relieve: lo lee de la
 *    especificación de las posiciones (`ManualMedidasEditor.cs:230-245`,
 *    `AccionesLogotipos.cs:1341-1356`). Preguntarlo en pantalla es pedirle a la
 *    trabajadora un dato que el sistema ya tiene, y equivocarse cuesta: gorra
 *    3D y gorra normal son dos precios distintos.
 *
 * LO QUE AQUÍ NO SE INVENTA. El catálogo de listas de precios de bordado
 * (`Spu_LogotiposListaPrecios_Sel`) no lo tenemos. Las funciones reciben los
 * renglones que haya; mientras lleguen vacíos, el precio se declara desconocido
 * y el cierre lo dice en voz alta —que es exactamente lo que hace el ERP en
 * `UscPedidosEdit.cs:1602-1607`— en vez de escribir un cero.
 *
 * El tope de medida por talla y la validación de que el logotipo quepa en la
 * posición no se repiten aquí: viven en `src/lib/posicion-talla.ts`.
 */

/* ── 1. Redondeo de .NET ─────────────────────────────────────────────────── */

/** `decimal.Round(x, n)` de .NET: al medio par, no el de `Math.round`.
 * El gemelo de dos decimales vive en `arreglos-descuentos.ts`; aquí hace falta
 * también a cuatro, porque así redondea el IVA (`PedidoItemPersonalizacion.cs:137`). */
export function redondearAlPar(n: number, decimales: number): number {
  const factor = 10 ** decimales;
  const escalado = n * factor;
  const piso = Math.floor(escalado);
  const resto = escalado - piso;
  const entero =
    Math.abs(resto - 0.5) < 1e-9 ? (piso % 2 === 0 ? piso : piso + 1) : Math.round(escalado);
  return entero / factor;
}

/* ── 2. La especificación de la posición, y el 3D ────────────────────────── */

/** `String.Contains("3D")` de C# es ordinal: distingue mayúsculas. Una
 * especificación que diga "3d" NO activa el relieve en el ERP, y aquí tampoco,
 * porque el objetivo es dar el mismo resultado, no uno mejor. */
export const especificacionEs3D = (especificacion: string): boolean =>
  especificacion.includes("3D");

/** `ManualMedidasEditor.Valida3D` (`:230-245`), con sus tres valores:
 *
 *     0  no hay posiciones todavía — no se sabe
 *     1  alguna posición trae "3D" en su especificación
 *     2  hay posiciones y ninguna es 3D
 *
 * El 0 y el 2 no son lo mismo y por eso no se colapsan: "todavía no elijo
 * posición" no es "esta prenda no lleva relieve". */
export type Valida3D = 0 | 1 | 2;

export function valida3D(especificaciones: readonly string[]): Valida3D {
  if (especificaciones.length === 0) return 0;
  return especificaciones.some(especificacionEs3D) ? 1 : 2;
}

/** Lo que `clave-tamano.ts` pide como `tresD`, pero deducido en vez de
 * preguntado. `null` es "aún no se sabe": no hay posiciones elegidas. */
export function hayPosicion3D(especificaciones: readonly string[]): boolean | null {
  const v = valida3D(especificaciones);
  return v === 0 ? null : v === 1;
}

/** El tercer parámetro de `ObtieneListadoTamañoLog(Tipo, tamaño, bordado3D)`
 * (`AccionesLogotipos.cs:1341-1356`). El 3 es "no aplica", y es el valor con el
 * que arranca: la pregunta del relieve solo se hace en gorra de tamaño 4.
 * Si es gorra de tamaño 4 pero no hay posiciones, el ERP deja el 3. */
export const TIPO_GORRA = "G";
export const TAMANO_QUE_PREGUNTA_3D = 4;
export const BORDADO_3D_NO_APLICA = 3;

export function bordado3DDelAlta(
  tipo: string,
  tamano: number,
  especificaciones: readonly string[],
): 0 | 1 | 3 {
  if (tipo !== TIPO_GORRA || tamano !== TAMANO_QUE_PREGUNTA_3D) return BORDADO_3D_NO_APLICA;
  if (especificaciones.length === 0) return BORDADO_3D_NO_APLICA;
  return especificaciones.some(especificacionEs3D) ? 1 : 0;
}

/* ── 3. El renglón ───────────────────────────────────────────────────────── */

/** Lo que se copia del LOGOTIPO (`UscLogotipoEdit.cs:760-800`). `ancho` y
 * `alto` llegan como texto porque en el ERP llegan como texto: se parsean con
 * `decimal.TryParse` y, si no parsean, el renglón se queda en cero **sin
 * avisar**. Aquí se devuelve `null` para que quien lo use pueda decirlo. */
export type LogotipoElegido = {
  id: string;
  idSucursal: string;
  descripcion: string;
  claveTamanio: string;
  descripcionTamanio: string;
  observaciones: string;
  idTipoLogotipo: number;
  idTamano: number;
  idPersonalizado: number;
  existePNG: boolean;
  validarNombres: boolean;
  /** Texto, como en el ERP. */
  ancho: string;
  alto: string;
  anchoX: number;
  altoY: number;
  especificacionPosic: string;
};

/** Lo que se copia de la POSICIÓN. Es `PosicionBordado` del ERP: `Posicion` es
 * la clave y `Descripcion` el texto que ve la gente; el renglón guarda las dos
 * en campos distintos y conviene no confundirlas. */
export type PosicionElegida = {
  linea: string;
  sublinea: string;
  /** `PosicionBordado.Posicion` — la clave, no el texto. */
  posicion: string;
  descripcion: string;
};

export const posicionElegidaDe = (p: PosicionDePrenda): PosicionElegida => ({
  linea: p.idLinea,
  sublinea: p.idSubLinea,
  posicion: p.posc,
  descripcion: p.descripcion,
});

/** El renglón de precio del bordado. Sale de `Spu_LogotiposListaPrecios_Sel`,
 * que busca POR TAMAÑO DEL LOGOTIPO, no por logotipo
 * (`ILogotiposListaPreciosRepository.cs:9-12`). */
export type RenglonDePrecio = {
  idListaPrecio: string;
  precioUnitario: number;
  precioAnterior: number;
};

export type Personalizacion = {
  /* copiado del logotipo */
  idLogotipo: string;
  idSucursal: string;
  claveTamanio: string;
  descripcionLogotipo: string;
  descripcionTamanio: string;
  observacionesLogotipo: string;
  idTipoLogotipo: number;
  idTamano: number;
  idPersonalizado: number;
  existePNG: boolean;
  validarNombres: boolean;
  ancho: number | null;
  alto: number | null;
  anchoX: number;
  altoY: number;
  especificacionPosic: string;
  /* copiado de la posición */
  linea: string;
  sublinea: string;
  clavePosicion: string;
  posicion: string;
  descripcion: string;
  /* del renglón de la prenda */
  clasificacion: string;
  cantidad: number;
  /* precio */
  listaPrecios: RenglonDePrecio | null;
  cargar: boolean;
  /** Nunca se captura en el diálogo del logotipo: se fija aparte, en
   * `PedidoItem.TextoPersonalizacion` (`PedidoItem.cs:990`). */
  texto: string;
  /** Solo lo pone el constructor que aplica un estilo (`:40`). */
  numeroEstilo: number;
};

/** `decimal.TryParse` del ERP, sin el silencio: devuelve `null` cuando el texto
 * no es un número, para que el renglón pueda declararlo. */
export function medidaDeTexto(texto: string): number | null {
  const limpio = texto.trim();
  if (limpio === "") return null;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}

export function crearPersonalizacion(
  logo: LogotipoElegido,
  pos: PosicionElegida,
  partida: { clasificacion: string; cantidad: number },
): Personalizacion {
  return {
    idLogotipo: logo.id,
    idSucursal: logo.idSucursal,
    claveTamanio: logo.claveTamanio,
    descripcionLogotipo: logo.descripcion,
    descripcionTamanio: logo.descripcionTamanio,
    observacionesLogotipo: logo.observaciones,
    idTipoLogotipo: logo.idTipoLogotipo,
    idTamano: logo.idTamano,
    idPersonalizado: logo.idPersonalizado,
    existePNG: logo.existePNG,
    validarNombres: logo.validarNombres,
    ancho: medidaDeTexto(logo.ancho),
    alto: medidaDeTexto(logo.alto),
    anchoX: logo.anchoX,
    altoY: logo.altoY,
    especificacionPosic: logo.especificacionPosic,
    linea: pos.linea,
    sublinea: pos.sublinea,
    clavePosicion: pos.posicion,
    posicion: pos.descripcion,
    descripcion: pos.descripcion,
    clasificacion: partida.clasificacion,
    cantidad: partida.cantidad,
    listaPrecios: null,
    cargar: false,
    texto: "",
    numeroEstilo: 0,
  };
}

/* ── 4. Lo que se deriva, nunca se captura ───────────────────────────────── */

/** `PosicionCompleta` (`:161`): tres campos pegados, y los dos primeros son de
 * la prenda. Es la misma llave que arma `posicion-talla.ts`, y se reusa de allá
 * para que no existan dos definiciones de lo mismo. */
export const posicionCompleta = (p: Personalizacion): string =>
  clavePosicion({ idLinea: p.linea, idSubLinea: p.sublinea, posc: p.clavePosicion });

/** `PrecioUnitario` (`:111`): del renglón de precio, y el ANTERIOR si el
 * pedido se está recargando. Sin renglón es cero, como en el ERP. */
export const precioUnitario = (p: Personalizacion): number =>
  p.listaPrecios === null
    ? 0
    : p.cargar
      ? p.listaPrecios.precioAnterior
      : p.listaPrecios.precioUnitario;

/** `Importe` (`:151`): se redondea el PRECIO a dos y luego se multiplica. No al
 * revés: con 3 piezas a 48.285 el orden cambia el importe. */
export const importe = (p: Personalizacion): number =>
  redondearAlPar(precioUnitario(p), 2) * p.cantidad;

/** `IVA` (`:131-137`): la tasa es la de la PARTIDA, y el redondeo es a cuatro
 * decimales. La tasa no se escribe aquí: hay dos reales (16 % y 8 % en
 * frontera) y depende de la sucursal. */
export const ivaDe = (p: Personalizacion, pctIVA: number): number =>
  redondearAlPar(pctIVA * importe(p), 4);

/** `Subtotal` (`:156`). El nombre es del ERP; es importe más IVA. */
export const subtotalDe = (p: Personalizacion, pctIVA: number): number =>
  importe(p) + ivaDe(p, pctIVA);

/* ── 5. La lista de precios del bordado ──────────────────────────────────── */

export const LISTA_DISTRIBUIDOR = "DISTRIBUID";
export const LISTA_MENUDEO = "MENUDEO";

export type EleccionDeLista = {
  renglon: RenglonDePrecio | null;
  /** Por qué esa y no otra — para poder explicarlo en pantalla. */
  motivo: string;
};

/** Las tres reglas en orden de `UscLogotipoEdit.cs:805-841`:
 *
 *   1. Si el pedido trae prendas dañadas, DISTRIBUID y punto.
 *   2. Si el cliente tiene lista propia, esa; y si esa no está en el catálogo
 *      del tamaño, MENUDEO.
 *   3. Sin lista de cliente, MENUDEO.
 *
 * El ERP compara en mayúsculas, así que aquí también. */
export function listaDePreciosDelLogotipo(
  precios: readonly RenglonDePrecio[],
  contexto: { prendasDaniadas: boolean; listaDelCliente: string | null },
): EleccionDeLista {
  const buscar = (id: string): RenglonDePrecio | null =>
    precios.find((x) => x.idListaPrecio.toUpperCase() === id.toUpperCase()) ?? null;

  if (contexto.prendasDaniadas) {
    return { renglon: buscar(LISTA_DISTRIBUIDOR), motivo: "El pedido trae prendas dañadas." };
  }
  const propia = contexto.listaDelCliente?.trim();
  if (propia) {
    const renglon = buscar(propia);
    if (renglon) return { renglon, motivo: `El cliente tiene lista ${propia.toUpperCase()}.` };
    return {
      renglon: buscar(LISTA_MENUDEO),
      motivo: `La lista ${propia.toUpperCase()} del cliente no tiene precio para este tamaño; se usa MENUDEO.`,
    };
  }
  return { renglon: buscar(LISTA_MENUDEO), motivo: "El cliente no tiene lista propia." };
}

/* ── 6. Las guardas para aplicarlo ───────────────────────────────────────── */

/** `ExistePersonalizacion` (`PedidoItem.cs:1020-1032`): la posición se compara
 * por los tres campos, y se excluye el renglón que se está editando para que
 * cambiar de logotipo sin mover la posición no choque consigo mismo. */
export function posicionOcupada(
  partida: readonly Personalizacion[],
  pos: PosicionElegida,
  editando?: Personalizacion,
): boolean {
  return partida.some(
    (x) =>
      x !== editando &&
      x.linea === pos.linea &&
      x.sublinea === pos.sublinea &&
      x.clavePosicion === pos.posicion,
  );
}

export const avisoPosicionOcupada = (pos: PosicionElegida): string =>
  `Ya existe un elemento en la posición ${pos.descripcion}`;

export type Falta = { id: string; que: string; bloquea: boolean };

/** Las validaciones de `UscLogotipoEdit.cs:693-756`, en el mismo orden, más los
 * dos vetos previos de `UscPedidosEdit.cs:932-947`.
 *
 * Una NO está: cargar la imagen. El ERP lo intenta y se traga el error —el
 * `catch` está vacío y el `return` comentado (`:711-722`)—, así que un logotipo
 * sin arte se aplica igual. Aquí se conserva ese comportamiento y se declara,
 * porque cambiarlo bloquearía pedidos que hoy sí se levantan. */
export const SKU_EDICION_MEXICO = "CACGPULD0301C";

export function faltaParaAplicar(entrada: {
  logo: LogotipoElegido | null;
  pos: PosicionElegida | null;
  sucursalDelPedido: string;
  skuTalla: string;
  propiedadDeCliente: boolean;
  tieneArticuloRelacionado: boolean;
  partida: readonly Personalizacion[];
  editando?: Personalizacion;
  /** Lo que responde `spu_ValTipoLogoXTipoPrenda`. `null` es "no se preguntó
   * todavía": no lo tenemos y no se finge que sí. */
  mensajeTipoLogoXPrenda: string | null;
}): Falta[] {
  const faltas: Falta[] = [];

  if (entrada.propiedadDeCliente && !entrada.tieneArticuloRelacionado) {
    faltas.push({
      id: "propiedad-cliente",
      que: "El artículo es propiedad de cliente: hay que relacionarle un artículo para continuar.",
      bloquea: true,
    });
  }
  if (entrada.skuTalla.toUpperCase().includes(SKU_EDICION_MEXICO)) {
    faltas.push({
      id: "edicion-mexico",
      que: "El artículo es edición México: no acepta logotipos.",
      bloquea: true,
    });
  }
  if (entrada.logo === null) {
    faltas.push({ id: "sin-logotipo", que: "Falta elegir el logotipo.", bloquea: true });
  }
  if (entrada.pos === null) {
    faltas.push({ id: "sin-posicion", que: "Falta elegir la posición.", bloquea: true });
  }
  if (entrada.logo !== null && entrada.logo.idSucursal !== entrada.sucursalDelPedido) {
    faltas.push({
      id: "otra-sucursal",
      que: "No se puede elegir un logotipo de otra sucursal.",
      bloquea: true,
    });
  }
  if (entrada.mensajeTipoLogoXPrenda) {
    faltas.push({
      id: "tipo-logo-x-prenda",
      que: entrada.mensajeTipoLogoXPrenda,
      bloquea: true,
    });
  }
  if (entrada.logo !== null && entrada.pos !== null) {
    const sinAncho = medidaDeTexto(entrada.logo.ancho) === null;
    const sinAlto = medidaDeTexto(entrada.logo.alto) === null;
    if (sinAncho || sinAlto) {
      faltas.push({
        id: "sin-medida",
        que: "El logotipo no trae ancho o alto: no se puede revisar si cabe en la posición.",
        bloquea: false,
      });
    }
    if (posicionOcupada(entrada.partida, entrada.pos, entrada.editando)) {
      faltas.push({
        id: "posicion-ocupada",
        que: avisoPosicionOcupada(entrada.pos),
        bloquea: true,
      });
    }
  }
  return faltas;
}

export const aplicacionBloqueada = (faltas: readonly Falta[]): boolean =>
  faltas.some((f) => f.bloquea);

/* ── 7. Qué le hace al precio de la prenda ───────────────────────────────── */

/** `ActualizarPrecios` (`PedidoItem.cs:834-852`): el bordado SUBE el precio de
 * la prenda, no va como renglón aparte. Y solo si el pedido está marcado para
 * incluirlo; si no, el precio se queda en el original. */
export function precioDeLaPrenda(
  precioOriginal: number,
  personalizaciones: readonly Personalizacion[],
  incluirPrecioLogo: boolean,
): number {
  if (!incluirPrecioLogo || personalizaciones.length === 0) return precioOriginal;
  return precioOriginal + personalizaciones.reduce((s, p) => s + precioUnitario(p), 0);
}

/** `UscPedidosEdit.cs:1602-1607`. El ERP avisa al cerrar; aquí puede avisarse
 * desde que se aplica, que es cuando todavía se puede arreglar. */
export const AVISO_SIN_PRECIO =
  "Favor de verificar las impresiones y bordados: algunos logotipos no tienen precio asignado.";

export function logotiposSinPrecio(
  personalizaciones: readonly Personalizacion[],
): Personalizacion[] {
  return personalizaciones.filter((p) => p.listaPrecios === null || precioUnitario(p) === 0);
}

/* ── 8. Quitar ───────────────────────────────────────────────────────────── */

export type Quitada = {
  quedan: Personalizacion[];
  /** Qué se llevó de paso, para poder decirlo antes de hacerlo. */
  arrastradas: Personalizacion[];
  aviso: string | null;
};

/** `PedidoItem.cs:860-881`: quitar una personalización que vino de un estilo
 * borra TODO el estilo de la partida. No es un efecto colateral que convenga
 * esconder: es lo que hace el sistema al que hay que parecerse, y la
 * trabajadora tiene que saberlo ANTES de tocar, no después. */
export function quitarPersonalizacion(
  partida: readonly Personalizacion[],
  quitar: Personalizacion,
): Quitada {
  if (quitar.numeroEstilo === 0) {
    return { quedan: partida.filter((p) => p !== quitar), arrastradas: [], aviso: null };
  }
  const arrastradas = partida.filter((p) => p !== quitar && p.numeroEstilo === quitar.numeroEstilo);
  return {
    quedan: partida.filter((p) => p.numeroEstilo !== quitar.numeroEstilo),
    arrastradas,
    aviso:
      arrastradas.length === 0
        ? `Se quita el estilo ${quitar.numeroEstilo} completo de esta partida.`
        : `Quitar este logotipo quita el estilo ${quitar.numeroEstilo} completo: se van también ${arrastradas.length} elemento(s) más de esta partida.`,
  };
}

/* ── 9. Cómo viaja al ERP ────────────────────────────────────────────────── */

/** Los atributos del XML de `pLogotipos`, en el orden en que los escribe
 * `PedidosCRUDRepository.cs:357-391`. El orden importa porque el XML se lee del
 * otro lado por posición de atributo en más de un procedimiento, y porque un
 * diff contra el ERP tiene que dar idéntico.
 *
 * Dos cosas que conviene tener escritas:
 *  · El comentario del propio ERP dice `Total=""`, pero el atributo que escribe
 *    se llama `Importe`. El comentario está viejo; manda el código.
 *  · `EspecificacionPosic` NO viaja aquí. Al guardar no se manda, y al cargar
 *    el pedido se vuelve a leer del catálogo (`CargarPedidoRepository.cs:285`).
 *    Por eso no se puede tratar como un dato del pedido: es del catálogo. */
export const ATRIBUTOS_XML_LOGOTIPOS = [
  "POS",
  "SKU",
  "Clasificacion",
  "Cantidad",
  "ListaPrecios",
  "PrecioUnitario",
  "PrecioConIVA",
  "IVA",
  "Importe",
  "Clave",
  "Tamanio",
  "Posicion",
  "Linea",
  "Sublinea",
  "Texto",
] as const;

const escapar = (v: string): string =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function xmlDeLogotipos(
  renglones: readonly { partida: number; sku: string; p: Personalizacion; pctIVA: number }[],
): string {
  const items = renglones.map(({ partida, sku, p, pctIVA }) => {
    const pu = precioUnitario(p);
    const valores: Record<(typeof ATRIBUTOS_XML_LOGOTIPOS)[number], string> = {
      POS: String(partida),
      SKU: sku,
      Clasificacion: p.clasificacion,
      Cantidad: String(p.cantidad),
      ListaPrecios: p.listaPrecios?.idListaPrecio ?? "",
      PrecioUnitario: String(pu),
      PrecioConIVA: String(pu * (1 + pctIVA)),
      IVA: String(ivaDe(p, pctIVA)),
      Importe: String(importe(p)),
      Clave: p.idLogotipo,
      Tamanio: p.claveTamanio,
      Posicion: p.clavePosicion,
      Linea: p.linea,
      Sublinea: p.sublinea,
      Texto: p.texto,
    };
    const attrs = ATRIBUTOS_XML_LOGOTIPOS.map((a) => `${a}="${escapar(valores[a])}"`).join(" ");
    return `<Item ${attrs} />`;
  });
  return `<Logotipos>${items.join("")}</Logotipos>`;
}

/** `logo.ListaPrecios = l.ListaPrecios.IdListaPrecio` (`EditorPedido.cs:2173-2203`)
 * revienta si la lista quedó nula. Aquí no se revienta: se nombra el renglón
 * que falta, que es lo que hace falta para arreglarlo. */
export function faltaParaMandarAlErp(
  renglones: readonly { partida: number; p: Personalizacion }[],
): string[] {
  return renglones
    .filter(({ p }) => p.listaPrecios === null)
    .map(
      ({ partida, p }) =>
        `Partida ${partida}: el logotipo ${p.idLogotipo} en ${p.posicion} no tiene lista de precios.`,
    );
}

/* ── 10. Lo que no tenemos ───────────────────────────────────────────────── */

/** El catálogo de precios de bordado por tamaño. Vacío a propósito: sale de
 * `Spu_LogotiposListaPrecios_Sel` y está pedido en
 * `conocimiento/negocio/contrato-existencia.md`. */
export const CATALOGO_PRECIOS_BORDADO: readonly RenglonDePrecio[] = [];

export const hayCatalogoDePreciosDeBordado = (): boolean => CATALOGO_PRECIOS_BORDADO.length > 0;

export const MOTIVO_SIN_PRECIOS_DE_BORDADO =
  "No tenemos el catálogo de precios de bordado por tamaño, así que el precio del logotipo no se puede prometer todavía.";
