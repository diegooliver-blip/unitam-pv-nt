import { useEffect, useMemo, useRef, useState } from "react";
import { Image as IconoImagen, TriangleAlert, X } from "lucide-react";
import {
  anotarLugarDelCamino,
  tomarEstudioDelLogo,
  verEstudioDelLogo,
} from "@/lib/lugar-del-camino";
import { alPedirPaso } from "@/lib/pasos-del-logo";
import { motivoNoSePudoLeer } from "@/lib/formato-para-el-erp";
import { genericoDeSku, posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { useReportarArteEnCurso } from "./arte-en-curso";
import { SeccionDeHilos } from "@/components/erp/bordado/portal/hilos/SeccionDeHilos";
import { formatoMXN, listaValida } from "@/lib/precios";
import { cargoDigitalizacionConIva, POSICION_DEFAULT, encuadreDe } from "@/lib/bordado";
import { usePedido, type Eleccion } from "@/lib/pedido-erp";
import { urlArteLogo, nombreDeLogo } from "@/lib/logos-norte-url";
/* EL AJUSTE DEL BORDADO, REDISEÑADO · `components/erp/bordado/`.
 *
 * Los cuatro momentos de la cadena del logotipo viven ahora en su propia
 * carpeta y con su propia capa de movimiento (`styles-bordado.css`): de dónde
 * sale, cómo llega del celular, qué recibimos y cómo se ajusta. Lo que
 * cambió de cada uno está contado en la cabecera de su archivo. */
import { DeDondeSale } from "@/components/erp/bordado/DeDondeSale";
import {
  activarLote,
  alLlegarALaCola,
  cuantasEnLaCola,
  hayRelevoVivo,
  loteActivo,
  marcarParaRevisar,
  ponerEnLaCola,
  seRevisa,
  tomarDeLaCola,
  verLaCola,
  type LlegadaDelCelular,
} from "@/lib/relevo-del-pedido";
import { LlegaDelCelular } from "@/components/erp/bordado/LlegaDelCelular";
/* EL CAMINO AUTOMÁTICO · la estación que se ve mientras el sistema trabaja y
 * el resultado que queda a la vista. Sustituyen a `AsiLlego`: ya no hay nada
 * que confirmar para seguir; corregir es un enlace. */
import { EstacionDeBordado } from "@/components/erp/bordado/portal/automatico/EstacionDeBordado";
import { marca41 } from "@/lib/tiempos/reloj-4-1";
import { LoteDeLogotipos, TarjetaDelLogotipo } from "./TarjetaDelLogotipo";
import { ComoUsamosLaImagen } from "./ComoUsamosLaImagen";
import {
  ResultadoDelLogotipo,
  type ImagenParaElNT,
} from "@/components/erp/bordado/portal/automatico/ResultadoDelLogotipo";
import { arteAlNtDe } from "@/lib/imagen-al-nt";
import { corridaHD, hdEnPantalla, prepararCapacidadHD, useLogoHD } from "@/lib/logo-hd";
import { esArteIncrustado } from "@/lib/logos-norte-url";
import {
  type CajaNormalizada,
  type EtapaAutomatica,
} from "@/components/erp/bordado/portal/automatico/tipos";
import { arteConAjuste, claveDeArte } from "@/components/flujo/ficha-del-pedido";
import type { SalidaDelPortal } from "@/components/erp/bordado/portal/PortalDelLogotipo";
import { declaracionDelArte, type EleccionDelArte } from "@/lib/eleccion-del-arte";
import type { CajaPx } from "@/lib/recorte-del-logotipo";
import type { AvisoDeEtapa, LogotipoPreparado } from "@/lib/vector/preparar-logotipo";
import {
  arteVectorialPorOmision,
  eleccionPorOmision,
  fondoPorOmision,
} from "@/lib/vector/vector-por-omision";
import { confirmarMapa } from "@/lib/hilos-mapa";
import { clavePosicion } from "@/lib/ajuste-logo";
import type { MapaDeHilos as Mapa } from "@/lib/hilos-mapa";
import type { ArteVectorial, DecisionDeFondo } from "@/lib/arte-vectorial";
import type { ArteAjustado } from "@/lib/calculo";
import { esElMismoLogoNuevo, parcheDeMapa } from "@/lib/personalizacion/escribir-en-el-logotipo";
import { CombinacionesDeHilo } from "@/components/hilos/CombinacionesDeHilo";
import {
  conMapaDeCombinacion,
  llaveDelLogotipo,
} from "@/lib/personalizacion/combinaciones-de-hilo";
import type { EleccionDelOriginal, Recodificar } from "@/lib/erp/recodificacion";
import { edicionDelLogo } from "@/lib/erp/recodificacion-por-cambio";
import type { ArteHD } from "@/lib/logo-hd";
import { useNivelAtras } from "@/lib/atras";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { notaDeReconstruccion } from "@/lib/vector/reconstruir-logotipo";
import {
  type ArtePreparado,
  type ArteRecibido,
  type PropuestaReconstruida,
  prepararElArte,
  medidaAlMaximo,
  porQueSinMedida,
  resultadoDelLogotipo,
  type ResultadoAutomatico,
  type VistaAutomatica,
  ETAPAS_AL_ARRANCAR,
  arteAjustadoDe,
  arteConLaMedidaDelAjuste,
  aroDeLaPosicionEnLasTallas,
  ARTE_SIN_CONTORNO,
} from "./camino-automatico";
import { useMedidaDelArte } from "./useMedidaDelArte";
import { ArregloDelLogotipo, type ArregloGuardado } from "./ArregloDelLogotipo";
import { TuLogo } from "./TuLogo";
import { loQueGuardaTuLogo, type LoDeTuLogo } from "@/lib/tu-logo";
import { EditarLogotipo } from "./EditarLogotipo";
import {
  generadasConElArte,
  reducirFotoOriginal,
  sustitucionDelArte,
  type Edicion,
} from "@/lib/editar-logotipo";

/* ── Logotipo: dos caminos, IGUALES PARA TODO EL MUNDO ─────────────────────
 * 1. Los logotipos que ya existen a nombre de ese cliente: se listan.
 * 2. El índice completo, o el arte que trae (celular o tablet).
 *
 * El primer camino ya no depende de por dónde se capturó al cliente. Ver
 * `logotiposANombreDe` en `@/server/logotipos/sugerencias.server`, que es donde está contado
 * por qué esa diferencia era un defecto y no una regla.
 */

export function Logo({
  el,
  sku,
  talla,
  cliente,
  cmDestino,
  onElegir,
  onEstado,
  onRetener,
  onAlTamano,
  onAvanceEnPantalla,
  onTarjetaEnPantalla,
  volverALaTarjeta = 0,
  abrirEnHilos = false,
  onHilosAbiertos,
  saludados,
  mapaLeido,
  setMapaLeido,
  fondoDelArte,
  setFondoDelArte,
  setArteVectorial,
  setSalidaDelPortal,
  setEleccionDelArte,
  onAjusteDelBordado,
  onSinLogotipo,
  lugarElegido,
  pedirReemplazo = 0,
  pedirEditar = 0,
  onEditarAtendido,
  onQuitarDeLaPosicion,
  onReemplazoAtendido,
  onAgregarOtro,
  onAgregarTexto,
  colorDePrenda = null,
}: {
  /** «Agregar otro logotipo» dentro del arreglo y de «¿Así está bien?»: el
   *  «+» de abajo quedaba bajo la barra fija de «Atrás» en la tablet y el
   *  toque no le llegaba (Diego, 2026-10-29: «no me está funcionando»). */
  onAgregarOtro?: (() => void) | undefined;
  /** «+ Texto» junto a «Agregar otro logotipo» en la tarjeta (v51, Diego
   *  2026-12-02): con el logotipo listo todavía se puede agregar un texto. */
  onAgregarTexto?: (() => void) | undefined;
  /** Color CSS de la prenda de la partida, si se conoce: «Tu logo» ofrece
   *  «Verlo sobre la prenda» sólo con él (C22). */
  colorDePrenda?: string | null;
  /** «Reemplazar archivo» desde «Logotipos de este pedido» o el panel del
   *  tamaño (MEJORAS-2026-10-14 §2): cada número nuevo quita este arte con
   *  `quitarElArte` —con su aviso si ya se generó— y se vuelve a preguntar de
   *  dónde sale la foto. 0 = nada pendiente. */
  pedirReemplazo?: number;
  /** «Editar logotipo» desde el menú del logo en el Estudio de bordado
   *  (2026-11-13): cada número nuevo abre el panel de edición. */
  pedirEditar?: number;
  onEditarAtendido?: () => void;
  onReemplazoAtendido?: () => void;
  /** Quitar el logotipo de esta posición (Diego, 2026-11-13). Sustituye a
   *  «Ajustar logotipo»; vale también para el copiado de «Comprar otra vez». */
  onQuitarDeLaPosicion?: () => void;
  /** El lugar que ya se confirmó en «¿en qué parte va?». */
  lugarElegido: string;
  /** Se cerró el código sin que llegara nada (Diego, 2026-10-26): quien abrió
   *  este 4.1 con «Agregar otro logotipo» quita su cajón vacío y regresa. */
  onSinLogotipo?: () => void;
  /** Lo que el portal ya entregó para este bordado, y cómo anotarlo. Vive
   *  fuera de `Logo` porque `Logo` se desmonta con la pregunta 3. */
  setSalidaDelPortal: (s: SalidaDelPortal | undefined) => void;
  setEleccionDelArte: (e: EleccionDelArte | null) => void;
  /** ESCRIBE EN LA ELECCIÓN lo que decide el ajuste: medida, aro, clave,
   *  posición y tamaño. Es la única fuente: la prenda, el carrito, la ficha y
   *  el PDF lo derivan de ahí. */
  onAjusteDelBordado: (parche: Partial<Eleccion>) => void;
  el: Eleccion;
  /** EL SKU REAL DE LA PARTIDA, no un modelo de ejemplo.
   *
   *  Aquí iba `modelo="PLCGCCFJ62"` escrito a mano —un Polo Caballero— y el
   *  ajuste del bordado salía SIEMPRE de las posiciones de ese polo: daba igual
   *  que el cliente hubiera pedido una bata, una filipina o una gorra. La
   *  medida máxima, el aro, la clave de tamaño y el PRECIO se calculaban contra
   *  la prenda equivocada, y nada en pantalla lo decía.
   *
   *  El catálogo del ERP solo cubre Polo Caballero —18 de 512 prendas—, así que
   *  con el SKU real la mayoría se queda sin posiciones. Eso no es una
   *  regresión: es el hueco que estaba tapado. `posicionesDeLaPrenda` lo
   *  declara y la pantalla lo enseña. */
  sku: string;
  /** LA TALLA REAL DE LA PARTIDA, no una de ejemplo.
   *
   *  Aquí el estudio arrancaba en `"0L"` escrito a mano y nada lo sincronizaba
   *  con la talla vendida. El máximo de bordado está tabulado TALLA POR TALLA,
   *  así que un pedido de 4L se medía, se encajaba, se le derivaba el tamaño y
   *  se le ponía precio con la regla de 0L —y el precio del logotipo va de
   *  $38.79 a $111.21 según el tamaño que salga—.
   *
   *  Se notaba poco porque 0L es una de las cinco tallas que TODAS las
   *  posiciones cubren: el camino de error nunca fallaba, solo contestaba la
   *  pregunta equivocada. */
  talla: string;
  cliente: string;
  cmDestino: number | null;
  onElegir: (
    clave: string,
    nombre: string,
    arteDelCliente: boolean,
    arte?: ArteAjustado,
    /** Del índice y de otra sucursal: se recodifica (Diego, 2026-10-16). */
    recodificar?: Recodificar | null,
    /** Técnica y escalón del original recodificado (PB 10609, 2026-10-27). */
    delOriginal?: Pick<EleccionDelOriginal, "tipo" | "tamano" | "deSucursal">,
  ) => void;
  /** EN QUÉ VA EL LOGOTIPO, en un renglón, hacia arriba.
   *
   * Los hilos que se leyeron y el cargo de digitalización viven en el estado de
   * este componente, y este componente se desmonta en cuanto la entrevista pasa
   * al paso 4. El dato se iba con él: para saber cuántos hilos trae el logotipo
   * había que volver a abrir el paso 3, o el estudio. Se sube a la tira de
   * pasos, que es lo único de esta pantalla que siempre está a la vista. */
  onEstado: (texto: string | null) => void;
  /** Qué artes ya se saludaron, incluido lo que preparamos nosotros. Lo tiene
   *  `Editor` porque sobrevive al desmontaje de este componente. */
  saludados: React.RefObject<Set<string>>;
  /** Los hilos que el sistema leyó de este arte, y cómo avisar que cambiaron.
   *  También los guarda `Editor`, por la misma razón. */
  mapaLeido: Mapa | null;
  setMapaLeido: (m: Mapa | null) => void;
  /** QUÉ SE DECIDIÓ DEL FONDO DE ESTE ARTE, y cómo avisar que cambió. Lo
   *  guarda `Editor` por lo mismo que los hilos: es de la ficha del logotipo y
   *  tiene que sobrevivir a que la entrevista pase al paso 4. Lo escriben las
   *  dos vías —la parada de la recepción y el portal del estudio— en el mismo
   *  campo. */
  fondoDelArte: DecisionDeFondo | null;
  setFondoDelArte: (f: DecisionDeFondo | null) => void;
  /** EL ARTE VECTORIAL QUE SALIÓ DEL PORTAL DEL ESTUDIO, hacia el cierre. Sube
   *  sin pasar por el estado de este componente: aquí no se pinta, y guardarlo
   *  sólo serviría para tener dos copias del mismo trazo.
   *
   *  `null` es la ruta de escape —se siguió sin vectorizar—, y se anota: el
   *  cierre lo dice con esas palabras en vez de callar que no hay carpeta. */
  setArteVectorial: (a: ArteVectorial | null | undefined) => void;
  /** Hay una pantalla de este componente encima, o un arte a medio preparar:
   *  la entrevista de arriba tiene que quedarse quieta hasta que se suelte. Sin
   *  esto, contestar la pregunta 3 desmonta este componente y se lleva consigo
   *  la recepción del logotipo y el ajuste del bordado. */
  onRetener: (reteniendo: boolean) => void;
  /** UN SOLO BOTÓN DE AVANZAR (Diego, 2026-10-07): el «Continuar» de Hilos
   *  lleva directo al sub-paso «Tamaño en la prenda». */
  onAlTamano?: () => void;
  /** Avisa si el resultado del logo o Hilos están a la vista: mientras lo
   *  están, el «Siguiente» de la barra del sub-paso se esconde. */
  onAvanceEnPantalla?: (hayBotonPropio: boolean) => void;
  /** v46: avisa si la tarjeta «Así quedó» (o la rejilla del lote) está a la
   *  vista: la pantalla se titula «Así quedó tu logotipo» y la tira se aparta. */
  onTarjetaEnPantalla?: (aLaVista: boolean) => void;
  /** «Atrás» desde el estudio (Diego, 2026-12-04): un contador que, al subir,
   *  abre el 4.1 en la tarjeta «Así quedó tu logotipo» y no en el arreglo. */
  volverALaTarjeta?: number;
  /** «Cambiar hilos» pedido desde el carrito (Diego, 2026-12-14): abre directo
   *  el estudio de hilos de este logotipo. `onHilosAbiertos` avisa que ya se
   *  atendió, para que no se vuelva a abrir solo. */
  abrirEnHilos?: boolean;
  onHilosAbiertos?: () => void;
}) {
  /* La sucursal decide la tasa de IVA, y la tasa decide lo que se le dice al
   * cliente que cuesta la digitalización. 16 % nacional, 8 % en frontera. */
  const {
    encabezado,
    partidas,
    quitarArteDelPedido,
    sustituirArteEnElPedido,
    parcharLogotipo,
    combinaciones,
    setCombinaciones,
  } = usePedido();
  const sucursalDelPedido = encabezado.sucursal;
  /* La lista del pedido, no una constante: el estudio cotizaba siempre en
   * MENUDEO y enseñaba el monto sin decir de cuál de las cuatro listas reales
   * salía, en la pantalla que el cliente aprueba sobre el mostrador. */
  const listaDelPedido = listaValida(encabezado.lista);
  const arteSrc = el.arteDelCliente && el.logoNombre.startsWith("data:") ? el.logoNombre : "";
  const derivada = useMedidaDelArte(arteSrc, cmDestino);
  /* La medida que escribió una persona gana sobre la que deriva el sistema.
   * Se suelta al cambiar de arte: el tamaño era de aquel logotipo. */
  /* NO ES ESTADO DE ESTA PANTALLA: se lee de la elección. Como `useState`
   * vivía aquí, la medida que se fijaba en el ajuste nunca llegaba a la
   * partida —la prenda, el precio, la ficha y el PDF seguían con la de
   * antes— y se perdía en cuanto este componente se desmontaba. */
  const arteDelBordado = arteConAjuste(el);
  const medidaAMano =
    arteDelBordado?.medidaFijada && arteDelBordado.anchoCm != null && arteDelBordado.altoCm != null
      ? { ancho: arteDelBordado.anchoCm, alto: arteDelBordado.altoCm }
      : null;
  const anchoDelArte = medidaAMano?.ancho ?? derivada.anchoCm;
  const altoDelArte = medidaAMano?.alto ?? derivada.altoCm;
  /** Escribe en el arte de la elección, sobre lo que ya tiene. */
  const escribirArte = (parche: Partial<ArteAjustado>, extra: Partial<Eleccion> = {}) => {
    const arte: ArteAjustado = { ...(arteDelBordado ?? ARTE_SIN_CONTORNO), ...parche };
    onAjusteDelBordado({ ...extra, arte });
  };
  /** `escribirArte` del ÚLTIMO render, para lo que termina después (el vector
   *  en segundo plano): parcha el arte que la elección tiene AHORA. */
  const escribirArteVigente = useRef((_f: (a: ArteAjustado) => Partial<ArteAjustado>): void => {});
  escribirArteVigente.current = (f) => {
    if (arteDelBordado) escribirArte(f(arteDelBordado));
  };
  /* LA IMAGEN QUE VIAJA AL NT (Diego, 2026-10-07): el circulito de «Así lo
   * dejamos» / «Así se va a bordar». Se guarda en el arte de la elección
   * (`arte.imagenAlNt`) y de ahí la derivan el alta, el PDF y el plan
   * (`arteAlNtDe`). No vuelve a correr la foto: sólo cambia cuál PNG viaja.
   * Entra a la huella del bordado, así que después de generar tira la firma:
   * se avisa antes, igual que al quitar el arte. */
  const alNt = arteAlNtDe(el);
  const elegirImagenAlNt = (imagen: ImagenParaElNT) => {
    if (imagen === alNt.elegida) return;
    if (
      el.generado &&
      !window.confirm(
        "Este bordado ya se generó. Si cambias la imagen que se manda al sistema habrá que generarlo y firmarlo otra vez. ¿Cambiarla?",
      )
    )
      return;
    escribirArte({ imagenAlNt: imagen });
  };
  /* EL FONDO QUE CONTINÚA (Diego, 2026-10-20): una sola imagen y tres fondos,
   * los mismos del estudio de hilos. Claro y oscuro componen el logotipo sin
   * fondo sobre blanco o navy de la marca; esa imagen pasa a ser el arte del
   * pedido. Transparente regresa al PNG sin fondo (`fondoBase`). No corre la
   * foto otra vez (se anota en `saludados`). Ya generado, pregunta: tira la
   * firma, como cualquier cambio de arte. */
  const fondoFinal = el.arte?.fondoFinal ?? "transparente";
  const elegirFondoFinal = async (f: "transparente" | "claro" | "oscuro") => {
    if (f === fondoFinal) return;
    const anterior = el.logoNombre;
    const base = el.arte?.fondoBase ?? (anterior.startsWith("data:") ? anterior : "");
    if (!base) return;
    if (
      el.generado &&
      !window.confirm(
        "Este bordado ya se generó. Si cambias el fondo del logotipo habrá que generarlo y firmarlo otra vez. ¿Cambiarlo?",
      )
    )
      return;
    const nueva = f === "transparente" ? base : await componerSobreFondo(base, f);
    saludados.current.add(nueva);
    escribirArte({ fondoFinal: f, fondoBase: base }, { logoNombre: nueva });
    /* Las demás posiciones con el MISMO arte siguen al cambio (como la HD). */
    quitarArteDelPedido((e) => !e.generado && !!anterior && e.logoNombre === anterior, {
      logoNombre: nueva,
    });
  };
  /* EL EDITOR EN VIVO DE «¿ASÍ ESTÁ BIEN?» (Diego, 2026-10-29). Cada ajuste
   * entrega el arte nuevo SIN fondo: se le pone el fondo elegido y es el arte
   * del pedido, igual que al cambiar el fondo. Se anota en `saludados` para
   * que no vuelva a correr la foto, y `editadoEnVivo` impide que la vía HD,
   * que llega después, lo pise con el recorte de antes. */
  const editadoEnVivo = useRef(false);
  const cambiarArteEnVivo = async (nuevoBase: string) => {
    if (
      el.generado &&
      !window.confirm(
        "Este bordado ya se generó. Si cambias el logotipo habrá que generarlo y firmarlo otra vez. ¿Cambiarlo?",
      )
    )
      return;
    editadoEnVivo.current = true;
    const anterior = el.logoNombre;
    saludados.current.add(nuevoBase);
    const nueva =
      fondoFinal === "transparente" ? nuevoBase : await componerSobreFondo(nuevoBase, fondoFinal);
    saludados.current.add(nueva);
    escribirArte(
      {
        fondoBase: nuevoBase,
        imagenAlNt: "dejamos",
        /* Imagen nueva: el respaldo del recorte era de la anterior. */
        sinRecortar: undefined,
        recorteDelUsuario: undefined,
      },
      { logoNombre: nueva },
    );
    quitarArteDelPedido((e) => !e.generado && !!anterior && e.logoNombre === anterior, {
      logoNombre: nueva,
    });
  };
  /* EL ESTUDIO DE ARREGLO GUARDA TODO DE UNA VEZ (Diego, 2026-10-23): fondo,
   * medida y el contorno de ≤ 8 puntos vuelto a trazar sobre el logo que
   * queda. Una sola escritura: dos `escribirArte` seguidos se pisan, porque
   * cada uno parte del arte de este render. El contorno sale del PNG SIN fondo
   * (`fondoBase`): la tinta es la misma con cualquier fondo, y trazarlo sobre
   * el recuadro blanco envolvería el recuadro y no el logotipo. */
  const [guardandoArreglo, setGuardandoArreglo] = useState(false);
  const guardarArreglo = async (
    a: ArregloGuardado,
    /** «Editar logotipo»: ya se preguntó una vez en su panel; no se repite. */
    edicion: Edicion | null = null,
    /** C44 (2026-12-21): sólo «Continuar» del arreglo sale al estudio. */
    salir = false,
  ) => {
    const anterior = el.logoNombre;
    const previa = el.arte?.fondoBase ?? (anterior.startsWith("data:") ? anterior : "");
    /* El editor en vivo (o «Continuar con la imagen del cliente») trae el
     * arte nuevo sin fondo; si no, se queda el que había. */
    const base = a.arte ?? previa;
    if (!base) return;
    if (a.arte) saludados.current.add(a.arte);
    const cambiaFondo = a.fondo !== fondoFinal || !!a.arte;
    const cambiaMedida =
      a.anchoCm != null &&
      a.altoCm != null &&
      (a.anchoCm !== anchoDelArte || a.altoCm !== altoDelArte);
    if (
      (cambiaFondo || cambiaMedida) &&
      el.generado &&
      !edicion &&
      !window.confirm(
        "Este bordado ya se generó. Si guardas estos cambios habrá que generarlo y firmarlo otra vez. ¿Guardarlos?",
      )
    )
      return;
    setGuardandoArreglo(true);
    try {
      const nueva = a.fondo === "transparente" ? base : await componerSobreFondo(base, a.fondo);
      saludados.current.add(nueva);
      const parche: Partial<ArteAjustado> = { fondoFinal: a.fondo, fondoBase: base };
      /* Arte nuevo (la imagen del cliente): ya no es el de la vista con
       * puntada, y el respaldo del recorte era del arte anterior. */
      if (a.arte)
        Object.assign(parche, {
          imagenAlNt: "dejamos",
          sinRecortar: undefined,
          recorteDelUsuario: undefined,
        });
      if (cambiaMedida)
        /* Lo escrito en el arreglo es medida ESCRITA (C46): nada la baja en silencio. */
        Object.assign(parche, {
          anchoCm: a.anchoCm,
          altoCm: a.altoCm,
          medidaFijada: true,
          medidaEscrita: true,
        });
      try {
        const { ajustarLogotipo } = await import("@/lib/logo-imagen");
        const r = await ajustarLogotipo(base, {
          tipo: 1,
          aro: el.arte?.aro ?? "auto",
          catalogoHilos: [],
          observaciones: "",
          descripcion: "",
          tecnica: "Bordado",
          soloElArte: true,
        });
        if (r.vertices.length >= 3)
          Object.assign(parche, {
            vertices: r.vertices,
            segmentos: r.segmentos,
            confianza: r.confianza,
          });
      } catch {
        /* Sin contorno nuevo se queda el que había: el NT pide marcarlo a mano
         * sólo si tampoco había uno (`ContornoDelNt`). */
      }
      escribirArte(parche, nueva !== anterior ? { logoNombre: nueva } : {});
      /* «Editar logotipo» (2026-11-13): el arte nuevo llega a TODAS las
       * posiciones y prendas con el viejo, generadas o no, y les apaga el
       * «generado» (hay que volver a generar y firmar). */
      const sust = sustitucionDelArte(edicion, anterior, nueva);
      if (sust) quitarArteDelPedido(sust.aplica, sust.parche);
    } finally {
      setGuardandoArreglo(false);
    }
    if (!salir) return;
    soltar();
    onAlTamano?.();
  };
  /* «TU LOGO» GUARDA (C22): el nombre en `descripcion` y, si se escribió, la
   * medida marcada `medidaEscrita` en una sola escritura. «Continuar» abre los
   * hilos encadenados (como hacía [Usar]); «Guardar cambios» se queda (C44). */
  const guardarTuLogo = (lo: LoDeTuLogo, continuar: boolean) => {
    const g = loQueGuardaTuLogo(lo, { anchoCm: anchoDelArte, altoCm: altoDelArte });
    if (
      g.arte &&
      el.generado &&
      !window.confirm(
        "Este bordado ya se generó. Si cambias la medida habrá que generarlo y firmarlo otra vez. ¿Cambiarla?",
      )
    )
      return;
    escribirArte(g.arte ?? {}, { descripcion: g.descripcion });
    if (!continuar) return;
    setTuLogo(false);
    hilosDesdeArreglo.current = false;
    hilosEncadenados.current = true;
    setSeccionHilos(true);
  };
  /* «APLICAR RECORTE» (Diego, 2026-11-30: «solo permíteles RECORTAR la
   * imagen, y que REALMENTE se guarde la imagen con el recorte»). Se recorta
   * SIEMPRE la imagen de antes del primer recorte (`sinRecortar`, el respaldo
   * intacto) y el PNG nuevo pasa a ser la imagen de trabajo de TODO lo de
   * abajo en una sola escritura: `fondoBase` y `logoNombre` (prenda, estudio,
   * JPG del ERP, PDF), la medida en cm a la misma escala, el contorno, el
   * proceso (transformacion.png y ficha de Diseño) y la elección del arte. El
   * vector de la imagen sin recortar ya no vale: se declara «sin vectorizar»
   * con el PNG recortado. `editadoEnVivo` y `recorteDelUsuario` impiden que la
   * vía HD, que llega tarde, lo pise con la imagen de antes (causa raíz del
   * 30-nov junto con la medida, ver docs/decisiones-producto.md). */
  const guardarRecorte = async (caja: CajaPx) => {
    const anterior = el.logoNombre;
    const actual = el.arte?.fondoBase ?? (anterior.startsWith("data:") ? anterior : "");
    if (!actual) throw new Error("No hay imagen que recortar");
    const respaldo = el.arte?.sinRecortar ?? actual;
    if (
      el.generado &&
      !window.confirm(
        "Este bordado ya se generó. Si recortas el logotipo habrá que generarlo y firmarlo otra vez. ¿Recortarlo?",
      )
    )
      return;
    const { recortarImagen, cargarImagen, medidaTrasRecorte } =
      await import("@/lib/recorte-del-logotipo");
    const r = await recortarImagen(respaldo, caja);
    const previa = await cargarImagen(actual);
    editadoEnVivo.current = true;
    saludados.current.add(r.src);
    const nueva =
      fondoFinal === "transparente" ? r.src : await componerSobreFondo(r.src, fondoFinal);
    saludados.current.add(nueva);
    /* La escala del arte no cambia: lo que se quitó deja de medir. `actual`
     * puede ser ya un recorte del respaldo (mismos px), así que se mide la
     * caja contra la imagen vigente. */
    const cm = medidaTrasRecorte(
      el.arte?.anchoCm ?? anchoDelArte,
      el.arte?.altoCm ?? altoDelArte,
      { ancho: previa.naturalWidth, alto: previa.naturalHeight },
      { ancho: r.caja.ancho, alto: r.caja.alto },
    );
    const parche: Partial<ArteAjustado> = {
      fondoBase: r.src,
      sinRecortar: respaldo,
      recorteDelUsuario: r.caja,
      imagenAlNt: "dejamos",
      anchoPx: r.ancho,
      altoPx: r.alto,
      ...(cm ?? {}),
      ...(el.arte?.proceso
        ? { proceso: { ...el.arte.proceso, recortada: r.src, recorte: nueva, conPuntada: null } }
        : {}),
    };
    try {
      const { ajustarLogotipo } = await import("@/lib/logo-imagen");
      const t = await ajustarLogotipo(r.src, {
        tipo: 1,
        aro: el.arte?.aro ?? "auto",
        catalogoHilos: [],
        observaciones: "",
        descripcion: "",
        tecnica: "Bordado",
        soloElArte: true,
      });
      if (t.vertices.length >= 3)
        Object.assign(parche, {
          vertices: t.vertices,
          segmentos: t.segmentos,
          confianza: t.confianza,
        });
    } catch {
      /* Sin contorno nuevo se queda el que había (`ContornoDelNt`). */
    }
    escribirArte(parche, { logoNombre: nueva });
    /* Las demás posiciones con el MISMO arte siguen al recorte (como el fondo). */
    quitarArteDelPedido((e) => !e.generado && !!anterior && e.logoNombre === anterior, {
      logoNombre: nueva,
    });
    /* Lo que Diseño recibe deja de ser el vector/PNG de la imagen sin recortar. */
    setArteVectorial(null);
    eleccionDelPipeline.current = null;
    setEleccionDelArte({
      arte: "recorte-original",
      confianzaDelVector: null,
      veredictoDelVector: null,
      vectorRechazado: false,
      png: nueva,
      declaracion: declaracionDelArte("recorte-original", null),
      en: new Date().toISOString(),
    });
  };
  /* LA BÚSQUEDA Y LOS LOGOTIPOS DEL CLIENTE YA NO VIVEN AQUÍ. Los tiene
   * `DeDondeSale`, que es la pantalla que los enseña: tenerlos también en este
   * componente significaba dos copias del mismo estado y dos importaciones
   * dinámicas del índice de 28 000 logotipos por cada render de la pregunta 3. */
  /* «AGREGAR OTRO LOGOTIPO» NO VUELVE A PEDIR EL QR (Diego, 2026-10-26): si
   * el pedido ya tiene un código vivo, el 4.1 vacío abre directo en él (sigue
   * escuchando) o, si ya llegó otra imagen del celular, directo en su
   * «¿Así está bien?». `relevo-del-pedido.ts`. */
  const [qr, setQr] = useState(() => !el.logo && hayRelevoVivo());
  /* «OTRA FORMA DE SUBIRLO» (Diego, 2026-11-25): con el QR abierto se vuelve a
   * las tres formas SIN cerrar la ventana del estudio y sin apagar el código:
   * el QR se queda montado (oculto) y sigue escuchando, como detrás de «¿Así
   * está bien?». Antes «Otra manera» cerraba la ventana entera y, con un código
   * vivo, cada «Subir nuevo bordado» reabría directo en el QR: las otras dos
   * formas quedaban inalcanzables. */
  const [otraForma, setOtraForma] = useState(false);
  /* 2026-10-23 · El logo que llegó por el QR espera aquí a que la persona diga
   * «¿Así está bien?» antes de ir al estudio (Diego). No es un toque de la
   * cadena legal: es sólo mirar lo que llegó y, si no, pedir otro. */
  const primeraDeLaCola = useRef<LlegadaDelCelular | null | undefined>(undefined);
  if (primeraDeLaCola.current === undefined)
    /* La cola es del pedido (se vacía con cada cliente nuevo), así que lo que
     * llegó se enseña aunque el código ya haya vencido. */
    primeraDeLaCola.current = !el.logo ? tomarDeLaCola() : null;
  const [delCelular, setDelCelular] = useState<string | null>(
    () => primeraDeLaCola.current?.dataUrl ?? null,
  );
  /* «USARLA ASÍ, COMO LA SUBÍ» (Diego, 2026-11-06): el cliente lo eligió en el
   * celular. La marca sigue a la imagen en revisión; quitarla es un toque
   * («Limpiarla y recortarla de todos modos») que no pierde la imagen. */
  const [talCual, setTalCual] = useState(() => primeraDeLaCola.current?.tratamiento === "tal-cual");
  const siguienteDeLaCola = () => {
    const x = tomarDeLaCola();
    setTalCual(x?.tratamiento === "tal-cual");
    return x?.dataUrl ?? null;
  };
  /* La foto que entró al estudio pidiendo «tal cual»: al terminar, se usa la
   * imagen del cliente UNA vez (lo mismo que su botón). */
  const fotoTalCual = useRef<string | null>(null);
  /* Lo que llega mientras se revisa otra no se pierde ni se asigna: espera
   * en la cola del pedido su propio «¿Así está bien?». */
  const enRevision = useRef<string | null>(delCelular);
  enRevision.current = delCelular;
  /* La cola vive fuera de React: esto repinta la cuenta al llegar otra. */
  const [, setEnCola] = useState(0);
  /* Y también lo que entra sin pasar por el QR montado (varios archivos de
   * esta tablet, o el QR que sigue vivo detrás de la tarjeta). */
  useEffect(() => alLlegarALaCola(() => setEnCola((n) => n + 1)), []);
  /* LA SECCIÓN DE HILOS (pedido de Diego): se abre con «Continuar» del
   * resultado, encima y reteniendo la entrevista; su «Continuar» suelta. */
  /* RECARGAR A LA MITAD RETOMA AQUÍ (C16, 2026-12-21): si este logotipo —un
   * arte del cliente que sigue en el pedido— tenía abiertos sus hilos o su
   * «Editar logotipo» al cargar la página, se reabre. Si el arte ya no está,
   * lo de siempre. «¿Así está bien?» no se retoma: el resultado de la
   * estación vive en memoria; el arte que dejó sí está en el pedido. */
  const [delLugar] = useState(() =>
    el.logo && el.arteDelCliente ? verEstudioDelLogo(lugarElegido) : undefined,
  );
  const [seccionHilos, setSeccionHilos] = useState(delLugar === "hilos");
  /* DE DÓNDE SE ABRIERON LOS HILOS (2026-11-13): desde el arreglo («Hilos y
   * fondo») «Volver» regresa al arreglo, no a «¿Así está bien?». */
  const hilosDesdeArreglo = useRef(false);
  /* Los hilos abiertos por [Usar] de la tarjeta (2026-12-14): el estudio se
   * presenta como el paso siguiente y trae «Elegir después». */
  const hilosEncadenados = useRef(false);
  /* EL ESTUDIO DE HILOS ENTRA COMPLETO A LA VISTA (Diego, 2026-10-24): con la
   * ventana baja (1920×950, 1536×730) el título y la franja del arte lo
   * empujaban y «Siguiente» quedaba bajo la barra. Al abrirse, la escena se
   * desplaza lo mínimo para verlo entero (`nearest`); `scroll-margin` deja
   * libre la cabecera fija. */
  const refHilos = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!seccionHilos) return;
    const id = requestAnimationFrame(() => {
      const hilos = refHilos.current;
      if (!hilos) return;
      hilos.scrollIntoView({ block: "nearest", behavior: "auto" });
      let caja: HTMLElement | null = hilos.parentElement;
      while (
        caja &&
        !(
          caja.scrollHeight > caja.clientHeight + 1 &&
          /auto|scroll/.test(getComputedStyle(caja).overflowY)
        )
      )
        caja = caja.parentElement;
      const desplaza = caja ?? document.scrollingElement;
      /* EL BORDE SUPERIOR DEL ESTUDIO NUNCA QUEDA TAPADO (24-nov, e2e v76): a
       * 1536×730 el `scroll-mb-28` (112 px) de `nearest` alineaba el pie y el
       * estudio subía 5 px bajo el borde de QUIEN se desplaza (el momento empieza
       * en 110, no en 96). Se regresa lo que se pasó. */
      const borde = Math.max(96, caja ? caja.getBoundingClientRect().top : 0);
      const pasado = borde - hilos.getBoundingClientRect().top;
      if (pasado > 0) desplaza?.scrollBy({ top: -Math.ceil(pasado) });
      /* Y, si cabe sin tapar el estudio, «Agregar otro logotipo» sale de
       * debajo del desvanecido de la barra de «Atrás» (ahí parecía degradado). */
      const otro = document.querySelector<HTMLElement>('[data-testid="agregar-otro-logotipo"]');
      const barra = document.querySelector<HTMLElement>(".estudio-acciones");
      if (!otro || !barra) return;
      const falta = otro.getBoundingClientRect().bottom + 32 - barra.getBoundingClientRect().top;
      const holgura = hilos.getBoundingClientRect().top - borde;
      if (falta > 0 && holgura > 0) desplaza?.scrollBy({ top: Math.min(falta, holgura) });
    });
    return () => cancelAnimationFrame(id);
  }, [seccionHilos]);
  /* La foto recién recibida: la estación trabaja a la vista y, al acabar, el
   * resultado se queda en pantalla. Nada que confirmar: el sistema ya decidió
   * fondo, hilos, vector y medida, y «Corregir algo» los cambia. */
  const [recepcion, setRecepcion] = useState(false);
  /* SIN «MARCA TU LOGOTIPO» (Diego, 2026-10-19): «quita que me salga la
   * opción de recortarla, como quiera ni respeta el corte». Era cierto: el
   * camino automático recibía SIEMPRE la foto completa (bitácora I12/I13) y el
   * recuadro sólo avisaba. La foto que llega —tablet o celular— entra directo
   * a `trabajarLaFoto` y sus animaciones. `MarcaTuLogotipo` sigue vivo en la
   * ruta /logotipo, que no es este paso. */
  const [auto, setAuto] = useState<VistaAutomatica | null>(null);
  /* La barra del paso pregunta aquí si hay un arte en curso y si el estudio de
   * hilos está abierto (`arte-en-curso.ts`). */
  useReportarArteEnCurso(
    recepcion || auto !== null || seccionHilos || !!el.arteDelCliente || !!el.logo,
    seccionHilos,
  );
  /** La elección del arte que dejó el pipeline: la HD aceptada sólo le cambia el PNG. */
  const eleccionDelPipeline = useRef<EleccionDelArte | null>(null);
  /* De dónde llegó la foto que se está trabajando: lo dice la tira del proceso. */
  const [origenDeLaFoto, setOrigenDeLaFoto] = useState<"celular" | "archivo">("archivo");
  /** La foto tal como la subió el cliente: la de esta corrida o, si ya se
   *  cerró, la que guardó el proceso del arte. */
  /* «EDITAR LOGOTIPO» (Diego, 2026-11-13). La edición (qué arte se sustituye)
   * viaja como ARGUMENTO de `trabajarLaFoto`/`guardarArreglo`, no en un ref:
   * cancelar, «otra foto» o cerrar no dejan nada armado
   * (`src/lib/editar-logotipo.ts`). El menú del logo en el Estudio de bordado
   * abre este panel directo (`pedirEditar`). */
  const [editando, setEditando] = useState(delLugar === "editar");
  /* «TU LOGO» (comentario 22): entre la tarjeta del recorte automático y los
   * hilos. Una recarga en esta pantalla vuelve a ella (lugar «tu-logo»). */
  const [tuLogo, setTuLogo] = useState(delLugar === "tu-logo");
  /* LA POSICIÓN SE RESTAURA DESPUÉS (2026-12-23, v125): al recargar, `Logo`
   * se monta con la posición de omisión y la del lugar guardado llega un
   * render después; el arte del cliente, igual. Tomar el estudio sólo al
   * montar lo perdía y recargar en Hilos regresaba a «Tu logo». Se sigue
   * intentando mientras dura el arranque (`tomarEstudioDelLogo` sólo entrega a
   * ESE logotipo y una vez); pasado el arranque, ya no reabre nada. */
  const arranque = useRef(Date.now());
  useEffect(() => {
    /* Lo que el render sólo LEYÓ se entrega aquí, ya montado. */
    if (delLugar) {
      tomarEstudioDelLogo(lugarElegido);
      return;
    }
    if (!el.logo || !el.arteDelCliente || !lugarElegido) return;
    if (Date.now() - arranque.current > 5000) return;
    const tardio = tomarEstudioDelLogo(lugarElegido);
    if (tardio === "hilos") setSeccionHilos(true);
    else if (tardio === "editar") setEditando(true);
    else if (tardio === "tu-logo") setTuLogo(true);
  }, [delLugar, el.logo, el.arteDelCliente, lugarElegido]);
  /* El lugar se anota al abrir y se borra al cerrar (sólo quien lo anotó). */
  const anoteElLugar = useRef(false);
  useEffect(() => {
    const abierto = seccionHilos ? "hilos" : editando ? "editar" : tuLogo ? "tu-logo" : undefined;
    if (abierto && lugarElegido) {
      anoteElLugar.current = true;
      anotarLugarDelCamino({ logoAbierto: abierto, logoEn: lugarElegido });
    } else if (anoteElLugar.current) {
      anoteElLugar.current = false;
      anotarLugarDelCamino({ logoAbierto: undefined, logoEn: undefined });
    }
  }, [seccionHilos, editando, tuLogo, lugarElegido]);
  /* La barra de pasos del logotipo nuevo pide «Hilos» o «Subir»/«Recortar»
   * (`pasos-del-logo.ts`): lo atiende el logotipo que trae arte del cliente. */
  const conArteDelCliente = !!el.logo && !!el.arteDelCliente;
  useEffect(
    () =>
      alPedirPaso((paso) => {
        if (!conArteDelCliente) return false;
        if (paso === "tu-logo") {
          setSeccionHilos(false);
          setTuLogo(true);
          return true;
        }
        if (paso === "hilos") {
          setTuLogo(false);
          hilosDesdeArreglo.current = true;
          hilosEncadenados.current = false;
          setSeccionHilos(true);
          return true;
        }
        if (paso === "subir") {
          setSeccionHilos(false);
          setTuLogo(false);
        }
        return false;
      }),
    [conArteDelCliente],
  );
  useEffect(() => {
    if (pedirEditar <= 0) return;
    setEditando(true);
    /* Atendido: un `Logo` que se vuelva a montar no reabre el panel. */
    onEditarAtendido?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedirEditar]);
  /* Un logo que deja de ser del cliente (otro de la biblioteca, quitado) no
   * deja el panel armado. */
  useEffect(() => {
    if (!el.logo || !el.arteDelCliente) setEditando(false);
  }, [el.logo, el.arteDelCliente]);
  const fotoDelCliente =
    /* La foto del cliente del arte vigente; sobrevive al borrador. */
    el.arte?.recibidaDelCliente ?? auto?.foto ?? el.arte?.proceso?.recibida ?? null;
  /* Cada foto es una corrida; una más nueva (u «otra foto», o quitar el
   * logotipo) deja a la anterior sin permiso de escribir en el pedido. */
  const corrida = useRef(0);
  useEffect(
    () => () => {
      corrida.current += 1;
    },
    [],
  );
  /* Por que el arte del cliente no se pudo preparar, cuando pasa. `null` es
   * lo normal. Ver el `catch` de `trabajarLaFoto` mas abajo. */
  const [noSePudoPreparar, setNoSePudoPreparar] = useState<string | null>(null);
  /* El mapa que salió de esa lectura. Se pasa al estudio para no volver a
   * leer lo mismo ni pedirle a nadie que toque un botón para repetirlo.
   *
   * VIVE EN `Editor`, no aquí, y por la misma razón que `saludados`: este
   * componente se desmonta al contestar la pregunta 3, así que como estado
   * propio los hilos leídos se perdían al cerrar la recepción y el ajuste
   * abría el acto de los colores en blanco. */
  /* QUÉ ARTE YA SE SALUDÓ. Existe para que la recepción se dispare por el ARTE
   * y no por el botón que lo trajo: hay cuatro caminos —tablet, celular por QR,
   * el compilador de medidas y el estudio de diseño— y cablear cada uno era
   * garantía de olvidar alguno. De hecho se olvidó el del celular. Lo que
   * cambia es el logotipo; eso es lo que hay que escuchar.
   *
   * ES UNA REF Y NO UN ESTADO a propósito. Como estado entraba en las
   * dependencias del efecto, y anotarlo ahí mismo hacía que el efecto se
   * limpiara y volviera a correr: la segunda pasada salía por la guarda y la
   * primera quedaba cancelada a media preparación, con la recepción sin abrir
   * nunca. No es un dato que la pantalla dibuje; es memoria del efecto.
   *
   * Y NO VIVE AQUÍ, VIVE EN `Editor`: una ref nace vacía en cada montaje, y
   * este componente se monta y se desmonta con la pregunta 3. Al volver a ella
   * la memoria estaba en blanco y el mismo logotipo se recibía otra vez, con su
   * preparación entera y su «¡Recibimos tu logo!» encima.
   *
   * El conjunto guarda también el arte que preparamos NOSOTROS —el recorte, el
   * aplanado, el contorno—, porque tampoco es arte nuevo del cliente: es el
   * mismo logotipo listo para bordar. Sin eso, retocarlo dentro del estudio
   * reabría la recepción encima y tiraba la medida que el retoque acababa de
   * fijar. */
  /* El arte COMO LLEGÓ, guardado aparte para poder enseñar el antes y el
   * después dentro del bastidor. `el.logoNombre` solo guarda uno, y el que
   * guarda es el que se va a bordar. */
  const [arteComoLlego, setArteComoLlego] = useState("");
  /* El recorte automático y su bitácora: el desglose de lo que se le hizo al
   * arte antes de montarlo en el bastidor. */
  const [, setPreparado] = useState<ArtePreparado | null>(null);
  /* Lo que devolvió el pipeline de la foto: la original contra el recorte
   * limpio y centrado, para que la recepción ENSEÑE lo que hizo el sistema. */
  const [logotipo, setLogotipo] = useState<LogotipoPreparado | null>(null);
  /* Qué volver a tomar, cuando la foto no alcanza. Vacío es lo normal. */
  const [volverATomar, setVolverATomar] = useState<string[]>([]);
  /* La posición y la talla del estudio viven aquí porque las comparten dos
   * paneles: el mapa de posiciones del frente y el ajuste. Tocar una posición
   * en el mapa tiene que mover el ajuste, y al revés. */
  /* Arranca en la posición más común de UNITAM —lado izquierdo, R4— y no en la
   * primera del catálogo, que resultaba ser una manga. Que la que viene puesta
   * sea la de todos los días es lo que ahorra el toque en la mayoría de los
   * pedidos. */
  const posicionPropuesta = useMemo(() => {
    /* Lado izquierdo (R4) y DE BORDADO. La clave representativa del encuadre
     * salía de la sublínea 05 —Impreso DTF—, así que el estudio abría con una
     * posición de impreso mientras la técnica era bordado, y el propio motor
     * avisaba de la incompatibilidad. */
    /* DE LA PRENDA DE LA PARTIDA, no de un polo escrito a mano. Si esta prenda
     * no tiene posiciones en el catálogo del ERP, `deBordado` viene vacío y se
     * cae a `POSICION_DEFAULT` — que es lo honesto: no hay posición propia que
     * proponer, y el aviso de abajo lo dice. */
    const deBordado = posicionesDeLaPrenda(sku, { soloBordado: true }).posiciones;
    const izquierdo = deBordado.find(
      (x) => encuadreDe(x.descripcion).nombre === POSICION_DEFAULT.nombre,
    );
    const elegida = izquierdo ?? deBordado[0];
    /* SIN POSICIONES PROPIAS NO HAY POSICIÓN. Aquí se caía a
     * `POSICION_DEFAULT`, que es una posición de Polo Caballero, y el ajuste
     * de una bata o de un pantalón talla 44 salía contra ella: «no tiene
     * medida capturada para la talla 44». El ERP no hereda posiciones ni
     * convierte tallas (UscPedidosEdit.cs:2415): se deja vacía y se dice. */
    return elegida ? clavePosicion(elegida) : "";
  }, [sku]);
  /* LA POSICIÓN DEL ESTUDIO SE DERIVA: la que ya resolvió el ajuste para esta
   * prenda, o la propuesta. Como copia en estado no seguía a un cambio de
   * prenda y se perdía al desmontarse. Una posición ajena —copiada de otra
   * familia con «el mismo bordado para todas»— no se hereda. */
  const posicionGuardada = arteDelBordado?.posicionAjuste;
  const posEstudio = useMemo(() => {
    const propias = posicionesDeLaPrenda(sku, { soloBordado: true }).posiciones;
    return posicionGuardada && propias.some((x) => clavePosicion(x) === posicionGuardada)
      ? posicionGuardada
      : posicionPropuesta;
  }, [posicionGuardada, sku, posicionPropuesta]);
  /* LA TALLA VENDIDA, no una de ejemplo: la que se usa para preparar el arte. */
  const tallaEstudio = talla;
  /* El aro del contorno: el de la posición en el ERP para esta prenda y talla
   * (`erp/aro-de-trabajo.ts`). El plan lo vuelve a tomar con TODAS las tallas
   * del pedido antes de enviar. */
  const aroDelEstudio = () =>
    posEstudio
      ? aroDeLaPosicionEnLasTallas({
          posicion: posEstudio,
          talla: tallaEstudio,
          modelo: genericoDeSku(sku),
        })
      : null;

  /* ═══ LA FOTO DEL CLIENTE, DE PUNTA A PUNTA, SOLA ═══════════════════════
   *
   * La tablet o el celular entregan la foto y aquí se hace TODO: la estación
   * enseña cada etapa cuando termina de verdad (`onEtapa`), y al acabar quedan
   * decididos —por omisión y dicho así— el fondo, los hilos, el vector y la
   * medida al máximo de la posición. La prenda y el precio se actualizan solos
   * porque todo se escribe en la elección, que es de donde leen.
   *
   * LA FOTO CRUDA NO SE PONE EN LA PRENDA. Desde la tablet y el QR la foto se
   * trabaja antes de elegirla, así que lo primero que llega a la prenda es el
   * logotipo recortado. Por el efecto de abajo sólo entra el arte que llegó por
   * otro camino y nadie saludó.
   *
   * Lo que NO se vuelve automático: «Generar mi bordado» y la firma. Son dos de
   * los seis toques intocables y siguen siendo de la persona. */
  function trabajarLaFoto(
    src: string,
    origen: "celular" | "archivo" = "archivo",
    /** «Convertir en una imagen nueva» (editor en vivo, 2026-10-29): se pide
     *  la reconstrucción aunque la foto alcance; si no sale, sigue normal. */
    opciones: {
      reconstruir?: boolean;
      /** «Editar logotipo»: la foto del cliente cuando `src` es un recorte a mano. */
      original?: string;
      /** El recuadro que marcó quien atiende, en px de `original`. */
      caja?: import("@/lib/recorte-manual").Caja;
      /** «Editar logotipo»: el arte que se sustituye en todo el pedido. */
      edicion?: Edicion;
    } = {},
  ) {
    const mia = ++corrida.current;
    marca41("foto-lista");
    setOrigenDeLaFoto(origen);
    const vigente = () => corrida.current === mia;
    saludados.current.add(src);
    setArteComoLlego(src);
    setMapaLeido(null);
    setPreparado(null);
    setLogotipo(null);
    setVolverATomar([]);
    setNoSePudoPreparar(null);
    /* Lo que el portal decidió era de aquel arte. */
    setSalidaDelPortal(undefined);
    /* Arte nuevo, fondo por decidir: la decisión era de aquel logotipo. */
    setFondoDelArte(null);
    /* `undefined` y no `null`: «todavía no hay vector», no «se siguió sin
     * vectorizar». El cierre las dice con palabras distintas. */
    setArteVectorial(undefined);

    const etapas = ETAPAS_AL_ARRANCAR();
    let caja: CajaNormalizada | undefined;
    setAuto({
      foto: src,
      etapas: [...etapas],
      terminado: false,
      alResultado: false,
      resultado: null,
    });
    setRecepcion(true);
    const onEtapa = (a: AvisoDeEtapa) => {
      if (!vigente()) return;
      const i = etapas.findIndex((e) => e.id === a.id);
      if (i < 0) return;
      marca41(`${a.id}:${a.estado}`);
      etapas[i] = {
        id: a.id,
        estado: a.estado,
        que: a.que,
        ...(a.imagen ? { imagen: a.imagen } : {}),
        ...(a.caja ? { caja: a.caja } : {}),
      };
      if (a.caja) caja = a.caja;
      setAuto((v) => (v ? { ...v, etapas: [...etapas] } : v));
    };
    const terminar = (resultado: ResultadoAutomatico, finales: EtapaAutomatica[] = etapas) => {
      marca41("terminado");
      setAuto((v) =>
        v
          ? {
              ...v,
              etapas: [...finales],
              terminado: true,
              reconstruyendo: false,
              resultado,
            }
          : v,
      );
    };

    /* EL ARTE LISTO, a la prenda. Lo mismo venga de la foto o de la
     * reconstrucción que el cliente aceptó («Usar este»); en ese caso la
     * procedencia se anota en el arte y en su proceso. */
    const continuar = async (
      recibido: Extract<ArteRecibido, { tipo: "listo" }>,
      desdeIA: PropuestaReconstruida | null,
    ) => {
      const l = recibido.logotipo;
      setLogotipo(l);
      const listo = recibido.arte;
      const png = listo?.png ?? l.imagenes.final;
      const fondo = fondoPorOmision(l);
      const mapa = recibido.mapa ? confirmarMapa(recibido.mapa) : null;
      const proporcion = listo ? listo.anchoPx / Math.max(1, listo.altoPx) : 0;
      const entradaMedida = {
        proporcion,
        posicion: posEstudio,
        talla: tallaEstudio,
        modelo: genericoDeSku(sku),
        lista: listaDelPedido,
      };
      const medida = medidaAlMaximo(entradaMedida);
      const etapasDe = () => desdeIA?.etapas ?? etapas;
      /* Lo que la etapa ya dijo; una que sigue corriendo (el vector, cuando
       * el logotipo llegó antes que él) todavía no dice nada. */
      const queDeLasEtapas = () =>
        etapasDe()
          .filter((e) => e.que && e.estado !== "empieza")
          .map((e) => e.que);
      /* La foto ORIGINAL que se guarda para «Editar logotipo», reducida
       * (<= 2000 px por lado): una foto de celular de 5 MB no cabe en el
       * almacenamiento local (2026-11-13). El recuadro se lleva a su escala. */
      const originalCruda = opciones.original ?? (desdeIA ? src : l.imagenes.original);
      const original = originalCruda ? await reducirFotoOriginal(originalCruda) : null;
      const k = original?.escala ?? 1;
      const cajaGuardable = opciones.caja
        ? {
            ...opciones.caja,
            x: opciones.caja.x * k,
            y: opciones.caja.y * k,
            ancho: opciones.caja.ancho * k,
            alto: opciones.caja.alto * k,
          }
        : null;
      if (!vigente()) return;
      if (png) {
        const proceso =
          l.imagenes.final != null
            ? {
                /* «Así llegó» es SIEMPRE la foto del cliente. */
                recibida: opciones.original ?? (desdeIA ? src : l.imagenes.original),
                recortada: l.imagenes.final,
                /* El recorte con fondo: lo que Diseño traza. Un arte
                 * reconstruido por IA no tiene recorte de foto propio. */
                recorte: desdeIA ? null : l.imagenes.recorte,
                conPuntada: l.imagenes.conPuntada,
                etapas: queDeLasEtapas(),
                confianza: l.preAnalisis.confianza,
                ...(desdeIA
                  ? {
                      reconstruida: desdeIA.reconstruida,
                      notaReconstruccion: notaDeReconstruccion(desdeIA.procedencia),
                    }
                  : {}),
              }
            : undefined;
        if (listo) setPreparado(listo);
        saludados.current.add(png);
        setFondoDelArte(fondo);
        setMapaLeido(mapa);
        if (l.vectorPendiente) {
          /* Todavía no hay vector: «por decidir», no «sin vectorizar». */
          eleccionDelPipeline.current = null;
          setEleccionDelArte(null);
        }
        onElegir("ARTE-CLIENTE", png, true, {
          /* Aro, medida y contorno JUNTOS: el contorno del pipeline se
           * reescala al aro de la posición y a la medida del ajuste (antes se
           * pisaba `aro` y los segmentos quedaban a otra escala). */
          ...arteConLaMedidaDelAjuste(
            listo ? arteAjustadoDe(listo) : ARTE_SIN_CONTORNO,
            medida?.arte,
          ),
          ...(proceso ? { proceso } : {}),
          ...(desdeIA ? { reconstruccion: desdeIA.procedencia } : {}),
          ...(cajaGuardable ? { cajaDelUsuario: cajaGuardable } : {}),
          ...(original ? { recibidaDelCliente: original.src } : {}),
        });
        /* «Editar logotipo»: el arte nuevo sustituye al viejo en TODO el
         * pedido, generado o no, y apaga su «generado» (2026-11-13). Sin
         * edición en el argumento no se toca nada más. */
        if (opciones.edicion) {
          const sust = sustitucionDelArte(opciones.edicion, opciones.edicion.anterior, png);
          if (sust) quitarArteDelPedido(sust.aplica, sust.parche);
        }
        if (medida?.tamano && medida.tamano !== el.tamano) {
          onAjusteDelBordado({ tamano: medida.tamano });
        }
      }
      const cerrar = (lx: LogotipoPreparado) => {
        const r = resultadoDelLogotipo(
          lx,
          etapasDe(),
          mapa,
          medida?.arte ?? null,
          medida ? null : porQueSinMedida(entradaMedida),
        );
        terminar(desdeIA ? { ...r, recibida: src, reconstruidoPorIA: true } : r, etapasDe());
      };
      /* «¿ASÍ ESTÁ BIEN?» YA (Diego, 2026-10-21: «menos de 3 s»): la imagen
       * tratada, el ajuste del ERP y los hilos no dependen del vector. */
      cerrar(l);

      /* EL VECTOR, DESPUÉS Y SIN DETENER A NADIE. Si la pantalla se va antes
       * (otra foto, o «Seguir» hasta el cierre), el cierre lo vuelve a pedir y
       * espera ESTA misma corrida (`prepararLogotipo` no lanza otra). */
      let completo: LogotipoPreparado;
      try {
        completo = l.vectorPendiente ? await recibido.completo : l;
      } catch {
        if (!vigente()) return;
        /* La imagen ya está; sólo el trazo no salió: se dice «sin vectorizar». */
        const { vectorPendiente: _pendiente, ...sinVector } = l;
        completo = sinVector;
      }
      if (!vigente()) return;
      if (completo !== l) setLogotipo(completo);
      marca41("vector:empieza");
      const vector = await arteVectorialPorOmision(
        completo,
        fondo,
        desdeIA ? desdeIA.caja : caja,
        medida?.arte ?? null,
      ).catch(() => null);
      marca41("vector:listo");
      if (!vigente()) return;
      if (png) {
        setArteVectorial(vector);
        eleccionDelPipeline.current = eleccionPorOmision(completo, vector != null);
        setEleccionDelArte(eleccionDelPipeline.current);
        /* La bitácora del proceso (va al PDF) ya con la etapa del vector. */
        if (l.vectorPendiente && l.imagenes.final != null)
          escribirArteVigente.current((a) =>
            a.proceso ? { proceso: { ...a.proceso, etapas: queDeLasEtapas() } } : {},
          );
      }
      if (completo !== l) cerrar(completo);
    };

    /* LA FOTO NO ALCANZÓ: sólo entonces se intenta reconstruir. Apagado,
     * falla o rechazo → «Necesitamos otra foto», como siempre (con la nota si
     * se intentó y no salió igual). */
    const reconstruir = async (l: LogotipoPreparado, siNoSale?: () => Promise<void>) => {
      setAuto((v) =>
        v ? { ...v, etapas: [...etapas], terminado: true, reconstruyendo: true } : v,
      );
      const { reconstruirEnElNavegador } = await import("@/lib/vector/reconstruir-en-el-navegador");
      const etapasIA = ETAPAS_AL_ARRANCAR();
      let cajaIA: CajaNormalizada | undefined;
      const d = await reconstruirEnElNavegador(l, src, async (s) => {
        const rec = await prepararElArte(s, posEstudio, (a) => {
          const i = etapasIA.findIndex((e) => e.id === a.id);
          if (i < 0) return;
          etapasIA[i] = {
            id: a.id,
            estado: a.estado,
            que: a.que,
            ...(a.imagen ? { imagen: a.imagen } : {}),
            ...(a.caja ? { caja: a.caja } : {}),
          };
          if (a.caja) cajaIA = a.caja;
        });
        return { aceptado: rec.tipo === "listo", valor: rec };
      }).catch(() => ({ tipo: "fallo" as const, motivo: "" }));
      if (!vigente()) return;
      const base = resultadoDelLogotipo(l, etapas, null, null);
      if (d.tipo === "aceptada" && d.preparado.tipo === "listo") {
        const propuesta: PropuestaReconstruida = {
          reconstruida: d.reconstruida,
          recibido: d.preparado,
          etapas: etapasIA.map((e) => (e.estado === "empieza" ? { ...e, estado: "fallo" } : e)),
          ...(cajaIA ? { caja: cajaIA } : {}),
          procedencia: d.procedencia,
        };
        setAuto((v) => (v ? { ...v, reconstruyendo: false, resultado: base, propuesta } : v));
        return;
      }
      if (siNoSale) {
        setAuto((v) => (v ? { ...v, reconstruyendo: false } : v));
        await siNoSale();
        return;
      }
      terminar(d.tipo === "rechazada" ? { ...base, notaReconstruccion: d.nota } : base);
    };
    usarReconstruccion.current = (p: PropuestaReconstruida) => {
      if (!vigente()) return;
      /* El cliente dijo que SÍ es su logotipo. Recién aquí es el arte. La
       * estación vuelve a enseñar lo que el pipeline hizo con él. */
      setAuto((v) =>
        v
          ? {
              ...v,
              propuesta: undefined,
              alResultado: false,
              terminado: false,
              etapas: [...p.etapas],
            }
          : v,
      );
      void continuar(p.recibido, p).catch(() => {
        if (!vigente()) return;
        terminar(resultadoDelLogotipo(p.recibido.logotipo, p.etapas, null, null), p.etapas);
      });
    };

    void (async () => {
      try {
        const recibido = await prepararElArte(src, posEstudio, onEtapa, aroDelEstudio());
        marca41("erp-e-hilos:listo");
        if (!vigente()) return;
        const l = recibido.logotipo;
        setLogotipo(l);
        if (recibido.tipo === "volver-a-tomar") {
          /* LA FOTO NO ALCANZA: se dice qué repetir y no se monta arte. */
          setVolverATomar(recibido.volverATomar);
          await reconstruir(l);
          return;
        }
        if (opciones.reconstruir) {
          await reconstruir(l, () => continuar(recibido, null));
          return;
        }
        await continuar(recibido, null);
      } catch {
        /* NO SE PUDO ABRIR EL ARCHIVO. El caso de todos los días es un HEIC de
         * iPhone. No se inventa un recorte: se dice y se pide otra foto. */
        if (!vigente()) return;
        const motivo = motivoNoSePudoLeer();
        setNoSePudoPreparar(motivo);
        terminar({
          recibida: src,
          recortada: null,
          conPuntada: null,
          vectorUrl: null,
          etapas: [...etapas],
          estado: "volver-a-tomar",
          volverATomar: [motivo],
        });
      }
    })();
  }

  /* «TAL CUAL» (Diego, 2026-11-06): el estudio SÍ corre (de él salen la
   * medida y el contorno); al terminar se aplica UNA vez lo mismo que «Usar la
   * imagen del cliente». Si salió «volver a tomar» o hay reconstrucción
   * propuesta, no se fuerza nada. */
  useEffect(() => {
    const f = fotoTalCual.current;
    if (!f || !auto || auto.foto !== f) return;
    if (!auto.terminado || !auto.resultado || auto.reconstruyendo) return;
    if (auto.propuesta || auto.resultado.estado === "volver-a-tomar") {
      fotoTalCual.current = null;
      return;
    }
    if (!el.logo || !el.arteDelCliente) return;
    fotoTalCual.current = null;
    void cambiarArteEnVivo(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, el.logo, el.arteDelCliente]);

  /* El arte que llegó por otro camino —un borrador retomado, un arte puesto
   * desde fuera— y nadie saludó pasa por el mismo camino automático. */
  useEffect(() => {
    if (!arteSrc || saludados.current.has(arteSrc)) return;
    /* UN ARTE YA TRABAJADO NO SE VUELVE A PASAR (2026-11-24). Un borrador
     * retomado trae el logotipo ya recortado y su proceso (`arte.proceso`):
     * pasarlo otra vez por el camino automático escribía OTRA imagen en ESTA
     * prenda (otros bytes, otra referencia del borrador) y la separaba de las
     * demás prendas con el mismo logotipo: «Editar logotipo» dejaba de ver lo
     * ya generado en ellas (e2e v72 «dos prendas con el mismo logo»). Se queda
     * la misma imagen; sólo el arte crudo que llegó de fuera se trabaja. El
     * borrador en disco NO guarda `arte.proceso` (`sinProceso`): también cuentan
     * la foto original guardada y el mapa de hilos ya confirmado. */
    if (
      el.arte?.proceso?.recortada ||
      el.arte?.recibidaDelCliente ||
      el.arte?.recorteDelUsuario ||
      el.mapaHilos
    ) {
      saludados.current.add(arteSrc);
      return;
    }
    trabajarLaFoto(arteSrc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arteSrc]);

  /** «Usar este» de la reconstrucción; lo arma la corrida vigente. */
  const usarReconstruccion = useRef<(p: PropuestaReconstruida) => void>(() => {});

  /** Otra foto: se olvida esta corrida y se vuelve a preguntar de dónde sale. */
  function otraFoto() {
    pedirQuitarArte();
  }
  /* QUITAR UN ARTE SUBIDO SE PREGUNTA (Diego, 2026-10-16): «Quitar este arte»,
   * la «X» de la tarjeta y «Otra foto» dejaban el pedido sin el logotipo que
   * subió el cliente con un solo toque. Un logotipo del catálogo se vuelve a
   * elegir del índice: ése no se pregunta. */
  const [preguntarQuitar, setPreguntarQuitar] = useState(false);
  function pedirQuitarArte() {
    if (el.arteDelCliente && el.logo) setPreguntarQuitar(true);
    else quitarElArte();
  }
  const dialogoQuitar = preguntarQuitar ? (
    <ConfirmarAccion
      titulo={`¿Quitar el logotipo ${el.descripcion?.trim() || "del cliente"}? Se va a perder el logotipo que subiste.`}
      detalle={
        el.generado
          ? "Este bordado ya se generó: habrá que generarlo y firmarlo otra vez."
          : "Después podrás subir otro."
      }
      seguro="Cancelar"
      destruir="Sí, quitar"
      onCancelar={() => setPreguntarQuitar(false)}
      onConfirmar={() => {
        setPreguntarQuitar(false);
        quitarElArte(true);
      }}
      testId="confirmar-perder-logotipo"
      seguroTestId="no-perder-logotipo"
      destruirTestId="si-perder-logotipo"
    />
  ) : null;
  const reemplazoAtendido = useRef(0);
  useEffect(() => {
    if (!pedirReemplazo || reemplazoAtendido.current === pedirReemplazo) return;
    reemplazoAtendido.current = pedirReemplazo;
    quitarElArte();
    onReemplazoAtendido?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedirReemplazo]);

  /* QUITAR ESTE ARTE, DE VERDAD. La «X» y «Otra foto» sólo vaciaban `logo`:
   * el vector, el fondo, los hilos, la salida del portal, la elección del arte
   * y el `arte` (con su `proceso` y su reconstrucción) seguían siendo los del
   * logotipo anterior, y si después se elegía uno del catálogo —que no pasa
   * por `trabajarLaFoto`— la ficha y el NT recibían el arte que se quitó. Aquí
   * se va todo lo que era de ese arte. `logo` vacío invalida la vista previa
   * (`cambioLoQueSeVio` → `generado=false`), así que la firma se repite. */
  function quitarElArte(yaConfirmado = false) {
    if (
      el.generado &&
      !yaConfirmado &&
      !window.confirm(
        "Este bordado ya se generó. Si quitas el arte habrá que generarlo y firmarlo otra vez. ¿Quitarlo?",
      )
    )
      return;
    corrida.current += 1;
    saludados.current.delete(arteComoLlego);
    if (el.logoNombre) saludados.current.delete(el.logoNombre);
    setAuto(null);
    setRecepcion(false);
    setSeccionHilos(false);
    setArteComoLlego("");
    setPreparado(null);
    setLogotipo(null);
    setVolverATomar([]);
    setNoSePudoPreparar(null);
    setNoSeLeyoArchivo(null);
    setSalidaDelPortal(undefined);
    setArteVectorial(undefined);
    setEleccionDelArte(null);
    if (fondoDelArte) setFondoDelArte(null);
    if (mapaLeido) setMapaLeido(null);
    soltar();
    if (el.logo || el.logoNombre) {
      const vacio = {
        logo: "",
        logoNombre: "",
        arteDelCliente: false,
        arte: ARTE_SIN_CONTORNO,
        generado: false,
      };
      onAjusteDelBordado(vacio);
      /* Y DE TODO EL PEDIDO: las demás posiciones y prendas que llevan este
       * mismo arte (mismo logotipo en varias posiciones, o «Aplicar a
       * todas»). Solo el arte que se quita; otro logotipo no se toca. */
      const este = claveDeArte(el);
      quitarArteDelPedido((e) => (e.logo || e.logoNombre ? claveDeArte(e) === este : false), vacio);
    }
  }

  /* LA VÍA HD (Diego, 2026-10-07, `src/lib/logo-hd.ts`): corre en paralelo
   * sobre la foto marcada; el resultado del pipeline se enseña sin esperarla.
   * Si pasa la compuerta, su PNG pasa a ser «Así lo dejamos» (`logoNombre`),
   * que es de donde lo toman el alta, el PDF y el paquete de Diseño
   * (`arteAlNtDe`). Ya generado el bordado no se cambia: tiraría la firma. */
  useEffect(() => prepararCapacidadHD(), []);
  /* La versión rápida y la compuerta trabajan sobre el ARTE LIMPIO del
   * pipeline (`recortada` = `imagenes.final`, con alfa), no el recorte crudo. */
  const vistaHD = useLogoHD(auto?.foto ?? null, auto?.resultado?.recortada ?? null);
  const hd = hdEnPantalla(vistaHD);
  const hdAplicado = useRef<ArteHD | null>(null);
  useEffect(() => {
    const meta = vistaHD.arte;
    if (!meta || hdAplicado.current === meta || el.generado || editadoEnVivo.current) return;
    /* Un recorte aplicado manda sobre la HD (que es de la imagen sin recortar). */
    if (el.arte?.recorteDelUsuario) return;
    if (!esArteIncrustado(el.logoNombre)) return;
    hdAplicado.current = meta;
    const arte: ArteAjustado = { ...(arteDelBordado ?? ARTE_SIN_CONTORNO), hd: meta };
    if (vistaHD.aceptada && hd.png) {
      const anterior = el.logoNombre;
      const base = hd.png;
      /* LA HD TAMBIÉN ES EL ARTE SIN FONDO (2026-11-13). Si ya se eligió Claro
       * u Oscuro, la HD (sin fondo) pasa a ser `fondoBase` y se le vuelve a
       * poner el fondo elegido: así el estudio de hilos lee la HD y no el
       * `fondoBase` de la versión rápida, y el arte que continúa conserva su
       * fondo. */
      const fondo = arte.fondoFinal ?? "transparente";
      const arteHD: ArteAjustado = { ...arte, fondoBase: base };
      /* La HD es el MISMO logotipo ya trabajado, no arte nuevo del cliente:
       * sin anotarla, `arteSrc` cambiaba y `trabajarLaFoto` corría el
       * pipeline OTRA VEZ sobre el PNG ×4 (la «segunda verificación», lenta),
       * y su nuevo recorte relanzaba la HD: un bucle en reposo (2026-10-15). */
      saludados.current.add(base);
      const aplicar = (nueva: string) => {
        saludados.current.add(nueva);
        onAjusteDelBordado({ logoNombre: nueva, arte: arteHD });
        /* «APLICAR A TODAS»: las demás posiciones y prendas que llevan el MISMO
         * arte anterior (misma huella: el mismo dataURL) pasan a la HD. Otro
         * logotipo no se toca, y lo ya generado tampoco (tiraría su firma). */
        /* Como REGLA (`arte-vigente.ts`): también la posición que se cree
         * después con el arte anterior toma la HD (v77, 2026-11-17). */
        if (anterior) sustituirArteEnElPedido(anterior, { logoNombre: nueva });
      };
      if (fondo === "transparente") aplicar(base);
      else
        void componerSobreFondo(base, fondo)
          .then(aplicar)
          /* Si no se pudo componer, la HD entra sin fondo: mejor que quedarse con la rápida. */
          .catch(() => aplicar(base));
      /* El paquete de Diseño sin vector toma el PNG de la elección del arte. */
      const e = eleccionDelPipeline.current;
      if (e?.png) setEleccionDelArte({ ...e, png: hd.png });
    } else onAjusteDelBordado({ arte });
  }, [
    vistaHD.arte,
    vistaHD.aceptada,
    hd.png,
    el.generado,
    el.arte?.recorteDelUsuario,
    el.logoNombre,
    arteDelBordado,
    onAjusteDelBordado,
    sustituirArteEnElPedido,
    setEleccionDelArte,
    saludados,
  ]);
  /* LA HD QUE LLEGA DESPUÉS DE SALIR (2026-11-17). Con «Continuar» de Hilos el
   * paso 3 se desmonta; si la HD todavía corría, nadie la aplicaba y el arte se
   * quedaba con la versión del ajuste (al ras, sin alfa): el mismo logotipo
   * salía distinto según el reloj. Al desmontarse se espera la MISMA corrida
   * (`corridaHD`) y, si pasa la compuerta, se aplica al pedido con la misma
   * regla del efecto de arriba: sólo donde sigue el arte anterior y nada
   * generado. */
  const hdAlSalir = useRef<() => void>(() => {});
  hdAlSalir.current = () => {
    const recorte = auto?.foto;
    const limpio = auto?.resultado?.recortada;
    if (!recorte || !limpio || vistaHD.arte || el.generado || editadoEnVivo.current) return;
    if (el.arte?.recorteDelUsuario) return;
    if (!esArteIncrustado(el.logoNombre)) return;
    const corrida = corridaHD(recorte, limpio);
    if (!corrida) return;
    const anterior = el.logoNombre;
    const arteBase = arteDelBordado ?? ARTE_SIN_CONTORNO;
    const fondo = arteBase.fondoFinal ?? "transparente";
    void corrida.then(async (v) => {
      const png = hdEnPantalla(v).png;
      if (!v.arte || !v.aceptada || !png) return;
      const nueva =
        fondo === "transparente" ? png : await componerSobreFondo(png, fondo).catch(() => png);
      if (anterior)
        sustituirArteEnElPedido(anterior, { logoNombre: nueva, hd: v.arte, fondoBase: png });
    });
  };
  useEffect(() => () => hdAlSalir.current(), []);
  /* DE REGRESO DEL ESTUDIO, LA TARJETA (Diego, 2026-12-04). Con el arte del
   * cliente ya subido, «Atrás» desde el estudio vuelve a «Así quedó tu
   * logotipo» —lo que se vio al subirlo— con [Usar] para seguir y [Corregir]
   * para abrir el arreglo. Se arma con lo que ya vive en el pedido (el arte,
   * los hilos leídos): no vuelve a correr nada. */
  const [deRegreso, setDeRegreso] = useState(
    () => volverALaTarjeta > 0 && !!el.logo && !!el.arteDelCliente,
  );
  useEffect(() => {
    if (volverALaTarjeta > 0 && el.logo && el.arteDelCliente) setDeRegreso(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo cuando se pide
  }, [volverALaTarjeta]);
  const tarjetaDeRegreso =
    deRegreso &&
    !!el.logo &&
    !!el.arteDelCliente &&
    el.logoNombre.startsWith("data:") &&
    !(recepcion && auto) &&
    !seccionHilos &&
    !editando;
  /* v46 · LA TARJETA A LA VISTA (y con ella, el lote). */
  const tarjetaLista = Boolean(
    auto &&
    recepcion &&
    auto.alResultado &&
    auto.resultado &&
    el.logo &&
    auto.resultado.estado !== "volver-a-tomar" &&
    !auto.propuesta,
  );
  const avisarTarjeta = useRef(onTarjetaEnPantalla);
  avisarTarjeta.current = onTarjetaEnPantalla;
  useEffect(() => {
    avisarTarjeta.current?.(tarjetaLista || tarjetaDeRegreso);
  }, [tarjetaLista, tarjetaDeRegreso]);
  useEffect(() => () => avisarTarjeta.current?.(false), []);
  /** [Usar]: el logotipo queda en su cajón, listo para arrastrar. */
  const usarEste = () => {
    marca41("usar");
    setRecepcion(false);
    hilosDesdeArreglo.current = false;
    soltar();
  };
  /** [Usar todos] / [Usar] dentro del lote: éste se usa y, si quedan en la
   *  cola, el siguiente cajón lo toma y se usa solo; al vaciarse, al estudio. */
  const seguirElLote = () => {
    usarEste();
    if (cuantasEnLaCola() > 0 && onAgregarOtro) {
      activarLote(true);
      onAgregarOtro();
    } else {
      activarLote(false);
      onAlTamano?.();
    }
  };
  /* EL LOTE YA NO SIGUE SOLO (C44, Diego 2026-12-21; sustituye el avance
   * solo del 1-dic y del 4-dic): [Usar todos] sigue aplicando el mismo
   * tratamiento a cada logotipo sin preguntar uno por uno, pero la tarjeta
   * lista SE QUEDA con «Continuar con el siguiente» / «Continuar al estudio»
   * (`textoUsar`). El marcado con [Corregir] se detiene en su tarjeta; si no
   * salió (otra foto), el lote se detiene ahí. */
  useEffect(() => {
    if (!loteActivo() || !auto?.alResultado) return;
    if (!tarjetaLista) {
      if (auto.resultado?.estado === "volver-a-tomar" || auto.propuesta) activarLote(false);
      return;
    }
    if (seRevisa(auto.foto)) marcarParaRevisar(auto.foto, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo cuando la tarjeta queda lista
  }, [tarjetaLista, auto?.alResultado]);
  /** La vista del camino automático: la estación y, al terminar, el resultado. */
  const vistaAutomatica =
    auto && recepcion ? (
      <div className="mt-3" data-testid="camino-automatico">
        {auto.alResultado &&
        auto.resultado &&
        el.logo &&
        auto.resultado.estado !== "volver-a-tomar" &&
        !auto.propuesta ? (
          /* UNA SOLA TARJETA POR LOGOTIPO (Diego, 2026-12-01 noche): [Usar]
           * va directo al estudio; [Corregir] abre el arreglo (recorte,
           * fondo, hilos). Sustituye resultado → arreglo → estudio de hilos.
           * Con más en la cola (y sin lote en curso): la rejilla del lote. */
          cuantasEnLaCola() > 0 && !loteActivo() && onAgregarOtro ? (
            <LoteDeLogotipos
              primero={
                (el.arteDelCliente && el.logoNombre.startsWith("data:") ? el.logoNombre : null) ??
                alNt.png ??
                auto.resultado.recorte ??
                auto.resultado.recortada ??
                auto.foto
              }
              mapa={mapaLeido}
              cargo={
                el.arteDelCliente
                  ? `Digitalización ${formatoMXN(cargoDigitalizacionConIva(sucursalDelPedido))} con IVA`
                  : null
              }
              enEspera={verLaCola().map((x) => ({
                dataUrl: x.dataUrl,
                nombre: x.nombre,
                revisar: seRevisa(x.dataUrl),
              }))}
              onUsarTodos={() => {
                /* C44: [Usar todos] fija el tratamiento para todos y se queda;
                 * la tarjeta pasa con «Continuar con el siguiente». */
                activarLote(true);
                setEnCola((n) => n + 1);
              }}
              onCorregirPrimero={() => setRecepcion(false)}
              onCorregirEnEspera={(d) => {
                marcarParaRevisar(d, !seRevisa(d));
                setEnCola((n) => n + 1);
              }}
            />
          ) : (
            <TarjetaDelLogotipo
              imagen={
                /* El arte del pedido (lo que se borda y viaja al NT), con «tal
                 * cual» ya aplicado; mientras no se escribe, el recorte. */
                (el.arteDelCliente && el.logoNombre.startsWith("data:") ? el.logoNombre : null) ??
                alNt.png ??
                auto.resultado.recorte ??
                auto.resultado.recortada ??
                auto.foto
              }
              mapa={mapaLeido}
              cargo={
                el.arteDelCliente
                  ? `Digitalización ${formatoMXN(cargoDigitalizacionConIva(sucursalDelPedido))} con IVA`
                  : null
              }
              enCola={cuantasEnLaCola()}
              textoUsar={
                loteActivo()
                  ? cuantasEnLaCola() > 0 && onAgregarOtro
                    ? "Continuar con el siguiente"
                    : "Continuar al estudio"
                  : undefined
              }
              onUsar={() => {
                if (loteActivo()) return seguirElLote();
                /* LOS HILOS, EN EL MISMO PROCESO (Diego, 2026-12-14: «después
                 * de subir el logotipo, hacer el recorte, en ese mismo proceso
                 * que escojan sus hilos»). [Usar] ya no salta al estudio: abre
                 * los hilos de este logotipo, que siguen reteniendo; su
                 * «Siguiente» o su «Elegir después» son los que sueltan. El
                 * lote ([Usar todos]) no se detiene aquí. */
                /* «TU LOGO» (comentario 22, 2026-12-21): [Usar] abre antes
                 * «Tu logo» (nombre, medida, afinar el recorte); su
                 * «Continuar» es el que abre los hilos. */
                marca41("usar");
                setRecepcion(false);
                setTuLogo(true);
              }}
              onCorregir={() => {
                activarLote(false);
                setRecepcion(false);
              }}
              onAgregarOtro={onAgregarOtro}
              onAgregarTexto={onAgregarTexto}
              onQuitar={pedirQuitarArte}
            />
          )
        ) : auto.alResultado && auto.resultado ? (
          <ResultadoDelLogotipo
            {...auto.resultado}
            {...(auto.propuesta
              ? {
                  reconstruccion: {
                    original: auto.foto,
                    reconstruida:
                      auto.propuesta.recibido.logotipo.imagenes.final ??
                      auto.propuesta.reconstruida,
                    onUsar: () => auto.propuesta && usarReconstruccion.current(auto.propuesta),
                    onOtraFoto: otraFoto,
                  },
                }
              : {})}
            origen={origenDeLaFoto}
            claveTamano={arteDelBordado?.claveTamano || null}
            alNt={alNt.png?.startsWith("data:image/png") ? alNt.png : null}
            hd={hd}
            {...(el.logo && auto.resultado.estado !== "volver-a-tomar"
              ? {
                  /* UNA SOLA IMAGEN (Diego, 2026-10-20): en el pedido ya no
                   * se elige entre «Así lo dejamos» y «Así se va a bordar».
                   * El fondo con el que continúa se elige en el ESTUDIO DE
                   * LOS HILOS (Diego, 2026-11-13), no aquí. */
                  unaSola: true,
                  fondoFinal,
                }
              : {})}
            onOtraFoto={otraFoto}
            onQuitar={pedirQuitarArte}
            {...(el.logo && auto.resultado.estado !== "volver-a-tomar" && el.arteDelCliente
              ? {
                  /* Sin EDITOR EN VIVO (Diego, 2026-11-13: «quita el EDITOR
                   * EN VIVO»). Se queda «Continuar con la imagen del cliente». */
                  onImagenDelCliente: () => void cambiarArteEnVivo(auto.foto),
                }
              : {})}
            {...(onAgregarOtro ? { onAgregarOtro } : {})}
            {...(el.logo && auto.resultado.estado !== "volver-a-tomar"
              ? {
                  /* «Corregir algo» abre el ajuste de siempre: fondo, hilos,
                   * vector, medida y lugar se cambian ahí. */
                  /* «Corregir algo» abre el ESTUDIO DE ARREGLO (Diego,
                   * 2026-10-23), no el ajuste completo: se cierra la
                   * recepción y, sin otra capa encima, queda el arreglo. La
                   * reja sigue puesta hasta guardar o salir. */
                  onCorregir: () => {
                    setRecepcion(false);
                  },
                  /* Antes soltaba aquí; ahora abre los hilos, que siguen
                   * reteniendo, y es su «Continuar» el que suelta. */
                  onSeguir: () => {
                    setRecepcion(false);
                    hilosDesdeArreglo.current = false;
                    setSeccionHilos(true);
                  },
                }
              : {})}
          />
        ) : (
          <EstacionDeBordado
            foto={auto.foto}
            etapas={auto.etapas}
            terminado={auto.terminado}
            reconstruyendo={auto.reconstruyendo ?? false}
            avisoHD={hd.aviso}
            onSaltar={() => setAuto((v) => (v ? { ...v, alResultado: true } : v))}
            onListo={() => {
              marca41("al-resultado");
              setAuto((v) => (v ? { ...v, alResultado: true } : v));
            }}
          />
        )}
      </div>
    ) : null;

  /* ── LA REJA DE LA ENTREVISTA ─────────────────────────────────────────────
   *
   * Mientras haya una pantalla de este componente encima, la entrevista de
   * arriba no avanza. Ver el comentario de `reteniendo` en `Editor`: sin esto,
   * contestar la pregunta 3 desmonta este componente y se lleva consigo la
   * recepción del logotipo y el ajuste del bordado.
   *
   * SE CIERRA Y SE SUELTA A MANO, NO CON UN EFECTO, y la primera versión de
   * esto lo intentó con un efecto: no funciona. `onElegir` desmonta este
   * componente en el mismo commit, y los efectos de lo que se desmonta NO
   * CORREN, así que la reja se ponía cuando ya no había nada que retener. Desde
   * el manejador, las dos actualizaciones del padre entran en el mismo lote y
   * el paso se queda abierto. */
  const retener = () => onRetener(true);
  const soltar = () => onRetener(false);
  /* Igual que «Hilos y fondo» del arreglo: retiene, y su «Volver» regresa ahí. */
  useEffect(() => {
    if (!abrirEnHilos || !el.logo) return;
    retener();
    hilosDesdeArreglo.current = true;
    hilosEncadenados.current = false;
    setSeccionHilos(true);
    onHilosAbiertos?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo cuando se pide
  }, [abrirEnHilos]);
  /* Si el 4.1 abrió directo en el código vivo del pedido, la reja se cierra
   * como cuando se toca «Con QR desde su celular». */
  useEffect(() => {
    if (qr) retener();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo al montar
  }, []);
  /* UNA SOLA TARJETA POR LOGOTIPO (Diego, 2026-12-01 noche): lo que llega del
   * celular ya no se detiene en «¿Así está bien?»; entra directo al camino
   * automático y su única pregunta es la tarjeta «Así quedó». Lo mismo con la
   * siguiente de la cola al «agregar otro». Es lo que hacía «Sí, continuar al
   * estudio», sin el toque. */
  /* LA PREGUNTA VIVE EN LA TABLET (Diego, 2026-12-04): «¿la limpia y recorta
   * UNITAM o se usa así?» ya no la contesta el cliente en su celular; la imagen
   * que llega espera aquí a que la colaboradora lo diga (`ComoUsamosLaImagen`)
   * y entonces entra al camino automático. Con [Usar todos] ya tocado (lote),
   * las siguientes no vuelven a preguntar: van por el camino automático. */
  const elegirTratamiento = (comoLlego: boolean) => {
    if (!delCelular) return;
    const foto = delCelular;
    fotoTalCual.current = comoLlego ? foto : null;
    setTalCual(false);
    setDelCelular(null);
    setQr(false);
    setOtraForma(false);
    retener();
    trabajarLaFoto(foto, "celular");
  };
  useEffect(() => {
    if (!delCelular) return;
    retener();
    if (loteActivo()) elegirTratamiento(talCual);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo al llegar una foto
  }, [delCelular]);
  const hayAlgoEncima = recepcion || seccionHilos || qr || !!delCelular;
  /* Y por si acaso: al desmontarse se suelta. Un cambio de talla o de posición
   * con una pantalla abierta dejaría la entrevista clavada en el paso 3. */
  const avisar = useRef(onRetener);
  avisar.current = onRetener;
  useEffect(() => () => avisar.current(false), []);

  /* EL BOTÓN DE AVANZAR ES DE QUIEN ESTÁ A LA VISTA. Con el resultado o Hilos
   * abiertos, ellos traen el suyo; la barra de arriba esconde el de ella. */
  const avisarAvance = useRef(onAvanceEnPantalla);
  avisarAvance.current = onAvanceEnPantalla;
  const hayBotonPropio = recepcion || seccionHilos || tarjetaDeRegreso;
  useEffect(() => {
    avisarAvance.current?.(hayBotonPropio);
  }, [hayBotonPropio]);
  useEffect(() => () => avisarAvance.current?.(false), []);

  const avisarEstado = useRef(onEstado);
  avisarEstado.current = onEstado;

  /** En qué va el logotipo, en un renglón. Es el texto que se sube a la tira de
   *  pasos: cuántos hilos trae y cuánto cuesta digitalizarlo, o el nombre del
   *  logotipo del catálogo. */
  const enQueVa = !el.logo
    ? null
    : el.arteDelCliente
      ? `${
          mapaLeido
            ? `${mapaLeido.areas.length} ${mapaLeido.areas.length === 1 ? "hilo" : "hilos"}`
            : "leyendo los hilos…"
        } · digitalización ${formatoMXN(cargoDigitalizacionConIva(sucursalDelPedido))} con IVA${
          /* Y QUÉ SE DECIDIÓ DEL FONDO, en el mismo renglón: es lo que se
           * borda, y hasta ahora había que abrir una pantalla para saberlo. */
          fondoDelArte ? ` · fondo ${fondoDelArte.decision}` : ""
        }`
      : nombreDeLogo(el.logo, el.logoNombre, "Sin descripción");
  useEffect(() => {
    avisarEstado.current(enQueVa);
  }, [enQueVa]);

  /* ── ATRÁS CIERRA LA PANTALLA QUE ESTÁ ENCIMA ──────────────────────────────
   *
   * Hace falta por la reja de arriba. Mientras hay una pantalla abierta la
   * entrevista se queda clavada en el paso 3, así que el nivel de la entrevista
   * —profundidad 3— dejaba de tener efecto visible y la flecha se sentía
   * muerta justo donde más se usa: dentro del ajuste del bordado.
   *
   * Profundidad 4 porque estas capas están MÁS ADENTRO que la entrevista, y el
   * registro de `atras.tsx` contesta del número más alto al más bajo. Se
   * cierran en el orden en que se abrieron una sobre otra. */
  useNivelAtras({
    profundidad: 4,
    /* SÓLO LO QUE SE VE (Diego, 2026-10-23). `recepcion` puede quedar en true
     * sin camino automático (`auto` vacío: el arte ya venía del borrador o se
     * volvió de 4.2), y entonces no hay nada encima: el atrás se lo comía en
     * silencio y en 4.1 había que tocar dos veces para que saliera la alarma de
     * salida del estudio. Una recepción sin `auto` no cuenta como capa. */
    puede: () => seccionHilos || qr || !!delCelular || (recepcion && !!auto),
    volver: () => {
      if (seccionHilos) {
        hilosEncadenados.current = false;
        setSeccionHilos(false);
        if (hilosDesdeArreglo.current) hilosDesdeArreglo.current = false;
        else setRecepcion(true);
      } else if (recepcion && auto) setRecepcion(false);
      else if (delCelular) {
        setDelCelular(null);
        setOtraForma(false);
        setQr(true);
      } else if (qr) {
        setQr(false);
        setOtraForma(false);
      }
    },
  });

  /* Elegir del catálogo: `DeDondeSale` se encarga de recordar la clave en esta
   * tablet, así que aquí solo queda escribirla en la partida. */
  function elegirCatalogo(
    clave: string,
    nombre: string,
    recodificar?: Recodificar | null,
    original?: EleccionDelOriginal,
  ) {
    /* Recodificado de otra tienda: nace con la medida fijada del original. */
    onElegir(clave, nombre, false, original?.arte, recodificar ?? null, original);
  }

  /* LA MISMA PUERTA QUE /logotipo Y EL CELULAR (`normalizarImagen`): HEIC,
   * PDF, SVG, TIFF y la rotación EXIF llegan al camino automático como el
   * mismo PNG. Lo que no abre se dice en «De dónde sale», con su motivo. */
  const [noSeLeyoArchivo, setNoSeLeyoArchivo] = useState<string | null>(null);
  /* «ABRIENDO EL ARCHIVO…» CON TOPE (auditoría 2026-11-12): un HEIC o un PDF
   * pesado tardan segundos en la tablet; mientras, la burbuja lo dice y no se
   * deja elegir otro. Si en `TOPE_DE_ARCHIVO_MS` no abrió, se dice por qué. */
  const [leyendoArchivo, setLeyendoArchivo] = useState(false);
  /* VARIOS ARCHIVOS DE ESTA TABLET (v46, lote): el primero entra como uno
   * solo; los demás (hasta 8 en total, como la página del celular) esperan en
   * la cola del pedido y se ven en la rejilla del lote. */
  async function variosDeLaTablet(fs: readonly File[]) {
    const [primero, ...resto] = fs.slice(0, 8);
    if (!primero) return;
    const m = await import("@/lib/entrada-de-imagen");
    const lector = Promise.all(
      resto.map((f) =>
        m
          .normalizarImagen(f, undefined, m.LADO_DEL_RELEVO)
          .then((n) => ({ dataUrl: n.dataUrl, nombre: f.name }))
          .catch(() => null),
      ),
    ).then((xs) => {
      for (const x of xs) if (x) ponerEnLaCola(x);
    });
    await Promise.all([lector, desdeArchivo(primero)]);
  }

  async function desdeArchivo(f: File | undefined) {
    if (!f || leyendoArchivo) return;
    marca41("archivo");
    setNoSeLeyoArchivo(null);
    setLeyendoArchivo(true);
    let tope = 0;
    try {
      /* EL TOPE CUBRE TODO EL ABRIR (auditoría 2026-11-14): antes empezaba
       * DESPUÉS del `import()` del lector, así que un chunk que no llegaba
       * (red lenta, deploy nuevo) dejaba «Abriendo el archivo…» para siempre
       * sin que el reloj corriera. Ahora corre desde el primer instante. */
      const n = await Promise.race([
        /* A 2 400 px, el lado que lee el pipeline (`LADO_DEL_RELEVO`): una foto
         * de 12 MP no se re-codifica entera para que la tire el pre-análisis. */
        import("@/lib/entrada-de-imagen").then((m) =>
          m.normalizarImagen(f, undefined, m.LADO_DEL_RELEVO),
        ),
        new Promise<never>((_, rechazar) => {
          tope = window.setTimeout(() => {
            const e = new Error(
              "El archivo tardó demasiado en abrirse. Prueba guardarlo como PNG o JPG y súbelo otra vez.",
            );
            e.name = "ImagenQueNoEntra";
            rechazar(e);
          }, TOPE_DE_ARCHIVO_MS);
        }),
      ]);
      /* `Promise.race` se asienta UNA vez: si el tope ganó, lo que abre tarde
       * nunca llega aquí (antes había una guarda por contador que no podía
       * dispararse). */
      window.clearTimeout(tope);
      setLeyendoArchivo(false);
      /* PRIMERO SE RETIENE, DESPUÉS SE CONTESTA. Al revés, `onElegir` cierra el
       * paso 3 y desmonta esta pantalla antes de que el arte se enseñe. La foto
       * no se elige cruda: la trabaja el camino automático y elige el recorte.
       * Sin pantalla de recorte en medio (Diego, 2026-10-19): arranca sola. */
      retener();
      trabajarLaFoto(n.dataUrl, "archivo");
    } catch (e) {
      window.clearTimeout(tope);
      setLeyendoArchivo(false);
      setNoSeLeyoArchivo(
        e instanceof Error && e.name === "ImagenQueNoEntra"
          ? e.message
          : motivoNoSePudoLeer(f.name, f.type),
      );
    }
  }

  /* «EDITAR LOGOTIPO»: el panel, en una sola pieza para que el menú del logo
   * en el estudio lo abra SIEMPRE, esté o no el arreglo a la vista (revisor,
   * 2026-11-13: antes el clic no enseñaba nada fuera del arreglo y `editando`
   * se quedaba en true). Sin foto original, dice por qué y se cierra. */
  const panelEditar = !editando ? null : fotoDelCliente ? (
    <EditarLogotipo
      original={fotoDelCliente}
      nombre={el.descripcion?.trim() || "Arte del cliente"}
      generadas={generadasConElArte(partidas, el.logoNombre)}
      onCerrar={() => setEditando(false)}
      onAutomatico={() => {
        setEditando(false);
        retener();
        trabajarLaFoto(fotoDelCliente, origenDeLaFoto, {
          original: fotoDelCliente,
          edicion: { anterior: el.logoNombre },
        });
      }}
      onTalCual={() => {
        setEditando(false);
        void guardarArreglo(
          {
            fondo: fondoFinal,
            anchoCm: anchoDelArte,
            altoCm: altoDelArte,
            arte: fotoDelCliente,
          },
          { anterior: el.logoNombre },
        );
      }}
    />
  ) : (
    <section
      className="pop-in mb-3 rounded-2xl border border-border bg-card p-3"
      data-testid="editar-logotipo-panel"
      aria-label="Editar el logotipo"
    >
      <p data-testid="editar-logotipo-sin-foto" className="text-[13px] text-muted-foreground">
        No guardamos la foto original de este logotipo: vuelve a subirla.
      </p>
      <div className="mt-2 flex justify-end">
        <button
          type="button"
          data-testid="editar-logotipo-cerrar"
          className="touch press inline-flex min-h-11 items-center rounded-xl border border-border px-3 text-[13px] font-bold"
          onClick={() => setEditando(false)}
        >
          Cerrar
        </button>
      </div>
    </section>
  );

  if (el.logo) {
    const src = el.arteDelCliente
      ? el.logoNombre.startsWith("data:")
        ? el.logoNombre
        : ""
      : urlArteLogo(el.logo);
    /* EL ARTE DEL CLIENTE YA SUBIDO Y SIN OTRA CAPA ENCIMA: el estudio de
     * arreglo (Diego, 2026-10-23). Reemplaza la tarjeta con miniatura de 44 px
     * y el enlace «Corregir algo»; la recepción, los hilos del primer paso, el
     * retoque y el recorte siguen abriéndose encima como antes. */
    const enArreglo = !!src && el.arteDelCliente && !(recepcion && auto) && !seccionHilos;
    /* Fuera del arreglo (recepción, hilos), el panel pedido desde el menú se
     * pinta igual en vez de quedarse oculto. */
    if (editando && el.arteDelCliente && !enArreglo)
      return (
        <div>
          {dialogoQuitar}
          {panelEditar}
        </div>
      );
    if (enArreglo && tuLogo)
      return (
        <div>
          {dialogoQuitar}
          <TuLogo
            imagen={alNt.png ?? src}
            recorte={{
              src: el.arte?.sinRecortar ?? el.arte?.fondoBase ?? src,
              caja: el.arte?.sinRecortar ? (el.arte.recorteDelUsuario ?? null) : null,
            }}
            onRecortar={guardarRecorte}
            nombreInicial={el.descripcion ?? ""}
            anchoCm={anchoDelArte}
            altoCm={altoDelArte}
            tipo={el.tipo}
            colorDePrenda={colorDePrenda}
            guardando={guardandoArreglo}
            onGuardar={guardarTuLogo}
          />
        </div>
      );
    if (enArreglo && tarjetaDeRegreso)
      return (
        <div data-testid="tarjeta-de-regreso">
          {dialogoQuitar}
          <TarjetaDelLogotipo
            imagen={alNt.png ?? src}
            mapa={mapaLeido}
            cargo={`Digitalización ${formatoMXN(cargoDigitalizacionConIva(sucursalDelPedido))} con IVA`}
            enCola={cuantasEnLaCola()}
            onUsar={() => {
              setDeRegreso(false);
              soltar();
              onAlTamano?.();
            }}
            onCorregir={() => setDeRegreso(false)}
            onAgregarOtro={onAgregarOtro}
            onAgregarTexto={onAgregarTexto}
            onQuitar={pedirQuitarArte}
          />
        </div>
      );
    if (enArreglo)
      return (
        <div>
          {dialogoQuitar}
          {/* «EDITAR LOGOTIPO» (Diego, 2026-11-13): sobre la foto ORIGINAL del
           * cliente. Vive fuera de `ArregloDelLogotipo` a propósito: no depende
           * del editor en vivo. */}
          {editando ? (
            panelEditar
          ) : (
            <div className="mb-2 flex flex-col items-end gap-1">
              <button
                type="button"
                data-testid="editar-logotipo-foto"
                data-tono="azure"
                className="tela-boton-hilo"
                disabled={!fotoDelCliente}
                aria-describedby={fotoDelCliente ? undefined : "editar-logotipo-sin-foto"}
                onClick={() => setEditando(true)}
              >
                Editar logotipo
              </button>
              {/* Logos de antes del 13-nov, o un borrador que se guardó sin la
               * foto porque no cabía: se dice, no se esconde el botón. */}
              {!fotoDelCliente && (
                <p
                  id="editar-logotipo-sin-foto"
                  data-testid="editar-logotipo-sin-foto"
                  className="text-right text-[12px] text-muted-foreground"
                >
                  No guardamos la foto original de este logotipo: vuelve a subirla.
                </p>
              )}
            </div>
          )}
          <ArregloDelLogotipo
            /* Sin `key` por arte: si el arte cambia por fuera (la vía HD llega
             * tarde) el arreglo no se vuelve a montar ni pierde lo editado;
             * él mismo toma el arte nuevo si no hay ediciones. */
            base={el.arte?.fondoBase ?? src}
            original={fotoDelCliente}
            nombre={el.descripcion?.trim() || "Arte del cliente"}
            lugar={lugarElegido}
            fondoInicial={fondoFinal}
            anchoCm={anchoDelArte}
            altoCm={altoDelArte}
            mapa={mapaLeido}
            guardando={guardandoArreglo}
            onGuardar={(a, salir) => void guardarArreglo(a, null, salir)}
            recorte={{
              src: el.arte?.sinRecortar ?? el.arte?.fondoBase ?? src,
              caja: el.arte?.sinRecortar ? (el.arte.recorteDelUsuario ?? null) : null,
            }}
            onRecortar={guardarRecorte}
            {...(fotoDelCliente
              ? {
                  onReconstruir: () => {
                    retener();
                    trabajarLaFoto(fotoDelCliente, origenDeLaFoto, {
                      reconstruir: true,
                    });
                  },
                }
              : {})}
            onSubirOtro={pedirQuitarArte}
            onAgregarOtro={onAgregarOtro}
            /* El fondo ya no se elige en el arreglo (Diego, 2026-11-13): se
             * abre el estudio de los hilos, que lo trae. */
            onHilosYFondo={() => {
              retener();
              hilosDesdeArreglo.current = true;
              hilosEncadenados.current = false;
              setSeccionHilos(true);
            }}
            onSalir={() => {
              soltar();
              onAlTamano?.();
            }}
          />
        </div>
      );
    return (
      <div>
        {dialogoQuitar}
        {/* v46: con la tarjeta a la vista la franja no se pinta: «Quitar este
         * arte» vive en la tarjeta (pequeño, y pregunta). */}
        <div
          hidden={tarjetaLista}
          className="pop-in flex items-center gap-2.5 rounded-xl border border-success bg-success/10 px-3 py-2.5"
        >
          {src ? (
            <img
              /* La miniatura es la imagen elegida, no siempre «dejamos». */
              src={alNt.png ?? src}
              alt=""
              onError={(ev) => {
                (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
              }}
              className={
                el.arteDelCliente
                  ? "size-11 shrink-0 rounded-xl border border-border bg-white object-contain p-0.5"
                  : /* EL LOGOTIPO ELEGIDO, EN GRANDE (Diego, 2026-10-24): la miniatura
                     * de 44 px no dejaba ver qué se escogió de la base. */
                    "h-40 w-56 shrink-0 rounded-xl border border-border bg-white object-contain p-2"
              }
              data-testid="vista-del-logotipo-elegido"
            />
          ) : (
            <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-white">
              <IconoImagen className="size-4 text-muted-foreground" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] font-bold text-foreground">
              {el.arteDelCliente ? "Arte del cliente" : el.logo}
            </p>
            {/* UN RENGLÓN QUE DICE EN QUÉ VA, no tres datos sueltos. Los hilos
             * ya se leyeron y la digitalización ya se sabe: decirlo aquí evita
             * abrir el estudio solo para enterarse. */}
            <p
              className="truncate text-[11px] text-muted-foreground"
              data-testid="estado-logo-detalle"
            >
              {enQueVa}
            </p>
          </div>
          {el.arteDelCliente ? (
            <button
              type="button"
              onClick={pedirQuitarArte}
              data-testid="quitar-arte"
              /* CON TEXTO: una «X» sola no decía que ahí se quita el arte. */
              className="touch press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-[13px] font-bold text-foreground"
            >
              <X className="size-4" aria-hidden />
              Quitar este arte
            </button>
          ) : (
            onQuitarDeLaPosicion && (
              /* «AJUSTAR LOGOTIPO» SE FUE (Diego, 2026-11-13): «borra este botón
               * y todo lo que está ahí dentro de Ajuste del bordado, eso es de
               * las primeras versiones». En su lugar, quitar el logotipo de
               * ESTA posición, también el que llegó por «Comprar otra vez» o
               * al repetir el último pedido: su medida sigue fija, pero
               * quitarlo siempre se puede. */
              <button
                type="button"
                onClick={onQuitarDeLaPosicion}
                data-testid="quitar-de-la-posicion"
                className="touch press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-[13px] font-bold text-destructive"
              >
                <X className="size-4" aria-hidden />
                Quitar de esta posición
              </button>
            )
          )}
        </div>

        {noSePudoPreparar && (
          <p
            role="alert"
            data-testid="no-se-pudo-preparar"
            className="mb-3 flex items-start gap-2 rounded-xl border border-warning/45 bg-warning/10 px-3 py-2.5 text-[13px] leading-relaxed text-foreground"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning-foreground" aria-hidden />
            <span>{noSePudoPreparar} Se sigue con el arte tal como llegó, sin recortar.</span>
          </p>
        )}

        {vistaAutomatica}

        {seccionHilos && src && (
          <div
            ref={refHilos}
            className="entra-escena mt-3 scroll-mt-28 scroll-mb-28"
            data-testid="seccion-de-hilos-paso3"
          >
            <SeccionDeHilos
              /* LA LLAVE Y EL MAPA SON DEL ARTE SIN FONDO (2026-11-13). El
               * fondo no es un hilo: Claro/Oscuro componen el PNG sin fondo
               * (`fondoBase`) sobre un color, así que el mapa se lee siempre
               * de ese PNG y cambiar el fondo aquí mismo no vuelve a montar el
               * estudio ni pierde el mapa ni el acercamiento. Con
               * Transparente, el arte vigente ES el PNG sin fondo: se usa
               * `src` y no un `fondoBase` que pudiera haber quedado de un arte
               * anterior (otra foto, la vía HD). */
              key={fondoFinal === "transparente" ? src : (el.arte?.fondoBase ?? src)}
              srcVista={alNt.png ?? src}
              srcLimpio={fondoFinal === "transparente" ? src : (el.arte?.fondoBase ?? src)}
              /* LOS TRES FONDOS VIVEN AQUÍ (Diego, 2026-11-13): «las opciones
               * de transparente, claro y oscuro, ponlas en la sección del
               * estudio de los hilos». Hacen lo mismo que hacían en «¿Así está
               * bien?»: el elegido es el arte que continúa. */
              fondoFinal={fondoFinal}
              onFondoFinal={(f) => void elegirFondoFinal(f)}
              inicial={mapaLeido}
              contexto={{
                /* El tipo de logotipo del ERP no está en la elección: hueco
                 * declarado, no se adivina. La tela sale del catálogo. */
                tipoLogotipo: null,
                descripcionTela: PRENDAS.find((p) => p.sku === sku)?.material || null,
              }}
              /* Y EN TODO EL PEDIDO (Diego, 2026-12-09): un logotipo nuevo es
               * UNA clave en el NT con un juego de hilos; el hilo elegido aquí
               * vale en todas sus prendas, tallas y grupos de piezas. */
              onMapa={(m) => {
                setMapaLeido(m);
                /* …de la MISMA combinación de hilos (comentario 8, 2026-12-21:
                 * `esElMismoLogoNuevo` ya la distingue); si es una con nombre,
                 * también queda en la tabla del pedido. */
                parcharLogotipo(esElMismoLogoNuevo(el), parcheDeMapa(m));
                if (el.combinacionId)
                  setCombinaciones(
                    conMapaDeCombinacion(
                      { partidas: [], combinaciones },
                      llaveDelLogotipo(el),
                      el.combinacionId,
                      m,
                    ).combinaciones,
                  );
              }}
              /* El resumen de la ficha dice «N colores · ancho × alto cm». */
              medidaCm={
                el.arte?.anchoCm != null && el.arte?.altoCm != null
                  ? { ancho: el.arte.anchoCm, alto: el.arte.altoCm }
                  : null
              }
              etiquetaContinuar={onAlTamano ? "Siguiente: dónde va" : "Continuar"}
              bloqueo={edicionDelLogo(el).hilos ? null : edicionDelLogo(el).motivo}
              {...(hilosEncadenados.current
                ? {
                    /* «Elegir después» no bloquea: los hilos leídos se quedan
                     * como están y se cambian luego desde el arreglo. */
                    onDespues: () => {
                      hilosEncadenados.current = false;
                      hilosDesdeArreglo.current = false;
                      setSeccionHilos(false);
                      soltar();
                      onAlTamano?.();
                    },
                  }
                : {})}
              /* COMBINACIONES DENTRO DEL ESTUDIO (comentario 23 + 8): la
               * activa se ve arriba y las muestras editan ESA. */
              combinacion={
                el.combinacionId
                  ? ((combinaciones[llaveDelLogotipo(el)] ?? []).find(
                      (c) => c.id === el.combinacionId,
                    )?.nombre ?? el.combinacionId)
                  : "Base"
              }
              combinaciones={
                el.mapaHilos ? (
                  <CombinacionesDeHilo
                    logo={llaveDelLogotipo(el)}
                    referencia={el}
                    bloqueo={edicionDelLogo(el).hilos ? null : edicionDelLogo(el).motivo}
                  />
                ) : null
              }
              onContinuar={() => {
                hilosEncadenados.current = false;
                hilosDesdeArreglo.current = false;
                setSeccionHilos(false);
                soltar();
                /* Directo al tamaño: ya no hay un segundo «Siguiente» que tocar. */
                onAlTamano?.();
              }}
              onVolver={() => {
                hilosEncadenados.current = false;
                setSeccionHilos(false);
                if (hilosDesdeArreglo.current) hilosDesdeArreglo.current = false;
                else setRecepcion(true);
              }}
            />
          </div>
        )}
      </div>
    );
  }

  /* ═══ EL ESTADO VACÍO · ¿DE DÓNDE SALE EL LOGOTIPO? ══════════════════════
   *
   * Los tres caminos —los que ya son suyos, el celular del cliente y esta
   * tablet— y el índice de la casa viven en `DeDondeSale`. Se sacaron de aquí
   * porque eran 190 líneas de marcado dentro de un componente que además
   * orquesta el recorte automático, la recepción, el estudio y el retoque: la
   * pregunta «¿de dónde sale?» es una pantalla propia y ahora lo es.
   *
   * Lo que este componente conserva es lo que de verdad es suyo: qué hacer con
   * el arte cuando llega, venga por donde venga. */
  /* ═══ EL ESTADO VACÍO · ¿DE DÓNDE SALE EL LOGOTIPO? ══════════════════════
   *
   * EL CÓDIGO DEL CELULAR YA NO ABRE UNA VENTANA ENCIMA. Se pidió expresamente:
   * nada externo al proceso del bordado, todo en el mismo formulario y
   * presentado poco a poco. Así que el código SUSTITUYE a las tres maneras de
   * traer el logotipo, aquí mismo, y «Otra manera» las devuelve. Es el mismo
   * sitio de la pantalla contestando la misma pregunta, no un salto a otra.
   *
   * Antes era `fixed inset-0`: tapaba el pedido entero —el cliente, las
   * prendas, el total— justo en el momento en que hay que enseñárselo al
   * cliente que está enfrente esperando para escanear. */
  /* La foto ya llegó y se está trabajando (o no alcanzó): la estación y el
   * resultado ocupan el lugar de la pregunta. */
  if (vistaAutomatica)
    return (
      <div>
        {vistaAutomatica}
        {dialogoQuitar}
      </div>
    );

  /* EL QR SIGUE ESCUCHANDO MIENTRAS SE REVISA (Diego, 2026-10-26): el código
   * se queda montado (oculto) detrás de «¿Así está bien?», así las demás
   * imágenes que el cliente eligió siguen llegando a la cola del pedido. */
  const escucha = qr ? (
    <div hidden={delCelular !== null || otraForma}>
      <LlegaDelCelular
        enLinea
        /* «Otra forma de subirlo»: a las tres formas, el código sigue vivo. */
        onCerrar={() => setOtraForma(true)}
        /* «Cancelar»: apaga el código y, sin nada recibido, quita el cajón
         * vacío de «agregar otro» (2026-10-26) o cierra la ventana. */
        onCancelar={() => {
          setQr(false);
          setOtraForma(false);
          soltar();
          if (enRevision.current === null) onSinLogotipo?.();
        }}
        onRecibido={(dataUrl, nombre, tratamiento) => {
          /* La reja ya está cerrada desde que se abrió el código: lo que pasa
           * aquí es el relevo, no la apertura. SUBIR NO ES ASIGNAR: la imagen
           * sólo se enseña para revisarla; ninguna posición se toca aquí. */
          if (enRevision.current === null) {
            enRevision.current = dataUrl;
            setOtraForma(false);
            setDelCelular(dataUrl);
            setTalCual(tratamiento === "tal-cual");
          } else {
            ponerEnLaCola({ dataUrl, nombre, tratamiento });
            setEnCola(cuantasEnLaCola());
          }
        }}
      />
    </div>
  ) : null;
  if (qr && !delCelular && !otraForma) return escucha;

  /* v46 · UNA SOLA TARJETA POR LOGOTIPO (Diego, 2026-12-01 noche): el
   * «¿Así está bien?» del 2026-10-23 se fue. Lo que llega del celular entra
   * solo al camino automático (efecto de arriba); mientras ese efecto corre,
   * sólo el código escuchando. */
  if (delCelular)
    return (
      <>
        {escucha}
        {!loteActivo() && (
          <ComoUsamosLaImagen
            key={delCelular}
            imagen={delCelular}
            enCola={cuantasEnLaCola()}
            onAutomatico={() => elegirTratamiento(false)}
            onTalCual={() => elegirTratamiento(true)}
          />
        )}
      </>
    );

  /* Con el QR escuchando detrás, elegir otra forma lo apaga como lo hacía
   * «Otra manera» antes (suelta la reja); el código del pedido sigue vivo en
   * `relevo-del-pedido.ts` y el QR lo reabre igual. */
  const dejarElQr = () => {
    if (!qr) return;
    setQr(false);
    setOtraForma(false);
    soltar();
  };
  return (
    <>
      {escucha}
      <DeDondeSale
        cliente={cliente}
        sucursal={sucursalDelPedido}
        qrEscuchando={qr}
        onDelCatalogo={(...a) => {
          dejarElQr();
          elegirCatalogo(...a);
        }}
        onDelCelular={() => {
          retener();
          setOtraForma(false);
          setQr(true);
        }}
        onDeLaTablet={(f) => {
          if (f) dejarElQr();
          void desdeArchivo(f);
        }}
        onVariosDeLaTablet={(fs) => {
          dejarElQr();
          void variosDeLaTablet(fs);
        }}
        noSePudoLeer={noSeLeyoArchivo}
        leyendoArchivo={leyendoArchivo}
      />
    </>
  );
}

/** Lo más que se espera a que un archivo de la tablet abra. */
const TOPE_DE_ARCHIVO_MS = 20_000;

/** Compone el logotipo sin fondo sobre blanco o sobre el navy de la marca
 *  (tokens de `packages/design-system/tokens.css`, leídos en vivo). */
async function componerSobreFondo(png: string, fondo: "claro" | "oscuro"): Promise<string> {
  const img = new Image();
  img.src = png;
  await img.decode();
  const lienzo = document.createElement("canvas");
  lienzo.width = img.naturalWidth;
  lienzo.height = img.naturalHeight;
  const ctx = lienzo.getContext("2d");
  if (!ctx) return png;
  const raiz = getComputedStyle(document.documentElement);
  const color =
    fondo === "claro"
      ? raiz.getPropertyValue("--color-neutral-0").trim() || "white"
      : raiz.getPropertyValue("--color-unitam-navy").trim() || "black";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(img, 0, 0);
  return lienzo.toDataURL("image/png");
}
