import {
  imagenesDelPedido,
  publicarImagenesDelPedido,
} from "@/components/flujo/cierre/imagenes-del-pedido";
import { TelasDeMuestra } from "./cierre/TelasDeMuestra";
import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Pencil } from "lucide-react";
import { Escena, Espera, Pregunta } from "@/components/tela";
import { useNivelAtras } from "@/lib/atras";
import { useMarcarPaso, volverComoElNavegador } from "./navegacion";
import {
  arteConAjuste,
  arteDelLogotipo,
  arteAlNtDe,
  claveDeArte,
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
import { notaDeReconstruccion } from "@/lib/vector/reconstruir-logotipo";
import type { AltaDeLogotipoNT, ImagenDelAlta } from "@/lib/alta-nt/contrato";
import { imagenParaElNTDesde } from "@/lib/alta-nt/imagen";
import { tecnicaDelCompilador } from "@/components/erp/AjustarLogotipo";
import { cargosDe, costoBordadoDe, usePedido } from "@/lib/pedido-erp";
import { importeDe, piezasDe, serviciosDe, subtotalPrendasDe, type Eleccion } from "@/lib/calculo";
import { cargosDeDigitalizacion, faltanDigitalizaciones } from "@/lib/digitalizacion";
import { faltaExistencia, sucursalEsLibre } from "@/lib/existencia";
import { faltaParaCotizar, faltaParaPedido, PROSPECTO_VACIO } from "@/lib/cotizacion";
import { folioSugerido } from "@/lib/pedido-erp";
import { CodigoDelPedido } from "@/components/flujo/cierre/CodigoDelPedido";
import { esMostrador } from "@/lib/sat";
import {
  bloqueosConPaso,
  type BloqueoConPaso,
  hayBordado as hayBordadoEnPedido,
  MOTIVO_SOLO_COTIZACION,
  tallasSoloCotizacion,
} from "@/lib/cierre";
import { bordadosImposibles, falta3D } from "@/lib/limites-logo";
import { AVISO_CORTE_EN_POSICION, tallasConCorteEnConflicto } from "@/lib/manga-del-renglon";
import { logotiposSinPrecio } from "@/lib/cotizacion-vida";
import { useCobro } from "./cierre/useCobro";
import { useEvidenciaFirma } from "./cierre/useEvidenciaFirma";
import { ComprobanteLevantado } from "./cierre/ComprobanteLevantado";
import { HojaDelPedido } from "./cierre/HojaDelPedido";
import { SeccionTotales } from "./cierre/SeccionTotales";
import { PartidaDigitalizaciones } from "./cierre/PartidaDigitalizaciones";
import { ResumenCostos } from "./cierre/ResumenCostos";
import { SeccionCobro } from "./cierre/SeccionCobro";
import { ComoLeAvisamos } from "./cierre/ComoLeAvisamos";
import { SeccionFirma } from "./cierre/SeccionFirma";
import { BarraCierre, FaltaEnFirma, FaltaPorGenerar, PuntoQueFalta } from "./cierre/BarraCierre";
import {
  IR_AL_SUBPASO,
  recordarSubPasoDelCierre,
  tomarSubPasoAlVolver,
  type SubPasoDelCierre,
} from "@/lib/resolver-alarma";
import { InterruptorTodasLasFamilias } from "./cierre/InterruptorTodasLasFamilias";
import "./cierre/cierre-tela.css";
import { SolicitudesDeLogotipo } from "./cierre/DatosDelAltaEnElCierre";
import { solicitudesSinCerrar } from "@/lib/solicitud-de-logotipo";
import { logosNuevosDelPedido } from "@/lib/erp/plan-json";

/** El cierre está (o va a estar) volviendo a trazar el vector de este arte. */
const esperandoVector = (a: ArteParaDiseno): boolean =>
  a.estado === "preparando" || (a.estado === "sin-portal" && a.reconstruible);

/** El JPG del alta es de un arte Y de la imagen elegida para el NT. */
const claveDelJpg = (e: Eleccion): string => `${claveDeArte(e)}::${arteAlNtDe(e).imagen}`;

export function Paso4Cerrar({
  onAtras,
  onSiguienteCliente,
  onVerCarrito,
}: {
  onAtras: () => void;
  /** Abre la hoja del carrito: el «Pedido» del cierre es de sólo lectura y lo
   *  que se cambia, se cambia allí. Sin él, «Editar» regresa a armar. */
  onVerCarrito?: (() => void) | undefined;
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
    entrega,
    observaciones,
    setObservaciones,
    firma,
    consentimiento,
    paramsFirmados,
    evidencia,
    pagos,
    folio,
    folioProvisional,
    avisoFirmaCaida,
    levantando,
    setEntrega,
  } = usePedido();
  const [verObs, setVerObs] = useState(false);
  /* SÓLO VENTA EN SUCURSAL (Diego, 2026-10-23): sin la sección «¿Dónde se
   * entrega?» no hay manera de elegir domicilio en pantalla; un borrador viejo
   * o Reno que lo traiga se regresa a recoger en sucursal, para que ninguna
   * validación del cierre pida un domicilio que ya no se puede capturar. */
  useEffect(() => {
    if (entrega.tipo !== "TIENDA") setEntrega({ tipo: "TIENDA", paqueteria: "TIENDA" });
  }, [entrega.tipo, setEntrega]);
  /* EL CIERRE EN SUB-PASOS, una pregunta por pantalla. Solo cambia qué se
   * enseña: el store, las reglas y los montos son los mismos de siempre. */
  /* Al volver de resolver una alarma se abre en el sub-paso desde donde se
   * tocó (`resolver-alarma.ts`), no otra vez en «pedido». */
  const [paso, setPaso] = useState<PasoCierre>(() => tomarSubPasoAlVolver() ?? "pedido");
  useEffect(() => {
    recordarSubPasoDelCierre(paso);
  }, [paso]);
  useEffect(() => () => recordarSubPasoDelCierre(null), []);
  const [direccion, setDireccion] = useState<"adelante" | "atras">("adelante");
  /* La cotizacion es un pedido SIN COMPROMISO: no pide anticipo ni fecha, y
   * puede ir a nombre de un prospecto. En mostrador mucha gente entra solo a
   * preguntar precios, y hasta hoy la plataforma los obligaba a levantar un
   * pedido o irse con las manos vacias. */
  const [folioCotizacion, setFolioCotizacion] = useState<string | null>(null);
  /* R24 · Sin la linea de digitalizacion el pedido no recibe seguimiento y
   * nadie se entera. En el sistema actual eso es un punto de falla silencioso;
   * aqui es una validacion dura: el pedido no se puede levantar. */
  const servicios = serviciosDe(partidas);
  const faltaDigi = faltanDigitalizaciones(
    partidas,
    servicios.map((x) => x.detalle),
  );
  /* TODOS los cargos del motor, también los que no suman: la partida del
   * cierre y el PDF los enseñan marcados. */
  const cargosDigi = useMemo(() => cargosDeDigitalizacion(partidas), [partidas]);

  /* R1 y R2 · Existencia, traducidas de ValidarInventario.cs del ERP.
   * La regla está completa y muerde en cuanto haya feed de inventario. Hoy no
   * lo hay, así que lo que sale es el conteo de renglones sin verificar: se
   * declara, no se finge. */
  const faltaStock = faltaExistencia(partidas, sucursalEsLibre(e.sucursal));

  const faltaCotizar = faltaParaCotizar(e, PROSPECTO_VACIO, partidas);
  /* R12 de estado-de-talla.ts (Diego 2026-10-06): tallas sin existencia en
   * tienda ni almacén → el pedido sólo se guarda como cotización. */
  const soloCotizacion = tallasSoloCotizacion(partidas);
  const faltaPedir = faltaParaPedido(e, PROSPECTO_VACIO, t);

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

  const cobro = useCobro(servicios);
  const { aCobrarHoy } = cobro;

  /* Un pedido con bordado necesita firma; uno sin bordado no tiene diseño que
   * aprobar, y pedirla sería un trámite inventado. */
  const hayBordado = hayBordadoEnPedido(partidas, opciones.incluirLogo);

  /* El aviso de flete/autorización de sucursal (ValidarPaqueteria.cs) se quitó
   * del cierre a pedido de Diego (2026-10-05): no se exige partida de flete ni
   * contraseña. La regla sigue en `sucursales-del-erp.ts` por si se retoma. */

  const evidenciaFirma = useEvidenciaFirma();
  const { firmaVigente } = evidenciaFirma;

  /* Lo que impide levantar el pedido lo decide cierre.ts, no esta pantalla.
   * Antes eran diez condiciones dentro del `disabled` del botón, y el
   * checklist calculaba lo mismo por su lado: dos verdades del cierre que
   * podían desmentirse entre sí. Ahora la lista es una sola. */
  const impedimentos: BloqueoConPaso[] = [
    ...bloqueosConPaso({
      encabezado: e,
      partidas,
      totales: t,
      entrega,
      firma: firmaVigente,
      evidencia,
      incluirLogo: opciones.incluirLogo,
      pagos,
      aCobrar: aCobrarHoy,
    }),
    /* 2026-10-23 (Diego) · la solicitud de cada logotipo nuevo se cierra antes
     * de levantar (`lib/solicitud-de-logotipo.ts`). Sólo en la tablet: es un
     * paso de captura, no un dato que el servidor cobre. */
    ...solicitudesSinCerrar(
      partidas,
      logosNuevosDelPedido(partidas).map((l) => l.llave),
    ).map((que) => ({ paso: "pedido" as const, que })),
  ];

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
      /* LA IMAGEN ELEGIDA con el circulito del paso 3 (`arteAlNtDe`), no
       * siempre el recorte: la llave lleva la elección para que cambiarla
       * rehaga el JPG. */
      const png = arteAlNtDe(logotipo.eleccion).png;
      const clave = claveDelJpg(logotipo.eleccion);
      if (!png || jpgPedidos.current.has(clave)) continue;
      jpgPedidos.current.add(clave);
      /* DESDE EL VECTOR si pasó la compuerta de fidelidad; si no, de la foto
       * (`imagenParaElNTDesde` dice cuál en `fuenteDelJpg`). */
      const vec = arte.estado === "vector" ? arte.arte : null;
      imagenParaElNTDesde({
        png,
        svg: vec?.vector.svg ?? null,
        fidelidad: vec?.fidelidad ?? null,
      }).then(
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
        const png = arteAlNtDe(logotipo.eleccion).png;
        const jpg = jpgs[claveDelJpg(logotipo.eleccion)];
        if (png && !jpg) return null;
        /* Si el arte lo reconstruyó un modelo de imagen, el NT lo recibe dicho
         * en `observacion`, antes de las notas de mostrador. */
        const reconstruccion = logotipo.usos
          .map((u) => u.eleccion.arte?.reconstruccion)
          .find(Boolean);
        const notas = [
          ...(reconstruccion ? [notaDeReconstruccion(reconstruccion)] : []),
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
            /* El agente es texto libre (hasta 80): va de candidato de `agente`,
             * NO a `qgenera` (varchar(15), «usuario de la sesión»). Sin
             * `usuarioDeSesion` el alta lo marca pendiente con su motivo, y el
             * servidor lo llena con el usuario verificado si cabe
             * (`alta-nt/entrada.ts`). Nunca se corta. */
            usuario: e.agente,
            tipo: tecnicaDelCompilador(logotipo.eleccion.tipo),
            imagen: jpg?.img ?? null,
            motivoSinImagen:
              jpg?.fallo ?? "El pedido no guarda el arte trabajado de este logotipo.",
            ...(notas.length ? { observacion: notas.join(" · ") } : {}),
            descripcion,
            /* Contacto para que el cliente autorice el diseño: el armado lo
             * valida con contacto-del-alta.ts (faltaDeContacto). */
            celular: e.telefono,
            correo: e.correo,
          }),
        );
      }),
    [conArte, jpgs, e],
  );
  /* Los JPG también para «Simular envío» (el JSON copiado los lleva). */
  useEffect(() => {
    publicarImagenesDelPedido(imagenesDelPedido(altasNT, conArte));
  }, [altasNT, conArte]);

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
      /* v40 · La partida «Digitalizaciones» del PDF: los mismos cargos que
       * enseña el cierre, con su motivo. */
      digitalizaciones: cargosDigi,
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
    cargosDigi,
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

  /* COBRO Y LEVANTAR SON UNA PANTALLA (auditoría UX #3): el cobro no es
   * parte de la cadena de 6 toques y sin anticipo que elegir era una tarjeta
   * sin decisión. «Levantar el pedido» sigue siendo su propio toque y la
   * firma, su propio sub-paso, antes. */
  const pasos = PASOS_DEL_CIERRE.filter((p) => p.id !== "firma" || hayBordado).map((p) =>
    p.id === "levantar" && t.total > 0
      ? { ...p, nombre: "Cobro y levantar", pregunta: "¿Cuánto deja hoy?" }
      : p,
  );
  const iPaso = Math.max(
    0,
    pasos.findIndex((p) => p.id === paso),
  );
  const vivo = pasos[iPaso]!;
  const siguiente = pasos[iPaso + 1];
  const ir = (id: PasoCierre) => {
    const destino = pasos.findIndex((p) => p.id === id);
    setDireccion(destino < iPaso ? "atras" : "adelante");
    setPaso(id);
  };
  /* La campana, con el cierre abierto, salta al sub-paso que resuelve. */
  const irVivo = useRef(ir);
  irVivo.current = ir;
  useEffect(() => {
    const oir = (e: Event) => irVivo.current((e as CustomEvent<SubPasoDelCierre>).detail);
    window.addEventListener(IR_AL_SUBPASO, oir);
    return () => window.removeEventListener(IR_AL_SUBPASO, oir);
  }, []);

  /* Atrás del header: dentro del cierre, primero regresa de sub-paso. */
  useNivelAtras({
    profundidad: 5,
    puede: () => !folio && iPaso > 0,
    volver: () => ir(pasos[iPaso - 1]!.id),
  });
  /* 5.1 Pedido · 5.2 Firma · 5.3 Cobro y levantar (PASOS_DEL_FLUJO). La clave
   * es del sub-paso, no de su índice: sin bordado no hay firma y de 5.1 se
   * pasa a 5.3. */
  useMarcarPaso(folio ? null : SUBPASO_DEL_FLUJO[vivo.id]);

  if (folio) {
    return (
      <ComprobanteLevantado
        folio={folio}
        conArte={conArte}
        altasNT={altasNT}
        entradaDelPdf={entradaDelPdf}
        onSiguienteCliente={onSiguienteCliente}
      />
    );
  }

  /* v41 · 7-I: el cierre se ensancha para que la lista de partidas respire
   * y el resumen de costos viva a su derecha (ver `ResumenCostos`). */
  return (
    <div className="cierre-tela mx-auto flex w-full max-w-6xl flex-col min-[1600px]:max-w-[1720px]">
      <header className="cierre-tela__cabeza flex-col items-center">
        <CodigoDelPedido folio={folio} folioProvisional={folioProvisional} sucursal={e.sucursal} />
        {/* El encabezado del momento: las pruebas y el lector de pantalla lo
         * usan para saber que se llegó al cierre. La pregunta de cada sub-paso
         * va debajo, en Playfair. */}
        <h2 className="sr-only">{hayBordado ? "Revisa tu bordado y cierra" : "Revisa y cierra"}</h2>
        {/* LAS ETIQUETAS DEL CIERRE: cada sub-paso es una etiqueta chica de papel
         * (ojal y puntada azure, sin cordón propio: el hilo es el del pedido) que se
         * puede tocar para volver o saltar. Saltar no se salta nada: el botón
         * final sigue apagado con su lista de lo que falta. No es un
         * `nav[aria-label="Pasos del pedido"]` (flujo:36 exige que no exista). */}
        <ol className="cierre-tela__hilo" aria-label="Partes del cierre">
          {pasos.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                data-testid={`cierre-ir-${p.id}`}
                aria-current={p.id === vivo.id ? "step" : undefined}
                data-hecho={i < iPaso ? "" : undefined}
                onClick={() => ir(p.id)}
                className="cierre-tela__etiqueta"
              >
                <span className="cierre-tela__ojal" aria-hidden="true" />
                {p.nombre}
                <PuntoQueFalta paso={p.id} impedimentos={impedimentos} />
              </button>
            </li>
          ))}
        </ol>
      </header>

      {avisoFirmaCaida && (
        <p role="status" className="cierre-tela__aviso" data-tono="fuerte">
          {avisoFirmaCaida}
        </p>
      )}

      <Escena clave={vivo.id} direccion={direccion} className="cierre-tela__escena">
        <div className="cierre-tela__paso" data-compacto={vivo.id === "levantar" ? "" : undefined}>
          <Pregunta texto={vivo.pregunta} como="h2" />

          {vivo.id === "pedido" && (
            <div className="cierre-tela__cuerpo cierre-tela__cuerpo--pedido">
              <div className="cierre-tela__acciones-pedido flex flex-wrap items-center justify-end gap-2">
                {hayBordado && <InterruptorTodasLasFamilias />}
                {/* SÓLO LECTURA: lo que se cambia, se cambia en el carrito. */}
                <button
                  type="button"
                  data-testid="cierre-editar-pedido"
                  onClick={onVerCarrito ?? onAtras}
                  className="tela-boton-hilo"
                  data-variante="suave"
                >
                  <Pencil className="size-4" aria-hidden="true" />
                  Editar
                </button>
              </div>
              <FaltaPorGenerar impedimentos={impedimentos} partidas={partidas} />
              {soloCotizacion.length > 0 && (
                <p data-testid="cierre-solo-cotizacion" className="text-xs text-destructive">
                  Sólo cotización (sin existencia en tienda ni en almacén):{" "}
                  {soloCotizacion.join(", ")}.
                </p>
              )}
              {tallasConCorteEnConflicto(partidas).length > 0 && (
                <p
                  role="status"
                  data-testid="aviso-corte-de-manga-cierre"
                  className="cierre-tela__aviso"
                >
                  <span className="font-bold">Bordado en la manga que se recorta.</span>{" "}
                  {AVISO_CORTE_EN_POSICION} (
                  {tallasConCorteEnConflicto(partidas)
                    .map((x) => `${x.modelo} talla ${x.talla}`)
                    .join(", ")}
                  )
                </p>
              )}
              <div className="cierre-tela__lista">
                {/* LA HOJA DEL PEDIDO (Diego, 2026-10-19): formato de la hoja digital
                 * de Antonio; sustituye el carrusel de partidas. */}
                <HojaDelPedido />
                {/* v40 · La partida propia de digitalizaciones: las que cobran y las
                 * que solo se avisan, con el motivo del motor. */}
                <PartidaDigitalizaciones cargos={cargosDigi} />
                {/* Las telas de muestra de los logotipos nuevos, juntas y al final
                 * del resumen (Diego, 2026-10-13). */}
                <TelasDeMuestra />
                {/* «Existencia sin verificar» vive en la lista del cierre
                 * (`cierre.ts`); el párrafo duplicado salió el 2026-10-15. */}
                <details className="cierre-tela__mas mt-3">
                  <summary>Más opciones del total</summary>
                  <SeccionTotales soloOpciones />
                </details>
              </div>
              {/* EL RESUMEN DE COSTOS: panel sticky a la derecha en horizontal,
               * barra que se abre como hoja en pantallas angostas. Lleva el
               * `total-del-cierre` que leen las pruebas. */}
              <div className="cierre-tela__columna-total">
                <ResumenCostos cargosDigi={cargosDigi} />
                {/* «Sí, así va» en la misma columna fija que el total (arriba en ancho,
                 * debajo de la barra en angosto): siempre a la mano (Diego, 2026-10-06). */}
                {siguiente && (
                  <button
                    type="button"
                    data-testid="cierre-continuar"
                    className="tela-boton-hilo cierre-tela__continuar"
                    onClick={() => ir(siguiente.id)}
                  >
                    Sí, así va
                  </button>
                )}
              </div>
            </div>
          )}

          {/* «¿CUÁNDO LO ENTREGAMOS?» SE FUE DEL CIERRE (Diego, 2026-09-30):
           * en mostrador la fecha la acuerda el NT, no la tablet. Sin fecha el
           * pedido no se bloquea (R9, `entrega-plazo.ts`: «hay pedidos que se
           * llevan en el momento»), y la entrega nace en TIENDA, así que no hay
           * domicilio que exigir. El aviso del agente que vivía en ese paso
           * pasa al cobro para no perderse. */}
          {vivo.id === "firma" && (
            <div className="cierre-tela__cuerpo cierre-tela__lista">
              <FaltaEnFirma impedimentos={impedimentos} />
              <SeccionFirma evidenciaFirma={evidenciaFirma} />
            </div>
          )}

          {/* EL TOTAL NO SE REPITE AQUÍ: ya lo dicen el hilo y el resumen. */}
          {vivo.id === "levantar" && (
            <div className="cierre-tela__cuerpo cierre-tela__lista">
              {t.total > 0 && <SeccionCobro cobro={cobro} />}
              {/* WhatsApp/correo opcional: salió del paso 1 (2026-10-15). */}
              <ComoLeAvisamos />
              {/* «¿DÓNDE SE ENTREGA?» SALIÓ (Diego, 2026-10-23): por ahora sólo es
               * venta en sucursal. El pedido viaja al NT como recoger en sucursal
               * (`entrega.tipo = "TIENDA"`, ver el efecto de arriba). */}
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => setVerObs((v) => !v)}
                  className="touch text-sm font-bold text-primary"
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
              </div>
              <SolicitudesDeLogotipo />
              {levantando && <Espera etapa="Levantando el pedido…" />}
              <BarraCierre
                onAtras={() => volverComoElNavegador(onAtras)}
                impedimentos={impedimentos}
                faltaStock={faltaStock}
                sinPrecioLogo={sinPrecioLogo}
                regaladas={regaladas}
                bordadoImposible={bordadoImposible}
                sin3D={sin3D}
                faltaDigi={faltaDigi}
              />
              {/* «SOLO COTIZAR», la salida discreta: cuando el pedido todavía
               * no se puede levantar, se ofrece la cotización. */}
              {(faltaPedir.length > 0 || soloCotizacion.length > 0) &&
                faltaCotizar.length === 0 &&
                t.total > 0 && (
                  <section className="cierre-tela__cotizar mt-4">
                    <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-azure">
                      <FileText className="size-3.5" />
                      Todavía no es pedido, pero sí es cotización
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-foreground">
                      {soloCotizacion.length > 0 ? MOTIVO_SOLO_COTIZACION : faltaPedir[0]!.que} Una
                      cotización no pide anticipo ni fecha, y el cliente se la lleva con los precios
                      en firme.
                    </p>
                    {folioCotizacion ? (
                      <p className="mt-3 rounded-xl border border-success/40 bg-success/10 px-3 py-2 text-xs font-bold text-success">
                        {/* LO QUE HACE DE VERDAD (auditoría A6): el folio se anota
                         * aquí y nada más; todavía no hay dónde guardarla. */}
                        Cotización {folioCotizacion} generada. Imprímesela al cliente con este
                        folio.{" "}
                        <span className="font-semibold text-warning-foreground">
                          Todavía no se guarda en el sistema: si regresa, el pedido se vuelve a
                          capturar.
                        </span>
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setFolioCotizacion(folioSugerido("CT"))}
                        className="tela-boton-hilo mt-3"
                        data-variante="suave"
                      >
                        <FileText className="size-4" />
                        Guardar como cotización
                      </button>
                    )}
                  </section>
                )}
            </div>
          )}

          {siguiente && vivo.id !== "pedido" && (
            <div className="cierre-tela__pie">
              {iPaso > 0 && (
                <button
                  type="button"
                  className="tela-boton-hilo"
                  data-variante="suave"
                  onClick={() => ir(pasos[iPaso - 1]!.id)}
                >
                  Atrás
                </button>
              )}
              <button
                type="button"
                data-testid="cierre-continuar"
                className="tela-boton-hilo"
                onClick={() => ir(siguiente.id)}
              >
                Continuar
              </button>
            </div>
          )}
        </div>
      </Escena>
    </div>
  );
}

type PasoCierre = "pedido" | "firma" | "levantar";
/* UNA PREGUNTA POR PANTALLA. El orden es el de los 6 taps: la firma
 * (consentimiento → firmar) va antes de levantar (confirmar). El cobro vive
 * en la pantalla de levantar (con total > 0 se llama «Cobro y levantar»). */
const SUBPASO_DEL_FLUJO: Record<PasoCierre, string> = {
  pedido: "5.1",
  firma: "5.2",
  levantar: "5.3",
};

const PASOS_DEL_CIERRE: { id: PasoCierre; nombre: string; pregunta: string }[] = [
  { id: "pedido", nombre: "Pedido", pregunta: "¿Así va tu pedido?" },
  { id: "firma", nombre: "Firma", pregunta: "Lee, acepta y firma" },
  { id: "levantar", nombre: "Levantar", pregunta: "¿Levantamos el pedido?" },
];
