import { partidasDelArteDeSueltas } from "@/lib/digitalizacion-suelta";
import {
  imagenesDelPedido,
  publicarImagenesDelPedido,
} from "@/components/flujo/cierre/imagenes-del-pedido";
import { TelasDeMuestra } from "./cierre/TelasDeMuestra";
import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Pencil } from "lucide-react";
import { Escena, Espera, Pregunta } from "@/components/tela";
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
import { armarAltaDelLogotipo, entradaDesdeEleccion } from "@/lib/alta-nt/armar";
import { notaDeReconstruccion } from "@/lib/vector/reconstruir-logotipo";
import type { AltaDeLogotipoNT, ImagenDelAlta } from "@/lib/alta-nt/contrato";
import { imagenParaElNTDesde } from "@/lib/alta-nt/imagen";
import { arteConHilosListo } from "@/lib/arte-con-hilos";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import {
  AVISO_IMAGEN_SIN_EL_HILO,
  huellaDelArteAlNt,
  mapaAlNtDe,
  pngAlNtConHilos,
} from "@/lib/imagen-al-nt";
import { tecnicaDelCompilador } from "@/lib/tecnica-del-compilador";
import { usePedido } from "@/lib/pedido-erp";
import { partidasConBordado, serviciosDe, type Eleccion } from "@/lib/calculo";
import { cargosDeDigitalizacion, faltanDigitalizaciones } from "@/lib/digitalizacion";
import { faltaExistencia, sucursalEsLibre } from "@/lib/existencia";
import { faltaParaCotizar, faltaParaPedido, PROSPECTO_VACIO } from "@/lib/cotizacion";
import { folioSugerido } from "@/lib/pedido-erp";
import { esMostrador } from "@/lib/sat";
import {
  RechazoDelErpAntesDeCobrar,
  SinRevisionDelErp,
  useRevisionDelErp,
} from "./cierre/RevisionDelErp";
import {
  bloqueoPorRevisionDelErp,
  bloqueosConPaso,
  type BloqueoConPaso,
  hayBordado as hayBordadoEnPedido,
  MOTIVO_SOLO_COTIZACION,
  tallasSoloCotizacion,
  TOPE_DE_OBSERVACIONES,
} from "@/lib/cierre";
import { bordadosImposibles, falta3D } from "@/lib/limites-logo";
import { motivosDeTextoIncompleto } from "@/lib/textos/texto-incompleto";
import { AVISO_CORTE_EN_POSICION, tallasConCorteEnConflicto } from "@/lib/manga-del-renglon";
import { logotiposSinPrecio } from "@/lib/cotizacion-vida";
import { useCobro } from "./cierre/useCobro";
import { useEvidenciaFirma } from "./cierre/useEvidenciaFirma";
import { ComprobanteLevantado } from "./cierre/ComprobanteLevantado";
import { HojaDelPedido } from "./cierre/HojaDelPedido";
import { FichasDeDigitalizacion } from "./DigitalizacionDelCatalogo";
import { SeccionTotales } from "./cierre/SeccionTotales";
import { PartidaDigitalizaciones } from "./cierre/PartidaDigitalizaciones";
import { ResumenCostos } from "./cierre/ResumenCostos";
import { ComoLeAvisamos } from "./cierre/ComoLeAvisamos";
import { SeccionFirma } from "./cierre/SeccionFirma";
import { BarraCierre, FaltaEnFirma, FaltaPorGenerar } from "./cierre/BarraCierre";
import {
  IR_AL_SUBPASO,
  recordarSubPasoDelCierre,
  tomarSubPasoAlVolver,
  type SubPasoDelCierre,
} from "@/lib/resolver-alarma";
import { InterruptorTodasLasFamilias } from "./cierre/InterruptorTodasLasFamilias";
import { RevisarEntrega } from "./cierre/RevisarEntrega";
import "./cierre/cierre-tela.css";

/** El cierre está (o va a estar) volviendo a trazar el vector de este arte. */
const esperandoVector = (a: ArteParaDiseno): boolean =>
  a.estado === "preparando" || (a.estado === "sin-portal" && a.reconstruible);

/** El JPG del alta es de un arte, de la imagen elegida para el NT Y de los
 *  hilos elegidos a mano (2026-12-09): cambiar un hilo rehace el JPG. */
const claveDelJpg = (e: Eleccion, mapa: MapaDeHilos | null): string =>
  `${claveDeArte(e)}::${huellaDelArteAlNt(e, mapa)}`;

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
    digitalizaciones,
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
    avisoFirmaCaida,
    levantando,
    setEntrega,
    avisosConfirmados,
  } = usePedido();
  const [verObs, setVerObs] = useState(false);
  /* SÓLO VENTA EN SUCURSAL (Diego, 2026-10-23): sin la sección «¿Dónde se
   * entrega?» no hay manera de elegir domicilio en pantalla; un borrador viejo
   * o Reno que lo traiga se regresa a recoger en sucursal, para que ninguna
   * validación del cierre pida un domicilio que ya no se puede capturar. */
  useEffect(() => {
    if (entrega.tipo !== "TIENDA") setEntrega({ tipo: "TIENDA", paqueteria: "TIENDA" });
  }, [entrega.tipo, setEntrega]);
  /* RESUMEN Y FIRMA EN UNA SOLA PANTALLA (Diego, 2026-11-24: sustituye el
   * cierre en dos pantallas «Pedido → Firma» del 28-oct y «Sí, así va» del
   * 06/23-oct). La hoja, el total, la firma y «Levantar» se recorren con el
   * scroll de siempre. Los sub-pasos de antes («pedido», «firma»,
   * «levantar») quedan como SECCIONES de la misma pantalla: la campana y el
   * regreso de una alarma llevan a la sección, ya no cambian de pantalla.
   * Consentimiento, firmar y levantar siguen siendo toques propios. */
  const [enfoque, setEnfoque] = useState<{ a: PasoCierre; n: number }>(() => ({
    a: tomarSubPasoAlVolver() ?? "pedido",
    n: 0,
  }));
  useEffect(() => {
    recordarSubPasoDelCierre(enfoque.a);
  }, [enfoque.a]);
  useEffect(() => () => recordarSubPasoDelCierre(null), []);
  /* La cotizacion es un pedido SIN COMPROMISO: no pide anticipo ni fecha, y
   * puede ir a nombre de un prospecto. En mostrador mucha gente entra solo a
   * preguntar precios, y hasta hoy la plataforma los obligaba a levantar un
   * pedido o irse con las manos vacias. */
  const [folioCotizacion, setFolioCotizacion] = useState<string | null>(null);
  /* R24 · Sin la linea de digitalizacion el pedido no recibe seguimiento y
   * nadie se entera. En el sistema actual eso es un punto de falla silencioso;
   * aqui es una validacion dura: el pedido no se puede levantar. */
  /* Con el bordado apagado no se cobra la digitalización de sus logos. */
  const conLogos = useMemo(
    () => partidasConBordado(partidas, opciones.incluirLogo),
    [partidas, opciones.incluirLogo],
  );
  const servicios = serviciosDe(conLogos, digitalizaciones);
  const faltaDigi = faltanDigitalizaciones(
    conLogos,
    servicios.map((x) => x.detalle),
  );
  /* TODOS los cargos del motor, también los que no suman: la partida del
   * cierre y el PDF los enseñan marcados. */
  const cargosDigi = useMemo(
    () => cargosDeDigitalizacion(conLogos, undefined, digitalizaciones),
    [conLogos, digitalizaciones],
  );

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

  const { aCobrarHoy } = useCobro(servicios);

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
  /* LA REVISIÓN DEL ERP ANTES DE COBRAR Y FIRMAR (bitácora 4-dic-2026,
   * CIE-02): el mismo JSON del envío, revisado sin escritura. Un rechazo
   * cierto frena «Levantar» y la firma; sin respuesta no frena, se dice. */
  const revision = useRevisionDelErp(!folio && partidas.length + digitalizaciones.length > 0);
  const deLaCaptura: BloqueoConPaso[] = [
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
      sueltas: digitalizaciones,
    }),
    /* «Solicitud de logotipo» SE FUE (Diego, 2026-10-24: «eso NO va, fue error,
     * elimínalo»): ya no bloquea levantar. La lógica queda en
     * `lib/solicitud-de-logotipo.ts`, sin uso en pantalla. */
  ];
  const textosSinTerminar = opciones.incluirLogo ? motivosDeTextoIncompleto(partidas) : [];
  const bloqueoDelErp = bloqueoPorRevisionDelErp(
    revision,
    deLaCaptura.some((m) => m.paso === "cliente" || m.paso === "pedido"),
  );
  const impedimentos: BloqueoConPaso[] = bloqueoDelErp
    ? [...deLaCaptura, bloqueoDelErp]
    : deLaCaptura;
  /* El rechazo que frena (no el que se calla porque la captura va a medias). */
  const rechazoDelErp = bloqueoDelErp && revision.estado === "rechazado" ? revision : null;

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
  /* Las digitalizaciones con logotipo también arman su JPG y su alta (2026-11-05). */
  const conArte = useMemo(
    () => fichasConArte([...partidas, ...partidasDelArteDeSueltas(digitalizaciones)]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [partidas, digitalizaciones, decididoDelArte],
  );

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
   * Viaja por `altasNT` al comprobante: `EnvioAlPuntoDeVenta` y `EnvioAlNT`
   * la mandan con el pedido. */
  const [jpgs, setJpgs] = useState<
    Record<string, { img: ImagenDelAlta | null; fallo?: string; sinElHilo?: boolean }>
  >({});
  const jpgPedidos = useRef<Set<string>>(new Set());
  /* «Volver a intentar» el JPG que salió sin el hilo elegido. */
  const [reintentoDeJpg, setReintentoDeJpg] = useState(0);
  useEffect(() => {
    for (const { arte, logotipo } of conArte) {
      if (arte.estado === "catalogo" || esperandoVector(arte)) continue;
      /* LA IMAGEN ELEGIDA con el circulito del paso 3 (`arteAlNtDe`), no
       * siempre el recorte: la llave lleva la elección para que cambiarla
       * rehaga el JPG. */
      const png = arteAlNtDe(logotipo.eleccion).png;
      /* CON EL HILO ELEGIDO YA PINTADO (Diego, 2026-12-09): el JPG salía del
       * arte sin recolorear aunque la pantalla enseñara el hilo nuevo. */
      const mapa = mapaAlNtDe(logotipo.usos);
      const clave = claveDelJpg(logotipo.eleccion, mapa);
      if (!png || jpgPedidos.current.has(clave)) continue;
      jpgPedidos.current.add(clave);
      /* DESDE EL VECTOR si pasó la compuerta de fidelidad; si no, de la foto
       * (`imagenParaElNTDesde` dice cuál en `fuenteDelJpg`). */
      const vec = arte.estado === "vector" ? arte.arte : null;
      pngAlNtConHilos(logotipo.eleccion, mapa, arteConHilosListo)
        .then(async (pintado) => ({
          img: await imagenParaElNTDesde({
            png: pintado.png ?? png,
            svg: vec?.vector.svg ?? null,
            fidelidad: vec?.fidelidad ?? null,
          }),
          /* El recoloreado falló: se dice en pantalla (auditoría 2026-12-09). */
          ...(pintado.sinElHilo ? { sinElHilo: true } : {}),
        }))
        .then(
          (listo) => setJpgs((m) => ({ ...m, [clave]: listo })),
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
  }, [conArte, reintentoDeJpg]);
  /* LOS JPG QUE VAN SIN EL HILO ELEGIDO: pendiente a la vista, con reintento. */
  const jpgsSinElHilo = conArte
    .map(({ logotipo }) => claveDelJpg(logotipo.eleccion, mapaAlNtDe(logotipo.usos)))
    .filter((clave, i, todas) => jpgs[clave]?.sinElHilo && todas.indexOf(clave) === i);
  const reintentarJpgs = () => {
    for (const clave of jpgsSinElHilo) jpgPedidos.current.delete(clave);
    setJpgs((m) =>
      Object.fromEntries(Object.entries(m).filter(([k]) => !jpgsSinElHilo.includes(k))),
    );
    setReintentoDeJpg((n) => n + 1);
  };
  const altasNT = useMemo<(AltaDeLogotipoNT | null | "catalogo")[]>(
    () =>
      conArte.map(({ arte, logotipo }) => {
        if (arte.estado === "catalogo") return "catalogo";
        if (esperandoVector(arte)) return null;
        const png = arteAlNtDe(logotipo.eleccion).png;
        const jpg = jpgs[claveDelJpg(logotipo.eleccion, mapaAlNtDe(logotipo.usos))];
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

  /* EL PDF QUE SE LLEVABA EL CLIENTE se apagó (Diego, 2026-10-28): el
   * generador sigue en `src/lib/pdf/` y `DescargaPdf.tsx`, sin montar
   * (DEFINIDO 2026-10-23). Su entrada ya no se arma en el cierre. */

  /* SIN PANTALLA DE COBRO (Diego, 2026-10-28): «¿Cuánto deja hoy?» salió
   * completa (anticipo, pago total, tarjeta, factura). El cobro se sigue
   * asentando solo (`useCobro`: anticipo mínimo con tarjeta) y caja lo ajusta
   * en el NT. Con bordado, el aviso y «Levantar» viven en la pantalla de la
   * firma: firmar y levantar siguen siendo dos toques distintos (6 taps).
   * Sin bordado no hay firma y queda la pantalla de levantar. */
  /* Las secciones que tiene ESTE pedido (sin bordado no hay firma). */
  const secciones: PasoCierre[] = hayBordado ? ["pedido", "firma"] : ["pedido", "levantar"];
  const ir = (pedido: PasoCierre) => setEnfoque((f) => ({ a: pedido, n: f.n + 1 }));
  /* La campana, con el cierre abierto, lleva a la sección que resuelve. */
  const irVivo = useRef(ir);
  irVivo.current = ir;
  useEffect(() => {
    const oir = (e: Event) => irVivo.current((e as CustomEvent<SubPasoDelCierre>).detail);
    window.addEventListener(IR_AL_SUBPASO, oir);
    return () => window.removeEventListener(IR_AL_SUBPASO, oir);
  }, []);

  /* AL VOLVER DE UNA ALARMA O AL TOCAR LA CAMPANA, la sección que resuelve
   * se trae a la vista (la casilla en la firma, «Levantar» sin bordado). Al
   * entrar normal la pantalla abre arriba, en la hoja. Sin sticky (DEFINIDO). */
  useEffect(() => {
    if (folio || enfoque.a === "pedido") return;
    const destino =
      enfoque.a === "firma" && hayBordado ? '[data-orden="consentimiento"]' : "[data-levantar]";
    const raf = requestAnimationFrame(() =>
      document.querySelector(destino)?.scrollIntoView({ block: "center", behavior: "auto" }),
    );
    return () => cancelAnimationFrame(raf);
  }, [enfoque, folio, hayBordado]);

  /* Una sola pantalla: «5.1 Pedido y firma» (PASOS_DEL_FLUJO). */
  useMarcarPaso(folio ? null : "5.1");

  if (folio) {
    return (
      <ComprobanteLevantado
        folio={folio}
        conArte={conArte}
        altasNT={altasNT}
        onSiguienteCliente={onSiguienteCliente}
        onCorregir={onVerCarrito ?? onAtras}
      />
    );
  }

  /* Lo que cierra el pedido: aviso al cliente, observaciones, «Levantar» y
   * la salida a cotización. Con bordado va bajo la firma; sin él, solo. */
  const levantar = (
    <>
      {/* WhatsApp/correo opcional: salió del paso 1 (2026-10-15). */}
      <ComoLeAvisamos />
      {/* v44 P7 · AVISOS DADOS AL CLIENTE: lo que se confirmó en el estudio con
       * «Ya se lo dije al cliente». Viaja a las observaciones y al PDF. */}
      {avisosConfirmados.length > 0 && (
        <section
          data-testid="avisos-confirmados-cierre"
          aria-label="Avisos dados al cliente"
          className="mt-3 rounded-xl border border-border bg-card px-3 py-2.5 text-sm"
        >
          <h3 className="font-bold">Avisos dados al cliente</h3>
          <ul className="mt-1 space-y-1">
            {avisosConfirmados.map(({ aviso, confirmacion }) => (
              <li key={aviso.id}>
                {(aviso.lineaCliente ?? aviso.mensaje).trim()}{" "}
                <span className="text-muted-foreground">
                  · {confirmacion.quien}, {confirmacion.cuando.slice(0, 16).replace("T", " ")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {/* «¿DÓNDE SE ENTREGA?» SALIÓ (Diego, 2026-10-23): por ahora sólo es
       * venta en sucursal. El pedido viaja al NT como recoger en sucursal
       * (`entrega.tipo = "TIENDA"`, ver el efecto de arriba). */}
      <div className="mt-3">
        <button
          type="button"
          onClick={() => {
            setVerObs((v) => !v);
            /* Sin foco automático (v44 · M01): el teclado tapaba «Levantar».
             * Al abrir, «Levantar» sigue a la vista. */
            requestAnimationFrame(() =>
              document
                .querySelector("[data-levantar]")
                ?.scrollIntoView({ block: "nearest", behavior: "auto" }),
            );
          }}
          aria-expanded={verObs}
          aria-controls="observaciones-del-pedido"
          className="touch text-sm font-bold text-primary"
        >
          {verObs ? "Ocultar" : "Ver"} observaciones y aviso legal
        </button>
        {verObs && (
          <textarea
            id="observaciones-del-pedido"
            aria-label="Observaciones del pedido"
            rows={4}
            /* El tope de la solicitud: pasado de ahí el servidor la rechaza entera. */
            maxLength={TOPE_DE_OBSERVACIONES}
            value={observaciones}
            onChange={(ev) => setObservaciones(ev.target.value)}
            className="mt-2 w-full resize-y rounded-xl border border-input bg-card px-3 py-2.5 text-sm leading-relaxed outline-none focus:border-primary"
          />
        )}
      </div>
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
              cotización no pide anticipo ni fecha, y el cliente se la lleva con los precios en
              firme.
            </p>
            {folioCotizacion ? (
              <p className="mt-3 rounded-xl border border-success/40 bg-success/10 px-3 py-2 text-xs font-bold text-success">
                {/* LO QUE HACE DE VERDAD (auditoría A6): el folio se anota
                 * aquí y nada más; todavía no hay dónde guardarla. */}
                Cotización {folioCotizacion} generada. Dale este folio al cliente para que lo anote.{" "}
                <span className="font-semibold text-warning-foreground">
                  Todavía no se guarda en el sistema: si regresa, el pedido se vuelve a capturar.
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
    </>
  );

  /* v41 · 7-I: el cierre se ensancha para que la lista de partidas respire
   * y el resumen de costos viva a su derecha (ver `ResumenCostos`). */
  return (
    <div className="cierre-tela mx-auto flex w-full max-w-6xl flex-col min-[1600px]:max-w-[1720px]">
      <header className="cierre-tela__cabeza flex-col items-center">
        {/* SIN PASTILLA DEL FOLIO PROVISIONAL NI PESTAÑAS (Diego, 2026-10-23):
         * «Pedido PB · folio al levantar EV… PROVISIONAL» y «Pedido · Firma ·
         * Cobro y levantar» salieron. Desde el 2026-11-24 el resumen y la firma
         * son una sola pantalla; firmar y levantar siguen siendo toques
         * propios (6 taps). El
         * folio provisional sigue sellando la evidencia; sólo dejó de verse. */}
        <h2 className="sr-only">{hayBordado ? "Revisa tu bordado y cierra" : "Revisa y cierra"}</h2>
      </header>

      {avisoFirmaCaida && (
        <p role="status" className="cierre-tela__aviso" data-tono="fuerte">
          {avisoFirmaCaida}
        </p>
      )}
      {jpgsSinElHilo.length > 0 && (
        <p
          role="alert"
          className="cierre-tela__aviso"
          data-tono="fuerte"
          data-testid="imagen-sin-el-hilo"
        >
          {AVISO_IMAGEN_SIN_EL_HILO}{" "}
          <button
            type="button"
            className="touch font-bold text-primary underline"
            data-testid="imagen-sin-el-hilo-reintentar"
            onClick={reintentarJpgs}
          >
            Volver a intentar
          </button>
        </p>
      )}

      <Escena clave="cierre" className="cierre-tela__escena">
        <div
          className="cierre-tela__paso"
          data-testid="cierre-subpaso"
          data-paso="pedido"
          data-pasos={secciones.join(" ")}
        >
          <Pregunta texto="¿Así va tu pedido?" como="h2" />

          <div className="cierre-tela__cuerpo cierre-tela__cuerpo--pedido">
            <div className="cierre-tela__acciones-pedido flex flex-wrap items-center justify-end gap-2">
              {hayBordado && <InterruptorTodasLasFamilias />}
              {/* v44 · P8B: la fecha de entrega en vivo (rayito, plazo,
               * temporada) y las tiendas para el traspaso. */}
              <RevisarEntrega />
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
            {rechazoDelErp && (
              <RechazoDelErpAntesDeCobrar
                revision={rechazoDelErp}
                onCorregir={onVerCarrito ?? onAtras}
              />
            )}
            {revision.estado === "sin-respuesta" && <SinRevisionDelErp revision={revision} />}
            {/* REV-2 (bitácora 4-dic-2026): sólo las clases que el ERP valida
             * contra existencia (pvValidaExiClase); las demás tallas vigentes
             * sin existencia ya se levantan y se surten de producción. */}
            {soloCotizacion.length > 0 && (
              <p data-testid="cierre-solo-cotizacion" className="text-xs text-destructive">
                Sólo cotización (sin existencia, y el ERP sólo vende esta prenda con existencia):{" "}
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
            {/* La hoja y el total llegan uno tras otro (sistema de movimiento):
             * una sola vez al entrar, luego quietos. */}
            <div
              className="cierre-tela__lista mov-entra"
              style={{ "--mov-i": 0 } as React.CSSProperties}
            >
              {/* LA HOJA DEL PEDIDO (Diego, 2026-10-19): formato de la hoja digital
               * de Antonio; sustituye el carrusel de partidas. */}
              <HojaDelPedido />
              {/* La digitalización como producto (Diego, 2026-11-04): su ficha
               * con el logotipo o «LOGOTIPO PENDIENTE», editable y quitable. */}
              <FichasDeDigitalizacion />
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
            <div
              className="cierre-tela__columna-total mov-entra"
              style={{ "--mov-i": 2 } as React.CSSProperties}
            >
              {/* «Sí, así va» SALIÓ (Diego, 2026-11-24): la firma está aquí abajo. */}
              <ResumenCostos cargosDigi={cargosDigi} />
            </div>
          </div>

          {/* «¿CUÁNDO LO ENTREGAMOS?» SE FUE DEL CIERRE (Diego, 2026-09-30):
           * en mostrador la fecha la acuerda el NT, no la tablet (R9,
           * `entrega-plazo.ts`), y la entrega nace en TIENDA. */}
          {/* LA FIRMA, BAJO LA HOJA Y SU TOTAL (2026-11-24). Con bordado:
           * consentimiento → firmar → trazo → levantar, cada uno su toque. Sin
           * bordado no hay diseño que aprobar: sólo el aviso y «Levantar». */}
          <section
            className="cierre-tela__firmar"
            data-testid="cierre-firmar"
            data-seccion={hayBordado ? "firma" : "levantar"}
            aria-labelledby="cierre-firmar-titulo"
          >
            <h3 id="cierre-firmar-titulo" className="cierre-tela__firmar-titulo">
              {hayBordado ? "Lee, acepta y firma" : "¿Levantamos el pedido?"}
            </h3>
            {/* Con un rechazo cierto del ERP no se firma un pedido que no va a
             * entrar: primero se corrige (CIE-02). */}
            {hayBordado && rechazoDelErp && (
              <RechazoDelErpAntesDeCobrar
                revision={rechazoDelErp}
                onCorregir={onVerCarrito ?? onAtras}
                testId="revision-erp-rechazo-firma"
              />
            )}
            {hayBordado && !rechazoDelErp && (
              <>
                {/* 2026-12-14 (orden de Diego) · con un texto bordado sin terminar
                 * no se firma: el motivo se dice aquí, tocable, y lleva a ese
                 * texto (`textos/texto-incompleto.ts`). */}
                <FaltaEnFirma
                  impedimentos={impedimentos.map((m) =>
                    textosSinTerminar.includes(m.que) ? { ...m, paso: "firma" as const } : m,
                  )}
                />
                {textosSinTerminar.length > 0 ? (
                  <p
                    role="status"
                    data-testid="firma-espera-textos"
                    className="cierre-tela__aviso text-center text-xs"
                    data-tono="fuerte"
                  >
                    La firma se abre cuando los textos bordados estén completos.
                  </p>
                ) : (
                  <SeccionFirma evidenciaFirma={evidenciaFirma} />
                )}
              </>
            )}
            {levantar}
          </section>
        </div>
      </Escena>
    </div>
  );
}

/* Las secciones de la pantalla única del cierre (antes, sub-pasos). La
 * firma (consentimiento → firmar) va antes de levantar (confirmar). */
type PasoCierre = SubPasoDelCierre;
