import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { reducido, useLlaveDeCambio } from "@/lib/motion";
import { fotoDe } from "@/lib/fotos";
import { arteConAjuste, decisionesDe } from "@/components/flujo/ficha-del-pedido";
import { posicionDeClave } from "@/lib/mapa-de-posiciones";
import {
  armarEvidencia,
  capturarPosicion,
  evidenciaVencida,
  paramsDeLaFirma,
  type ParamsDeFirma,
  revisarFirma,
  type EntradaDeBordado,
  type EntradaDeCaptura,
  type EntradaDeParams,
  type Captura,
  type EvidenciaArmada,
} from "@/lib/evidencia-preview";
import { decisionAlConfirmar } from "@/lib/firma-trazos";
import { urlArteLogo } from "@/lib/logos-norte-url";
import { usePedido } from "@/lib/pedido-erp";
import { bordadosParaFirmarDe } from "@/lib/bordados-para-firmar";
import { juegosDe } from "@/lib/personalizacion/grupos-de-piezas";
import type { Eleccion, Partida } from "@/lib/calculo";

/** La elección de ESE bordado, en el grupo de piezas donde vive (el primero
 *  puede estar en un grupo apartado, no en `r.elecciones`). */
function eleccionDe(p: Partida, b: EntradaDeBordado): Eleccion | null {
  for (const r of p.renglones) {
    if (r.cantidad <= 0) continue;
    for (const j of juegosDe(r)) {
      if (b.grupo && (r.sku !== b.sku || j.id !== b.grupo)) continue;
      const e = j.elecciones[b.posicion];
      if (e) return e;
    }
  }
  return null;
}

/** Qué se firma y con qué evidencia: parámetros hasheados, captura de la
 *  previsualización y la revisión de si la firma sigue valiendo. Estado y
 *  cuentas movidos tal cual desde `Paso4Cerrar`. */
export function useEvidenciaFirma() {
  const {
    encabezado: e,
    partidas,
    totales: t,
    entrega,
    observaciones,
    firma,
    setFirma,
    paramsFirmados,
    setCapturaFirmada,
    setEvidencia,
    evidencia,
    setParamsFirmados,
    folioProvisional,
  } = usePedido();
  const [firmando, setFirmando] = useState(false);
  /* Con qué parámetros se armó la evidencia que espera el trazo. */
  const [armadaCon, setArmadaCon] = useState<ParamsDeFirma | null>(null);
  /* LA EVIDENCIA ARMADA, JUNTO AL RECUADRO (2026-12-21 · comentario 10). El
   * pedido tira la suya en cuanto se quita el trazo (`pedido-erp.tsx`), y está
   * bien; pero «Borrar firma» deja el recuadro abierto, y sin esta copia la
   * firma siguiente quedaba sin evidencia y el pedido bloqueado para siempre.
   * Es la misma que se armó ANTES del trazo: se repone sólo si el pedido no
   * cambió (`decisionAlConfirmar`). */
  const copiaArmada = useRef<{ captura: Captura; evidencia: EvidenciaArmada } | null>(null);
  const cajaFirma = useRef<HTMLElement | null>(null);
  const llaveFirma = useLlaveDeCambio(Boolean(firma));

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
  /* GRUPOS DE PIEZAS (2026-12-09): la lista sale de `bordadosParaFirmarDe`, que
   * recorre TODOS los grupos de cada talla (el activo y los apartados) con sus
   * piezas. Antes sólo entraba el grupo que se estaba editando. */
  const bordadosParaFirmar = useMemo<EntradaDeBordado[]>(
    () => bordadosParaFirmarDe(partidas),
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
    return eleccionDe(partidaDelBordado, primero);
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
    const pos = primero?.posicion ? posicionDeClave(primero.posicion) : null;
    /* EL ARTE DEL CLIENTE VIAJA INCRUSTADO EN `logoNombre` —ver `onElegir` en
     * `Paso3Bordado`—; el del catálogo se pide por URL con su clave. */
    const eleccion = partidaDelBordado && primero ? eleccionDe(partidaDelBordado, primero) : null;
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
    copiaArmada.current = null;
    setFirmando(false);
  }, [hayQueVolverAFirmar, avisoDeLaRevision, setFirma]);
  const firmaVigente = hayQueVolverAFirmar ? null : firma;

  /* SE TOCÓ «FIRMAR EL PEDIDO», SE REGRESÓ Y SE CAMBIÓ EL PEDIDO ANTES DEL
   * TRAZO: la captura y las huellas ya armadas son del pedido viejo. Se tiran
   * y el recuadro se cierra para volver a pedir «Firmar el pedido». */
  const vencida =
    firmando && evidenciaVencida({ armadaCon, ahora: paramsAhora, hayTrazo: firma !== null });
  useLayoutEffect(() => {
    if (!vencida) return;
    setEvidencia(null);
    setCapturaFirmada(null);
    setArmadaCon(null);
    copiaArmada.current = null;
    setFirmando(false);
    setAvisoDeFirma("El pedido cambió antes de la firma: vuelve a tocar «Firmar el pedido».");
  }, [vencida, setEvidencia, setCapturaFirmada]);

  /* El folio con el que se sella la evidencia mientras el pedido todavía no
   * tiene el suyo viene del PEDIDO (`folioProvisional`), no de este hook: es
   * el mismo código que enseña el resumen del cierre (Diego, 2026-10-15). */
  const [capturando, setCapturando] = useState(false);

  /* FIRMAR ES, PRIMERO, GUARDAR LO QUE SE ESTÁ FIRMANDO. La captura de la
   * previsualización y el paquete de hashes se arman ANTES de pedir el trazo:
   * al revés, el cliente firmaría y después se decidiría qué fue lo firmado. */
  /* SI LA EVIDENCIA NO SE ARMA, NO SE ABRE EL RECUADRO. Antes un `finally`
   * abría la firma pasara lo que pasara: el cliente firmaba y no quedaba qué
   * fue lo firmado. Ahora el fallo se dice y el botón queda para reintentar. */
  const [errorFirma, setErrorFirma] = useState<string | null>(null);
  /* Dos toques dentro del mismo cuadro llamaban dos veces antes de que
   * `capturando` apagara el botón (v44 · M02): la guarda va por ref. */
  const enVuelo = useRef(false);
  const [evidenciasArmadas, setEvidenciasArmadas] = useState(0);
  async function firmarElPedido() {
    if (enVuelo.current) return;
    enVuelo.current = true;
    setCapturando(true);
    setErrorFirma(null);
    try {
      const captura = await capturarPosicion(entradaDeCaptura);
      const armada = await armarEvidencia({ folioProvisional, captura, params: paramsAhora });
      setCapturaFirmada(captura);
      setEvidencia(armada);
      setArmadaCon(paramsAhora);
      copiaArmada.current = { captura, evidencia: armada };
      setEvidenciasArmadas((n) => n + 1);
      setFirmando(true);
      requestAnimationFrame(() =>
        cajaFirma.current?.scrollIntoView({
          behavior: reducido() ? "auto" : "smooth",
          block: "center",
        }),
      );
    } catch (err) {
      console.error(err);
      setErrorFirma(
        "No se pudo preparar la vista que va a firmar el cliente, así que todavía no se abre la firma. Vuelve a tocar el botón; si se repite, avisa a sistemas.",
      );
    } finally {
      enVuelo.current = false;
      setCapturando(false);
    }
  }

  /* «LISTO» · EL TRAZO SÓLO ENTRA AL PEDIDO CON SU EVIDENCIA. Se llama una vez,
   * cuando el cliente terminó de firmar (todos sus trazos). Si la evidencia
   * armada sigue en el pedido, se firma; si el pedido la tiró al borrar y el
   * pedido no cambió, se repone la misma; si no hay o el pedido cambió, se arma
   * otra ANTES de aceptar el trazo. Devuelve si quedó firmado: en `false` no
   * hay firma y el recuadro lo dice. Nunca queda firma con evidencia `null`. */
  const confirmando = useRef(false);
  async function confirmarFirma(png: string): Promise<boolean> {
    if (confirmando.current) return false;
    confirmando.current = true;
    setErrorFirma(null);
    try {
      const copia = copiaArmada.current;
      const decision = decisionAlConfirmar({
        hayEvidenciaEnElPedido: evidencia !== null,
        hayCopiaArmada: copia !== null,
        pedidoCambio: evidenciaVencida({ armadaCon, ahora: paramsAhora, hayTrazo: false }),
      });
      if (decision === "restaurar" && copia) {
        setCapturaFirmada(copia.captura);
        setEvidencia(copia.evidencia);
      } else if (decision !== "lista") {
        const captura = await capturarPosicion(entradaDeCaptura);
        const armada = await armarEvidencia({ folioProvisional, captura, params: paramsAhora });
        copiaArmada.current = { captura, evidencia: armada };
        setCapturaFirmada(captura);
        setEvidencia(armada);
        setArmadaCon(paramsAhora);
        setEvidenciasArmadas((n) => n + 1);
      }
      setFirma(png);
      setParamsFirmados(paramsAhora);
      setAvisoDeFirma(null);
      return true;
    } catch (err) {
      console.error(err);
      setErrorFirma(
        "No se pudo guardar la evidencia de la firma, así que la firma todavía no cuenta. Vuelve a tocar «Listo»; si se repite, avisa a sistemas.",
      );
      return false;
    } finally {
      confirmando.current = false;
    }
  }

  /** «Borrar firma» después de «Listo»: la firma deja de valer. El recuadro
   *  sigue abierto y se puede volver a firmar sin recargar. */
  function invalidarFirma() {
    setFirma(null);
  }

  return {
    confirmarFirma,
    invalidarFirma,
    firmando,
    setFirmando,
    cajaFirma,
    llaveFirma,
    bordadosParaFirmar,
    medidaQueSeFirma,
    hilosQueSeFirman,
    paramsAhora,
    avisoDeFirma,
    setAvisoDeFirma,
    firmaVigente,
    capturando,
    errorFirma,
    firmarElPedido,
    evidenciasArmadas,
  };
}
