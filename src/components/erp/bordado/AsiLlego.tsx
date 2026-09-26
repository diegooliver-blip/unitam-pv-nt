import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronRight,
  Pencil,
  Ruler,
  Search,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";
import { leerColoresDelArte } from "@/lib/leer-colores";
import {
  areasHuerfanas,
  asignarHilo,
  buscarHilo,
  confirmarMapa,
  type MapaDeHilos as Mapa,
} from "@/lib/hilos-mapa";
import { AVISO_SUGERENCIA, CATALOGO_PARA_BUSCAR } from "@/lib/catalogo-hilos";
import { familiaDeHilo, posicionEnLaCarta } from "@/lib/familia-de-hilo";
import {
  LADO_COMODO,
  leerFichaDelArchivo,
  pesoLegible,
  proporcionLegible,
  type FichaDelArchivo,
} from "@/lib/ficha-del-archivo";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";
import type { DecisionDeFondo } from "@/lib/arte-vectorial";
import { ConFondoOSinFondo } from "@/components/erp/bordado/portal/ConFondoOSinFondo";
import {
  aPng,
  cargarPixeles,
  proponer,
  recortar,
  sinFondo as quitarleElFondo,
  type PropuestaDeFondo,
} from "@/components/erp/bordado/portal/propuesta";

/* ═══════════════════════════════════════════════════════════════════════════
 * «¡RECIBIMOS TU LOGO!» · lo primero que se ve cuando entra el arte
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * LO QUE SE CONSERVA, porque era lo correcto: el sistema llega con el trabajo
 * hecho. Abre diciendo que recibió el logotipo, lo enseña, y enseña los hilos
 * que encontró. Lo único que queda es lo que de verdad es de la persona
 * —confirmar que esos son, o entrar a corregirlos—. Es una pantalla de
 * confirmación, no de captura.
 *
 * LO QUE CAMBIA, y por qué:
 *
 *   · EL ARTE MANDA. Estaba en una columna de 320 px, a la izquierda, con una
 *     tabla de cuatro renglones debajo que ocupaba casi tanto como la imagen.
 *     El logotipo del cliente es LO ÚNICO que el cliente está mirando sobre el
 *     mostrador: va grande, al centro, y llega aterrizando, no apareciendo.
 *
 *   · LA FICHA DEL ARCHIVO SE ENCOGIÓ A CUATRO PASTILLAS. Los píxeles, la
 *     proporción, el formato y el fondo siguen estando —son lo que se puede
 *     afirmar del arte sin tocarlo— pero como dato de apoyo, no como tabla.
 *     Cuatro renglones de `dl` a un palmo del logotipo competían con él.
 *
 *   · LOS HILOS SE PRESENTAN DE UNO EN UNO. Eran una lista de renglones
 *     idénticos que aparecía de golpe; era imposible ver de reojo cuántos
 *     había. Ahora entran escalonados, con su mancha de color creciendo al
 *     final de cada entrada, que es donde tiene que caer la vista.
 *
 *   · Y HAY UN SOLO CAMINO PRINCIPAL. Sigue habiendo dos botones al pie porque
 *     son dos cosas distintas —«sí, son esos» y «déjame ajustarlo»— pero ya no
 *     pesan casi igual: el primero es la respuesta de nueve de cada diez
 *     logotipos.
 *
 * Y DESDE LA TERCERA VUELTA HAY UNA PARADA, UNA SOLA: el fondo. Este camino
 * eran dos toques —subir el arte y confirmar los hilos— y el fondo se quitaba
 * solo, sin que nadie lo mirara, sobre el arte de un cliente. Ahora son tres.
 * El recorte y el vector siguen automáticos por aquí a propósito: no son la
 * parte discutida, y quien quiera revisarlo todo entra al estudio, que ya
 * tiene sus tres paradas.
 *
 * NO HAY CENTÍMETROS EN ESTA PANTALLA, y es a propósito: un mapa de bits no
 * los tiene. Los centímetros los deciden la posición, el aro y la talla, y
 * salen del ajuste. Lo único del archivo que sobrevive al ajuste es su
 * proporción, y eso sí está.
 */

type Props = {
  /** De dónde se leen los colores. Es el arte YA PREPARADO —PNG con alfa,
   *  recortado al contorno— porque ahí no hay fondo que compita como si fuera
   *  un hilo más. */
  src: string;
  /** EL ARTE TAL COMO LO SUBIÓ EL CLIENTE. Hace falta aparte porque el recorte
   *  corre solo al recibir el archivo: sin el crudo, «así lo subió el cliente»
   *  enseñaba un arte que el sistema ya había trabajado, y AJUSTAR LOGOTIPO
   *  parecía no hacer nada —que es el reporte que llegó de mostrador—. */
  crudo?: string | undefined;
  /** LO QUE HIZO EL SISTEMA, EN IMAGEN. `original` es la foto como llegó y
   *  `limpio` el logotipo que dejó el pipeline (`prepararLogotipo`):
   *  recortado al contorno, sin fondo y centrado. Con los dos, la previa
   *  enseña el antes contra el después; sin `limpio`, sólo el antes. */
  original?: string | null;
  limpio?: string | null;
  /** El recorte ENDEREZADO del pipeline, con su fondo propio (la tarjeta o el
   *  papel), sin la mesa alrededor. Es la cara «Con fondo»; `limpio` es la
   *  cara «Sin fondo». */
  recorte?: string | null;
  /** QUÉ VOLVER A TOMAR, cuando la foto no alcanza. Si trae algo, va EN
   *  LUGAR de la foto cruda: no se enseña como recibido un arte que no sirve
   *  ni se inventa un recorte. */
  volverATomar?: readonly string[];
  /** Se avisa en cuanto el sistema termina de leer, ANTES de que nadie
   *  confirme: lo que ya se leyó no se tira porque la pantalla se cierre. */
  onLeido?: (mapa: Mapa) => void;
  onConfirmar: (mapa: Mapa) => void;
  onAjustarHilos: (mapa: Mapa) => void;
  onAjustarMedidas: () => void;
  onCerrar: () => void;
  /** Dentro del formulario, sin portal ni pantalla completa: es un paso de la
   *  entrevista del bordado, no una ventana encima de ella. */
  enLinea?: boolean;
  /** LA DECISIÓN DEL FONDO, QUE AQUÍ TAMBIÉN ES DE LA PERSONA.
   *
   *  Este es el camino corto: se sube el arte y se confirman los hilos. El
   *  recorte y el vector siguen corriendo solos —no son la parte discutida— y
   *  quien quiera revisarlos entra al estudio, que tiene sus tres paradas. Pero
   *  el fondo NO se puede seguir decidiendo solo por esta vía: un cuadro azul
   *  detrás de unas letras puede ser la cartulina o puede ser el emblema, y
   *  equivocarse cuesta caro en las dos direcciones.
   *
   *  Llega con el recorte CON el fondo puesto, porque si la decisión es
   *  conservarlo eso es lo que hay que bordar, y quien monta esta pantalla es
   *  el único que puede cambiar el arte de la partida. */
  onFondo?: (decision: DecisionDeFondo, conFondoPng: string) => void;
};

export function AsiLlego({
  enLinea = false,
  src,
  crudo,
  original = null,
  limpio = null,
  recorte = null,
  volverATomar = [],
  onLeido,
  onConfirmar,
  onAjustarHilos,
  onAjustarMedidas,
  onCerrar,
  onFondo,
}: Props) {
  const [mapa, setMapa] = useState<Mapa | null>(null);
  const [fallo, setFallo] = useState(false);
  /* Qué hilo se está cambiando, y con qué se está buscando. Cambiar un hilo
   * aquí mismo evita el viaje al estudio, que era el camino largo para la
   * corrección más común: «ese rojo no, el otro». */
  const [cambiando, setCambiando] = useState<string | null>(null);
  const [termino, setTermino] = useState("");
  const [ficha, setFicha] = useState<FichaDelArchivo | null>(null);
  /* El detalle del archivo, cerrado. Las cuatro pastillas de arriba contestan
   * la pregunta normal; esto contesta la de quien va a pelear con el arte. */
  const [verArchivo, setVerArchivo] = useState(false);

  /* ── LA PARADA DEL FONDO ─────────────────────────────────────────────────
   *
   * Las dos versiones del arte y la propuesta con su razón, calculadas con el
   * MISMO módulo del portal (`portal/propuesta.ts`): dos vías que producen
   * fichas distintas para el mismo trabajo serían peor que no haber preguntado.
   * `null` mientras se calcula; `sinPropuesta` cuando no se pudo separar. */
  const [fondo, setFondo] = useState<{
    propuesta: PropuestaDeFondo;
    conFondo: string;
    sinFondo: string;
  } | null>(null);
  const [decisionFondo, setDecisionFondo] = useState<"quitado" | "conservado" | null>(null);
  const [sinPropuesta, setSinPropuesta] = useState<string | null>(null);

  /* LOS HILOS SE LEEN DEL LOGOTIPO, NO DE LA FOTO. Con el resultado del
   * pipeline a la mano se lee el PNG final —recortado al contorno y sin
   * fondo—: la foto cruda metía la mesa, y la madera salía como gris y morado
   * en un logotipo que es sólo azul marino. Sin pipeline, el arte de siempre. */
  const fuenteDeHilos = limpio ?? src;

  /* Corre solo. Es la diferencia entre un sistema que ayuda y uno que espera
   * que le pidan ayuda. */
  useEffect(() => {
    let vivo = true;
    setMapa(null);
    setFallo(false);
    /* Si el PNG final no trae transparencia —un logotipo que llena todo su
     * recorte—, la máquina de color toma las esquinas como papel y no ve
     * nada: ahí se lee el arte de siempre en vez de enseñar cero hilos. */
    void leerColoresDelArte(fuenteDeHilos)
      .then((m) =>
        (!m || m.areas.length === 0) && fuenteDeHilos !== src ? leerColoresDelArte(src) : m,
      )
      .then((m) => {
        if (!vivo) return;
        if (m) {
          setMapa(m);
          onLeido?.(m);
        } else setFallo(true);
      });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fuenteDeHilos]);

  /** Lo que se enseña como «así llegó»: el crudo si lo hay, y si no el mismo
   *  arte del que se leen los colores —quien no nos pase el crudo no se queda
   *  sin previa—. */
  const comoLlego = original ?? crudo ?? src;
  const hayQueRepetir = volverATomar.length > 0;

  useEffect(() => {
    let vivo = true;
    setFicha(null);
    void leerFichaDelArchivo(comoLlego).then((f) => vivo && setFicha(f));
    return () => {
      vivo = false;
    };
  }, [comoLlego]);

  /* Las dos versiones se generan SIEMPRE, aunque la propuesta sea dejar el
   * fondo: no se le puede pedir a nadie que imagine la que falta. Se calculan
   * sobre el arte COMO LLEGÓ, que es donde el fondo todavía existe.
   *
   * Y SI NO SE PUEDE SEPARAR, NO SE BLOQUEA: se dice y se sigue. Un archivo que
   * el sistema no sabe leer no puede dejar a un cliente esperando de pie. */
  /* CON EL PIPELINE, LAS DOS CARAS SON SUYAS: «Sin fondo» es el PNG final
   * transparente y «Con fondo» es el recorte enderezado con su fondo propio.
   * Recortar otra vez la foto cruda enseñaba la mesa entera en las dos. La
   * propuesta y su razón se calculan sobre ese recorte, que es donde el fondo
   * que se discute —la tarjeta— todavía existe. */
  const delPipeline = limpio != null && recorte != null ? { limpio, recorte } : null;
  const fuenteDelFondo = delPipeline ? delPipeline.recorte : comoLlego;

  useEffect(() => {
    let vivo = true;
    setFondo(null);
    setDecisionFondo(null);
    setSinPropuesta(null);
    cargarPixeles(fuenteDelFondo)
      .then((px) => {
        if (!vivo) return;
        const p = proponer(px);
        if (delPipeline) {
          setFondo({
            propuesta: p.fondo,
            conFondo: delPipeline.recorte,
            sinFondo: delPipeline.limpio,
          });
          return;
        }
        if (!p.deteccion) {
          setSinPropuesta(
            "No se encontró ni una forma que separar del fondo en esta imagen: se sigue con el arte tal como llegó.",
          );
          return;
        }
        const trozo = recortar(px, p.deteccion.caja);
        setFondo({
          propuesta: p.fondo,
          conFondo: aPng(trozo),
          sinFondo: aPng(quitarleElFondo(trozo)),
        });
      })
      .catch((e: unknown) => {
        if (!vivo) return;
        setSinPropuesta(
          e instanceof Error
            ? `No se pudo separar el fondo de esta imagen: ${e.message} Se sigue con el arte tal como llegó.`
            : "No se pudo separar el fondo de esta imagen. Se sigue con el arte tal como llegó.",
        );
      });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fuenteDelFondo, delPipeline?.limpio]);

  /** UN TAP PROPIO, y no se fusiona con «sí, son esos hilos»: son dos cosas
   *  distintas —de qué está hecho el logotipo y qué se borda de él— y juntarlas
   *  dejaría la decisión del fondo firmada por nadie. */
  const decidirFondo = (d: "quitado" | "conservado") => {
    if (!fondo) return;
    setDecisionFondo(d);
    onFondo?.(
      {
        decision: d,
        propuesta: fondo.propuesta.propuesta,
        razon: fondo.propuesta.razon,
        siguioPropuesta: (d === "quitado") === (fondo.propuesta.propuesta === "quitar"),
      },
      fondo.conFondo,
    );
  };

  const resultados = useMemo(
    () => (termino.trim() === "" ? [] : buscarHilo(CATALOGO_PARA_BUSCAR, termino).slice(0, 6)),
    [termino],
  );

  const areas = mapa?.areas ?? [];
  const huerfanas = mapa ? areasHuerfanas(mapa).length : 0;
  const cuantos = areas.length;
  const resolucionCorta = ficha != null && ficha.lado < LADO_COMODO;
  /** Mientras haya dos versiones que mirar, confirmar los hilos no cierra nada:
   *  falta decir qué se borda. Si no se pudieron generar, no se bloquea —el
   *  aviso ya lo dice— porque ahí no hay decisión que tomar. */
  const faltaElFondo = fondo != null && decisionFondo === null;

  const cuerpo = (
    <div
      /* ── SE PARTE EN DOS POR EL ANCHO QUE HAY, NO POR EL QUE SE QUISIERA ──
       * Las dos columnas —el arte y los hilos— se pedían con `lg:`, que es una
       * media consulta de VIEWPORT. En la tablet de mostrador el viewport mide
       * 1 080 px siempre, así que se partía también dentro de la hoja del
       * pedido, que da 390: al arte le quedaban 180 px de ancho y la parada del
       * fondo enseñaba dos versiones del logotipo del tamaño de una uña, que es
       * justo lo que hay que mirar para decidir. `@container` mide ESTA caja. */
      className={
        enLinea
          ? "@container flex flex-col"
          : "@container fixed inset-0 z-50 flex flex-col bg-background"
      }
      data-testid="recibimos-tu-logo"
      data-en-linea={enLinea}
      data-fondo={decisionFondo ?? ""}
    >
      {/* ── La cabecera ────────────────────────────────────────────────
       * Playfair grande porque es el momento de la pantalla: el logotipo del
       * cliente acaba de llegar al mostrador. */}
      <header
        className={`flex shrink-0 items-start justify-between gap-4 ${
          enLinea ? "" : "border-b border-border px-5 py-4 sm:px-8"
        }`}
      >
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.16em] text-success uppercase">
            <Check className="palomea size-3.5" strokeWidth={3.5} aria-hidden />
            Ya está aquí
          </p>
          {/* EL ACUSE NO SE AHORRA. Lo escondí al pasar a en línea por ganar
           * altura, y es justo lo que no se puede quitar: es lo que quien
           * atiende busca con la vista para saber que el arte del cliente
           * entró. Lo que cambia es el tamaño, porque en línea compite con el
           * título de la pregunta que lo contiene. */}
          <h2
            className={`mt-1 font-marca leading-tight font-semibold text-foreground ${
              enLinea ? "text-[19px]" : "text-2xl sm:text-[32px]"
            }`}
          >
            ¡Recibimos tu logo!
          </h2>
        </div>
        <button
          type="button"
          onClick={onCerrar}
          className="press grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-card text-muted-foreground"
          aria-label="Cerrar"
        >
          <X className="size-4.5" aria-hidden />
        </button>
      </header>

      <div
        className={
          enLinea ? "mt-3" : "flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-6 sm:px-8"
        }
      >
        <div
          className={`grid w-full items-start gap-5 ${
            enLinea
              ? "@3xl:grid-cols-[minmax(0,1fr)_minmax(0,360px)]"
              : "m-auto max-w-6xl gap-8 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,420px)] @3xl:gap-12"
          }`}
        >
          {/* ═══ EL ARTE, GRANDE ═════════════════════════════════════ */}
          <section className="min-w-0">
            {hayQueRepetir ? (
              /* LA FOTO NO ALCANZA. En lugar de enseñarla cruda, se dice qué
               * repetir, en palabras para el cliente. Sin recorte inventado. */
              <div
                data-testid="volver-a-tomar"
                role="alert"
                className="rounded-3xl border-2 border-warning bg-warning/10 p-5 sm:p-6"
              >
                <p className="flex items-center gap-2 text-[15px] font-bold text-foreground">
                  <TriangleAlert className="size-5 shrink-0 text-warning-foreground" aria-hidden />
                  Hay que volver a tomar la foto
                </p>
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-foreground">
                  {volverATomar.map((q) => (
                    <li key={q} data-testid="volver-a-tomar-motivo">
                      {q}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[12px] leading-snug text-muted-foreground">
                  Con esta foto el sistema no puede sacar el logotipo sin inventarlo.
                </p>
              </div>
            ) : (
              <div
                className={`grid gap-3 ${limpio ? "@lg:grid-cols-2" : ""}`}
                data-testid="antes-y-despues-recepcion"
                data-con-limpio={limpio ? "si" : "no"}
              >
                <figure className="min-w-0">
                  <figcaption className="text-[11px] font-bold tracking-[0.16em] text-muted-foreground uppercase">
                    {limpio ? "Así llegó" : "Así lo subió el cliente"}
                  </figcaption>
                  <div className="mt-2.5 grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-3xl border border-border bg-[repeating-conic-gradient(#0000_0_25%,#8881_0_50%)_50%/18px_18px] p-5 shadow-[var(--shadow-soft)] sm:p-8">
                    <img
                      src={comoLlego}
                      alt="Logotipo que subió el cliente"
                      data-testid="previa-recibida"
                      className="aterriza max-h-full max-w-full object-contain"
                    />
                  </div>
                </figure>
                {limpio && (
                  <figure className="min-w-0">
                    <figcaption className="text-[11px] font-bold tracking-[0.16em] text-success uppercase">
                      Así lo dejamos
                    </figcaption>
                    <div className="mt-2.5 grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-3xl border border-success/50 bg-[repeating-conic-gradient(#0000_0_25%,#8881_0_50%)_50%/18px_18px] p-5 shadow-[var(--shadow-soft)] sm:p-8">
                      <img
                        src={limpio}
                        alt="Logotipo recortado, sin fondo y centrado"
                        data-testid="previa-limpia"
                        className="aterriza max-h-full max-w-full object-contain"
                      />
                    </div>
                  </figure>
                )}
              </div>
            )}

            {/* ── LAS CUATRO PASTILLAS DEL ARCHIVO ────────────────────
             * Lo que se puede afirmar del arte sin tocarlo. Como pastillas y
             * no como tabla: son apoyo del logotipo, no un dato del mismo
             * peso que él. */}
            {ficha && (
              <ul
                className="mt-3 flex flex-wrap gap-1.5"
                data-testid="ficha-del-archivo"
                aria-label="Lo que trae el archivo"
              >
                {(
                  [
                    ["Mide", `${ficha.ancho} × ${ficha.alto} px`, resolucionCorta],
                    ["Proporción", proporcionLegible(ficha.proporcion), false],
                    ["Formato", `${ficha.formato} · ${pesoLegible(ficha.bytes)}`, false],
                    [
                      "Fondo",
                      ficha.fondoTransparente
                        ? "ya viene transparente"
                        : ficha.conAlfa
                          ? "trae transparencias sueltas — se recorta al ajustar"
                          : "opaco — se quita al ajustar",
                      false,
                    ],
                  ] as const
                ).map(([k, v, alerta], i) => (
                  <li
                    key={k}
                    style={{ ["--i" as string]: String(i) }}
                    className={`brota flex items-baseline gap-1.5 rounded-xl border px-2.5 py-1.5 text-[12px] ${
                      alerta
                        ? "border-warning bg-warning/10 text-warning-foreground"
                        : "border-border bg-card"
                    }`}
                  >
                    <span className="text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                      {k}
                    </span>
                    <span className="font-semibold text-foreground">{v}</span>
                  </li>
                ))}
              </ul>
            )}

            {/* Resolución corta: se avisa, no se rechaza. El bordado se
             * puede hacer igual; lo que se pierde es el filo del contorno, y
             * quien atiende tiene que poder pedirle al cliente el archivo
             * bueno ANTES de que el cliente se vaya. */}
            {resolucionCorta && ficha && (
              <p
                data-testid="aviso-resolucion"
                className="mt-2.5 flex gap-2.5 rounded-xl border border-warning border-l-[5px] border-l-warning bg-warning/10 px-3.5 py-3 text-[13px] leading-relaxed font-medium text-warning-foreground"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  El archivo llega a {ficha.lado} px de lado. Por debajo de {LADO_COMODO} px el
                  contorno se traza sobre escalones de pixel y el borde sale dentado.{" "}
                  <b>Si el cliente todavía está aquí, vale la pena pedirle el original.</b>
                </span>
              </p>
            )}

            {/* El detalle, cerrado. Aquí no va nada nuevo: es el mismo dato
             * en palabras completas, para quien va a pelear con el arte. */}
            <button
              type="button"
              onClick={() => setVerArchivo((v) => !v)}
              aria-expanded={verArchivo}
              data-testid="ver-detalle-archivo"
              className="press mt-2.5 inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-azure"
            >
              <ChevronRight
                className={`size-4 transition-transform duration-200 ${verArchivo ? "rotate-90" : ""}`}
                aria-hidden
              />
              {verArchivo ? "Ocultar" : "Qué le va a pasar a este archivo"}
            </button>
            <div className="disclose" data-abierto={verArchivo}>
              <div className="pt-1">
                <p className="max-w-[62ch] rounded-xl border border-border bg-card px-3.5 py-3 text-[13px] leading-relaxed text-muted-foreground">
                  El sistema ya le quitó el fondo, le trazó el contorno y lo recortó a sus límites:
                  eso es lo que se monta en el bastidor y de ahí sale la proporción con la que se
                  calculan la medida, el aro y el precio. El archivo original no se toca. El antes y
                  el después se pueden comparar en el ajuste.
                </p>
              </div>
            </div>

            {/* ── ¿CON FONDO O SIN FONDO? ─────────────────────────────
             * LA PARADA QUE GANA ESTE CAMINO, y la única. El recorte y el
             * vector siguen corriendo solos por esta vía —no son la parte
             * discutida— y quien quiera revisarlos entra al estudio, que tiene
             * sus tres. Lo que no puede seguir decidiéndose solo es el fondo.
             *
             * Se monta la pantalla del portal, no una copia: es exactamente lo
             * que hace falta aquí —las dos versiones lado a lado y la razón
             * escrita— y dos copias de la misma pregunta serían dos fichas del
             * mismo trabajo. */}
            {fondo && (
              <div className="mt-4" data-testid="fondo-en-la-recepcion">
                <ConFondoOSinFondo
                  conFondo={fondo.conFondo}
                  sinFondo={fondo.sinFondo}
                  propuesta={fondo.propuesta}
                  decision={decisionFondo}
                  alDecidir={decidirFondo}
                />
              </div>
            )}

            {sinPropuesta && (
              <p
                data-testid="sin-propuesta-de-fondo"
                className="mt-4 flex gap-2.5 rounded-xl border border-warning border-l-[5px] border-l-warning bg-warning/10 px-3.5 py-3 text-[13px] leading-relaxed font-medium text-warning-foreground"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{sinPropuesta}</span>
              </p>
            )}
          </section>

          {/* ═══ LOS HILOS QUE TRAE ══════════════════════════════════ */}
          <section className="min-w-0">
            <p className="text-[11px] font-bold tracking-[0.16em] text-muted-foreground uppercase">
              De qué color va
            </p>

            {!mapa && !fallo && (
              <div className="mt-2.5" data-testid="leyendo-colores">
                <p className="flex items-center gap-2.5 font-marca text-[17px] leading-tight font-semibold text-foreground">
                  <svg viewBox="0 0 48 12" className="w-12 shrink-0 text-azure" aria-hidden>
                    <path
                      d="M2 6 H 46"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      className="puntada-corre"
                      style={{ ["--largo" as string]: "48" }}
                    />
                  </svg>
                  Leyendo los colores…
                </p>
                <ul className="mt-3 grid gap-1.5" aria-hidden>
                  {[0, 1, 2].map((i) => (
                    <li
                      key={i}
                      style={{ ["--i" as string]: String(i) }}
                      className="brota skeleton h-14 rounded-xl"
                    />
                  ))}
                </ul>
              </div>
            )}

            {fallo && (
              <p className="mt-2.5 flex gap-2.5 rounded-xl border border-destructive/50 border-l-[5px] border-l-destructive bg-destructive/10 px-3.5 py-3 text-[13px] leading-relaxed font-medium text-destructive">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  No se pudieron leer los colores de este archivo. Entra al ajuste y elígelos a
                  mano.
                </span>
              </p>
            )}

            {mapa && (
              <>
                <p
                  className="mt-1 font-marca text-xl leading-tight font-semibold text-foreground"
                  data-testid="cuantos-hilos"
                >
                  El sistema encontró{" "}
                  <span className="cifra-sube inline-block text-azure">{cuantos}</span>{" "}
                  {cuantos === 1 ? "color" : "colores"} en el logotipo.
                </p>
                <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
                  Cada uno es un hilo del catálogo IRIS, con la clave con la que se pide. Toca
                  cualquiera para cambiarlo.
                </p>

                <ul className="mt-3 grid gap-2" data-testid="hilos-detectados">
                  {areas.map((a, i) => {
                    const abierto = cambiando === a.id;
                    const sinHilo = !a.hiloClave;
                    return (
                      <li
                        key={a.id}
                        data-testid={`detectado-${a.id}`}
                        data-origen={a.origen}
                        style={{ ["--i" as string]: String(Math.min(i, 9)) }}
                        className={`hilo-entra overflow-hidden rounded-2xl border-2 transition-colors duration-200 ${
                          sinHilo
                            ? "border-destructive/55 bg-destructive/8"
                            : abierto
                              ? "border-azure bg-azure-soft"
                              : "border-border bg-card"
                        }`}
                      >
                        {/* El renglón entero cambia el hilo. Un botón aparte
                         * habría sido un blanco más chico y un toque igual
                         * de necesario. */}
                        <button
                          type="button"
                          onClick={() => {
                            setCambiando(abierto ? null : a.id);
                            setTermino("");
                          }}
                          data-testid={`cambiar-${a.id}`}
                          aria-expanded={abierto}
                          className="press flex w-full items-center gap-3 px-3 py-2.5 text-left"
                        >
                          {/* LA MANCHA DEL ARTE Y LA DEL HILO, UNA JUNTO A LA
                           * OTRA. Es la comparación que la persona hace con
                           * los ojos, y estaba partida en los dos extremos
                           * del renglón con el texto en medio. */}
                          <span
                            className="mancha-crece flex shrink-0 overflow-hidden rounded-xl border border-border"
                            style={{ ["--i" as string]: String(Math.min(i, 9)) }}
                            aria-hidden
                          >
                            <span
                              className="size-9"
                              style={{
                                background: `rgb(${a.color.r},${a.color.g},${a.color.b})`,
                              }}
                            />
                            {a.hiloRgb && (
                              <span className="size-9" style={{ background: a.hiloRgb }} />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-foreground">
                              {a.hiloNombre ?? "Falta elegir el hilo"}
                            </span>
                            <span className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                              {a.hiloClave && (
                                <span className="rounded-md bg-secondary px-1.5 py-0.5 font-mono font-bold text-foreground">
                                  {a.hiloClave}
                                </span>
                              )}
                              <span className="truncate text-muted-foreground">
                                {a.origen === "manual"
                                  ? "elegido a mano"
                                  : a.confianza
                                    ? `confianza ${a.confianza}`
                                    : "sin hilo"}
                              </span>
                            </span>
                          </span>
                          {abierto ? (
                            <X className="size-4 shrink-0 text-azure" aria-hidden />
                          ) : (
                            <Pencil className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                          )}
                        </button>

                        {abierto && (
                          <div className="border-t border-border bg-card p-2.5">
                            <label className="flex items-center gap-2 rounded-xl border-2 border-input bg-background px-3 py-1.5">
                              <Search className="size-4 text-muted-foreground" aria-hidden />
                              <span className="sr-only">{`Cambiar el hilo de ${a.id}`}</span>
                              <input
                                autoFocus
                                value={termino}
                                onChange={(e) => setTermino(e.target.value)}
                                placeholder="Otro hilo: 1018, rojo…"
                                aria-label={`Cambiar el hilo de ${a.id}`}
                                data-testid={`buscar-${a.id}`}
                                className="w-full bg-transparent text-sm outline-none"
                              />
                            </label>
                            <ul className="mt-1.5 grid gap-0.5">
                              {resultados.map((h, j) => (
                                <li
                                  key={h.clave}
                                  style={{ ["--i" as string]: String(j) }}
                                  className="brota"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!mapa) return;
                                      const nuevo = asignarHilo(mapa, a.id, h);
                                      setMapa(nuevo);
                                      onLeido?.(nuevo);
                                      setCambiando(null);
                                      setTermino("");
                                    }}
                                    data-testid={`elegir-${h.clave}`}
                                    className="press flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2 text-left text-sm hover:bg-secondary"
                                  >
                                    {/* La misma previa que en el mapa de hilos:
                                     * el Pantone impreso y dónde está el parche
                                     * en la carta física. Sin RGB no se pinta un
                                     * color inventado. */}
                                    {h.rgb ? (
                                      <span
                                        className="size-9 shrink-0 rounded-lg border border-border"
                                        style={{ background: h.rgb }}
                                        aria-hidden
                                      />
                                    ) : (
                                      <span
                                        className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-secondary px-0.5 text-center font-mono text-[10px] leading-none font-bold text-muted-foreground"
                                        title={
                                          h.pantone
                                            ? `Pantone ${h.pantone}`
                                            : "sin Pantone en la carta"
                                        }
                                      >
                                        {h.pantone || "sin Pantone"}
                                      </span>
                                    )}
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate">{h.nombre}</span>
                                      <span className="block truncate text-[11px] text-muted-foreground">
                                        {[
                                          familiaDeHilo(h.nombre),
                                          posicionEnLaCarta(h.posicionCarta)?.texto,
                                          h.pantone ? null : "sin Pantone",
                                        ]
                                          .filter(Boolean)
                                          .join(" · ")}
                                      </span>
                                    </span>
                                    <span className="shrink-0 font-mono text-[11px] font-bold text-muted-foreground">
                                      {h.clave}
                                    </span>
                                  </button>
                                </li>
                              ))}
                              {termino.trim() !== "" && resultados.length === 0 && (
                                <li className="px-2 py-1.5 text-[13px] text-muted-foreground">
                                  Ningún hilo con eso.
                                </li>
                              )}
                            </ul>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>

                {huerfanas > 0 && (
                  <p
                    className="mt-2.5 flex gap-2.5 rounded-xl border border-destructive/50 border-l-[5px] border-l-destructive bg-destructive/10 px-3.5 py-2.5 text-[13px] leading-relaxed font-medium text-destructive"
                    data-testid="faltan-hilos"
                  >
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>
                      {huerfanas} {huerfanas === 1 ? "color" : "colores"} sin hilo asignado. Hay que
                      elegirlos antes de continuar.
                    </span>
                  </p>
                )}

                {AVISO_SUGERENCIA !== "" && (
                  <p
                    className="mt-2.5 flex gap-2.5 rounded-xl border border-warning border-l-[5px] border-l-warning bg-warning/10 px-3.5 py-2.5 text-[13px] leading-relaxed font-medium text-warning-foreground"
                    data-testid="aviso-demo-recepcion"
                  >
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>{AVISO_SUGERENCIA}</span>
                  </p>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      {/* ── Lo que se puede hacer ────────────────────────────────────────
       * Dos cosas distintas, y ya no pesan casi igual. «Sí, son esos» es la
       * respuesta de nueve de cada diez logotipos y va en navy a todo lo
       * ancho que le toca; el ajuste es el camino de la excepción. */}
      <footer
        className={`shrink-0 ${
          enLinea ? "mt-4" : "border-t border-border bg-card px-5 py-3.5 sm:px-8"
        }`}
      >
        <div
          className={`flex flex-wrap items-center gap-2.5 ${enLinea ? "" : "mx-auto max-w-6xl"}`}
        >
          <button
            type="button"
            disabled={!mapa || huerfanas > 0 || faltaElFondo}
            onClick={() => mapa && onConfirmar(confirmarMapa(mapa))}
            data-testid="confirmar-hilos-recepcion"
            className="touch press cta-primario inline-flex flex-1 basis-56 items-center justify-center gap-2.5 rounded-xl py-3.5 text-[15px] font-bold text-primary-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
          >
            <Check className="size-5" strokeWidth={3} aria-hidden />
            Sí, son esos hilos
          </button>
          <button
            type="button"
            onClick={() => (mapa ? onAjustarHilos(mapa) : onAjustarMedidas())}
            data-testid="ir-a-ajustar-hilos"
            className="touch press inline-flex items-center justify-center gap-2 rounded-xl border-2 border-border bg-background px-5 py-3.5 text-[13px] font-bold text-foreground"
          >
            <Ruler className="size-4" aria-hidden />
            {/* DICE ADÓNDE LLEVA. Se llamaba «AJUSTAR LOGOTIPO», igual que el
             * botón del paso 3, y no hacían lo mismo: éste deja el camino
             * corto sin confirmar los hilos y lleva al ajuste completo, con
             * lo que ya se leyó. */}
            Revisar todo en el ajuste
            <Sparkles className="size-3.5 text-azure" aria-hidden />
          </button>
        </div>

        {/* UN BOTÓN APAGADO SIN EXPLICACIÓN ES UN CALLEJÓN. Se dice qué falta,
         * y se dice dónde está. */}
        {faltaElFondo && (
          <p
            data-testid="falta-decidir-el-fondo"
            className="mt-2 text-[12px] leading-snug font-semibold text-muted-foreground"
          >
            Falta una cosa: decir arriba si el logotipo se borda con su fondo o sin él.
          </p>
        )}
      </footer>
    </div>
  );

  return enLinea ? cuerpo : <SobreLaPantalla>{cuerpo}</SobreLaPantalla>;
}
