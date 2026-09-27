import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { precioPrenda } from "@/lib/catalogo-oficial";
import type { Consentimiento } from "@/lib/evidencia-firma";
import {
  cambioLoQueSeVio,
  huellasDelPedido,
  llaveDeEleccion,
  revisarLoFirmado,
  type Captura,
  type EvidenciaArmada,
  type HuellasDelPedido,
  type ParamsDeFirma,
} from "@/lib/evidencia-preview";
import { SUCURSALES } from "@/lib/datos-reales";
import { listaValida } from "@/lib/precios";
import {
  leerSucursal,
  guardarSucursal,
  type TamanoBordado,
  leerAgente,
  guardarAgente,
} from "@/lib/bordado";
import { marcarBordadoEn, replicarBordado, type RepartoPorFamilia } from "@/lib/bordado-para-todas";
import { guardarBorrador, leerBorrador, olvidarBorrador, type Borrador } from "@/lib/borrador";
import { avisoDelCobro, huellaDelCobro } from "@/lib/cierre";

/* Estado único del pedido. Los cuatro pasos leen y escriben aquí.
 *
 * Decisión de modelo: el bordado vive en el RENGLÓN DE TALLA, no en la
 * partida. El caso real que lo obliga: 5 polos M con IMSS, PEMEX y TELCEL, y
 * 8 XL del mismo modelo con Alpura, CFE y Telmex. Con el bordado colgado de la
 * partida esos dos grupos no se pueden distinguir sin duplicar la prenda.
 * Los cargos (digitalización, express) siguen siendo UNA VEZ POR PARTIDA.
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

/** Folio con el formato real del ERP: serie de la sucursal + 15 dígitos. */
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
  folio: string | null;
  confirmar: () => string;
  totales: Totales;
  agregarPartida: (p: Omit<Partida, "id" | "grupo" | "express">) => string;
  eliminarPartida: (id: string) => void;
  actualizarPartida: (id: string, p: Partial<Partida>) => void;
  actualizarRenglon: (id: string, sku: string, p: Partial<RenglonTalla>) => void;
  setEleccion: (
    id: string,
    sku: string,
    posicion: string,
    p: Partial<Eleccion>,
    soloEsta?: boolean,
  ) => void;
  quitarPosicion: (id: string, sku: string, posicion: string, soloEsta?: boolean) => void;
  /** Copia el juego de bordados de una talla al resto de la partida. */
  copiarBordadosA: (id: string, desdeSku: string, haciaSkus: string[]) => void;
  /** Marca si una partida lleva bordado. Desmarcar quita sus bordados. */
  marcarBordado: (id: string, lleva: boolean) => void;
  /** El bordado de `origenId` a todas las marcadas, adaptado por familia. La
   *  familia del origen hereda su «generado»; las otras quedan por verificar.
   *  Ver `bordado-para-todas.ts`. */
  aplicarBordadoATodas: (
    origenId: string,
    opciones?: { todasLasPrendas?: boolean },
  ) => RepartoPorFamilia[];
  marcarGenerado: () => void;
  /** Guarda el estado antes de una escritura, para poder deshacerla. */
  respaldar: (que: string) => void;
  deshacer: () => void;
  respaldo: { partidas: Partida[]; que: string; en: number } | null;
  /** Pedido a medias que quedó guardado en esta tablet, si hay uno vigente. */
  borrador: Borrador | null;
  retomarBorrador: () => void;
  descartarBorrador: () => void;
  cambiarListaGlobal: (lista: string) => void;
  reiniciar: () => void;
};

const Contexto = createContext<Ctx | null>(null);

let contador = 0;
const nuevoId = (pre: string) => `${pre}${++contador}${Date.now().toString(36).slice(-4)}`;

const ENCABEZADO_INICIAL: Encabezado = {
  cliente: "",
  clienteClave: "",
  rfc: "",
  correo: "",
  telefono: "",
  ordenCompra: "",
  agente: "",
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
  paqueteria: "TIENDA",
  fechaEntrega: "",
  fechaAceptada: false,
};

export function PedidoProvider({ children }: { children: ReactNode }) {
  /* El borrador se lee una sola vez, al montar. No se restaura solo: se ofrece
   * (la pantalla pregunta si se retoma), porque el cliente que está enfrente
   * puede no ser el mismo de hace una hora. */
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  useEffect(() => setBorrador(leerBorrador()), []);

  const [encabezado, setEnc] = useState<Encabezado>(() => ({
    ...ENCABEZADO_INICIAL,
    sucursal: leerSucursal(ENCABEZADO_INICIAL.sucursal),
    agente: leerAgente(),
  }));
  const [opciones, setOpciones] = useState<Opciones>(OPCIONES_INICIALES);
  const [partidas, setPartidas] = useState<Partida[]>([]);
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
  /* Respaldo de una sola jugada. Es lo que hace reversible cada edición que
   * RENO hace por voz: se guarda el estado ANTES de escribir y "Deshacer" lo
   * regresa sin pasar por el asistente. Uno solo, a propósito: un historial
   * largo invita a deshacer a ciegas; lo que se necesita es poder desandar el
   * cambio que se acaba de oír. */
  const [respaldo, setRespaldo] = useState<{ partidas: Partida[]; que: string; en: number } | null>(
    null,
  );

  const setEncabezado = useCallback((p: Partial<Encabezado>) => {
    setEnc((e) => {
      if (p.sucursal && p.sucursal !== e.sucursal) guardarSucursal(p.sucursal);
      if (p.agente !== undefined && p.agente !== e.agente) guardarAgente(p.agente);
      return { ...e, ...p };
    });
  }, []);

  const setEntrega = useCallback((p: Partial<Entrega>) => setEnt((e) => ({ ...e, ...p })), []);
  const toggle = useCallback((k: keyof Opciones) => setOpciones((o) => ({ ...o, [k]: !o[k] })), []);

  const agregarPartida = useCallback((p: Omit<Partida, "id" | "grupo" | "express">) => {
    const id = nuevoId("par");
    setPartidas((ps) => [...ps, { ...p, id, grupo: id, express: false }]);
    return id;
  }, []);

  const eliminarPartida = useCallback((id: string) => {
    setPartidas((ps) => ps.filter((p) => p.id !== id));
  }, []);

  const actualizarPartida = useCallback((id: string, parche: Partial<Partida>) => {
    setPartidas((ps) => ps.map((p) => (p.id === id ? { ...p, ...parche } : p)));
    if ("express" in parche) setFirma(null);
  }, []);

  const actualizarRenglon = useCallback(
    (id: string, sku: string, parche: Partial<RenglonTalla>) => {
      setPartidas((ps) =>
        ps.map((p) =>
          p.id === id
            ? {
                ...p,
                renglones: p.renglones.map((r) =>
                  r.sku === sku
                    ? {
                        ...r,
                        ...parche,
                        ...(parche.cantidad != null
                          ? { cantidad: Math.max(0, Math.min(99, parche.cantidad)) }
                          : {}),
                      }
                    : r,
                ),
              }
            : p,
        ),
      );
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
      setPartidas((ps) =>
        ps.map((p) => {
          if (p.id !== id) return p;
          return {
            ...p,
            renglones: p.renglones.map((r) => {
              if (soloEsta && r.sku !== sku) return r;
              if (r.cantidad === 0) return r;
              const base = soloEsta || r.sku === sku ? r.elecciones[posicion] : undefined;
              const espejo = p.renglones.find((x) => x.sku === sku)?.elecciones[posicion];
              const previa = base ?? espejo ?? r.elecciones[posicion] ?? ELECCION_INICIAL;
              const siguiente: Eleccion = { ...previa, ...parche };
              if (cambioLoQueSeVio(r.elecciones[posicion], siguiente, posicion))
                siguiente.generado = false;
              return { ...r, elecciones: { ...r.elecciones, [posicion]: siguiente } };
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

  const copiarBordadosA = useCallback((id: string, desdeSku: string, haciaSkus: string[]) => {
    setPartidas((ps) =>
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
      }),
    );
    setFirma(null);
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
    (origenId: string, opciones?: { todasLasPrendas?: boolean }) => {
      /* «A todas las familias»: primero se marcan TODAS las prendas del pedido,
       * y luego el mismo reparto por familia de siempre adapta las posiciones.
       * Las de la familia del origen heredan su «generado» si el origen ya se
       * generó; las demás quedan por verificar. La firma se tira SIEMPRE: se
       * vuelve a poner sobre las huellas de todo el pedido, heredadas
       * incluidas (ver `bordado-para-todas.ts`). */
      const base = opciones?.todasLasPrendas
        ? partidasRef.current.map((p) => marcarBordadoEn(p, true))
        : partidasRef.current;
      const { partidas: nuevas, reparto } = replicarBordado(base, origenId);
      if (reparto.length > 0) {
        setPartidas(nuevas);
        setFirma(null);
      }
      return reparto;
    },
    [],
  );

  /** «Generar mi bordado»: produce la vista previa que el cliente ve ANTES de
   * firmar. Es un paso propio y no se fusiona con confirmar. */
  const marcarGenerado = useCallback(() => {
    setPartidas((ps) =>
      ps.map((p) => ({
        ...p,
        renglones: p.renglones.map((r) => ({
          ...r,
          elecciones: Object.fromEntries(
            Object.entries(r.elecciones).map(([k, v]) => [k, { ...v, generado: true }]),
          ),
        })),
      })),
    );
  }, []);

  const cambiarListaGlobal = useCallback((lista: string) => {
    setEnc((e) => ({ ...e, lista }));
    setPartidas((ps) =>
      ps.map((p) => ({
        ...p,
        lista,
        renglones: p.renglones.map((r) => {
          // El precio se recalcula con el tramo de talla de la lista nueva.
          const nuevo = precioPrenda(p.modelo, r.talla, listaValida(lista));
          return nuevo != null ? { ...r, precio: nuevo } : r;
        }),
      })),
    );
  }, []);

  /* LA FIRMA SE AMARRA A LO QUE HABÍA CUANDO SE PUSO. En cuanto aparece el
   * trazo se guardan las huellas de cada bordado; si después cambia la huella
   * de la previsualización o la de los parámetros de cualquiera, la firma se
   * cae y el "generado" de esos bordados también: hay que volver a generar,
   * firmar y confirmar. Sin cambio real no se cae nada.
   *
   * Durante el render y a propósito, como en `Paso4Cerrar`: React repinta
   * antes de mostrar, así que una firma vencida nunca se ve como válida. */
  const huellasAhora = useMemo(() => huellasDelPedido(partidas), [partidas]);
  const [firmadoSobre, setFirmadoSobre] = useState<HuellasDelPedido | null>(null);
  const [avisoFirmaCaida, setAvisoFirmaCaida] = useState<string | null>(null);
  if (firma === null) {
    if (firmadoSobre !== null) setFirmadoSobre(null);
  } else if (firmadoSobre === null) {
    setFirmadoSobre(huellasAhora);
    if (avisoFirmaCaida !== null) setAvisoFirmaCaida(null);
  } else if (firmadoSobre !== huellasAhora) {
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
  }

  const totales = useMemo(
    () => calcularTotales(partidas, opciones, encabezado.sucursal),
    [partidas, opciones, encabezado.sucursal],
  );

  /* Y SE AMARRA AL DINERO QUE SE FIRMÓ. `actualizarRenglon`,
   * `cambiarListaGlobal` y `toggle` no tiraban la firma: cambiaban cantidades,
   * lista o total y el trazo seguía aprobando el desglose anterior. En vez de
   * sembrar `setFirma(null)` en cada uno, se vigila el resultado —igual que
   * las huellas del bordado, durante el render—: si la huella del cobro ya no
   * es la de cuando se firmó, la firma se cae y el aviso dice por qué. Los
   * bordados no se desgeneran: su diseño no cambió. */
  const cobroAhora = useMemo(
    () => huellaDelCobro(partidas, encabezado.lista, totales.total),
    [partidas, encabezado.lista, totales.total],
  );
  const [cobroFirmado, setCobroFirmado] = useState<string | null>(null);
  if (firma === null) {
    if (cobroFirmado !== null) setCobroFirmado(null);
  } else if (cobroFirmado === null) {
    setCobroFirmado(cobroAhora);
  } else {
    const aviso = avisoDelCobro(cobroFirmado, cobroAhora);
    if (aviso) {
      setFirma(null);
      setCobroFirmado(null);
      setAvisoFirmaCaida(aviso);
    }
  }

  /* Guardado continuo. Cada cambio del pedido deja el borrador al día: no hay
   * boton de guardar porque en mostrador nadie lo tocaria. */
  /* El primer efecto del montaje NO guarda. En ese instante el pedido está
   * vacío y el borrador del disco todavía no se leyó, así que guardar ese
   * vacío lo borraba: la tarjeta de "retomar" desaparecía sola. Saltarse la
   * primera vuelta es lo que hace que el orden de los efectos deje de
   * importar. */
  const montado = useRef(false);
  useEffect(() => {
    if (!montado.current) {
      montado.current = true;
      return;
    }
    if (folio) return; // ya no es un borrador
    /* Mientras hay un borrador OFRECIDO en pantalla no se guarda nada: al
     * montar, el pedido está vacío, y guardar ese vacío borraba del disco el
     * mismo borrador que se le estaba ofreciendo al usuario. El resultado era
     * el peor posible: la tarjeta decía "retomar" y al tocarla no restauraba
     * nada. Lo encontró la prueba de interfaz, no el mostrador. */
    if (borrador) return;
    guardarBorrador({ encabezado, opciones, partidas, entrega, observaciones });
  }, [encabezado, opciones, partidas, entrega, observaciones, folio, borrador]);

  const confirmar = useCallback(() => {
    /* El folio arranca con la SERIE REAL de la sucursal, no con una inventada:
     * los dos primeros caracteres son como el ERP sabe de donde salio el pedido
     * (ConsultaPedido: serie + folio). Hasta hoy usabamos "PB", que no es la
     * serie de ninguna de las 102 sucursales reales. */
    const serie = SUCURSALES.find((x) => x.clave === encabezado.sucursal)?.serie ?? "A-";
    const f = folioSugerido(serie);
    setFolio(f);
    // Pedido levantado: el borrador ya cumplió y no debe aparecerle al
    // siguiente cliente de esta tablet.
    olvidarBorrador();
    setBorrador(null);
    return f;
  }, [encabezado.sucursal]);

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
    if (!b) {
      setBorrador(null);
      return;
    }
    setEnc(b.encabezado);
    setOpciones(b.opciones);
    setPartidas(b.partidas);
    setEnt(b.entrega);
    setObservaciones(b.observaciones);
    setFirma(null);
    /* Y todo lo que acompañaba a una firma de ESTA tablet: el borrador puede
     * ser de otro cliente, y un consentimiento marcado sería uno que nadie le
     * dio. */
    olvidarLoFirmado();
    setBorrador(null);
  }, [borrador, olvidarLoFirmado]);

  const descartarBorrador = useCallback(() => {
    olvidarBorrador();
    setBorrador(null);
  }, []);

  const respaldar = useCallback(
    (que: string) => setRespaldo({ partidas, que, en: Date.now() }),
    [partidas],
  );

  /* Deshacer regresa las partidas y tira la firma: si el pedido cambió, la
   * firma anterior aprobaba otro diseño. */
  const deshacer = useCallback(() => {
    if (!respaldo) return;
    setPartidas(respaldo.partidas);
    setFirma(null);
    setRespaldo(null);
  }, [respaldo]);

  const reiniciar = useCallback(() => {
    setEnc((e) => ({ ...ENCABEZADO_INICIAL, sucursal: e.sucursal, agente: e.agente }));
    setOpciones(OPCIONES_INICIALES);
    setPartidas([]);
    setRespaldo(null);
    olvidarBorrador();
    setBorrador(null);
    setEnt(ENTREGA_INICIAL);
    setObservaciones(OBSERVACIONES_DEFAULT);
    setFirma(null);
    olvidarLoFirmado();
    setPagos([]);
    setFolio(null);
  }, [olvidarLoFirmado]);

  const valor: Ctx = {
    encabezado,
    setEncabezado,
    opciones,
    toggle,
    partidas,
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
    confirmar,
    totales,
    agregarPartida,
    eliminarPartida,
    actualizarPartida,
    actualizarRenglon,
    setEleccion,
    quitarPosicion,
    copiarBordadosA,
    marcarBordado,
    aplicarBordadoATodas,
    marcarGenerado,
    cambiarListaGlobal,
    reiniciar,
    respaldar,
    deshacer,
    respaldo,
    borrador,
    retomarBorrador,
    descartarBorrador,
  };

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Apaga el "generado" de los bordados cuya huella cambió. Devuelve el mismo
 *  arreglo si no hay nada que apagar, para no provocar otra vuelta. */
function desgenerar(ps: Partida[], llaves: ReadonlySet<string>): Partida[] {
  let tocado = false;
  const nuevas = ps.map((p) => ({
    ...p,
    renglones: p.renglones.map((r) => ({
      ...r,
      elecciones: Object.fromEntries(
        Object.entries(r.elecciones).map(([pos, el]) => {
          if (!el.generado || !llaves.has(llaveDeEleccion(p.id, r.sku, pos))) return [pos, el];
          tocado = true;
          return [pos, { ...el, generado: false }];
        }),
      ),
    })),
  }));
  return tocado ? nuevas : ps;
}

export function usePedido(): Ctx {
  const ctx = useContext(Contexto);
  if (!ctx) throw new Error("usePedido debe usarse dentro de <PedidoProvider>");
  return ctx;
}
