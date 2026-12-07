import { anticipoDe } from "@/lib/anticipo";
import { claveLogotipo, TEXTO_INICIAL } from "@/lib/bordado";
import {
  calcularTotales,
  precioDeUnBordado,
  ELECCION_INICIAL,
  type Eleccion,
  type Encabezado,
  type Entrega,
  type Opciones,
  type Partida,
  type RenglonTalla,
  type Totales,
} from "@/lib/calculo";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { motivoClaveIncompleta } from "@/lib/erp/restricciones-catalogo";
import type { DigitalizacionSuelta } from "@/lib/digitalizacion-suelta";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import { mismoMonto, redondear } from "@/lib/centavos";
import { recorteDelServidor } from "@/lib/manga-del-renglon";
import { bloqueosParaLevantar, quedaADeber } from "@/lib/cierre";
import {
  AVISO_CREDITO_SIN_VALIDAR,
  esCredito,
  metodoDePago,
  totalPagado,
  type Pago,
} from "@/lib/pago";
import {
  AVISO_PRECIO_DE_COPIA,
  ORIGEN_COPIA,
  precioDelRenglon,
  type OrigenDelPrecio,
  type TablaDePreciosVivos,
} from "./precio-vivo";
import { cuantosTextosDeClave, SKU_DE_TEXTOS } from "@/lib/texto-bordado";
import { facturaDe, rfcValido } from "@/lib/sat";
import type {
  BordadoSolicitado,
  DigitalizacionSueltaSolicitada,
  MontosCalculados,
  PartidaSolicitada,
  SolicitudLevantarPedido,
} from "./contrato";

/* EL DINERO DEL PEDIDO, RECALCULADO DEL LADO DEL SERVIDOR · puro.
 *
 * Sin I/O, sin reloj, sin azar: misma solicitud, mismo resultado. Por eso se
 * prueba sin levantar nada (`evals/datos/reglas-levantar-pedido.ts`).
 *
 * NO HAY UN MOTOR NUEVO AQUÍ. Lo que hace este archivo es TRADUCIR la
 * solicitud a las formas que ya usa la tablet (`Partida`, `Encabezado`,
 * `Opciones`) y correr sobre ellas las MISMAS funciones:
 *
 *   precio del renglón   `precio-vivo.ts`        lista × SKU × talla, VIVO del ERP
 *                        (IV00108 por /api/v1/precios); sin ERP, la copia del
 *                        2026-09-10 DECLARADA en el renglón y en los avisos
 *   importes y totales   `calculo.ts`            calcularTotales
 *   IVA por sucursal     `sucursales-del-erp.ts` tasaIvaDeSucursal(sol.sucursal): la del ERP (Diego 2026-12-07)
 *   anticipo (R26)       `anticipo.ts`           anticipoDe
 *   lo que impide cerrar `cierre.ts`             bloqueosParaLevantar
 *   formas de pago       `pago.ts`
 *
 * Si la tablet y el servidor dan totales distintos, no es porque haya dos
 * cuentas: es porque la tablet cotizó con otro precio del que dice la lista
 * oficial —y eso es exactamente lo que se quiere atrapar.
 *
 * LO QUE EL SERVIDOR NO SABE Y SE DECLARA:
 *  · Existencia. No hay feed de inventario (`existencia.ts`): las tallas entran
 *    SIN `disponibilidad` y la regla no acusa a nadie. La disponibilidad que la
 *    tablet haya pintado no se cree —no viene de ningún sistema—.
 *  · Cintas. `costoCintas` no tiene fuente de precio en `datos-reales/`: entra
 *    en 0 y, si el pedido pide cobrarlas, se avisa.
 */

/** Tolerancia contra lo firmado, después de redondear los dos a centavos. */
export const TOLERANCIA_FIRMADO = 0.005;

function eleccionDe(b: BordadoSolicitado): Eleccion {
  return {
    ...ELECCION_INICIAL,
    modo: b.modo,
    logo: b.logo,
    logoNombre: b.logoNombre,
    arteDelCliente: b.arteDelCliente,
    tamano: b.tamano,
    tipo: b.tipo,
    ...(b.origenDeLaClave ? { origenDeLaClave: b.origenDeLaClave } : {}),
    /* Sólo la medida: con ella `precioDeUnBordado` clasifica el escalón
     * cobrado igual que la tablet (`escalonCobrado`, Diego 2026-11-04). El
     * resto del ajuste no viaja ni cuenta para los montos. */
    ...(b.medidaCm
      ? {
          arte: {
            aro: null,
            anchoCm: b.medidaCm.anchoCm,
            altoCm: b.medidaCm.altoCm,
            vertices: [],
            segmentos: [],
            claveTamano: "",
            confianza: 0,
            anchoPx: 0,
            altoPx: 0,
          },
        }
      : {}),
    texto: { ...TEXTO_INICIAL, ...b.texto },
    generado: b.generado,
    ...(b.nota ? { nota: b.nota } : {}),
    /* La recodificación cobra su digitalización igual que en la tablet
     * (recodificacion.ts `cargosDeRecodificacion`): sin ella el servidor
     * calculaba menos y rechazaba lo firmado (MONTO_DISTINTO_AL_FIRMADO). */
    ...(b.recodificar
      ? {
          /* El contrato del servidor no trae `contorno` (opción B): no cuenta
           * para los montos, así que el objeto filtrado se toma como el tipo. */
          recodificar: Object.fromEntries(
            Object.entries(b.recodificar).filter(([, v]) => v !== undefined),
          ) as unknown as NonNullable<Eleccion["recodificar"]>,
        }
      : {}),
  };
}

/** Las digitalizaciones sueltas de la solicitud como las cobra el motor
 *  (`digitalizacion-suelta.ts`, Diego 2026-11-04). Ningún monto viene de la
 *  solicitud: el motor los calcula. */
export function sueltasDelServidor(
  ds: readonly DigitalizacionSueltaSolicitada[] | undefined,
): DigitalizacionSuelta[] {
  return (ds ?? []).map((d) => ({
    id: d.id,
    modo: d.modo,
    ...(d.logo
      ? {
          eleccion: eleccionDe({
            posicion: d.posicionPlaneada?.clave ?? "",
            modo: "imagen",
            logo: d.logo.logo,
            logoNombre: d.logo.logoNombre,
            arteDelCliente: d.logo.arteDelCliente,
            tamano: d.tamano,
            tipo: d.tecnica,
            ...(d.medidaCm ? { medidaCm: d.medidaCm } : {}),
            texto: { ...TEXTO_INICIAL },
            generado: true,
          } as BordadoSolicitado),
        }
      : {}),
    tecnica: d.tecnica,
    tamanoPlaneado: d.tamano,
    ...(d.posicionPlaneada ? { posicionPlaneada: d.posicionPlaneada } : {}),
    ...(d.nota?.trim() ? { nota: d.nota.trim() } : {}),
    lista: d.lista,
  }));
}

/** La manga de fábrica del modelo, del catálogo oficial. "" = sin dato. */
function mangaDeCatalogo(modelo: string): string {
  return PRENDAS.find((x) => x.sku === modelo)?.manga ?? "";
}

/** Las partidas como las entiende el motor, CON EL PRECIO VIVO DEL ERP
 *  (o la copia declarada si el ERP no contestó: `precio-vivo.ts`).
 *  Ningún precio de aquí salió de la solicitud: no trae. */
export function partidasDelServidor(
  partidas: readonly PartidaSolicitada[],
  precios?: TablaDePreciosVivos | null,
): Partida[] {
  return partidas.map((p) => {
    const mangaBase = mangaDeCatalogo(p.modelo);
    return {
      id: p.id,
      grupo: p.id,
      modelo: p.modelo,
      descripcion: p.descripcion,
      color: p.color,
      genero: "",
      material: "",
      mangaBase,
      lista: p.lista,
      ...(p.listaBordado ? { listaBordado: p.listaBordado } : {}),
      mc: p.mc,
      express: p.express,
      costoCintas: 0,
      renglones: p.renglones.map((r): RenglonTalla => ({
        sku: r.sku,
        talla: r.talla,
        cantidad: r.cantidad,
        precio: precioDelRenglon(precios, p.modelo, r.talla, p.lista).precio,
        manga: r.manga,
        /* EL RECORTE NO SE CREE: sale de la manga pedida y la de catálogo. */
        recorte: recorteDelServidor(p.modelo, r.manga),
        elecciones: Object.fromEntries(r.bordados.map((b) => [b.posicion, eleccionDe(b)])),
      })),
    };
  });
}

/** Los pagos, a centavos y con id del servidor. El importe es lo único de
 *  dinero que se toma de la solicitud: lo contó la cajera, no se calcula. */
export function pagosDelServidor(sol: SolicitudLevantarPedido): Pago[] {
  return sol.pagos.map((p, i) => ({
    id: `pg${i + 1}-${p.clave}`,
    clave: p.clave,
    importe: redondear(p.importe),
    referencia: p.referencia.trim(),
    autorizacion: p.autorizacion.trim(),
  }));
}

export function encabezadoDelServidor(
  sol: SolicitudLevantarPedido,
  pagos: readonly Pago[],
): Encabezado {
  return {
    cliente: sol.cliente.nombre,
    clienteClave: sol.cliente.clave,
    rfc: sol.cliente.rfc,
    correo: sol.cliente.correo,
    telefono: sol.cliente.telefono,
    ordenCompra: sol.cliente.ordenCompra,
    agente: sol.agente,
    sucursal: sol.sucursal,
    lista: sol.lista,
    condicionPago: sol.condicionPago,
    tipoDocumento: sol.tipoDocumento,
    montoApartado: totalPagado(pagos),
    registrado: sol.cliente.registrado,
    regimenFiscal: sol.cliente.regimenFiscal,
    usoCfdi: sol.cliente.usoCfdi,
    tipoPersona: sol.cliente.tipoPersona,
    factura: sol.cliente.factura ?? null,
  };
}

export type PedidoCalculado = {
  encabezado: Encabezado;
  partidas: Partida[];
  opciones: Opciones;
  entrega: Entrega;
  pagos: Pago[];
  totales: Totales;
  montos: MontosCalculados;
  /** Vacío = se puede levantar. Mismos textos que ve la tablet. */
  bloqueos: string[];
  avisos: string[];
  /** De dónde salió el precio de cada renglón, [partida][renglón]. */
  origenDePrecios: OrigenDelPrecio[][];
};

/** Recalcula TODO el pedido a partir de lo pedido. Puro: los precios vivos
 *  llegan YA LEÍDOS en `precios` (`cargarPreciosVivos`); sin tabla, copia
 *  declarada. */
export function calcularPedido(
  sol: SolicitudLevantarPedido,
  precios?: TablaDePreciosVivos | null,
): PedidoCalculado {
  const partidas = partidasDelServidor(sol.partidas, precios);
  const origenDePrecios = sol.partidas.map((p) =>
    p.renglones.map((r) => precioDelRenglon(precios, p.modelo, r.talla, p.lista).origenDelPrecio),
  );
  const pagos = pagosDelServidor(sol);
  const encabezado = encabezadoDelServidor(sol, pagos);
  const opciones: Opciones = { ...sol.opciones };
  const entrega: Entrega = { ...sol.entrega };
  const sueltas = sueltasDelServidor(sol.digitalizaciones);
  const totales = calcularTotales(partidas, opciones, sol.sucursal, sueltas);
  const anticipo = anticipoDe(totales.total);
  const apartado = totalPagado(pagos);

  const bloqueos = bloqueosParaLevantar({
    encabezado,
    partidas,
    totales,
    entrega,
    firma: sol.firma ? sol.firma.sha256Trazo : null,
    evidencia: sol.firma
      ? { sha256Posicion: sol.firma.sha256Posicion, sha256Params: sol.firma.sha256Params }
      : null,
    incluirLogo: opciones.incluirLogo,
    pagos,
    /* Lo que el servidor exige hoy es el MÍNIMO del apartado (R26). Que la
     * tablet haya elegido cobrar el total es decisión de caja, no regla. */
    aCobrar: anticipo.montoMinimo,
    /* La solicitud no trae la confirmación de telas: la frena la tablet
     * (`bloqueosConPaso`, D5 del 2026-10-14). */
    telaDeMuestraNoViaja: true,
    sueltas,
  });

  /* SAT · un RFC para facturar tiene que ser un RFC. La tablet ya lo valida en
   * el alta del cliente; el servidor no confía en que la tablet lo haya hecho. */
  const facturar = facturaDe({ ...sol.cliente, factura: sol.cliente.factura ?? null }) === true;
  if (facturar && !rfcValido(sol.cliente.rfc))
    bloqueos.push("El RFC del cliente no tiene formato válido del SAT: no se puede facturar así.");

  /* PRE-01 (bitácora de ingenieros, 2026-12-04) · ningún renglón con clave de
   * modelo sin color: el ERP vende por artículo (13) y un renglón de 10 recibía
   * folio aquí pero no llegaba al NT. Se frena ANTES de levantar. */
  for (const clave of new Set(sol.partidas.map((p) => p.modelo))) {
    const motivo = motivoClaveIncompleta(clave);
    if (motivo) bloqueos.push(motivo);
  }

  const avisos: string[] = [];
  if (sol.sucursal === "PRUEBAS")
    avisos.push("Levantado en la sucursal PRUEBAS: el folio sale con la serie de pruebas.");
  if (esCredito(pagos)) avisos.push(AVISO_CREDITO_SIN_VALIDAR);
  if (origenDePrecios.some((ps) => ps.includes(ORIGEN_COPIA))) avisos.push(AVISO_PRECIO_DE_COPIA);
  if (opciones.incluirCinta)
    avisos.push(
      "Las cintas se pidieron cobradas, pero no tienen precio en la lista oficial: van en $0.00.",
    );
  if (partidas.some((p) => p.renglones.some((r) => r.recorte)))
    avisos.push("El recorte de manga es gratis: se anota para producción.");
  if (partidas.some((p) => p.express))
    avisos.push(
      "Super Fast: +$40 por logotipo y +$50 por digitalización (IVA incluido); textos, cintas, corte de manga y recodificaciones no llevan Fast.",
    );

  const montos: MontosCalculados = {
    moneda: "MXN",
    subtotalPrendas: totales.subtotalPrendas,
    subtotalBordados: totales.subtotalBordados,
    cargos: totales.cargos,
    subtotal: totales.subtotal,
    tasaIva: totales.tasaIva,
    iva: totales.iva,
    ivaNt: totales.ivaNt,
    total: totales.total,
    anticipoMinimo: anticipo.montoMinimo,
    apartado,
    quedaADeber: quedaADeber(totales.total, apartado),
    metodoPago: metodoDePago(pagos),
    origen: "servidor",
  };

  return {
    encabezado,
    partidas,
    opciones,
    entrega,
    pagos,
    totales,
    montos,
    bloqueos,
    avisos,
    origenDePrecios,
  };
}

/** EL PRECIO DE CADA BORDADO, renglón por renglón · lo que el NT pide por
 *  personalización: CostoLogo de pvpedmod = Σ de estos precios
 *  (EditorPedido.cs:2095-2102) y PrecioUnitario/Importe de cada Item de
 *  pvPedKitLog (el SP lo cruza contra IV00108, spu_Pedidos_Ins_Upd :777-786).
 *  El precio es el MISMO que ya cobra `calcularTotales` (`precioDeUnBordado`,
 *  lista del bordado); el SKU es el artículo LG de esa técnica y tamaño, o el
 *  LG006A/LG007A del texto. Que coincide con IV00108 lo fija
 *  `evals/datos/reglas-catalogos-faltantes.ts`. Mismo filtro que
 *  `costoBordadoDe`: una elección sin logo ni texto no cobra ni viaja. */
export function bordadosDelRenglon(r: RenglonTalla, lista: string) {
  return Object.entries(r.elecciones).flatMap(([posicion, e]) => {
    if (!e.logo && !e.texto.texto.trim()) return [];
    const sku =
      e.modo === "texto"
        ? SKU_DE_TEXTOS[cuantosTextosDeClave(posicion)]
        : claveLogotipo(e.tipo, escalonCobrado(e));
    return [
      {
        posicion,
        modo: e.modo,
        sku: sku || null,
        precioUnitario: precioDeUnBordado(e, posicion, lista),
      },
    ];
  });
}

/** Lo que guarda el registro del pedido como `calculado` (servicio.ts) y lo
 *  que lee `armarPedidoNT`. Puro: el plan al NT lo usa igual. */
export function calculadoDelRegistro(calc: PedidoCalculado) {
  return {
    montos: calc.montos,
    /* `calc.partidas` conserva el orden de `sol.partidas` y de sus renglones
     * (`partidasDelServidor` es un map), así que la posición aquí ES la de
     * la solicitud. */
    renglones: calc.partidas.flatMap((p, ip) =>
      p.renglones.map((r, ir) => ({
        partidaId: p.id,
        partidaOrdinal: ip + 1,
        renglonOrdinal: ir + 1,
        modelo: p.modelo,
        lista: p.lista,
        sku: r.sku,
        talla: r.talla,
        cantidad: r.cantidad,
        precioUnitario: r.precio,
        origenDelPrecio: calc.origenDePrecios[ip]?.[ir] ?? ORIGEN_COPIA,
        bordados: bordadosDelRenglon(r, p.listaBordado ?? p.lista),
      })),
    ),
    pagos: calc.pagos.map((p) => ({
      clave: p.clave,
      importe: p.importe,
      referencia: p.referencia,
      autorizacion: p.autorizacion,
    })),
  };
}

/** ¿Lo que el cliente firmó es lo que el servidor cobra? A centavos, con
 *  tolerancia de medio centavo. */
export function coincideConLoFirmado(totalMostrado: number, calculado: number): boolean {
  return mismoMonto(totalMostrado, calculado, TOLERANCIA_FIRMADO);
}
