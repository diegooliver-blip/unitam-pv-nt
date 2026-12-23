/* ═══ EL MENÚ DE TAMAÑO (sub-paso 4.3, Diego 2026-10-15) ═══════════════════
 *
 * «Un solo menú, inteligente y sincronizado con la previsualización, que no se
 * vea sobrecargado… botones más chicos, que quepa todo en la pantalla aunque el
 * pedido sea de 5, 10 o 50 piezas… sin el recuadro "Este bordado va en las N
 * tallas"». Pantalla objetivo: 1080×1920 vertical.
 *
 * Forma de inspector de editor profesional: arriba la LISTA compacta (una fila
 * por logotipo × posición; las tallas con la misma elección, juntas — ver
 * `lib/menu-de-tamano.ts`), abajo el INSPECTOR de la fila seleccionada: tamaño
 * (los del ERP, con cm y precio), técnica, precio por pieza y la nota del
 * taller plegada. Con varias prendas sólo se abre la seleccionada.
 *
 * CÓMO SE ENCHUFA EN `Editor.tsx` (ya enchufado ahí, sub-paso 4.3):
 * reemplaza el `<Bloque n={4} …>` del panel «¿Así está bien el tamaño?»
 * (~líneas 2124-2410 al 2026-10-15). La barra de tallas (~1101-1140) ya se
 * quitó en ese reordenamiento.
 *
 *   <MenuDeTamano
 *     partidas={[partida]}                       // o todas las del pedido
 *     lista={lista}
 *     resolverPosicion={(f) => f.partidaId === partida.id && f.clave === enfocada
 *       ? pos                                    // ya trae el maxCm del ERP
 *       : posicionDeClave(f.clave, f.skus[0])}
 *     seleccion={{ partidaId: partida.id, clave: enfocada, sku: renglon.sku }}
 *     onSeleccion={(s) => { setSku(s.sku); setEnfocada(s.clave); }}
 *     onCambiar={(fila, parche) => aplicarEnFila(fila, parche).forEach((l) =>
 *       setEleccion(l.id, l.sku, l.posicion, l.parche, l.soloEsta))}
 *     arteConMedidaDeTamano={arteConMedidaDeTamano}
 *     express={{ activo: partida.express,
 *       onCambiar: () => actualizarPartida(partida.id, { express: !partida.express }) }}
 *     accionesDelInspector={accionesDelLogotipo(g, "tamano")} plegadoDelInspector={<AvisoDigitalizacion …/>}
 *   />
 *   («Para levantar · N/M» se quitó del menú el 2026-10-16, orden de Diego.)
 *
 * Mismos `data-testid` que el panel viejo donde la pieza es la misma
 * (`panel-del-tamano`, `medida-del-tamano`, `tamano-segmento`,
 * `precio-de-la-posicion`, `nota-del-bordado`), para que las e2e sigan.
 * Nada de datos nuevos: medida, precio y tamaños salen de las mismas funciones. */
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { ChevronDown, ChevronRight, Lock, LockOpen, PenLine, Zap } from "lucide-react";
import {
  cmEnTexto,
  medidaEnTexto as medidaCm,
  ROTULO_ANCHO,
  ROTULO_LARGO,
} from "@/lib/medida-del-logotipo-cm";
import type { ArteAjustado, Eleccion, Partida } from "@/lib/calculo";
import type { PosicionPrevia, TamanoBordado } from "@/lib/bordado";
import type { Lista } from "@/lib/precios";
import { SIN_COSTO_POR_AHORA } from "@/lib/calculo";
import { posicionDeClave } from "@/lib/mapa-de-posiciones";
import { claveLogotipo } from "@/lib/bordado";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import {
  articulosDe,
  NOMBRE_TAMANO,
  opcionesTamanoDe,
  tamanosNoOfrecidos,
  TIPOS_LOGO,
  varianteAmbigua,
} from "@/lib/variantes-logo";
import {
  filaDeSeleccion,
  filaVecina,
  gruposDelMenu,
  medidaEnTextoDelTamano,
  parcheDeTamano,
  precioPorPieza,
  seleccionDeFila,
  type FilaDelMenu,
  type SeleccionDelMenu,
} from "@/lib/menu-de-tamano";
import { medidaDelCatalogo, type MedidaDeTalla } from "@/lib/erp/medida-de-la-posicion";
import { genericoDeSku } from "@/lib/posiciones-de-la-prenda";
import { medidaDelAjuste } from "@/components/flujo/ficha-del-pedido";
import { cmDeTamano, tarjetasPorOmision } from "@/lib/bordado";
import { ladoPorOmisionCm } from "@/lib/calibracion-de-dibujo";
import type { PosicionDelMapa } from "@/lib/mapa-de-posiciones";
import { arteDeEleccion } from "./vistas";
import {
  formaDeLaEleccion,
  AVISO_NO_CONTINUA,
  avisoAjustadoAlAro,
  avisoFueraDeLimite,
  conProporcion,
  leerCm,
  maximoEnElAro,
  mayorTamanoDeTarjetas,
  medidaConRueda,
  medidaEscrita,
  medidaSugerida,
  tamanoPorTarjetas,
  type TarjetasDeTamano,
  revisarMedidaLibre,
  veredictoDelBastidor,
  veredictosPorActualizar,
  veredictoVigente,
  lineaDeTallasQueCaben,
  topeMasChicoCm,
} from "@/lib/medida-libre";
import { ARTE_SIN_CONTORNO } from "./camino-automatico";
import { SOLO_COLOR_NO_MEDIDAS } from "@/lib/erp/logotipos-por-sucursal";
import {
  avisoDeNuevaRecodificacion,
  edicionDelLogo,
  esDeCompra,
  medidaCongelada,
  medidaEnTexto,
  numeroDeLaTarjeta,
} from "@/lib/erp/recodificacion-por-cambio";
import { bloqueoPorTipoDeLogotipo, tecnicasPermitidasEnLaPrenda } from "@/lib/erp/familia";
import "./menu-de-tamano.css";
import { MasOpciones } from "./MasOpciones";
import { proponerMedidaDeLogo, type PropuestaDeLogo } from "@/lib/propuesta-de-medida";

const RANGO_TAMANO: Record<TamanoBordado, number> = { chico: 0, mediano: 1, grande: 2 };

export type PropsMenuDeTamano = {
  partidas: readonly Partida[];
  lista: Lista;
  /** La posición con el maxCm del ERP para esa fila; sin esto, la del mapa. */
  resolverPosicion?: (fila: FilaDelMenu) => PosicionPrevia | null;
  /** El mismo estado que Editor guarda en partida.id / enfocada / sku. */
  seleccion: SeleccionDelMenu | null;
  onSeleccion: (s: SeleccionDelMenu) => void;
  /** Escribe el parche en la fila (ver `aplicarEnFila`). */
  onCambiar: (fila: FilaDelMenu, parche: Partial<Eleccion>) => void;
  /** Si el ajuste ya dio medida, el tamaño la mueve (`camino-automatico.ts`). */
  arteConMedidaDeTamano: (e: Eleccion, cm: number) => ArteAjustado;
  express?: { activo: boolean; onCambiar: () => void };
  /** Aviso de digitalización y acciones del logotipo de la fila seleccionada. */
  accionesDelInspector?: ReactNode;
  /** Lo que restringe la posición de la fila y cómo salir (v44, R6): siempre
   *  a la vista, no dentro del plegable. */
  avisoDelInspector?: ReactNode;
  /** Lo secundario (aviso de digitalización): va plegado con la nota. */
  plegadoDelInspector?: ReactNode;
  /** TEXTO SELECCIONADO (Diego, 25-nov: «está todo mal dimensionado»): un texto
   *  no tiene tamaño de logotipo, técnica ni medida libre; su bloque (renglones,
   *  clave del ERP, precio, editar) lo arma el Editor y va en lugar de ésos. */
  inspectorDeTexto?: ReactNode;
  /** Cabecera del panel: «N posiciones · talla X». */
  resumen?: string;
  /** «Mismo logotipo en todas las posiciones» (sólo con 2 o más): copia QUÉ
   *  va, nunca DÓNDE ni DE QUÉ TAMAÑO. Antes vivía en un bloque aparte
   *  (`PosicionesDelBordado`) debajo del menú; Diego, 2026-10-15 noche. */
  mismoLogo?: { activo: boolean; onCambiar: () => void } | undefined;
  /** La medida de la posición en una talla (ERP vivo si contestó; si no, el
   *  catálogo local). Sin esto, el catálogo local. Ver `lib/medida-libre.ts`. */
  medidaEnTalla?: (clave: string, talla: string) => MedidaDeTalla | null;
  /** true si `medidaEnTalla` viene del ERP vivo (origen del veredicto). */
  medidaViva?: boolean;
  /** RUEDA SOBRE LA PRENDA (Diego, 2026-11-06): el menú deja aquí la función
   *  que agranda (pasos > 0) o achica el logotipo de la fila seleccionada,
   *  siempre dentro del aro. La prenda la llama desde su rueda. */
  ruedaRef?: MutableRefObject<((pasos: number) => void) | null>;
  /** El aro (talla más restrictiva) de la fila seleccionada, para dibujarlo. */
  onAro?: (aro: AroDeLaFila | null) => void;
};

/** El aro que se dibuja sobre la prenda (`maximoEnElAro`). */
export type AroDeLaFila = {
  clave: string;
  talla: string;
  medida: MedidaDeTalla;
  /** El logotipo al máximo con su proporción (cm). */
  anchoCm: number;
  altoCm: number;
};

const CORTO: Record<string, string> = { chico: "Ch", mediano: "Med", grande: "Gde" };

/** Pausa al escribir antes de ajustar solo (no se corrige a media tecla). */
const PAUSA_AJUSTE_MS = 900;

export function MenuDeTamano({
  partidas,
  lista,
  resolverPosicion,
  seleccion,
  onSeleccion,
  onCambiar,
  arteConMedidaDeTamano,
  express,
  accionesDelInspector,
  avisoDelInspector,
  plegadoDelInspector,
  inspectorDeTexto,
  resumen,
  mismoLogo,
  medidaEnTalla,
  medidaViva = false,
  ruedaRef,
  onAro,
}: PropsMenuDeTamano) {
  /* MEDIDA LIBRE (Diego, 2026-10-15): lo que se está escribiendo en «Alto» y
   * «Ancho». Vale mientras la elección siga con la medida que dejó (`de`). */
  const [escrito, setEscrito] = useState<{
    id: string;
    alto: string;
    ancho: string;
    de: string;
  } | null>(null);
  /* AJUSTE AUTOMÁTICO (Diego, 2026-11-24, vuelta 3): lo escrito que el ERP no
   * acepta se baja solo a lo más cercano que sí cabe (`proponerMedidaDeLogo`)
   * al dejar de escribir (pausa) o al salir del campo, y la mini ventana dice
   * por qué. Mientras tanto, el rojo de siempre. */
  const [propuesta, setPropuesta] = useState<(PropuestaDeLogo & { id: string }) | null>(null);
  /* LA LÍNEA DE TALLAS DE LO ESCRITO (sucursal, 2026-12-21 · comentario 9): se
   * calcula con lo que se ESCRIBIÓ, antes del ajuste automático, y se queda
   * mientras el campo tiene foco, para que se alcance a leer en qué talla no
   * cabía. Al salir del campo vuelve a decir la de la medida que quedó. */
  const [lineaEscrita, setLineaEscrita] = useState<{ id: string; texto: string | null } | null>(
    null,
  );
  const [conFoco, setConFoco] = useState(false);
  const pendienteAjuste = useRef<{ t: ReturnType<typeof setTimeout>; aplicar: () => void } | null>(
    null,
  );
  /* LA MEDIDA QUE NO CABE SIGUE SIN CABER (C46, 2026-12-23): «Dejarla» cierra el
   * aviso pero la medida escrita sigue fuera del bastidor. Si la persona la
   * confirma otra vez con Enter (el mismo número no dispara `onChange`), el
   * aviso con opciones vuelve a salir. Se suelta al escribir una que sí cabe. */
  const propuestaVigente = useRef<(PropuestaDeLogo & { id: string }) | null>(null);
  const cancelarAjuste = () => {
    if (pendienteAjuste.current) clearTimeout(pendienteAjuste.current.t);
    pendienteAjuste.current = null;
  };
  const ajustarYa = () => {
    const p = pendienteAjuste.current;
    cancelarAjuste();
    p?.aplicar();
  };
  useEffect(() => cancelarAjuste, []);
  /* Abrir otra prenda a mano sin cambiar la selección (sólo se ve su lista). */
  /* TODAS LAS PRENDAS DESPLEGADAS (Diego, 2026-10-18): «no me gusta el scroll
   * en la selección de la posición, déjalas desplegadas por default». Antes
   * sólo se abría la prenda de la fila seleccionada; ahora se ven todas y sólo
   * se pliega la que quien atiende cierre a mano. */
  const [plegadas, setPlegadas] = useState<ReadonlySet<string>>(() => new Set());
  const grupos = useMemo(() => gruposDelMenu(partidas, seleccion), [partidas, seleccion]);
  const fila = filaDeSeleccion(grupos, seleccion);
  const posDe = (f: FilaDelMenu) =>
    resolverPosicion ? resolverPosicion(f) : posicionDeClave(f.clave, f.skus[0]);
  const pos = fila ? posDe(fila) : null;
  const el = fila?.eleccion;
  /* 2026-10-23 · logotipo de otra sucursal: tamaño y medida bloqueados.
   * 2026-11-12 · «Comprar otra vez»: también, con la medida de la compra. */
  const edicion = edicionDelLogo(el ?? {});

  /* VEREDICTO DEL BASTIDOR, UNA SOLA FUENTE (Diego, 2026-10-15). Con la mejor
   * medida disponible (viva si el ERP contestó; si no, catálogo local) se
   * decide dentro/fuera y se GUARDA en la elección (`Eleccion.bastidor`). Si
   * la medida viva llega después y cambia el resultado, se reescribe aquí y
   * «Generar», «Para levantar» y el cierre cambian junto. */
  const origenMedida: "vivo" | "local" = medidaEnTalla && medidaViva ? "vivo" : "local";
  const medidaDeFila = (f: FilaDelMenu, t: string) =>
    medidaEnTalla
      ? medidaEnTalla(f.clave, t)
      : medidaDelCatalogo(f.clave, t, genericoDeSku(f.skus[0] ?? ""));
  const nombreDe = (f: FilaDelMenu) => posDe(f)?.nombre ?? f.clave;
  const pendientes = veredictosPorActualizar(
    grupos.flatMap((g) => g.filas),
    medidaDeFila,
    origenMedida,
    nombreDe,
  );
  const firmaPendientes = pendientes
    .map((x) => `${x.fila.id}:${x.bastidor.cabe}:${x.bastidor.origen}:${x.bastidor.que}`)
    .join("|");
  useEffect(() => {
    for (const x of pendientes)
      onCambiar(x.fila, {
        bastidor: x.bastidor,
        medidaFueraDeLimite: avisoFueraDeLimite(x.bastidor),
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firmaPendientes]);

  /* MEDIDA SUGERIDA (Diego, 2026-10-16): Alto y Ancho llegan LLENOS. Si la
   * fila no trae medida (ni escrita ni del ajuste) o la que trae es la
   * sugerida, se pone la más grande que cabe en la posición en todas sus
   * tallas sin pasar del tamaño elegido, con la proporción del arte
   * (`medidaSugerida`, `lib/medida-libre.ts`). Cambiar de tamaño la
   * recalcula; escribir a mano la apaga (`medidaSugerida: false`). */
  const enSugerida =
    !!el && (el.arte?.medidaSugerida === true || (!medidaEscrita(el) && !medidaDelAjuste(el)));
  /* PROPORCIÓN REAL DEL LOGOTIPO: la del arte recortado (px) si pasó por el
   * ajuste; si no, la de la MISMA imagen que pinta la vista previa
   * (`arteDeEleccion`: la del cliente o la del índice), por su
   * naturalWidth/naturalHeight. Cuadrada sólo si de verdad no hay imagen. */
  const srcArte = el && !(el.arte?.anchoPx && el.arte?.altoPx) ? arteDeEleccion(el) : null;
  const [propImg, setPropImg] = useState<{ src: string; r: number | null } | null>(null);
  useEffect(() => {
    if (!srcArte || propImg?.src === srcArte) return;
    let vivo = true;
    const img = new Image();
    img.onload = () => {
      if (!vivo) return;
      const r =
        img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : null;
      setPropImg({ src: srcArte, r });
    };
    img.onerror = () => {
      if (vivo) setPropImg({ src: srcArte, r: null });
    };
    img.src = srcArte;
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [srcArte]);
  const proporcion =
    el?.arte?.anchoPx && el.arte.altoPx
      ? el.arte.anchoPx / el.arte.altoPx
      : srcArte
        ? propImg?.src === srcArte
          ? propImg.r
          : undefined /* todavía cargando: no se sugiere aún */
        : el?.arte?.anchoCm && el.arte.altoCm && !el.arte.medidaSugerida
          ? el.arte.anchoCm / el.arte.altoCm
          : null;
  /* EL TOPE NO DEPENDE DE LA TALLA QUE SE VE (sucursal, 2026-12-21 · comentario
   * 2): con varias tallas manda la MÁS RESTRICTIVA de la fila (`topeMasChicoCm`),
   * la misma que ya decide `maximoEnElAro`, `revisarMedidaLibre` y el veredicto.
   * Nunca sube el tope de la posición: sólo lo baja. */
  const topeFila = fila ? topeMasChicoCm(fila.tallas, (t) => medidaDeFila(fila, t)) : null;
  const posTope: PosicionPrevia | null =
    pos && topeFila != null && pos.maxCm != null && topeFila < pos.maxCm
      ? { ...pos, maxCm: topeFila }
      : pos;
  /* Las tarjetas Chico/Mediano/Grande (mismos cm que se enseñan). */
  const tarjetas: TarjetasDeTamano = {
    chico: cmDeTamano(posTope, "chico"),
    mediano: cmDeTamano(posTope, "mediano"),
    grande: cmDeTamano(posTope, "grande"),
  };
  /* Tres medidas (Diego, 2026-11-25 noche): con medida del ERP la tarjeta de
   * Chico siempre existe; Mediano y Grande sólo si la posición pasa de 13 / 20. */
  const conTarjetas = tarjetas.chico != null;
  /* En la copia de «Comprar otra vez» la sugerida NO corre: la medida es la
   * de la compra; si no se conoce, se declara pendiente (chip), no se
   * rellena. Un logotipo de otra sucursal sí la lee de su arte (como antes
   * del candado): sin ella caía con una medida de respaldo. */
  const llaveSug =
    fila &&
    el &&
    !esDeCompra(el.recodificar) &&
    /* Medida congelada: no se re-sugiere al cambiar de posición (2026-11-14). */
    !medidaCongelada(el) &&
    /* C46: una medida escrita nunca se re-sugiere (ni al llegar tarde la proporción). */
    !el.arte?.medidaEscrita &&
    enSugerida &&
    proporcion !== undefined
      ? `${fila.id}|${el.tamano}|${el.tipo}|${fila.tallas.join(",")}|${origenMedida}|${proporcion?.toFixed(3)}|${tarjetas.chico}|${tarjetas.mediano}|${tarjetas.grande}`
      : null;
  const sugeridaHecha = useRef<string | null>(null);
  /* EL ESCALÓN QUE NO ALCANZA (entrenamiento de pedidos, 2026-10-27). Si la
   * posición no da para el tamaño tocado (la espalda de la camisa es el canesú,
   * ~2.5 cm), la sugerida lo regresaba a Chico SIN decir nada y parecía que el
   * botón no servía. Ahora se dice por qué y qué hacer. */
  const [pedidoTam, setPedidoTam] = useState<{ filaId: string; pedido: TamanoBordado } | null>(
    null,
  );
  /* POSICIÓN SIN MEDIDA DEL ERP + MEDIDA ESCRITA: los botones no pueden mover
   * la medida (`cmDeTamano` da null), así que se marca el escalón que se cobra
   * (`escalonCobrado`) y tocar otro lo explica en vez de cambiar sólo la etiqueta. */
  const medidaManda =
    !!el && !enSugerida && cmDeTamano(posTope, el.tamano) == null && medidaDelAjuste(el) != null;
  const [medidaMandaEn, setMedidaMandaEn] = useState<string | null>(null);
  useEffect(() => {
    if (!fila || !el || !llaveSug || sugeridaHecha.current === llaveSug) return;
    sugeridaHecha.current = llaveSug;
    const a = el.arte;
    const medidaDe = (t: string) => medidaDeFila(fila, t);
    /* LA POSICIÓN DECIDE EL TAMAÑO (Diego, 2026-11-25 noche: «no hay porqué tener
     * botones de chico, mediano o grande, con la pura posición escogida ya debe
     * entender»). Mientras la medida sea la sugerida, va al tamaño más grande que
     * existe en ESTA posición y talla (pecho → Chico 13; espalda → Grande 28). */
    /* Canesú de blusa (Diego, 2026-11-30): por omisión, del alto del canesú
     * (`tarjetasPorOmision`); el máximo del ERP sigue para la medida escrita. */
    const ladoMedido =
      (pos as { ladoPorOmisionCm?: number } | null)?.ladoPorOmisionCm ??
      (pos && "vista" in pos ? ladoPorOmisionCm(pos as PosicionDelMapa, fila.skus[0]) : null);
    const tarjOmision = tarjetasPorOmision(tarjetas, pos?.descripcion, ladoMedido);
    const objetivo = conTarjetas ? (mayorTamanoDeTarjetas(tarjOmision) ?? el.tamano) : el.tamano;
    const sug = medidaSugerida(
      objetivo,
      proporcion,
      el.tipo,
      fila.tallas,
      medidaDe,
      conTarjetas ? tarjOmision : null,
    );
    if (!sug) return;
    const cambiaTamano = !!sug.tamano && sug.tamano !== el.tamano;
    if (!cambiaTamano && a?.medidaSugerida && a.anchoCm === sug.anchoCm && a.altoCm === sug.altoCm)
      return;
    const bastidor = veredictoDelBastidor(
      sug,
      el.tipo,
      fila.tallas,
      medidaDe,
      origenMedida,
      nombreDe(fila),
    );
    const base = a ?? ARTE_SIN_CONTORNO;
    onCambiar(fila, {
      arte: {
        ...base,
        anchoCm: sug.anchoCm,
        altoCm: sug.altoCm,
        medidaFijada: true,
        medidaSugerida: true,
        posicionAjuste: base.posicionAjuste ?? fila.clave,
      },
      bastidor,
      medidaFueraDeLimite: avisoFueraDeLimite(bastidor),
      ...(sug.tamano && sug.tamano !== el.tamano ? { tamano: sug.tamano } : {}),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llaveSug]);

  /* Con muchas filas sólo la lista se desplaza: la fila seleccionada (p. ej.
   * la que se tocó en la prenda) se trae a la vista DENTRO de la lista, sin
   * mover la página. */
  const listaRef = useRef<HTMLDivElement>(null);
  const filaId = fila?.id;
  useEffect(() => {
    const l = listaRef.current;
    const f = l?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!l || !f) return;
    const arriba = f.offsetTop; // la lista es position: relative
    if (arriba < l.scrollTop) l.scrollTop = arriba;
    else if (arriba + f.offsetHeight > l.scrollTop + l.clientHeight)
      l.scrollTop = arriba + f.offsetHeight - l.clientHeight;
  }, [filaId]);

  /* AJUSTE AUTOMÁTICO AL ARO (Diego, 2026-11-06). La proporción del arte
   * queda FIJA: mover Alto recalcula Ancho y viceversa, y la medida se acota
   * al máximo que cabe en el aro de la posición en TODAS las tallas de la fila
   * (`ajustarAlAro`, `lib/medida-libre.ts`). La rueda sobre la prenda usa lo
   * mismo (`medidaConRueda`). Sustituye «la proporción sólo rellena el campo
   * vacío» del 2026-10-15. */
  const propFija: number | null =
    typeof proporcion === "number" && proporcion > 0
      ? proporcion
      : el?.arte?.anchoPx && el.arte.altoPx
        ? el.arte.anchoPx / el.arte.altoPx
        : el?.arte?.anchoCm && el.arte.altoCm
          ? el.arte.anchoCm / el.arte.altoCm
          : null;
  const [ajusteAviso, setAjusteAviso] = useState<{ id: string; texto: string } | null>(null);
  /** Escribe la medida en la fila: arte, veredicto y tamaño en que entra. */
  /* C46 (2026-12-21) · CANDADO DE PROPORCIÓN: visible, cerrado por omisión.
   * Cerrado, escribir un lado recalcula el otro A LA VISTA (resalte breve);
   * abierto, los dos lados quedan libres. */
  const [candado, setCandado] = useState(true);
  const [resalte, setResalte] = useState<"alto" | "ancho" | null>(null);
  useEffect(() => {
    if (!resalte) return;
    const t = setTimeout(() => setResalte(null), 700);
    return () => clearTimeout(t);
  }, [resalte]);
  const aplicarMedida = (m: { anchoCm: number; altoCm: number }, escrita = false) => {
    if (!fila || !el) return;
    const medidaDe = (t: string) => medidaDeFila(fila, t);
    const forma = formaDeLaEleccion(el);
    const r = revisarMedidaLibre(m.anchoCm, m.altoCm, el.tipo, fila.tallas, medidaDe, forma);
    const clase = conTarjetas ? tamanoPorTarjetas(m.anchoCm, m.altoCm, tarjetas) : r.tamano;
    const medida = { anchoCm: m.anchoCm, altoCm: m.altoCm };
    const bastidor = veredictoDelBastidor(
      medida,
      el.tipo,
      fila.tallas,
      medidaDe,
      origenMedida,
      nombreDe(fila),
      forma,
    );
    const base = el.arte ?? ARTE_SIN_CONTORNO;
    onCambiar(fila, {
      arte: {
        ...base,
        ...medida,
        medidaFijada: true,
        medidaSugerida: false,
        /* C46: la que escribió la persona no la baja nadie en silencio. */
        medidaEscrita: escrita,
        posicionAjuste: base.posicionAjuste ?? fila.clave,
      },
      bastidor,
      medidaFueraDeLimite: avisoFueraDeLimite(bastidor),
      ...(clase ? { tamano: clase } : {}),
    });
  };
  const topeAro =
    fila && propFija != null
      ? maximoEnElAro(propFija, fila.tallas, (t) => medidaDeFila(fila, t), formaDeLaEleccion(el))
      : null;
  const firmaAro =
    fila && topeAro
      ? `${fila.clave}|${topeAro.talla}|${topeAro.anchoCm}|${topeAro.altoCm}|${topeAro.medida.cDiametro}|${topeAro.medida.vDiametro}|${topeAro.medida.ancho}|${topeAro.medida.alto}|${topeAro.medida.diametro}`
      : "";
  useEffect(() => {
    onAro?.(
      fila && topeAro
        ? {
            clave: fila.clave,
            talla: topeAro.talla,
            medida: topeAro.medida,
            anchoCm: topeAro.anchoCm,
            altoCm: topeAro.altoCm,
          }
        : null,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firmaAro]);
  useEffect(() => () => onAro?.(null), [onAro]);
  /* La rueda: un paso fino (0.2 cm del lado mayor) por muesca, en el aro. */
  useEffect(() => {
    if (!ruedaRef) return;
    ruedaRef.current =
      fila && el && edicion.tamano
        ? (pasos: number) => {
            const actual = medidaEscrita(el) ?? medidaDelAjuste(el);
            if (!actual) return;
            const aj = medidaConRueda(
              actual,
              pasos,
              propFija,
              fila.tallas,
              (t) => medidaDeFila(fila, t),
              formaDeLaEleccion(el),
            );
            setAjusteAviso(
              aj.ajustado && aj.tope
                ? { id: fila.id, texto: avisoAjustadoAlAro(nombreDe(fila), aj.tope) }
                : null,
            );
            if (aj.anchoCm === actual.anchoCm && aj.altoCm === actual.altoCm) return;
            aplicarMedida(aj);
          }
        : null;
  });
  useEffect(
    () => () => {
      if (ruedaRef) ruedaRef.current = null;
    },
    [ruedaRef],
  );

  const elegir = (f: FilaDelMenu) => {
    onSeleccion(seleccionDeFila(f));
  };
  const teclas = (ev: KeyboardEvent<HTMLDivElement>) => {
    if (!fila || (ev.key !== "ArrowDown" && ev.key !== "ArrowUp")) return;
    const v = filaVecina(grupos, fila.id, ev.key === "ArrowDown" ? 1 : -1);
    if (v) {
      ev.preventDefault();
      elegir(v);
    }
  };

  if (grupos.length === 0 || !fila || !el)
    return (
      <div className="menu-tam" data-testid="panel-del-tamano">
        <p className="menu-tam__vacio">Todavía no hay logotipos puestos en ninguna posición.</p>
      </div>
    );

  /* UN SOLO PRECIO EN EL PANEL (Prueba 5 · BOR-03, 2026-12-04): la etiqueta de
   * «Más opciones» decía «Impreso chico $24.14» (la tarjeta, `el.tamano`) junto
   * a «Grande $37.93» (lo que se cobra). Las dos leen `escalonCobrado`. */
  const cobrado = escalonCobrado(el);
  const precio = precioPorPieza(el.tipo, cobrado, lista);
  const tam = NOMBRE_TAMANO[el.tamano];
  /* Prueba 6 · BOR-01 (2026-12-04) · `spu_ValTipoLogoXTipoPrenda`: sólo se
   * ofrecen las técnicas que el ERP acepta en este modelo; si el logotipo ya
   * trae una prohibida (PB544 Bordado en Fort Lauder), se dice con el mensaje
   * del ERP y «Generar» y «Levantar» se detienen (`erp/familia.ts`). */
  const skuDeLaFila = fila.skus[0] ?? "";
  const tecnicasDeLaPrenda = tecnicasPermitidasEnLaPrenda(skuDeLaFila, TIPOS_LOGO);
  const tecnicaProhibida =
    el.modo === "texto"
      ? null
      : bloqueoPorTipoDeLogotipo(
          skuDeLaFila,
          el.tipo,
          el.arteDelCliente ? null : el.logo,
          TIPOS_LOGO,
        );

  return (
    <div className="menu-tam" data-testid="panel-del-tamano">
      {/* ── CABECERA: resumen + «mismo logotipo» (un solo panel) ── */}
      {/* Con UNA sola fila el resumen repite lo que ya dicen la ficha de la
       * prenda (talla) y la cabeza «Posición»: se omite para que el panel
       * quepa sin desplazar (prod 24-nov, 1536×730). */}
      {/* ESTUDIO LIMPIO (v44 · P6): «Mismo logotipo en todas» pasa a «Más
       * opciones»; el resumen sólo con varias filas (con una, lo dice la fila). */}
      {resumen && !(grupos.length === 1 && grupos[0]!.filas.length === 1) && (
        <div className="menu-tam__titulo">
          <span className="menu-tam__etiqueta menu-tam__resumen">{resumen}</span>
        </div>
      )}
      {/* ── LA LISTA ─────────────────────────────────────────────── */}
      <div
        ref={listaRef}
        className="menu-tam__lista"
        role="listbox"
        aria-label="Logotipos del pedido"
        onKeyDown={teclas}
      >
        {grupos.map((g) => {
          const abierto = !plegadas.has(g.partidaId);
          return (
            <section key={g.partidaId} className="menu-tam__grupo">
              {grupos.length > 1 && (
                <button
                  type="button"
                  className="menu-tam__prenda"
                  aria-expanded={abierto}
                  onClick={() =>
                    setPlegadas((s) => {
                      const n = new Set(s);
                      if (n.has(g.partidaId)) n.delete(g.partidaId);
                      else n.add(g.partidaId);
                      return n;
                    })
                  }
                >
                  {abierto ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />}
                  <span className="menu-tam__prenda-nombre">{g.descripcion || g.modelo}</span>
                  <span className="menu-tam__num">
                    {g.piezas} pz · {g.filas.length} logotipo{g.filas.length === 1 ? "" : "s"}
                  </span>
                </button>
              )}
              {abierto &&
                g.filas.map((f) => {
                  const actual = f.id === fila.id;
                  const p = posDe(f);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      role="option"
                      aria-selected={actual}
                      data-testid="fila-del-menu"
                      data-posicion={p?.nombre ?? f.clave}
                      data-tamano={f.eleccion.tamano}
                      className="menu-tam__fila"
                      onClick={() => elegir(f)}
                    >
                      <span className="menu-tam__fila-logo">{f.logotipo}</span>
                      <span className="menu-tam__fila-pos">
                        {p?.nombre ?? f.clave}
                        {f.todas ? "" : ` · ${f.tallas.join(", ")}`}
                      </span>
                      <span className="menu-tam__num">
                        {CORTO[f.eleccion.tamano]} · {f.piezas} pz
                      </span>
                    </button>
                  );
                })}
            </section>
          );
        })}
      </div>

      {/* ── EL INSPECTOR ─────────────────────────────────────────── */}
      <div className="menu-tam__inspector" aria-label={`Ajustes de ${fila.logotipo}`}>
        {/* DOS BLOQUES (Diego, 2026-10-24: «no se ve completo»): con ancho, el
         * menú los pone lado a lado (estudio-de-bordado.css) —tamaño a la
         * izquierda; técnica, precio y nota a la derecha— y todo cabe sin
         * desplazar. En angosto siguen uno bajo otro, como antes. */}
        <div className="menu-tam__inspector-izq">
          {el.modo === "texto" && inspectorDeTexto ? (
            inspectorDeTexto
          ) : (
            <>
              <div className="menu-tam__cabeza">
                <span className="menu-tam__etiqueta">Tamaño</span>
                <span className="menu-tam__medida" data-testid="medida-del-tamano">
                  {medidaEnTextoDelTamano(el, posTope)}
                </span>
              </div>
              {/* B14 · RECODIFICACIÓN DE OTRA SUCURSAL: el ERP sólo deja cambiar el
               * color (`Usp_VerificaModRecos:36`). Desde el 2026-10-23 (Diego) es
               * BLOQUEO: tamaño y medida se ven deshabilitados con la razón
               * (`edicionDelLogo`, lib/erp/recodificacion-por-cambio.ts). */}
              {edicion.motivo && (
                <p
                  className="menu-tam__aviso"
                  role="note"
                  data-testid="aviso-solo-color"
                  title={SOLO_COLOR_NO_MEDIDAS}
                >
                  {edicion.motivo}
                </p>
              )}
              {!edicion.tamano && (
                <span className="menu-tam__chip-fija" data-testid="chip-medida-fija">
                  Recodificación · medida fija{" "}
                  {medidaEnTexto(el.arte) ?? "(medida del original pendiente)"}
                </span>
              )}
              {el.recodificar && avisoDeNuevaRecodificacion(el.recodificar) && (
                <p
                  className="menu-tam__aviso"
                  role="status"
                  data-testid="aviso-nueva-recodificacion"
                >
                  {avisoDeNuevaRecodificacion(el.recodificar)}
                </p>
              )}
              {/* «VER EN TALLA» SE QUITÓ (sucursal, 2026-12-21 · comentario 2). El tope
               * que enseñan las tarjetas ya no sale de la talla que se ve sino de
               * la más restrictiva de la fila (`posTope`); la talla de la vista
               * previa es la de referencia de la partida (`Editor.tsx`), y el grupo
               * de otra talla se abre en «Personalizar por grupos». */}
              {pedidoTam &&
                pedidoTam.filaId === fila.id &&
                RANGO_TAMANO[el.tamano] < RANGO_TAMANO[pedidoTam.pedido] && (
                  <p className="menu-tam__aviso" role="status" data-testid="tamano-no-alcanza">
                    En esta posición el logotipo llega a{" "}
                    {Math.max(
                      medidaDelAjuste(el)?.anchoCm ?? 0,
                      medidaDelAjuste(el)?.altoCm ?? 0,
                    ) || "su máximo de"}{" "}
                    cm: no alcanza {NOMBRE_TAMANO[pedidoTam.pedido]}. Para un logotipo más grande
                    elige otra posición en «Más posiciones».
                  </p>
                )}
              {medidaManda && medidaMandaEn === fila.id && (
                <p className="menu-tam__aviso" role="status" data-testid="medida-escrita-manda">
                  La medida escrita manda: se cobra {NOMBRE_TAMANO[escalonCobrado(el)]}. Para otro
                  tamaño cambia Alto y Ancho.
                </p>
              )}
              {/* SIN BOTONES CHICO/MEDIANO/GRANDE (Diego, 2026-11-25 noche): el tamaño
               * lo define la posición (y, si se escribe, la medida libre). Aquí sólo
               * se dice cuál es, su tope en esta posición y su precio. */}
              {(() => {
                const cobra = escalonCobrado(el);
                const pp = precioPorPieza(el.tipo, cobra, lista);
                const tope = conTarjetas ? mayorTamanoDeTarjetas(tarjetas) : null;
                const topeCm = tope ? tarjetas[tope] : null;
                /* LA CLAVE TAL CUAL (sucursal, 2026-12-21 · comentario 9): la del
                 * renglón de precio del catálogo (`claveLogotipo`, la misma que
                 * viaja al NT en `cvetamano`). Sin clave en el catálogo no se
                 * inventa: «clave pendiente». */
                const cve = claveLogotipo(el.tipo, cobra);
                return (
                  <p
                    className="menu-tam__clase"
                    data-testid="tamano-de-la-posicion"
                    data-tamano={cobra}
                    data-clave={cve || undefined}
                  >
                    <b>{NOMBRE_TAMANO[cobra]}</b>
                    <span className="menu-tam__num" data-testid="clave-del-tamano">
                      {cve ? ` · ${cve}` : " · clave pendiente"}
                    </span>
                    <span>{topeCm != null ? ` · hasta ${topeCm} cm` : ""}</span>
                    <span className="menu-tam__num menu-tam__monto"> {pp.texto}</span>
                  </p>
                );
              })()}
              {(() => {
                /* MEDIDA LIBRE CON LÍMITE DEL BASTIDOR (Diego, 2026-10-15). Clasifica
                 * con `clasificarMedida` → `derivarTamano` (ManualMedidasEditor.cs:
                 * 1828-1899) y valida con `ValidaMedidaPosicionTalla` (:2797-2869,
                 * comparación de `ValidaMedida` :599-683) en TODAS las tallas de la
                 * fila. Lógica en `lib/medida-libre.ts`. */
                const actual = medidaEscrita(el) ?? medidaDelAjuste(el);
                const firmaDe = (a: number | null | undefined, h: number | null | undefined) =>
                  `${a ?? ""}|${h ?? ""}`;
                const deAhora = firmaDe(actual?.anchoCm, actual?.altoCm);
                const vivo =
                  escrito && escrito.id === fila.id && escrito.de === deAhora ? escrito : null;
                const altoTxt = vivo ? vivo.alto : actual ? String(actual.altoCm) : "";
                const anchoTxt = vivo ? vivo.ancho : actual ? String(actual.anchoCm) : "";
                const alto = leerCm(altoTxt);
                const ancho = leerCm(anchoTxt);
                const medidaDe = (t: string) => medidaDeFila(fila, t);
                const rev =
                  alto != null && ancho != null
                    ? revisarMedidaLibre(
                        ancho,
                        alto,
                        el.tipo,
                        fila.tallas,
                        medidaDe,
                        formaDeLaEleccion(el),
                      )
                    : null;
                /* El rojo sale del veredicto GUARDADO (el mismo que leen «Generar» y
                 * el cierre); mientras se guarda, del que se acaba de calcular. */
                const guardado = veredictoVigente(el, fila.tallas);
                const veredicto =
                  guardado && alto === guardado.altoCm && ancho === guardado.anchoCm
                    ? guardado
                    : alto != null && ancho != null
                      ? veredictoDelBastidor(
                          { anchoCm: ancho, altoCm: alto },
                          el.tipo,
                          fila.tallas,
                          medidaDe,
                          origenMedida,
                          nombreDe(fila),
                          formaDeLaEleccion(el),
                        )
                      : null;
                const fuera = veredicto != null && !veredicto.cabe;
                /* «Entra en X» = EL ESCALÓN QUE SE COBRA: la regla del NT sobre la
                 * medida (`derivarTamano`, ManualMedidasEditor.cs:1828-1899; lado
                 * mayor ≤13 Chico, ≤20 Mediano, >20 Grande). Diego, 2026-11-04:
                 * reemplaza las tarjetas del 16-oct. La tarjeta sólo fija la medida
                 * sugerida; si dice otra cosa, se avisa abajo. */
                const claseTxt = rev && alto != null && ancho != null ? rev.tamano : null;
                const tarjetaDistinta = claseTxt != null && claseTxt !== el.tamano;
                /* La clasificación sale sola con el nombre del ERP y su clave tal
                 * cual («Chico · LG001A»; comentario 9, 2026-12-21). */
                const claveTxt = claseTxt ? claveLogotipo(el.tipo, claseTxt) : "";
                /* UNA línea pasiva: en qué tallas de la fila cabe y en cuál no. */
                const lineaTallas =
                  conFoco && lineaEscrita && lineaEscrita.id === fila.id
                    ? lineaEscrita.texto
                    : rev
                      ? lineaDeTallasQueCaben(rev, fila.tallas)
                      : null;
                /* PROPORCIÓN FIJA Y AJUSTE AL ARO (Diego, 2026-11-06): escribir un
                 * lado recalcula el otro con la proporción del arte y la medida se
                 * acota al aro de la posición en todas las tallas (`ajustarAlAro`).
                 * Sin proporción conocida, como antes: hacen falta los dos lados. */
                /* C46: con el candado abierto, los dos lados quedan libres. */
                const prop = candado ? propFija : null;
                const r1 = (v: number) => cmEnTexto(v);
                const escribir = (campo: "alto" | "ancho", txt: string) => {
                  let a = campo === "alto" ? txt : altoTxt;
                  let w = campo === "ancho" ? txt : anchoTxt;
                  const v = leerCm(txt);
                  let pedido: { anchoCm: number; altoCm: number } | null = null;
                  if (v != null && prop) {
                    pedido = conProporcion(campo, v, prop);
                    /* El otro lado se recalcula A LA VISTA (C46), con resalte. */
                    if (campo === "alto") w = String(pedido.anchoCm);
                    else a = String(pedido.altoCm);
                    setResalte(campo === "alto" ? "ancho" : "alto");
                  } else if (v != null) {
                    const h0 = leerCm(a);
                    const w0 = leerCm(w);
                    pedido = h0 != null && w0 != null ? { anchoCm: w0, altoCm: h0 } : null;
                  }
                  let de = deAhora;
                  cancelarAjuste();
                  if (pedido) {
                    /* Lo que no cabe sale en rojo y apaga «Generar» (orden 11) SÓLO
                     * mientras se escribe: al pausar o salir del campo se ajusta solo
                     * a lo más cercano que cabe y la mini ventana explica por qué
                     * (vuelta 3, 24-nov; sustituye «se queda escrito en rojo»). La
                     * rueda sigue acotada al aro (`medidaConRueda`). */
                    setAjusteAviso(null);
                    setLineaEscrita({
                      id: fila.id,
                      texto: lineaDeTallasQueCaben(
                        revisarMedidaLibre(
                          pedido.anchoCm,
                          pedido.altoCm,
                          el.tipo,
                          fila.tallas,
                          medidaDe,
                          formaDeLaEleccion(el),
                        ),
                        fila.tallas,
                      ),
                    });
                    aplicarMedida(pedido, true);
                    de = firmaDe(pedido.anchoCm, pedido.altoCm);
                    /* C46 (2026-12-21, sustituye la vuelta 3 del 24-nov): si el ERP
                     * NO lo acepta, se PROPONE lo más cercano que sí cabe con
                     * opciones; la medida escrita se queda en el campo y guardada
                     * hasta que la persona escoja. Nada se aplica solo. */
                    const prop = proponerMedidaDeLogo({
                      pedido,
                      /* Candado abierto: se propone con la proporción escrita. */
                      proporcion: candado ? propFija : null,
                      tallas: fila.tallas,
                      medidaEnTalla: medidaDe,
                      donde: nombreDe(fila),
                      forma: formaDeLaEleccion(el),
                    });
                    if (prop) {
                      /* Tras la pausa (o al salir del campo) sólo se ENSEÑA el
                       * aviso con opciones; no se reescribe nada. */
                      const t = setTimeout(ajustarYa, PAUSA_AJUSTE_MS);
                      propuestaVigente.current = { ...prop, id: fila.id };
                      pendienteAjuste.current = {
                        t,
                        aplicar: () => setPropuesta({ ...prop, id: fila.id }),
                      };
                    } else {
                      propuestaVigente.current = null;
                      setPropuesta(null);
                    }
                  }
                  setEscrito({ id: fila.id, alto: a, ancho: w, de });
                };
                return (
                  <div
                    className="menu-tam__libre"
                    data-testid="medida-libre"
                    data-proporcion={proporcion != null ? proporcion.toFixed(3) : undefined}
                    data-arte-src={(el && arteDeEleccion(el)) || undefined}
                    data-tope-cm={conTarjetas ? (tarjetas[el.tamano] ?? undefined) : undefined}
                  >
                    <div
                      className="menu-tam__libre-campos"
                      onFocus={() => setConFoco(true)}
                      onBlur={() => {
                        setConFoco(false);
                        setLineaEscrita(null);
                      }}
                    >
                      {/* C45 (2026-12-21): Ancho primero, Largo después. El
                       * dato sigue siendo `alto` (campo del ERP); los testids
                       * `medida-libre-ancho|alto` se conservan. */}
                      {(["ancho", "alto"] as const).map((campo) => (
                        <label
                          key={campo}
                          className="menu-tam__libre-campo"
                          data-resalte={resalte === campo || undefined}
                          style={
                            resalte === campo
                              ? {
                                  outline: "2px solid var(--tela-tinta)",
                                  borderRadius: "var(--tela-radio-m)",
                                }
                              : undefined
                          }
                        >
                          <span className="menu-tam__num">
                            {campo === "alto" ? ROTULO_LARGO : ROTULO_ANCHO}
                          </span>
                          <input
                            type="text"
                            inputMode="decimal"
                            pattern="[0-9]*[.,]?[0-9]*"
                            autoComplete="off"
                            data-testid={`medida-libre-${campo}`}
                            disabled={!edicion.tamano}
                            title={edicion.motivo ?? undefined}
                            aria-invalid={fuera || undefined}
                            aria-describedby={fuera ? "medida-libre-error" : undefined}
                            value={campo === "alto" ? altoTxt : anchoTxt}
                            placeholder={
                              prop && campo === "alto" && ancho != null
                                ? r1(ancho / prop)
                                : prop && campo === "ancho" && alto != null
                                  ? r1(alto * prop)
                                  : "0.0"
                            }
                            onChange={(ev) => escribir(campo, ev.target.value)}
                            onBlur={ajustarYa}
                            onKeyDown={(ev) => {
                              if (ev.key !== "Enter") return;
                              /* El Enter es de ESTE campo: sin esto subía a la
                               * pantalla, que lo tomaba como «seguir» y volvía a
                               * montar el menú, y la mini ventana «Pediste →
                               * Quedó» se perdía aunque la medida sí se ajustaba
                               * (3 de 3 en recepcion-logo, 24-nov). */
                              ev.preventDefault();
                              ev.stopPropagation();
                              if (pendienteAjuste.current) ajustarYa();
                              else if (propuestaVigente.current?.id === fila.id)
                                setPropuesta(propuestaVigente.current);
                            }}
                          />
                        </label>
                      ))}
                      {/* C46: candado de proporción visible (≥44 px), cerrado
                       * por omisión. */}
                      <button
                        type="button"
                        data-testid="candado-proporcion"
                        aria-pressed={candado}
                        aria-label={
                          candado
                            ? "Proporción fija: al escribir un lado se recalcula el otro. Tocar para soltarla."
                            : "Proporción libre: los dos lados se escriben aparte. Tocar para fijarla."
                        }
                        title={candado ? "Proporción fija" : "Proporción libre"}
                        style={{ minWidth: 44, minHeight: 44 }}
                        onClick={() => setCandado((c) => !c)}
                      >
                        {candado ? <Lock aria-hidden /> : <LockOpen aria-hidden />}
                      </button>
                      <span
                        className="menu-tam__num menu-tam__libre-clase"
                        data-testid="medida-libre-clase"
                        data-cabe={fuera ? "no" : undefined}
                        data-clave={!fuera && claveTxt ? claveTxt : undefined}
                      >
                        {/* Coherente con el bloqueo (Diego, 2026-11-24, orden 11): una
                         * medida que no cabe no «entra» en ningún tamaño. */}
                        {fuera
                          ? "No cabe en esta posición"
                          : claseTxt
                            ? `Entra en ${NOMBRE_TAMANO[claseTxt]} · ${claveTxt || "clave pendiente"}`
                            : rev?.aviso
                              ? rev.aviso
                              : "Escribe ancho y largo"}
                      </span>
                    </div>
                    {lineaTallas && (
                      <p
                        className="menu-tam__num menu-tam__libre-tallas"
                        data-testid="tallas-que-caben"
                      >
                        {lineaTallas}
                      </p>
                    )}
                    {tarjetaDistinta && !fuera && alto != null && ancho != null && (
                      <p
                        className="menu-tam__aviso"
                        role="status"
                        data-testid="escalon-cobrado-distinto"
                      >
                        A {Math.max(alto, ancho)} cm se cobra <b>{NOMBRE_TAMANO[claseTxt!]}</b>, no{" "}
                        {NOMBRE_TAMANO[el.tamano]}: el NT clasifica por la medida (hasta 13 cm
                        Chico, hasta 20 Mediano, más Grande).
                      </p>
                    )}
                    {/* C46 (2026-12-21): la medida escrita NO se toca; se avisa
                     * con opciones y la persona escoge (sustituye el ajuste
                     * automático del 24-nov, «Pediste → Quedó»). */}
                    {propuesta && propuesta.id === fila.id && (
                      <div
                        className="menu-tam__aviso"
                        role="alert"
                        data-testid="medida-no-cabe-opciones"
                      >
                        <p>
                          Escribiste{" "}
                          <b>
                            {medidaCm({
                              ancho: propuesta.pedido.anchoCm,
                              largo: propuesta.pedido.altoCm,
                            })}
                          </b>
                          . {propuesta.razon}
                        </p>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                          <button
                            type="button"
                            className="menu-tam__btn"
                            style={{ minHeight: 44 }}
                            data-testid="medida-opcion-ajustar"
                            onClick={() => {
                              const p = propuesta.propuesta;
                              aplicarMedida(p, true);
                              setEscrito({
                                id: fila.id,
                                alto: String(p.altoCm),
                                ancho: String(p.anchoCm),
                                de: firmaDe(p.anchoCm, p.altoCm),
                              });
                              setPropuesta(null);
                            }}
                          >
                            Ajustar a{" "}
                            {medidaCm({
                              ancho: propuesta.propuesta.anchoCm,
                              largo: propuesta.propuesta.altoCm,
                            })}
                          </button>
                          <button
                            type="button"
                            className="menu-tam__btn"
                            style={{ minHeight: 44 }}
                            data-testid="medida-opcion-posicion"
                            onClick={() => {
                              /* Decisión 21-dic: lleva a «Dónde va» del mismo
                               * estudio (selector de posición) sin tocar la medida. */
                              setPropuesta(null);
                              const donde =
                                document.querySelector<HTMLElement>(
                                  '[data-testid="selector-de-posicion"]',
                                ) ?? listaRef.current;
                              donde?.scrollIntoView({ block: "center", behavior: "smooth" });
                              donde?.querySelector<HTMLElement>("button, [tabindex]")?.focus();
                            }}
                          >
                            Cambiar de posición
                          </button>
                          <button
                            type="button"
                            className="menu-tam__btn"
                            style={{ minHeight: 44 }}
                            data-testid="medida-opcion-dejar"
                            onClick={() => setPropuesta(null)}
                          >
                            Dejarla y revisarla después
                          </button>
                        </div>
                      </div>
                    )}
                    {ajusteAviso && ajusteAviso.id === fila.id && (
                      <p
                        className="menu-tam__aviso"
                        role="status"
                        data-testid="medida-ajustada-al-aro"
                      >
                        {ajusteAviso.texto}
                      </p>
                    )}
                    {fuera && (
                      <p
                        id="medida-libre-error"
                        role="alert"
                        data-testid="medida-libre-error"
                        data-origen={veredicto.origen}
                        className="menu-tam__libre-error"
                      >
                        {veredicto.que} <b>{AVISO_NO_CONTINUA}</b>
                      </p>
                    )}
                    {rev && rev.cabe && rev.tallasSinMedida.length > 0 && (
                      <p className="menu-tam__aviso" data-testid="medida-libre-sin-erp">
                        Sin medida del ERP para esta talla ({rev.tallasSinMedida.join(", ")}): se
                        permite, confírmalo con el taller.
                      </p>
                    )}
                  </div>
                );
              })()}
              {tecnicaProhibida && (
                <p className="menu-tam__libre-error" role="alert" data-testid="tecnica-no-aceptada">
                  {tecnicaProhibida} Cambia la técnica en «Más opciones» o elige otro logotipo.
                </p>
              )}
              {tamanosNoOfrecidos(el.tipo).length > 0 && (
                <p className="menu-tam__aviso">
                  {el.tipo} también existe en <b>{tamanosNoOfrecidos(el.tipo).join(" y ")}</b>, que
                  todavía no se puede componer en la vista previa. Pídelo con tu asesor.
                </p>
              )}
              {varianteAmbigua(el.tipo, tam) &&
                (() => {
                  const todas = articulosDe(el.tipo, tam);
                  const cobrada = claveLogotipo(el.tipo, escalonCobrado(el));
                  const cobrado = todas.find((a) => a.sku === cobrada);
                  const otras = todas.filter((a) => a.sku !== cobrada);
                  return (
                    <details className="menu-tam__aviso menu-tam__aviso--plegado">
                      <summary>
                        {todas.length} artículos distintos · se cobra{" "}
                        <b className="menu-tam__num">{cobrado?.sku ?? (cobrada || "ninguno")}</b>
                      </summary>
                      {el.tipo} {tam} son <b>{todas.length} artículos distintos</b> en la lista de
                      precios. Se está cobrando{" "}
                      <b>
                        {cobrado
                          ? `${cobrado.sku} · ${cobrado.descripcion}`
                          : cobrada || "ningún artículo todavía"}
                      </b>
                      {otras.length > 0 && (
                        <> y no {otras.map((a) => a.descripcion).join(" ni ")}</>
                      )}
                      . Confírmalo con tu asesor antes de cerrar.
                    </details>
                  );
                })()}
            </>
          )}
        </div>
        <div className="menu-tam__inspector-der">
          {/* v47 (Diego, 2-dic: «Tamaño y ajustes mal dimensionado»): la posición
           * y «Cambiar o quitar» pasan a esta columna; la de la izquierda queda
           * entera para el tamaño, que es lo que más se ajusta. */}
          {/* POSICIÓN (Diego, 2026-10-15 noche): se conserva cambiarla y
           * ajustarla; las acciones del arte van en una sola fila compacta. */}
          {/* PLEGADA POR OMISIÓN (Diego, 2026-10-20: «para ahorrar espacio»): la
           * cabeza dice qué logotipo y dónde; las acciones se despliegan. */}
          <details className="menu-tam__plegable" data-testid="plegable-posicion">
            <summary className="menu-tam__cabeza" data-testid="posicion-del-inspector">
              {/* La fila de arriba ya dice qué y dónde (v44 · P6): aquí, la acción. */}
              <span className="menu-tam__etiqueta">Cambiar o quitar</span>
            </summary>
            {accionesDelInspector}
          </details>
          {avisoDelInspector}
          {/* LOS AVISOS DE COSTO NUNCA SE PLIEGAN (v44 · P6): la digitalización
           * (`plegadoDelInspector`) iba dentro de «Nota para el taller»; ahora va
           * a la vista y lo ocasional pasa a «Más opciones». */}
          {plegadoDelInspector}
          <MasOpciones
            testid="mas-opciones-tamano"
            className="menu-tam__mas-opciones"
            resumen={el.modo !== "texto" || !inspectorDeTexto ? el.tipo : null}
          >
            {mismoLogo && (
              <button
                type="button"
                role="switch"
                aria-checked={mismoLogo.activo}
                data-testid="mismo-logo-en-todas"
                className="menu-tam__mismo"
                title="Copia qué va (logotipo o texto). Cada posición conserva su tamaño."
                onClick={mismoLogo.onCambiar}
              >
                Mismo logotipo en todas
                <span aria-hidden className="menu-tam__switch" />
              </button>
            )}
            {el.modo !== "texto" || !inspectorDeTexto ? (
              <>
                <details className="menu-tam__plegable" data-testid="plegable-tecnica">
                  <summary className="menu-tam__cabeza">
                    <span className="menu-tam__etiqueta">Técnica</span>
                    <span className="menu-tam__medida">{el.tipo}</span>
                  </summary>
                  <div className="menu-tam__chips" data-testid="tecnicas-de-la-prenda">
                    {tecnicasDeLaPrenda.map((t) => (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={el.tipo === t}
                        disabled={!edicion.tecnica}
                        title={edicion.motivo ?? undefined}
                        className="menu-tam__chip"
                        onClick={() => onCambiar(fila, { tipo: t })}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </details>
                {tecnicasDeLaPrenda.length < TIPOS_LOGO.length && (
                  <p className="menu-tam__aviso" data-testid="tecnicas-no-aceptadas">
                    Este modelo no acepta{" "}
                    {TIPOS_LOGO.filter((t) => !tecnicasDeLaPrenda.includes(t)).join(", ")} (regla
                    del ERP).
                  </p>
                )}
                <p className="menu-tam__precio" data-testid="precio-de-la-posicion">
                  <span>
                    {pos?.nombre ?? fila.clave} · {el.tipo} {NOMBRE_TAMANO[cobrado].toLowerCase()}
                  </span>
                  <span key={`${el.tipo}:${cobrado}`} className="menu-tam__num menu-tam__monto">
                    {precio.sinPrecio ? "sin precio" : `${precio.texto} por pieza`}
                  </span>
                </p>
              </>
            ) : null}
            <div className="menu-tam__mas-cuerpo">
              {express && (
                <label className="menu-tam__fast">
                  <input type="checkbox" checked={express.activo} onChange={express.onCambiar} />
                  <span>
                    <Zap aria-hidden className="menu-tam__ico" /> Super Fast · {SIN_COSTO_POR_AHORA}
                  </span>
                </label>
              )}
              <label className="menu-tam__nota">
                <span>
                  <PenLine aria-hidden className="menu-tam__ico" /> Nota para el taller
                  {el.nota?.trim() ? " · con nota" : ""}
                </span>
                <textarea
                  value={el.nota ?? ""}
                  onChange={(ev) => onCambiar(fila, { nota: ev.target.value })}
                  rows={2}
                  maxLength={240}
                  placeholder="Ej: 2 cm arriba de la bolsa"
                  data-testid="nota-del-bordado"
                />
                <small className="menu-tam__num">{(el.nota ?? "").length}/240</small>
              </label>
            </div>
          </MasOpciones>
        </div>
      </div>
    </div>
  );
}
