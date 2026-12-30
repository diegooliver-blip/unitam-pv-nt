import type { AvisoConfirmado } from "@/lib/avisos-prenda/registro";
import type { DigitalizacionSuelta } from "@/lib/digitalizacion-suelta";
import type { DigitalizacionSueltaSolicitada } from "@/server/pedidos/contrato";
import { serieDelEnvio } from "@/lib/erp/identidad";
import { claveDelEncabezado } from "@/lib/clave-cliente";
import { listaValida } from "@/lib/precios";
import type { Encabezado, Entrega, Opciones, Partida } from "@/lib/calculo";
import { cuentaComoBordado } from "@/lib/calculo";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import type { Consentimiento } from "@/lib/evidencia-firma";
import type { EvidenciaArmada } from "@/lib/evidencia-preview";
import { sha256DeDataUrl, sha256Hex } from "@/lib/evidencia-preview";
import { redondear } from "@/lib/centavos";
import { deTiendaPorGrupo } from "@/lib/surtido";
import type { Pago } from "@/lib/pago";
import { leerError } from "@/server/plataforma/errores";
import {
  QUE_HACER,
  type BordadoSolicitado,
  type ErrorLevantar,
  type PartidaSolicitada,
  type SolicitudLevantarPedido,
} from "@/server/pedidos/contrato";

/* DEL ESTADO DE LA TABLET A LA SOLICITUD DEL SERVIDOR · y de vuelta el error.
 *
 * Lo que sale de aquí es EXACTAMENTE `SolicitudLevantarPedido`: lo que se
 * pidió, sin un solo precio. `r.precio`, los importes de partida y los totales
 * del navegador se quedan en el navegador; el servidor los vuelve a buscar y a
 * calcular. El único total que viaja es `totalMostrado`, que es lo que el
 * cliente leyó al firmar —y sirve para comprobar, no para cobrar—.
 */

export type EstadoParaLevantar = {
  encabezado: Encabezado;
  opciones: Opciones;
  partidas: readonly Partida[];
  entrega: Entrega;
  observaciones: string;
  pagos: readonly Pago[];
  firma: string | null;
  evidencia: EvidenciaArmada | null;
  consentimiento: Consentimiento | null;
  /** El total que el cliente tiene enfrente. */
  totalMostrado: number;
  /** La digitalización como producto (Diego, 2026-11-04). Opcional = compatible. */
  digitalizaciones?: readonly DigitalizacionSuelta[] | undefined;
  /** v44 P7 · avisos por prenda que la colaboradora confirmó al cliente
   *  (`avisos-prenda/registro.ts`). Viajan a las observaciones y al PDF. */
  avisosConfirmados?: readonly AvisoConfirmado[] | undefined;
};

/** FNV-1a de 32 bits, en hex. No es seguridad: es un NOMBRE estable para el
 *  arte del cliente, que viaja incrustado como data URL en `logoNombre` y pesa
 *  megas. Al servidor le basta saber que dos bordados son el MISMO arte (R25:
 *  una digitalización por arte y tamaño); la imagen va en el PDF y al NT. */
function fnv1a(texto: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i += 1) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export const nombreParaElServidor = (logoNombre: string): string =>
  logoNombre.startsWith("data:")
    ? `arte:${fnv1a(logoNombre)}:${logoNombre.length}`
    : logoNombre.slice(0, 120);

/** Una digitalización suelta como viaja al servidor: sin monto y sin la
 *  imagen (el arte viaja como `arte:<huella>`, igual que en un bordado). */
export function sueltaSolicitada(d: DigitalizacionSuelta): DigitalizacionSueltaSolicitada {
  const e = d.modo === "logo" ? d.eleccion : undefined;
  const ancho = e?.arte?.anchoCm;
  const alto = e?.arte?.altoCm;
  return {
    id: d.id.slice(0, 40),
    modo: d.modo,
    ...(e
      ? {
          logo: {
            logo: e.logo.slice(0, 40),
            logoNombre: nombreParaElServidor(e.logoNombre),
            arteDelCliente: e.arteDelCliente,
            ...(e.descripcion?.trim() ? { descripcion: e.descripcion.trim().slice(0, 60) } : {}),
          },
        }
      : {}),
    tecnica: d.tecnica.slice(0, 60),
    tamano: d.tamanoPlaneado,
    ...(ancho != null && alto != null && ancho > 0 && alto > 0
      ? { medidaCm: { anchoCm: ancho, altoCm: alto } }
      : {}),
    ...(d.posicionPlaneada
      ? {
          posicionPlaneada: {
            clave: d.posicionPlaneada.clave.slice(0, 40),
            descripcion: d.posicionPlaneada.descripcion.slice(0, 120),
          },
        }
      : {}),
    ...(d.nota?.trim() ? { nota: d.nota.trim().slice(0, 240) } : {}),
    lista: d.lista,
  };
}

function partidaSolicitada(p: Partida): PartidaSolicitada {
  return {
    id: p.id,
    modelo: p.modelo,
    descripcion: p.descripcion.slice(0, 200),
    color: p.color.slice(0, 80),
    lista: p.lista as PartidaSolicitada["lista"],
    ...(p.listaBordado
      ? { listaBordado: listaValida(p.listaBordado) as PartidaSolicitada["lista"] }
      : {}),
    express: p.express,
    mc: p.mc,
    renglones: deTiendaPorGrupo(renglonesPorGrupo(p.renglones)) // cada grupo de piezas, un renglón de su SKU
      .filter((r) => r.cantidad > 0)
      .map((r) => ({
        sku: r.sku,
        talla: r.talla,
        cantidad: r.cantidad,
        ...(r.deTienda != null ? { deTienda: Math.min(r.deTienda, r.cantidad) } : {}),
        manga: r.manga,
        recorte: r.recorte,
        bordados: Object.entries(r.elecciones)
          .filter(([, e]) => cuentaComoBordado(e))
          .map(([posicion, e]): BordadoSolicitado => ({
            posicion,
            modo: e.modo,
            logo: e.logo,
            logoNombre: nombreParaElServidor(e.logoNombre),
            arteDelCliente: e.arteDelCliente,
            tamano: e.tamano,
            tipo: e.tipo,
            ...(e.origenDeLaClave ? { origenDeLaClave: { ...e.origenDeLaClave } } : {}),
            /* Combinación de hilos (comentario 8): con ella el renglón del kit
             * se liga al alta de SU combinación. Sin combinación no viaja. */
            ...(e.combinacionId && e.modo === "imagen"
              ? { combinacionId: e.combinacionId.slice(0, 8) }
              : {}),
            /* La medida real: el servidor clasifica el escalón cobrado con ella
             * (regla del NT, `escalonCobrado`; Diego, 2026-11-04). */
            ...(e.arte?.anchoCm != null &&
            e.arte.altoCm != null &&
            e.arte.anchoCm > 0 &&
            e.arte.altoCm > 0 &&
            e.arte.anchoCm <= 200 &&
            e.arte.altoCm <= 200
              ? { medidaCm: { anchoCm: e.arte.anchoCm, altoCm: e.arte.altoCm } }
              : {}),
            texto: {
              texto: e.texto.texto,
              fuente: e.texto.fuente,
              colorHex: e.texto.colorHex,
              altoLetraCm: e.texto.altoLetraCm,
              hiloClave: e.texto.hiloClave,
              tipoLetra: e.texto.tipoLetra,
              ...(e.modo === "texto" && e.texto.clave ? { clave: e.texto.clave } : {}),
              ...(e.modo === "texto" && e.texto.lado ? { lado: e.texto.lado } : {}),
              ...(e.modo === "texto" && e.texto.separacionCm != null
                ? { separacionCm: e.texto.separacionCm }
                : {}),
              ...(e.texto.porRenglon
                ? { porRenglon: e.texto.porRenglon.map((r) => ({ ...r })) }
                : {}),
              /* Nombre por pieza: sólo los de ESTA talla (la pantalla guarda la
               * lista entera en cada talla de la partida). Con grupos de piezas
               * `r` es UN grupo y `e` su propio juego: la lista es la del grupo
               * y debe sumar SUS piezas; si trae las de toda la talla, el armado
               * lo frena (textos-entrega.ts, «N pieza(s) y M en la lista»).
               * Fijado en evals/datos/reglas-grupos-de-piezas-al-erp.ts §4. */
              ...(e.modo === "texto" && (e.texto.nombresPorPieza?.length ?? 0) > 0
                ? {
                    nombresPorPieza: e.texto
                      .nombresPorPieza!.filter((n) => n.talla === r.talla)
                      .map((n) => ({
                        talla: n.talla,
                        cantidad: n.cantidad,
                        textos: [...n.textos],
                      })),
                  }
                : {}),
            },
            generado: e.generado,
            ...(e.nota ? { nota: e.nota.slice(0, 500) } : {}),
            ...(e.recodificar ? { recodificar: { ...e.recodificar } } : {}),
            ...(e.logoDeSucursal ? { logoDeSucursal: { ...e.logoDeSucursal } } : {}),
          })),
      })),
  };
}

/** Arma la solicitud. Asíncrona por las huellas del trazo y del texto
 *  aceptado, que se calculan aquí y no viajan como imagen. */
export async function armarSolicitud(
  s: EstadoParaLevantar,
  llaveIdempotencia: string,
): Promise<SolicitudLevantarPedido> {
  let firma: SolicitudLevantarPedido["firma"] = null;
  if (s.firma && s.evidencia && s.consentimiento) {
    const [trazo, textoAceptado] = await Promise.all([
      sha256DeDataUrl(s.firma),
      sha256Hex(s.consentimiento.texto),
    ]);
    firma = {
      sha256Trazo: trazo.hex,
      sha256Posicion: s.evidencia.sha256Posicion,
      sha256Params: s.evidencia.sha256Params,
      sha256Preview: s.evidencia.sha256Preview,
      timestampCliente: s.evidencia.timestampCliente,
      folioProvisional: s.evidencia.folioProvisional,
      consentimiento: {
        version: s.consentimiento.version,
        aceptadoEn: s.consentimiento.aceptadoEn,
        sha256Texto: textoAceptado.hex,
      },
    };
  }
  return { ...solicitudSinFirma(s, llaveIdempotencia), firma };
}

/** La solicitud sin la evidencia de la firma: síncrona. La usa el plan al NT
 *  (`plan-json.ts`) para armar EXACTAMENTE lo que armaría el envío. */
export function solicitudSinFirma(
  s: Omit<EstadoParaLevantar, "firma" | "evidencia" | "consentimiento">,
  llaveIdempotencia: string,
): SolicitudLevantarPedido {
  const e = s.encabezado;
  /* La serie de pedidos de la sucursal de la sesión (2026-12-09): el servidor
   * la necesita para el folio de las sucursales que no tiene en su lista
   * (XALAPA2, GRANITE, MXCOMPUESTOS, MEXICHEM, OUTLET, RYOBI). No es un monto. */
  const serie = serieDelEnvio(e.sucursal);
  return {
    version: 1,
    llaveIdempotencia,
    sucursal: e.sucursal,
    ...(serie ? { serieDeLaSucursal: serie } : {}),
    agente: e.agente,
    cliente: {
      nombre: e.cliente,
      /* La misma clave que juzga el candado del cliente nuevo (comentario 12). */
      clave: claveDelEncabezado(e),
      registrado: e.registrado,
      rfc: e.rfc,
      regimenFiscal: e.regimenFiscal,
      usoCfdi: e.usoCfdi,
      tipoPersona: e.tipoPersona,
      factura: e.factura ?? null,
      correo: e.correo,
      telefono: e.telefono,
      ordenCompra: e.ordenCompra,
    },
    lista: e.lista as SolicitudLevantarPedido["lista"],
    condicionPago: e.condicionPago,
    tipoDocumento: e.tipoDocumento,
    opciones: { ...s.opciones },
    partidas: s.partidas.map(partidaSolicitada).filter((p) => p.renglones.length > 0),
    ...(s.digitalizaciones && s.digitalizaciones.length > 0
      ? { digitalizaciones: s.digitalizaciones.map(sueltaSolicitada) }
      : {}),
    entrega: { ...s.entrega },
    observaciones: s.observaciones,
    ...(s.avisosConfirmados && s.avisosConfirmados.length > 0
      ? {
          avisosConfirmados: s.avisosConfirmados.map((a) => ({
            aviso: {
              id: a.aviso.id,
              ...(a.aviso.donde ? { donde: a.aviso.donde } : {}),
              lineaCliente: a.aviso.lineaCliente,
              mensaje: a.aviso.mensaje,
            },
            confirmacion: { ...a.confirmacion },
          })),
        }
      : {}),
    pagos: s.pagos.map((p) => ({
      clave: p.clave,
      importe: redondear(p.importe),
      referencia: p.referencia,
      autorizacion: p.autorizacion,
    })),
    firma: null,
    totalMostrado: redondear(s.totalMostrado),
  };
}

/** ¿El fetch NO llegó al servidor? `fetch` lanza `TypeError` cuando la red
 *  falla («Failed to fetch», «Load failed», «NetworkError…») y `DOMException`
 *  al abortar o vencer el tiempo. Una respuesta del servidor —aunque sea un
 *  500 sin cuerpo— llega como `Error` común (`new Error(await res.text())` en
 *  el cliente de funciones de servidor) y NO es falta de conexión. */
function noLlegoAlServidor(e: unknown): boolean {
  if (e instanceof TypeError) return true;
  return (
    typeof DOMException !== "undefined" &&
    e instanceof DOMException &&
    (e.name === "AbortError" || e.name === "TimeoutError" || e.name === "NetworkError")
  );
}

/** Lo que llegó cuando la llamada LANZÓ en vez de contestar. Los errores de
 *  plataforma traen su código en el mensaje (`leerError`). Sin código hay dos
 *  casos: el fetch no llegó al servidor (SIN_CONEXION) o el servidor contestó
 *  un 5xx sin la forma de plataforma (INTERNO, nunca «cuando regrese la red»:
 *  la red sí funciona). */
export function falloDeLlamada(e: unknown): ErrorLevantar {
  const t = leerError(e);
  if (!t) {
    if (noLlegoAlServidor(e)) return { codigo: "SIN_CONEXION", mensaje: QUE_HACER.SIN_CONEXION };
    return { codigo: "INTERNO", mensaje: QUE_HACER.INTERNO, referencia: null };
  }
  if (t.codigo === "ENTRADA_INVALIDA")
    return {
      codigo: "ENTRADA_INVALIDA",
      mensaje: QUE_HACER.ENTRADA_INVALIDA,
      campos: /\(([^)]*)\)\s*$/.exec(t.mensaje)?.[1]?.split("; ") ?? [],
      referencia: t.requestId,
    };
  /* NO_AUTENTICADO, DEMASIADAS_PETICIONES, SERVICIO_NO_CONFIGURADO, INTERNO:
   * el servidor ya dice en español qué pasó; aquí se le suma que el pedido
   * no se levantó, que es lo que importa en caja. */
  return {
    codigo: "INTERNO",
    mensaje: `${t.mensaje.trim()} El pedido no se levantó y no hay folio.`,
    referencia: t.requestId,
  };
}

/** El texto completo que se pinta en el cierre para un error. */
export function textoDelError(e: ErrorLevantar): { titulo: string; detalle: string[] } {
  switch (e.codigo) {
    case "BLOQUEADO":
      return { titulo: e.mensaje, detalle: e.motivos };
    case "MONTO_DISTINTO_AL_FIRMADO":
      return {
        titulo: e.mensaje,
        detalle: [
          `Firmado: ${e.firmado.toLocaleString("es-MX", { style: "currency", currency: "MXN" })}. ` +
            `Servidor: ${e.calculado.toLocaleString("es-MX", { style: "currency", currency: "MXN" })}.`,
        ],
      };
    case "DUPLICADO":
      return { titulo: e.mensaje, detalle: e.folio ? [`Folio de ese pedido: ${e.folio}.`] : [] };
    case "ENTRADA_INVALIDA":
      return {
        titulo: e.mensaje,
        detalle: [...e.campos, ...(e.referencia ? [`Referencia: ${e.referencia}`] : [])],
      };
    case "INTERNO":
      return { titulo: e.mensaje, detalle: e.referencia ? [`Referencia: ${e.referencia}`] : [] };
    case "SIN_CONEXION":
      return { titulo: e.mensaje, detalle: [] };
  }
}
