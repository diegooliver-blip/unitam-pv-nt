import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Check, ChevronDown, RotateCcw, Search, TriangleAlert, X } from "lucide-react";
import { distanciaRgb, type Hilo, type Rgb } from "@/lib/logo-compilador";
import { leerColoresDelArte } from "@/lib/leer-colores";
import { MAX_HILOS } from "@/lib/limites-logo";
import {
  areasHuerfanas,
  asignarHilo,
  buscarHilo,
  conPaso,
  confirmarMapa,
  deshacer,
  faltaParaConfirmar,
  hayQueDeshacer,
  historialNuevo,
  mapaActual,
  sePuedeConfirmar,
  type AreaDelLogo,
  type HistorialDeMapa,
  type MapaDeHilos as Mapa,
} from "@/lib/hilos-mapa";
import {
  CATALOGO_PARA_BUSCAR,
  AVISO_BUSQUEDA,
  AVISO_SUGERENCIA,
  CUANTOS_DISPONIBLES,
} from "@/lib/catalogo-hilos";
import { familiaDeHilo, posicionEnLaCarta } from "@/lib/familia-de-hilo";
import { EstadoVacio } from "@/components/estados/EstadoVacio";

/* El mapa de hilos: lo que el sistema propone y lo que la trabajadora corrige.
 *
 * Hoy el ERP propone UN color, le atina mal, y hay que pelear con la sugerencia
 * antes de poder decir lo que ya se sabía. Aquí conviven las dos cosas: el
 * sistema lee los colores del arte y propone un hilo por cada uno —con su clave
 * y qué tan seguro está—, y la herramienta manual invierte la carga: ella busca
 * el hilo y toca las áreas que lo llevan.
 *
 * QUÉ ES UN ÁREA. El logotipo se guarda como PNG plano, sin capas ni trazos, así
 * que un área es una región de color de la cuantización. Se toca sobre el
 * dibujo y se selecciona el tono que hay debajo. No se construyó un segundo modo
 * para un formato que la plataforma no maneja.
 *
 * CONFIRMAR EL MAPA NO CONFIRMA EL BORDADO. Los seis taps del flujo con bordado
 * siguen intactos y este no es ninguno de ellos.
 */

type Props = {
  /** El logotipo tal como lo subió el cliente, como data URL. */
  src: string | null;
  /** El logotipo YA AJUSTADO —recortado al formato real del ERP, fondo
   *  transparente—, como data URL. Opcional para no romper a quien todavía
   *  no lo conecta.
   *
   *  POR QUÉ MANDA SOBRE `src` CUANDO ESTÁ. Los colores que hay que proponer
   *  son los del LOGOTIPO, no los del fondo que el ajuste acaba de quitar.
   *  Leer del original es leer justo lo que el recorte decidió que no era el
   *  dibujo: un logotipo azul sobre fondo verde termina proponiendo hilo
   *  verde, que es el defecto que esta prop cierra. Se usa para leer los
   *  colores, para lo que se ve tocable en pantalla y para lo que se toca:
   *  las tres cosas tienen que ser el mismo arte, o un toque sobre el fondo
   *  del original encontraría un área que ya no existe en el ajustado. */
  srcAjustado?: string | null;
  /** EL MISMO ARTE, YA CON EFECTO DE BORDADO. Es lo que se VE; nunca lo que se
   *  mide.
   *
   *  Se pidió ver aquí el logotipo bordado de verdad y no un recorte plano: es
   *  en esta pantalla donde se eligen los hilos, y elegirlos mirando un dibujo
   *  plano es decidir sobre algo que no se parece al resultado.
   *
   *  PERO LA TEXTURA NO SE MIDE, Y ESA DISTINCIÓN NO ES UN DETALLE. La puntada
   *  agrega luces y sombras POR DISEÑO —ese es su punto—, así que leer colores
   *  sobre ella propondría hilos de tonos que nadie pidió: los invento el
   *  relieve, no el logotipo. Por eso la lectura de paleta y el pixel que se
   *  toca salen de `srcAjustado`, el arte limpio, mientras que lo que se
   *  dibuja en pantalla sale de aquí. Dos imágenes, dos usos. */
  srcBordado?: string | null;
  onMapa?: (mapa: Mapa) => void;
  /** `true` cuando el panel tiene la pantalla entera para él.
   *
   * No se deduce del viewport a propósito. Dentro del paso 3 este panel abre a
   * pantalla completa, pero en `/logotipo` vive en una columna de 768 px con el
   * mismo viewport: un `lg:` habría metido tres columnas en el ancho de dos y
   * las habría encimado. Quien monta el panel es el único que sabe cuánto
   * espacio le está dando. */
  amplio?: boolean;
  /** El mapa que ya se leyó al recibir el arte.
   *
   * Existe para no repetir trabajo ni pedirlo dos veces: cuando el cliente sube
   * el logotipo el sistema YA leyó sus colores, así que el estudio abre con el
   * mapa puesto. Tocar "leer los colores" aquí vuelve a ser lo que debe ser —un
   * rehacer, no un empezar—. */
  inicial?: Mapa | null;
};

/** Debajo de esto un toque cayó en el fondo transparente, no en el logotipo.
 *  Mismo valor que `colorthief.ts` usa para descartar píxeles al leer la
 *  paleta (`a >= 125`): un solo criterio de "esto ya no es tinta". */
const UMBRAL_ALFA_TOCABLE = 125;

/** Un control de un toque —quitar hilo, poner la sugerencia— que vive DENTRO
 *  de la tarjeta-botón de un área.
 *
 *  POR QUÉ NO ES UN `<button>`. HTML no admite un botón dentro de otro botón,
 *  y la tarjeta completa ya es ese botón: es el que las pruebas de extremo a
 *  extremo ubican por posición (`li button`) para elegir el área. Convertir
 *  la tarjeta en un `<div>` para poder anidar botones de verdad habría
 *  cambiado cuántos `<button>` hay por área y roto esas pruebas. Este control
 *  repite lo que un botón necesita —foco, rol, Enter y Espacio— sin anidar la
 *  etiqueta, y corta la burbuja del clic para que el toque no dispare también
 *  la selección del área. */
function TapDeUnToque({
  etiqueta,
  onTap,
  children,
  testId,
  className = "",
}: {
  etiqueta: string;
  onTap: () => void;
  children: ReactNode;
  testId?: string;
  className?: string;
}) {
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={etiqueta}
      data-testid={testId}
      onClick={(e) => {
        e.stopPropagation();
        onTap();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          onTap();
        }
      }}
      className={`inline-flex cursor-pointer items-center justify-center text-[11px] font-semibold ${className}`}
    >
      {children}
    </span>
  );
}

export function MapaDeHilos({
  src,
  srcAjustado = null,
  srcBordado = null,
  onMapa,
  amplio = false,
  inicial = null,
}: Props) {
  const [historial, setHistorial] = useState<HistorialDeMapa | null>(null);
  const [termino, setTermino] = useState("");
  const [hiloElegido, setHiloElegido] = useState<Hilo | null>(null);
  const [areaElegida, setAreaElegida] = useState<string | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  /* AYUDA QUE SE LEE UNA VEZ EN LA VIDA. Cerrada por defecto: el porqué de
   * "un área no siempre es un hilo" no hace falta imprimirlo cada vez que se
   * abre la pantalla, con `.disclose` queda a un toque. */
  const [ayudaAbierta, setAyudaAbierta] = useState(false);
  const imagen = useRef<HTMLImageElement>(null);
  /* El arte SIN textura, montado fuera de la vista: es de donde se leen los
   * pixeles cuando alguien toca. No se enseña, se consulta. */
  const limpia = useRef<HTMLImageElement>(null);

  /* El arte que de verdad se usa: el ajustado cuando llega, el original si
   * todavía no. Un solo nombre para las tres cosas que tienen que coincidir
   * —leer colores, mostrar el dibujo, tocarlo— evita que una se quede
   * mirando el arte viejo mientras las otras dos ya ven el nuevo. */
  const fuente = srcAjustado ?? src;
  /* Lo que se DIBUJA. Si todavía no hay vista bordada —el ajuste no la pudo
   * calcular, o el arte llegó por otro camino—, se cae al arte limpio: mejor
   * enseñar el recorte plano que no enseñar nada. */
  const visible = srcBordado ?? fuente;

  const mapa = historial ? mapaActual(historial) : null;
  /* El primer paso del historial: ahí viven las sugerencias tal como las
   * propuso el sistema, antes de cualquier corrección. Quitar un hilo no
   * borra ese dato —solo dejarlo huérfano en el paso actual—, así que sigue
   * disponible para ofrecerlo de vuelta con un toque. */
  const base = historial ? historial.pasos[0] : null;

  /* EL ECO NO ES UN MAPA NUEVO. Quien monta el panel suele guardar lo que
   * `onMapa` le entrega y devolverlo como `inicial`. Sin distinguir el eco, el
   * efecto de abajo rehacía el historial con él, eso producía otro `mapa`,
   * este efecto lo volvía a emitir, y así sin fin: ~1 500 renders por segundo
   * con la pantalla quieta, y la pantalla entera tirada en cuanto otro efecto
   * de maquetación escribía estado en la misma vuelta (React #185). */
  /* Se compara por CONTENIDO, no por identidad: el padre puede guardar una
   * copia (la elección del pedido se reconstruye en cada cambio) y devolverla
   * como objeto nuevo con los mismos datos. El mapa es chico —áreas y claves—,
   * así que serializarlo cuesta menos que un solo render de más. */
  const ultimoEmitido = useRef<string | null>(null);
  useEffect(() => {
    if (onMapa && mapa) {
      const firma = JSON.stringify(mapa);
      if (firma === ultimoEmitido.current) return;
      ultimoEmitido.current = firma;
      onMapa(mapa);
    }
  }, [mapa, onMapa]);

  /* ── Leer los colores del arte ─────────────────────────────────────────── */
  const leerColores = useCallback(async () => {
    if (!fuente) return;
    setLeyendo(true);
    try {
      /* La MISMA función que corre al recibir el arte. Tener dos lecturas era
       * garantía de que una de las dos se quedara atrás. Corre sobre `fuente`
       * —el ajustado si ya llegó— por la misma razón que todo lo demás en
       * este componente: los colores son del logotipo, no del fondo. */
      const m = await leerColoresDelArte(fuente);
      if (m) {
        setHistorial(historialNuevo(m));
        setAreaElegida(null);
      }
    } finally {
      setLeyendo(false);
    }
  }, [fuente]);

  const fuenteVista = useRef(fuente);
  useEffect(() => {
    const cambioElArte = fuenteVista.current !== fuente;
    fuenteVista.current = fuente;
    if (!cambioElArte && inicial !== null && JSON.stringify(inicial) === ultimoEmitido.current)
      return;
    setHistorial(inicial ? historialNuevo(inicial) : null);
    setAreaElegida(null);
  }, [fuente, inicial]);

  /* La búsqueda SÍ corre sobre el catálogo real: la carta IRIS trae clave y
   * nombre de los 301 hilos. Lo único que le falta es el color. */
  const resultados = useMemo(
    () => buscarHilo(CATALOGO_PARA_BUSCAR, termino).slice(0, 8),
    [termino],
  );

  /* ── Tocar el dibujo para elegir un área ───────────────────────────────── */
  function tocarElLogo(e: React.MouseEvent<HTMLButtonElement>) {
    if (!mapa || !imagen.current) return;
    /* SE TOCA LO QUE SE VE, PERO SE LEE LO LIMPIO.
     *
     * La geometría sale de la imagen visible —que es la bordada, y es sobre la
     * que el dedo apunta—, y el color sale del arte SIN textura. Si se leyera
     * el pixel de la bordada, la luz o la sombra de una puntada decidiría el
     * área: dos toques a un centímetro de distancia, sobre el mismo color del
     * logotipo, caerían en áreas distintas.
     *
     * Las dos imágenes tienen la misma proporción —la bordada es la misma, solo
     * reescalada—, así que la posición RELATIVA se traslada exacta. */
    const el = imagen.current;
    const medidor = limpia.current ?? el;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    const x = Math.floor(px * medidor.naturalWidth);
    const y = Math.floor(py * medidor.naturalHeight);
    const c = document.createElement("canvas");
    c.width = medidor.naturalWidth;
    c.height = medidor.naturalHeight;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(medidor, 0, 0);
    const p = ctx.getImageData(Math.max(0, x), Math.max(0, y), 1, 1).data;
    /* El arte ajustado trae fondo TRANSPARENTE, no blanco ni de ningún otro
     * color: un toque sobre esa transparencia no cayó en ningún color del
     * logotipo. Sin este corte, `p` llega como (0,0,0,0) y el toque se
     * emparejaba con el área más parecida a negro, que nadie pidió. Mismo
     * umbral que ya usa la lectura de paleta del ERP portado
     * (`colorthief.ts`: `a >= 125`), para no inventar uno nuevo. */
    const alfa = p[3] ?? 0;
    if (alfa < UMBRAL_ALFA_TOCABLE) return;
    const color: Rgb = { r: p[0]!, g: p[1]!, b: p[2]! };
    const area = masCercana(mapa.areas, color);
    if (!area) return;
    elegirArea(area.id);
  }

  function elegirArea(id: string) {
    setAreaElegida(id);
    if (hiloElegido && historial) {
      setHistorial(conPaso(historial, asignarHilo(mapaActual(historial), id, hiloElegido)));
    }
  }

  function usarHilo(h: Hilo) {
    setHiloElegido(h);
    if (areaElegida && historial) {
      setHistorial(conPaso(historial, asignarHilo(mapaActual(historial), areaElegida, h)));
    }
  }

  /* ── Quitar y poner un hilo, en un toque ─────────────────────────────────
   *
   * `hilos-mapa.ts` solo expone `asignarHilo`: del lado del dominio, un mapa
   * de hilos se construye asignando, y quitar no tenía una función propia
   * porque nadie la había necesitado. En vez de agregarle a ese archivo una
   * función que un solo componente usa, se arma aquí, con la misma forma
   * exacta que `asignarHilo` deja: confirmado en falso (el mapa cambió) y el
   * área vuelta huérfana. */
  function retirarHilo(m: Mapa, areaId: string): Mapa {
    return {
      ...m,
      confirmado: false,
      areas: m.areas.map((a) =>
        a.id === areaId
          ? {
              ...a,
              hiloClave: null,
              hiloNombre: null,
              hiloRgb: null,
              origen: "sugerido" as const,
              confianza: null,
              deltaE: null,
            }
          : a,
      ),
    };
  }

  /** Quita el hilo de un área, de un toque, desde donde se ve. Pasa por el
   *  historial —igual que asignar— para que Deshacer lo revierta. */
  function quitarHilo(areaId: string) {
    if (!historial) return;
    setHistorial(conPaso(historial, retirarHilo(mapaActual(historial), areaId)));
    setAreaElegida(areaId);
  }

  /** La sugerencia con la que el área nació, antes de que la tocaran. Vive en
   *  el primer paso del historial y no se borra al quitar el hilo: por eso se
   *  puede volver a poner sin abrir el buscador. `null` cuando esa área nunca
   *  tuvo sugerencia —el catálogo no encontró nada— y ahí no hay nada que
   *  ofrecer: no se inventa un hilo que el sistema nunca propuso. */
  function sugerenciaOriginalDe(areaId: string): Hilo | null {
    const original = base?.areas.find((a) => a.id === areaId);
    if (!original || original.hiloClave == null || original.hiloNombre == null) return null;
    return { clave: original.hiloClave, nombre: original.hiloNombre, rgb: original.hiloRgb ?? "" };
  }

  /** Pone de vuelta la sugerencia original, de un toque. Sigue pasando por
   *  `asignarHilo`: es un toque de una persona, así que cuenta como elegido a
   *  mano, no como una sugerencia que se coló sola. */
  function usarSugerencia(areaId: string, hilo: Hilo) {
    if (!historial) return;
    setHistorial(conPaso(historial, asignarHilo(mapaActual(historial), areaId, hilo)));
    setAreaElegida(areaId);
  }

  const huerfanas = mapa ? areasHuerfanas(mapa) : [];
  const faltas = mapa ? faltaParaConfirmar(mapa) : [];
  /* Un hilo por CLAVE, no por área: dos áreas con el mismo cono son un hilo
   * bordado, no dos. `MAX_HILOS` es el tope real del ERP
   * (`AccionesLogotipos.cs:46`), no el `HILOS_SUGERIDOS_MAX` con el que se
   * arma la propuesta automática. */
  const cuantosHilos = mapa
    ? new Set(mapa.areas.map((a) => a.hiloClave).filter((c): c is string => c != null)).size
    : 0;

  return (
    <section
      className="mt-6 rounded-2xl border border-border bg-card p-4"
      data-testid="mapa-de-hilos"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {/* TÍTULO DE MARCA, más grande. Playfair Display a peso 600 —el
           * único que se cargó—, para que el nombre del apartado no compita
           * con el texto de al lado y se sepa dónde arranca la pantalla. */}
          <h2 className="font-marca text-xl font-semibold text-foreground">
            Un hilo por cada área
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">El sistema propone; tú corriges.</p>
        </div>
        <button
          type="button"
          onClick={leerColores}
          disabled={!fuente || leyendo}
          aria-busy={leyendo}
          className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold disabled:opacity-40"
          data-testid="leer-colores"
        >
          {leyendo ? "Leyendo…" : "Leer los colores del logotipo"}
        </button>
      </header>

      {mapa && (
        <p
          className={`mt-3 text-xs font-semibold ${
            cuantosHilos >= MAX_HILOS
              ? "text-destructive"
              : cuantosHilos >= MAX_HILOS - 2
                ? "text-amber-700 dark:text-amber-400"
                : "text-muted-foreground"
          }`}
          data-testid="conteo-hilos"
        >
          {cuantosHilos} de {MAX_HILOS} hilos
          {cuantosHilos >= MAX_HILOS
            ? " — llegaste al tope: quita uno antes de poner otro."
            : cuantosHilos >= MAX_HILOS - 2
              ? ` — quedan ${MAX_HILOS - cuantosHilos}, antes de topar los ${MAX_HILOS}.`
              : ""}
        </p>
      )}

      <p
        className="mt-3 rounded-xl border border-border bg-background p-3 text-xs text-muted-foreground"
        data-testid="aviso-catalogo-real"
      >
        {AVISO_BUSQUEDA}
      </p>

      {AVISO_SUGERENCIA !== "" && (
        <p
          className="mt-2 flex gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
          data-testid="aviso-catalogo-demo"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{AVISO_SUGERENCIA}</span>
        </p>
      )}

      {mapa && (
        <div
          className={`mt-4 grid gap-4 ${
            amplio
              ? "sm:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)_minmax(0,340px)]"
              : "sm:grid-cols-[minmax(0,240px)_minmax(0,1fr)]"
          }`}
        >
          {/* ── El dibujo, tocable ────────────────────────────────────── */}
          <div className="min-w-0">
            {/* TÍTULO DE HERRAMIENTA, EN UNA LÍNEA. Antes esto era un dibujo
             * sin nombre con un párrafo largo debajo: nadie llegando por
             * primera vez sabía que esta caja era "el dibujo" y no parte de
             * la lista de al lado. */}
            <h3 className="font-marca text-sm font-semibold text-foreground">El dibujo</h3>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Toca el área que lleva el hilo elegido.
            </p>
            {fuente && (
              <button
                type="button"
                onClick={tocarElLogo}
                aria-label="Logotipo. Toca el área que lleva el hilo elegido."
                className="mt-2 block w-full cursor-crosshair rounded-xl border border-border bg-[repeating-conic-gradient(#0000_0_25%,#8881_0_50%)_50%/16px_16px]"
                data-testid="logo-tocable"
              >
                <img ref={imagen} src={visible ?? undefined} alt="" className="w-full" />
                {/* El arte limpio, sin textura, para leer el color de un toque.
                 * Va oculto y sin ocupar sitio: nadie tiene que verlo, y la
                 * lectura necesita que el navegador ya lo haya decodificado. */}
                {visible !== fuente && (
                  <img
                    ref={limpia}
                    src={fuente ?? undefined}
                    alt=""
                    aria-hidden
                    className="hidden"
                  />
                )}
              </button>
            )}
            {/* AYUDA QUE SOLO HACE FALTA LEER UNA VEZ, COLAPSADA CON
             * `.disclose`: el porqué de "un área no siempre es un hilo" no
             * necesita estar siempre impreso para volver a explicar algo que
             * ya se entendió la primera vez. */}
            {/* `min-h-11`: 44 px de blanco de dedo, aunque el texto sea
             * chico —misma regla que ya cumplen los toques de un solo dedo
             * de más abajo. */}
            <button
              type="button"
              onClick={() => setAyudaAbierta((v) => !v)}
              aria-expanded={ayudaAbierta}
              className="mt-1 flex min-h-11 items-center gap-1 text-[11px] font-semibold text-muted-foreground"
            >
              <ChevronDown
                className={`size-3 shrink-0 transition-transform duration-300 ${
                  ayudaAbierta ? "rotate-180" : ""
                }`}
                aria-hidden
              />
              Por qué un área no siempre es un hilo
            </button>
            <div className="disclose -mt-2" data-abierto={ayudaAbierta}>
              <p className="pt-1.5 text-[11px] text-muted-foreground">
                Los tonos que la máquina bordaría con el mismo cono cuentan como uno: un logotipo
                rojo es un hilo, no ocho.
              </p>
            </div>
          </div>

          {/* ── Las áreas ─────────────────────────────────────────────── */}
          <div className="min-w-0">
            <h3 className="font-marca text-sm font-semibold text-foreground">Las áreas</h3>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Cada una lleva un hilo: tócala para asignarle el que buscaste.
            </p>
            <ul className="mt-2 grid gap-2" data-testid="areas">
              {mapa.areas.map((a) => {
                const sugerencia = a.hiloClave == null ? sugerenciaOriginalDe(a.id) : null;
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => elegirArea(a.id)}
                      data-testid={`area-${a.id}`}
                      data-origen={a.origen}
                      data-huerfana={a.hiloClave == null ? "si" : "no"}
                      className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left ${
                        areaElegida === a.id
                          ? "border-primary ring-1 ring-primary"
                          : "border-border"
                      } ${a.hiloClave == null ? "bg-destructive/10" : "bg-background"}`}
                    >
                      <span
                        className="size-7 shrink-0 rounded-md border border-border"
                        style={{ background: `rgb(${a.color.r},${a.color.g},${a.color.b})` }}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {a.hiloNombre ?? "Sin hilo asignado"}
                          {a.hiloClave && (
                            <span className="ml-1 font-mono text-xs text-muted-foreground">
                              {a.hiloClave}
                            </span>
                          )}
                        </span>
                        <span className="block text-[11px] text-muted-foreground">
                          {a.hiloClave == null ? (
                            sugerencia ? (
                              /* PONER, DE UN TOQUE. La sugerencia con la que esta
                               * área nació sigue disponible aunque se haya
                               * quitado: tocarla la vuelve a poner sin abrir el
                               * buscador. No es un <button> anidado en el
                               * <button> del área —HTML no lo permite, y ese es
                               * el botón que las pruebas ya usan por posición—;
                               * se corta la burbuja para que este toque no
                               * dispare también la selección del área. */
                              <TapDeUnToque
                                etiqueta={`Volver a poner la sugerencia ${sugerencia.nombre} ${sugerencia.clave}`}
                                testId={`usar-sugerencia-${a.id}`}
                                onTap={() => usarSugerencia(a.id, sugerencia)}
                                className="mt-1 h-11 gap-1 rounded-lg border border-primary/50 bg-primary/10 px-2 text-foreground"
                              >
                                Usar sugerencia: {sugerencia.nombre}{" "}
                                <span className="font-mono">{sugerencia.clave}</span>
                              </TapDeUnToque>
                            ) : (
                              "Toca un hilo del buscador para asignarlo."
                            )
                          ) : a.origen === "manual" ? (
                            <b className="text-foreground">Elegido a mano</b>
                          ) : (
                            <>Propuesto por el sistema · confianza {a.confianza ?? "—"}</>
                          )}
                        </span>
                      </span>
                      {a.hiloRgb && (
                        <span
                          className="size-7 shrink-0 rounded-md border border-border"
                          style={{ background: a.hiloRgb }}
                          aria-hidden
                        />
                      )}
                      {a.hiloClave != null && (
                        /* QUITAR, DE UN TOQUE. Desde la misma tarjeta donde se ve
                         * el hilo asignado, sin tener que elegir área y luego
                         * hilo como antes. Pasa por el historial, así que
                         * Deshacer lo revierte igual que cualquier otro paso. */
                        <TapDeUnToque
                          etiqueta={`Quitar el hilo ${a.hiloNombre ?? ""} de esta área`}
                          testId={`quitar-hilo-${a.id}`}
                          onTap={() => quitarHilo(a.id)}
                          className="size-11 shrink-0 rounded-lg border border-border text-muted-foreground hover:border-destructive/50 hover:text-destructive"
                        >
                          <X className="size-4" aria-hidden />
                        </TapDeUnToque>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* ── Buscador ──────────────────────────────────────────────────
           * Con dos columnas el buscador cruza las dos y queda abajo, a lo
           * ancho: es una lista larga y leerla en una columna de 240 px la
           * vuelve inservible. Con tres columnas se para al lado, que es lo
           * que permite buscar el hilo y tocar el área sin perder de vista
           * ninguna de las dos. */}
          <div className={`min-w-0 sm:col-span-2 ${amplio ? "lg:col-span-1" : ""}`}>
            <div className={amplio ? "lg:mt-0" : ""}>
              <h3 className="font-marca text-sm font-semibold text-foreground">Buscar hilo</h3>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                De los {CUANTOS_DISPONIBLES} hilos reales del catálogo.
              </p>
              <label className="mt-2 flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
                <Search className="size-4 text-muted-foreground" aria-hidden />
                <input
                  value={termino}
                  onChange={(e) => setTermino(e.target.value)}
                  placeholder="Busca el hilo por clave o por nombre: 1018, rojo…"
                  aria-label="Buscar hilo"
                  data-testid="buscar-hilo"
                  className="w-full bg-transparent text-sm outline-none"
                />
              </label>
              {termino.trim() !== "" && (
                <ul className="mt-2 grid gap-1" data-testid="resultados-hilo">
                  {resultados.map((h) => (
                    <li key={h.clave}>
                      <button
                        type="button"
                        onClick={() => usarHilo(h)}
                        data-testid={`hilo-${h.clave}`}
                        className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-sm ${
                          hiloElegido?.clave === h.clave
                            ? "border-primary ring-1 ring-primary"
                            : "border-border"
                        }`}
                      >
                        {/* ── LA PREVIA DE CADA OPCIÓN ────────────────────
                         * Sin RGB no se dibuja un cuadrito de color inventado
                         * —los 298 hilos del catálogo IRIS traen Pantone, no
                         * valor de color—. Lo que se enseña es lo impreso en la
                         * carta: la referencia Pantone en grande y DÓNDE está
                         * el parche, porque la carta física está en el
                         * mostrador y verla es la única previa verdadera. */}
                        {h.rgb ? (
                          <span
                            className="size-9 shrink-0 rounded-lg border border-border"
                            style={{ background: h.rgb }}
                            aria-hidden
                          />
                        ) : (
                          <span
                            className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-secondary px-0.5 text-center font-mono text-[10px] leading-none font-bold text-muted-foreground"
                            title={h.pantone ? `Pantone ${h.pantone}` : "sin Pantone en la carta"}
                          >
                            {h.pantone || "—"}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{h.nombre}</span>
                          <span className="block truncate text-[11px] text-muted-foreground">
                            {[
                              familiaDeHilo(h.nombre),
                              posicionEnLaCarta(h.posicionCarta)?.texto,
                              /* Los 12 hilos que la carta imprime como (HI)
                               * ORIGINAL no traen Pantone. El chip solo puede
                               * poner un guion, y en tablet no hay hover que
                               * descubra el `title`: se dice aqui. */
                              h.pantone ? null : "sin Pantone",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        {!h.disponible && (
                          <span className="shrink-0 text-[9px] font-bold text-destructive">
                            NO HAY
                          </span>
                        )}
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">
                          {h.clave}
                        </span>
                      </button>
                    </li>
                  ))}
                  {resultados.length === 0 && (
                    <li>
                      <EstadoVacio
                        compacto
                        titulo={`Ningún hilo con eso entre los ${CUANTOS_DISPONIBLES} disponibles.`}
                      />
                    </li>
                  )}
                </ul>
              )}
              {hiloElegido && (
                <p className="mt-2 text-xs text-muted-foreground" data-testid="hilo-elegido">
                  Hilo elegido: <b className="text-foreground">{hiloElegido.nombre}</b>. Toca las
                  áreas del logotipo que lo llevan.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {mapa && (
        <footer className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <button
            type="button"
            onClick={() => historial && setHistorial(deshacer(historial))}
            disabled={!historial || !hayQueDeshacer(historial)}
            className="flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold disabled:opacity-40"
            data-testid="deshacer"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Deshacer
          </button>
          <button
            type="button"
            onClick={() =>
              historial && setHistorial(conPaso(historial, confirmarMapa(mapaActual(historial))))
            }
            disabled={!sePuedeConfirmar(mapa) || mapa.confirmado}
            className="rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-40"
            data-testid="confirmar-mapa"
          >
            {mapa.confirmado ? "Mapa de hilos confirmado" : "Confirmar el mapa de hilos"}
          </button>
          {mapa.confirmado && (
            <span
              className="flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
              data-testid="mapa-confirmado"
            >
              <Check className="size-3.5" aria-hidden />
              Confirmado
            </span>
          )}
          {huerfanas.length > 0 && (
            <span className="text-xs text-destructive" data-testid="huerfanas">
              Falta el hilo de {huerfanas.length} área(s): {huerfanas.map((a) => a.id).join(", ")}
            </span>
          )}
          {faltas.map((f) => (
            <span key={f.id} className="text-xs text-destructive" data-testid={`falta-${f.id}`}>
              {f.que}
            </span>
          ))}
        </footer>
      )}
    </section>
  );
}

function masCercana(areas: readonly AreaDelLogo[], color: Rgb): AreaDelLogo | null {
  let mejor: AreaDelLogo | null = null;
  let mejorD = Infinity;
  for (const a of areas) {
    const d = distanciaRgb(a.color, color);
    if (d < mejorD) {
      mejorD = d;
      mejor = a;
    }
  }
  return mejor;
}
