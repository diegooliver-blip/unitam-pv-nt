import {
  mismaCombinacion,
  type CombinacionesDelPedido,
} from "@/lib/personalizacion/combinaciones-de-hilo";
import {
  ID_DEL_ARTE_DE_SUELTA,
  partidasDelArteDeSueltas,
  type DigitalizacionSuelta,
} from "@/lib/digitalizacion-suelta";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Consentimiento } from "@/lib/evidencia-firma";
import {
  cambioLoQueSeVio,
  huellasDelPedido,
  huellasDeSueltas,
  llaveDeEleccion,
  revisarLoFirmado,
  type Captura,
  type EvidenciaArmada,
  type HuellasDelPedido,
  type ParamsDeFirma,
} from "@/lib/evidencia-preview";
import { conLista } from "@/lib/precio-de-partida";
import {
  conArteVigente,
  registrarSustitucion,
  type ParcheDeArte,
  type Sustituciones,
} from "@/lib/arte-vigente";
import { usePreciosVivosDelPedido } from "@/lib/erp/bridge-cliente";
import { conPreciosVivos, paresDePrecio } from "@/server/pedidos/precio-vivo";
import { armarSolicitud, falloDeLlamada } from "@/lib/pedido-solicitud";
import { leerError } from "@/server/plataforma/errores";
import type { ErrorLevantar, PedidoLevantado } from "@/server/pedidos/contrato";
import { levantarPedido } from "@/server/pedidos/levantar";
import { leerAgente, leerSucursal, guardarSucursal, type TamanoBordado } from "@/lib/bordado";
import type { AvisoConfirmado, AvisoRegistrable } from "@/lib/avisos-prenda/registro";
import { agenteDeLaSesion, haySesion, sucursalDelEnvio } from "@/lib/erp/identidad";

/** Con sesión, la sucursal del pedido es donde va a quedar ESCRITO (de ella
 *  salen su IVA, su serie y sus plazos): no la que hubiera guardada en la
 *  tablet ni la de un borrador viejo. Sin sesión no se toca. */
const sucursalDeLaSesion = (): { sucursal?: string } =>
  haySesion() ? { sucursal: sucursalDelEnvio() } : {};
import {
  eleccionInicialDe,
  marcarBordadoEn,
  replicarBordado,
  restriccionesPorPrenda,
  type RepartoPorFamilia,
} from "@/lib/bordado-para-todas";
import { aplicarPersonalizacionEn } from "@/lib/personalizaciones-del-pedido";
import { conOrigenDeLaClave, tecnicaDeDigitalizacion } from "@/lib/digitalizacion";
import { conRecodificacionPorCambio } from "@/lib/erp/recodificacion-por-cambio";
import {
  borradorVigente,
  guardarBorrador,
  guardarBorradorConResultado,
  leerBorrador,
  leerBorradorCompleto,
  olvidarBorrador,
  type Borrador,
} from "@/lib/borrador";
import { registrarVaciadoDelBorrador } from "@/lib/recarga-por-chunk";
import { borraElBorrador } from "@/lib/retomar-borrador";
import { olvidarRelevoDelPedido } from "@/lib/relevo-del-pedido";
import { guardarPorEnviar, leerPorEnviar, olvidarPorEnviar } from "@/lib/pedido-levantado";
import { avisoDelCobro, huellaDelCobro } from "@/lib/cierre";
import { conCorteDeManga } from "@/lib/manga-del-renglon";
import { deshacerCopia } from "@/lib/repetir-ultimo-pedido";
import type { AvisoDeCopia } from "@/lib/comprar-otra-vez";

/** La última compra del ERP copiada a este pedido («Repetir último pedido»). */
export type CopiaDeCompra = {
  /** Folio visible (PB123). */
  folio: string;
  /** Llave serie+folio crudo: para no copiar dos veces la misma. */
  llave: string;
  /** Las partidas que agregó esta copia: «Deshacer» quita exactamente éstas. */
  ids: string[];
  /** Si reemplazó, lo que había antes (vuelve con «Deshacer»). */
  antes: Partida[] | null;
  /** NV-4 · Si la copia trajo las observaciones de la compra: lo que había y
   *  lo que quedó. «Deshacer» devuelve lo que había si nadie las tocó después. */
  observaciones?: { antes: string; puestas: string };
  avisos: AvisoDeCopia[];
  /** La colaboradora cerró la franja a mano. */
  avisosCerrados: boolean;
};

/* Estado único del pedido. Los cuatro pasos leen y escriben aquí.
 *
 * Decisión de modelo: el bordado vive en el RENGLÓN DE TALLA, no en la
 * partida. El caso real que lo obliga: 5 polos M con IMSS, PEMEX y TELCEL, y
 * 8 XL del mismo modelo con Alpura, CFE y Telmex. Con el bordado colgado de la
 * partida esos dos grupos no se pueden distinguir sin duplicar la prenda.
 * El express sigue siendo UNA VEZ POR PARTIDA; la digitalización es una vez
 * por logotipo + técnica + tamaño en todo el pedido (`digitalizacion.ts`).
 */

/* El cálculo vive en @/lib/calculo (puro, sin React) porque el servidor lo
 * usa igual para cotizar: un solo motor de dinero para las dos orillas.
 * Se re-exporta desde aquí para que las pantallas sigan importando de un
 * solo lugar. */
export {
  CARGO_RECORTE_MANGA,
  ELECCION_INICIAL,
  OBSERVACIONES_DEFAULT,
  bordadosDe,
  bordadosDeRenglon,
  calcularTotales,
  cargosDe,
  costoBordadoDe,
  costoRecorteDe,
  importeDe,
  piezasDe,
  subtotalPrendasDe,
  type Eleccion,
  type Encabezado,
  type Entrega,
  type Manga,
  type Opciones,
  type Partida,
  type RenglonTalla,
  type Totales,
} from "@/lib/calculo";
import {
  ELECCION_INICIAL,
  OBSERVACIONES_DEFAULT,
  calcularTotales,
  type Eleccion,
  type Encabezado,
  type Entrega,
  type Opciones,
  type Partida,
  type RenglonTalla,
  type Totales,
} from "@/lib/calculo";
import type { Pago } from "@/lib/pago";
import { notificar } from "@/lib/notificaciones";
import { encimadosQueNacen, motivoEncimado } from "@/lib/bordados-sin-encimar";

/** C47 (comentario 18, 2026-12-21) · una entrada que replica bordados (copiar,
 *  aplicar a todas, personalización) y deja dos encimados a tamaño real lo dice
 *  en la campana, con «Ir a arreglarlo» al estudio de esa prenda. */
function avisarEncimados(antes: readonly Partida[], despues: readonly Partida[]): void {
  for (const e of encimadosQueNacen(antes, despues))
    notificar({
      tipo: "restriccion",
      texto: motivoEncimado(e),
      destino: { pantalla: "estudio", partidaId: e.partida, control: "subpasos-del-estudio" },
    });
}
import {
  conTodosLosJuegos,
  fueraDelGrupoEnEdicion,
  llaveDelLogo,
  reviveConCopia,
} from "@/lib/personalizacion/grupos-de-piezas";
import { conParcheEnElLogotipo } from "@/lib/personalizacion/escribir-en-el-logotipo";

/** Un número PROVISIONAL con la forma del folio del ERP: serie + 15 dígitos
 *  del reloj de la tablet. Se repite cada ~11.6 días y dos tablets lo pueden
 *  dar igual, así que NO ES EL FOLIO DE NINGÚN PEDIDO: solo sella la evidencia
 *  antes de que exista folio («EV…») y nombra una cotización impresa («CT…»).
 *  El folio del pedido lo da el servidor (`server/pedidos/levantar.ts`). */
export function folioSugerido(serie: string): string {
  return serie + String(Number(String(Date.now()).slice(-9))).padStart(15, "0");
}

/* ── Store ───────────────────────────────────────────────────────────────── */

type Ctx = {
  encabezado: Encabezado;
  setEncabezado: (p: Partial<Encabezado>) => void;
  /* Con que se esta pagando. Vive en el pedido, no en la pantalla: la hoja
   * impresa y el checklist de cierre tambien lo necesitan. */
  pagos: Pago[];
  setPagos: (p: Pago[]) => void;
  opciones: Opciones;
  toggle: (k: keyof Opciones) => void;
  partidas: Partida[];
  /* LA DIGITALIZACIÓN COMO PRODUCTO (Diego, 2026-11-04,
   * `digitalizacion-suelta.ts`). Viven junto a las partidas: entran al cobro
   * (`totales`), a lo firmado (huellas + cobro), al borrador y al pedido
   * levantado. Un pedido con sólo sueltas es válido. */
  digitalizaciones: DigitalizacionSuelta[];
  /** Las partidas MÁS las digitalizaciones con logotipo vueltas partida (sólo
   *  para el camino del arte: datos del alta, tela de muestra, solicitud).
   *  `setEleccion` sobre una de ellas escribe en la suelta. */
  partidasDelArte: Partida[];
  /** Agrega una suelta y devuelve su id. Tira la firma (cambia el cobro). */
  agregarDigitalizacion: (d: Omit<DigitalizacionSuelta, "id">) => string;
  /** Parche a una suelta (modo, logotipo, técnica, tamaño, posición…). */
  actualizarDigitalizacion: (id: string, parche: Partial<Omit<DigitalizacionSuelta, "id">>) => void;
  quitarDigitalizacion: (id: string) => void;
  entrega: Entrega;
  setEntrega: (p: Partial<Entrega>) => void;
  observaciones: string;
  setObservaciones: (v: string) => void;
  firma: string | null;
  setFirma: (v: string | null) => void;
  /* LA EVIDENCIA QUE ACOMPAÑA AL TRAZO.
   *
   * El trazo prueba que alguien firmó. Estos cuatro campos prueban QUÉ firmó:
   * el consentimiento que aceptó, la imagen exacta que tenía en pantalla, los
   * parámetros del pedido en ese instante, y el paquete armado con sus hashes.
   *
   * Viven aquí y no en la pantalla del cierre porque tienen que sobrevivir a
   * que alguien se mueva entre momentos, y porque el documento del pedido los
   * necesita. Se caen solos cuando el trazo se cae: ver `setFirma`. */
  consentimiento: Consentimiento | null;
  setConsentimiento: (v: Consentimiento | null) => void;
  paramsFirmados: ParamsDeFirma | null;
  setParamsFirmados: (v: ParamsDeFirma | null) => void;
  capturaFirmada: Captura | null;
  setCapturaFirmada: (v: Captura | null) => void;
  evidencia: EvidenciaArmada | null;
  setEvidencia: (v: EvidenciaArmada | null) => void;
  /** Por qué se cayó la última firma cuando la tiró un cambio al bordado, en
   *  lenguaje de mostrador. `null` si no se ha caído ninguna así. */
  avisoFirmaCaida: string | null;
  /* La huella del PDF que se llevó el cliente.
   *
   * Vive AQUÍ y no dentro del documento porque un documento no puede contener
   * su propio hash: calcularlo cambia los bytes que se están calculando. En la
   * portada va el del `pedido.json` adjunto; este es el del archivo entero, y
   * es con el que se coteja el PDF que alguien traiga de vuelta dentro de tres
   * años. Se guarda al generarlo, después de que existe. */
  pdfGenerado: { sha256: string; bytes: number; en: string } | null;
  setPdfGenerado: (v: { sha256: string; bytes: number; en: string } | null) => void;
  /** El folio que DIO EL SERVIDOR. Nunca uno de la tablet. */
  folio: string | null;
  /** El código PROVISIONAL del pedido mientras no hay folio («EV» + 15
   *  dígitos, `folioSugerido`). UNA sola fuente: es el que enseña el resumen
   *  del cierre y el que sella la evidencia de la firma (`useEvidenciaFirma`).
   *  No es el folio del ERP: ése lo da el servidor al levantar. */
  folioProvisional: string;
  /** Manda el pedido al servidor. Resuelve con el pedido levantado o con el
   *  error tipado; no lanza. Dos toques seguidos no mandan dos pedidos. */
  confirmar: () => Promise<{ ok: true; folio: string } | { ok: false; error: ErrorLevantar }>;
  /** Mientras el servidor contesta. */
  levantando: boolean;
  /** Por qué no se levantó el último intento, si no se levantó. */
  errorAlLevantar: ErrorLevantar | null;
  /** Lo que contestó el servidor: montos calculados allá, avisos y almacén. */
  levantado: PedidoLevantado | null;
  /** La llave con la que se levantó `levantado`: la misma sirve para mandarlo
   *  al NT (`enviarPedidoAlNT`), que lee el pedido GUARDADO por ella. */
  llaveLevantada: string | null;
  /** El pedido levantado se retomó del disco tras una recarga (o un deploy
   *  que obligó a recargar): `pedido-levantado.ts`. El comprobante lo dice. */
  recuperadoTrasRecarga: boolean;
  /** El pedido levantado NO quedó copiado en la tablet (sin cuota): una
   *  recarga antes del folio del punto de venta lo perdería. El comprobante
   *  lo avisa. */
  sinCopiaEnTablet: boolean;
  totales: Totales;
  agregarPartida: (p: Omit<Partida, "id" | "grupo" | "express">) => string;
  /** v45 · «Comprar otra vez»: agrega TODAS estas partidas de un jalón, con
   *  respaldo para «Deshacer», y tira la firma. Nunca marca `generado`. */
  agregarPartidas: (
    ps: Omit<Partida, "id" | "grupo" | "express">[],
    que: string,
    opciones?: { reemplazar?: boolean },
  ) => string[];
  /** «Repetir último pedido» (2026-11-12): la última copia de una compra del
   *  ERP en ESTE pedido. Vive aquí, no en la pantalla, para que sus avisos no
   *  se pierdan al abrir una prenda o cambiar de paso (hallazgo 68) y para no
   *  copiar dos veces el mismo folio (hallazgo 56). */
  copiaDeCompra: CopiaDeCompra | null;
  registrarCopia: (c: Omit<CopiaDeCompra, "avisosCerrados">) => void;
  cerrarAvisosDeCopia: () => void;
  /** Quita TODO lo que agregó la copia (y si reemplazó, regresa lo de antes). */
  deshacerCopia: () => void;
  eliminarPartida: (id: string) => void;
  /** «Vaciar carrito» (Diego, 2026-11-24): quita TODAS las partidas en un toque
   *  y deja respaldo para «Deshacer» (`deshacer`). Tira la firma. */
  vaciarPartidas: () => void;
  actualizarPartida: (id: string, p: Partial<Partida>) => void;
  actualizarRenglon: (id: string, sku: string, p: Partial<RenglonTalla>) => void;
  /** «Cortar manga» desde el cierre: lo mismo que «Recortar a corta» del paso
   *  2, en las tallas `skus` (`null` = todas). Solo prendas de manga larga. */
  cambiarMangaDeRenglon: (id: string, skus: readonly string[] | null, cortar: boolean) => void;
  setEleccion: (
    id: string,
    sku: string,
    posicion: string,
    p: Partial<Eleccion>,
    soloEsta?: boolean,
  ) => void;
  quitarPosicion: (id: string, sku: string, posicion: string, soloEsta?: boolean) => void;
  /** «Quitar este arte»: le aplica `parche` a TODA elección del pedido que
   *  lleve ese arte (`esEste`), en cualquier prenda, talla y posición. Las
   *  posiciones se quedan; el arte se va de todas. Tira la firma. */
  quitarArteDelPedido: (esEste: (e: Eleccion) => boolean, parche: Partial<Eleccion>) => void;
  /** LO QUE ES DEL LOGOTIPO (datos del alta, tela de muestra, solicitud
   *  cerrada) se escribe en TODOS sus usos: cada prenda, talla y GRUPO de
   *  piezas —también los apartados— y las digitalizaciones sueltas
   *  (`escribir-en-el-logotipo.ts`, 2026-12-09). No tira la firma por sí solo:
   *  la vigila `firmadoSobre`, igual que con `setEleccion`. */
  parcharLogotipo: (
    esEste: (e: Eleccion) => boolean,
    parcheDe: (e: Eleccion) => Partial<Eleccion> | null,
  ) => void;
  /** EL ARTE VIGENTE (2026-11-17, `arte-vigente.ts`): `anterior` ya es
   *  `parche.logoNombre` en todo el pedido. Toda elección sin generar con ese
   *  arte —la que existe y la que se cree DESPUÉS— lleva el nuevo. Tira la firma. */
  sustituirArteEnElPedido: (anterior: string, parche: ParcheDeArte) => void;
  /** Copia el juego de bordados de una talla al resto de la partida. */
  copiarBordadosA: (id: string, desdeSku: string, haciaSkus: string[]) => void;
  /** Marca si una partida lleva bordado. Desmarcar quita sus bordados. */
  marcarBordado: (id: string, lleva: boolean) => void;
  /** El bordado de `origenId` a todas las marcadas (o a todas las prendas),
   *  el mismo logotipo en las mismas posiciones en cualquier familia; todas
   *  heredan su «generado». `soloVacias` no pisa las que ya llevan bordado.
   *  Ver `bordado-para-todas.ts`. */
  aplicarBordadoATodas: (
    origenId: string,
    opciones?: { todasLasPrendas?: boolean; soloVacias?: boolean; respetarPropias?: boolean },
  ) => RepartoPorFamilia[];
  /** 2026-10-23 · Prender (`origenId` de la PERSONALIZACIÓN) o apagar (null)
   *  una personalización en UNA prenda de la hoja final. Tira la firma; las
   *  leyendas de esa prenda van a la campana. `personalizaciones-del-pedido.ts`. */
  aplicarPersonalizacion: (partidaId: string, origenId: string | null) => void;
  marcarGenerado: () => void;
  /** Lo mismo que `marcarGenerado`, pero SÓLO para una prenda (la ventana de
   *  la hoja final genera la prenda que tiene abierta, no todo el pedido). */
  marcarGeneradoPartida: (partidaId: string) => void;
  /** Guarda el estado antes de una escritura, para poder deshacerla. */
  respaldar: (que: string) => void;
  deshacer: () => void;
  respaldo: { partidas: Partida[]; que: string; en: number } | null;
  /** C38 «lo capturado no se pierde» (2026-12-21) · cómo va el borrador en el
   *  disco: "pendiente" = hay cambios esperando la pausa de 400 ms;
   *  "guardando" = escribiendo (imágenes en IndexedDB); "fallo" = no cupo.
   *  Vive en su PROPIO contexto (`useEstadoDeGuardado`): cada ráfaga de
   *  guardado repintaba a todo el que usa `usePedido`. */
  /** Escribe YA lo pendiente y resuelve cuando las imágenes quedaron en disco. */
  guardarAhora: () => Promise<void>;
  /** Lo que un estudio tiene A MEDIAS (recorte sin aplicar, medida escrita sin
   *  guardar), por clave. Va al borrador; `undefined` lo borra. Sólo valores
   *  chicos y serializables (nunca una imagen). */
  borradorDeEstudio: <T = unknown>(clave: string) => T | undefined;
  setBorradorDeEstudio: (clave: string, valor: unknown) => void;
  /** Las claves de lo que los estudios tienen a medias AHORA (para preguntar
   *  al salir). Función estable: no repinta. */
  clavesDeEstudio: () => string[];
  /** Combinaciones de hilo por logotipo (`combinaciones-de-hilo.ts`). */
  combinaciones: CombinacionesDelPedido;
  setCombinaciones: (c: CombinacionesDelPedido) => void;
  /** Pedido a medias que quedó guardado en esta tablet, si hay uno vigente. */
  borrador: Borrador | null;
  /** `false` si el borrador ya había caducado: no se retomó nada. */
  retomarBorrador: () => boolean;
  descartarBorrador: () => void;
  cambiarListaGlobal: (lista: string) => void;
  reiniciar: () => void;
  /** «Corregir pedido» (bitácora 4-dic-2026, CIE-02): el punto de venta NO
   *  registró el pedido levantado; se regresa a la captura con TODO intacto
   *  (cliente, partidas, bordados) y sin folio, para corregir y volver a levantar. */
  corregirPedidoLevantado: () => void;
  /** v44 P7 · AVISOS DADOS AL CLIENTE. Lo que la colaboradora confirmó con
   *  «Ya se lo dije al cliente» en el estudio: viaja a las observaciones del
   *  pedido (armar.ts), al resumen del cierre y al PDF. Se guarda en el
   *  borrador; un aviso se confirma una sola vez (por `id`). */
  avisosConfirmados: AvisoConfirmado[];
  confirmarAviso: (aviso: AvisoRegistrable) => void;
  /** Cronómetro de control (Diego, 2026-10-06): cuánto lleva capturándose el
   *  pedido. `inicio`/`fin` en ms; `fin` al levantar. Ver «CRONÓMETRO». */
  cronometro: Cronometro;
};

/** Cronómetro de control previo al lanzamiento. */
export type Cronometro = { inicio: number | null; fin: number | null };
const CRONOMETRO_VACIO: Cronometro = { inicio: null, fin: null };
const LLAVE_CRONOMETRO = "unitam:cronometro-del-pedido";

function leerCronometro(): Cronometro {
  try {
    const crudo = sessionStorage.getItem(LLAVE_CRONOMETRO);
    if (!crudo) return CRONOMETRO_VACIO;
    const c = JSON.parse(crudo) as Partial<Cronometro>;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
    return { inicio: num(c.inicio), fin: num(c.fin) };
  } catch {
    return CRONOMETRO_VACIO;
  }
}

function guardarCronometro(c: Cronometro): void {
  try {
    if (c.inicio === null) sessionStorage.removeItem(LLAVE_CRONOMETRO);
    else sessionStorage.setItem(LLAVE_CRONOMETRO, JSON.stringify(c));
  } catch {
    /* Sin almacenamiento el reloj corre igual; sólo no sobrevive a recargar. */
  }
}

const Contexto = createContext<Ctx | null>(null);

/* EL ESTADO DEL GUARDADO, FUERA DEL CONTEXTO DEL PEDIDO (C16, 2026-12-21).
 * Cambia tres veces por ráfaga (pendiente → guardando → guardado); como estado
 * del proveedor repintaba TODA pantalla que usa `usePedido`. Es un almacén
 * chico al que sólo se suscribe quien lo enseña (`GuardarCambios`). */
export type AlmacenDeGuardado = {
  leer: () => EstadoDeGuardado;
  poner: (e: EstadoDeGuardado) => void;
  oir: (f: () => void) => () => void;
  /** Cuándo quedó escrito el último guardado (`null` = todavía ninguno). */
  leerEn: () => number | null;
};
export function crearAlmacenDeGuardado(): AlmacenDeGuardado {
  let estado: EstadoDeGuardado = "guardado";
  let en: number | null = null;
  const oyentes = new Set<() => void>();
  return {
    leer: () => estado,
    leerEn: () => en,
    poner: (e) => {
      if (e === estado) return;
      if (e === "guardado" && estado === "guardando") en = Date.now();
      estado = e;
      for (const o of oyentes) o();
    },
    oir: (f) => {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
  };
}
const ContextoDeGuardado = createContext<AlmacenDeGuardado | null>(null);
/** Cómo va el borrador en el disco. Sólo repinta a quien lo llama. */
export function useEstadoDeGuardado(): EstadoDeGuardado {
  const a = useContext(ContextoDeGuardado);
  if (!a) throw new Error("useEstadoDeGuardado debe usarse dentro de <PedidoProvider>");
  return useSyncExternalStore(a.oir, a.leer, a.leer);
}
/** Cuándo quedó escrito el último guardado del borrador (`null` = ninguno). */
export function useUltimoGuardado(): number | null {
  const a = useContext(ContextoDeGuardado);
  if (!a) throw new Error("useUltimoGuardado debe usarse dentro de <PedidoProvider>");
  return useSyncExternalStore(a.oir, a.leerEn, a.leerEn);
}

let contador = 0;
const nuevoId = (pre: string) => `${pre}${++contador}${Date.now().toString(36).slice(-4)}`;

const ENCABEZADO_INICIAL: Encabezado = {
  cliente: "",
  clienteClave: "",
  rfc: "",
  correo: "",
  telefono: "",
  ordenCompra: "",
  agente: agenteDeLaSesion(),
  sucursal: "PRUEBAS",
  lista: "MENUDEO",
  condicionPago: "CONTADO",
  tipoDocumento: "BO",
  montoApartado: 0,
  registrado: false,
  regimenFiscal: "",
  usoCfdi: "",
  tipoPersona: "",
};

const OPCIONES_INICIALES: Opciones = {
  surtirParcial: true,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};

const ENTREGA_INICIAL: Entrega = {
  tipo: "TIENDA",
  calle: "",
  numExt: "",
  numInt: "",
  colonia: "",
  codigoPostal: "",
  municipio: "",
  estado: "",
  atencionA: "",
  telefono: "",
  calle2: "",
  celular: "",
  paqueteria: "TIENDA",
  fechaEntrega: "",
  fechaAceptada: false,
};

export type EstadoDeGuardado = "guardado" | "pendiente" | "guardando" | "fallo";

/** Cuánto se espera sin cambios antes de guardar el borrador. */
const ESPERA_DEL_BORRADOR_MS = 400;

export function PedidoProvider({ children }: { children: ReactNode }) {
  /* El borrador se lee una sola vez, al montar. No se restaura solo: se ofrece
   * (la pantalla pregunta si se retoma), porque el cliente que está enfrente
   * puede no ser el mismo de hace una hora. */
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  /* v50 · Las imágenes del borrador viven en IndexedDB (asíncrono). Hasta
   * leerlo completo NO se guarda nada: el pedido vacío del primer render
   * pisaba en disco el borrador que se estaba por ofrecer. */
  const [borradorLeido, setBorradorLeido] = useState(false);
  useEffect(() => {
    let vivo = true;
    void leerBorradorCompleto()
      .catch(() => leerBorrador())
      .then((b) => {
        if (!vivo) return;
        setBorrador(b);
        setBorradorLeido(true);
      });
    return () => {
      vivo = false;
    };
  }, []);

  /* LA SUCURSAL Y QUIÉN ATIENDE SON DE LA TABLET (localStorage), y por eso se
   * leen AL MONTAR, no en el render: el servidor no tiene ese almacenamiento y
   * el pie (`AtencionEnElPie`) pintaba «sin capturar» en el HTML y «Atiende
   * PRUEBAS» en el cliente → React #418 (hidratación que no coincide). */
  const [encabezado, setEnc] = useState<Encabezado>(ENCABEZADO_INICIAL);
  useEffect(() => {
    setEnc((e) => ({
      ...e,
      sucursal: leerSucursal(e.sucursal),
      agente: agenteDeLaSesion(),
      ...sucursalDeLaSesion(),
    }));
  }, []);
  const [opciones, setOpciones] = useState<Opciones>(OPCIONES_INICIALES);
  const [partidas, setPartidas] = useState<Partida[]>([]);
  const [digitalizaciones, setDigitalizaciones] = useState<DigitalizacionSuelta[]>([]);
  const [avisosConfirmados, setAvisosConfirmados] = useState<AvisoConfirmado[]>([]);
  /* C38 · lo que los estudios tienen a medias, y las combinaciones de hilo. */
  const [estudios, setEstudios] = useState<Record<string, unknown>>({});
  const [combinaciones, setCombinaciones] = useState<CombinacionesDelPedido>({});
  const [almacenDeGuardado] = useState(crearAlmacenDeGuardado);
  const setEstadoDeGuardado = almacenDeGuardado.poner;
  const estudiosVivos = useRef(estudios);
  estudiosVivos.current = estudios;
  const borradorDeEstudio = useCallback(
    <T,>(clave: string): T | undefined => estudiosVivos.current[clave] as T | undefined,
    [],
  );
  const clavesDeEstudio = useCallback(() => Object.keys(estudiosVivos.current), []);
  const setBorradorDeEstudio = useCallback((clave: string, valor: unknown) => {
    setEstudios((e) => {
      if (valor === undefined) {
        if (!(clave in e)) return e;
        const { [clave]: _fuera, ...resto } = e;
        return resto;
      }
      return JSON.stringify(e[clave]) === JSON.stringify(valor) ? e : { ...e, [clave]: valor };
    });
  }, []);
  const [entrega, setEnt] = useState<Entrega>(ENTREGA_INICIAL);
  const [observaciones, setObservaciones] = useState(OBSERVACIONES_DEFAULT);
  const [firma, setFirma] = useState<string | null>(null);
  const [consentimiento, setConsentimiento] = useState<Consentimiento | null>(null);
  const [paramsFirmados, setParamsFirmados] = useState<ParamsDeFirma | null>(null);
  const [capturaFirmada, setCapturaFirmada] = useState<Captura | null>(null);
  const [evidencia, setEvidencia] = useState<EvidenciaArmada | null>(null);
  const [pdfGenerado, setPdfGenerado] = useState<{
    sha256: string;
    bytes: number;
    en: string;
  } | null>(null);
  /* Quitar el trazo tira TODA su evidencia con él.
   *
   * Hay una docena de sitios que hacen `setFirma(null)` cuando algo del pedido
   * cambia —cantidades, express, lista de precios, bordados—, y cada uno tiene
   * razón: lo que el cliente aprobó dejó de existir. Si la evidencia
   * sobreviviera a esa limpieza, quedaría un paquete de hashes describiendo un
   * pedido que ya no es, listo para amarrarse al siguiente trazo. Eso es peor
   * que no tener evidencia, porque parece buena.
   *
   * Se vigila el trazo desde aquí en vez de envolver `setFirma`: envolverlo
   * obliga a declararlo como dependencia en los siete `useCallback` que ya lo
   * usan, y ese ruido acaba silenciándose con un comentario. El consentimiento
   * NO se cae —lo aceptado se aceptó— pero queda con su hora. */
  useEffect(() => {
    if (firma !== null) return;
    setParamsFirmados(null);
    setCapturaFirmada(null);
    setEvidencia(null);
  }, [firma]);
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [folio, setFolio] = useState<string | null>(null);
  const [folioProvisional, setFolioProvisional] = useState(() => folioSugerido("EV"));
  /* UN SOLO PRECIO: EL QUE COBRA EL SERVIDOR (auditoría 2026-11-12). Las
   * ediciones del carrito y del cierre cotizan con la copia; aquí se vuelve a
   * cotizar todo el pedido con el precio vivo de IV00108 en cuanto llega y
   * tras cada edición (la misma tabla que Paso 2 y que el cobro). Si el precio cambia ya firmado, la
   * huella del cobro tira la firma con su aviso y se firma con el precio
   * bueno. Con folio ya no se toca: lo levantado es lo que se cobró. */
  const paresDelPedido = useMemo(() => paresDePrecio(partidas), [partidas]);
  const preciosVivos = usePreciosVivosDelPedido(paresDelPedido);
  useEffect(() => {
    if (!preciosVivos || folio !== null) return;
    const { partidas: nuevas, cambiados } = conPreciosVivos(partidas, preciosVivos);
    if (cambiados === 0) return;
    setPartidas(nuevas);
    notificar({
      tipo: "restriccion",
      texto: `Se actualizó el precio de ${cambiados} ${cambiados === 1 ? "talla" : "tallas"} con la lista vigente del sistema.`,
    });
  }, [preciosVivos, folio, partidas]);

  /* Respaldo de una sola jugada. Es lo que hace reversible cada edición que
   * RENO hace por voz: se guarda el estado ANTES de escribir y "Deshacer" lo
   * regresa sin pasar por el asistente. Uno solo, a propósito: un historial
   * largo invita a deshacer a ciegas; lo que se necesita es poder desandar el
   * cambio que se acaba de oír. */
  const [respaldo, setRespaldo] = useState<{
    partidas: Partida[];
    que: string;
    en: number;
    /* 2026-12-21 · la foto es del PEDIDO entero: «Deshacer» regresa también
     * las digitalizaciones sueltas y las combinaciones de hilo. */
    digitalizaciones?: DigitalizacionSuelta[];
    combinaciones?: CombinacionesDelPedido;
  } | null>(null);

  /* CAMBIAR LA LISTA VUELVE A COTIZAR LO YA CAPTURADO. El encabezado
   * (Paso1Cliente, BloqueCliente) cambia la lista con `setEncabezado({lista})`,
   * y hasta hoy eso solo cambiaba la etiqueta: las partidas seguían con el
   * precio de la lista anterior, y el total firmado era de otra lista. Existía
   * `cambiarListaGlobal`, que sí recotizaba, y no la llamaba nadie. Ahora el
   * setter del encabezado es el único camino y recotiza él (`conLista`, la
   * misma cuenta que usa el servidor). La firma se cae sola: la huella del
   * cobro incluye la lista y los precios. */
  const listaActual = useRef(ENCABEZADO_INICIAL.lista);
  const setEncabezado = useCallback((p: Partial<Encabezado>) => {
    if (p.lista !== undefined && p.lista !== listaActual.current) {
      const lista = p.lista;
      listaActual.current = lista;
      setPartidas((ps) => conLista(ps, lista));
    }
    setEnc((e) => {
      if (p.sucursal && p.sucursal !== e.sucursal) guardarSucursal(p.sucursal);
      /* Quién atiende es SIEMPRE AGENTE_FIJO (DEFINIDO-POR-DIEGO): no se cambia. */
      return { ...e, ...p, agente: agenteDeLaSesion(), ...sucursalDeLaSesion() };
    });
  }, []);

  /* Retomar un borrador o reiniciar escriben el encabezado sin pasar por el
   * setter: la lista vigente se relee de ahí. */
  useEffect(() => {
    listaActual.current = encabezado.lista;
  }, [encabezado.lista]);

  const setEntrega = useCallback((p: Partial<Entrega>) => setEnt((e) => ({ ...e, ...p })), []);
  const toggle = useCallback((k: keyof Opciones) => setOpciones((o) => ({ ...o, [k]: !o[k] })), []);

  const agregarPartida = useCallback((p: Omit<Partida, "id" | "grupo" | "express">) => {
    const id = nuevoId("par");
    setPartidas((ps) => [...ps, { ...p, id, grupo: id, express: false }]);
    return id;
  }, []);

  const agregarPartidas = useCallback(
    (
      nuevas: Omit<Partida, "id" | "grupo" | "express">[],
      que: string,
      opciones?: { reemplazar?: boolean },
    ) => {
      if (nuevas.length === 0) return [];
      setRespaldo({ partidas, que, en: Date.now() });
      const conId = nuevas.map((p) => {
        const id = nuevoId("par");
        return { ...p, id, grupo: id, express: false };
      });
      setPartidas((ps) => (opciones?.reemplazar ? conId : [...ps, ...conId]));
      setFirma(null);
      return conId.map((p) => p.id);
    },
    [partidas],
  );

  const [copiaDeCompra, setCopiaDeCompra] = useState<CopiaDeCompra | null>(null);
  const registrarCopia = useCallback(
    (c: Omit<CopiaDeCompra, "avisosCerrados">) => setCopiaDeCompra({ ...c, avisosCerrados: false }),
    [],
  );
  const cerrarAvisosDeCopia = useCallback(
    () => setCopiaDeCompra((c) => (c ? { ...c, avisosCerrados: true } : c)),
    [],
  );
  const deshacerLaCopia = useCallback(() => {
    if (!copiaDeCompra) return;
    setPartidas((ps) => deshacerCopia(ps, copiaDeCompra));
    const obs = copiaDeCompra.observaciones;
    if (obs) setObservaciones((o) => (o === obs.puestas ? obs.antes : o));
    setFirma(null);
    setRespaldo(null);
    setCopiaDeCompra(null);
  }, [copiaDeCompra]);

  /* Quién = quien atiende la tablet (`unitam:agente`, o el agente del
   * encabezado) · sucursal; cuándo = el momento del toque. */
  const confirmarAviso = useCallback(
    (aviso: AvisoRegistrable) => {
      const agente = leerAgente().trim() || encabezado.agente;
      const quien = [agente, encabezado.sucursal].filter(Boolean).join(" · ") || "Mostrador";
      setAvisosConfirmados((as) =>
        as.some((a) => a.aviso.id === aviso.id)
          ? as
          : [
              ...as,
              {
                aviso,
                confirmacion: { avisoId: aviso.id, quien, cuando: new Date().toISOString() },
              },
            ],
      );
    },
    [encabezado.agente, encabezado.sucursal],
  );

  const agregarDigitalizacion = useCallback((d: Omit<DigitalizacionSuelta, "id">) => {
    const id = nuevoId("dig");
    setDigitalizaciones((ds) => [...ds, { ...d, id }]);
    return id;
  }, []);
  const partidasDelArte = useMemo(
    () => [...partidas, ...partidasDelArteDeSueltas(digitalizaciones)],
    [partidas, digitalizaciones],
  );
  const actualizarDigitalizacion = useCallback(
    (id: string, parche: Partial<Omit<DigitalizacionSuelta, "id">>) =>
      setDigitalizaciones((ds) => ds.map((d) => (d.id === id ? { ...d, ...parche } : d))),
    [],
  );
  const quitarDigitalizacion = useCallback(
    (id: string) => setDigitalizaciones((ds) => ds.filter((d) => d.id !== id)),
    [],
  );

  const eliminarPartida = useCallback((id: string) => {
    setPartidas((ps) => ps.filter((p) => p.id !== id));
  }, []);

  const vaciarPartidas = useCallback(() => {
    setPartidas((ps) => {
      if (ps.length) setRespaldo({ partidas: ps, que: "Vaciar pedido", en: Date.now() });
      return [];
    });
    setFirma(null);
  }, []);

  const actualizarPartida = useCallback((id: string, parche: Partial<Partida>) => {
    setPartidas((ps) => ps.map((p) => (p.id === id ? { ...p, ...parche } : p)));
    if ("express" in parche) setFirma(null);
  }, []);

  const actualizarRenglon = useCallback(
    (id: string, sku: string, parche: Partial<RenglonTalla>) => {
      setPartidas((ps) =>
        ps.map((p) => {
          if (p.id !== id) return p;
          /* UNA TALLA QUE REVIVE (de 0 a más piezas) toma el bordado vigente de
           * una hermana viva: mientras estuvo en 0 no recibió los cambios, y
           * si no, regresaba con el logotipo o el tamaño viejo (auditoría
           * 2026-11). Nunca se marca `generado` de más: se copia tal cual. */
          const viva = p.renglones.find((x) => x.sku !== sku && x.cantidad > 0);
          return {
            ...p,
            renglones: p.renglones.map((r) => {
              if (r.sku !== sku) return r;
              const revive =
                r.cantidad === 0 &&
                (parche.cantidad ?? 0) > 0 &&
                parche.elecciones === undefined &&
                viva !== undefined &&
                /* Con grupos de piezas cada talla lleva lo suyo: no se copia. */
                reviveConCopia(p, r);
              return {
                ...r,
                ...(revive ? { elecciones: structuredClone(viva.elecciones) } : {}),
                ...parche,
                ...(parche.cantidad != null
                  ? { cantidad: Math.max(0, Math.min(999, parche.cantidad)) }
                  : {}),
              };
            }),
          };
        }),
      );
    },
    [],
  );

  /* El recorte mueve dinero: la firma la tira la huella del cobro (abajo). */
  const cambiarMangaDeRenglon = useCallback(
    (id: string, skus: readonly string[] | null, cortar: boolean) => {
      setPartidas((ps) => ps.map((p) => (p.id === id ? conCorteDeManga(p, skus, cortar) : p)));
    },
    [],
  );

  /** Cambiar logo, tamaño, texto, técnica o modo invalida la vista previa de
   * ESA posición y tira la firma: una firma aprueba un diseño concreto. */
  /** Por omisión el bordado va en TODAS las tallas de la partida: es lo que
   * pide el 90 % de los pedidos. `soloEsta` abre el caso especial de una
   * talla con su propio juego de logotipos. */
  /* QUÉ INVALIDA YA NO LO DICE QUÉ CLAVES TRAE EL PARCHE, sino si cambió lo
   * que el cliente vio: `cambioLoQueSeVio` compara los textos que entran a
   * `sha256Posicion` y `sha256Params`. Antes, el ajuste escribía medida, aro y
   * posición dentro de `arte` —que no estaba en la lista— y la firma
   * sobrevivía; y volver a elegir el MISMO logotipo la tiraba. La firma no se
   * tira aquí: la vigila `firmadoSobre`, más abajo. */
  const setEleccion = useCallback(
    (id: string, sku: string, posicion: string, parche: Partial<Eleccion>, soloEsta = false) => {
      /* Una digitalización del catálogo (2026-11-05): lo que el cierre captura
       * para su alta (descripción, tela de muestra…) se guarda en la suelta. */
      if (id.startsWith(ID_DEL_ARTE_DE_SUELTA)) {
        const sid = id.slice(ID_DEL_ARTE_DE_SUELTA.length);
        setDigitalizaciones((ds) =>
          ds.map((d) =>
            d.id === sid && d.eleccion ? { ...d, eleccion: { ...d.eleccion, ...parche } } : d,
          ),
        );
        return;
      }
      setPartidas((ps) =>
        ps.map((p) => {
          if (p.id !== id) return p;
          return {
            ...p,
            renglones: p.renglones.map((r) => {
              if (soloEsta && r.sku !== sku) return r;
              /* Grupos de piezas (2026-12-09). Sólo frena el reparto «a todas
               * las tallas»: con `soloEsta` quien llama ya nombró la talla (el
               * cierre guarda así los datos del alta en cada talla) y el
               * candado se los comía en silencio. */
              if (!soloEsta && fueraDelGrupoEnEdicion(p, r)) return r;
              /* Un renglón en 0 NO recibe el cambio: el estudio y las pruebas
               * leen la primera talla con bordado, y una talla en 0 (con otro
               * tope de tamaño) se colaba ahí. Cuando «+» la revive, toma el
               * bordado de una hermana viva (`actualizarRenglon`). */
              if (r.cantidad === 0) return r;
              const base = soloEsta || r.sku === sku ? r.elecciones[posicion] : undefined;
              const espejo = p.renglones.find((x) => x.sku === sku)?.elecciones[posicion];
              const previa = base ?? espejo ?? r.elecciones[posicion] ?? eleccionInicialDe(p);
              /* v40: anota con qué técnica y tamaño se eligió una clave del
               * catálogo (la referencia del cobro por cambio de técnica). */
              /* 2026-10-23 · cambiar tamaño o hilos de un logotipo existente
               * lo vuelve una nueva recodificación (y deshacerlo, la quita). */
              /* COMBINACIONES DE HILO (comentario 8, 2026-12-21): una talla
               * que lleva OTRA combinación del mismo logotipo conserva su
               * combinación y sus hilos; el resto del cambio sí le llega. Sin
               * combinaciones esto nunca se cumple. */
              const suya = r.elecciones[posicion];
              const conserva =
                suya !== undefined &&
                suya !== previa &&
                llaveDelLogo(suya) === llaveDelLogo(previa) &&
                !mismaCombinacion(suya, previa);
              const puesta: Eleccion = { ...previa, ...parche };
              if (conserva) {
                delete puesta.combinacionId;
                delete puesta.mapaHilos;
                if (suya.combinacionId) puesta.combinacionId = suya.combinacionId;
                if (suya.mapaHilos) puesta.mapaHilos = suya.mapaHilos;
              }
              const siguiente: Eleccion = conRecodificacionPorCambio(
                conOrigenDeLaClave(previa, puesta),
                tecnicaDeDigitalizacion((parche.tipo ?? previa.tipo) || "").sku === "LG013A",
              );
              if (cambioLoQueSeVio(r.elecciones[posicion], siguiente, posicion))
                siguiente.generado = false;
              const escrito = { ...r, elecciones: { ...r.elecciones, [posicion]: siguiente } };
              /* LOS HILOS DE UN LOGOTIPO DEL CATÁLOGO SON DEL LOGOTIPO, NO DEL
               * GRUPO (auditoría del 2026-12-15). «Cambiar hilos» desde el
               * carrito escribe por aquí y sólo tocaba el grupo activo: el
               * apartado con el MISMO logotipo en esa posición se quedaba con
               * los hilos viejos y sin su recodificación (dos previas distintas
               * en la hoja firmada). «Editar esta prenda» ya lo hacía así
               * (`HilosDeLaPrenda`, `conTodosLosJuegos`). */
              const mapa = parche.mapaHilos;
              if (!mapa || siguiente.arteDelCliente || !siguiente.logo || !r.grupos?.length)
                return escrito;
              return {
                ...escrito,
                grupos: r.grupos.map((g) => {
                  const x = g.elecciones[posicion];
                  /* …y de la MISMA combinación (comentario 8, 2026-12-21). */
                  if (!x || x.arteDelCliente || x.logo !== siguiente.logo) return g;
                  if (!mismaCombinacion(x, siguiente)) return g;
                  const conMapa = conRecodificacionPorCambio(
                    { ...x, mapaHilos: mapa },
                    tecnicaDeDigitalizacion(x.tipo || "").sku === "LG013A",
                  );
                  if (cambioLoQueSeVio(x, conMapa, posicion)) conMapa.generado = false;
                  return { ...g, elecciones: { ...g.elecciones, [posicion]: conMapa } };
                }),
              };
            }),
          };
        }),
      );
    },
    [],
  );

  const quitarPosicion = useCallback(
    (id: string, sku: string, posicion: string, soloEsta = false) => {
      setPartidas((ps) =>
        ps.map((p) =>
          p.id === id
            ? {
                ...p,
                renglones: p.renglones.map((r) => {
                  if (soloEsta && r.sku !== sku) return r;
                  /* Grupos de piezas (2026-12-09). Igual que en `setEleccion`:
                   * el candado sólo frena el reparto «a todas las tallas». Con
                   * `soloEsta` quien llama ya nombró la talla, y el candado se
                   * comía el quitar en silencio (y aun así tiraba la firma). */
                  if (!soloEsta && fueraDelGrupoEnEdicion(p, r)) return r;
                  if (!(posicion in r.elecciones)) return r;
                  const copia = { ...r.elecciones };
                  delete copia[posicion];
                  return { ...r, elecciones: copia };
                }),
              }
            : p,
        ),
      );
      setFirma(null);
    },
    [],
  );

  /* QUITAR ESTE ARTE, DE TODO EL PEDIDO. Antes se quitaba solo de la posición
   * abierta: con el mismo logotipo en otras posiciones, o copiado a otras
   * prendas con «Aplicar a todas», el arte seguía ahí y «Pagar» lo volvía a
   * repartir a la prenda vaciada. Se veía como un botón que no hacía nada. */
  const quitarArteDelPedido = useCallback(
    (esEste: (e: Eleccion) => boolean, parche: Partial<Eleccion>) => {
      setPartidas((ps) =>
        ps.map((p) => {
          let toco = false;
          /* Con grupos de piezas (2026-12-09) el arte se quita de TODOS los
           * juegos de la talla, no sólo del grupo que se está editando. */
          const renglones = p.renglones.map((r) =>
            conTodosLosJuegos(r, (juego) => {
              if (!Object.values(juego).some(esEste)) return juego;
              toco = true;
              return Object.fromEntries(
                Object.entries(juego).map(([k, e]) => [k, esEste(e) ? { ...e, ...parche } : e]),
              );
            }),
          );
          return toco ? { ...p, renglones } : p;
        }),
      );
      setFirma(null);
    },
    [],
  );
  const parcharLogotipo = useCallback(
    (esEste: (e: Eleccion) => boolean, parcheDe: (e: Eleccion) => Partial<Eleccion> | null) => {
      /* El mismo remate que `setEleccion`: recodificación por cambio y
       * `generado` abajo si cambió lo que el cliente vio. */
      setPartidas((ps) =>
        conParcheEnElLogotipo(ps, esEste, parcheDe, (previa, puesta, posicion) => {
          const siguiente: Eleccion = conRecodificacionPorCambio(
            conOrigenDeLaClave(previa, puesta),
            tecnicaDeDigitalizacion(puesta.tipo || "").sku === "LG013A",
          );
          if (cambioLoQueSeVio(previa, siguiente, posicion)) siguiente.generado = false;
          return siguiente;
        }),
      );
      setDigitalizaciones((ds) => {
        let toco = false;
        const nuevas = ds.map((d) => {
          if (!d.eleccion || !esEste(d.eleccion)) return d;
          const parche = parcheDe(d.eleccion);
          if (!parche) return d;
          toco = true;
          return { ...d, eleccion: { ...d.eleccion, ...parche } };
        });
        return toco ? nuevas : ds;
      });
    },
    [],
  );
  /* EL ARTE VIGENTE (2026-11-17): la sustitución es una regla, no un evento.
   * Tras cualquier cambio de partidas, una elección que todavía lleve un arte
   * ya sustituido (creada después, copiada de un render viejo, un borrador) se
   * pone al día. Sin esto, el arte del pedido dependía del reloj (v77). */
  const sustituciones = useRef<Sustituciones>(new Map());
  const sustituirArteEnElPedido = useCallback((anterior: string, parche: ParcheDeArte) => {
    registrarSustitucion(sustituciones.current, anterior, parche);
    setPartidas((ps) => conArteVigente(ps, sustituciones.current));
    setFirma(null);
  }, []);
  useEffect(() => {
    if (conArteVigente(partidas, sustituciones.current) === partidas) return;
    setPartidas((ps) => conArteVigente(ps, sustituciones.current));
    setFirma(null);
  }, [partidas]);

  const copiarBordadosA = useCallback((id: string, desdeSku: string, haciaSkus: string[]) => {
    /* C47: lo que la copia encime se dice (campana con «Ir a arreglarlo») y el
     * cierre no deja levantar; nunca en silencio. */
    const antes = partidasRef.current;
    const nuevas = ((ps: Partida[]) =>
      ps.map((p) => {
        if (p.id !== id) return p;
        const origen = p.renglones.find((r) => r.sku === desdeSku);
        if (!origen) return p;
        const copia = Object.fromEntries(
          Object.entries(origen.elecciones).map(([k, v]) => [k, { ...v, generado: false }]),
        );
        return {
          ...p,
          renglones: p.renglones.map((r) =>
            haciaSkus.includes(r.sku) ? { ...r, elecciones: { ...copia } } : r,
          ),
        };
      }))(antes);
    partidasRef.current = nuevas;
    setPartidas(nuevas);
    setFirma(null);
    avisarEncimados(antes, nuevas);
  }, []);

  const marcarBordado = useCallback((id: string, lleva: boolean) => {
    setPartidas((ps) => ps.map((p) => (p.id === id ? marcarBordadoEn(p, lleva) : p)));
    /* Quitar un bordado cambia lo que se firmó; marcar sin bordado no. */
    if (!lleva) setFirma(null);
  }, []);

  /* Se calcula sobre la foto actual de `partidas` para poder devolver el
   * reparto a la pantalla; la escritura es una sola. */
  const partidasRef = useRef<Partida[]>([]);
  useEffect(() => {
    partidasRef.current = partidas;
  }, [partidas]);
  const aplicarBordadoATodas = useCallback(
    (
      origenId: string,
      opciones?: { todasLasPrendas?: boolean; soloVacias?: boolean; respetarPropias?: boolean },
    ) => {
      /* «A todas las familias»: primero se marcan TODAS las prendas del pedido,
       * y luego el reparto por familia pone el mismo logotipo en las mismas
       * posiciones. Todas heredan el «generado» si el origen ya se generó. La firma se tira SIEMPRE: se
       * vuelve a poner sobre las huellas de todo el pedido, heredadas
       * incluidas (ver `bordado-para-todas.ts`). */
      const base = opciones?.todasLasPrendas
        ? partidasRef.current.map((p) => marcarBordadoEn(p, true))
        : partidasRef.current;
      const { partidas: nuevas, reparto } = replicarBordado(base, origenId, {
        soloVacias: opciones?.soloVacias ?? false,
        respetarPropias: opciones?.respetarPropias ?? false,
      });
      if (reparto.length > 0) {
        setPartidas(nuevas);
        setFirma(null);
        avisarEncimados(base, nuevas);
      }
      /* Lo que «aplicar a todas» no pudo poner o ajustó solo, a la campana
       * (Diego, 2026-10-23; `lib/notificaciones.ts`). */
      for (const r of reparto) {
        for (const x of r.revisar ?? []) {
          const prenda = base.find((p) => p.id === x.partidaId)?.descripcion ?? "una prenda";
          notificar({
            tipo: "restriccion",
            texto: `No se aplicó en ${prenda}: ${x.motivo}`,
            destino: {
              pantalla: "estudio",
              partidaId: x.partidaId,
              control: "subpasos-del-estudio",
            },
          });
        }
        if (r.ajustes)
          notificar({
            tipo: "restriccion",
            texto: `Ajusté ${r.ajustes} ${r.ajustes === 1 ? "posición" : "posiciones"} para que quepa en ${r.familia.nombre}.`,
          });
      }
      /* Las mismas leyendas rojas de la ficha de cada prenda, a la campana. */
      for (const r of restriccionesPorPrenda(nuevas))
        for (const l of r.leyendas)
          notificar({
            tipo: "restriccion",
            texto: `${r.descripcion}: ${l.replace(/^En esta prenda /, "")}`,
          });
      return reparto;
    },
    [],
  );

  const aplicarPersonalizacion = useCallback((partidaId: string, origenId: string | null) => {
    const antes = partidasRef.current;
    const nuevas = aplicarPersonalizacionEn(antes, partidaId, origenId);
    partidasRef.current = nuevas;
    setPartidas(nuevas);
    avisarEncimados(antes, nuevas);
    /* Cambia el bordado de la prenda: lo firmado ya no es lo que se va a bordar. */
    setFirma(null);
    for (const r of restriccionesPorPrenda(nuevas.filter((p) => p.id === partidaId)))
      for (const l of r.leyendas)
        notificar({
          tipo: "restriccion",
          texto: `${r.descripcion}: ${l.replace(/^En esta prenda /, "")}`,
        });
  }, []);

  /** «Generar mi bordado»: produce la vista previa que el cliente ve ANTES de
   * firmar. Es un paso propio y no se fusiona con confirmar. */
  const marcarGeneradoDe = useCallback((soloId: string | null) => {
    setPartidas((ps) =>
      ps.map((p) =>
        soloId !== null && p.id !== soloId
          ? p
          : {
              ...p,
              /* Todos los grupos de piezas de la talla, no sólo el activo. */
              renglones: p.renglones.map((r) =>
                conTodosLosJuegos(r, (juego) =>
                  Object.fromEntries(
                    Object.entries(juego).map(([k, v]) => [k, { ...v, generado: true }]),
                  ),
                ),
              ),
            },
      ),
    );
  }, []);
  const marcarGenerado = useCallback(() => marcarGeneradoDe(null), [marcarGeneradoDe]);
  const marcarGeneradoPartida = useCallback(
    (id: string) => marcarGeneradoDe(id),
    [marcarGeneradoDe],
  );

  /* Se conserva por quien la importe; es el mismo camino que el encabezado. */
  const cambiarListaGlobal = useCallback(
    (lista: string) => setEncabezado({ lista }),
    [setEncabezado],
  );

  /* LA FIRMA SE AMARRA A LO QUE HABÍA CUANDO SE PUSO. En cuanto aparece el
   * trazo se guardan las huellas de cada bordado; si después cambia la huella
   * de la previsualización o la de los parámetros de cualquiera, la firma se
   * cae y el "generado" de esos bordados también: hay que volver a generar,
   * firmar y confirmar. Sin cambio real no se cae nada.
   *
   * EN UN EFECTO DE MAQUETACIÓN, NO DURANTE EL RENDER. Esto se hacía con
   * `setState` en pleno render; `useLayoutEffect` corre después de montar el
   * cambio y ANTES de pintar, así que se conserva lo que importaba —una firma
   * vencida nunca se ve como válida— sin escribir estado a media pasada de
   * render (que en modo concurrente se puede repetir o descartar). */
  const huellasAhora = useMemo(
    () => ({ ...huellasDelPedido(partidas), ...huellasDeSueltas(digitalizaciones) }),
    [partidas, digitalizaciones],
  );
  const [firmadoSobre, setFirmadoSobre] = useState<HuellasDelPedido | null>(null);
  const [avisoFirmaCaida, setAvisoFirmaCaida] = useState<string | null>(null);
  useLayoutEffect(() => {
    /* Solo se escribe cuando cambia. Un `setState(null)` sobre un null ya
     * puesto, en un efecto de maquetación, cuenta como actualización anidada:
     * sumado a cualquier re-render seguido, React llegaba al tope de 50 y
     * tiraba la pantalla entera («La pantalla no cargó», React #185). */
    if (firma === null) {
      if (firmadoSobre !== null) setFirmadoSobre(null);
      return;
    }
    if (firmadoSobre === null) {
      setFirmadoSobre(huellasAhora);
      setAvisoFirmaCaida(null);
      return;
    }
    if (firmadoSobre === huellasAhora) return;
    const r = revisarLoFirmado(firmadoSobre, huellasAhora);
    if (r.invalida) {
      const cambiadas = new Set(r.llaves);
      setFirma(null);
      setFirmadoSobre(null);
      setAvisoFirmaCaida(r.aviso);
      setPartidas((ps) => desgenerar(ps, cambiadas));
    } else {
      setFirmadoSobre(huellasAhora);
    }
  }, [firma, firmadoSobre, huellasAhora]);

  const totales = useMemo(
    () => calcularTotales(partidas, opciones, encabezado.sucursal, digitalizaciones),
    [partidas, opciones, encabezado.sucursal, digitalizaciones],
  );

  /* Y SE AMARRA AL DINERO QUE SE FIRMÓ. `actualizarRenglon`,
   * `cambiarListaGlobal` y `toggle` no tiraban la firma: cambiaban cantidades,
   * lista o total y el trazo seguía aprobando el desglose anterior. En vez de
   * sembrar `setFirma(null)` en cada uno, se vigila el resultado —igual que
   * las huellas del bordado, en un efecto de maquetación—: si la huella del
   * cobro ya no es la de cuando se firmó, la firma se cae y el aviso dice por
   * qué. Los bordados no se desgeneran: su diseño no cambió.
   *
   * CUBRE LOS CINCO CAMINOS DE LA AUDITORÍA §2.4 (2026-09-21): `toggle` (una
   * opción que mueve el total, como cobrar la cinta), `actualizarRenglon`
   * (cantidad o precio), `eliminarPartida` y `agregarPartida` (cambian los
   * renglones con piezas) y el cambio de lista (lista + precios). Lo prueba
   * `evals/datos/reglas-levantar-pedido.ts`. Un toggle que NO mueve dinero
   * (mostrar el IVA aparte) no la tira, y está bien: el cliente firmó lo
   * mismo. */
  const cobroAhora = useMemo(
    () => huellaDelCobro(partidas, encabezado.lista, totales.total, digitalizaciones),
    [partidas, encabezado.lista, totales.total, digitalizaciones],
  );
  const [cobroFirmado, setCobroFirmado] = useState<string | null>(null);
  useLayoutEffect(() => {
    if (firma === null) {
      if (cobroFirmado !== null) setCobroFirmado(null);
      return;
    }
    if (cobroFirmado === null) {
      setCobroFirmado(cobroAhora);
      return;
    }
    const aviso = avisoDelCobro(cobroFirmado, cobroAhora);
    if (aviso) {
      setFirma(null);
      setCobroFirmado(null);
      setAvisoFirmaCaida(aviso);
    }
  }, [firma, cobroFirmado, cobroAhora]);

  /* Guardado continuo. Cada cambio del pedido deja el borrador al día: no hay
   * boton de guardar porque en mostrador nadie lo tocaria. */
  /* El primer efecto del montaje NO guarda. En ese instante el pedido está
   * vacío y el borrador del disco todavía no se leyó, así que guardar ese
   * vacío lo borraba: la tarjeta de "retomar" desaparecía sola. Saltarse la
   * primera vuelta es lo que hace que el orden de los efectos deje de
   * importar. */
  const montado = useRef(false);
  /* SE GUARDA AL DEJAR DE ESCRIBIR, NO EN CADA TECLA (auditoría 2026-11): el
   * guardado recorre el pedido entero con sus PNG y escribe síncrono en
   * localStorage. Se espera `ESPERA_DEL_BORRADOR_MS` sin cambios; al ocultar
   * la pestaña o salir de la página se guarda lo pendiente de inmediato, para
   * no perder la red de seguridad. */
  const borradorPendiente = useRef<Parameters<typeof guardarBorrador>[0] | null>(null);
  const relojDelBorrador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelarBorradorPendiente = useCallback(() => {
    if (relojDelBorrador.current) clearTimeout(relojDelBorrador.current);
    relojDelBorrador.current = null;
    /* Lo pendiente que se cancela (folio, borrador ofrecido, reinicio) ya no
     * se va a escribir: no hay «cambios sin guardar» que anunciar. */
    if (borradorPendiente.current) setEstadoDeGuardado("guardado");
    borradorPendiente.current = null;
  }, []);
  const turnoDeGuardado = useRef(0);
  /** La última escritura de imágenes en curso: la recarga por chunk la espera. */
  const imagenesEnCurso = useRef<Promise<void>>(Promise.resolve());
  const guardarBorradorPendiente = useCallback((): Promise<void> => {
    const b = borradorPendiente.current;
    cancelarBorradorPendiente();
    if (b) {
      const turno = ++turnoDeGuardado.current;
      setEstadoDeGuardado("guardando");
      imagenesEnCurso.current = guardarBorradorConResultado(b).then((resultado) => {
        /* Sólo el último guardado habla, y no encima de cambios más nuevos. */
        if (turno !== turnoDeGuardado.current || borradorPendiente.current) return;
        setEstadoDeGuardado(
          resultado === "fallo" || resultado === "sin-imagenes" ? "fallo" : "guardado",
        );
      });
    }
    return imagenesEnCurso.current;
  }, [cancelarBorradorPendiente]);
  useEffect(() => {
    const alOcultar = () => {
      if (document.visibilityState === "hidden") void guardarBorradorPendiente();
    };
    const alSalir = () => void guardarBorradorPendiente();
    window.addEventListener("pagehide", alSalir);
    /* 2026-12-28 · Al perder internet se escribe lo pendiente YA: lo que sigue
     * suele ser un corte de luz o un cierre. */
    window.addEventListener("offline", alSalir);
    window.addEventListener("beforeunload", alSalir);
    document.addEventListener("visibilitychange", alOcultar);
    /* v50 · Antes de recargar por un chunk viejo, el borrador pendiente se
     * escribe y se esperan sus imágenes. */
    const quitar = registrarVaciadoDelBorrador(guardarBorradorPendiente);
    return () => {
      window.removeEventListener("pagehide", alSalir);
      window.removeEventListener("offline", alSalir);
      window.removeEventListener("beforeunload", alSalir);
      document.removeEventListener("visibilitychange", alOcultar);
      quitar();
      /* La pantalla de error del raíz desmonta el proveedor: lo pendiente se
       * escribe antes de irse. */
      void guardarBorradorPendiente();
    };
  }, [guardarBorradorPendiente]);
  useEffect(() => {
    if (!montado.current) {
      montado.current = true;
      return;
    }
    if (folio) {
      cancelarBorradorPendiente();
      return; // ya no es un borrador
    }
    /* Mientras hay un borrador OFRECIDO en pantalla no se guarda nada: al
     * montar, el pedido está vacío, y guardar ese vacío borraba del disco el
     * mismo borrador que se le estaba ofreciendo al usuario. El resultado era
     * el peor posible: la tarjeta decía "retomar" y al tocarla no restauraba
     * nada. Lo encontró la prueba de interfaz, no el mostrador. */
    if (borrador || !borradorLeido) {
      cancelarBorradorPendiente();
      return;
    }
    borradorPendiente.current = {
      encabezado,
      opciones,
      partidas,
      entrega,
      observaciones,
      pagos,
      ...(digitalizaciones.length > 0 ? { digitalizaciones } : {}),
      ...(avisosConfirmados.length > 0 ? { avisosConfirmados } : {}),
      ...(Object.keys(estudios).length > 0 ? { estudios } : {}),
      ...(Object.keys(combinaciones).length > 0 ? { combinaciones } : {}),
    };
    setEstadoDeGuardado("pendiente");
    if (relojDelBorrador.current) clearTimeout(relojDelBorrador.current);
    relojDelBorrador.current = setTimeout(
      () => void guardarBorradorPendiente(),
      ESPERA_DEL_BORRADOR_MS,
    );
  }, [
    borradorLeido,
    encabezado,
    opciones,
    partidas,
    digitalizaciones,
    avisosConfirmados,
    estudios,
    combinaciones,
    entrega,
    observaciones,
    pagos,
    folio,
    borrador,
    cancelarBorradorPendiente,
    guardarBorradorPendiente,
  ]);

  /* ═══ LEVANTAR EL PEDIDO · lo decide el servidor ══════════════════════════
   *
   * Antes: el folio salía de `Date.now()` en esta tablet (se repetía cada ~11.6
   * días y dos tablets podían dar el mismo), no se guardaba nada y no se
   * llamaba a nadie; los montos eran los del navegador. Ahora `confirmar`
   * manda LO PEDIDO —sin un precio— a `levantarPedido`, que recalcula, compara
   * contra lo firmado, corre los bloqueos, da el folio y guarda.
   *
   * SIN SERVIDOR NO HAY FOLIO. La pantalla de pedidos del ERP no tiene modo
   * sin conexión: el folio lo pone la base al guardar y, si la transacción
   * falla, hace Rollback y enseña el error (`UscPedidosEdit.cs:1348-1363`;
   * `EditorPedido.cs:2283-2289`). Aquí igual: si la red falla, el pedido sigue
   * en la tablet (borrador incluido), la pantalla dice que NO se levantó, y el
   * mismo botón lo reintenta con la misma llave.
   *
   * LA LLAVE DE IDEMPOTENCIA se acuña cuando se pone la firma y se reusa en
   * cada reintento del MISMO pedido: dos toques, un reintento tras un corte de
   * red o una respuesta perdida dan el mismo folio. Si el pedido cambia (otra
   * firma, u otro contenido en un pedido sin bordado) la llave cambia con él. */
  const intento = useRef<{ llave: string; huella: string | null } | null>(null);
  useEffect(() => {
    intento.current = firma ? { llave: nuevaLlave(), huella: null } : null;
  }, [firma]);
  /* CRONÓMETRO · herramienta de control previa al lanzamiento (Diego,
   * 2026-10-06; bloqueado en DEFINIDO-POR-DIEGO).
   *
   *   arranca   con el primer dato del pedido: la primera prenda en el carrito
   *             o el cliente capturado (nombre o clave), lo que pase antes.
   *   se para   cuando el servidor levanta el pedido (`confirmar` con folio).
   *   se borra  con «Siguiente cliente» (`reiniciar`) y al descartar el
   *             borrador ofrecido.
   *   recarga   vive en sessionStorage: recargar la pestaña no lo reinicia.
   *
   * El `inicio` viaja con la solicitud; el fin que vale lo sella el servidor
   * (`server/pedidos/tiempos.ts`), que registra SIEMPRE el tiempo. */
  const [cronometro, setCronometro] = useState<Cronometro>(CRONOMETRO_VACIO);
  const cronoCargado = useRef(false);
  /* Persistir va ANTES que cargar: en el montaje corre con el reloj vacío y
   * `cronoCargado` en falso, y así no borra lo guardado. */
  useEffect(() => {
    if (cronoCargado.current) guardarCronometro(cronometro);
  }, [cronometro]);
  useEffect(() => {
    setCronometro(leerCronometro());
    cronoCargado.current = true;
  }, []);
  const pedidoEmpezado =
    partidas.length > 0 ||
    encabezado.cliente.trim() !== "" ||
    encabezado.clienteClave.trim() !== "";
  useEffect(() => {
    if (!pedidoEmpezado || folio) return;
    setCronometro((c) => (c.inicio !== null ? c : { inicio: Date.now(), fin: null }));
  }, [pedidoEmpezado, folio]);

  const [levantando, setLevantando] = useState(false);
  const [errorAlLevantar, setErrorAlLevantar] = useState<ErrorLevantar | null>(null);
  const [levantado, setLevantado] = useState<PedidoLevantado | null>(null);
  const [llaveLevantada, setLlaveLevantada] = useState<string | null>(null);
  const [recuperadoTrasRecarga, setRecuperado] = useState(false);
  const [sinCopiaEnTablet, setSinCopiaEnTablet] = useState(false);
  const vuelo = useRef<Promise<ResultadoDeConfirmar> | null>(null);

  const confirmar = useCallback((): Promise<ResultadoDeConfirmar> => {
    /* Dos toques seguidos comparten la MISMA llamada: el segundo no sale. */
    if (vuelo.current) return vuelo.current;
    /* 2026-12-28 (comentario 9) · Si la copia del pedido levantado NO cupo, el
     * borrador vuelve al disco: era lo único que quedaba en la tablet y una
     * recarga sin internet perdía el pedido entero. */
    const volverAGuardarElBorrador = () =>
      void guardarBorradorConResultado({
        encabezado,
        opciones,
        partidas,
        entrega,
        observaciones,
        pagos,
        ...(digitalizaciones.length > 0 ? { digitalizaciones } : {}),
        ...(avisosConfirmados.length > 0 ? { avisosConfirmados } : {}),
      });
    const llamada = (async (): Promise<ResultadoDeConfirmar> => {
      setLevantando(true);
      setErrorAlLevantar(null);
      try {
        const base = await armarSolicitud(
          {
            encabezado,
            opciones,
            partidas,
            entrega,
            observaciones,
            pagos,
            firma,
            evidencia,
            consentimiento,
            totalMostrado: totales.total,
            digitalizaciones,
            avisosConfirmados,
          },
          LLAVE_PENDIENTE,
        );
        const huella = JSON.stringify(base);
        let it = intento.current;
        if (!it || (it.huella !== null && it.huella !== huella))
          it = { llave: nuevaLlave(), huella };
        else if (it.huella === null) it = { ...it, huella };
        intento.current = it;

        let r;
        try {
          r = await levantarPedido({
            data: {
              ...base,
              llaveIdempotencia: it.llave,
              ...(cronometro.inicio !== null
                ? { cronometro: { inicio: new Date(cronometro.inicio).toISOString() } }
                : {}),
            },
          });
        } catch (e) {
          /* DEMO · BUZÓN AL PUNTO DE VENTA (Diego, 2026-10-24: «que LEVANTAR
           * PEDIDO sea el trigger que manda el JSON al NT»). Sin Supabase el
           * servidor no puede guardar el pedido (SERVICIO_NO_CONFIGURADO) y
           * Diego ordenó no conectarlo todavía. Sólo en ESE caso el pedido
           * pasa al comprobante con un folio provisional EV y la llave; el
           * comprobante lo manda por el buzón (`EnvioAlPuntoDeVenta`) y el
           * folio que vale es el PB que contesta el ERP. Los montos los
           * recalcula el bridge contra IV00108. docs/erp/buzon-pedido-pv.md */
          if (leerError(e)?.codigo === "SERVICIO_NO_CONFIGURADO") {
            const folioEv = folioSugerido("EV");
            setLevantado(null);
            setLlaveLevantada(it.llave);
            setFolio(folioEv);
            /* EL BORRADOR SE BORRA ANTES de copiar el pedido levantado: los dos
             * llevan los mismos PNG y, juntos, la copia podía no caber en la
             * cuota. Y si aun así no cabe, el comprobante lo dice. */
            cancelarBorradorPendiente();
            olvidarBorrador();
            setBorrador(null);
            const copiado = guardarPorEnviar({
              llave: it.llave,
              folio: folioEv,
              levantado: null,
              pedido: {
                encabezado,
                opciones,
                partidas,
                entrega,
                observaciones,
                pagos,
                firma,
                digitalizaciones,
                ...(avisosConfirmados.length > 0 ? { avisosConfirmados } : {}),
              },
              envio: { estado: "pendiente" },
            });
            setSinCopiaEnTablet(!copiado);
            if (!borraElBorrador(copiado ? "levantado-con-copia" : "levantado-sin-copia"))
              volverAGuardarElBorrador();
            setCronometro((c) =>
              c.inicio !== null && c.fin === null ? { ...c, fin: Date.now() } : c,
            );
            return { ok: true, folio: folioEv };
          }
          const error = falloDeLlamada(e);
          setErrorAlLevantar(error);
          return { ok: false, error };
        }
        if (!r.ok) {
          setErrorAlLevantar(r.error);
          return r;
        }
        setLevantado(r);
        setLlaveLevantada(it.llave);
        setFolio(r.folio);
        // Pedido levantado: el borrador ya cumplió y no debe aparecerle al
        // siguiente cliente de esta tablet. Se borra ANTES de la copia (cuota).
        cancelarBorradorPendiente();
        olvidarBorrador();
        setBorrador(null);
        const copiado = guardarPorEnviar({
          llave: it.llave,
          folio: r.folio,
          levantado: r,
          pedido: {
            encabezado,
            opciones,
            partidas,
            entrega,
            observaciones,
            pagos,
            firma,
            digitalizaciones,
            ...(avisosConfirmados.length > 0 ? { avisosConfirmados } : {}),
          },
          envio: { estado: "pendiente" },
        });
        setSinCopiaEnTablet(!copiado);
        if (!borraElBorrador(copiado ? "levantado-con-copia" : "levantado-sin-copia"))
          volverAGuardarElBorrador();
        setCronometro((c) => (c.inicio !== null && c.fin === null ? { ...c, fin: Date.now() } : c));
        return { ok: true, folio: r.folio };
      } finally {
        setLevantando(false);
        vuelo.current = null;
      }
    })();
    vuelo.current = llamada;
    return llamada;
  }, [
    encabezado,
    opciones,
    partidas,
    entrega,
    observaciones,
    pagos,
    firma,
    evidencia,
    consentimiento,
    totales.total,
    cronometro.inicio,
    digitalizaciones,
    avisosConfirmados,
    cancelarBorradorPendiente,
  ]);

  /* LO QUE LA FIRMA NO SE LLEVA SOLA. El efecto de arriba tira params,
   * captura y evidencia cuando se cae el trazo, pero el consentimiento se
   * queda a propósito —lo aceptado se aceptó— y el PDF y el aviso no dependen
   * del trazo. Dentro del MISMO pedido eso es correcto; entre dos clientes no:
   * «Siguiente cliente» le entregaba al que llegaba la casilla ya marcada por
   * el anterior, y la firma quedaba a un toque sin que nadie le leyera el
   * texto. */
  const olvidarLoFirmado = useCallback(() => {
    setConsentimiento(null);
    setPdfGenerado(null);
    setAvisoFirmaCaida(null);
  }, []);

  /** Retoma el pedido guardado. La firma NO se restaura: aprobaba un diseño
   * que este cliente todavía no ha visto en esta sesión. */
  const retomarBorrador = useCallback(() => {
    // Se retoma el que ya está en memoria, no se vuelve a leer el disco: el
    // disco puede haber cambiado desde que se ofreció.
    const b = borrador ?? leerBorrador();
    /* La caducidad de ocho horas también vale para el que está en memoria:
     * la tablet pudo quedarse toda la noche en la bienvenida. */
    if (!b || !borradorVigente(b)) {
      olvidarBorrador();
      setBorrador(null);
      return false;
    }
    cancelarBorradorPendiente();
    setEnc({ ...b.encabezado, agente: agenteDeLaSesion(), ...sucursalDeLaSesion() });
    setOpciones(b.opciones);
    setPartidas(b.partidas);
    setDigitalizaciones(b.digitalizaciones ?? []);
    setEstudios(b.estudios ?? {});
    setCombinaciones(b.combinaciones ?? {});
    setAvisosConfirmados(b.avisosConfirmados ?? []);
    setEnt(b.entrega);
    setObservaciones(b.observaciones);
    /* LOS PAGOS VUELVEN CON EL PEDIDO (auditoría §2.7). Sin ellos, un pedido
     * con $1,500 ya cobrados se retomaba en cero y el checklist decía
     * «Recibido»: el camino directo a cobrar dos veces. */
    setPagos(b.pagos);
    setFirma(null);
    /* Y todo lo que acompañaba a una firma de ESTA tablet: el borrador puede
     * ser de otro cliente, y un consentimiento marcado sería uno que nadie le
     * dio. */
    olvidarLoFirmado();
    setBorrador(null);
    /* v50 · Una imagen que no volvió del disco se dice, no se calla. */
    if (b.imagenesPerdidas)
      notificar({
        tipo: "restriccion",
        texto: `Se perdió la imagen de ${b.imagenesPerdidas === 1 ? "un logotipo" : `${b.imagenesPerdidas} logotipos`} del pedido guardado: vuelve a subirla.`,
      });
    return true;
  }, [borrador, olvidarLoFirmado, cancelarBorradorPendiente]);

  /* EL OFRECIDO TAMBIÉN CADUCA en pantalla: se revisa cada minuto y al
   * volver a la pestaña, y el de ayer deja de ofrecerse. */
  useEffect(() => {
    if (!borrador) return;
    const revisar = () => {
      if (borradorVigente(borrador)) return;
      olvidarBorrador();
      setBorrador(null);
    };
    const reloj = setInterval(revisar, 60_000);
    document.addEventListener("visibilitychange", revisar);
    return () => {
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", revisar);
    };
  }, [borrador]);

  const descartarBorrador = useCallback(() => {
    cancelarBorradorPendiente();
    olvidarBorrador();
    setBorrador(null);
    /* El borrador era otro pedido: su reloj no es el del que empieza. */
    setCronometro(CRONOMETRO_VACIO);
  }, [cancelarBorradorPendiente]);

  const respaldar = useCallback(
    (que: string) =>
      setRespaldo({ partidas, digitalizaciones, combinaciones, que, en: Date.now() }),
    [partidas, digitalizaciones, combinaciones],
  );

  /* Deshacer regresa las partidas y tira la firma: si el pedido cambió, la
   * firma anterior aprobaba otro diseño. */
  const deshacer = useCallback(() => {
    if (!respaldo) return;
    setPartidas(respaldo.partidas);
    if (respaldo.digitalizaciones) setDigitalizaciones(respaldo.digitalizaciones);
    if (respaldo.combinaciones) setCombinaciones(respaldo.combinaciones);
    setFirma(null);
    setRespaldo(null);
  }, [respaldo]);

  /* UNA RECARGA NO TIRA EL PEDIDO LEVANTADO (bitácora 27-oct). Si quedó uno
   * en el disco, se retoma al montar con su llave y su folio: el comprobante
   * vuelve, y el envío al punto de venta dice si ya tiene PB o si se reenvía
   * con la MISMA llave (no se duplica). `pedido-levantado.ts`. */
  useEffect(() => {
    const r = leerPorEnviar();
    if (!r) return;
    const p = r.pedido;
    /* Ya levantado: su sucursal es la que quedó escrita, no se mueve, y su
     * vendedor es el de quien lo levantó (`r.de`, 2026-12-09), no el de quien
     * tenga la sesión ahora. Con otra cuenta NO se manda solo
     * (`queHacerAlRetomar`, `EnvioAlPuntoDeVenta`). */
    setEnc({ ...p.encabezado, agente: r.de?.agente || agenteDeLaSesion() });
    setOpciones(p.opciones);
    setPartidas(p.partidas);
    setDigitalizaciones(p.digitalizaciones ?? []);
    setAvisosConfirmados(p.avisosConfirmados ?? []);
    setEnt(p.entrega);
    setObservaciones(p.observaciones);
    setPagos(p.pagos);
    setFirma(p.firma);
    setLevantado(r.levantado);
    setLlaveLevantada(r.llave);
    setFolio(r.folio);
    setRecuperado(true);
  }, []);

  const reiniciar = useCallback(() => {
    setEnc((e) => ({
      ...ENCABEZADO_INICIAL,
      sucursal: e.sucursal,
      agente: agenteDeLaSesion(),
      ...sucursalDeLaSesion(),
    }));
    setOpciones(OPCIONES_INICIALES);
    setPartidas([]);
    sustituciones.current.clear();
    setDigitalizaciones([]);
    setEstudios({});
    setCombinaciones({});
    setAvisosConfirmados([]);
    setRespaldo(null);
    setCopiaDeCompra(null);
    cancelarBorradorPendiente();
    olvidarBorrador();
    setBorrador(null);
    setEnt(ENTREGA_INICIAL);
    setObservaciones(OBSERVACIONES_DEFAULT);
    setFirma(null);
    olvidarLoFirmado();
    setPagos([]);
    setFolio(null);
    setFolioProvisional(folioSugerido("EV"));
    /* Pedido nuevo, código del celular nuevo: lo que mandó el cliente
     * anterior no cae en éste (auditoría 2026-11-12). */
    olvidarRelevoDelPedido();
    setLevantado(null);
    setLlaveLevantada(null);
    olvidarPorEnviar();
    setRecuperado(false);
    setSinCopiaEnTablet(false);
    setErrorAlLevantar(null);
    intento.current = null;
    setCronometro(CRONOMETRO_VACIO);
  }, [olvidarLoFirmado, cancelarBorradorPendiente]);

  const corregirPedidoLevantado = useCallback(() => {
    setFolio(null);
    setFolioProvisional(folioSugerido("EV"));
    setLevantado(null);
    setLlaveLevantada(null);
    olvidarPorEnviar();
    setRecuperado(false);
    setSinCopiaEnTablet(false);
    setErrorAlLevantar(null);
  }, []);

  const valor: Ctx = {
    encabezado,
    setEncabezado,
    opciones,
    toggle,
    partidas,
    partidasDelArte,
    digitalizaciones,
    agregarDigitalizacion,
    actualizarDigitalizacion,
    quitarDigitalizacion,
    entrega,
    setEntrega,
    observaciones,
    setObservaciones,
    firma,
    setFirma,
    consentimiento,
    setConsentimiento,
    paramsFirmados,
    setParamsFirmados,
    capturaFirmada,
    setCapturaFirmada,
    evidencia,
    setEvidencia,
    avisoFirmaCaida,
    pdfGenerado,
    setPdfGenerado,
    pagos,
    setPagos,
    folio,
    folioProvisional,
    confirmar,
    levantando,
    errorAlLevantar,
    levantado,
    llaveLevantada,
    recuperadoTrasRecarga,
    sinCopiaEnTablet,
    totales,
    agregarPartida,
    agregarPartidas,
    copiaDeCompra,
    registrarCopia,
    cerrarAvisosDeCopia,
    deshacerCopia: deshacerLaCopia,
    eliminarPartida,
    actualizarPartida,
    vaciarPartidas,
    actualizarRenglon,
    cambiarMangaDeRenglon,
    setEleccion,
    quitarPosicion,
    quitarArteDelPedido,
    parcharLogotipo,
    sustituirArteEnElPedido,
    copiarBordadosA,
    marcarBordado,
    aplicarBordadoATodas,
    aplicarPersonalizacion,
    marcarGenerado,
    marcarGeneradoPartida,
    cambiarListaGlobal,
    reiniciar,
    corregirPedidoLevantado,
    respaldar,
    deshacer,
    respaldo,
    guardarAhora: guardarBorradorPendiente,
    borradorDeEstudio,
    setBorradorDeEstudio,
    clavesDeEstudio,
    combinaciones,
    setCombinaciones,
    borrador,
    retomarBorrador,
    descartarBorrador,
    avisosConfirmados,
    confirmarAviso,
    cronometro,
  };

  return (
    <ContextoDeGuardado.Provider value={almacenDeGuardado}>
      <Contexto.Provider value={valor}>{children}</Contexto.Provider>
    </ContextoDeGuardado.Provider>
  );
}

type ResultadoDeConfirmar = { ok: true; folio: string } | { ok: false; error: ErrorLevantar };

/** La llave con que se arma la solicitud mientras se calcula su huella. */
const LLAVE_PENDIENTE = "00000000-0000-4000-8000-000000000000";

/** UUID v4. `crypto.randomUUID` solo existe en contexto seguro; la tablet va
 *  por https, pero el respaldo con `getRandomValues` no cuesta nada. */
function nuevaLlave(): string {
  const c = globalThis.crypto;
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Apaga el "generado" de los bordados cuya huella cambió. Devuelve el mismo
 *  arreglo si no hay nada que apagar, para no provocar otra vuelta. */
function desgenerar(ps: Partida[], llaves: ReadonlySet<string>): Partida[] {
  let tocado = false;
  const nuevas = ps.map((p) => ({
    ...p,
    /* Cada grupo de piezas con SU llave (`llaveDeGrupo`), la misma de las huellas. */
    renglones: p.renglones.map((r) =>
      conTodosLosJuegos(r, (juego, llave) => {
        const apagar = (pos: string, el: Eleccion) =>
          el.generado && llaves.has(llaveDeEleccion(p.id, llave, pos));
        if (!Object.entries(juego).some(([pos, el]) => apagar(pos, el))) return juego;
        tocado = true;
        return Object.fromEntries(
          Object.entries(juego).map(([pos, el]) => [
            pos,
            apagar(pos, el) ? { ...el, generado: false } : el,
          ]),
        );
      }),
    ),
  }));
  return tocado ? nuevas : ps;
}

export function usePedido(): Ctx {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("usePedido debe usarse dentro de <PedidoProvider>");
  return ctx;
}
