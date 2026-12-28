import { anotarLugarDelCamino, tomarDelLugar } from "@/lib/lugar-del-camino";
import { resaltarControl } from "@/lib/alarmas/ir";
import { esRecargaDeLaPlataforma } from "@/lib/recarga-por-chunk";
import { QueSigue } from "@/components/alertas/QueSigue";
import { useEffect, useState, useSyncExternalStore } from "react";
import { GuardarCambios } from "@/components/GuardarCambios";
import { PasosDelLogo } from "./paso3/PasosDelLogo";
import {
  clavesAMedias,
  detalleDeLoAMedias,
  estadoDeLosPasos,
  hayRecorteAbierto,
  oirRecorteAbierto,
  pasoActualDelLogo,
  pedirPaso,
  preguntaAlSalir,
  type PasoDelLogo,
} from "@/lib/pasos-del-logo";
import { ArrowRight, TriangleAlert } from "lucide-react";
import { AVISO_CORTE_EN_POSICION, tallasConCorteEnConflicto } from "@/lib/manga-del-renglon";
import { bordadosDe, usePedido } from "@/lib/pedido-erp";
import { llevaBordado } from "@/lib/bordado-para-todas";
import { bloqueosDeTextos } from "@/lib/erp/textos-bordados";
import { AVISO_NO_CONTINUA, medidasFueraDelBastidor } from "@/lib/medida-libre";
import { useNivelAtras } from "@/lib/atras";
import { abrirEnDonde, abrirEnGenerar, abrirEnLogotipo } from "@/lib/resolver-alarma";
import { PASOS_DEL_FLUJO, useMarcarPaso, volverComoElNavegador } from "./navegacion";
import { BotonAtras } from "./BotonAtras";
import { Modelado } from "./paso3/Modelado";
import {
  COLOCAR_LOS_QUE_ESPERAN,
  Editor,
  motivoParaRevisar,
  nombreDelBotonGenerar,
  tecnicasQueLaPrendaNoAcepta,
  todoGenerado,
  TiraDeSubpasos,
  type SubpasoDelEstudio,
} from "./paso3/Editor";
import { Celebracion } from "@/components/tela";
import { ProveedorArteEnCurso, useArteEnCursoDelPaso } from "./paso3/arte-en-curso";
import { fotoDe } from "@/lib/fotos";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { PosicionSinLogotipo } from "./paso3/PosicionSinLogotipo";
import { logotipoParaAsignar, posicionesVacias, type PosicionVacia } from "@/lib/posiciones-vacias";
import { bancoDelPedido, huellaDeLogotipo } from "@/lib/banco-de-logotipos";
import { empezoBordado, type Partida } from "@/lib/calculo";
import { PersonalizarPorGrupos } from "./paso3/PersonalizarPorGrupos";
import { PersonalizarPiezas } from "./paso3/PersonalizarPiezas";
import { claveDeEdicion, renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import { PrendaDelEstudio } from "./paso3/PrendaDelEstudio";
import {
  empezarPersonalizacionPropia,
  igualarPersonalizacion,
} from "@/lib/personalizacion/prenda-en-el-estudio";
import {
  INTENCION_DEL_ESTUDIO,
  pedirEnElEstudio,
  tomarIntencionDelEstudio,
  type IntencionDelEstudio,
} from "@/lib/intencion-del-estudio";

/** La prenda de la intención que dejó el carrito, SIN consumirla: la toma el
 *  `Editor` de esa prenda al montarse (se vuelve a dejar tal cual). */
function prendaDeLaIntencion(): string | null {
  const i = tomarIntencionDelEstudio();
  if (!i) return null;
  pedirEnElEstudio(i);
  return i.partidaId;
}

/** Los logotipos distintos ya asignados a una posición en esta prenda. */
const logosAsignados = (p: Partida): number =>
  new Set(
    bordadosDe(p).flatMap((e) =>
      e.modo === "imagen" && e.logo && !e.sinPosicion ? [huellaDeLogotipo(e)] : [],
    ),
  ).size;

/** Textos puestos en la prenda (defecto 9 del recorrido 23-nov): una posición
 *  con texto escrito cuenta una vez aunque viva en varias tallas. */
const textosAsignados = (p: Partida): number =>
  new Set(
    p.renglones.flatMap((r) =>
      Object.entries(r.elecciones).flatMap(([pos, e]) =>
        e && e.modo === "texto" && !e.sinPosicion && e.texto.texto.trim() !== "" ? [pos] : [],
      ),
    ),
  ).size;

/** «1 logotipo · 2 textos», «Sin logotipo», «1 texto». */
const resumenDeBordados = (logos: number, textos: number): string => {
  const partes = [
    ...(logos > 0 ? [`${logos} logotipo${logos === 1 ? "" : "s"}`] : []),
    ...(textos > 0 ? [`${textos} texto${textos === 1 ? "" : "s"}`] : []),
  ];
  return partes.length === 0 ? "Sin logotipo" : partes.join(" · ");
};

/* Estructura: todas las opciones a la izquierda, la prenda grande a la
 * derecha. El bordado se elige TALLA POR TALLA: las 5 M pueden llevar IMSS,
 * PEMEX y TELCEL, y las 8 XL del mismo modelo Alpura, CFE y Telmex. */

export function Paso3Bordado({
  onContinuar,
  onAtras,
  partidaInicial,
  enRevision = false,
}: {
  onContinuar: () => void;
  onAtras: () => void;
  /** Se regresa del cierre con «atrás»: abre en 4.4 «Revisar y confirmar», el
   *  último paso antes del resumen (Diego, 2026-10-18), si ya hay bordado. */
  enRevision?: boolean;
  /** La prenda con la que se entra, cuando se llega desde el carrito o el
   *  cierre a bordar una prenda concreta. */
  partidaInicial?: string | undefined;
}) {
  const {
    partidas,
    opciones,
    marcarGenerado,
    setEleccion,
    quitarPosicion,
    actualizarPartida,
    setFirma,
    guardarAhora,
    clavesDeEstudio,
    setBorradorDeEstudio,
  } = usePedido();
  /* Posiciones marcadas sin logotipo que se preguntan antes de generar
   * (Diego, 2026-10-24; `paso3/PosicionSinLogotipo.tsx`). */
  const [porPreguntar, setPorPreguntar] = useState<PosicionVacia[]>([]);
  /* LA PRENDA QUE SE VE (v39, 6-B): la que se mandó a bordar desde el carrito o
   * el cierre; si no, la PRIMERA que el cliente marcó con bordado; si no hay
   * ninguna marcada, la primera del pedido. Ya no se pregunta «¿en cuál vas a
   * bordar?»: qué prendas llevan bordado se decide al cerrar, con el pedido
   * completo a la vista, y ahí el mismo logotipo pasa a las demás marcadas. */
  /* SE PUEDE CAMBIAR DE PRENDA SIN SALIR (Diego, 2026-10-23): la tira de
   * prendas de arriba del estudio cambia ésta; lo de las demás vive en el
   * pedido y no se pierde. */
  const [activa, setActiva] = useState(
    () =>
      /* «Tamaño e hilos» del carrito (2026-12-14): manda la prenda del recado. */
      (() => {
        const id = prendaDeLaIntencion();
        return id && partidas.some((p) => p.id === id) ? id : null;
      })() ??
      /* Tras una RECARGA (C38, 2026-12-21): la prenda que se estaba
       * personalizando, si sigue en el pedido (`lugar-del-camino.ts`). */
      (() => {
        const id = tomarDelLugar("partidaId");
        return id && partidas.some((p) => p.id === id) ? id : null;
      })() ??
      (partidaInicial && partidas.some((p) => p.id === partidaInicial) ? partidaInicial : null) ??
      partidas.find(llevaBordado)?.id ??
      partidas[0]?.id ??
      "",
  );
  const [vista, setVista] = useState<"editor" | "modelado">(() => {
    const p = partidas.find((x) => x.id === activa) ?? partidas[0];
    const revisar = enRevision && opciones.incluirLogo && p && bordadosDe(p).length > 0;
    /* Y de 4.4 se regresa al TAMAÑO, no a la recepción del logotipo: el mismo
     * camino de un solo uso que usa la alarma (`abrirEnGenerar`). Sólo al
     * volver del cierre: «Personalizar logotipo» del carrito sigue abriendo en 4.1. */
    if (revisar) abrirEnGenerar(p.id);
    return revisar ? "modelado" : "editor";
  });
  /* En qué sub-paso del estudio va: GENERAR solo sale en «Tamaño en la prenda». */
  const [subpaso, setSubpaso] = useState<SubpasoDelEstudio>("logotipo");
  const { reportar: reportarArte, arteEnCurso, enHilos } = useArteEnCursoDelPaso();
  /* El lugar dentro del camino se anota para que una recarga retome aquí. */
  useEffect(() => {
    if (activa) anotarLugarDelCamino({ partidaId: activa, subpaso: enHilos ? "hilos" : subpaso });
  }, [activa, subpaso, enHilos]);
  const partida = partidas.find((p) => p.id === activa) ?? partidas[0];
  /* LA PRENDA QUE SE PREVISUALIZA (Diego, 2026-10-28): la tira ofrece TODAS
   * las prendas del carrito, no sólo las que ya llevan bordado, y la talla de
   * la que se ve. Los puntos verdes salen de ESA prenda en ESA talla
   * (`Editor`: `posicionesDeLaPrenda(sku)` y `useMapaDelErp(sku, …, talla)`:
   * SKU → clase/familia + IdTipoPrenda → vistas → posiciones por talla). */
  const prendasDelPedido = partidas.filter(
    (p) => p.id === partida?.id || p.renglones.some((r) => r.cantidad > 0),
  );
  const [skuVisto, setSkuVisto] = useState<string | undefined>(undefined);
  /* CAMBIAR DE PRENDA REINICIA SU ASIGNACIÓN (Diego, 2026-10-28): los
   * logotipos subidos se quedan en la bandeja y la prenda a la que se llega
   * empieza sin posiciones. Si ya llevaba logotipos puestos, se pregunta:
   * reiniciar o conservar (nada se borra en silencio). */
  const [porCambiar, setPorCambiar] = useState<Partida | null>(null);
  /* SIN PRENDAS NO HAY ESTUDIO (2026-12-04): si se eliminó la última prenda
   * del pedido, no se deja la pantalla en blanco. C44 (2026-12-21): ya no se
   * regresa sola; queda el estado vacío con «Volver al catálogo». */
  const sinPrendas = partidas.length === 0;
  function reiniciarAsignacion(p: Partida) {
    /* Un logotipo que también vive en otra prenda sigue en el banco: aquí sólo
     * se suelta. El que sólo vive aquí se estaciona «sin posición» para que no
     * se pierda (el banco es la unión de las elecciones, banco-de-logotipos.ts). */
    const enOtras = new Set(
      bancoDelPedido(partidas.filter((x) => x.id !== p.id)).map((x) => x.huella),
    );
    for (const r of p.renglones) {
      if (r.cantidad <= 0) continue;
      const estacionados = new Set([
        ...enOtras,
        ...Object.values(r.elecciones).flatMap((e) =>
          e?.sinPosicion && e.modo === "imagen" && e.logo ? [huellaDeLogotipo(e)] : [],
        ),
      ]);
      for (const [clave, e] of Object.entries(r.elecciones)) {
        if (!e || e.modo !== "imagen" || !e.logo || e.sinPosicion) continue;
        const h = huellaDeLogotipo(e);
        /* Uno por logotipo se queda en la bandeja; las demás posiciones del
         * mismo logotipo se liberan. */
        if (estacionados.has(h)) quitarPosicion(p.id, r.sku, clave, true);
        else {
          estacionados.add(h);
          setEleccion(p.id, r.sku, clave, { sinPosicion: true }, true);
        }
      }
    }
  }
  function irAPrenda(p: Partida, reiniciar: boolean) {
    if (reiniciar) reiniciarAsignacion(p);
    setPorCambiar(null);
    setSkuVisto(undefined);
    /* Desde el estudio, la otra prenda abre en el estudio, no en 4.1. */
    if (subpaso !== "logotipo") abrirEnDonde(p.id);
    setActiva(p.id);
  }
  /* LA PERSONALIZACIÓN DE LA PRENDA SE DECIDE AQUÍ (Diego, 2026-12-14): «igual
   * que la N» o «la suya», sin llegar a la hoja del pedido. El cálculo es de
   * `prenda-en-el-estudio.ts`; aquí se escribe lo que cambió, se tira la firma
   * (lo firmado ya no es lo que se va a bordar) y el estudio se vuelve a abrir
   * sobre la prenda tal como quedó. */
  const [vuelta, setVuelta] = useState(0);
  function escribirPersonalizacion(nuevas: readonly Partida[], id: string) {
    let cambio = false;
    for (const n of nuevas) {
      if (n === partidas.find((p) => p.id === n.id)) continue;
      cambio = true;
      actualizarPartida(n.id, {
        renglones: n.renglones,
        llevaBordado: n.llevaBordado,
        aplicada: n.aplicada,
        noAplicado: n.noAplicado,
      } as unknown as Partial<Partida>);
    }
    if (!cambio) return;
    setFirma(null);
    setSkuVisto(undefined);
    abrirEnDonde(id);
    setVuelta((v) => v + 1);
  }
  /* El recado del carrito llega con el estudio YA abierto (la hoja del carrito
   * se abre encima): se enfoca esa prenda y el `Editor` se vuelve a montar para
   * tomarlo. */
  useEffect(() => {
    const alPedir = (ev: Event) => {
      const i = (ev as CustomEvent<IntencionDelEstudio>).detail;
      if (!i) return;
      setVista("editor");
      setSkuVisto(undefined);
      setActiva(i.partidaId);
      setVuelta((v) => v + 1);
    };
    window.addEventListener(INTENCION_DEL_ESTUDIO, alPedir);
    return () => window.removeEventListener(INTENCION_DEL_ESTUDIO, alPedir);
  }, []);

  /* Del modelado se vuelve al editor, no al momento anterior: el modelado es
   * un paso de esta pantalla, no una pantalla aparte. */
  /* DE «REVISAR Y CONFIRMAR» SE REGRESA AL ESTUDIO, NO AL LOGOTIPO (Diego,
   * 2026-10-23). El editor se vuelve a montar al salir del modelado y abría en
   * 4.1: el atrás saltaba un sub-paso de más. Se abre en el tamaño con el mismo
   * camino de un solo uso que el regreso desde el cierre (`abrirEnGenerar`). */
  function alEstudio() {
    if (partida && bordadosDe(partida).length > 0) abrirEnGenerar(partida.id);
    setVista("editor");
  }
  useNivelAtras({
    profundidad: 2,
    puede: () => vista === "modelado",
    volver: alEstudio,
  });
  /* El encabezado dice en qué sub-paso va (4.1–4.4); se lee por nombre, así
   * que reordenar los sub-pasos del estudio no cambia esta tabla. */
  const pasoVisible = !opciones.incluirLogo
    ? "4"
    : vista === "modelado"
      ? "4.3"
      : /* Dónde va + Tamaño = 4.2 Estudio de bordado (Diego, 2026-10-20). */
        { logotipo: "4.1", donde: "4.2", tamano: "4.2" }[subpaso];
  useMarcarPaso(pasoVisible);

  /* ALARMA AL SALIR DEL ESTUDIO (Diego, 2026-10-23). Los sub-pasos se
   * retroceden solos (4.3 → 4.2 → 4.1, niveles 2–4); cuando ya no queda
   * sub-paso, el siguiente atrás SALE del estudio y lo que no viaja en el
   * pedido —el arte a medio trabajar, la personalización avanzada— se pierde.
   * Este nivel (1.5) contesta antes que el de los bloques de Armar (1): en vez
   * de salir, pregunta. La flecha, el «Atrás» y el atrás del navegador pasan
   * todos por aquí (`src/lib/atras.tsx`). Con el bordado apagado no hay nada
   * que perder y no se pregunta. */
  const [saliendo, setSaliendo] = useState(false);
  useNivelAtras({
    profundidad: 1.5,
    puede: () => opciones.incluirLogo,
    volver: () => setSaliendo(true),
  });
  /* Recargar o cerrar la pestaña: el navegador pone su propia caja (no deja
   * texto propio); es la única forma de frenar esa salida. */
  useEffect(() => {
    if (!opciones.incluirLogo) return;
    const frenar = (ev: BeforeUnloadEvent) => {
      /* La recarga por versión nueva ya guardó el borrador: sin caja. */
      if (esRecargaDeLaPlataforma()) return;
      ev.preventDefault();
      ev.returnValue = "";
    };
    window.addEventListener("beforeunload", frenar);
    return () => window.removeEventListener("beforeunload", frenar);
  }, [opciones.incluirLogo]);
  /* DOS PREGUNTAS, SEGÚN LO QUE SE PUEDE PERDER (integración del 2026-12-21).
   * Sin nada a medias, la de siempre (definida el 2026-10-23): se pregunta
   * SIEMPRE al salir del estudio y no se cambió. Con un recorte sin aplicar o
   * una medida sin confirmar, la del comentario 16 de sucursal:
   * Guardar / Descartar / Seguir aquí. Mismos testids en las dos. */
  const hayAlgoAMedias = saliendo && preguntaAlSalir(clavesDeEstudio());
  const alarmaDeSalida = !saliendo ? null : hayAlgoAMedias ? (
    <ConfirmarAccion
      titulo="Tienes cambios sin guardar"
      detalle={`Estás en «${PASOS_DEL_FLUJO[pasoVisible] ?? "Personalizar logotipo"}». ${detalleDeLoAMedias(clavesDeEstudio())}`}
      seguro="Seguir aquí"
      destruir="Descartar"
      testId="alarma-salir-del-estudio"
      seguroTestId="alarma-salir-seguir"
      destruirTestId="alarma-salir-confirmar"
      alterna={{
        texto: "Guardar",
        testId: "alarma-salir-guardar",
        onClick: () => {
          setSaliendo(false);
          /* Lo a medias ya vive en el borrador: se escribe YA y se sale. */
          void guardarAhora().then(onAtras);
        },
      }}
      onCancelar={() => setSaliendo(false)}
      onConfirmar={() => {
        setSaliendo(false);
        for (const c of clavesAMedias(clavesDeEstudio())) setBorradorDeEstudio(c, undefined);
        onAtras();
      }}
    />
  ) : (
    <ConfirmarAccion
      titulo="¿Seguro que quieres salir del estudio?"
      detalle={`Estás en «${PASOS_DEL_FLUJO[pasoVisible] ?? "Personalizar logotipo"}». Si sales o regresas, se pierde lo que personalizaste en esta prenda.`}
      seguro="Seguir en el estudio"
      destruir="Salir del estudio"
      testId="alarma-salir-del-estudio"
      seguroTestId="alarma-salir-seguir"
      destruirTestId="alarma-salir-confirmar"
      onCancelar={() => setSaliendo(false)}
      onConfirmar={() => {
        setSaliendo(false);
        onAtras();
      }}
    />
  );

  /* Un bordado en la manga que se va a recortar: se avisa UNA vez junto a
   * «Generar». Avisa, no bloquea: el ERP tampoco (`EditorPedido.cs:2112-2130`). */
  const [generados, setGenerados] = useState(0);
  const enCorte = tallasConCorteEnConflicto(partidas);
  const conBordado = partidas.filter((p) => bordadosDe(p).length > 0);
  const listos = conBordado.length > 0 && bordadosDe(partida ?? partidas[0]!).length > 0;
  /* AVISO CONGRUENTE (2026-11-14): con un logotipo ya subido o un texto ya
   * escrito que todavía no tiene lugar en la prenda, el pie no pide «elige un
   * logotipo»: pide lo que de verdad falta, la posición. */
  const conAlgoSinLugar = (partida ?? partidas[0])?.renglones.some((r) =>
    Object.values(r.elecciones).some((e) => !!e && (!!e.logo || !!e.texto.texto.trim())),
  );
  /* Un texto que el NT rechazaría no se genera (reglas del ERP, textos-bordados.ts). */
  const bloqueosTexto = partida
    ? [
        ...new Set([
          ...bloqueosDeTextos(bordadosDe(partida)),
          /* Lo que `revisarTextoBordado` encontró con la medida viva (TextoCompleto). */
          ...bordadosDe(partida).flatMap((e) =>
            e.modo === "texto" ? (e.texto.fallosDelErp ?? []) : [],
          ),
        ]),
      ]
    : [];
  /* v46 · hallazgo 7: el bloqueo de letra/color del NT (R9, UscPedidosEdit.cs:
   * 1868-1888) sigue igual; sólo se dice en lenguaje de mostrador y lleva al
   * control: «Falta el color de hilo de "CHEF MARIO" · Elegir hilo». */
  const faltaEnTexto = partida ? loQueFaltaEnTexto(bordadosDe(partida)) : null;
  /* Medida libre fuera del bastidor (Diego, 2026-10-15; `lib/medida-libre.ts`).
   * Desde el 2026-11-24 (Diego, orden 11) vuelve a apagar «Generar» con la razón. */
  const fueraDelBastidor = partida ? medidasFueraDelBastidor([partida]) : [];
  /* v44 · P7: un detalle REAL de la prenda que impide bordar ahí (la zona de
   * avisos del estudio dice cuál y ofrece alternativas). */
  const impidePrenda = partida
    ? [
        ...bordadosDe(partida).flatMap((e) => (e.avisoQueImpide ? [e.avisoQueImpide] : [])),
        /* Prueba 6 · BOR-01 (2026-12-04): técnica que el modelo no acepta
         * (`spu_ValTipoLogoXTipoPrenda`); el menú de tamaño dice cuál. */
        ...tecnicasQueLaPrendaNoAcepta(partida),
      ]
    : [];
  /* GENERAR VIVE EN TODO EL ESTUDIO (2026-10-20): en «Posición» y en «Tamaño y
   * ajustes». Un logotipo que todavía espera su posición no se genera: el
   * cierre ya lo bloquea (`logo-sin-posicion.ts`) y aquí se apaga antes. */
  const enEstudio = subpaso !== "logotipo";
  /* LA BARRA DE PASOS DEL LOGOTIPO NUEVO (C16, P16-R7): a la vista mientras se
   * trabaja un arte del cliente (o todavía no hay ningún logotipo). Con sólo
   * logotipos del catálogo no hay camino de logo nuevo que enseñar. */
  const recortando = useSyncExternalStore(oirRecorteAbierto, hayRecorteAbierto, () => false);
  const bordadosDeLaPrenda = partida ? bordadosDe(partida) : [];
  /* El logotipo nuevo vive SIN posición mientras pasa por Subir · Tu logo ·
   * Hilos (`sinPosicion`), y `bordadosDe` sólo cuenta los ya colocados: con
   * él la barra lo daba por no subido y apagaba todos los pasos. La barra
   * mira lo EMPEZADO, tenga o no posición (`empezoBordado`). */
  const empezadosDeLaPrenda = partida
    ? renglonesPorGrupo(partida.renglones).flatMap((r) =>
        Object.values(r.elecciones).filter(empezoBordado),
      )
    : [];
  const artesDelCliente = empezadosDeLaPrenda.filter((e) => !!e.arteDelCliente);
  const hayArteDelCliente = artesDelCliente.length > 0;
  const barraDelLogo =
    vista === "editor" && (hayArteDelCliente || !bordadosDeLaPrenda.some((e) => !!e.logo));
  const pasosDelLogo = estadoDeLosPasos(
    pasoActualDelLogo({ subpaso, vista, enHilos, recortando, hayArte: hayArteDelCliente }),
    {
      arte: hayArteDelCliente,
      recorte: artesDelCliente.some((e) => !!e.arte?.recorteDelUsuario),
      nombre: artesDelCliente.some((e) => !!e.descripcion?.trim()),
      hilos: artesDelCliente.some((e) => !!e.mapaHilos),
      colocado: artesDelCliente.some((e) => !e.sinPosicion),
      generado: hayArteDelCliente && !!partida && todoGenerado(partida),
    },
  );
  function irAlPasoDelLogo(paso: PasoDelLogo) {
    if (!partida) return;
    if (paso === "subir" || paso === "tu-logo" || paso === "hilos") {
      /* Viven en «Logotipo»: si el estudio va más adelante, se abre ahí y el
       * estudio que atiende el paso lo recibe al montarse. */
      if (subpaso !== "logotipo") {
        abrirEnLogotipo(partida.id);
        setVuelta((v) => v + 1);
      }
      pedirPaso(paso);
      return;
    }
    if (paso === "listo" && todoGenerado(partida)) return setVista("modelado");
    /* «Listo» sin generar lleva a donde está «Generar»: no lo presiona. */
    if (paso === "listo") abrirEnGenerar(partida.id);
    else if (subpaso !== "logotipo") return;
    else abrirEnDonde(partida.id);
    setVuelta((v) => v + 1);
  }
  /* «ELIGE AL MENOS UN LOGOTIPO…» SÓLO CUANDO DE VERDAD NO HAY NADA (auditoría
   * 2026-11-14): con un arte en curso (arreglo, «¿Así está bien?», hilos) o un
   * logotipo/texto ya en la prenda, la ayuda contradecía la pantalla. Con algo
   * sin lugar pide la posición; con un arte en curso no pide nada. */
  /* Con un arte en curso (recepción, arreglo, hilos) no se pide nada: la
   * pantalla de enfrente ya dice qué sigue (revisor del cierre, 2026-11-14). */
  const ayudaVacia: false | "lugar" | "nada" =
    listos || arteEnCurso || enHilos ? false : conAlgoSinLugar ? "lugar" : "nada";
  const barraConAlgo = enCorte.length > 0 || (listos && enEstudio) || ayudaVacia === "lugar";
  const esperandoPosicion = partida
    ? partida.renglones.some((r) => Object.values(r.elecciones).some((e) => e?.sinPosicion))
    : false;

  if (sinPrendas)
    return (
      <section
        data-testid="estudio-sin-prendas"
        className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-10 text-center"
      >
        <p className="text-lg font-semibold text-foreground">Ya no quedan prendas en el pedido.</p>
        <button
          type="button"
          data-testid="volver-al-catalogo"
          className="tela-boton-hilo min-h-11"
          onClick={() => volverComoElNavegador(onAtras)}
        >
          Volver al catálogo
        </button>
      </section>
    );
  if (!partida) return null;
  const tallasVivas = partida.renglones.filter((r) => r.cantidad > 0);

  function generar() {
    /* Un logotipo que espera posición se queda en la bandeja: no se coloca
     * solo (Diego, 2026-10-26, «subir no es asignar»); no se genera y el
     * cierre lo bloquea hasta que se asigne o se quite (`logo-sin-posicion.ts`). */
    // El toque de generar se queda (es uno de los 6 intocables),
    // pero ya no finge una espera: la vista bordada se arma al
    // instante con lo que ya esta en pantalla.
    marcarGenerado();
    setGenerados((g) => g + 1);
    setVista("modelado");
    /* El que hace scroll es el momento del armazón, no la
     * ventana (html va con overflow hidden). */
    document.querySelector(".armazon__momento")?.scrollTo({ top: 0 });
  }
  /** Contesta la posición en turno y pasa a la siguiente; al terminar, genera. */
  function contestar(asignar: boolean) {
    const [v, ...resto] = porPreguntar;
    if (!v || !partida) return;
    const fuente = asignar ? logotipoParaAsignar(partida, v.sku) : null;
    if (fuente) {
      const actual = partida.renglones.find((r) => r.sku === v.sku)?.elecciones[v.clave];
      setEleccion(partida.id, v.sku, v.clave, {
        ...fuente,
        tamano: actual?.tamano ?? fuente.tamano,
        sinPosicion: undefined,
      });
    } else quitarPosicion(partida.id, v.sku, v.clave, true);
    setPorPreguntar(resto);
    if (resto.length === 0) generar();
  }

  /* Del modelado se pasa DIRECTO al cierre. Antes había una pantalla más
   * —"Revisa tu bordado"— que repetía el desglose y pedía firma, y después el
   * paso 4 volvía a pedir leer y confirmar: dos lecturas del mismo pedido y
   * dos toques finales. Ahora el desglose, la entrega, la firma y el confirmar
   * viven juntos en una sola pantalla. La cadena de aprobación no se comprime:
   * los seis toques siguen ahí, solo que sin una pantalla de tránsito. */
  /* GENERAR ES EL MOMENTO GRANDE (rediseño): la prenda se revela bordada y
   * estallan puntadas. La celebración va por portal, así que sobrevive al
   * cambio de vista; con movimiento reducido solo se anuncia. */
  const festejo = (
    <Celebracion disparo={generados || null} motivo="logotipo" mensaje="Tu bordado está listo" />
  );
  if (vista === "modelado") {
    return (
      <>
        {festejo}
        {alarmaDeSalida}
        <div className="mx-auto w-full max-w-5xl">
          <TiraDeSubpasos
            actual="revisar"
            onIr={(id) => {
              if (id === "estudio") return alEstudio();
              /* «1 Logotipo»: el estudio vuelve a abrir en 4.1 con lo puesto. */
              abrirEnGenerar(null);
              abrirEnLogotipo(partida.id);
              setVista("editor");
            }}
          />
        </div>
        <Modelado onVolver={alEstudio} onContinuar={onContinuar} />
      </>
    );
  }

  return (
    <div className="estudio-editor-y-acciones mx-auto w-full max-w-6xl">
      {/* TIPOGRAFÍA DE MARCA EN EL TÍTULO: font-marca es Playfair Display, el
       * mismo token --font-family-display leído en vivo de unitam.com. El
       * contraste con el Geist de todo lo demás es la señal de "esto es un
       * título", sin depender solo del tamaño. El texto de apoyo que había
       * aquí ("sigue los cuatro puntos...") se quita: los números 1,2,3,4 de
       * abajo, ahora grandes, ya dicen por sí solos que hay una secuencia. */}
      {/* El encabezado se vuelve un renglón chico: la pregunta grande es la
       * del paso abierto, no el nombre de la pantalla. */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        {/* Auditoría UX #9: repetía «¿Dónde va el bordado?». Queda solo para
         * lectores de pantalla (y como ancla de las pruebas). */}
        <h2 className="sr-only">Personalizar logotipo</h2>
        <div className="flex flex-wrap items-center gap-2">
          {/* SIN SELECTOR DE PRENDA NI DE TALLA (Diego, 2026-12-02): cambiar de
           * prenda se hace desde el carrito («Personalizar logotipo» de esa
           * prenda). */}
          {/* «ESTE PEDIDO LLEVA BORDADO» SE QUITÓ DE AQUÍ (Diego, 2026-12-02). Si
           * el pedido lleva bordado se decide en el carrito; esta pantalla ya
           * sólo pregunta lo que falta del bordado. */}
          {alarmaDeSalida}
          {porPreguntar[0] && (
            <PosicionSinLogotipo
              partida={partida}
              vacia={porPreguntar[0]}
              hayLogotipo={Boolean(logotipoParaAsignar(partida, porPreguntar[0].sku))}
              onSi={() => contestar(true)}
              onNo={() => contestar(false)}
            />
          )}
        </div>
      </header>

      {!opciones.incluirLogo ? (
        <>
          {/* Sólo se ve si se apaga el bordado AQUÍ: desde prendas, un pedido
           * sin bordado ya pasa directo al cierre (Armar, regla 4 de FLUJO). */}
          <div className="mt-6 flex flex-wrap gap-3">
            <BotonAtras onClick={() => volverComoElNavegador(onAtras)} />
            <button type="button" onClick={onContinuar} className="tela-boton-hilo flex-1">
              Revisar y cerrar
              <ArrowRight className="flecha size-5" strokeWidth={2.5} />
            </button>
          </div>
        </>
      ) : (
        <>
          {/* LA TIRA DE PARTIDAS SE FUE AL PASO 1 DEL EDITOR. Vivía aquí
           * arriba, en chips de 7 px de foto, fuera de la secuencia y sin
           * número: se leía como un filtro, no como la primera pregunta. Ahora
           * "¿qué prendas van a llevar bordado?" es el paso 1, con la foto del
           * tamaño que merece una prenda que hay que reconocer. */}
          {/* LA TIRA DE PRENDAS DEL ESTUDIO (Diego, 2026-10-23: «¿cómo sería más
           * fácil editar otra prenda con logotipos diferentes?»). Todas las
           * prendas que llevan bordado, con miniatura, nombre corto y cuántos
           * logotipos lleva cada una. Tocar una cambia la prenda que se edita;
           * la bandeja de logotipos es la misma para todas. */}
          {/* LA TIRA DE PRENDAS DEL ESTUDIO (Diego, 2026-10-23; 2026-10-28: todas las
           * del carrito, con la talla que se previsualiza). Tocar otra la
           * previsualiza; la bandeja de logotipos es la misma para todas. */}
          {/* SÓLO DENTRO DEL ESTUDIO DE BORDADO (Diego, 2026-10-28): en 4.1
           * Logotipo no se enseña. */}
          {/* «Poner en las otras N prendas» SE QUITÓ (Diego, 2026-12-02). El mismo
           * copiado sigue en el interruptor «Aplicar logotipo a todas las
           * familias» de la revisión. */}
          {porCambiar && (
            <ConfirmarAccion
              titulo={`¿Reiniciar la asignación de ${porCambiar.descripcion || porCambiar.modelo}? Lleva ${logosAsignados(porCambiar)} ${logosAsignados(porCambiar) === 1 ? "logotipo puesto" : "logotipos puestos"}.`}
              detalle="Al reiniciar, sus logotipos regresan a la bandeja «Sin posición» y los puntos verdes de esa prenda quedan libres. «Conservar lo asignado» la abre tal como estaba."
              seguro="Conservar lo asignado"
              destruir="Reiniciar asignación"
              testId="reiniciar-asignacion"
              seguroTestId="reiniciar-asignacion-conservar"
              destruirTestId="reiniciar-asignacion-confirmar"
              onCancelar={() => irAPrenda(porCambiar, false)}
              onConfirmar={() => irAPrenda(porCambiar, true)}
            />
          )}
          {/* «PRENDA: … ▾» Y «LLEVA: … ▾» (Diego, 2026-12-14): qué prenda se ve
           * en la previa y a qué personalización pertenece, decidido aquí. Vive
           * sólo dentro del estudio (DEFINIDO 2026-10-28), no en «1 Logotipo»,
           * y nunca con un arte a medio recibir. Cambiar de prenda CONSERVA lo
           * suyo; empezar de cero es «Su propia personalización». */}
          {/* 2026-12-28 (comentarios 5, 6, 11 y «quitar Personalizar por grupos»
           * de Diego): «Prenda / Lleva» y los grupos ya no están en la barra del
           * estudio; viven dentro de la hoja «Personalizar piezas», junto a la
           * tabla de piezas (logotipo y 3 renglones por pieza). */}
          <div className="relative z-30 flex flex-wrap items-start gap-x-2">
            <PersonalizarPiezas
              partida={partida}
              partidas={partidas}
              cabecera={
                <>
                  {enEstudio && !arteEnCurso && !enHilos && (
                    <div>
                      <PrendaDelEstudio
                        partidas={prendasDelPedido}
                        activa={partida}
                        onPrenda={(p) => irAPrenda(p, false)}
                        onIgualar={(origenId) =>
                          escribirPersonalizacion(
                            igualarPersonalizacion(partidas, partida.id, origenId),
                            partida.id,
                          )
                        }
                        onPropia={() =>
                          escribirPersonalizacion(
                            empezarPersonalizacionPropia(partidas, partida.id),
                            partida.id,
                          )
                        }
                      />
                    </div>
                  )}
                  <PersonalizarPorGrupos partida={partida} onVerTalla={setSkuVisto} />
                </>
              }
            />
          </div>
          {barraDelLogo && (
            <PasosDelLogo
              pasos={pasosDelLogo}
              onIr={irAlPasoDelLogo}
              onContinuar={async (siguiente) => {
                await guardarAhora();
                irAlPasoDelLogo(siguiente);
              }}
            />
          )}
          <ProveedorArteEnCurso value={reportarArte}>
            <Editor
              key={`${partida.id}${claveDeEdicion(partida)}#${vuelta}`}
              partida={partida}
              onSubpaso={setSubpaso}
              skuVisto={skuVisto}
              onSkuVisto={setSkuVisto}
              /* «3 Revisar y confirmar» de la tira. Generar es opcional
               * (2026-11-14): si falta, este toque hace lo mismo que «Generar mi
               * bordado personalizado» (pregunta por las posiciones vacías igual). */
              onRevisar={() => {
                if (motivoParaRevisar(partida)) return;
                if (todoGenerado(partida)) return setVista("modelado");
                const vacias = posicionesVacias(partida);
                if (vacias.length > 0) return setPorPreguntar(vacias);
                generar();
              }}
            />
          </ProveedorArteEnCurso>

          {/* LA ACCIÓN VIVE PEGADA AL PIE del momento: con «Más opciones» abierto
           * o el índice de logos desplegado, «Atrás» y «Generar» siguen a la
           * vista sin que la colaboradora tenga que buscarlos. */}
          {/* UN SOLO REGRESO EN EL ESTUDIO DE HILOS (auditoría 2026-11-14): ahí
           * manda su «Volver» (a «¿Así está bien?»); el «Atrás» de esta barra
           * salía del bordado entero. Si la barra se queda sin nada que decir
           * (sin «Generar», sin avisos), no se pinta. */}
          {/* «GUARDAR CAMBIOS» EN CADA PARTE DEL CAMINO (C16, 2026-12-21): la
           * barra ya siempre tiene algo que decir —cómo va el guardado—, así
           * que también se pinta en los hilos. */}
          {opciones.incluirLogo && (
            <div className="estudio-acciones mt-4">
              {enCorte.length > 0 && (
                <p
                  role="alert"
                  data-testid="aviso-corte-de-manga"
                  className="mb-3 flex items-start gap-2 rounded-xl border border-dashed border-[var(--tela-aviso)] bg-warning/10 px-3 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    {AVISO_CORTE_EN_POSICION} (
                    {enCorte.map((x) => `${x.modelo} talla ${x.talla}`).join(", ")})
                  </span>
                </p>
              )}
              {/* UNA SOLA BARRA ABAJO (DEFINIDO 2026-12-01 noche): «Atrás» a la
               * izquierda, la ayuda en medio y el ÚNICO botón principal del paso a
               * la derecha. En «Logotipo» ese botón («Siguiente: dónde va») lo
               * pinta el Editor DENTRO de esta ranura (portal); en el estudio es
               * «Generar». Ya no hay bandeja «Siguiente» aparte. */}
              <div className="estudio-acciones__fila">
                {!enHilos && <BotonAtras onClick={() => volverComoElNavegador(onAtras)} />}
                <GuardarCambios />
                <div className="estudio-acciones__medio">
                  {/* «Qué sigue» en la barra: sólo en pantallas bajas (laptop de
                   * Diego, 1536×730), donde arriba le quitaba ~50 px a la prenda
                   * (v46, 2-dic). El CSS decide cuál de las dos se ve. */}
                  {enEstudio && <QueSigue enBarra className="justify-center" />}
                  {listos && enEstudio && bloqueosTexto.length > 0 && (
                    <p
                      role="status"
                      data-testid="texto-bloquea-generar"
                      className="estudio-acciones__ayuda mt-2 text-center text-xs font-semibold text-destructive"
                    >
                      {faltaEnTexto ? (
                        <>
                          Falta {faltaEnTexto.que === "hilo" ? "el color de hilo" : "la letra"} de «
                          {faltaEnTexto.texto}»{" "}
                          <button
                            type="button"
                            data-testid="texto-ir-a-lo-que-falta"
                            onClick={() => irALoQueFaltaEnTexto(faltaEnTexto.renglon)}
                            className="press ml-1 inline-flex min-h-11 items-center rounded-full border border-destructive px-3 font-bold underline-offset-2"
                          >
                            {faltaEnTexto.que === "hilo" ? "Elegir hilo" : "Elegir letra"}
                          </button>
                        </>
                      ) : (
                        <>
                          Antes de generar, corrige el texto: {bloqueosTexto[0]}
                          {bloqueosTexto.length > 1 ? ` (y ${bloqueosTexto.length - 1} más)` : ""}
                        </>
                      )}
                    </p>
                  )}
                  {listos && enEstudio && fueraDelBastidor.length > 0 && (
                    <p
                      role="alert"
                      data-testid="medida-avisa-generar"
                      className="estudio-acciones__ayuda mt-2 text-center text-xs font-semibold text-destructive"
                    >
                      {fueraDelBastidor[0]!.que} {AVISO_NO_CONTINUA}
                    </p>
                  )}
                  {ayudaVacia && (
                    <p
                      role="status"
                      data-testid="ayuda-elige-algo"
                      className="estudio-acciones__ayuda estudio-acciones__ayuda--vacio mt-2 text-center text-xs font-semibold text-muted-foreground"
                    >
                      {ayudaVacia === "lugar"
                        ? subpaso === "logotipo"
                          ? /* La pastilla ya dice el lugar: falta tocar «Siguiente». */
                            "Toca «Siguiente: dónde va» para continuar."
                          : "Elige en qué lugar de la prenda va para continuar."
                        : "Elige un logotipo o escribe un texto."}
                    </p>
                  )}
                </div>
                <div className="estudio-acciones__principal" data-ranura-principal>
                  {/* «Generar» aparece solo cuando ya hay qué generar (rediseño). */}
                  {listos && enEstudio && (
                    <button
                      type="button"
                      /* Un logotipo que espera posición ya no apaga «Generar»
                       * (Diego, 2026-10-23): el sistema lo coloca solo antes. */
                      disabled={
                        !listos ||
                        bloqueosTexto.length > 0 ||
                        fueraDelBastidor.length > 0 ||
                        impidePrenda.length > 0
                      }
                      data-testid="generar-bordado"
                      onClick={() => {
                        /* Primero se pregunta por cada posición marcada sin logotipo. */
                        const vacias = posicionesVacias(partida);
                        if (vacias.length > 0) return setPorPreguntar(vacias);
                        generar();
                      }}
                      data-avanza="si"
                      className="tela-boton-hilo estudio-generar"
                    >
                      {/* «Generar mi bordado personalizado»; con sólo impreso, vinil o
                       *  parche dice «diseño» (Prueba 5 · BOR-03, 2026-12-04). */}
                      {nombreDelBotonGenerar(partida)}
                    </button>
                  )}
                </div>
              </div>
              {/* Sin leyendas en el estudio (Diego, 2026-10-20): el botón dice lo que hace. */}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** El primer renglón de texto sin hilo (o sin letra), con su texto, para
 *  decir el bloqueo del NT en palabras de mostrador. */
function loQueFaltaEnTexto(
  elecciones: readonly {
    modo: string;
    texto: {
      texto: string;
      hiloClave: string | null;
      tipoLetra: string | null;
      porRenglon?: readonly { hiloClave: string | null; tipoLetra: string | null }[] | undefined;
    };
  }[],
): { que: "hilo" | "letra"; texto: string; renglon: number } | null {
  for (const e of elecciones) {
    if (e.modo !== "texto") continue;
    /* Igual que `bloqueosDeTextos`: los renglones con texto, hasta tres. */
    const lineas = e.texto.texto
      .split("\n")
      .map((r) => r.trim())
      .filter((r) => r !== "");
    for (let i = 0; i < lineas.length && i < 3; i++) {
      const linea = lineas[i]!;
      const propio = e.texto.porRenglon?.[i];
      if (!(propio?.hiloClave ?? e.texto.hiloClave))
        return { que: "hilo", texto: linea, renglon: i + 1 };
      if (!(propio?.tipoLetra ?? e.texto.tipoLetra))
        return { que: "letra", texto: linea, renglon: i + 1 };
    }
  }
  return null;
}

/** Lleva al control del renglón (las pastillas de hilo) con el mismo resalte
 *  que «Ir a arreglarlo» (`resaltarControl`, v45). */
function irALoQueFaltaEnTexto(renglon: number) {
  resaltarControl({ pantalla: "aqui", control: `hilo-renglon-${renglon}` });
}
