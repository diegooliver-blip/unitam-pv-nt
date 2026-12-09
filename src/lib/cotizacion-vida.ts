import {
  bordadosDeRenglon,
  calcularTotales,
  type Encabezado,
  type Entrega,
  type Opciones,
  type Partida,
  type Totales,
} from "@/lib/calculo";
import { partidasPorGrupos } from "@/lib/personalizacion/grupos-de-piezas";
import { NOMBRE_TAMANO, sinPrecio } from "@/lib/variantes-logo";
import { precioBordado } from "@/lib/bordado";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import { articuloPorSku, listaValida, precioDe } from "@/lib/precios";
import { anticipoDe } from "@/lib/anticipo";
import {
  aNombreDe,
  faltaParaCotizar,
  faltaParaPedido,
  type FaltaCotizacion,
  type Prospecto,
} from "@/lib/cotizacion";

/* La vida de una cotización · módulo Cotizaciones del ERP (leído 2026-09-11).
 *
 * `src/lib/cotizacion.ts` ya resolvió QUÉ ES una cotización: cliente o
 * prospecto, sin anticipo, sin fecha obligatoria, y que convertirla crea un
 * documento nuevo. Este módulo resuelve lo que le pasa DESPUÉS: cómo se
 * guarda, cómo se vuelve a usar y por qué nunca se congela.
 *
 * LO QUE SE ROMPE EN EL MOSTRADOR SIN ESTAS REGLAS:
 *
 * 1. GENERAR PEDIDO SIN GUARDAR. En el ERP el botón de Generar Pedido no abre
 *    nada si la cotización no pasó su propia validación
 *    (`UscCotizacionesEdit.cs:647-660`, `if (this.Guardar()) { ... }`). Sin eso
 *    la trabajadora cotiza, el cliente dice que sí, ella pica "generar pedido",
 *    y la cotización que acaba de mostrar en pantalla nunca existió: no hay a
 *    qué volver cuando el cliente regresa el jueves a preguntar por su precio.
 *
 * 2. GUARDAR CON UN LOGOTIPO SIN PRECIO. El ERP se planta
 *    (`UscCotizacionesEdit.cs:505-510`): "algunos logotipos no tienen precio
 *    asignado". Es la diferencia entre cotizar y regalar. Aquí es todavía más
 *    grave, y es un defecto real de esta plataforma: `servicioLogo()` de
 *    `catalogo-oficial.ts` —cuando la técnica y el tamaño exactos no tienen
 *    artículo en la Lista de Precios OFICIAL— se cae al PRIMER artículo de esa
 *    técnica. Resultado: un Bordado Mediano, que no tiene precio propio, se
 *    cobra al precio del Bordado Chico sin que nadie lo note. Por eso el
 *    checklist pregunta por `sinPrecio()` —la matriz real de variantes— y no
 *    solo por si el importe salió mayor a cero.
 *
 * 3. VOLVER A COTIZAR CON PRECIOS VIEJOS. Duplicar en el ERP no es copiar:
 *    limpia serie y folio, borra la fecha de entrega, regresa la paquetería a
 *    entrega local y **vuelve a leer el precio vigente de cada partida**
 *    (`EditorCotizacion.cs:241-248` y `ActualizaListaPrecios` :266-278). Si se
 *    copiaran los precios viejos, la cotización de hace tres meses se
 *    revendería hoy al precio de hace tres meses.
 *
 * 4. CONGELAR LA COTIZACIÓN. En el ERP la cotización NO se congela nunca:
 *    `EditorCotizacion.cs:115-118` es literalmente `public bool Editable { get
 *    { return true; } }`. El pedido sí se congela en cuanto sale del estatus
 *    de captura (`EditorPedido.cs:510-515`: vacío o "A"). Y el pedido que nace
 *    de una cotización llega con el prospecto BLOQUEADO y con el vínculo al
 *    folio de origen a la vista (`UscPedidosEdit.cs:603-607` y `:627-641`).
 *    Eso último no es adorno: es lo que le permite a la trabajadora responder
 *    "este pedido salió de tal cotización" sin buscar en papel.
 *
 * 5. CREERLE AL CLIENTE LOS MONTOS. Ni la cotización ni el pedido reciben
 *    subtotal, IVA o total capturados: se recalculan sumando partidas +
 *    logotipos + cintas, y el IVA sale del porcentaje de la sucursal, que no
 *    es fijo (`EditorCotizacion.cs:487-489` y `:507`, `bdItem.IVA =
 *    decimal.Round(bdItem.Total * this.PctIVA, 4)`). Regla dura del proyecto:
 *    los montos los calcula el servidor.
 *
 * BRECHAS DECLARADAS (no se rellenan a ojo):
 *
 *   - CINTAS INCOMPLETAS. El ERP rechaza el guardado si alguna cinta quedó sin
 *     cinta o sin lista de precios (`UscCotizacionesEdit.cs:512-517`). Aquí
 *     `Partida.costoCintas` es un solo número: no hay registro por cinta que
 *     revisar. La regla se declara, no se simula.
 *   - NOMBRE DEL CONTACTO. El ERP lo exige SIEMPRE
 *     (`UscCotizacionesEdit.cs:492-496`), sea cliente o prospecto. Aquí solo
 *     el prospecto tiene campo de contacto, y `faltaParaCotizar` lo pide solo
 *     en ese caso. Con cliente registrado queda sin capturar.
 *   - ENVÍO DIRECTO $99. El ERP obliga a liquidar al 100 % en ese caso
 *     (`UscPedidosEdit.cs:1485-1490`). Depende de las banderas DistribuidorED
 *     por cliente y SucEnvioDirecto por sucursal, que no están en
 *     datos-reales. No se implementa el caso; se declara.
 *   - PAQUETERÍAS CON SU ID. El ERP reinicia la paquetería al ID 3 (entrega
 *     local). Aquí se usa la clave "TIENDA" porque el catálogo de paqueterías
 *     con sus IDs reales no está en datos-reales.
 */

/** Lo que el ERP pide y esta plataforma todavía no puede revisar. */
export const BRECHAS_COTIZACION = [
  "No hay registro por cinta: el ERP rechaza cintas sin cinta o sin lista de precios y aquí solo existe el costo total de cintas de la partida.",
  "No hay campo de contacto para el cliente registrado: el ERP lo exige siempre.",
  "No hay banderas de Envío Directo $99: ese pedido se liquida al 100 % y aquí no se sabe cuándo aplica.",
  "No hay catálogo de paqueterías con sus IDs: la entrega local se identifica por la clave TIENDA.",
] as const;

/** Todo lo que vive dentro de una cotización, de un lado del mostrador al otro. */
export type CotizacionViva = {
  /** Vacío mientras no se guarda. Una copia nace siempre sin folio. */
  folio: string;
  encabezado: Encabezado;
  prospecto: Prospecto;
  partidas: Partida[];
  entrega: Entrega;
};

/* ── 1. El checklist completo de guardado ──────────────────────────────────
 * UscCotizacionesEdit.cs:465-527. El ERP acumula TODOS los errores y los
 * muestra juntos; no para en el primero. Aquí igual: se devuelve la lista
 * entera para que la trabajadora arregle todo de una pasada y no vuelva a
 * picar guardar cinco veces.
 */

export type LogotipoSinPrecio = {
  partida: string;
  posicion: string;
  tipo: string;
  tamano: string;
  que: string;
};

/** Logotipos capturados a los que la Lista de Precios OFICIAL no les pone precio.
 *
 * Se pregunta por DOS caminos a propósito:
 *   - `sinPrecio()`: la variante existe en la matriz de SKUs pero no tiene
 *     artículo que la cotice. Este es el caso que `precioBordado()` tapa hoy,
 *     porque se cae a otro artículo de la misma técnica.
 *   - importe en cero: la técnica no existe o no se eligió ninguna. */
export function logotiposSinPrecio(partidas: Partida[]): LogotipoSinPrecio[] {
  const out: LogotipoSinPrecio[] = [];
  for (const p of partidasPorGrupos(partidas)) {
    const lista = listaValida(p.lista);
    for (const r of p.renglones) {
      const conBordado = new Set(bordadosDeRenglon(r));
      for (const [posicion, e] of Object.entries(r.elecciones)) {
        if (!conBordado.has(e)) continue;
        const cobrado = escalonCobrado(e);
        const nombreTamano = NOMBRE_TAMANO[cobrado];
        const noCotizada = sinPrecio(e.tipo, nombreTamano);
        const importeCero = precioBordado(e.tipo, cobrado, lista) <= 0;
        if (!noCotizada && !importeCero) continue;
        out.push({
          partida: p.descripcion || p.modelo || p.id,
          posicion,
          tipo: e.tipo,
          tamano: nombreTamano,
          que: e.tipo
            ? `${e.tipo} ${nombreTamano} no tiene precio en la lista: no se puede cotizar así.`
            : `Falta decir con qué técnica va el logotipo de ${posicion}.`,
        });
      }
    }
  }
  return out;
}

/** El checklist del ERP para GUARDAR una cotización, completo.
 *
 * `faltaParaCotizar` (en cotizacion.ts) cubre a nombre de quién va, el
 * contacto del prospecto y que haya al menos una partida. Aquí se le suman las
 * tres que le faltaban y que el ERP sí revisa: vendedor asignado, ningún
 * logotipo sin precio, y paquetería o entrega local elegida. */
export function faltaParaGuardar(cot: CotizacionViva): FaltaCotizacion[] {
  const out: FaltaCotizacion[] = [...faltaParaCotizar(cot.encabezado, cot.prospecto, cot.partidas)];

  // UscCotizacionesEdit.cs:478-482 — "Seleccione el vendedor".
  if (!cot.encabezado.agente.trim())
    out.push({
      id: "agente",
      que: "Falta decir quién está atendiendo: la cotización lleva vendedora.",
    });

  // UscCotizacionesEdit.cs:505-510 — logotipos sin precio asignado.
  const sin = logotiposSinPrecio(cot.partidas);
  if (sin.length > 0)
    out.push({
      id: "logotipos",
      que:
        sin.length === 1
          ? `Hay un logotipo sin precio: ${sin[0]!.que}`
          : `Hay ${sin.length} logotipos sin precio. Revisa los bordados e impresiones antes de guardar.`,
    });

  // UscCotizacionesEdit.cs:523-527 — "Seleccione una paquetería o Entrega Local".
  if (!cot.entrega.paqueteria.trim())
    out.push({
      id: "paqueteria",
      que: "Falta decir cómo se entrega: paquetería o entrega en tienda.",
    });

  return out;
}

/* ── 2. Generar pedido obliga a guardar primero ────────────────────────────
 * UscCotizacionesEdit.cs:647-660.
 */

export type IntentoDePedido = {
  /** true solo si la cotización pasó su propia validación de guardado. */
  seGuarda: boolean;
  /** true solo si además se puede abrir el pedido. Es lo mismo: el ERP encadena. */
  abrePedido: boolean;
  faltan: FaltaCotizacion[];
  motivo: string;
};

/** Lo que pasa cuando se pica "Generar pedido" desde la cotización abierta.
 *
 * Primero se guarda. Si el guardado no pasa, el pedido NO se abre, y no se
 * pierde lo capturado: se dice qué falta. */
export function generarPedidoDesdeCotizacion(cot: CotizacionViva): IntentoDePedido {
  const faltan = faltaParaGuardar(cot);
  const ok = faltan.length === 0;
  return {
    seGuarda: ok,
    abrePedido: ok,
    faltan,
    motivo: ok
      ? ""
      : "Antes de pasar a pedido hay que guardar la cotización, y todavía no se puede guardar.",
  };
}

/* ── 3. Duplicar una cotización ────────────────────────────────────────────
 * EditorCotizacion.cs:241-248 y ActualizaListaPrecios :266-278.
 */

export type AvisoPrecio = {
  sku: string;
  talla: string;
  lista: string;
  que: string;
};

export type Duplicado = {
  copia: CotizacionViva;
  /** Renglones cuyo precio NO se pudo refrescar. No se silencian. */
  avisos: AvisoPrecio[];
};

/** Vuelve a usar una cotización: crea otra, sin folio, sin fecha, en tienda y
 * con los precios de HOY.
 *
 * Detalle que se copia del ERP a propósito: `ActualizaListaPrecios` solo
 * refresca las partidas cuyo precio unitario es mayor a cero. Un renglón que
 * quedó en cero sigue en cero —no se le inventa precio al duplicar—.
 *
 * El original no se toca: la copia es profunda. */
export function duplicarCotizacion(cot: CotizacionViva): Duplicado {
  const avisos: AvisoPrecio[] = [];

  const partidas: Partida[] = cot.partidas.map((p) => {
    const lista = listaValida(p.lista);
    return {
      ...p,
      renglones: p.renglones.map((r) => {
        if (r.precio <= 0) return { ...r, elecciones: { ...r.elecciones } };
        const articulo = articuloPorSku(r.sku);
        const vigente = articulo ? precioDe(articulo, r.talla, lista) : null;
        if (vigente === null) {
          avisos.push({
            sku: r.sku,
            talla: r.talla,
            lista,
            que: `${r.sku} talla ${r.talla} ya no tiene precio en la lista ${lista}: hay que volver a cotizarlo.`,
          });
          return { ...r, elecciones: { ...r.elecciones } };
        }
        return { ...r, precio: vigente, elecciones: { ...r.elecciones } };
      }),
    };
  });

  return {
    copia: {
      // Serie y folio se limpian: la copia todavía no existe para nadie.
      folio: "",
      encabezado: { ...cot.encabezado },
      prospecto: { ...cot.prospecto },
      partidas,
      entrega: {
        ...cot.entrega,
        // El plazo se vuelve a acordar; el anterior ya pasó.
        fechaEntrega: "",
        fechaAceptada: false,
        // Paquetería de vuelta a entrega local (ID 3 en el ERP).
        tipo: "TIENDA",
        paqueteria: "TIENDA",
      },
    },
    avisos,
  };
}

/* ── 4. Quién se puede editar y quién no ───────────────────────────────────
 * EditorCotizacion.cs:115-118 contra EditorPedido.cs:510-515 y
 * UscPedidosEdit.cs:603-607 / :627-641.
 */

/** La cotización NUNCA se congela. Ni cancelada, ni vieja, ni ya convertida.
 *
 * Es deliberado en el ERP y aquí también: el cliente que regresa a negociar
 * encuentra su cotización viva y se le ajusta encima, en vez de capturar todo
 * de nuevo. */
export const COTIZACION_SIEMPRE_EDITABLE = true;

export function edicionDeCotizacion(): { editable: true; motivo: string } {
  return {
    editable: true,
    motivo: "Una cotización siempre se puede ajustar: todavía no hay nada vendido.",
  };
}

export type PedidoDeCotizacion = {
  /** Folio de la cotización de origen. Vacío si el pedido nació solo. */
  origenCotizacion: string;
  /** Estatus del pedido. Vacío o "A" es captura; cualquier otro ya salió. */
  estatus: string;
  /** El prospecto ya tiene documentos en el ERP (ExisteDocProspecto = "S"). */
  existeDocProspecto: boolean;
};

export type EdicionDePedido = {
  editable: boolean;
  prospectoBloqueado: boolean;
  /** Lo que se muestra en la barra del pedido. Vacío si no viene de cotización. */
  vinculo: string;
  motivo: string;
};

/** Cómo llega a pantalla un pedido, y por qué el prospecto viene bloqueado.
 *
 * El prospecto se bloquea cuando el pedido nace de una cotización, cuando el
 * pedido ya no es editable, o cuando ese prospecto ya tiene documentos. Si se
 * pudiera cambiar, el pedido dejaría de corresponder a la cotización que lo
 * originó y la referencia de origen se volvería mentira. */
export function edicionDePedido(p: PedidoDeCotizacion): EdicionDePedido {
  const estatus = p.estatus.trim().toUpperCase();
  const editable = estatus === "" || estatus === "A";
  const vieneDeCotizacion = p.origenCotizacion.trim() !== "";
  const bloqueado = vieneDeCotizacion || !editable || p.existeDocProspecto;

  return {
    editable,
    prospectoBloqueado: bloqueado,
    vinculo: vieneDeCotizacion ? `Cotización ${p.origenCotizacion.trim()}` : "",
    motivo: vieneDeCotizacion
      ? "Este pedido salió de una cotización: el prospecto queda fijo para que las dos cuadren."
      : !editable
        ? "El pedido ya salió de captura: no se le cambia a quién va."
        : "",
  };
}

/* ── 5. Los montos no vienen del cliente ───────────────────────────────────
 * EditorCotizacion.cs:487-489 y :507.
 */

/** Lo que pudiera llegar capturado desde la pantalla o desde la red. Se ignora. */
export type MontosCapturados = {
  subtotal?: number;
  iva?: number;
  total?: number;
};

export type MontosServidor = {
  totales: Totales;
  /** true cuando llegaron montos capturados que NO coinciden con el cálculo. */
  suplantacion: boolean;
  aviso: string;
};

/** Los montos de la cotización, calculados aquí y solo aquí.
 *
 * Recibe lo que venga capturado únicamente para poder decir que no coincide.
 * Nunca lo usa: subtotal, IVA y total salen de `calcularTotales`, con la tasa
 * de IVA de la sucursal —16 % nacional, 8 % en frontera—. */
export function montosDelServidor(
  partidas: Partida[],
  opciones: Opciones,
  sucursal: string,
  capturado: MontosCapturados = {},
): MontosServidor {
  const totales = calcularTotales(partidas, opciones, sucursal);
  const centavo = 0.005;
  const difiere = (recibido: number | undefined, calculado: number): boolean =>
    recibido !== undefined && Math.abs(recibido - calculado) > centavo;

  const suplantacion =
    difiere(capturado.subtotal, totales.subtotal) ||
    difiere(capturado.iva, totales.iva) ||
    difiere(capturado.total, totales.total);

  return {
    totales,
    suplantacion,
    aviso: suplantacion
      ? "El total que llegó capturado no cuadra con lo cotizado. Vale el cálculo de la sucursal."
      : "",
  };
}

/* ── 6. El anticipo, del lado que a la cotización le faltaba ───────────────
 * UscPedidosEdit.cs:1474-1508.
 */

/** Lo que el pedido exige de más que la cotización, completo.
 *
 * `faltaParaPedido` (en cotizacion.ts) ya cubre que haya cliente, que el
 * apartado sea mayor a cero y que llegue al mínimo. Le faltaba el techo, que
 * el ERP sí revisa (`UscPedidosEdit.cs:1501-1505`): el apartado NO puede pasar
 * del total. Un apartado mayor al total es dinero cobrado de más en caja, y se
 * descubre al cerrar el turno. */
export function faltaParaPedidoConAnticipo(
  encabezado: Encabezado,
  prospecto: Prospecto,
  totales: Totales,
): FaltaCotizacion[] {
  const out = [...faltaParaPedido(encabezado, prospecto, totales)];
  const cobrado = encabezado.montoApartado || 0;
  const centavo = 0.005;

  if (totales.total > 0 && cobrado - totales.total > centavo)
    out.push({
      id: "anticipo-excede",
      que: "El apartado no puede pasar del total del pedido.",
    });

  return out;
}

/** El renglón que se le dice al cliente cuando se le pide el anticipo. */
export function textoAnticipo(totales: Totales): string {
  if (totales.total <= 0) return "";
  return anticipoDe(totales.total).explicacion;
}

/** ¿Va a nombre de un prospecto? Se usa para explicar el bloqueo del pedido. */
export function vaANombreDeProspecto(cot: CotizacionViva): boolean {
  return aNombreDe(cot.encabezado, cot.prospecto).tipo === "prospecto";
}
