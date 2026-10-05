/* ═══════════════════════════════════════════════════════════════════════════
 * EL PORTAL DEL LOGOTIPO · donde una persona mira lo que el compilador propuso
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ── QUÉ PROBLEMA RESUELVE ──────────────────────────────────────────────────
 *
 * El compilador (`src/lib/vector/`) ya sabe separar el fondo, trazar, medir en
 * milímetros, limpiar el ruido con acta y advertir lo que no se borda. Lo que
 * no había era ningún sitio donde alguien pudiera VERLO antes de que se
 * aplicara. Un compilador sin portal es un sistema que decide solo sobre el
 * arte de un cliente, y eso es justo lo que este proyecto no hace.
 *
 * ── LA REGLA QUE MANDA SOBRE TODA ESTA PANTALLA ────────────────────────────
 *
 * NADA SE APLICA POR HABER SIDO CALCULADO. Cada salida automática llega como
 * propuesta, con su confianza, junto al original, y entra con un toque. Son
 * tres toques de punta a punta —confirmar el recorte, decidir el fondo,
 * aprobar el vector— y ninguno se fusiona con otro ni viene preseleccionado.
 * Si el vector se RECHAZA son cuatro: el tercero rechaza y el cuarto elige cuál de las dos
 * imágenes viaja en su lugar (el recorte del paso 1 o el logotipo del paso 2).
 * Lo elegido sale en `SalidaDelPortal.eleccion`, marcado como no aprobado.
 * Se pueden contar en `data-taps`, y la prueba de Playwright los cuenta.
 *
 * ── POR QUÉ EL ORDEN ES ÉSTE ───────────────────────────────────────────────
 *
 * 1. El recorte primero, porque casi todo lo que sale mal después empieza en un
 *    recorte que nadie miró, y mirarlo cuesta un toque.
 * 2. El fondo después, porque el trazo depende de esa decisión
 *    (`compilarVector` recibe `quitarFondo` como parámetro, no lo adivina).
 * 3. El vector al final, porque es lo caro: hasta que las dos decisiones
 *    baratas están tomadas, trazar sería trabajo tirado.
 *
 * ── LO QUE TARDA, NO BLOQUEA ───────────────────────────────────────────────
 *
 * El trazo se lanza después de pintar, no durante. Mientras corre, la pantalla
 * ya enseña el recorte, la decisión de fondo y el comparador; cuando termina,
 * el vector aterriza en su sitio. La fidelidad llega todavía más tarde —hay que
 * rasterizar el SVG para medirla— y hasta que llega el sello dice «comparando»,
 * no «fiel».
 *
 * ── LA RUTA DE ESCAPE ──────────────────────────────────────────────────────
 *
 * Si el trazo falla, el pedido sigue: se puede continuar con el recorte plano
 * marcado `SIN_VECTORIZAR`, y Diseño lo recibe con esa marca. Cerrar el
 * mostrador por un trazo fallido sería peor.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { compilarVector, prepararTrazador, type Compilado } from "@/lib/vector/compilar";
import { aplanarAPaleta } from "@/lib/vector/trazar";
import { texturaDePuntada } from "@/lib/bordado-render";
import { rasterizarSvg } from "@/lib/vector/rasterizar";
import { medirFidelidad } from "@/lib/compuerta-fidelidad";
import {
  SIN_VECTORIZAR,
  type Correccion,
  type DecisionDeFondo,
  type Fidelidad,
} from "@/lib/arte-vectorial";
import { prepararLogotipo, type LogotipoPreparado } from "@/lib/vector/preparar-logotipo";
import {
  aPng,
  proponer,
  recortar,
  sinFondo as quitarleElFondo,
  type CajaPx,
  type Pixeles,
  type Propuestas,
} from "./propuesta";
import { EncontreTuLogo } from "./EncontreTuLogo";
import { porQueNoAlcanzo } from "./automatico/desde-el-pipeline";
import { ConFondoOSinFondo, FONDO_POR_OMISION } from "./ConFondoOSinFondo";
import {
  AsiQuedaLimpio,
  SinVectorizar,
  Trazando,
  type Alterna,
  type Vectorizado,
} from "./AsiQuedaLimpio";
import {
  declaracionDelArte,
  medirConfianzaDelVector,
  type ArteElegido,
  type EleccionDelArte,
  type EstadoDeLaConfianza,
} from "@/lib/eleccion-del-arte";

/** Se reexporta porque ahora viaja DENTRO de `SalidaDelPortal`: quien monta el
 *  paquete para Diseño tiene que poder nombrar el tipo de lo que recibe sin
 *  importar una parada de la pantalla. */
export type { Vectorizado, EleccionDelArte };
import { EstosSonLosHilos } from "./EstosSonLosHilos";
import { AntesYDespues } from "./AntesYDespues";
import { Rotulo } from "./piezas";
import { LoQueSalio, type Producto } from "./LoQueSalio";

export type SalidaDelPortal = {
  svg: string | null;
  anchoMm: number | null;
  altoMm: number | null;
  /* ── EL VECTOR COMPLETO SALE DEL PORTAL ───────────────────────────────
   *
   * Antes sólo salían `svg`, `anchoMm` y `altoMm`, y el resto de lo que el
   * compilador había producido —nodos, capas, lienzo, advertencias,
   * desplazamiento— se quedaba en el estado de esta pantalla y se perdía al
   * desmontarla. Quien arma el paquete para Diseño necesita eso mismo: sin
   * capas no hay mapa de hilos en la ficha, sin lienzo no hay medida
   * declarada y sin advertencias Diseño recibe el arte sin lo que el
   * mostrador ya sabía de él.
   *
   * CÓMO SE LEE EL `null`. Es `null` exactamente cuando NO hubo vector, y eso
   * pasa en un solo caso: la ruta de escape, que viaja con `marca ===
   * SIN_VECTORIZAR`. `marca` es el discriminante, no este campo: si
   * `marca === null` este campo NUNCA es `null`, porque el toque que confirma
   * el vector sólo existe en pantalla cuando hay vector que confirmar. Un
   * vector trazado pero vacío —cero capas, cero nodos— llega aquí como objeto
   * presente con `capas: []`, que es distinto de `null` y se puede afirmar. */
  vector: Vectorizado | null;
  fondo: DecisionDeFondo;
  caja: CajaPx;
  fidelidad: Fidelidad | null;
  correcciones: readonly Correccion[];
  /** `SIN_VECTORIZAR` cuando se siguió con el recorte plano. Es la marca que
   *  viaja a Diseño; no se limpia en el camino. */
  marca: typeof SIN_VECTORIZAR | null;
  recortePng: string;
  /** QUÉ ARTE SE VA A BORDAR, y si es un vector aprobado. Es la decisión de
   *  la parada 3: aprobar el vector, o rechazarlo y mandar el recorte del
   *  paso 1 o el logotipo del paso 2. Cuando no es `vector-aprobado`, `marca`
   *  viene en `SIN_VECTORIZAR` y `eleccion.declaracion` trae la frase que
   *  tienen que imprimir la ficha, el PDF y la entrega a Diseño. */
  eleccion: EleccionDelArte;
  toques: number;
  /** Productos 2 y 3 del cierre: el recorte aplanado a la paleta y la VISTA con
   *  efecto de bordado. `null` cuando no se pudieron hacer; el cierre dice por
   *  qué. Opcionales para no obligar a quien arma una salida a mano. */
  aplanadoPng?: string | null;
  bordadoPng?: string | null;
};

type Productos = {
  aplanado: Producto;
  bordado: Producto;
  colores: number | null;
  motor: string | null;
};

const SIN_APLANADO = "Sin el aplanado no hay sobre qué pintar la puntada.";

/** El motor que trazó, SI el compilador lo declara. El contrato actual no trae
 *  el campo; cuando el cambio de motor lo agregue (`motor` en el compilado o en
 *  el trazo), la pantalla lo nombra sin tocar esto. Mientras, `null`, y el
 *  cierre dice que no está declarado en vez de suponerlo. */
function motorDeclarado(c: Compilado): string | null {
  const m =
    (c as unknown as { motor?: unknown }).motor ??
    (c.trazo as unknown as { motor?: unknown }).motor;
  return typeof m === "string" && m ? m : null;
}

/** Productos 2 y 3, desde los mismos píxeles y la misma paleta que trazó el
 *  compilador. Si la paleta sale vacía no hay nada que aplanar, y se dice. */
function productosDe(recorte: Pixeles, c: Compilado): Productos {
  const motor = motorDeclarado(c);
  const paleta = c.trazo.paleta;
  const sinNada = (motivo: string): Productos => ({
    aplanado: { png: null, motivo },
    bordado: { png: null, motivo: SIN_APLANADO },
    colores: null,
    motor,
  });
  if (paleta.length === 0) {
    return sinNada("El trazo no encontró colores en el recorte: no hay nada que aplanar.");
  }
  try {
    const plano = aplanarAPaleta(recorte.data, recorte.width, recorte.height, paleta, {
      ...(c.mascara ? { mascara: c.mascara } : {}),
    });
    const aplanado: Pixeles = { data: plano.data, width: recorte.width, height: recorte.height };
    const colores = plano.pixelesPorColor.filter((n) => n > 0).length;
    let bordado: Producto;
    try {
      bordado = { png: aPng({ ...aplanado, data: texturaDePuntada(aplanado) }) };
    } catch (e: unknown) {
      bordado = {
        png: null,
        motivo: `No se pudo pintar la puntada: ${e instanceof Error ? e.message : "razón desconocida"}.`,
      };
    }
    return { aplanado: { png: aPng(aplanado) }, bordado, colores, motor };
  } catch (e: unknown) {
    return sinNada(
      `No se pudo aplanar el recorte: ${e instanceof Error ? e.message : "razón desconocida"}.`,
    );
  }
}

/** LA PROPUESTA SALE DEL PIPELINE. La caja es la que el pipeline ciñó al
 *  contorno (con su margen parejo) DENTRO DE LA FOTO YA ENDEREZADA, no la
 *  máscara de la foto entera. La recomendación de fondo se sigue razonando en
 *  palabras sobre ese mismo recorte (`proponer`). */
function proponerDesdeElPipeline(prep: LogotipoPreparado): Propuestas {
  const px = prep.recorte;
  const p = proponer(px);
  const a = prep.alContorno;
  if (!a) return { ...p, deteccion: null };
  const m = a.margenPx;
  const x = Math.max(0, a.cajaEnEntrada.x - m);
  const y = Math.max(0, a.cajaEnEntrada.y - m);
  const w = Math.min(px.width - x, a.cajaEnEntrada.ancho + 2 * m);
  const h = Math.min(px.height - y, a.cajaEnEntrada.alto + 2 * m);
  const caja: CajaPx = { x, y, w, h };
  const total = Math.max(1, px.width * px.height);
  return {
    ...p,
    deteccion: {
      caja,
      confianza: prep.deteccion.score ?? p.deteccion?.confianza ?? p.separacion.confianza,
      etiqueta: prep.deteccion.resumen,
      dudas: p.separacion.dudas,
      fraccionDeLaFoto: (w * h) / total,
    },
  };
}

type Parada = "cargando" | "recorte" | "fondo" | "arte" | "roto";

const PARADAS = [
  { id: "recorte", n: 1, titulo: "El recorte" },
  { id: "fondo", n: 2, titulo: "El fondo" },
  { id: "arte", n: 3, titulo: "El vector" },
] as const;

export function PortalDelLogotipo({
  src,
  posicion = null,
  fondoDecidido = null,
  alConfirmar,
}: {
  src: string;
  /** LA DECISIÓN DEL FONDO QUE YA TOMÓ UNA PERSONA EN LA RECEPCIÓN. Se pedía
   *  dos veces —en la recepción y aquí— sobre el mismo arte. Si llega, la
   *  parada 2 se da por hecha: no se vuelve a preguntar, se enseña el cambio
   *  en el comparador y queda un «Cambiar» por si hace falta corregirla. */
  fondoDecidido?: "quitado" | "conservado" | null;
  /** Clave de posición del catálogo. `null` usa el lienzo por omisión y la
   *  pantalla dice, con todas sus letras, que la medida no está validada. */
  posicion?: string | null;
  alConfirmar?: (salida: SalidaDelPortal) => void;
}) {
  const [parada, setParada] = useState<Parada>("cargando");
  const [fallo, setFallo] = useState<string | null>(null);
  const [pixeles, setPixeles] = useState<Pixeles | null>(null);
  const [propuestas, setPropuestas] = useState<Propuestas | null>(null);
  const [caja, setCaja] = useState<CajaPx | null>(null);

  const [recortes, setRecortes] = useState<{
    pixeles: Pixeles;
    conFondo: string;
    sinFondo: string;
  } | null>(null);

  const [decision, setDecision] = useState<"quitado" | "conservado" | null>(null);
  const [vector, setVector] = useState<Vectorizado | null>(null);
  const [motivoDelFallo, setMotivoDelFallo] = useState<string | null>(null);
  const [fidelidad, setFidelidad] = useState<Fidelidad | null>(null);
  const [confianza, setConfianza] = useState<EstadoDeLaConfianza | null>(null);
  const [capaResaltada, setCapaResaltada] = useState<string | null>(null);
  const [confirmado, setConfirmado] = useState(false);
  const [marcado, setMarcado] = useState(false);
  const [rechazado, setRechazado] = useState(false);
  const [elegida, setElegida] = useState<Alterna | null>(null);
  const [correcciones, setCorrecciones] = useState<Correccion[]>([]);
  const [toques, setToques] = useState(0);
  const [productos, setProductos] = useState<Productos | null>(null);
  /** Lo que dejó el pipeline único (`prepararLogotipo`): la foto enderezada,
   *  el logotipo ceñido sin fondo y su vector. Todo lo que el portal propone
   *  sale de aquí, no de la foto entera. */
  const [preparado, setPreparado] = useState<LogotipoPreparado | null>(null);
  const [volverATomar, setVolverATomar] = useState<string[]>([]);
  /** El recorte confirmado es EXACTAMENTE el del pipeline (caja sin mover):
   *  entonces el PNG sin fondo y el vector son los que el pipeline ya hizo. */
  const [delPipeline, setDelPipeline] = useState(false);

  const unToque = useCallback(() => setToques((t) => t + 1), []);

  /* ── 1. Cargar y proponer ─────────────────────────────────────────────── */
  useEffect(() => {
    let vivo = true;
    setParada("cargando");
    setVolverATomar([]);
    prepararLogotipo(src, { posicion })
      .then((prep) => {
        if (!vivo) return;
        setPreparado(prep);
        /* LA FOTO NO ALCANZA: se dice qué volver a tomar y no se propone
         * ningún recorte. Inventarlo sería peor que no tenerlo. */
        if (prep.estado === "volver-a-tomar" || !prep.alContorno) {
          setVolverATomar(prep.volverATomar);
          /* El motivo real (p. ej. el de la compuerta «¿hay logo?»), no sólo
           * «no alcanza»: `porQueNoAlcanzo`, el mismo que enseña el resultado. */
          const porQue = porQueNoAlcanzo(prep);
          setFallo(
            porQue.length
              ? `${porQue.join(" ")} No se inventa un recorte: hay que volver a tomarla.`
              : "La foto no alcanza para sacar el logotipo. No se inventa un recorte: hay que volver a tomarla.",
          );
          setParada("roto");
          return;
        }
        const px = prep.recorte;
        const p = proponerDesdeElPipeline(prep);
        setPixeles(px);
        setPropuestas(p);
        if (!p.deteccion) {
          setFallo(
            "No se encontró ni una forma en la imagen: puede estar en blanco o ser demasiado clara. Suba otra foto o siga con el archivo tal cual.",
          );
          setParada("roto");
          return;
        }
        setCaja(p.deteccion.caja);
        setParada("recorte");
      })
      .catch((e: unknown) => {
        if (!vivo) return;
        setFallo(e instanceof Error ? e.message : "No se pudo abrir la imagen.");
        setParada("roto");
      });
    return () => {
      vivo = false;
    };
    /* `posicion` sólo decide el lienzo del trazo; cambiarla no vuelve a leer
     * la foto (el trazo con otra posición se hace más abajo). */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  const cajaPropuesta = propuestas?.deteccion?.caja ?? null;
  const movida = useMemo(() => {
    if (!caja || !cajaPropuesta) return false;
    return (
      caja.x !== cajaPropuesta.x ||
      caja.y !== cajaPropuesta.y ||
      caja.w !== cajaPropuesta.w ||
      caja.h !== cajaPropuesta.h
    );
  }, [caja, cajaPropuesta]);

  /** La llave de lo último que se trazó: el trazo es caro y no se repite. */
  const trazado = useRef<string | null>(null);

  /* ── 2. Confirmar el recorte · TOQUE 1 ────────────────────────────────── */
  const confirmarRecorte = useCallback(() => {
    if (!pixeles || !caja) return;
    unToque();
    if (movida && cajaPropuesta) {
      setCorrecciones((c) => [
        ...c,
        { paso: "recorte", antes: cajaPropuesta, despues: caja, en: new Date().toISOString() },
      ]);
    }
    const trozo = recortar(pixeles, caja);
    /* SIN MOVER LA CAJA, EL «SIN FONDO» ES EL DEL PIPELINE: el logotipo ceñido,
     * sin anillo y con margen parejo. Si una persona movió la caja, se
     * recalcula sobre lo que ella eligió. */
    const igual = !movida && Boolean(preparado?.imagenes.final);
    setDelPipeline(igual);
    setRecortes({
      pixeles: trozo,
      conFondo: aPng(trozo),
      sinFondo:
        igual && preparado?.imagenes.final
          ? preparado.imagenes.final
          : aPng(quitarleElFondo(trozo)),
    });
    /* YA DECIDIDO EN LA RECEPCIÓN: esa fue la decisión de una persona, con su
     * propio toque. Aquí no se cuenta otro ni se vuelve a preguntar. */
    if (fondoDecidido) {
      setDecision(fondoDecidido);
      setParada("arte");
      return;
    }
    setParada("fondo");
  }, [pixeles, caja, movida, cajaPropuesta, unToque, fondoDecidido, preparado]);

  /** Volver a la parada 2 desde un fondo que llegó decidido. Lo trazado con la
   *  decisión anterior se descarta: no se ofrece un vector de otro fondo. */
  const cambiarFondo = useCallback(() => {
    trazado.current = null;
    setVector(null);
    setFidelidad(null);
    setConfianza(null);
    setMotivoDelFallo(null);
    setProductos(null);
    setParada("fondo");
  }, []);

  /* ── 3. Decidir el fondo · TOQUE 2 ──────────────────────────────────────
   *
   * La parada llega con el fondo YA QUITADO (`FONDO_POR_OMISION`): eso es lo
   * que se ve en grande y lo que viajaría si no se tocara nada. El toque sigue
   * existiendo y sigue siendo propio —«seguir sin fondo» y «dejar fondo» son
   * dos botones distintos—, y sigue anotando corrección cuando lo que queda no
   * es lo que el sistema proponía. */
  const decidirFondo = useCallback(
    (d: "quitado" | "conservado") => {
      if (!propuestas) return;
      unToque();
      const seguida =
        (d === "quitado" && propuestas.fondo.propuesta === "quitar") ||
        (d === "conservado" && propuestas.fondo.propuesta === "dejar");
      if (!seguida) {
        setCorrecciones((c) => [
          ...c,
          {
            paso: "con-fondo",
            antes: propuestas.fondo.propuesta,
            despues: d,
            en: new Date().toISOString(),
          },
        ]);
      }
      setDecision(d);
      setParada("arte");
    },
    [propuestas, unToque],
  );

  /* ── 4. Trazar, DESPUÉS de pintar ─────────────────────────────────────── */
  useEffect(() => {
    if (parada !== "arte" || !recortes || decision === null) return;
    const llave = `${decision}-${recortes.pixeles.width}x${recortes.pixeles.height}`;
    if (trazado.current === llave) return;
    trazado.current = llave;

    let vivo = true;
    /* DOS CUADROS DE ESPERA. El trazo es síncrono y caro; si se lanzara en el
     * mismo cuadro que el cambio de parada, la pantalla no alcanzaría a pintar
     * «trazando» y el iPad parecería colgado. */
    /* vtracer SE ESPERA antes de trazar (v2 de la lógica de fotos): si no, el
     * primer trazo salía con el motor de respaldo sólo por llegar antes que el
     * WASM. Sólo una falla real de carga lo cambia, y el trazo lo declara. */
    const id = window.setTimeout(() => {
      void prepararTrazador().then(() =>
        requestAnimationFrame(() => {
          if (!vivo) return;
          try {
            /* EL VECTOR DEL PIPELINE, SI APLICA: mismo recorte, sin fondo, y ya
             * pasó por la compuerta. Si no, se traza sobre lo que se eligió. */
            const reusar =
              delPipeline && decision === "quitado" && preparado?.alContorno && preparado.compilado;
            const base: Pixeles = reusar ? preparado.alContorno!.imagen : recortes.pixeles;
            const compilado =
              reusar && preparado.compilado
                ? preparado.compilado
                : compilarVector(recortes.pixeles, {
                    posicion,
                    quitarFondo: decision === "quitado",
                  });
            if (!vivo) return;
            setProductos(productosDe(base, compilado));
            if (!compilado.resultado || !compilado.encaje) {
              setMotivoDelFallo(compilado.motivo);
              return;
            }
            const r = compilado.resultado;
            setVector({
              svg: r.svg,
              anchoMm: r.anchoMm,
              altoMm: r.altoMm,
              nodos: r.nodos,
              capas: r.capas,
              advertencias: r.advertencias,
              lienzo: compilado.encaje.lienzo,
              desplazamientoXMm: compilado.encaje.desplazamientoXMm,
              desplazamientoYMm: compilado.encaje.desplazamientoYMm,
              motivo: compilado.encaje.motivo,
            });

            /* LA CONFIANZA TAMBIÉN LLEGA DETRÁS: rasteriza el SVG y lo compara
             * contra el recorte (`src/lib/vector/confianza.ts`). Mientras vuelve,
             * la pantalla dice «midiendo…»; nunca un número de relleno. */
            setConfianza({ estado: "midiendo" });
            void medirConfianzaDelVector(base, compilado).then((c) => {
              if (vivo) setConfianza(c);
            });

            /* LA FIDELIDAD LLEGA DETRÁS. Hay que rasterizar el SVG para medirla y
             * eso es otro viaje al canvas; hasta que vuelve, el sello dice
             * «comparando», nunca «fiel». */
            if (reusar && preparado.fidelidad) {
              setFidelidad(preparado.fidelidad);
              return;
            }
            rasterizarSvg(r.svg, base.width, base.height)
              .then((salida) => {
                if (!vivo) return;
                const medicion = medirFidelidad({
                  original: base,
                  salida,
                  paleta: compilado.trazo.paleta,
                  ...(compilado.mascara ? { mascara: compilado.mascara } : {}),
                });
                setFidelidad(medicion.fidelidad);
              })
              .catch((e: unknown) => {
                if (!vivo) return;
                setFidelidad({
                  texto: { estado: "no-concluyente", motivo: "No se pudo rasterizar el SVG." },
                  iouPorColor: null,
                  perceptual: null,
                  veredicto: "revisar",
                  motivo:
                    e instanceof Error
                      ? e.message
                      : "No se pudo comparar el vector contra el recorte; hay que verlo antes de ofrecerlo.",
                });
              });
          } catch (e: unknown) {
            if (!vivo) return;
            setProductos(
              (p) =>
                p ?? {
                  aplanado: { png: null, motivo: "El trazo se cayó antes de aplanar el recorte." },
                  bordado: { png: null, motivo: SIN_APLANADO },
                  colores: null,
                  motor: null,
                },
            );
            setMotivoDelFallo(
              e instanceof Error
                ? `El trazo se cayó: ${e.message}`
                : "El trazo se cayó por una razón que el sistema no supo nombrar.",
            );
          }
        }),
      );
    }, 0);

    return () => {
      vivo = false;
      window.clearTimeout(id);
    };
  }, [parada, recortes, decision, posicion, delPipeline, preparado]);

  /** Las dos imágenes que pueden viajar si se rechaza el vector. */
  const alternas = useMemo(() => {
    if (!recortes) return null;
    const fondoDelPasoDos = decision ?? FONDO_POR_OMISION;
    return {
      recorteOriginal: recortes.conFondo,
      pasoDos: fondoDelPasoDos === "quitado" ? recortes.sinFondo : recortes.conFondo,
      fondoDelPasoDos,
    };
  }, [recortes, decision]);

  /* ── 5. Aprobar el vector · TOQUE 3 ───────────────────────────────────── */
  const salida = useCallback(
    (
      marca: typeof SIN_VECTORIZAR | null,
      toquesFinales: number,
      arte: ArteElegido,
    ): SalidaDelPortal | null => {
      if (!propuestas || !caja || !recortes) return null;
      /* SIN TOCAR NADA, EL ARTE VA SIN FONDO. Antes el respaldo era
       * «conservado», que era el lado seguro cuando el estado inicial lo ponía
       * la propuesta; ahora el estado inicial es la política del mostrador y el
       * respaldo tiene que ser el mismo que enseña la pantalla, o la ficha
       * diría una cosa y el bastidor tendría otra. */
      const quedo = decision ?? FONDO_POR_OMISION;
      const fondo: DecisionDeFondo = {
        decision: quedo,
        propuesta: propuestas.fondo.propuesta,
        razon: propuestas.fondo.razon,
        /* QUÉ SIGNIFICA AHORA `siguioPropuesta`. Antes: «la persona aceptó lo
         * que el sistema había dejado puesto». Ya no puede significar eso,
         * porque el estado inicial dejó de salir de la propuesta. Significa
         * —literal— que el arte salió como el sistema lo proponía. Sigue siendo
         * verdadero dicho de la persona: para llegar aquí hubo que tocar una de
         * las dos caras, así que cuando esto es `false` alguien eligió, con la
         * razón escrita en pantalla, lo contrario de lo que se proponía. */
        siguioPropuesta:
          (quedo === "quitado" && propuestas.fondo.propuesta === "quitar") ||
          (quedo === "conservado" && propuestas.fondo.propuesta === "dejar"),
      };
      const medida = confianza?.estado === "medida" ? confianza.valor : null;
      const png =
        arte === "recorte-original" || arte === "trazo-fallido"
          ? recortes.conFondo
          : arte === "logotipo-paso-2"
            ? (alternas?.pasoDos ?? recortes.conFondo)
            : null;
      const eleccion: EleccionDelArte = {
        arte,
        confianzaDelVector: medida?.confianza ?? null,
        veredictoDelVector: medida?.veredicto ?? null,
        vectorRechazado: rechazado,
        png,
        declaracion: declaracionDelArte(arte, medida?.confianza ?? null),
        en: new Date().toISOString(),
      };
      return {
        svg: marca ? null : (vector?.svg ?? null),
        anchoMm: marca ? null : (vector?.anchoMm ?? null),
        altoMm: marca ? null : (vector?.altoMm ?? null),
        vector: marca ? null : vector,
        fondo,
        caja,
        fidelidad,
        correcciones,
        marca,
        recortePng: recortes.conFondo,
        aplanadoPng: productos?.aplanado.png ?? null,
        bordadoPng: productos?.bordado.png ?? null,
        eleccion,
        toques: toquesFinales,
      };
    },
    [
      propuestas,
      caja,
      recortes,
      decision,
      vector,
      fidelidad,
      correcciones,
      confianza,
      alternas,
      rechazado,
      productos,
    ],
  );

  const confirmarVector = useCallback(() => {
    const t = toques + 1;
    setToques(t);
    setConfirmado(true);
    const s = salida(null, t, "vector-aprobado");
    if (s) alConfirmar?.(s);
  }, [toques, salida, alConfirmar]);

  /* RECHAZAR NO DECIDE NADA TODAVÍA: es un toque propio que abre las dos
   * alternas. No sale nada del portal hasta que se elige una de ellas o se
   * aprueba el vector después de todo. */
  const rechazarVector = useCallback(() => {
    unToque();
    setRechazado(true);
  }, [unToque]);

  const elegirAlterna = useCallback(
    (a: Alterna) => {
      const t = toques + 1;
      setToques(t);
      setElegida(a);
      setMarcado(true);
      const s = salida(SIN_VECTORIZAR, t, a);
      if (s) alConfirmar?.(s);
    },
    [toques, salida, alConfirmar],
  );

  const seguirSinVectorizar = useCallback(() => {
    const t = toques + 1;
    setToques(t);
    setMarcado(true);
    const s = salida(SIN_VECTORIZAR, t, "trazo-fallido");
    if (s) alConfirmar?.(s);
  }, [toques, salida, alConfirmar]);

  /* ── La pantalla ──────────────────────────────────────────────────────── */

  const paradaActual = parada === "cargando" || parada === "roto" ? "recorte" : parada;

  return (
    /* ── EL PORTAL MIDE EL ANCHO QUE TIENE, NO EL DE LA PANTALLA ───────────
     *
     * Esta raíz declara un CONTEXTO DE CONTENEDOR (`@container`) y la rejilla
     * de abajo se parte con `@3xl:`, que pregunta por el ancho de ESTA CAJA.
     *
     * Antes preguntaba con `lg:`, que es una media consulta de VIEWPORT, y ahí
     * estaba el defecto: en la tablet de mostrador el viewport mide 1 080 px
     * SIEMPRE, así que `lg:` se cumplía incluso cuando el portal vivía dentro
     * de la hoja del pedido, que da 516. La rejilla pedía 1fr + 320 px con
     * 20 px de hueco y al recorte le quedaban 176 px de ancho real: ahí no se
     * arrastra la esquina de una caja ni se distingue si el fondo es parte del
     * emblema, que es justo la decisión que la primera parada existe para
     * tomar. El mismo error tenía a `MapaDeHilos` montando el buscador encima
     * de las áreas.
     *
     * POR QUÉ CONTENEDOR Y NO UNA PROP. Una prop (`enLinea`/`amplio`) obliga a
     * quien monta a saber y recordar cuánto espacio está dando, y a
     * actualizarla cada vez que el panel de al lado cambia de ancho; ya hay dos
     * parches así en el repo. El contenedor no se puede desincronizar: si el
     * portal cabe partido, se parte; si no, se apila. Así la compensación
     * externa de `AjusteDelBordado.tsx` puede desaparecer sin sustituirla por
     * nada.
     *
     * EL CORTE ESTÁ EN 768 px (`@3xl`) porque es donde la columna de la
     * decisión se queda con 428 px —tamaño en el que la caja del recorte
     * todavía se arrastra con el dedo— después de pagar el comparador.
     *
     * SI EL NAVEGADOR NO SOPORTARA CONSULTAS DE CONTENEDOR, ninguna variante
     * `@3xl:` se aplica y el portal se queda apilado a una columna: el fallo
     * cae del lado seguro. (Safari de iPad las trae desde iOS 16.) */
    <div
      data-testid="portal-del-logotipo"
      data-parada={parada}
      data-taps={toques}
      data-marca={marcado ? SIN_VECTORIZAR : ""}
      data-arte={
        confirmado ? "vector-aprobado" : elegida ? elegida : marcado ? "trazo-fallido" : ""
      }
      className="@container"
    >
      <div
        data-testid="portal-composicion"
        className="grid gap-5 @3xl:grid-cols-[minmax(0,1fr)_320px]"
      >
        <div className="min-w-0 space-y-5">
          {/* LAS TRES PARADAS, VISIBLES DESDE LA PRIMERA. No es un adorno: quien
           * atiende necesita poder decirle al cliente «son tres cosas y vamos en
           * la primera» sin adivinar cuántas faltan. */}
          <ol className="flex items-center gap-2" data-testid="paradas">
            {PARADAS.map((p) => {
              const hecha =
                (p.id === "recorte" && parada !== "cargando" && parada !== "recorte") ||
                (p.id === "fondo" && parada === "arte") ||
                (p.id === "arte" && (confirmado || marcado));
              const activa = p.id === paradaActual;
              return (
                <li
                  key={p.id}
                  data-testid={`parada-${p.id}-estado`}
                  data-estado={hecha ? "hecha" : activa ? "activa" : "pendiente"}
                  className={`flex min-h-11 flex-1 items-center gap-2 rounded-2xl border-2 px-3 ${
                    activa
                      ? "border-azure bg-azure-soft"
                      : hecha
                        ? "border-success/50 bg-card"
                        : "border-border bg-card"
                  }`}
                >
                  <span className="font-marca text-[18px] leading-none font-semibold text-foreground tabular-nums">
                    {p.n}
                  </span>
                  <span
                    className={`truncate text-[12px] font-bold ${activa ? "text-azure" : "text-muted-foreground"}`}
                  >
                    {p.titulo}
                  </span>
                </li>
              );
            })}
          </ol>

          {parada === "cargando" && (
            <p data-testid="portal-cargando" className="text-[13px] text-muted-foreground">
              Abriendo el logotipo…
            </p>
          )}

          {parada === "roto" && (
            <div
              data-testid="portal-roto"
              className="rounded-2xl border-2 border-destructive/50 bg-card p-4"
            >
              <p className="text-[14px] font-bold text-destructive">
                {volverATomar.length > 0
                  ? "Hay que volver a tomar la foto"
                  : "No se pudo leer la imagen"}
              </p>
              <p className="mt-1 text-[12px] leading-snug text-foreground">{fallo}</p>
              {volverATomar.length > 0 && (
                <ul
                  data-testid="portal-volver-a-tomar"
                  className="mt-2 list-disc space-y-1 pl-5 text-[13px] leading-snug text-foreground"
                >
                  {volverATomar.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {parada === "recorte" && pixeles && propuestas?.deteccion && caja && (
            <EncontreTuLogo
              src={preparado?.imagenes.recorte ?? src}
              ancho={pixeles.width}
              alto={pixeles.height}
              deteccion={propuestas.deteccion}
              caja={caja}
              movida={movida}
              alMover={setCaja}
              alDeshacer={() => cajaPropuesta && setCaja(cajaPropuesta)}
              alConfirmar={confirmarRecorte}
            />
          )}

          {parada === "fondo" && recortes && propuestas && (
            <ConFondoOSinFondo
              conFondo={recortes.conFondo}
              sinFondo={recortes.sinFondo}
              propuesta={propuestas.fondo}
              decision={decision}
              alDecidir={decidirFondo}
            />
          )}

          {parada === "arte" && recortes && (
            <>
              {fondoDecidido && decision === fondoDecidido && !confirmado && !marcado && (
                <p
                  data-testid="fondo-ya-decidido"
                  data-decision={fondoDecidido}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-border bg-card p-3 text-[13px] leading-snug text-foreground"
                >
                  <span>
                    El fondo ya se decidió en la recepción: va{" "}
                    <b>{fondoDecidido === "quitado" ? "sin fondo" : "con fondo"}</b>. El comparador
                    enseña el cambio.
                  </span>
                  <button
                    type="button"
                    onClick={cambiarFondo}
                    data-testid="cambiar-fondo"
                    className="touch press rounded-xl border border-border bg-background px-3 text-[13px] font-bold text-foreground"
                  >
                    Cambiar
                  </button>
                </p>
              )}
              {vector && confianza && alternas ? (
                <AsiQuedaLimpio
                  vector={vector}
                  fidelidad={fidelidad}
                  capaResaltada={capaResaltada}
                  confianza={confianza}
                  alternas={alternas}
                  confirmado={confirmado}
                  rechazado={rechazado}
                  elegida={elegida}
                  alConfirmar={confirmarVector}
                  alRechazar={rechazarVector}
                  alElegirAlterna={elegirAlterna}
                />
              ) : motivoDelFallo ? (
                <SinVectorizar
                  motivo={motivoDelFallo}
                  /* EL RECORTE QUE SE ENSEÑA ES EL QUE VIAJA: `conFondo` son los
                   * píxeles del original tal cual. La versión sin fondo puede ser
                   * justo la que se quedó vacía y provocó el fallo; enseñarla
                   * sería un cuadro en blanco donde hace falta ver el arte. */
                  recorte={recortes.conFondo}
                  alSeguir={seguirSinVectorizar}
                  seguido={marcado}
                />
              ) : (
                <Trazando motivo="Mientras tanto, abajo está el original para compararlo." />
              )}

              {vector && (
                <EstosSonLosHilos
                  capas={vector.capas}
                  resaltada={capaResaltada}
                  alResaltar={setCapaResaltada}
                />
              )}

              {/* EL CIERRE: los cuatro productos juntos, en cuanto el trazo
               * terminó —con vector o sin él—. Se muestra; no decide nada. */}
              {productos && pixeles && caja && (vector || motivoDelFallo) && (
                <LoQueSalio
                  original={preparado?.imagenes.recorte ?? src}
                  ancho={pixeles.width}
                  alto={pixeles.height}
                  caja={caja}
                  aplanado={productos.aplanado}
                  bordado={productos.bordado}
                  svg={vector?.svg ?? null}
                  motivoSinSvg={motivoDelFallo ?? "El vector todavía no está."}
                  colores={productos.colores}
                  motor={productos.motor}
                />
              )}
            </>
          )}
        </div>

        {/* EL COMPARADOR, SIEMPRE A LA MANO. En la columna de al lado, no dentro
         * de un paso: la pregunta «¿se le movió algo al logotipo?» se hace en
         * todas las paradas, no sólo al final. */}
        {/* El pegado también es del ancho del contenedor: apilado, un comparador
         * pegajoso persigue al dedo por toda la hoja en vez de esperar quieto. */}
        <aside className="space-y-3 @3xl:sticky @3xl:top-4 @3xl:self-start">
          {/* EL «ANTES» SE REENCUADRA EN CUANTO HAY RECORTE, y no es un adorno: un
           * comparador cuyos dos lados no coinciden no compara nada. El recorte
           * CON FONDO son los píxeles del original, sin tocar, en el mismo marco
           * que el resultado; mientras no exista, se usa la foto completa. */}
          <AntesYDespues
            antes={recortes?.conFondo ?? preparado?.imagenes.recorte ?? src}
            {...(recortes
              ? {
                  nota: "El original, en el mismo encuadre del recorte, para que los dos lados coincidan.",
                }
              : {})}
            /* LO QUE SE COMPARA ES LO QUE VIAJA. Si se rechazó el vector y se
             * eligió una alterna, el «después» deja de ser el vector: es la
             * imagen elegida, y el rótulo lo dice. */
            despues={
              elegida && alternas
                ? elegida === "recorte-original"
                  ? alternas.recorteOriginal
                  : alternas.pasoDos
                : /* EL PRODUCTO ES EL ARTE LIMPIO EN RASTER: el vector no se
                   * compara ni se imprime como resultado, es sólo un borrador. */
                  decision === "conservado"
                  ? (recortes?.conFondo ?? null)
                  : (recortes?.sinFondo ?? null)
            }
            rotuloDespues={elegida ? "Sin vectorizar" : "Arte limpio"}
          />

          <div className="rounded-2xl border border-border bg-card p-3">
            <Rotulo>Toques dados</Rotulo>
            <p className="mt-1 font-mono text-[22px] font-bold tabular-nums text-foreground">
              {toques}
            </p>
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
              Cada uno es una decisión de una persona sobre el arte del cliente. No se fusionan ni
              vienen marcados de antemano: son la cadena de evidencia.
            </p>
          </div>

          {correcciones.length > 0 && (
            <div
              data-testid="correcciones"
              className="rounded-2xl border border-border bg-background p-3"
            >
              <Rotulo>Lo que cambió una persona</Rotulo>
              <ul className="mt-1 space-y-1 text-[12px] text-muted-foreground">
                {correcciones.map((c, i) => (
                  <li key={`${c.paso}-${i}`} data-testid={`correccion-${c.paso}`}>
                    {c.paso === "recorte"
                      ? "Movió el recorte propuesto."
                      : "El fondo no quedó como lo proponía el sistema."}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {marcado && (
            <p
              data-testid="marca-sin-vectorizar"
              className="rounded-2xl border-2 border-warning/60 bg-card p-3 text-[12px] font-bold text-foreground"
            >
              Este arte viaja marcado <span className="font-mono">sin-vectorizar</span>
              {elegida === "recorte-original"
                ? ": se rechazó el vector y va el recorte original del paso 1."
                : elegida === "logotipo-paso-2"
                  ? ": se rechazó el vector y va el logotipo del paso 2."
                  : "."}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
