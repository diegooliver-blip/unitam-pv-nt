import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLlaveDeCambio } from "@/lib/motion";
import { FirmaCliente } from "@/components/FirmaCliente";
import { MarcaDemo } from "@/components/MarcaDemo";
import { BordadoParaTodas, InterruptorBordado } from "@/components/SeleccionBordado";
import { DocumentoPedido } from "@/components/DocumentoPedido";
import {
  ArrowLeft,
  Check,
  Home,
  ImageOff,
  Lock,
  Mail,
  PenLine,
  Printer,
  Store,
  Truck,
  CalendarClock,
  Wallet,
  FileText,
} from "lucide-react";
import { fotoDe } from "@/lib/fotos";
import { Consentimiento } from "@/components/flujo/Consentimiento";
import { DescargaPdf } from "@/components/flujo/DescargaPdf";
import { EntregaADiseno } from "@/components/flujo/EntregaADiseno";
import {
  arteConAjuste,
  arteDelLogotipo,
  claveDeArte,
  decisionesDe,
  fichasConArte,
  marcarReconstruccion,
  podarDecisiones,
  recordarArteVectorial,
  recordarEleccionDelArte,
  useDecisionesDelArte,
  type ArteParaDiseno,
} from "@/components/flujo/ficha-del-pedido";
import type { EntradaDelPdf } from "@/lib/pdf/entrada";
import { armarAltaDelLogotipo, entradaDesdeEleccion } from "@/lib/alta-nt/armar";
import type { AltaDeLogotipoNT, ImagenDelAlta } from "@/lib/alta-nt/contrato";
import { imagenParaElNT } from "@/lib/alta-nt/imagen";
import { tecnicaDelCompilador } from "@/components/erp/AjustarLogotipo";
import { POSICIONES_PREVIA } from "@/lib/bordado";
import {
  armarEvidencia,
  capturarPosicion,
  paramsDeLaFirma,
  revisarFirma,
  type EntradaDeBordado,
  type EntradaDeCaptura,
  type EntradaDeParams,
} from "@/lib/evidencia-preview";
import { nombreDeLogo, urlArteLogo } from "@/lib/logos-norte-url";
import { ESTATUS, PAQUETERIAS, SUCURSALES, formatoMXN } from "@/lib/datos-reales";
import { cargosDe, costoBordadoDe, usePedido } from "@/lib/pedido-erp";
import { precioDeUnBordado } from "@/lib/calculo";
import { importeDe, piezasDe, serviciosDe, subtotalPrendasDe } from "@/lib/calculo";
import { faltanDigitalizaciones, motivoDigitalizacion } from "@/lib/digitalizacion";
import { faltaExistencia, motivoExistencia, sinVerificar, sucursalEsLibre } from "@/lib/existencia";
import {
  estadoEntrega,
  fechaEntregaInvalida,
  formatoFecha,
  HAY_CATALOGO_DE_PLAZOS,
  hoyISO,
  motivoEntrega,
} from "@/lib/entrega-plazo";
import { anticipoDe, UMBRAL_ANTICIPO_MXN } from "@/lib/anticipo";
import { faltaParaCotizar, faltaParaPedido, PROSPECTO_VACIO } from "@/lib/cotizacion";
import { folioSugerido } from "@/lib/pedido-erp";
import { leerImporte } from "@/lib/centavos";
import { textoDelError } from "@/lib/pedido-solicitud";
import { faltaDomicilio, motivoDomicilio } from "@/lib/domicilio";
import { esMostrador } from "@/lib/sat";
import {
  bloqueosParaLevantar,
  hayBordado as hayBordadoEnPedido,
  revisarCierre,
} from "@/lib/cierre";
import { bordadosImposibles, falta3D, motivo3D } from "@/lib/limites-logo";
import { logotiposSinPrecio } from "@/lib/cotizacion-vida";
import {
  agregarPago,
  AVISO_CREDITO_SIN_VALIDAR,
  creditoImposible,
  esCredito,
  faltaParaCobrar,
  FORMAS_PAGO,
  formaDe,
  metodoDePago,
  pendienteDe,
  quitarPago,
  revisarPago,
  totalPagado,
  explicacionMetodo,
  type ClaveFormaPago,
  type Pago,
} from "@/lib/pago";

/** Id de un pago capturado: único en la vida de la pantalla. */
let pagosCapturados = 0;
const nuevoIdDePago = (medio: string): string =>
  `pg-${medio}-${Date.now().toString(36)}-${++pagosCapturados}`;

/** El cierre está (o va a estar) volviendo a trazar el vector de este arte. */
const esperandoVector = (a: ArteParaDiseno): boolean =>
  a.estado === "preparando" || (a.estado === "sin-portal" && a.reconstruible);

export function Paso4Cerrar({
  onAtras,
  onSiguienteCliente,
  onIrBordado,
}: {
  onAtras: () => void;
  /** Al estudio de bordado de esa prenda: la que se marcó con bordado y aún
   *  no lo tiene. Sin esto el cierre solo deja marcar, no bordar. */
  onIrBordado?: ((partidaId?: string) => void) | undefined;
  /** Volver al principio de la atención después de levantar el pedido.
   *
   *  ES OBLIGATORIA A PROPÓSITO. Antes este botón llamaba directo a
   *  `reiniciar()` del pedido, que limpia el documento pero no sabe nada de en
   *  qué momento está la pantalla. El folio se iba a null y el momento seguía
   *  siendo «cerrar», así que la tablet volvía a pintar el cierre —el de un
   *  pedido vacío, encima del que se acababa de mandar—. Reportado así: «le
   *  pongo nuevo pedido y me manda a seguir haciendo otro cierre del pedido
   *  que acaba de mandarse».
   *
   *  Limpiar el pedido y reponer la navegación son dos cosas, y quien sabe
   *  hacer las dos es `volverAlInicio()` en la ruta. Pedirla por prop —y no
   *  opcional— es lo que impide que el atajo vuelva a colarse. */
  onSiguienteCliente: () => void;
}) {
  const {
    encabezado: e,
    partidas,
    totales: t,
    opciones,
    toggle,
    entrega,
    setEntrega,
    setEncabezado,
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
    setPdfGenerado,
    pagos,
    setPagos,
    folio,
    confirmar,
    levantando,
    errorAlLevantar,
    levantado,
    avisoFirmaCaida,
    setEleccion,
  } = usePedido();
  const [verObs, setVerObs] = useState(false);
  const [cambio, setCambio] = useState(0);
  /* Formas de pago del ticket · Facturas/Venta Mostrador del ERP. Un cobro real
   * casi nunca es un solo medio: mitad efectivo, mitad tarjeta. Hasta hoy aqui
   * habia un unico campo de "monto recibido" que no decia COMO se pago. */
  const [medio, setMedio] = useState<ClaveFormaPago>("EF");
  const [importeTecleado, setImporteTecleado] = useState("");
  const [referencia, setReferencia] = useState("");
  const [rechazoPago, setRechazoPago] = useState<string | null>(null);
  /* La cotizacion es un pedido SIN COMPROMISO: no pide anticipo ni fecha, y
   * puede ir a nombre de un prospecto. En mostrador mucha gente entra solo a
   * preguntar precios, y hasta hoy la plataforma los obligaba a levantar un
   * pedido o irse con las manos vacias. */
  const [folioCotizacion, setFolioCotizacion] = useState<string | null>(null);
  const [firmando, setFirmando] = useState(false);
  const cajaFirma = useRef<HTMLElement | null>(null);
  const llaveFirma = useLlaveDeCambio(Boolean(firma));
  /* R24 · Sin la linea de digitalizacion el pedido no recibe seguimiento y
   * nadie se entera. En el sistema actual eso es un punto de falla silencioso;
   * aqui es una validacion dura: el pedido no se puede levantar. */
  const servicios = serviciosDe(partidas);
  const faltaDigi = faltanDigitalizaciones(
    partidas,
    servicios.map((x) => x.detalle),
  );

  /* R1 y R2 · Existencia, traducidas de ValidarInventario.cs del ERP.
   * La regla está completa y muerde en cuanto haya feed de inventario. Hoy no
   * lo hay, así que lo que sale es el conteo de renglones sin verificar: se
   * declara, no se finge. */
  const faltaStock = faltaExistencia(partidas, sucursalEsLibre(e.sucursal));
  const renglonesSinVerificar = sinVerificar(partidas);

  /* R9 · La fecha se acuerda en voz alta y hoy no queda registrada en ningun
   * lado. Aqui queda, y con la conformidad del cliente al lado: una fecha
   * prometida que nadie acepto es el reclamo que despues no se puede resolver. */
  const acuerdo = estadoEntrega(entrega);
  const faltaCotizar = faltaParaCotizar(e, PROSPECTO_VACIO, partidas);
  const faltaPedir = faltaParaPedido(e, PROSPECTO_VACIO, t);
  /* Si no es entrega local, el domicilio va completo o el pedido no sale. Una
   * caja sin direccion completa se va, regresa, y el flete se paga dos veces. */
  const faltaDir = faltaDomicilio(entrega);

  /* Prendas que no aceptan bordado y minimo de piezas del 3D. El ERP lo
   * frena antes de abrir la ventana; aqui frena el cierre.
   * Ver src/lib/limites-logo.ts */
  const bordadoImposible = bordadosImposibles(partidas);
  const sin3D = falta3D(partidas);

  /* Nada se regala: ni una prenda sin precio en la lista elegida, ni un
   * logotipo cuya variante no esta cotizada. Ver cierre.ts */
  const sinPrecioLogo = logotiposSinPrecio(partidas);
  const regaladas = partidas.flatMap((p) =>
    p.renglones
      .filter((r) => r.cantidad > 0 && r.precio <= 0)
      .map((r) => `${p.descripcion} ${r.talla}`),
  );
  const fechaMala = fechaEntregaInvalida(entrega.fechaEntrega);

  /* R26 · Umbral de anticipo, confirmado en los dos procesos documentados.
   * Hasta hoy la regla existia en codigo y no tenia donde aplicarse: el pedido
   * no tenia paso de cobro. El ERP si lo tiene (MontoApartado) y nuestro
   * encabezado tambien, solo que nadie lo capturaba. */
  const anticipo = anticipoDe(t.total);
  const pagado = totalPagado(pagos);
  /* Lo que se esta cobrando HOY. Por omision el anticipo minimo; los atajos lo
   * suben al total. No es lo mismo que lo ya capturado en formas de pago.
   *
   * SE GUARDA LA ELECCIÓN, NO EL MONTO. Antes se guardaba el número del botón
   * (`setObjetivo(t.total)`): si después cambiaba una cantidad, «Pago total»
   * seguía cobrando el total VIEJO y el pedido quedaba con un cobro que no era
   * ni el anticipo ni el total. Ahora el monto se deriva cada vez del total
   * vigente. */
  const [cobrarTotal, setCobrarTotal] = useState(false);
  const aCobrarHoy = cobrarTotal && anticipo.admiteAnticipo ? t.total : anticipo.montoMinimo;
  const pendiente = pendienteDe(aCobrarHoy, pagos);
  const cobroInsuficiente = pagado > 0 && pagado < anticipo.montoMinimo;

  /* Digitalizacion: el ERP exige logos relacionados y prohibe el credito
   * (UscVentaMostrador.cs:594 y :601). Aqui la digitalizacion SALE de los
   * logotipos del pedido, asi que lo que falta detectar es el arte sin clave. */
  const logosRelacionados = servicios.filter(
    (x) => x.detalle.logo.trim() || x.detalle.logoNombre.trim(),
  ).length;
  /* Se factura cuando hay RFC del cliente y no es el generico de mostrador. */
  const facturar = Boolean(e.rfc.trim()) && !esMostrador(e.rfc);
  const faltaCobro = faltaParaCobrar({
    aCobrar: aCobrarHoy,
    pagos,
    hayDigitalizacion: servicios.length > 0,
    logosRelacionados,
    regimenFiscal: e.regimenFiscal,
    facturar,
  });
  const noHayCredito = creditoImposible({
    hayDigitalizacion: servicios.length > 0,
    clienteRegistrado: e.registrado,
  });

  /** Un pago entra y el encabezado se entera: montoApartado es la suma, no un
   * numero tecleado aparte. */
  function asentarPagos(siguientes: Pago[]) {
    setPagos(siguientes);
    setEncabezado({ montoApartado: totalPagado(siguientes) });
  }

  function capturarPago() {
    /* Campo vacio = se cobra exactamente lo que falta. Es el caso comun en
     * mostrador y evita que un redondeo deje tres centavos pendientes
     * bloqueando el pedido. */
    /* «1.500,50» y «1,500.50» son mil quinientos cincuenta los dos. Antes el
     * primero se leía como $1.50 (`replace(/[^\d.]/g, "")`). Lo que no se
     * puede leer no se adivina: se dice. Ver `leerImporte` en centavos.ts. */
    const leido = importeTecleado.trim() ? leerImporte(importeTecleado) : pendiente;
    if (leido === null) {
      setRechazoPago("No se entiende ese importe. Escríbelo como 1500.50 o 1,500.50.");
      return;
    }
    const tecleado = leido;
    // El credito entra por el total, nunca por una parte (UscGridPagos.cs:62).
    const monto = medio === "CR" ? t.total : tecleado;
    const revision = revisarPago(medio, monto, medio === "CR" ? t.total : pendiente);
    if (revision.rechazo) {
      setRechazoPago(revision.rechazo.motivo);
      return;
    }
    setRechazoPago(null);
    setCambio(revision.cambio);
    asentarPagos(
      agregarPago(pagos, {
        /* Único aunque se quite y se vuelva a agregar: `pg${n + 1}` repetía
         * el id de un pago quitado y React confundía los renglones. */
        id: nuevoIdDePago(medio),
        clave: medio,
        importe: revision.aplica,
        referencia: referencia.trim(),
        autorizacion: "",
      }),
    );
    setImporteTecleado("");
    setReferencia("");
  }

  /* Un pedido con bordado necesita firma; uno sin bordado no tiene diseño que
   * aprobar, y pedirla sería un trámite inventado. */
  const hayBordado = hayBordadoEnPedido(partidas, opciones.incluirLogo);

  /* ═══ QUÉ SE ESTÁ FIRMANDO ══════════════════════════════════════════════
   *
   * El trazo probaba que alguien firmó. Esto prueba QUÉ firmó: los parámetros
   * del pedido en el instante del trazo, hasheados, y la imagen exacta que el
   * cliente tenía enfrente. Todo sale del pedido tal como está; lo que no
   * existe entra en `null` y se declara, nunca se rellena a ojo.
   *
   * LOS HILOS VAN VACÍOS Y ESO ES UN HUECO DECLARADO: el mapa de colores vive
   * hoy dentro del editor del bordado y no se guarda en la partida, así que no
   * hay nada honesto que hashear. En cuanto la partida lo lleve, entra aquí
   * sin tocar nada más. */
  const bordadosParaFirmar = useMemo<EntradaDeBordado[]>(
    () =>
      partidas.flatMap((p) =>
        p.renglones
          .filter((r) => r.cantidad > 0)
          .flatMap((r) =>
            Object.entries(r.elecciones)
              .filter(([, el]) => el.logo || el.texto.texto.trim())
              .map(([posicion, el]) => ({
                partida: p.id,
                sku: r.sku,
                talla: r.talla,
                posicion,
                logo: el.logo,
                tipo: el.tipo,
                tamano: el.arte?.claveTamano ?? "",
                anchoMm: el.arte?.anchoCm != null ? el.arte.anchoCm * 10 : null,
                altoMm: el.arte?.altoCm != null ? el.arte.altoCm * 10 : null,
                hilos: [],
                ...(el.nota ? { nota: el.nota } : {}),
                logoNombre: nombreDeLogo(el.logo, el.logoNombre, "Arte del cliente"),
              })),
          ),
      ),
    [partidas],
  );

  /** La partida del primer bordado: de ahí salen la tela y la foto que se
   *  captura. Con varias partidas se dice cuál, no se promedia. */
  const partidaDelBordado = useMemo(
    () => partidas.find((p) => p.id === bordadosParaFirmar[0]?.partida) ?? null,
    [partidas, bordadosParaFirmar],
  );

  const entradaDeParams = useMemo<EntradaDeParams>(
    () => ({
      bordados: bordadosParaFirmar,
      cantidades: partidas.flatMap((p) =>
        p.renglones
          .filter((r) => r.cantidad > 0)
          .map((r) => ({ sku: r.sku, talla: r.talla, cantidad: r.cantidad })),
      ),
      /* LA TELA ES UN HUECO DECLARADO: `datos-reales/negocio/telas.json` sigue
       * vacío, así que el tipo y el color salen de la partida y la procedencia
       * dice PENDIENTE en vez de fingir catálogo. */
      tela: {
        tipo: partidaDelBordado?.material || null,
        colorClave: partidaDelBordado?.color || null,
        colorHex: null,
        procedencia: "PENDIENTE",
      },
      /* LOS MONTOS LOS CALCULA LA TABLET Y SE DICE. La regla dura es que los
       * calcule el servidor; todavía no hay servidor, y el papel lo imprime. */
      total: {
        moneda: "MXN",
        subtotal: t.subtotal,
        tasaIva: t.tasaIva,
        iva: t.iva,
        total: t.total,
        origen: "calculado-en-la-tablet",
      },
      observaciones,
      agente: e.agente,
      fechaEntrega: entrega.fechaEntrega,
    }),
    [
      bordadosParaFirmar,
      partidas,
      partidaDelBordado,
      t,
      observaciones,
      e.agente,
      entrega.fechaEntrega,
    ],
  );

  /** La elección del primer bordado, tal como la dejó el ajuste. */
  const eleccionDelPrimero = useMemo(() => {
    const primero = bordadosParaFirmar[0];
    if (!primero || !partidaDelBordado) return null;
    return (
      partidaDelBordado.renglones.map((r) => r.elecciones[primero.posicion]).find(Boolean) ?? null
    );
  }, [bordadosParaFirmar, partidaDelBordado]);

  /* LA MEDIDA QUE FIRMA EL CLIENTE ES LA DEL AJUSTE (auditoría B13). Una sola
   * fuente —`arte.anchoCm` y `arte.altoCm` de la elección, lo mismo que se
   * hashea— y el mismo formato que la pantalla del ajuste: «8.0 × 5.6 cm». */
  const arteDelPrimero = arteConAjuste(eleccionDelPrimero);
  const medidaQueSeFirma =
    arteDelPrimero?.anchoCm != null && arteDelPrimero.altoCm != null
      ? `${arteDelPrimero.anchoCm.toFixed(1)} × ${arteDelPrimero.altoCm.toFixed(1)} cm`
      : null;

  /* LOS HILOS QUE SE LEYERON, NO UN CERO FIJO (auditoría B15). `hilos` de la
   * evidencia sigue vacío —es hueco declarado de la huella—, pero el mapa de
   * colores sí existe: en la elección o en lo decidido al armar. Sin mapa se
   * dice «sin registrar»; con mapa, su número real. */
  const mapaDelPrimero = bordadosParaFirmar[0]
    ? (eleccionDelPrimero?.mapaHilos ??
      decisionesDe(bordadosParaFirmar[0].partida, bordadosParaFirmar[0].posicion).mapa)
    : null;
  const hilosQueSeFirman = mapaDelPrimero ? mapaDelPrimero.areas.length : null;

  const paramsAhora = useMemo(() => paramsDeLaFirma(entradaDeParams), [entradaDeParams]);

  /** Las mismas piezas que recibe `BordadoEnLaPrenda`: la foto real del modelo
   *  cuando existe, el arte, el centro de la posición y el ancho en porcentaje.
   *  Sin medida real, `anchoPct` va en `null` y la captura no dibuja el
   *  bordado: mejor una captura sin él que una a un tamaño inventado. */
  const entradaDeCaptura = useMemo<EntradaDeCaptura>(() => {
    const primero = bordadosParaFirmar[0] ?? null;
    const pos = POSICIONES_PREVIA.find((x) => x.clave === primero?.posicion) ?? null;
    /* EL ARTE DEL CLIENTE VIAJA INCRUSTADO EN `logoNombre` —ver `onElegir` en
     * `Paso3Bordado`—; el del catálogo se pide por URL con su clave. */
    const eleccion = partidaDelBordado?.renglones
      .map((r) => r.elecciones[primero?.posicion ?? ""])
      .find(Boolean);
    const incrustado = (eleccion?.logoNombre ?? "").startsWith("data:")
      ? (eleccion?.logoNombre ?? null)
      : null;
    const src = incrustado ?? (primero?.logo ? urlArteLogo(primero.logo) : null);
    return {
      fotoSrc: partidaDelBordado ? (fotoDe(partidaDelBordado.modelo)?.principal ?? null) : null,
      bordadoSrc: src,
      posicion: { xPct: pos?.xPct ?? 50, yPct: pos?.yPct ?? 35 },
      anchoPct: pos?.anchoMaxPct ?? null,
    };
  }, [bordadosParaFirmar, partidaDelBordado]);

  /* ¿LA FIRMA QUE TENGO SIGUE VALIENDO? Se pregunta en cada render, no cuando
   * alguien se acuerda. Si algo de lo firmado cambió, el trazo se cae solo y la
   * pantalla dice qué cambió. */
  const revision = revisarFirma({
    firmadoCon: paramsFirmados,
    ahora: paramsAhora,
    hayTrazo: firma !== null,
  });
  const [avisoDeFirma, setAvisoDeFirma] = useState<string | null>(null);
  /* EN UN EFECTO DE MAQUETACIÓN, NO EN EL RENDER. Esto llamaba `setFirma` —el
   * estado de OTRO componente, el proveedor del pedido— en pleno render, que
   * React marca como error («Cannot update a component while rendering a
   * different component»). `useLayoutEffect` corre antes de pintar: el trazo
   * caído sigue sin llegar a verse como válido. Y mientras ese efecto no
   * corre, la firma ya vale como caída para el botón (`firmaVigente`). */
  const hayQueVolverAFirmar = revision.hayQueVolverAFirmar;
  const avisoDeLaRevision = revision.aviso;
  useLayoutEffect(() => {
    if (!hayQueVolverAFirmar) return;
    setAvisoDeFirma(avisoDeLaRevision);
    setFirma(null);
    setFirmando(false);
  }, [hayQueVolverAFirmar, avisoDeLaRevision, setFirma]);
  const firmaVigente = hayQueVolverAFirmar ? null : firma;

  /** El folio con el que se sella la evidencia mientras el pedido todavía no
   *  tiene el suyo. Se calcula UNA vez: si cambiara en cada render, el sello
   *  no valdría para cotejar nada. */
  const [folioProvisional] = useState(() => folioSugerido("EV"));
  const [capturando, setCapturando] = useState(false);

  /* FIRMAR ES, PRIMERO, GUARDAR LO QUE SE ESTÁ FIRMANDO. La captura de la
   * previsualización y el paquete de hashes se arman ANTES de pedir el trazo:
   * al revés, el cliente firmaría y después se decidiría qué fue lo firmado. */
  /* SI LA EVIDENCIA NO SE ARMA, NO SE ABRE EL RECUADRO. Antes un `finally`
   * abría la firma pasara lo que pasara: el cliente firmaba y no quedaba qué
   * fue lo firmado. Ahora el fallo se dice y el botón queda para reintentar. */
  const [errorFirma, setErrorFirma] = useState<string | null>(null);
  async function firmarElPedido() {
    setCapturando(true);
    setErrorFirma(null);
    try {
      const captura = await capturarPosicion(entradaDeCaptura);
      const armada = await armarEvidencia({ folioProvisional, captura, params: paramsAhora });
      setCapturaFirmada(captura);
      setEvidencia(armada);
      setFirmando(true);
      requestAnimationFrame(() =>
        cajaFirma.current?.scrollIntoView({ behavior: "smooth", block: "center" }),
      );
    } catch (err) {
      console.error(err);
      setErrorFirma(
        "No se pudo preparar la vista que va a firmar el cliente, así que todavía no se abre la firma. Vuelve a tocar el botón; si se repite, avisa a sistemas.",
      );
    } finally {
      setCapturando(false);
    }
  }

  /* Lo que impide levantar el pedido lo decide cierre.ts, no esta pantalla.
   * Antes eran diez condiciones dentro del `disabled` del botón, y el
   * checklist calculaba lo mismo por su lado: dos verdades del cierre que
   * podían desmentirse entre sí. Ahora la lista es una sola. */
  const impedimentos = bloqueosParaLevantar({
    encabezado: e,
    partidas,
    totales: t,
    entrega,
    firma: firmaVigente,
    evidencia,
    incluirLogo: opciones.incluirLogo,
    pagos,
    aCobrar: aCobrarHoy,
  });

  /* QUIÉN ATIENDE. Es un aviso de cierre.ts que solo se leía en la ficha del
   * costado, y en el iPad esa ficha ya no se pinta (auditoría C6). Se trae el
   * mismo punto, con su mismo texto, al cuerpo del cierre. */
  const avisoAgente =
    revisarCierre(e, partidas, t, entrega, firma, opciones.incluirLogo, pagos).find(
      (x) => x.id === "agente" && x.estado === "avisa",
    ) ?? null;

  const suc = SUCURSALES.find((s) => s.clave === e.sucursal);
  const inicial = ESTATUS.find((s) => s.codigo === "A1");

  /* LOS MONTOS SE MUESTRAN FIJOS (auditoría C10). Antes contaban hacia su
   * valor; en mostrador eso es una cifra que baila mientras el cliente la
   * lee en voz alta, y un número a medio contar parece un error de cobro. */

  /* ── LA FICHA DE LOGOTIPO, ARMADA DESDE ESTE PEDIDO ──────────────────────
   *
   * Una por logotipo, no una por prenda: el mismo emblema en cinco modelos es
   * un solo trabajo para Diseño con cinco posiciones. El puente vive en
   * `ficha-del-pedido.ts` y no recalcula nada —el ajuste contra el ERP lo hace
   * el mismo motor del estudio—, así que la ficha que se imprime y la que se
   * vio en pantalla no pueden decir cosas distintas.
   *
   * `useDecisionesDelArte` es lo que hace que la decisión del fondo y los
   * hilos leídos en el momento de armar lleguen hasta aquí. */
  const decididoDelArte = useDecisionesDelArte();
  /* `decididoDelArte` entra en las dependencias a propósito, y el linter no
   * puede verlo: la ficha SÍ depende de él —el fondo y los hilos salen de ahí—
   * pero no se lee dentro del cuerpo. Sin esta dependencia, volver a armar,
   * decidir el fondo y regresar dejaba la ficha calculada de antes, porque las
   * partidas no cambian al decidir un fondo. */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const conArte = useMemo(() => fichasConArte(partidas), [partidas, decididoDelArte]);
  /* La ficha y su arte salen emparejados de `fichasConArte` y se separan aquí
   * sólo para pasarlos; no se vuelven a casar por índice en ningún otro lado. */
  const fichas = useMemo(() => conArte.map((f) => f.ficha), [conArte]);
  const artes = useMemo(() => conArte.map((f) => f.arte), [conArte]);

  /* ── EL VECTOR QUE SE PERDIÓ, SE VUELVE A TRAZAR ─────────────────────────
   *
   * El vector del camino automático vive en memoria (`ficha-del-pedido.ts`)
   * y una recarga o un borrador retomado lo pierden aunque la foto siga en el
   * pedido. Aquí se vuelve a correr LA MISMA cuenta del camino automático
   * (`vectorAutomatico`) sobre esa foto, sin pedirle nada a nadie: el cierre
   * dice «preparando el vector» mientras tanto. Si el trazo no sale, se anota
   * `null` y la pantalla dice «sin vectorizar» con su motivo, que es la
   * verdad.
   *
   * UNA VEZ POR ARTE: la clave es la del arte, no la del lugar, y el mismo
   * emblema a dos tamaños se traza una sola vez —el otro lo toma por arte—.
   * El pipeline entra con `import()`: el cierre no lo carga si no hace falta. */
  const retrazados = useRef<Set<string>>(new Set());
  useEffect(() => {
    podarDecisiones(partidas.map((p) => p.id));
  }, [partidas]);
  useEffect(() => {
    for (const { arte, logotipo } of conArte) {
      if (arte.estado !== "sin-portal" || !arte.reconstruible) continue;
      const clave = claveDeArte(logotipo.eleccion);
      const uso = logotipo.usos[0];
      const foto =
        logotipo.usos.map((u) => u.eleccion.arte?.proceso?.recibida).find(Boolean) ??
        arteDelLogotipo(logotipo.eleccion);
      if (retrazados.current.has(clave) || !uso || !foto) continue;
      retrazados.current.add(clave);
      marcarReconstruccion(clave, true);
      const medida = arteConAjuste(logotipo.eleccion);
      void (async () => {
        try {
          const { vectorAutomatico } = await import("@/lib/vector/vector-por-omision");
          const r = await vectorAutomatico(foto, uso.posicion, medida);
          if (r.eleccion) recordarEleccionDelArte(uso.partida.id, uso.posicion, r.eleccion);
          recordarArteVectorial(uso.partida.id, uso.posicion, r.vector);
        } catch {
          /* La foto no se pudo leer: «sin vectorizar», dicho, no un silencio. */
          recordarArteVectorial(uso.partida.id, uso.posicion, null);
        } finally {
          marcarReconstruccion(clave, false);
        }
      })();
    }
  }, [conArte]);

  /* ── EL ALTA PARA EL NT, DE CADA LOGOTIPO ────────────────────────────────
   *
   * Todo logotipo con arte sale del cierre con su alta armada: el JPG de 350
   * px del arte trabajado, la medida, el aro, la clave de tamaño, los hilos y
   * el contorno, con las reglas del ERP ya corridas. Es el MISMO armador que
   * /logotipo (`alta-nt/armar.ts`), así que el mismo arte da la misma alta en
   * los dos lados. Se arma DESPUÉS de que el vector se vuelve a trazar: un
   * logotipo que todavía está «preparando» no se da por listo a medias.
   *
   * Viaja con el pedido (`entradaDelPdf.logotipos[].altaNT`) para mandarse el
   * día que el endpoint exista; hoy no se manda a ningún lado. */
  const [jpgs, setJpgs] = useState<Record<string, { img: ImagenDelAlta | null; fallo?: string }>>(
    {},
  );
  const jpgPedidos = useRef<Set<string>>(new Set());
  useEffect(() => {
    for (const { arte, logotipo } of conArte) {
      if (arte.estado === "catalogo" || esperandoVector(arte)) continue;
      const png = arteDelLogotipo(logotipo.eleccion);
      const clave = claveDeArte(logotipo.eleccion);
      if (!png || jpgPedidos.current.has(clave)) continue;
      jpgPedidos.current.add(clave);
      imagenParaElNT(png).then(
        (img) => setJpgs((m) => ({ ...m, [clave]: { img } })),
        (err: unknown) =>
          setJpgs((m) => ({
            ...m,
            [clave]: {
              img: null,
              fallo: `No se pudo preparar el JPG del NT: ${err instanceof Error ? err.message : String(err)}`,
            },
          })),
      );
    }
  }, [conArte]);
  const altasNT = useMemo<(AltaDeLogotipoNT | null | "catalogo")[]>(
    () =>
      conArte.map(({ arte, logotipo }) => {
        if (arte.estado === "catalogo") return "catalogo";
        if (esperandoVector(arte)) return null;
        const png = arteDelLogotipo(logotipo.eleccion);
        const jpg = jpgs[claveDeArte(logotipo.eleccion)];
        if (png && !jpg) return null;
        const notas = [
          ...new Set(logotipo.usos.map((u) => (u.eleccion.nota ?? "").trim()).filter(Boolean)),
        ];
        /* El nombre para el NT lo teclea quien atiende (`ListoParaElNT`) y se
         * guarda en cada uso del logotipo. Sin nombre no se inventa uno: el
         * alta lo reporta como error. */
        const descripcion =
          logotipo.usos.map((u) => (u.eleccion.descripcion ?? "").trim()).find(Boolean) ?? "";
        return armarAltaDelLogotipo(
          entradaDesdeEleccion(logotipo.eleccion, {
            cliente: {
              clave: e.clienteClave,
              esMostrador: esMostrador(e.rfc) || e.tipoPersona === "mostrador",
            },
            sucursal: e.sucursal,
            usuario: e.agente,
            tipo: tecnicaDelCompilador(logotipo.eleccion.tipo),
            imagen: jpg?.img ?? null,
            motivoSinImagen:
              jpg?.fallo ?? "El pedido no guarda el arte trabajado de este logotipo.",
            ...(notas.length ? { observacion: notas.join(" · ") } : {}),
            descripcion,
          }),
        );
      }),
    [conArte, jpgs, e],
  );

  /* ── EL DOCUMENTO QUE SE LLEVA EL CLIENTE ────────────────────────────────
   *
   * LO QUE NO EXISTE VA EN `null` Y EL PDF LO IMPRIME COMO PENDIENTE. El
   * `ArteVectorial` se queda hoy dentro del portal del logotipo y no llega al
   * pedido; el trazo en vectores no existe porque `FirmaCliente` guarda un
   * PNG. Los dos se declaran, no se rellenan a ojo.
   *
   * LOS MONTOS LOS CALCULA LA TABLET, y el documento lo dice: `params` lleva
   * `origen: "calculado-en-la-tablet"`. Cuando haya servidor de cotización,
   * aquí entra su respuesta y la marca cambia sola. */
  const entradaDelPdf = useMemo<EntradaDelPdf | null>(() => {
    if (!folio) return null;
    return {
      folio,
      emitidoEn: new Date().toISOString(),
      encabezado: e,
      partidas,
      opciones,
      entrega,
      observaciones,
      cotizacion: {
        etiqueta: "Pedido levantado en mostrador",
        totales: t,
        partidas: partidas.map((p) => ({
          modelo: p.modelo,
          descripcion: p.descripcion,
          piezas: piezasDe(p),
          prendas: subtotalPrendasDe(p),
          bordados: opciones.incluirLogo ? costoBordadoDe(p) : 0,
          cargos: cargosDe(p).map((c) => ({ concepto: c.concepto, monto: c.monto })),
          importe: importeDe(p, opciones),
        })),
        fallas: [],
        preciosCorregidos: false,
      },
      params: paramsFirmados,
      /* TODAS las fichas, no la primera: el PDF repite la sección de la
       * transformación por cada logotipo. Y EL ARTE YA VIAJA CON ELLAS: el
       * vector del portal llega al cierre, así que la sección se imprime con
       * lo que de verdad se trazó. Sigue en `null` cuando no hubo vector —ruta
       * de escape, o un arte que no pasó por el portal—, y ahí el documento lo
       * imprime como pendiente en vez de callarlo. */
      logotipos: conArte.map(({ ficha, arte, proceso }, i) => ({
        ficha,
        /* El alta para el NT, lista para mandarse cuando haya endpoint. */
        altaNT: typeof altasNT[i] === "object" ? altasNT[i] : null,
        arte: arte.estado === "vector" ? arte.arte : null,
        /* Lo que llegó, cómo quedó y cómo se va a bordar: la sección de la
         * transformación lo imprime; sin proceso, lo dice con una línea. */
        proceso,
      })),
      evidencia,
      consentimiento,
      firmaPng: firma,
      trazoSvg: null,
      simulacion: null,
    };
  }, [
    folio,
    e,
    partidas,
    opciones,
    entrega,
    observaciones,
    t,
    paramsFirmados,
    evidencia,
    consentimiento,
    firma,
    conArte,
    altasNT,
  ]);

  /* AL LEVANTAR, EL FOLIO SE VE (auditoría B8). «Levantar el pedido» está al
   * fondo de un cierre largo; al cambiar al comprobante, el scroll se quedaba
   * abajo y «Pedido levantado» con su folio quedaban fuera de la vista. */
  const avisoLevantado = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    if (!folio) return;
    avisoLevantado.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [folio]);

  if (folio) {
    return (
      <>
        <DocumentoPedido
          folio={folio}
          encabezado={e}
          partidas={partidas}
          totales={t}
          entrega={entrega}
          observaciones={observaciones}
          firma={firma}
          pagos={pagos}
        />
        {/* SIN AURORA (auditoría C20): el degradado del folio se animaba en
         * bucle infinito detrás del comprobante, gastando la tablet y
         * distrayendo del folio, que es lo que hay que leer aquí. */}
        <div className="mx-auto w-full max-w-lg text-center">
          {/* El check se DIBUJA, no aparece de golpe: es la prueba visual de
           * que el pedido ya quedó, no un ícono decorativo cualquiera. */}
          <span className="pop-in mx-auto grid size-16 place-items-center rounded-full bg-success/15">
            <svg viewBox="0 0 24 24" className="size-9" fill="none" aria-hidden>
              <path
                d="M4 12.5 9.5 18 20 6.5"
                stroke="var(--success)"
                strokeWidth={2.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="draw-stroke"
                style={{ ["--largo" as string]: "26" }}
              />
            </svg>
          </span>
          <h2
            ref={avisoLevantado}
            className="mt-5 scroll-mt-24 font-display text-3xl font-semibold text-foreground"
          >
            Pedido levantado
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Entrégale el comprobante al cliente y despáchalo.
          </p>

          {/* Ya estamos sobre la hoja de papel: el comprobante no necesita
           * otra caja encima de la caja. Un divisor y la jerarquía
           * tipográfica bastan para separarlo del encabezado. */}
          <div
            className="entra-escena mt-6 border-t border-border pt-5 text-left"
            style={{ ["--i" as string]: "1" }}
          >
            <p className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
              Folio
            </p>
            <p className="pop-in font-mono text-xl font-bold break-all text-foreground">{folio}</p>
            <dl className="mt-4 space-y-1.5 border-t border-border pt-4 text-sm">
              {(
                [
                  ["Cliente", e.cliente],
                  ["Sucursal", `${suc?.clave} · serie ${suc?.serie}`],
                  ["Piezas", String(t.prendas)],
                  ["Estatus", inicial?.nombre ?? "ABIERTO"],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="truncate font-semibold text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
            {/* EL TOTAL DEL SERVIDOR, no el de la tablet: es el que quedó
             * guardado con el folio. Coinciden al centavo o no habría folio. */}
            <p className="mt-4 border-t-2 border-foreground/15 pt-4 font-display text-4xl font-black tracking-tight tabular-nums text-foreground">
              {formatoMXN(levantado?.montos.total ?? t.total)}
            </p>
            {levantado && !levantado.almacen.durable && (
              <p
                role="status"
                data-testid="almacen-no-durable"
                className="mt-3 rounded-xl border border-warning bg-warning/10 px-3 py-2 text-[11px] leading-snug font-semibold text-warning-foreground"
              >
                Folio de prueba. {levantado.almacen.motivo}
              </p>
            )}
          </div>

          {/* LO QUE SE LLEVA DISEÑO. Va ANTES de los botones porque es parte
           * de lo que el pedido dejó, no una acción más: los botones cierran
           * la pantalla —el último es «Siguiente cliente»— y lo que se lee
           * después de la salida no se lee. Con un pedido sin logotipo no se
           * dibuja nada. */}
          <EntregaADiseno
            fichas={fichas}
            artes={artes}
            altas={altasNT}
            cliente={e.cliente}
            folio={folio}
            descripciones={conArte.map(
              ({ logotipo }) =>
                logotipo.usos.map((u) => (u.eleccion.descripcion ?? "").trim()).find(Boolean) ?? "",
            )}
            onDescripcion={(i, valor) => {
              /* En CADA uso del logotipo: es un solo arte en varias prendas y
               * un solo nombre en el NT. `soloEsta` para no tocar otras tallas
               * que lleven otro logotipo en la misma posición. */
              for (const u of conArte[i]?.logotipo.usos ?? [])
                setEleccion(u.partida.id, u.renglon.sku, u.posicion, { descripcion: valor }, true);
            }}
          />

          <div
            className="entra-escena mt-5 flex flex-wrap gap-2"
            style={{ ["--i" as string]: "3" }}
          >
            <button
              type="button"
              onClick={() => window.print()}
              className="touch press inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
            >
              <Printer className="size-4" />
              Imprimir
            </button>
            {/* IMPRIMIR SACA LA HOJA DE LA SUCURSAL; ESTO ENTREGA EL ARCHIVO
             * DEL CLIENTE. Son dos cosas distintas y por eso son dos botones.
             * La huella del PDF se guarda fuera del documento: un archivo no
             * puede contener su propio hash. */}
            {entradaDelPdf && (
              <div className="w-full">
                <DescargaPdf
                  entrada={entradaDelPdf}
                  onGenerado={(pdf) =>
                    setPdfGenerado({
                      sha256: pdf.sha256Pdf,
                      bytes: pdf.bytes,
                      en: new Date().toISOString(),
                    })
                  }
                />
              </div>
            )}
            {e.correo && (
              <button
                type="button"
                className="touch press inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
              >
                <Mail className="size-4" />
                Enviar
              </button>
            )}
            <button
              type="button"
              onClick={onSiguienteCliente}
              className="touch press cta-primario inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 text-base font-bold text-primary-foreground"
            >
              <Home className="size-5" />
              Siguiente cliente
            </button>
          </div>

          <p
            className="entra-escena mt-4 text-[11px] leading-snug text-warning-foreground"
            style={{ ["--i" as string]: "4" }}
          >
            El envío al sistema interno (NT) queda pendiente: el contrato de campos del NT sigue sin
            confirmar.{" "}
            {levantado?.almacen.durable
              ? "El pedido y su folio ya quedaron guardados en el servidor."
              : "El pedido quedó en el servidor de prueba, que no lo conserva."}
          </p>
        </div>
      </>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <header>
        <h2 className="mt-1 font-display text-3xl font-semibold text-foreground sm:text-4xl">
          {hayBordado ? "Revisa tu bordado y cierra" : "Revisa y cierra"}
        </h2>
        <p className="mt-1.5 max-w-lg text-sm text-muted-foreground">
          {hayBordado
            ? "Todo en una sola pantalla: lo que se va a bordar, la entrega, la firma y el cierre. Lo que firma el cliente es exactamente esto."
            : "Revisa el desglose con el cliente, define la entrega y levanta el pedido."}
        </p>
      </header>

      {/* La firma se cae cuando cambia lo que el cliente vio (store). Se dice
       * en mostrador para que se vuelva a generar, firmar y confirmar. */}
      {avisoFirmaCaida && (
        <p
          role="status"
          className="mt-4 rounded-xl border border-warning bg-warning/12 px-3 py-2.5 text-sm leading-snug font-semibold text-warning-foreground"
        >
          {avisoFirmaCaida}
        </p>
      )}

      {avisoAgente && (
        <p
          role="status"
          className="mt-4 rounded-xl border border-warning bg-warning/10 px-3 py-2.5 text-[11px] leading-snug text-warning-foreground"
        >
          <span className="font-bold">{avisoAgente.titulo}.</span> {avisoAgente.detalle}
        </p>
      )}

      {/* Desglose por partida y por talla */}
      <ul className="mt-5 space-y-3 [&>li]:stagger">
        {partidas.map((p, iP) => {
          const prendas = subtotalPrendasDe(p);
          const bordado = costoBordadoDe(p);
          const foto = fotoDe(p.modelo);
          return (
            <li
              key={p.id}
              className="surface rounded-2xl px-4 py-4"
              style={{ ["--i" as string]: String(iP) }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  {/* La foto real de la prenda: el cliente reconoce lo que
                   * pidió por la imagen, no por el modelo de 13 caracteres. */}
                  <span className="block w-14 shrink-0 overflow-hidden rounded-lg border border-border bg-secondary">
                    <span className="block aspect-[3/4]">
                      {foto ? (
                        <img
                          src={foto.mini}
                          alt=""
                          ref={(el) => {
                            if (el?.complete) el.dataset["cargada"] = "true";
                          }}
                          onLoad={(ev) => {
                            (ev.currentTarget as HTMLImageElement).dataset["cargada"] = "true";
                          }}
                          className="foto-lazy size-full object-cover"
                        />
                      ) : (
                        <span className="grid size-full place-items-center">
                          <ImageOff className="size-4 text-muted-foreground/60" />
                        </span>
                      )}
                    </span>
                  </span>
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-bold text-primary">{p.modelo}</p>
                    <p className="text-sm font-bold text-foreground">{p.descripcion}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.color || "—"} · lista {p.lista}
                    </p>
                    {/* Lleva / no lleva: la misma pieza que en el carrito. */}
                    <InterruptorBordado partida={p} onPersonalizar={onIrBordado} />
                  </div>
                </div>
                <p className="font-display text-lg font-bold tabular-nums text-foreground">
                  {formatoMXN(prendas)}
                </p>
              </div>

              <ul className="mt-3 space-y-1.5">
                {p.renglones
                  .filter((r) => r.cantidad > 0)
                  .map((r) => {
                    /* CON LA CLAVE DE LA POSICIÓN, no solo con la elección:
                     * de ella sale qué artículo cobra un texto. Ver
                     * `precioDeUnBordado` en calculo.ts. */
                    const bs = Object.entries(r.elecciones).filter(
                      ([, e]) => e.logo || e.texto.texto.trim(),
                    );
                    return (
                      /* SIN CAJA PROPIA: esta partida ya es una tarjeta
                       * (.surface); ponerle un borde y un fondo propio a cada
                       * renglón adentro apilaba tarjeta sobre tarjeta. Un
                       * divisor superior, como en DetalleDeBordados para estos
                       * mismos datos, alcanza para separar un renglón del
                       * siguiente. */
                      <li
                        key={r.sku}
                        className="border-t border-border/60 pt-1.5 text-[11px] first:border-t-0 first:pt-0"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-bold text-foreground">
                            {r.cantidad} × {r.talla}
                            {r.recorte && (
                              <span className="ml-1.5 font-semibold text-warning-foreground">
                                manga recortada
                              </span>
                            )}
                          </span>
                          <span className="tabular-nums text-muted-foreground">
                            {formatoMXN(r.cantidad * r.precio)}
                          </span>
                        </div>
                        {bs.length > 0 && (
                          <ul className="mt-0.5 space-y-0.5 text-muted-foreground">
                            {bs.map(([clave, bo]) => (
                              <li key={clave} className="flex items-center gap-1.5">
                                {bo.modo === "imagen" && bo.logo && (
                                  <img
                                    src={
                                      bo.arteDelCliente && bo.logoNombre.startsWith("data:")
                                        ? bo.logoNombre
                                        : urlArteLogo(bo.logo)
                                    }
                                    alt=""
                                    loading="lazy"
                                    onError={(ev) => {
                                      (ev.currentTarget as HTMLImageElement).style.visibility =
                                        "hidden";
                                    }}
                                    className="size-6 shrink-0 rounded border border-border bg-white object-contain p-0.5"
                                  />
                                )}
                                <span className="min-w-0 flex-1">
                                  {bo.modo === "texto"
                                    ? `“${bo.texto.texto}”`
                                    : nombreDeLogo(bo.logo, bo.logoNombre)}
                                  {bo.modo === "texto"
                                    ? ` · ${bo.texto.altoLetraCm} cm de letra`
                                    : ` · ${bo.tipo} ${bo.tamano}`}{" "}
                                  ·{" "}
                                  <span className="font-semibold">
                                    {/* LA LISTA DE LA PARTIDA, no la del encabezado: es
                                     * con la que cobra `costoBordadoDe`. Con dos
                                     * partidas en listas distintas, el renglón decía
                                     * un precio y el subtotal sumaba otro. */}
                                    {formatoMXN(precioDeUnBordado(bo, clave, p.lista) * r.cantidad)}
                                  </span>
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
              </ul>

              {bordado > 0 && (
                <p className="mt-2 flex justify-between border-t border-border pt-2 text-xs">
                  <span className="text-muted-foreground">Bordados de esta partida</span>
                  <span className="font-bold tabular-nums">{formatoMXN(bordado)}</span>
                </p>
              )}

              {cargosDe(p).map((c) => (
                <div
                  key={c.concepto}
                  className="mt-1.5 flex justify-between gap-3 text-xs text-warning-foreground"
                >
                  <span>
                    {c.concepto}
                    {c.demo && <MarcaDemo que={c.concepto} />}
                  </span>
                  <span className="font-semibold tabular-nums">{formatoMXN(c.monto)}</span>
                </div>
              ))}
            </li>
          );
        })}
      </ul>

      {/* QUÉ PRENDAS LLEVAN BORDADO, y el mismo para todas, adaptado por
       * familia. Cambiar cualquiera de las dos cosas tira la firma. */}
      <div className="mt-4">
        <BordadoParaTodas onPersonalizar={onIrBordado} />
      </div>

      {/* Servicios del pedido · R24 y R25.
       * No son de la partida: la digitalizacion se cobra una vez por tamano de
       * logotipo en todo el pedido, aunque el mismo logo vaya en cinco prendas. */}
      {servicios.length > 0 && (
        <section className="mt-5 rounded-xl border border-border bg-card p-3.5">
          <h3 className="text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
            Servicios del pedido
          </h3>
          <ul className="mt-2 space-y-1.5">
            {servicios.map((x) => (
              <li key={x.concepto} className="flex justify-between gap-3 text-xs">
                <span className="min-w-0">
                  <span className="font-semibold text-foreground">{x.concepto}</span>
                  {x.detalle.prendas > 1 && (
                    <span className="block text-[11px] text-muted-foreground">
                      Va en {x.detalle.prendas} prendas y se cobra una sola vez: la digitalización
                      es por tamaño de logotipo, no por prenda.
                    </span>
                  )}
                </span>
                <span className="shrink-0 font-bold tabular-nums">{formatoMXN(x.monto)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* R1 · Existencia sin verificar: se declara en el pedido que el cliente
       * revisa, no se descubre al intentar guardar como en el ERP. */}
      {renglonesSinVerificar > 0 && (
        <p className="mt-3 rounded-xl border border-warning bg-warning/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-warning-foreground">
          <span className="font-bold">Existencia sin verificar.</span> No hay conexión con el
          inventario del ERP, así que la disponibilidad de{" "}
          {renglonesSinVerificar === 1 ? "una talla" : `${renglonesSinVerificar} tallas`} de este
          pedido no se pudo consultar. Confírmala con almacén antes de prometer la entrega.
        </p>
      )}

      {/* Entrega */}
      <section className="mt-5">
        <h3 className="mb-2 text-sm font-bold text-foreground">Entrega</h3>

        {/* R9 · Fecha de entrega con la conformidad del cliente. */}
        <div
          className={`mb-3 rounded-xl border p-3.5 ${
            acuerdo === "acordada"
              ? "border-success/40 bg-success/5"
              : acuerdo === "sin-conformidad"
                ? "border-warning bg-warning/10"
                : "border-border bg-card"
          }`}
        >
          <div className="flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-foreground">
                <CalendarClock className="size-3.5 text-muted-foreground" />
                Fecha de entrega
              </span>
              <input
                type="date"
                min={hoyISO()}
                value={entrega.fechaEntrega}
                onChange={(ev) =>
                  // Cambiar la fecha tira la conformidad: el cliente acepto UNA
                  // fecha, no cualquiera.
                  setEntrega({ fechaEntrega: ev.target.value, fechaAceptada: false })
                }
                className="min-h-12 rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
              />
            </label>

            {entrega.fechaEntrega && (
              <label className="press flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-card px-3.5">
                <input
                  type="checkbox"
                  checked={entrega.fechaAceptada}
                  onChange={() => setEntrega({ fechaAceptada: !entrega.fechaAceptada })}
                  className="size-4 accent-[var(--primary)]"
                />
                <span className="text-xs font-bold text-foreground">
                  El cliente aceptó esta fecha
                </span>
              </label>
            )}
          </div>

          {fechaMala && (
            <p role="alert" className="mt-2 text-[11px] font-bold text-destructive">
              {fechaMala}
            </p>
          )}
          {entrega.fechaEntrega ? (
            <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
              {acuerdo === "acordada" ? (
                <>
                  Acordado:{" "}
                  <span className="font-semibold text-foreground">
                    {formatoFecha(entrega.fechaEntrega)}
                  </span>
                  . Queda registrado en el pedido.
                </>
              ) : (
                <span className="font-semibold text-warning-foreground">
                  {motivoEntrega(entrega)}
                </span>
              )}
            </p>
          ) : (
            <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
              Consulta la carga de bordado y dile la fecha en voz alta.{" "}
              {!HAY_CATALOGO_DE_PLAZOS && (
                <span className="text-warning-foreground">
                  Los plazos por sucursal del ERP todavía no están cargados, así que la fecha se
                  captura a mano.
                </span>
              )}
            </p>
          )}
        </div>

        <div className="flex gap-2">
          {(
            [
              ["TIENDA", "Recoge en tienda", Store],
              ["DOMICILIO", "Envío a domicilio", Truck],
            ] as const
          ).map(([tipo, etiqueta, Icono]) => (
            <button
              key={tipo}
              type="button"
              onClick={() => setEntrega({ tipo })}
              className={`press inline-flex flex-1 items-center justify-center gap-2 rounded-xl border py-3.5 text-sm font-bold ${
                entrega.tipo === tipo
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              <Icono className="size-4" />
              {etiqueta}
            </button>
          ))}
        </div>

        {/* CERRADO NO ASOMA NADA (auditoría B26). El hijo directo de
         * `.disclose` es el que se colapsa a 0fr; con el borde, el relleno y
         * el margen puestos en él, su altura mínima dejaba ver la casilla
         * «CALLE». Van un nivel adentro, como en Paso1Cliente, y cerrado es
         * `inert` para que el dedo o el tabulador no caigan en un campo oculto. */}
        <div className="disclose" data-abierto={entrega.tipo === "DOMICILIO"}>
          <div inert={entrega.tipo !== "DOMICILIO"}>
            <div className="mt-3 grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
              {(
                [
                  ["calle", "Calle", true],
                  ["numExt", "Núm. Ext.", false],
                  ["numInt", "Núm. Int.", false],
                  ["colonia", "Colonia", false],
                  ["codigoPostal", "C.P. (5 dígitos)", false],
                  ["municipio", "Municipio", false],
                  ["estado", "Estado", false],
                  ["atencionA", "Atención a", false],
                  ["telefono", "Teléfono", false],
                ] as const
              ).map(([k, etiqueta, ancho]) => (
                <label key={k} className={ancho ? "sm:col-span-2" : undefined}>
                  <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                    {etiqueta}
                  </span>
                  <input
                    value={entrega[k]}
                    onChange={(ev) => setEntrega({ [k]: ev.target.value })}
                    className={`w-full rounded-lg border bg-background px-2.5 py-2 text-sm outline-none focus:border-primary ${
                      faltaDir.some((f) => f.campo === k) ? "border-warning" : "border-input"
                    }`}
                  />
                </label>
              ))}
              {faltaDir.length > 0 && (
                <p
                  role="alert"
                  className="sm:col-span-2 rounded-lg border border-warning bg-warning/10 px-2.5 py-2 text-[11px] font-semibold leading-snug text-warning-foreground"
                >
                  {motivoDomicilio(faltaDir)}
                </p>
              )}
              <label className="sm:col-span-2">
                <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                  Paquetería
                </span>
                <select
                  value={entrega.paqueteria}
                  onChange={(ev) => setEntrega({ paqueteria: ev.target.value })}
                  className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-sm outline-none focus:border-primary"
                >
                  {PAQUETERIAS.map((p) => (
                    <option key={p.valor} value={p.valor}>
                      {p.valor}
                    </option>
                  ))}
                </select>
              </label>
              <div className="rounded-lg border border-dashed border-border bg-secondary/60 px-3 py-2 sm:col-span-2">
                <p className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
                  <Lock className="size-3" />
                  Fletes a cobrar
                </p>
                <p className="font-display text-base font-semibold text-foreground">—</p>
                <p className="text-[11px] leading-snug text-warning-foreground">
                  Pendiente: faltan el peso por prenda y la tarifa de flete por zona.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Totales */}
      <section className="surface mt-5 rounded-2xl px-4 py-4">
        <dl className="space-y-1.5 text-sm">
          {(
            [
              ["Prendas", formatoMXN(t.subtotalPrendas)],
              ...(t.subtotalBordados
                ? [["Bordados", formatoMXN(t.subtotalBordados)] as const]
                : []),
              ...(t.cargos ? [["Cargos", formatoMXN(t.cargos)] as const] : []),
              ["Sub Total", formatoMXN(t.subtotal)],
              [`IVA ${(t.tasaIva * 100).toFixed(0)} %`, formatoMXN(t.iva)],
            ] as ReadonlyArray<readonly [string, string]>
          ).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-semibold tabular-nums text-foreground">{v}</dd>
            </div>
          ))}
        </dl>
        {/* El total no es un renglón más: lleva su propio peso tipográfico
         * y un divisor marcado, para que la vista aterrice ahí. */}
        <div className="mt-3 flex items-baseline justify-between gap-3 border-t-2 border-foreground/15 pt-4">
          <p className="text-xs font-bold tracking-wider text-muted-foreground uppercase">Total</p>
          <p className="font-display text-4xl font-black tracking-tight tabular-nums text-foreground">
            {formatoMXN(t.total)}
          </p>
        </div>
        <div className="mt-3 grid gap-2 border-t border-border pt-3 text-xs sm:grid-cols-2">
          {(
            [
              [
                "ivaDesglosado",
                "Mostrar el IVA aparte",
                "El cliente ve prendas e IVA en renglones distintos.",
              ],
              [
                "surtirParcial",
                "Se puede entregar incompleto",
                "Si falta una talla, el resto se entrega y lo demás queda pendiente.",
              ],
              [
                "prendasDanadas",
                "Incluye prendas con detalle",
                "Se marca cuando el pedido lleva prenda de segunda a precio acordado.",
              ],
              [
                "incluirCinta",
                "Cobrar la cinta",
                "Suma al total el costo de las cintas reflejantes de la partida.",
              ],
            ] as const
          ).map(([k, etiqueta, ayuda]) => (
            <label
              key={k}
              className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-md border border-border bg-card px-3 py-2"
            >
              <input
                type="checkbox"
                checked={opciones[k]}
                onChange={() => toggle(k)}
                className="mt-0.5 size-4 shrink-0 accent-[var(--azure)]"
              />
              <span className="min-w-0">
                <span className="block font-semibold text-foreground">{etiqueta}</span>
                <span className="block text-[11px] leading-snug text-muted-foreground">
                  {ayuda}
                </span>
              </span>
            </label>
          ))}
        </div>
      </section>

      {/* R26 y Facturas/Venta Mostrador · Lo que se cobra hoy y CON QUÉ.
       *
       * Antes aquí había un solo campo, "monto recibido", que no decía cómo se
       * pagó. El ticket del ERP admite varias formas de pago a la vez, cada una
       * con su referencia, y el método de pago (PUE/PPD) no se elige: lo pone
       * el crédito. Ver src/lib/pago.ts */}
      {t.total > 0 && (
        <section className="mt-5 rounded-2xl border border-border bg-card p-4">
          <h3 className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
            <Wallet className="size-3.5" />
            Qué se cobra hoy
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {anticipo.explicacion}
          </p>

          {/* Cuánto: el anticipo mínimo o el total. */}
          {anticipo.admiteAnticipo && (
            <div className="mt-3 flex gap-1.5">
              <button
                type="button"
                onClick={() => setCobrarTotal(false)}
                className={`touch press rounded-xl border-2 px-3.5 text-xs font-bold ${
                  Math.abs(aCobrarHoy - anticipo.montoMinimo) < 0.01
                    ? "border-primary bg-brand-50 text-primary"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                Anticipo 50 %
                <span className="ml-1.5 tabular-nums">{formatoMXN(anticipo.montoMinimo)}</span>
              </button>
              <button
                type="button"
                onClick={() => setCobrarTotal(true)}
                className={`touch press rounded-xl border-2 px-3.5 text-xs font-bold ${
                  Math.abs(aCobrarHoy - t.total) < 0.01
                    ? "border-primary bg-brand-50 text-primary"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                Pago total
                <span className="ml-1.5 tabular-nums">{formatoMXN(t.total)}</span>
              </button>
            </div>
          )}

          {/* Con qué: las formas de pago reales del ticket. */}
          <p className="mt-4 text-[11px] font-bold text-foreground">Con qué está pagando</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {FORMAS_PAGO.map((f) => {
              const vetado = f.clave === "CR" ? noHayCredito : null;
              return (
                <button
                  key={f.clave}
                  type="button"
                  disabled={Boolean(vetado)}
                  title={vetado ?? f.nombre}
                  onClick={() => {
                    setMedio(f.clave);
                    setRechazoPago(null);
                  }}
                  className={`touch press rounded-xl border-2 px-3 text-xs font-bold disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground ${
                    medio === f.clave
                      ? "border-primary bg-brand-50 text-primary"
                      : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  {f.corto}
                </button>
              );
            })}
          </div>
          {noHayCredito && (
            <p className="mt-1.5 text-[11px] text-muted-foreground">{noHayCredito}</p>
          )}

          <div className="mt-3 flex flex-wrap items-end gap-2.5">
            {medio !== "CR" && (
              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold text-foreground">
                  {formaDe(medio).nombre}
                </span>
                <input
                  inputMode="decimal"
                  aria-label="Importe del pago"
                  value={importeTecleado}
                  placeholder={pendiente.toFixed(2)}
                  onChange={(ev) => {
                    setImporteTecleado(ev.target.value);
                    setRechazoPago(null);
                  }}
                  className={`min-h-12 w-32 rounded-xl border bg-card px-3 text-sm font-bold tabular-nums outline-none focus:ring-4 focus:ring-ring/20 ${
                    rechazoPago ? "border-destructive" : "border-input focus:border-primary"
                  }`}
                />
              </label>
            )}
            {formaDe(medio).pideReferencia && (
              <label className="block">
                <span className="mb-1.5 block text-[11px] font-bold text-foreground">
                  Referencia
                </span>
                <input
                  aria-label="Referencia del pago"
                  value={referencia}
                  placeholder="últimos 4 dígitos"
                  onChange={(ev) => setReferencia(ev.target.value)}
                  className="min-h-12 w-40 rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
                />
              </label>
            )}
            <button
              type="button"
              onClick={capturarPago}
              className="touch press min-h-12 rounded-xl border-2 border-primary bg-brand-50 px-4 text-xs font-bold text-primary"
            >
              {medio === "CR"
                ? `Dejar a crédito ${formatoMXN(t.total)}`
                : importeTecleado.trim()
                  ? "Registrar pago"
                  : `Cobrar ${formatoMXN(pendiente)}`}
            </button>

            <p className="text-[11px] text-muted-foreground">
              Falta por cubrir{" "}
              <span className="font-bold tabular-nums text-foreground">
                {formatoMXN(pendiente)}
              </span>
              <br />
              Queda a deber{" "}
              <span className="font-bold tabular-nums text-foreground">
                {formatoMXN(Math.max(0, t.total - pagado))}
              </span>
            </p>
          </div>

          {rechazoPago && (
            <p
              role="alert"
              className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-[11px] font-semibold text-destructive"
            >
              {rechazoPago}
            </p>
          )}

          {/* Lo capturado. Cada renglón se puede quitar: el ERP también deja. */}
          {pagos.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {pagos.map((pg) => (
                <li
                  key={pg.id}
                  className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs"
                >
                  <span className="font-bold text-foreground">{formaDe(pg.clave).nombre}</span>
                  {pg.referencia && (
                    <span className="text-muted-foreground">ref. {pg.referencia}</span>
                  )}
                  <span className="ml-auto font-bold tabular-nums text-foreground">
                    {formatoMXN(pg.importe)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Quitar el pago con ${formaDe(pg.clave).nombre}`}
                    onClick={() => {
                      asentarPagos(quitarPago(pagos, pg.id));
                      setCambio(0);
                    }}
                    className="touch press rounded-lg border border-border bg-card px-2 text-[11px] font-bold text-muted-foreground"
                  >
                    Quitar
                  </button>
                </li>
              ))}
              <li className="flex flex-wrap items-center gap-x-2 px-3 pt-1 text-xs">
                <span className="font-bold text-foreground">
                  Método de pago {metodoDePago(pagos)}
                </span>
                <span className="text-muted-foreground">
                  {explicacionMetodo(metodoDePago(pagos))}
                </span>
                <span className="ml-auto font-bold tabular-nums text-foreground">
                  {formatoMXN(pagado)}
                </span>
              </li>
            </ul>
          )}

          {esCredito(pagos) && (
            <p className="mt-2 rounded-xl border border-warning bg-warning/10 px-3 py-2 text-[11px] font-semibold text-warning-foreground">
              {AVISO_CREDITO_SIN_VALIDAR}
            </p>
          )}

          {cambio > 0 && (
            <p className="mt-2 text-[11px] font-bold tabular-nums text-success">
              Cambio para el cliente: {formatoMXN(cambio)}
            </p>
          )}
          {cobroInsuficiente && (
            <p className="mt-2 text-[11px] font-semibold text-warning-foreground">
              Con {formatoMXN(pagado)} no alcanza. Un pedido de más de{" "}
              {formatoMXN(UMBRAL_ANTICIPO_MXN)} se puede dejar con el 50 %, pero no con menos.
            </p>
          )}
          {faltaCobro.map((f) => (
            <p
              key={f.id}
              role={f.bloquea ? "alert" : "status"}
              className={`mt-2 rounded-xl px-3 py-2 text-[11px] font-semibold ${
                f.bloquea
                  ? "border border-destructive bg-destructive/10 text-destructive"
                  : "text-muted-foreground"
              }`}
            >
              {f.que}
            </p>
          ))}
        </section>
      )}

      {/* Observaciones */}
      <section className="mt-4">
        <button
          type="button"
          onClick={() => setVerObs((v) => !v)}
          className="text-sm font-bold text-primary"
        >
          {verObs ? "Ocultar" : "Ver"} observaciones y aviso legal
        </button>
        {verObs && (
          <textarea
            rows={4}
            value={observaciones}
            onChange={(ev) => setObservaciones(ev.target.value)}
            className="mt-2 w-full resize-y rounded-xl border border-input bg-card px-3 py-2.5 text-sm leading-relaxed outline-none focus:border-primary"
          />
        )}
      </section>

      {/* ── Firma · aquí mismo, no en otra pantalla ──────────────────────
       * Antes el cliente firmaba en una pantalla previa y luego tenía que
       * leer este desglose otra vez y volver a confirmar. Dos lecturas del
       * mismo pedido y dos toques finales, para nada: lo que se firma es
       * exactamente lo que está arriba. La cadena no se comprime —generar,
       * ver, firmar, confirmar siguen siendo cuatro actos— solo se acabó la
       * pantalla de tránsito. */}
      {hayBordado && (
        <>
          {/* ── EL TAP QUE FALTABA ────────────────────────────────────────
           * El consentimiento es un acto propio: se acepta ANTES de firmar,
           * no se fusiona con el trazo ni viene marcado. Sin él, la firma
           * prueba que alguien firmó, no que se le haya dicho qué aceptaba.
           * Va fuera del recuadro de la firma para que siga a la vista
           * mientras el cliente traza —ahí es donde se lee la huella. */}
          <Consentimiento
            aceptado={consentimiento !== null}
            onAceptar={setConsentimiento}
            resumen={{
              posiciones: bordadosParaFirmar.length,
              medida: medidaQueSeFirma,
              hilos: hilosQueSeFirman,
              piezas: t.prendas,
              total: formatoMXN(t.total),
            }}
            huellaPreview={capturaFirmada?.hashCorto ?? null}
          />

          <section ref={cajaFirma} className="surface mt-5 rounded-2xl px-4 py-4">
            {avisoDeFirma && (
              <p
                data-testid="aviso-firma-invalidada"
                className="mb-3 rounded-xl border-2 border-warning/60 bg-warning/10 px-3 py-2 text-xs leading-snug font-bold text-warning-foreground"
              >
                {avisoDeFirma}
              </p>
            )}
            {!firmando && !firma ? (
              <div className="text-center">
                <h3 className="font-display text-base font-semibold text-foreground">
                  ¿Todo correcto?
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                  Al firmar, el cliente aprueba este bordado y este desglose. Si algo cambia
                  después, hay que volver a firmar.
                </p>
                <button
                  type="button"
                  data-testid="firmar-el-pedido"
                  disabled={consentimiento === null || capturando}
                  onClick={() => {
                    void firmarElPedido();
                  }}
                  className="touch press sheen-once mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-6 text-base font-bold text-white disabled:opacity-40"
                >
                  <PenLine className="size-5" />
                  {capturando ? "Preparando la evidencia…" : "Firmar el pedido"}
                </button>
                {errorFirma && (
                  <p
                    role="alert"
                    data-testid="error-al-firmar"
                    className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive"
                  >
                    {errorFirma}
                  </p>
                )}
                {consentimiento === null && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Falta que el cliente acepte lo de arriba. Es un toque propio.
                  </p>
                )}
              </div>
            ) : (
              <>
                <h3 className="font-display text-base font-semibold text-foreground">
                  Firma de conformidad
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Pásale la tablet al cliente para que firme.
                </p>
                {/* El recuadro y su línea guía viven en FirmaCliente: es quien
                 * sabe si ya hay trazo, no hace falta adivinarlo aquí aparte. */}
                <div className="mt-3">
                  {/* `FirmaCliente` NO SE TOCA: sigue entregando el PNG del
                   * trazo. Lo que se agrega es anotar CON QUÉ parámetros se
                   * firmó, que es lo que después permite saber si la firma
                   * todavía vale. */}
                  <FirmaCliente
                    onFirma={(png) => {
                      setFirma(png);
                      if (png !== null) {
                        setParamsFirmados(paramsAhora);
                        setAvisoDeFirma(null);
                      }
                    }}
                  />
                </div>
                {firma && (
                  <>
                    <p
                      key={llaveFirma}
                      className="pop-in mt-2 flex items-center justify-center gap-1.5 text-xs font-bold text-success"
                    >
                      <Check className="size-3.5" strokeWidth={3} />
                      Bordado firmado por el cliente
                    </p>
                    {evidencia && (
                      <p
                        data-testid="huellas-de-la-firma"
                        className="mt-1 text-center font-mono text-[10px] tabular-nums text-muted-foreground"
                      >
                        imagen {evidencia.hashCortoPosicion} · pedido {evidencia.hashCortoParams}
                      </p>
                    )}
                  </>
                )}
              </>
            )}
          </section>
        </>
      )}

      {/* La cotizacion, cuando el pedido todavia no se puede levantar. */}
      {faltaPedir.length > 0 && faltaCotizar.length === 0 && t.total > 0 && (
        <section className="mt-5 rounded-2xl border border-azure bg-azure-soft p-4">
          <h3 className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-azure uppercase">
            <FileText className="size-3.5" />
            Todavía no es pedido, pero sí es cotización
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-foreground">
            {faltaPedir[0]!.que} Una cotización no pide anticipo ni fecha, y el cliente se la lleva
            con los precios en firme.
          </p>
          {folioCotizacion ? (
            <p className="mt-3 rounded-xl border border-success/40 bg-success/10 px-3 py-2 text-xs font-bold text-success">
              {/* LO QUE HACE DE VERDAD, no lo que haría (auditoría A6). El folio
               * se anota en esta pantalla y nada más: todavía no hay dónde
               * guardar la cotización para retomarla después. */}
              Cotización {folioCotizacion} generada. Imprímesela al cliente con este folio.{" "}
              <span className="font-semibold text-warning-foreground">
                Todavía no se guarda en el sistema: si regresa, el pedido se vuelve a capturar.
              </span>
            </p>
          ) : (
            <button
              type="button"
              onClick={() => setFolioCotizacion(folioSugerido("CT"))}
              className="touch press mt-3 inline-flex items-center gap-2 rounded-xl border-2 border-azure bg-card px-4 text-sm font-bold text-azure"
            >
              <FileText className="size-4" />
              Guardar como cotización
            </button>
          )}
        </section>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onAtras}
          className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
        >
          <ArrowLeft className="size-4" />
          Atrás
        </button>
        <button
          type="button"
          onClick={() => void confirmar()}
          disabled={impedimentos.length > 0 || levantando}
          aria-busy={levantando}
          aria-describedby={impedimentos.length > 0 ? "falta-para-levantar" : undefined}
          className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground"
        >
          <Check className="size-5" strokeWidth={3} />
          {levantando ? "Levantando el pedido…" : "Levantar el pedido"}
        </button>
      </div>
      {/* LO QUE CONTESTÓ EL SERVIDOR CUANDO NO LEVANTÓ. Cada código con su
       * frase (`QUE_HACER` en server/pedidos/contrato.ts): qué pasó y qué
       * hacer. Sin conexión no hay folio provisional: el ERP tampoco lo da. */}
      {errorAlLevantar && !levantando && (
        <div
          role="alert"
          data-testid="error-al-levantar"
          data-codigo={errorAlLevantar.codigo}
          className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <p className="font-bold">{textoDelError(errorAlLevantar).titulo}</p>
          {textoDelError(errorAlLevantar).detalle.length > 0 && (
            <ul className="mt-1 list-disc space-y-0.5 pl-4 font-semibold">
              {textoDelError(errorAlLevantar).detalle.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {faltaStock.length > 0 && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-center text-xs font-semibold text-destructive"
        >
          {motivoExistencia(faltaStock)}
        </p>
      )}
      {(sinPrecioLogo.length > 0 || regaladas.length > 0) && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-center text-xs font-semibold text-destructive"
        >
          {regaladas.length > 0
            ? `Sin precio en la lista ${e.lista}: ${regaladas.slice(0, 3).join(", ")}. Así saldría regalado.`
            : sinPrecioLogo[0]!.que}
        </p>
      )}
      {(bordadoImposible.length > 0 || sin3D.length > 0) && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-destructive bg-destructive/10 px-3 py-2 text-center text-xs font-semibold text-destructive"
        >
          {bordadoImposible.length > 0 ? bordadoImposible[0]!.que : motivo3D(sin3D)}
        </p>
      )}
      {faltaDigi.length > 0 && (
        <p
          role="alert"
          className="mt-2 rounded-xl border border-warning bg-warning/10 px-3 py-2 text-center text-xs font-semibold text-warning-foreground"
        >
          {motivoDigitalizacion(faltaDigi)}
        </p>
      )}
      {/* LO QUE DE VERDAD FALTA, no un «solo falta la firma» fijo. La lista
       * sale de `bloqueosParaLevantar` (cierre.ts), la misma que apaga el
       * botón: si el botón está muerto, aquí se lee por qué. */}
      {impedimentos.length > 0 && (
        <div
          id="falta-para-levantar"
          role="status"
          data-testid="falta-para-levantar"
          className="mt-2 rounded-xl border border-border bg-card px-3 py-2 text-xs text-muted-foreground"
        >
          <p className="font-bold text-foreground">
            {impedimentos.length === 1
              ? "Para levantar el pedido falta una cosa:"
              : `Para levantar el pedido faltan ${impedimentos.length} cosas:`}
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {impedimentos.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
