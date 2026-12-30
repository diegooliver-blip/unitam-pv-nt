import { frenaAntesDelCierre } from "@/lib/cliente-nuevo-al-final";
import { LLAVE_LUGAR, leerLugarDelCamino } from "@/lib/lugar-del-camino";
import { TEXTOS } from "@/lib/textos";
import { createFileRoute } from "@tanstack/react-router";
import {
  abrirAlertas,
  CentroDeAlertas,
  useAlertasDelPedido,
} from "@/components/alertas/CentroDeAlertas";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { SUCURSALES } from "@/lib/datos-reales";
import { PedidoProvider, usePedido } from "@/lib/pedido-erp";
import { Header } from "@/components/Header";
import { cargarEnReposo } from "@/lib/cargar-en-reposo";
import { cargarPuntosPorClave } from "@/lib/calibracion/punto-por-clave";
import { tieneBordado, type Momento } from "@/lib/momentos";
import {
  llevaBordado,
  marcadasSinBordado,
  origenDelBordado,
  origenGenerado,
} from "@/lib/bordado-para-todas";
import { bordadosDeRenglon } from "@/lib/calculo";
import { Paso0Bienvenida } from "@/components/flujo/Paso0Bienvenida";
import { CompuertaDeSesion } from "@/components/sesion/InicioDeSesion";
import { IndicadorDeGuardado } from "@/components/IndicadorDeGuardado";
import {
  fijarNodo,
  NAVEGAR_A,
  ProveedorAtras,
  useAtrasDelNavegador,
  useRegistroAtras,
  useSubNodoVivo,
  vaciarPila,
  type PasoNavegable,
} from "@/lib/atras";
import { leerPorEnviar } from "@/lib/pedido-levantado";
import { leerBorrador, olvidarBorrador } from "@/lib/borrador";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { Escena, HiloDelPedido, TelaViva, type PasoDelHilo } from "@/components/tela";
import { useDireccion } from "@/components/tela/useDireccion";
import { AvisoDelErp } from "@/components/AvisoDelErp";
import { AtencionEnElPie } from "@/components/AtencionDeLaTablet";
import { OyenteDelRelevo } from "@/components/erp/bordado/OyenteDelRelevo";
import { AjusteAlBastidor } from "@/components/flujo/AjusteAlBastidor";
import { PASOS_DEL_FLUJO, ProveedorPaso, type MarcaPaso } from "@/components/flujo/navegacion";
import { limpiarNotificaciones } from "@/lib/notificaciones";
import { BarraResolviendo } from "@/components/flujo/BarraResolviendo";
import { InterruptorDeUso } from "@/components/teclado/InterruptorDeUso";
import { useBarrasDeAbajo } from "@/lib/barras-de-abajo";
import { ABRIR_ESTUDIO_EN } from "@/lib/banco-de-logotipos";
import {
  destinoDeAlarma,
  destinoResuelto,
  RESOLVER_ALARMA,
  abrirEnGenerar,
  abrirEnClave,
  irAlSubPaso,
  subPasoDelCierre,
  subPasoDelCierreVivo,
  volverAlCierreEn,
  type Alarma,
  type DestinoDeAlarma,
  type SubPasoDelCierre,
} from "@/lib/resolver-alarma";
import { IR_A_ALARMA, resaltarControl } from "@/lib/alarmas/ir";
import type { AlarmaDelPedido } from "@/lib/alarmas/modelo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "UNITAM · Levantamiento de Pedidos" },
      {
        name: "description",
        content:
          "Plataforma de mostrador de Uniformes de Tampico: levanta un pedido completo, con bordado y firma, en menos de tres minutos.",
      },
      { property: "og:title", content: "UNITAM · Levantamiento de Pedidos" },
      {
        property: "og:description",
        content: "Dos momentos, datos reales del ERP, pensado para tablet de mostrador.",
      },
    ],
  }),
  /* PRIMERO, QUIÉN ERES (Diego, 2026-12-07): el pedido no se monta hasta que
   * alguien inició sesión con su usuario del punto de venta. */
  component: () => (
    <CompuertaDeSesion>
      <PedidoProvider>
        <Flujo />
      </PedidoProvider>
    </CompuertaDeSesion>
  ),
});

/* EL CIERRE SE BAJA APARTE (rendimiento, 2026-11-13): no entra a la carga de la
 * portada; se pide en reposo al montarse el flujo (`cargarEnReposo`), así que
 * al llegar a cobrar ya está listo. */
/* Armar y Cerrar colocan bordados en la foto: se muestran cuando ya llegó la
 * tabla de puntos por clave, que tampoco viaja en la portada (2026-11-27). */
const cargarCerrar = () =>
  Promise.all([import("@/components/momentos/Cerrar"), cargarPuntosPorClave()]).then(([m]) => m);
const Cerrar = lazy(() => cargarCerrar().then((m) => ({ default: m.Cerrar })));
/* ARMAR TAMBIÉN SE BAJA APARTE (v44, L-06): la portada es la bienvenida; armar
 * llega después de elegir camino. Se pide en reposo antes que el cierre, así
 * que al tocar «registrado» o «nuevo» ya está en el navegador. Sólo cambia
 * cuándo se descarga; el componente es el mismo. */
const cargarArmar = () =>
  Promise.all([import("@/components/momentos/Armar"), cargarPuntosPorClave()]).then(([m]) => m);
const Armar = lazy(() => cargarArmar().then((m) => ({ default: m.Armar })));

function Flujo() {
  useEffect(() => cargarEnReposo(cargarArmar), []);
  useEffect(() => cargarEnReposo(cargarCerrar), []);
  /* Dos momentos, no cuatro pasos. "armar" es quien es el cliente, que lleva y
   * como va bordado, todo en un solo lienzo; "cerrar" es el resumen, la
   * entrega, los cargos, la firma y la confirmacion.
   *
   * null es la bienvenida: elegir con quien se atiende no es un momento del
   * pedido, es lo que se pregunta antes de empezar. */
  const [momento, setMomento] = useState<Momento | null>(null);
  /* El paso visible (1–5, 4.1–4.4) que marca cada pantalla con `useMarcarPaso`. */
  const [marca, setMarca] = useState<MarcaPaso>(null);
  /* El paso más lejano al que se llegó en ESTE pedido: el hilo deja adelantar
   * hasta ahí (Diego, 2026-10-21). Se borra al empezar otro pedido. */
  const [lejano, setLejano] = useState(0);
  const pasoMarcado = marca?.paso;
  useEffect(() => {
    const n = pasoMarcado ? Number.parseFloat(pasoMarcado) : Number.NaN;
    if (Number.isFinite(n)) setLejano((l) => Math.max(l, n));
  }, [pasoMarcado]);
  const [modo, setModo] = useState<"registrado" | "nuevo" | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  /** Qué bloque tiene abierto el momento de armar. Lo reporta `Armar`. */
  const [bloque, setBloque] = useState<"cliente" | "prendas" | "bordado">("cliente");

  /* SIN PANTALLA EN REPOSO (auditoria C1). La tablet abre directo en la
   * bienvenida, y la casita regresa ahi mismo: el toque de «Toca la pantalla»
   * era un peaje delante de cada cliente, y el viaje del orbe, tiempo muerto
   * en un mostrador con fila. */
  const {
    encabezado,
    totales,
    partidas,
    opciones,
    folio,
    recuperadoTrasRecarga,
    reiniciar,
    borrador,
    retomarBorrador,
    descartarBorrador,
    aplicarBordadoATodas,
  } = usePedido();
  /* Las reglas del pedido (catálogo único, puntos 4 y 9). */
  const alertas = useAlertasDelPedido();
  /* El carrito se abre desde el header y desde el catálogo; por eso vive aquí. */
  const [carritoAbierto, setCarritoAbierto] = useState(false);
  /* Un bloque de armar pedido desde fuera (carrito o cierre). */
  const [abrirEnArmar, setAbrirEnArmar] = useState<{
    bloque: "cliente" | "prendas" | "bordado";
    partida?: string | undefined;
    enRevision?: boolean;
    n: number;
  } | null>(null);
  const suc = SUCURSALES.find((s) => s.clave === encabezado.sucursal);

  const hayCaptura = encabezado.cliente.trim().length > 0 || partidas.length > 0;
  const numBordados = partidas.reduce(
    (n, p) => n + p.renglones.reduce((m, r) => m + bordadosDeRenglon(r).length, 0),
    0,
  );

  /** Todo cambio de momento pasa por aqui. */
  function irA(m: Momento | null) {
    setMomento(m);
  }

  /* CADA PANTALLA NUEVA EMPIEZA ARRIBA (auditoria B8). El scroll solo se
   * reponía al cambiar de MOMENTO; abrir el estudio desde «Lleva bordado»
   * cambia de bloque dentro de armar y dejaba la pantalla a media altura,
   * con lo nuevo fuera de la vista. Se vigila el estado, no cada botón. */
  const vezQueAbre = abrirEnArmar?.n ?? 0;
  const lienzo = useRef<HTMLElement>(null);
  /* v46 · el alto real de las barras de abajo, para que nada quede debajo. */
  useBarrasDeAbajo(lienzo);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    lienzo.current?.scrollTo({ top: 0 });
  }, [momento, bloque, folio, vezQueAbre]);

  /** Al estudio de bordado, con esa prenda. Desde cualquier momento. */
  function irABordar(partida?: string) {
    setAbrirEnArmar((a) => ({ bloque: "bordado", partida, n: (a?.n ?? 0) + 1 }));
    if (momento !== "armar") irA("armar");
  }
  /* ENTRADA DIRECTA A UNA PRENDA (Diego, 2026-10-23): `abrirEstudioEn(id)`
   * (`banco-de-logotipos.ts`) abre el estudio en ESA prenda desde donde sea. */
  const irABordarVivo = useRef(irABordar);
  irABordarVivo.current = irABordar;
  useEffect(() => {
    const abrir = (ev: Event) => {
      const id = (ev as CustomEvent<string>).detail;
      if (typeof id === "string" && id) irABordarVivo.current(id);
    };
    window.addEventListener(ABRIR_ESTUDIO_EN, abrir);
    return () => window.removeEventListener(ABRIR_ESTUDIO_EN, abrir);
  }, []);

  /* «PAGAR AHORA» · al cierre, salvo que falte bordar algo.
   *
   * Si una prenda está marcada con bordado y no tiene ninguno, o si hay
   * bordados que todavía no se generan, se va primero al estudio: ahí siguen
   * en su orden activar, elegir y generar; la firma y la confirmación son del
   * cierre. Ningún toque se salta ni se da por dado. */
  function pagar() {
    /* LO OBLIGATORIO DE CLIENTE Y PRENDAS ANTES DE AVANZAR (punto 4, 2026-10-14):
     * si una regla del catálogo frena esos pasos, no se avanza: se abre el
     * panel de alertas con todo lo que falta y cada una lleva a su lugar. El
     * nombre de un cliente nuevo no frena aquí: lo pide el cierre al entrar. */
    if (alertas.some((a) => frenaAntesDelCierre(a, encabezado.registrado))) return abrirAlertas();
    /* Con el bordado apagado no se manda a bordar nada: sería un ciclo sin
     * salida entre «Revisar y cerrar» y el estudio. */
    const falta = opciones.incluirLogo ? marcadasSinBordado(partidas)[0] : undefined;
    /* EL MISMO LOGOTIPO EN TODAS LAS MARCADAS (decisión del negocio,
     * 2026-09-29). Si ya hay un bordado generado —el cliente ya vio ese
     * logotipo— las demás prendas marcadas lo reciben en las mismas
     * posiciones, de cualquier familia, y se va al cierre. Antes se mandaba al
     * estudio a definir cada una: «me pide que falta definir el bordado en las
     * prendas que no son de la misma familia». Sin un origen generado, sí hay
     * que ir al estudio: no hay nada visto que copiar. */
    const origen = falta ? origenDelBordado(partidas) : null;
    if (falta && origen && origenGenerado(origen)) {
      aplicarBordadoATodas(origen.id, { soloVacias: true });
      return irA("cerrar");
    }
    if (falta) return irABordar(falta.id);
    /* LOS BORDADOS SIN GENERAR NO DESVÍAN «PAGAR AHORA» (Diego, 2026-10-15).
     * Antes se mandaba al estudio a verificar la primera copia de otra familia
     * tras «Aplicar a todas». Ahora se va siempre al resumen: ahí la alarma
     * «Falta en Firma: hay N bordados sin generar» lleva al estudio de esa
     * prenda y regresa (`src/lib/resolver-alarma.ts`), y la firma sigue
     * bloqueada hasta que todos se generen. */
    irA("cerrar");
  }

  function volverAlInicio() {
    reiniciar();
    limpiarNotificaciones();
    setLejano(0);
    setMomento(null);
    setModo(null);
    setBloque("cliente");
    setAbrirEnArmar(null);
    setCarritoAbierto(false);
    setConfirmando(false);
    vaciarPila();
  }

  /* «SIGUIENTE CLIENTE» EMPIEZA DE CERO DE VERDAD (Diego, 2026-10-28: «que me
   * mande realmente al inicio, con carrito limpio y todo nuevo»). Además de
   * reiniciar el pedido, se olvida lo que la pestaña recuerda (lugar, borrador,
   * envío al punto de venta) y se recarga la portada: ningún estado de
   * pantalla sobrevive al cliente anterior. */
  function siguienteCliente() {
    volverAlInicio();
    window.setTimeout(() => {
      olvidarBorrador();
      try {
        for (const k of Object.keys(window.sessionStorage))
          if (k.startsWith("unitam")) window.sessionStorage.removeItem(k);
      } catch {
        /* sin sessionStorage no hay nada que olvidar */
      }
      window.location.replace("/");
    }, 0);
  }

  /* LA FLECHA RETROCEDE UN PASO, NO HASTA LA BIENVENIDA.
   *
   * `irA(momento === "cerrar" ? "armar" : null)` era TODO lo que hacía: desde
   * cualquier punto de armar —eligiendo el tamaño del tercer bordado, por
   * ejemplo— un toque te dejaba en la pantalla de entrada. El pedido nunca se
   * perdía, pero volver a entrar y rehacer los mismos toques se siente como
   * empezar de cero, y en mostrador se paga en tiempo delante del cliente.
   *
   * Ahora eso es solo EL FONDO: lo que pasa cuando ya no queda ningún paso que
   * deshacer adentro. Cada pantalla con pasos propios —los bloques de armar,
   * la entrevista del bordado, el modelado— dice cómo retroceder en los suyos,
   * y la flecha usa el más profundo que pueda. Ver `src/lib/atras.tsx`. */
  const atras = useRegistroAtras(() => (momento === "cerrar" ? volverDelCierre() : irA(null)));

  /* DEL CIERRE SE REGRESA AL PASO DE ANTES, NO AL CATÁLOGO. Volver a "armar"
   * a secas remontaba `Armar`, que deriva su bloque de la ficha —y la ficha
   * nunca sugiere el bordado—: atrás desde la entrega saltaba el estudio y
   * caía en prendas. Si el pedido lleva bordado, el paso inmediato anterior
   * es el estudio; si no, el catálogo. */
  function volverDelCierre() {
    const previo = tieneBordado(partidas, opciones) ? "bordado" : "prendas";
    /* Y al estudio se entra por 4.4 «Revisar y confirmar», que es lo último
     * que se vio antes del resumen (Diego, 2026-10-18), no por 4.1. */
    setAbrirEnArmar((a) => ({
      bloque: previo,
      enRevision: previo === "bordado",
      n: (a?.n ?? 0) + 1,
    }));
    irA("armar");
  }

  /* EL BOTÓN ATRÁS DEL NAVEGADOR ES LA MISMA FLECHA. Sin esto el historial
   * real solo tenía "/": el atrás de la tablet SALÍA de la app, al volver
   * cargaba la bienvenida ofreciendo el borrador y se sentía como haber
   * perdido todo. Ver `useAtrasDelNavegador` en `src/lib/atras.tsx`. */
  /* TRAS EL FOLIO, ATRÁS ES PEDIDO NUEVO (v44 · P4, H6 medido: el atrás del
   * navegador se quedaba en el comprobante y la flecha, apagada, no decía
   * nada). El pedido ya se levantó: no se regresa a editarlo. Se va a un
   * pedido nuevo con `location.replace` (`siguienteCliente`), así que el
   * pedido enviado no queda en el historial. La flecha del encabezado sigue
   * apagada con folio (cero cambios visuales al encabezado). */
  useAtrasDelNavegador(() => {
    if (!folio) return atras.volver();
    /* UN PEDIDO COBRADO QUE TODAVÍA NO LLEGA AL ERP NO SE BORRA CON EL ATRÁS
     * (auditoría del 2026-12-15): `siguienteCliente` olvida el pendiente, y el
     * gesto de atrás de la tablet lo hacía sin la pregunta que sí hace el botón
     * «Siguiente cliente» del comprobante. Mientras esté pendiente, el atrás
     * se queda en el comprobante: de ahí se sale con sus botones. */
    if (leerPorEnviar()?.envio.estado === "pendiente") return;
    siguienteCliente();
  });

  /* EL NODO VIVO ENTRA A LA PILA (v44 · P4, `src/lib/atras.tsx`). Es lo que se
   * ve: la bienvenida, el comprobante, el carrito abierto o el paso marcado
   * con su sub-nodo. Sin marca todavía (la pantalla nueva aún no pinta su
   * paso) no se fija nada: un nodo a medias no debe quedar en la pila. */
  const subNodo = useSubNodoVivo();
  const pasoVivo = marca?.paso ?? null;
  const nodo: { id: string; etiqueta: string } | null = folio
    ? { id: "folio", etiqueta: "Comprobante" }
    : momento === null
      ? { id: "inicio", etiqueta: "Inicio" }
      : !pasoVivo
        ? null
        : carritoAbierto
          ? { id: `${pasoVivo}·carrito`, etiqueta: TEXTOS.pedido.nombre }
          : {
              id: subNodo.startsWith(`${pasoVivo}·`) ? subNodo : pasoVivo,
              etiqueta: PASOS_DEL_FLUJO[pasoVivo] ?? pasoVivo,
            };
  const nodoId = nodo?.id;
  const nodoEtiqueta = nodo?.etiqueta;
  useEffect(() => {
    if (nodoId && nodoEtiqueta) fijarNodo({ id: nodoId, etiqueta: nodoEtiqueta });
  }, [nodoId, nodoEtiqueta]);

  /* LA HERRAMIENTA «navegar» DE RENO PASA POR AQUÍ (`pedirNavegacion`): los
   * mismos caminos del hilo, y el nodo nuevo entra a la pila como cualquier
   * avance. Con folio no se navega: el pedido ya se levantó. */
  const navegarVivo = useRef<(p: PasoNavegable) => void>(() => undefined);
  navegarVivo.current = (p) => {
    if (folio) return;
    if (p === "bienvenida") {
      if (momento === null) return;
      if (hayCaptura || borrador) setConfirmando(true);
      else volverAlInicio();
      return;
    }
    if (momento === null) return;
    if (p === "cerrar") return alHilo("total");
    alHilo(p);
  };
  useEffect(() => {
    const oir = (e: Event) => {
      const p = (e as CustomEvent<PasoNavegable>).detail;
      if (typeof p === "string") navegarVivo.current(p);
    };
    window.addEventListener(NAVEGAR_A, oir);
    return () => window.removeEventListener(NAVEGAR_A, oir);
  }, []);

  /* UNA RECARGA NO MANDA A LA BIENVENIDA. El pedido ya se guardaba como
   * borrador, pero el LUGAR no: tras un refresh a media captura había que
   * retomar y volver a caminar hasta donde se estaba. Ahora el lugar se
   * guarda en `sessionStorage` —vive lo que vive la pestaña, no más— y, si
   * hay borrador y lugar de ESTA pestaña, se retoma solo. En una pestaña
   * nueva no hay lugar guardado y el borrador se OFRECE, como siempre: el
   * cliente de enfrente puede ser otro. */
  const lugarPendiente = useRef<LugarDelFlujo | null | undefined>(undefined);
  const [pedidoNoGuardado, setPedidoNoGuardado] = useState(false);
  useEffect(() => {
    const lugar = leerLugar();
    if (!lugar || lugar.momento === null) {
      lugarPendiente.current = null;
      return;
    }
    if (leerBorrador()) {
      /* El borrador lo carga el proveedor en SU efecto, que corre después de
       * este (los efectos van de hijo a padre). Se espera a verlo ofrecido. */
      lugarPendiente.current = lugar;
      return;
    }
    lugarPendiente.current = null;
    /* SIN BORRADOR NO SE ABRE UN PASO QUE LO NECESITA (auditoría 2026-11):
     * el último guardado pudo fallar por cuota o caducar. El cierre o las
     * prendas abrían un pedido vacío sin explicar nada; se queda en la
     * bienvenida y lo dice. */
    if (lugar.momento === "cerrar" || (lugar.momento === "armar" && lugar.bloque !== "cliente")) {
      setPedidoNoGuardado(true);
      return;
    }
    abrirLugar(lugar);
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const lugar = lugarPendiente.current;
    if (!lugar || !borrador) return;
    lugarPendiente.current = null;
    retomarBorrador();
    abrirLugar(lugar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [borrador]);
  useEffect(() => {
    /* Mientras se espera el borrador no se escribe: se pisaría el lugar que
     * se está por recuperar con la bienvenida de este primer render. */
    if (lugarPendiente.current !== null) return;
    guardarLugar(folio ? null : { momento, modo, bloque });
  }, [momento, modo, bloque, folio]);

  /* EL PEDIDO LEVANTADO VUELVE A SU COMPROBANTE tras una recarga (bitácora
   * 27-oct): el proveedor lo retoma del disco y aquí se abre el cierre, que con
   * folio enseña el comprobante y su envío al punto de venta. */
  useEffect(() => {
    if (recuperadoTrasRecarga && folio) irA("cerrar");
  }, [recuperadoTrasRecarga, folio]);

  function abrirLugar(lugar: LugarDelFlujo) {
    setModo(lugar.modo);
    if (lugar.momento === "armar") {
      /* El bloque se pone YA (comentario 16, 2026-12-23): si se esperaba a que
       * Armar lo reportara, el primer guardado tras la recarga escribía el
       * «cliente» inicial y `guardarLugar` soltaba el lugar del estudio
       * (hilos, recorte): recargar en Hilos regresaba a «Tu logo». */
      setBloque(lugar.bloque);
      setAbrirEnArmar((a) => ({ bloque: lugar.bloque, n: (a?.n ?? 0) + 1 }));
    }
    irA(lugar.momento);
  }

  /* EL HILO LLEVA AL PASO de cada etiqueta con los mismos caminos de
   * siempre: cliente y prendas abren ese bloque de armar; bordado va por
   * `irABordar`; entrega y total, por `pagar` (que decide si falta bordar).
   * En la bienvenida y con folio el hilo solo se lee. */
  function alHilo(paso: PasoDelHilo) {
    if (paso === "bordado") return alBordadoPorElHilo();
    if (paso === "cliente" || paso === "prendas") {
      setAbrirEnArmar((a) => ({ bloque: paso, n: (a?.n ?? 0) + 1 }));
      if (momento !== "armar") irA("armar");
      return;
    }
    if (momento !== "cerrar") pagar();
  }

  /* ADELANTAR AL BORDADO SIN REPETIR NADA (Diego, 2026-10-21). Si ya se llegó a
   * 4.3 «Revisar y confirmar» (o al cierre), se vuelve ahí, el mismo camino que
   * el atrás desde el cierre; si sólo a 4.2, al tamaño (`abrirEnGenerar`, el de
   * la alarma). El arte ya recibido no se vuelve a escanear y nada se da por
   * hecho: generar sigue siendo un toque y la firma sigue en el cierre. */
  function alBordadoPorElHilo() {
    const conBordado = tieneBordado(partidas, opciones);
    if (conBordado && lejano >= 4.3) {
      setAbrirEnArmar((a) => ({ bloque: "bordado", enRevision: true, n: (a?.n ?? 0) + 1 }));
      if (momento !== "armar") irA("armar");
      return;
    }
    const activa = partidas.find(llevaBordado) ?? partidas[0];
    if (conBordado && lejano >= 4.2 && activa) abrirEnGenerar(activa.id);
    irABordar();
  }

  /* RESOLVER Y VOLVER (Diego, 2026-10-15 noche). Tocar una alarma del cierre
   * («Falta en firma: hay un bordado sin generar…») lleva al paso que la
   * resuelve —para ése, el estudio de ESA prenda— y deja una barra
   * «Resolviendo: … · Volver al resumen». Al resolverse se vuelve solo; la
   * barra y el Atrás (nivel registrado en `BarraResolviendo`) también vuelven.
   * Qué resuelve qué: `src/lib/resolver-alarma.ts`. */
  /* LA CAMPANA VA POR LA MISMA RUTA: al paso exacto (`destinoDeAlerta`) y con
   * regreso a donde estaba la colaboradora cuando la tocó. */
  type Origen =
    | { momento: "cerrar"; sub: SubPasoDelCierre | null }
    | { momento: "armar"; bloque: "cliente" | "prendas" | "bordado" };
  const [resolviendo, setResolviendo] = useState<{
    que: string;
    destino: DestinoDeAlarma;
    origen: Origen;
  } | null>(null);
  const partidasVivas = useRef(partidas);
  partidasVivas.current = partidas;
  function resolver(que: string, destino: DestinoDeAlarma, origen: Origen) {
    if (destino.a === "cierre") {
      const sub = subPasoDelCierre(destino.paso);
      if (momento === "cerrar") irAlSubPaso(sub);
      else {
        volverAlCierreEn(sub);
        pagar();
      }
      return;
    }
    /* Ya está en ese mismo bloque: se abre, sin barra de regreso. */
    const mismoBloque =
      origen.momento === "armar" &&
      ((destino.a === "cliente" && origen.bloque === "cliente") ||
        (destino.a === "armar" && destino.bloque === origen.bloque));
    setResolviendo(mismoBloque ? null : { que, destino, origen });
    if (destino.a === "bordar") {
      abrirEnGenerar(destino.partida);
      if (destino.clave) abrirEnClave(destino.partida, destino.clave);
      irABordar(destino.partida);
    } else {
      setAbrirEnArmar((a) => ({
        bloque: destino.a === "cliente" ? "cliente" : destino.bloque,
        n: (a?.n ?? 0) + 1,
      }));
      irA("armar");
    }
  }
  const resolverVivo = useRef(resolver);
  resolverVivo.current = resolver;
  useEffect(() => {
    const oir = (e: Event) => {
      const alarma = (e as CustomEvent<Alarma>).detail;
      const destino = destinoDeAlarma(alarma, partidasVivas.current);
      if (destino.a === "cierre") return;
      resolverVivo.current(alarma.que, destino, {
        momento: "cerrar",
        sub: alarma.desde ?? subPasoDelCierreVivo(),
      });
    };
    window.addEventListener(RESOLVER_ALARMA, oir);
    return () => window.removeEventListener(RESOLVER_ALARMA, oir);
  }, []);
  /* IR A ARREGLARLO (v45, `lib/alarmas/`). Toda alarma —campana, cierre, zona
   * de avisos, restricciones aplicadas— trae su destino: pantalla, prenda,
   * posición y control. Se abre con los caminos de siempre (`resolver` deja la
   * barra «Resolviendo» con el regreso a donde se estaba) y al final el
   * control exacto se enfoca y se resalta (`resaltarControl`). */
  function irAAlarmaAqui(alarma: AlarmaDelPedido) {
    const d = alarma.destino;
    /* Dónde estaba, leído al tocar (el sub-paso del cierre no re-pinta la ruta). */
    const origen: Origen =
      momento === "cerrar"
        ? { momento: "cerrar", sub: subPasoDelCierreVivo() }
        : { momento: "armar", bloque };
    if (d.pantalla === "carrito") setCarritoAbierto(true);
    else if (d.pantalla === "cierre") {
      setCarritoAbierto(false);
      const sub = d.seccion ?? "pedido";
      if (momento === "cerrar") irAlSubPaso(sub);
      else {
        volverAlCierreEn(sub);
        irA("cerrar");
      }
    } else if (d.pantalla !== "aqui") {
      setCarritoAbierto(false);
      const destino: DestinoDeAlarma =
        d.pantalla === "estudio"
          ? d.partidaId
            ? { a: "bordar", partida: d.partidaId, ...(d.clave ? { clave: d.clave } : {}) }
            : { a: "armar", bloque: "bordado" }
          : d.pantalla === "cliente"
            ? { a: "cliente" }
            : { a: "armar", bloque: "prendas" };
      resolver(alarma.queEstaPasando, destino, origen);
    }
    resaltarControl(d);
  }
  const irAAlarmaVivo = useRef(irAAlarmaAqui);
  irAAlarmaVivo.current = irAAlarmaAqui;
  useEffect(() => {
    const oir = (e: Event) => irAAlarmaVivo.current((e as CustomEvent<AlarmaDelPedido>).detail);
    window.addEventListener(IR_A_ALARMA, oir);
    return () => window.removeEventListener(IR_A_ALARMA, oir);
  }, []);
  function volverAlResumen() {
    const origen = resolviendo?.origen;
    setResolviendo(null);
    if (!origen || origen.momento === "cerrar") {
      volverAlCierreEn(origen?.sub ?? null);
      irA("cerrar");
      return;
    }
    setAbrirEnArmar((a) => ({ bloque: origen.bloque, n: (a?.n ?? 0) + 1 }));
  }
  /* Resuelto: la barra dice «Resuelto» y se queda; regresa al resumen sólo
   * con su botón «Volver al resumen» (C44, Diego 2026-12-21: ya no vuelve
   * sola a los 1,2 s). */
  const yaResuelto = resolviendo !== null && destinoResuelto(resolviendo.destino, partidas);
  /* Salir del modo si ya se está en el cierre por otro camino. */
  useEffect(() => {
    if (momento === "cerrar" || momento === null) setResolviendo(null);
  }, [momento]);

  /* CADA MOMENTO AVANZA. La Escena remonta el contenido al cambiar de clave
   * (lo mismo que hacía el `key` del <main>) y lo desliza: a la izquierda al
   * avanzar, a la derecha al volver. */
  const claveMomento = folio ? "folio" : (momento ?? "bienvenida");
  const direccion = useDireccion(
    { bienvenida: 0, armar: 1, cerrar: 2, folio: 3 }[claveMomento] ?? 0,
  );

  return (
    /* EL MUNDO ENVUELVE TODO EL FLUJO: una sola tela viva de fondo, el hilo
     * del pedido arriba y el momento en medio. El fondo no parpadea entre
     * momentos; solo cambia lo que flota encima. Ver src/styles-armazon.css. */
    <ProveedorPaso value={setMarca}>
      <ProveedorAtras value={atras}>
        <div className="tela-mundo armazon" data-clima={climaDelPaso(folio, momento, marca?.paso)}>
          <TelaViva />
          <Header
            puedeVolver={momento !== null}
            onAtras={atras.volver}
            onInicio={() => {
              /* En la bienvenida con un pedido a medias OFRECIDO ya se está en
               * el inicio: la casita no hace nada. Volver al inicio lo borraba
               * sin preguntar (Diego, 2026-10-16: nada se borra sin confirmar). */
              if (momento === null && borrador && !folio) return;
              if ((hayCaptura || borrador) && !folio) setConfirmando(true);
              else volverAlInicio();
            }}
            carritoAbierto={carritoAbierto}
            onCarrito={setCarritoAbierto}
            onPagar={momento === "cerrar" ? undefined : pagar}
            onPersonalizar={irABordar}
            enMedio={
              <div className="flex items-center gap-3">
                {/* EL CHIP «4.1 · Logotipo» SE FUE (Diego, 2026-10-23): el paso vivo
                 * sigue en <html data-paso-del-flujo> para las pruebas. */}
                <HiloDelPedido
                  onIrA={folio || momento === null ? undefined : alHilo}
                  pasoActual={marca?.paso}
                  lejano={lejano}
                />
              </div>
            }
            alertas={folio || momento === null ? undefined : <CentroDeAlertas />}
          />

          {resolviendo && momento === "armar" && !folio && (
            <BarraResolviendo
              que={resolviendo.que}
              resuelto={yaResuelto}
              volverA={resolviendo.origen.momento === "cerrar" ? "resumen" : "donde-estaba"}
              onVolver={volverAlResumen}
            />
          )}

          <main ref={lienzo} className="armazon__momento">
            <Escena clave={claveMomento} direccion={direccion} className="armazon__escena">
              {folio ? (
                <Suspense fallback={null}>
                  <Cerrar onAtras={siguienteCliente} onSiguienteCliente={siguienteCliente} />
                </Suspense>
              ) : momento === null ? (
                <Paso0Bienvenida
                  pedidoNoGuardado={pedidoNoGuardado}
                  onElegir={(m) => {
                    /* Elegir camino es no retomar. Mientras el borrador sigue
                     * OFRECIDO el pedido no se guarda (ver `pedido-erp.tsx`), así
                     * que dejarlo colgado aquí hacía que todo lo que se capturara
                     * después no llegara al disco: una recarga lo perdía. */
                    if (borrador) descartarBorrador();
                    setModo(m);
                    irA("armar");
                  }}
                  /* Al retomar un borrador se entra por armar, que es donde se
                   * confirma con quien se esta atendiendo. Y se recupera el
                   * CAMINO —registrado o alta nueva— porque de eso depende qué
                   * bloque es el de cliente: sin esto, un borrador de cliente
                   * registrado entraba por la ficha de alta, que se cierra sola
                   * cuando ya está completa, y al regresar con la flecha la
                   * pantalla rebotaba otra vez al bordado. */
                  onRetomar={(registrado) => {
                    setModo(registrado ? "registrado" : "nuevo");
                    irA("armar");
                  }}
                />
              ) : momento === "armar" ? (
                <Suspense fallback={null}>
                  <Armar
                    modo={modo ?? "nuevo"}
                    onCerrar={pagar}
                    abrir={abrirEnArmar}
                    onVerCarrito={() => setCarritoAbierto(true)}
                    /* Buscar y no encontrar es un desenlace legitimo, no un error: se
                     * cambia de camino sin volver a la bienvenida y sin perder lo que
                     * ya se hubiera tecleado. */
                    onClienteNuevo={() => setModo("nuevo")}
                    onBloque={setBloque}
                  />
                </Suspense>
              ) : (
                <Suspense fallback={null}>
                  <Cerrar
                    onAtras={volverDelCierre}
                    onSiguienteCliente={siguienteCliente}
                    onVerCarrito={() => setCarritoAbierto(true)}
                  />
                </Suspense>
              )}
            </Escena>
          </main>

          {confirmando && (
            /* El título dice qué se pierde, contado: «¿Estás seguro?» no deja
             * decidir sin leer el resto. El foco entra en «Seguir aquí». */
            <ConfirmarAccion
              titulo={`¿Descartar el pedido?${
                partidas.length > 0
                  ? ` Se perderán ${partidas.length} prenda${partidas.length > 1 ? "s" : ""}${
                      numBordados > 0
                        ? ` y ${numBordados} bordado${numBordados > 1 ? "s" : ""}`
                        : ""
                    }`
                  : " Se pierde lo capturado del cliente"
              }`}
              detalle={
                partidas.length > 0
                  ? `${totales.prendas} piezas en total. El borrador de la tablet también se borra.`
                  : "El borrador de la tablet también se borra."
              }
              destruir="Descartar pedido"
              onCancelar={() => setConfirmando(false)}
              onConfirmar={volverAlInicio}
            />
          )}

          {/* El pie, cosido: lo que el servidor va a usar para calcular. */}
          <footer className="armazon__pie">
            <span>
              IVA {(totales.tasaIva * 100).toFixed(0)} % · lista {encabezado.lista}
            </span>
            <span>Serie {suc?.serie}</span>
            <AvisoDelErp />
            {/* 2026-12-28 (comentario 9): el pedido se guarda solo, y se dice. */}
            {hayCaptura && !folio && <IndicadorDeGuardado />}
            {/* Los avisos de la tablet viven UNA vez, aquí, no en cada pantalla,
             * y se corrigen aquí mismo: sucursal y quién atiende abren su
             * selector (auditoría UX, punto 2). */}
            <AtencionEnElPie />
            <InterruptorDeUso />
            <OyenteDelRelevo />
            <AjusteAlBastidor />
          </footer>
        </div>
      </ProveedorAtras>
    </ProveedorPaso>
  );
}

/* ── El lugar del flujo, por pestaña ─────────────────────────────────────── */

type LugarDelFlujo = {
  momento: Momento | null;
  modo: "registrado" | "nuevo" | null;
  bloque: "cliente" | "prendas" | "bordado";
};

function leerLugar(): LugarDelFlujo | null {
  try {
    const crudo = window.sessionStorage.getItem(LLAVE_LUGAR);
    if (!crudo) return null;
    const l = JSON.parse(crudo) as Partial<LugarDelFlujo>;
    const momento = l.momento === "armar" || l.momento === "cerrar" ? l.momento : null;
    const modo = l.modo === "registrado" || l.modo === "nuevo" ? l.modo : null;
    const bloque =
      l.bloque === "prendas" || l.bloque === "bordado" ? l.bloque : ("cliente" as const);
    return { momento, modo, bloque };
  } catch {
    /* Sin storage (modo privado, bloqueado): no hay lugar que recuperar. */
    return null;
  }
}

function guardarLugar(l: LugarDelFlujo | null): void {
  try {
    if (!l || l.momento === null) window.sessionStorage.removeItem(LLAVE_LUGAR);
    else {
      /* El lugar DENTRO del camino del logotipo (`lugar-del-camino.ts`) lo
       * anotan los estudios en este mismo registro: se conserva mientras el
       * bloque siga siendo el bordado; al salir de ahí, se suelta. */
      const camino = l.bloque === "bordado" && l.momento === "armar" ? leerLugarDelCamino() : {};
      window.sessionStorage.setItem(LLAVE_LUGAR, JSON.stringify({ ...camino, ...l }));
    }
  } catch {
    /* Sin storage la recarga vuelve a ofrecer el borrador: lo de siempre. */
  }
}

/** El clima de la tela según el paso (upgrade estético, D2 de Diego,
 *  2026-10-20). Sólo pinta: `styles-acabado.css` enciende un lavado distinto
 *  por paso. La bienvenida y el comprobante quedan en la tela limpia. */
function climaDelPaso(
  folio: unknown,
  momento: string | null,
  paso: string | undefined,
): "cliente" | "prendas" | "bordado" | "cierre" | undefined {
  if (folio || momento === null || !paso) return undefined;
  const n = Number.parseFloat(paso);
  if (n < 3) return "cliente";
  if (n < 4) return "prendas";
  if (n < 5) return "bordado";
  return "cierre";
}
