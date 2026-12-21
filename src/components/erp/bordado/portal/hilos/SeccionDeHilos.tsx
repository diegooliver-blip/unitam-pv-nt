import { useEffect, useMemo, useRef, useState } from "react";
import {
  agregarHilo,
  areasHuerfanas,
  asignarHilo,
  hilosParaElNt,
  mapaVacio,
  quitarHilo,
  type MapaDeHilos,
} from "@/lib/hilos-mapa";
import {
  avisosMedibles,
  ETIQUETA_DEL_NIVEL,
  fichaDeHilos,
  type HiloCandidato,
  type RenglonDeFicha,
} from "./ficha";
import * as catalogo from "@/lib/catalogo-hilos";
import { CATALOGO_PARA_BUSCAR, type HiloDelCatalogo } from "@/lib/catalogo-hilos";
import {
  MAX_HILOS_ERP,
  puedeAgregarHilo,
  validarPaleta,
  type ContextoDeHilos,
} from "@/lib/erp/reglas-hilos";
import { Gotero, type Toque } from "./Gotero";
import { EscenarioDelLogo, ZOOM_MAX, ZOOM_MIN } from "./EscenarioDelLogo";
import { BuscadorDeHilos, Miniatura } from "./BuscadorDeHilos";
import { Hebra } from "./Hebra";
import { MasOpciones } from "@/components/flujo/paso3/MasOpciones";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import "../automatico/automatico.css";
import "../automatico/eleccion.css";
import "./hilos.css";
import { EstadoVacio } from "@/components/estados/EstadoVacio";
import { arteConHilos, useArtesConHilos } from "@/lib/arte-con-hilos";
import type { ReactNode } from "react";
import type { PrendaParaHilo } from "@/lib/bordado/hilo-contra-prenda";
import {
  alertasDeTono,
  conPaso,
  deshacer as deshacerPaso,
  guardarReciente,
  hayQueDeshacer,
  leerRecientes,
  mapaActual,
  mapaParaLaPrevia,
  opcionesDelSelector,
  opcionesQueContrastan,
  usarEnTodas,
  zonasDelMismoColor,
  type HistorialDeMapa,
} from "./estudio";
import { SelectorDeHilo } from "./SelectorDeHilo";

const almacen = (): Storage | null => {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
};

/* LA SECCIÓN DE HILOS (Diego, 2026-10-07).
 *
 * Llega DESPUÉS de elegir la imagen. El sistema ya leyó los hilos
 * (`leerHilosDelLogotipo` → `inicial`) y los proyecta como PROPUESTA: nada se
 * da por bueno por haber sido calculado. La persona activa un hilo y toca la
 * zona de la imagen donde va; puede quitar, agregar desde el catálogo o
 * reasignar. Las reglas del ERP (`reglas-hilos.ts`) se evalúan en vivo y
 * «Continuar» no avanza con un bloqueo. */

type Props = {
  srcVista: string;
  srcLimpio: string;
  inicial: MapaDeHilos | null;
  contexto: ContextoDeHilos;
  onMapa(m: MapaDeHilos): void;
  onContinuar(): void;
  onVolver(): void;
  /** Texto del botón de avanzar. En el paso 3 dice adónde lleva («Siguiente:
   *  tamaño en la prenda», Diego 2026-10-07): es el único botón de avanzar. */
  etiquetaContinuar?: string;
  /** Medida del bordado en cm, si ya se eligió. En /logotipo y en el paso 3
   *  los hilos van ANTES del tamaño: sin medida, el resumen lo dice. */
  medidaCm?: { ancho: number; alto: number } | null;
  /** Logotipo de otra sucursal (Diego, 2026-10-23): los hilos no se cambian;
   *  el texto dice por qué (`edicionDelLogo`). */
  bloqueo?: string | null;
  /** EL FONDO CON EL QUE CONTINÚA EL LOGOTIPO (Diego, 2026-11-13: «quita…
   *  las opciones de transparente, claro y oscuro, ponlas en la sección del
   *  estudio de los hilos»). Con `onFondoFinal`, los tres fondos de la barra
   *  ya no son sólo vista: el elegido es el arte del pedido (`Logo.tsx`,
   *  `elegirFondoFinal`), igual que antes en «¿Así está bien?». Sin él
   *  (/logotipo, el ajuste) siguen siendo sólo vista. */
  fondoFinal?: FondoFinal;
  onFondoFinal?: (f: FondoFinal) => void;
  /** LOS HILOS, EN EL MISMO PROCESO DEL LOGOTIPO (Diego, 2026-12-14). Cuando
   *  el estudio llega encadenado tras subir y recortar, trae esta salida:
   *  «Elegir después» sigue sin tocar los hilos leídos (no bloquea). */
  onDespues?: () => void;
  /** La tela, para avisar un hilo que no se ve sobre ella (comentario 23,
   *  P23-R5). Sin ella (/logotipo y el paso 3 hoy no la tienen) no se avisa. */
  prenda?: PrendaParaHilo | null;
  /** La combinación que se está editando (comentario 8): «Base» o su nombre. */
  combinacion?: string | null;
  /** Las combinaciones del logotipo, dentro del estudio (no un bloque aparte). */
  combinaciones?: ReactNode;
};

export type FondoFinal = "transparente" | "claro" | "oscuro";
const A_FINAL: Record<"cuadros" | "claro" | "marino", FondoFinal> = {
  cuadros: "transparente",
  claro: "claro",
  marino: "oscuro",
};
const DE_FINAL: Record<FondoFinal, "cuadros" | "claro" | "marino"> = {
  transparente: "cuadros",
  claro: "claro",
  oscuro: "marino",
};

/* Color estimado por nombre (Diego, 2026-10-07): se pinta como cualquier otro
 * y la pantalla lo dice en una línea discreta. Se lee opcional mientras el
 * campo llega al catálogo. */
const AVISO_ESTIMADO: string =
  (catalogo as { AVISO_COLOR_ESTIMADO?: string }).AVISO_COLOR_ESTIMADO ??
  "Algunos colores pueden variar un poco: se confirman en el NT.";
const esEstimado = (h: HiloDelCatalogo | undefined): boolean =>
  (h as { colorEstimado?: boolean } | undefined)?.colorEstimado === true;

const POR_CLAVE = new Map(CATALOGO_PARA_BUSCAR.map((h) => [h.clave, h]));

const cm = (x: number): string => x.toFixed(1).replace(/\.0$/, "");

type HiloActivo = { clave: string; nombre: string; rgb: string };

/* CUATRO AVISOS FUERA DE LA VISTA (Diego, 2026-10-19): degradado, falta el
 * tipo de logotipo, falta la tela de muestra y «mismo tono que la prenda». No
 * los puede resolver la colaboradora en este estudio y sólo estorbaban. Las
 * reglas siguen en `reglas-hilos.ts` y `ficha.ts` (alta al NT, evals): aquí se
 * filtran, no se borran. */
const AVISOS_QUE_NO_SE_ENSENAN: ReadonlySet<string> = new Set([
  "degradado",
  "sin-tipo",
  "tela-muestra",
  "mismo-tono-prenda",
]);

/* EL ESCENARIO DEL ESTUDIO (Diego, 2026-10-19: «ultra dinámico, futurista y
 * fresh», mismo estilo de la página). Acercar es sólo vista: el gotero mide
 * con `getBoundingClientRect`, así que el toque cae en la misma zona con
 * cualquier escala. Los fondos salen de tokens (cuadros, papel, navy de
 * marca): sirven para ver cómo se lee cada hilo sobre claro y sobre oscuro. */
const ACERCAMIENTOS = [1, 1.5, 2] as const;
type Fondo = "cuadros" | "claro" | "marino";
const FONDOS: { id: Fondo; que: string }[] = [
  { id: "cuadros", que: "Transparente" },
  { id: "claro", que: "Claro" },
  { id: "marino", que: "Oscuro" },
];

const sinMovimiento = (): boolean =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

export function SeccionDeHilos({
  srcVista,
  srcLimpio,
  inicial,
  contexto,
  onMapa,
  onContinuar,
  onVolver,
  etiquetaContinuar = "Continuar",
  medidaCm = null,
  bloqueo = null,
  fondoFinal,
  onFondoFinal,
  onDespues,
  prenda = null,
  combinacion = null,
  combinaciones,
}: Props) {
  const [mapa, setMapa] = useState<MapaDeHilos>(() => inicial ?? mapaVacio());
  /* Encadenado, el estudio puede abrirse mientras el sistema aún lee los
   * hilos: la lectura se adopta al llegar, sólo si nadie ha tocado nada. */
  const tocado = useRef(false);
  useEffect(() => {
    if (inicial && !tocado.current) setMapa((m) => (m.areas.length === 0 ? inicial : m));
  }, [inicial]);
  const [activo, setActivo] = useState<HiloActivo | null>(null);
  /* EL HILO ENFOCADO (2026-12-14): tocar un color del logotipo sin hilo activo
   * no pinta nada: enfoca la ficha de ese hilo y abre sus parecidos. Es sólo
   * vista; pintar sigue pidiendo activar un hilo. */
  const [enfocado, setEnfocado] = useState<string | null>(null);
  const [zonaSuelta, setZonaSuelta] = useState<string | null>(null);
  const refLista = useRef<HTMLUListElement>(null);
  const [anuncio, setAnuncio] = useState("");
  const [recien, setRecien] = useState<string | null>(null);
  const [motivo, setMotivo] = useState<string | null>(null);
  /* Herramientas del escenario: sólo vista, nada viaja al pedido. */
  const [zoom, setZoom] = useState<number>(1);
  const [fondoVista, setFondoVista] = useState<Fondo>("cuadros");
  const fondo: Fondo = onFondoFinal ? DE_FINAL[fondoFinal ?? "transparente"] : fondoVista;
  const setFondo = (f: Fondo) => {
    if (onFondoFinal) onFondoFinal(A_FINAL[f]);
    else setFondoVista(f);
  };
  /* El hilo bajo el dedo o el puntero: se asoma en la imagen sin activarlo. */
  const [asomado, setAsomado] = useState<string | null>(null);

  /* DESHACER (comentario 23, P23-R5): el historial de `hilos-mapa`, un paso
   * por cambio. Nace con el mapa anterior al primer cambio. */
  const [historial, setHistorial] = useState<HistorialDeMapa | null>(null);
  const cambiar = (m: MapaDeHilos) => {
    if (bloqueo) return;
    tocado.current = true;
    setHistorial((h) => conPaso(h ?? { pasos: [mapa] }, m));
    setMapa(m);
    onMapa(m);
  };
  const deshacer = () => {
    if (bloqueo || !historial || !hayQueDeshacer(historial)) return;
    const h = deshacerPaso(historial);
    const m = mapaActual(h);
    setHistorial(h);
    setMapa(m);
    onMapa(m);
    setUltimo(null);
    anunciar("Deshecho: el último cambio de hilo se revirtió.");
  };

  /* EL SELECTOR ÚNICO (P23-R2): la zona que se está escogiendo. */
  const [selector, setSelector] = useState<{ zona: string; contraste: boolean } | null>(null);
  const [recientes, setRecientes] = useState<string[]>(() => leerRecientes(almacen()));
  /* Tras asignar una zona: las demás del mismo color, para «usar en todas». */
  const [ultimo, setUltimo] = useState<{
    zonas: string[];
    hilo: { clave: string; nombre: string; rgb: string };
  } | null>(null);
  const [guardado, setGuardado] = useState(false);

  /* LA PREVIA DEL ESTUDIO ES EL ARTE RECOLOREADO (Diego, 2026-11-16 y
   * 2026-12-14: «el cambio se ve en la previa»). Antes el estudio enseñaba
   * `srcVista` tal cual y el hilo elegido aquí sólo se veía en las pantallas
   * siguientes. Es el MISMO recoloreado, con la misma caché, del que sale el
   * JPG del NT (`arteConHilosListo`): lo sugerido no recolorea. El gotero
   * sigue leyendo las zonas de `srcLimpio`, que no se toca. */
  useArtesConHilos();
  /* LO SUGERIDO TAMBIÉN SE PINTA (comentario 23, P23-R3): la previa del
   * estudio enseña lo que se va a bordar desde el inicio. Sólo la vista: el
   * mapa del pedido y el JPG del NT siguen con `mapa` tal cual. */
  const mapaDeLaPrevia = useMemo(() => mapaParaLaPrevia(mapa), [mapa]);
  const vista = arteConHilos(srcVista, mapaDeLaPrevia) ?? srcVista;

  const hilos = useMemo(() => hilosParaElNt(mapa), [mapa]);
  const ficha = useMemo(() => fichaDeHilos(mapa), [mapa]);
  const avisos = useMemo(
    () => avisosMedibles(mapa).filter((a) => !AVISOS_QUE_NO_SE_ENSENAN.has(a.id)),
    [mapa],
  );
  const resaltar = useMemo(
    () =>
      ficha.find((r) => r.clave === (asomado ?? activo?.clave ?? enfocado))?.zonas ??
      (zonaSuelta && !asomado && !activo ? [zonaSuelta] : []),
    [ficha, activo, asomado, enfocado, zonaSuelta],
  );
  /* La ficha enfocada se trae a la vista dentro de su lista (nunca la página). */
  useEffect(() => {
    if (!enfocado) return;
    const li = refLista.current?.querySelector<HTMLElement>(`[data-enfocado="si"]`);
    li?.scrollIntoView({ block: "nearest", behavior: sinMovimiento() ? "auto" : "smooth" });
  }, [enfocado]);
  const claves = useMemo(() => hilos.map((h) => h.clave), [hilos]);
  const enElMapa = useMemo(() => new Set(claves), [claves]);
  const reglas = useMemo(() => {
    const v = validarPaleta(mapa, contexto);
    return { ...v, avisos: v.avisos.filter((a) => !AVISOS_QUE_NO_SE_ENSENAN.has(a.id)) };
  }, [mapa, contexto]);
  const huerfanas = areasHuerfanas(mapa).filter((a) => a.poblacion > 0);

  /** null si se puede; si no, el motivo con su cita corta. */
  const motivoDe = (h: HiloDelCatalogo): string | null => {
    if (enElMapa.has(h.clave)) return null;
    const d = puedeAgregarHilo(claves, h, contexto);
    return d.ok ? null : `${d.motivo} (${d.cita})`;
  };

  const anunciar = (t: string) => setAnuncio(t);

  const agregar = (h: HiloDelCatalogo) => {
    const m = motivoDe(h);
    if (m) {
      setMotivo(m);
      anunciar(`No se puede agregar ${h.clave}: ${m}`);
      return;
    }
    const d = puedeAgregarHilo(claves, h, contexto);
    setMotivo(null);
    cambiar(agregarHilo(mapa, h));
    setActivo({ clave: h.clave, nombre: h.nombre, rgb: h.rgb });
    setRecien(h.clave);
    anunciar(
      `${h.clave} ${h.nombre} agregado y activo: toca la imagen para ponerlo.` +
        (d.ok && d.avisos.length ? ` Ojo: ${d.avisos.join(" ")}` : ""),
    );
  };

  const elegir = (h: HiloActivo) => {
    setActivo(h);
    setEnfocado(h.clave);
    setZonaSuelta(null);
    setMotivo(null);
    anunciar(`Hilo activo: ${h.clave} ${h.nombre}. Toca la zona donde va.`);
  };

  /* QUITAR UN HILO PREGUNTA (Diego, 2026-10-16): aquí no hay Deshacer y sus
   * zonas se quedan sin hilo. En `MapaDeHilos` no se pregunta: ahí Deshacer
   * lo revierte de un toque. */
  const [porQuitar, setPorQuitar] = useState<string | null>(null);
  const quitar = (clave: string) => {
    cambiar(quitarHilo(mapa, clave));
    if (activo?.clave === clave) setActivo(null);
    if (enfocado === clave) setEnfocado(null);
    anunciar(`${clave} quitado. Sus zonas quedan sin hilo.`);
  };

  const tocar = ({ area }: Toque) => {
    if (!area) {
      anunciar("Eso es el fondo: no lleva hilo.");
      return;
    }
    if (!activo) {
      /* SELECCIÓN DIRECTA: el color tocado enfoca su hilo, sin pintar, y
       * abre el selector de esa zona (comentario 23, P23-R3). */
      abrirSelector(area.id);
      if (area.hiloClave) {
        setZonaSuelta(null);
        setEnfocado(area.hiloClave);
        anunciar(
          `${area.hiloClave} ${area.hiloNombre ?? ""}: elige uno parecido para cambiarlo o déjalo así.`,
        );
      } else {
        setEnfocado(null);
        setZonaSuelta(area.id);
        anunciar("Esa zona todavía no tiene hilo: elige uno de la ficha o del catálogo y tócala.");
      }
      return;
    }
    setZonaSuelta(null);
    if (!enElMapa.has(activo.clave)) {
      const h = POR_CLAVE.get(activo.clave);
      const m = h ? motivoDe(h) : null;
      if (m) {
        setMotivo(m);
        anunciar(`No se puede usar ${activo.clave}: ${m}`);
        return;
      }
    }
    cambiar(asignarHilo(mapa, area.id, activo));
    setRecien(activo.clave);
    anunciar(`Zona puesta con ${activo.clave} ${activo.nombre}.`);
  };

  /** Cambia el hilo de TODAS las zonas de un renglón por una alternativa de la
   *  carta. Pasa por las mismas reglas del ERP que el buscador. */
  const cambiarPor = (r: RenglonDeFicha, alt: HiloCandidato) => {
    const h = POR_CLAVE.get(alt.clave);
    if (!h) return;
    const m = motivoDe(h);
    if (m) {
      setMotivo(m);
      anunciar(`No se puede usar ${alt.clave}: ${m}`);
      return;
    }
    const nuevo = r.zonas.reduce((acc, id) => asignarHilo(acc, id, h), mapa);
    cambiar(nuevo);
    /* Si se venía pintando, se sigue pintando con el nuevo; si sólo estaba
     * enfocado (toque directo), el cambio no deja ningún hilo «cargado». */
    if (activo) setActivo({ clave: h.clave, nombre: h.nombre, rgb: h.rgb });
    setEnfocado(h.clave);
    setRecien(h.clave);
    setMotivo(null);
    anunciar(`${r.clave} cambiado por ${h.clave} ${h.nombre}.`);
  };

  function abrirSelector(zona: string, contraste = false) {
    if (bloqueo) return;
    setSelector({ zona, contraste });
  }

  /** UN TOQUE ASIGNA Y CIERRA (P23-R2). Pasa por las reglas del ERP. */
  const asignarEnZona = (h: { clave: string; nombre: string; rgb: string }) => {
    if (!selector) return;
    const cat = POR_CLAVE.get(h.clave);
    const m = cat ? motivoDe(cat) : null;
    if (m) {
      setMotivo(m);
      anunciar(`No se puede usar ${h.clave}: ${m}`);
      return;
    }
    const mismas = zonasDelMismoColor(mapa, selector.zona).filter((z) => z !== selector.zona);
    cambiar(asignarHilo(mapa, selector.zona, h));
    setRecientes(guardarReciente(almacen(), h.clave));
    setUltimo(mismas.length > 0 ? { zonas: mismas, hilo: h } : null);
    setRecien(h.clave);
    setEnfocado(h.clave);
    setMotivo(null);
    setGuardado(false);
    setSelector(null);
    anunciar(`Zona puesta con ${h.clave} ${h.nombre}.`);
  };

  const usarEnTodasLasZonas = () => {
    if (!ultimo) return;
    cambiar(usarEnTodas(mapa, ultimo.zonas, ultimo.hilo));
    anunciar(`${ultimo.hilo.clave} puesto en todas las zonas de ese color.`);
    setUltimo(null);
  };

  /* LA TELA (P23-R5): el tono se compara contra los hilos del mapa. */
  const alertas = useMemo(() => alertasDeTono(mapa, prenda), [mapa, prenda]);
  const zonaDe = (clave: string) => ficha.find((r) => r.clave === clave)?.zonas[0] ?? null;

  const muestras = useMemo(
    () => mapa.areas.filter((a) => a.poblacion > 0).sort((a, b) => b.poblacion - a.poblacion),
    [mapa],
  );
  const areaDelSelector = selector ? mapa.areas.find((a) => a.id === selector.zona) : undefined;
  const opciones = useMemo(() => {
    if (!areaDelSelector) return [];
    return selector?.contraste && prenda?.tono
      ? opcionesQueContrastan(areaDelSelector, prenda.tono)
      : opcionesDelSelector(areaDelSelector);
  }, [areaDelSelector, selector?.contraste, prenda?.tono]);

  const bloqueada = reglas.bloqueos.length > 0;
  /* LOS TRES ESTADOS, CONTADOS: elegido (puesto a mano o agregado), sugerido
   * (lo leyó el sistema) y sin elegir (zonas sin hilo). */
  const esAMano = (clave: string) =>
    mapa.areas.some((a) => a.hiloClave === clave && a.origen === "manual");
  const sugeridos = ficha.filter((r) => r.nivel && !esAMano(r.clave)).length;
  const elegidos = ficha.length - sugeridos;

  return (
    <section className="hl-seccion" aria-labelledby="hl-titulo" data-testid="seccion-hilos">
      <header className="hl-cabeza">
        <div>
          <p className="hl-ceja">
            Estudio de hilos
            {combinacion != null && (
              <span className="hl-combi-activa" data-testid="hilos-combinacion-activa">
                Editando · <b>{combinacion}</b>
              </span>
            )}
          </p>
          <h2 id="hl-titulo" className="hl-h2">
            {onDespues ? "Ahora, los hilos de tu logotipo" : "Los hilos"}
          </h2>
          <p className="hl-resumen tabular-nums" data-testid="hilos-resumen">
            {hilos.length} {hilos.length === 1 ? "color" : "colores"} ·{" "}
            {medidaCm ? (
              `${cm(medidaCm.ancho)} × ${cm(medidaCm.alto)} cm`
            ) : (
              <span className="hl-resumen__falta">la medida se elige en el tamaño</span>
            )}
          </p>
        </div>
        {/* SENCILLO (Diego, 2026-10-20: «formal, profesional, sin
         * complicarte»): sólo la cuenta contra el tope del ERP (12). */}
        <ul className="hl-estados tabular-nums" data-testid="hilos-estados">
          <li className="hl-estado" data-estado="elegido" data-cuenta={elegidos}>
            <span className="hl-estado__n" key={elegidos}>
              {elegidos}
            </span>{" "}
            {elegidos === 1 ? "elegido" : "elegidos"}
          </li>
          <li className="hl-estado" data-estado="sugerido" data-cuenta={sugeridos}>
            <span className="hl-estado__n" key={sugeridos}>
              {sugeridos}
            </span>{" "}
            {sugeridos === 1 ? "sugerido" : "sugeridos"}
          </li>
          <li className="hl-estado" data-estado="sin-elegir" data-cuenta={huerfanas.length}>
            <span className="hl-estado__n" key={huerfanas.length}>
              {huerfanas.length}
            </span>{" "}
            sin elegir
          </li>
        </ul>
        <span
          className="hl-contador tabular-nums"
          data-lleno={claves.length >= MAX_HILOS_ERP ? "si" : "no"}
          data-testid="hilos-contador"
          aria-label={`${claves.length} de ${MAX_HILOS_ERP} hilos`}
        >
          {claves.length}/{MAX_HILOS_ERP}
        </span>
      </header>

      {bloqueo && (
        <p className="hl-aviso" role="note" data-testid="hilos-bloqueados">
          {bloqueo}
        </p>
      )}
      <fieldset disabled={Boolean(bloqueo)} className="contents disabled:opacity-50">
        {mapa.catalogoDemo && (
          <p className="hl-aviso" data-testid="hilos-aviso-demo">
            Las claves propuestas salen de un catálogo de prueba: confírmalas en la carta IRIS.
          </p>
        )}

        <div className="hl-cuerpo">
          <div className="hl-izq">
            {/* ESTUDIO LIMPIO (v44 · P6): acercar y fondo son ocasionales; la
             * rueda y el pellizco siguen acercando. */}
            <MasOpciones testid="mas-opciones-hilos-vista" etiqueta="Zoom y fondo">
              <div className="hl-barra" role="toolbar" aria-label="Herramientas de la vista">
                <div className="hl-barra__grupo" role="group" aria-label="Acercar">
                  {ACERCAMIENTOS.map((z) => (
                    <button
                      key={z}
                      type="button"
                      className="hl-barra__boton tabular-nums"
                      aria-pressed={zoom === z}
                      onClick={() => setZoom(z)}
                      data-testid={`hilos-zoom-${z}`}
                    >
                      {z === 1 ? "Ajustar" : `${z}×`}
                    </button>
                  ))}
                  {/* Paso fino, además de rueda y pellizco (2026-10-24). */}
                  <button
                    type="button"
                    className="hl-barra__boton tabular-nums"
                    aria-label="Alejar"
                    disabled={zoom <= ZOOM_MIN}
                    onClick={() => setZoom((z) => Math.max(ZOOM_MIN, z - 0.5))}
                    data-testid="hilos-alejar"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="hl-barra__boton tabular-nums"
                    aria-label="Acercar"
                    disabled={zoom >= ZOOM_MAX}
                    onClick={() => setZoom((z) => Math.min(ZOOM_MAX, z + 0.5))}
                    data-testid="hilos-acercar"
                  >
                    +
                  </button>
                </div>
                <div
                  className="hl-barra__grupo"
                  role="group"
                  aria-label={onFondoFinal ? "Fondo del logotipo" : "Fondo de la vista"}
                  data-fondo-final={onFondoFinal ? (fondoFinal ?? "transparente") : undefined}
                  data-testid="hilos-fondos"
                >
                  {FONDOS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className="hl-barra__boton"
                      aria-pressed={fondo === f.id}
                      onClick={() => setFondo(f.id)}
                      data-testid={`hilos-fondo-${f.id}`}
                      data-fondo-final={onFondoFinal ? A_FINAL[f.id] : undefined}
                    >
                      <span className="hl-barra__muestra" data-fondo={f.id} aria-hidden="true" />
                      {f.que}
                    </button>
                  ))}
                </div>
              </div>
            </MasOpciones>
            <EscenarioDelLogo zoom={zoom} onZoom={setZoom} fondo={fondo}>
              <Gotero
                srcVista={vista}
                srcLimpio={srcLimpio}
                mapa={mapa}
                activo={activo}
                onTocar={tocar}
                resaltar={resaltar}
              />
            </EscenarioDelLogo>
            {/* LAS MUESTRAS (comentario 23, P23-R1): un color detectado por
             * muestra, con el hilo que lleva. Tocarla abre el selector. */}
            {muestras.length > 0 && (
              <ul className="hl-muestras" aria-label="Colores del logotipo" data-testid="muestras-de-hilos">
                {muestras.map((a, i) => {
                  const hilo = a.hiloRgb ?? `rgb(${a.color.r}, ${a.color.g}, ${a.color.b})`;
                  return (
                    <li key={a.id} style={{ ["--i" as string]: i }} className="hl-muestra-li">
                      <button
                        type="button"
                        className="hl-muestra"
                        data-sin-hilo={a.hiloClave ? "no" : "si"}
                        data-abierta={selector?.zona === a.id ? "si" : "no"}
                        onClick={() => abrirSelector(a.id)}
                        onPointerEnter={() => a.hiloClave && setAsomado(a.hiloClave)}
                        onPointerLeave={() => setAsomado(null)}
                        aria-label={`Color ${i + 1}: ${a.hiloClave ? `${a.hiloClave} ${a.hiloNombre ?? ""}` : "sin hilo"}. Cambiar hilo`}
                        data-testid={`muestra-${a.id}`}
                      >
                        <span className="hl-muestra__pareja" aria-hidden="true">
                          <span
                            className="hl-muestra__arte"
                            style={{ background: `rgb(${a.color.r}, ${a.color.g}, ${a.color.b})` }}
                          />
                          <span
                            key={a.hiloClave ?? "nada"}
                            className="hl-muestra__hilo"
                            style={{ ["--hebra" as string]: hilo }}
                          />
                        </span>
                        <span className="hl-muestra__txt">
                          <span className="hl-mono">{a.hiloClave ?? "—"}</span>
                          <span className="hl-muestra__nombre">
                            {a.hiloClave
                              ? (POR_CLAVE.get(a.hiloClave)?.erp?.nombre ?? a.hiloNombre)
                              : "Sin hilo"}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="hl-acciones" role="group" aria-label="Acciones de hilo">
              {ultimo && (
                <button
                  type="button"
                  className="hl-boton hl-boton--suave"
                  onClick={usarEnTodasLasZonas}
                  data-testid="hilos-usar-en-todas"
                >
                  Usar este hilo en todas las zonas de este color
                  <span className="hl-mono"> · {ultimo.hilo.clave}</span>
                </button>
              )}
              <button
                type="button"
                className="hl-boton hl-boton--suave"
                disabled={!historial || !hayQueDeshacer(historial)}
                onClick={deshacer}
                data-testid="hilos-deshacer"
              >
                Deshacer
              </button>
            </div>
            {alertas.length > 0 && (
              <ul className="hl-alertas" data-testid="hilos-alerta-tono">
                {alertas.map((al) => (
                  <li key={al.clave} className="hl-alerta" data-clave={al.clave}>
                    <span>
                      <span className="hl-mono">{al.clave}</span> · {al.texto}
                    </span>
                    {zonaDe(al.clave) && (
                      <button
                        type="button"
                        className="hl-alerta__salida"
                        onClick={() => abrirSelector(zonaDe(al.clave)!, true)}
                        data-testid={`hilos-contraste-${al.clave}`}
                      >
                        {al.salida}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="hl-activo" data-testid="hilos-activo">
              {activo ? (
                <>
                  <Miniatura rgb={activo.rgb} />
                  <span className="hl-activo__txt">
                    Pintando con <b className="tabular-nums">{activo.clave}</b> {activo.nombre}:
                    toca la zona donde va
                  </span>
                  <button
                    type="button"
                    className="hl-activo__soltar"
                    onClick={() => {
                      setActivo(null);
                      anunciar("Listo: ya no se pinta con ningún hilo.");
                    }}
                    data-testid="hilos-soltar"
                  >
                    Dejar de pintar
                  </button>
                </>
              ) : (
                "Toca un color del logotipo o su ficha para cambiar el hilo."
              )}
            </p>
          </div>

          <div className="hl-der">
            <section aria-labelledby="hl-ident" className="hl-panel" data-testid="ficha-de-hilos">
              <h3 id="hl-ident" className="hl-h3">
                Ficha técnica de hilos
              </h3>
              {ficha.length === 0 ? (
                <EstadoVacio
                  compacto
                  titulo="El sistema no identificó hilos. Agrégalos desde el catálogo."
                />
              ) : (
                <ul
                  ref={refLista}
                  className="hl-lista hl-lista--ficha"
                  role="listbox"
                  aria-label="Hilos del logotipo"
                >
                  {ficha.map((r) => {
                    const cat = POR_CLAVE.get(r.clave);
                    const esActivo = activo?.clave === r.clave;
                    const aMano = esAMano(r.clave);
                    const esEnfocado = !esActivo && enfocado === r.clave;
                    return (
                      <li
                        key={`${r.clave}-${recien === r.clave ? "n" : "v"}`}
                        style={{ ["--i" as string]: ficha.indexOf(r) }}
                        onPointerEnter={() => setAsomado(r.clave)}
                        onPointerLeave={() => setAsomado(null)}
                        role="option"
                        aria-selected={esActivo}
                        className="hl-chip hl-renglon"
                        data-activo={esActivo ? "si" : "no"}
                        data-enfocado={esActivo || enfocado === r.clave ? "si" : "no"}
                        data-estado={r.nivel && !aMano ? "sugerido" : "elegido"}
                        data-nivel={aMano ? "mano" : (r.nivel ?? "mano")}
                        data-testid={`hilo-${r.clave}`}
                      >
                        <button
                          type="button"
                          className="hl-chip__usar"
                          onClick={() => elegir({ clave: r.clave, nombre: r.nombre, rgb: r.rgb })}
                          aria-label={`Ver dónde va ${r.clave} ${r.nombre} y activarlo`}
                        >
                          <span className="hl-carrete-vivo" aria-hidden="true">
                            <Hebra rgb={r.rgb} />
                          </span>
                          <span className="hl-chip__txt">
                            <span className="hl-renglon__linea">
                              <span className="hl-chip__clave hl-mono">{r.clave}</span>
                              {/* Una zona puesta a mano manda sobre la confianza
                               * del sistema: ya no es una propuesta. */}
                              {r.nivel && !aMano ? (
                                <span
                                  className="hl-nivel"
                                  data-nivel={r.nivel}
                                  data-testid={`nivel-${r.clave}`}
                                  title={
                                    r.deltaE != null ? `ΔE00 ${r.deltaE.toFixed(1)}` : undefined
                                  }
                                >
                                  {ETIQUETA_DEL_NIVEL[r.nivel]}
                                </span>
                              ) : (
                                <span className="hl-nivel" data-nivel="mano">
                                  {aMano ? "A mano" : "Agregado"}
                                </span>
                              )}
                            </span>
                            <span className="hl-chip__nombre">{cat?.erp?.nombre ?? r.nombre}</span>
                            <span className="hl-chip__meta tabular-nums">
                              {r.zonas.length === 0 ? "Sin zona" : null}
                              {hilos.find((h) => h.clave === r.clave)?.cveColor == null && (
                                <> · sin clave del ERP</>
                              )}
                            </span>
                            {cat?.rgbSospechoso && (
                              <span className="hl-sello">Color por confirmar</span>
                            )}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="hl-chip__quitar"
                          onClick={() => setPorQuitar(r.clave)}
                          aria-label={`Quitar ${r.clave}`}
                          data-testid={`quitar-${r.clave}`}
                        >
                          ×
                        </button>
                        {(esActivo || esEnfocado) &&
                          r.alternativas.length > 0 &&
                          r.zonas.length > 0 && (
                            <div
                              className="hl-alternativas"
                              data-testid={`alternativas-${r.clave}`}
                            >
                              <span className="hl-alternativas__titulo">Cambiar por:</span>
                              {r.alternativas.map((alt, j) => (
                                <button
                                  key={alt.clave}
                                  type="button"
                                  className="hl-alternativa"
                                  style={{ ["--j" as string]: j }}
                                  onClick={() => cambiarPor(r, alt)}
                                  onPointerDown={(e) => e.stopPropagation()}
                                  aria-label={`Cambiar ${r.clave} por ${alt.clave} ${alt.nombre}`}
                                  data-testid={`cambiar-por-${alt.clave}`}
                                >
                                  <Miniatura rgb={alt.rgb} />
                                  <span className="hl-alternativa__txt">
                                    <span className="hl-mono">{alt.clave}</span>
                                    <span className="hl-alternativa__nombre">
                                      {POR_CLAVE.get(alt.clave)?.erp?.nombre ?? alt.nombre}
                                    </span>
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {huerfanas.length > 0 && (
                <p className="hl-aviso" data-testid="hilos-huerfanas">
                  <span className="tabular-nums">{huerfanas.length}</span>{" "}
                  {huerfanas.length === 1 ? "zona sin hilo" : "zonas sin hilo"}:{" "}
                  {huerfanas.map((a) => (
                    <span
                      key={a.id}
                      className="hl-punto"
                      /* El color leído del arte es dato: se pinta tal cual. */
                      style={{ background: `rgb(${a.color.r}, ${a.color.g}, ${a.color.b})` }}
                    />
                  ))}
                </p>
              )}
            </section>

            {/* El catálogo completo, a un toque (v44 · P6): la ficha de arriba
             * ya trae los hilos detectados. */}
            <MasOpciones testid="mas-opciones-hilos-catalogo" etiqueta="Agregar hilo del catálogo">
              <BuscadorDeHilos
                activo={activo?.clave ?? null}
                enElMapa={enElMapa}
                onElegir={(h) => elegir({ clave: h.clave, nombre: h.nombre, rgb: h.rgb })}
                onAgregar={agregar}
                motivoDe={motivoDe}
              />
            </MasOpciones>

            {combinaciones && <div className="hl-combinaciones">{combinaciones}</div>}

            {avisos.length > 0 && (
              <ul className="hl-reglas" data-testid="hilos-avisos-medibles">
                {avisos.map((a) => (
                  <li key={a.id} className="hl-regla hl-regla--aviso" data-aviso={a.id}>
                    {a.que}
                  </li>
                ))}
              </ul>
            )}

            {(reglas.bloqueos.length > 0 || reglas.avisos.length > 0 || motivo) && (
              <ul className="hl-reglas" data-testid="hilos-reglas">
                {motivo && <li className="hl-regla hl-regla--bloqueo">{motivo}</li>}
                {reglas.bloqueos.map((b) => (
                  <li key={b.id} className="hl-regla hl-regla--bloqueo">
                    {b.que} <span className="hl-cita">{b.cita}</span>
                  </li>
                ))}
                {reglas.avisos.map((a) => (
                  <li key={a.id} className="hl-regla hl-regla--aviso">
                    {a.que}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <p className="hl-sr" aria-live="polite" data-testid="hilos-anuncio">
          {anuncio}
        </p>

        {hilos.some((h) => esEstimado(POR_CLAVE.get(h.clave))) && (
          <p className="hl-nota" data-testid="hilos-aviso-estimado">
            {AVISO_ESTIMADO}
          </p>
        )}

        <footer className="hl-pie">
          <button type="button" className="hl-boton" onClick={onVolver} data-testid="hilos-volver">
            Volver
          </button>
          <div className="hl-pie__der">
            {onDespues && (
              <button
                type="button"
                className="hl-boton hl-boton--despues"
                onClick={onDespues}
                data-testid="hilos-despues"
              >
                Elegir después
              </button>
            )}
            {bloqueada && (
              <span className="hl-motivo" data-testid="hilos-por-que-no">
                {reglas.bloqueos[0]!.que}
              </span>
            )}
            {/* GUARDAR SE QUEDA, CONTINUAR AVANZA (C44, P23-R7). Cada cambio
             * ya se escribe con `onMapa`; guardar lo confirma sin salir. */}
            <button
              type="button"
              className="hl-boton"
              disabled={Boolean(bloqueo)}
              onClick={() => {
                onMapa(mapa);
                setGuardado(true);
                anunciar("Cambios de hilo guardados.");
              }}
              data-testid="hilos-guardar"
              data-guardado={guardado ? "si" : "no"}
            >
              {guardado ? "Guardado" : "Guardar cambios"}
            </button>
            <button
              type="button"
              className="hl-boton hl-boton--primario"
              disabled={bloqueada}
              onClick={() => {
                onMapa(mapa);
                onContinuar();
              }}
              data-testid="hilos-continuar"
            >
              {etiquetaContinuar}
            </button>
          </div>
        </footer>
        {selector && areaDelSelector && (
          <SelectorDeHilo
            area={areaDelSelector}
            titulo={
              selector.contraste
                ? "Hilos que sí se ven sobre la tela"
                : areaDelSelector.hiloClave
                  ? `Cambiar ${areaDelSelector.hiloClave} ${areaDelSelector.hiloNombre ?? ""}`
                  : "Escoge el hilo de este color"
            }
            opciones={opciones}
            recientes={recientes}
            enElMapa={enElMapa}
            motivoDe={motivoDe}
            onElegir={asignarEnZona}
            onCerrar={() => setSelector(null)}
          />
        )}
        {porQuitar && (
          <ConfirmarAccion
            titulo={`¿Quitar el hilo ${porQuitar}? Sus zonas se quedan sin hilo.`}
            detalle="Para recuperarlo habrá que agregarlo y volver a tocar cada zona."
            seguro="Conservar el hilo"
            destruir="Quitar el hilo"
            onCancelar={() => setPorQuitar(null)}
            onConfirmar={() => {
              quitar(porQuitar);
              setPorQuitar(null);
            }}
          />
        )}
      </fieldset>
    </section>
  );
}
