import { useMemo, useState } from "react";
import { Check, ChevronRight, MapPin, Palette, ClipboardList, Sparkles } from "lucide-react";
import {
  ajustarLogotipo,
  buscarPosicion,
  clavePosicion,
  esFallo,
  maximoDe,
  posicionesDelModelo,
  tallasDePosicion,
  type AjusteDeLogotipo,
  type PosicionDelCatalogo,
} from "@/lib/ajuste-logo";
import { encuadreDe } from "@/lib/bordado";
import { formatoMXN } from "@/lib/datos-reales";
import { listaValida, type Lista } from "@/lib/precios";
import { PreviaDelAro } from "@/components/erp/PreviaDelAro";
import { aroParaLaPosicion, topeDeLaPosicionElegida } from "@/lib/aro-posicion";
import { MapaDeHilos } from "@/components/erp/MapaDeHilos";
import { AjustarLogotipo, tecnicaDelCompilador } from "@/components/erp/AjustarLogotipo";
import { EnvioAlSistema } from "@/components/erp/EnvioAlSistema";
import { ResumenDelBordado } from "@/components/erp/ResumenDelBordado";
import { areasHuerfanas, hilosParaElNt, type MapaDeHilos as Mapa } from "@/lib/hilos-mapa";

/* El estudio del bordado.
 *
 * POR QUÉ SE REHIZO. Estaba apilado: tres bloques largos uno debajo del otro,
 * cada uno con sus propios controles, y la misma información —la posición, la
 * medida— repetida en dos de ellos. Se recorría, no se entendía. Lo que sigue
 * cambia la forma, no solo el orden:
 *
 *  · TRES PESTAÑAS, no tres muros. Se ve UNA cosa a la vez, y el paso en el que
 *    estás se ve de un golpe sin bajar la pantalla.
 *  · UNA SOLA MANERA DE ELEGIR CADA COSA. El lugar se elige tocando el lugar;
 *    ya no hay además un desplegable que hace lo mismo más abajo.
 *  · TODO CERRADO HASTA QUE SE PIDE. Las variantes de un lugar —veintiuna en
 *    pecho izquierdo— no se abren solas. Primero la respuesta; el detalle, si
 *    lo pides.
 *  · LO QUE IMPORTA, EN GRANDE. La medida final, el bastidor y el precio son la
 *    respuesta de mostrador, y van arriba, no al final de una tabla.
 *  · font-marca PARA LOS TÍTULOS. El número y el título de cada pestaña, y el
 *    encabezado de cada apartado, van en Playfair Display (`font-marca`): son
 *    el mapa de la pantalla y tienen que distinguirse del texto de control de
 *    al lado -que se queda en Geist (`font-sans`/`font-display`)-. Lo que
 *    separa un apartado del siguiente es AIRE, nunca un marco ni una línea
 *    nueva: ya hay bastantes cajas en esta pantalla.
 */

const PESTANAS = [
  { id: "donde", n: "1", titulo: "Medida y lugar", Icono: MapPin },
  { id: "hilos", n: "2", titulo: "De qué color", Icono: Palette },
  { id: "resumen", n: "3", titulo: "Lo que quedó", Icono: ClipboardList },
] as const;

type Pestana = (typeof PESTANAS)[number]["id"];

type Props = {
  src: string;
  /** El arte como llegó del cliente, cuando el de arriba ya es otro porque se
   *  preparó para bordar. Sirve para el antes y el después del bastidor. */
  srcOriginal?: string;
  /** El mismo arte YA CON EFECTO DE BORDADO, para enseñarlo al elegir los
   *  hilos. Nunca para medir: la puntada agrega luces y sombras por diseño. */
  srcBordado?: string | null;
  modelo: string;
  tecnica: string;
  /** LA LISTA DE PRECIOS DEL PEDIDO, no una constante.
   *
   * Estaba clavada en MENUDEO en los dos sitios donde se ajusta, y la franja
   * imprimía «Cuesta $X» sin decir de cuál de las cuatro listas reales salía
   * — en una pantalla que el cliente lee y aprueba sobre el mostrador. Si su
   * empresa tiene mayoreo, el número que estaba aprobando no era el suyo. */
  lista: Lista;
  anchoCm: number | null;
  altoCm: number | null;
  posicion: string;
  talla: string;
  onPosicion: (clave: string) => void;
  onTalla: (talla: string) => void;
  mapa: Mapa | null;
  onMapa: (m: Mapa) => void;
  /** La colaboradora fija la medida a mano. Sin esto, el tamaño lo decidía
   *  siempre el sistema y no había forma de decirle "no, este va de 6 × 4". */
  onMedida: (anchoCm: number, altoCm: number) => void;
  /** El arte cambió porque se retocó aquí mismo. */
  onArte: (dataUrl: string) => void;
  /** Se terminó con este bordado y se vuelve al pedido. */
  onFinalizar: () => void;
  /** Encuadrar el arte en el bastidor. Es como arranca todo logotipo: al
   *  máximo que la posición y la talla admiten. Deja de estar activo en cuanto
   *  alguien fija la medida a mano. */
  alMaximo: boolean;
  /** Lo que el sistema le hizo al arte antes de montarlo: el recorte, sus
   *  límites y el JPG del ERP. Se enseña como desglose. */
  preparacion?: {
    readonly bitacora: readonly string[];
    readonly puntos: number;
    readonly anchoPx: number;
    readonly altoPx: number;
    /** El resultado completo del compilador: de aquí sale lo que viaja al ERP. */
    readonly resultado: import("@/lib/logo-imagen").Resultado;
  } | null;
  /** Para el renglón que se le mandaría al sistema. Con sus valores por
   *  omisión mientras no haya puerta al ERP. */
  sucursal?: string;
  agente?: string;
  cliente?: string;
};

export function EstudioDeBordado({
  src,
  srcOriginal,
  srcBordado,
  modelo,
  tecnica,
  lista,
  anchoCm,
  altoCm,
  posicion,
  talla,
  onPosicion,
  onTalla,
  mapa,
  onMapa,
  onMedida,
  onArte,
  onFinalizar,
  alMaximo,
  preparacion = null,
  sucursal = "PRUEBAS",
  agente = "MOSTRADOR",
  cliente = "",
}: Props) {
  const [pestana, setPestana] = useState<Pestana>("donde");

  const ajuste = useMemo(() => {
    if (anchoCm == null || altoCm == null || !posicion) return null;
    const r = ajustarLogotipo({
      anchoCm,
      altoCm,
      posicion,
      talla,
      modelo,
      tipo: 1,
      lista: listaValida(lista),
      alMaximo,
    });
    return esFallo(r) ? null : r;
  }, [anchoCm, altoCm, posicion, talla, modelo, lista, alMaximo]);

  /* EL BASTIDOR DE LA RESPUESTA, CALCULADO UNA VEZ. Lo comparten la franja de
   * arriba y el renglón que viajaría al sistema: si cada uno lo calculara por
   * su lado, un día dejarían de coincidir —que es exactamente el defecto que
   * esta pantalla ya tuvo—. */
  const aroDeLaRespuesta = useMemo(() => {
    if (!ajuste) return null;
    const diagonal = Math.hypot(ajuste.final.anchoCm, ajuste.final.altoCm);
    return aroParaLaPosicion(topeDeLaPosicionElegida(ajuste.posicion.clave), diagonal).aro;
  }, [ajuste]);

  const paraElSistema = useMemo(() => {
    if (!preparacion) return null;
    const r = preparacion.resultado;
    if (!ajuste) return r;
    const hilos = mapa ? hilosParaElNt(mapa) : r.hilos;
    return {
      ...r,
      anchoCm: ajuste.final.anchoCm,
      altoCm: ajuste.final.altoCm,
      aro: aroDeLaRespuesta,
      hilos,
      claveTamano: ajuste.tamano.clave
        ? { ...(r.claveTamano ?? {}), clave: ajuste.tamano.clave }
        : r.claveTamano,
    } as typeof r;
  }, [preparacion, ajuste, mapa, aroDeLaRespuesta]);

  /* QUÉ PASO ESTÁ DE VERDAD RESUELTO. Son las dos cosas que producción
   * necesita: una medida que quepa, y un hilo por cada área del logotipo. */
  const huerfanas = mapa ? areasHuerfanas(mapa) : [];
  const pasoResuelto: Record<Pestana, boolean> = {
    donde: ajuste != null,
    hilos: mapa != null && (mapa.areas?.length ?? 0) > 0 && huerfanas.length === 0,
    resumen: true,
  };
  const indiceActual = PESTANAS.findIndex((x) => x.id === pestana);

  return (
    <div className="mx-auto max-w-5xl" data-testid="estudio-de-bordado">
      {/* ── Los tres pasos, como un camino ──────────────────────────────
       * ANTES ERAN TRES PASTILLAS IGUALES. Decían dónde estabas y nada más:
       * ninguna de las tres sabía si ya habías pasado por ella, así que la
       * pantalla no contestaba la pregunta que se hace a media captura —«¿ya
       * elegí los hilos?»—. Tres botones idénticos no son un camino, son un
       * menú.
       *
       * Ahora cada paso tiene los tres estados que de verdad tiene: HECHO
       * —palomita—, EN EL QUE VAS —lleno, con su anillo— y POR HACER —apagado,
       * en contorno—, y una línea los enlaza y se tiñe conforme avanzas. Los
       * números se quedan porque aquí el orden ES información: la medida manda
       * sobre el aro, y el aro sobre el resumen.
       *
       * Se sigue pudiendo tocar cualquiera: es un mapa, no un riel cerrado. */}
      <nav
        aria-label="Pasos del ajuste del bordado"
        className="sticky top-0 z-10 -mx-4 bg-background/92 px-4 pt-1.5 pb-3 backdrop-blur-sm"
      >
        <ol className="flex items-center">
          {PESTANAS.map((p, i) => {
            const activa = p.id === pestana;
            /* HECHO ES HECHO, NO «ESTÁ ANTES».
             *
             * Esto era `i < indiceActual`: un paso se pintaba con palomita por
             * estar a la izquierda del actual, no por haberse hecho. Pasar al
             * resumen pintaba «De qué color» como resuelto sin un solo hilo
             * asignado, y volver al paso 1 a corregir borraba las dos
             * palomitas aunque el trabajo siguiera ahí. La pantalla contestaba
             * mal la pregunta de media captura —«¿ya elegí los hilos?»— en una
             * cadena que termina en una firma legal. */
            const hecha = i < indiceActual && pasoResuelto[p.id];
            return (
              <li
                /* EN PANTALLA ANGOSTA SOLO CRECE EL PASO EN EL QUE VAS.
                 *
                 * Con los tres repartidos por igual a 430 px, los tres títulos
                 * se cortaban a la mitad —«Medida y l…», «De qué c…», «Lo que
                 * q…»— y el stepper dejaba de decir lo único que tiene que
                 * decir. Ahora el paso actual se queda con el ancho y los
                 * otros dos se reducen a su ficha numerada, que sigue siendo
                 * tocable y sigue diciendo cuál está hecho. Desde 768 px caben
                 * los tres nombres y vuelven todos. */
                key={p.id}
                className={`flex items-center ${
                  activa ? "min-w-0 flex-1" : "shrink-0 md:min-w-0 md:flex-1"
                }`}
              >
                {/* EL ENLACE ENTRE PASOS. Va antes del botón y no después para
                 * que el primero no arrastre un cabo suelto a su izquierda. */}
                {i > 0 && (
                  <span
                    aria-hidden
                    className={`h-0.5 w-3 shrink-0 rounded-full transition-colors duration-300 sm:w-5 ${
                      hecha || activa ? "bg-primary/55" : "bg-border"
                    }`}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setPestana(p.id)}
                  data-testid={`pestana-${p.id}`}
                  aria-current={activa ? "step" : undefined}
                  className={`touch press flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors duration-200 sm:gap-2.5 sm:px-3 ${
                    activa ? "flex-1" : "md:flex-1"
                  } ${
                    activa
                      ? "border-primary bg-primary text-primary-foreground shadow-[var(--shadow-soft)]"
                      : hecha
                        ? "border-primary/35 bg-brand-50 text-foreground"
                        : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  {/* LA FICHA DEL PASO. Es lo único que cambia de forma entre
                   * un estado y otro, así que se lee de reojo sin tener que
                   * comparar dos botones. */}
                  <span
                    aria-hidden
                    className={`grid size-7 shrink-0 place-items-center rounded-full font-display text-[13px] font-bold transition-colors duration-200 ${
                      activa
                        ? "bg-primary-foreground text-primary"
                        : hecha
                          ? "bg-primary text-primary-foreground"
                          : "border border-border bg-background text-muted-foreground"
                    }`}
                  >
                    {hecha ? <Check className="size-3.5" strokeWidth={3.5} /> : p.n}
                  </span>
                  {/* EL TÍTULO EN font-marca: es el mapa de la pantalla y tiene
                   * que leerse antes que cualquier otra letra de la fila. El
                   * ícono acompaña y por eso desaparece primero al angostarse:
                   * el nombre del paso nunca se sacrifica por el adorno. */}
                  <span
                    className={`min-w-0 flex-1 truncate font-marca text-[13px] leading-tight font-semibold sm:text-[15px] ${
                      activa ? "" : "hidden md:block"
                    }`}
                  >
                    {p.titulo}
                  </span>
                  {/* El nombre del paso que se oculta arriba sigue estando para
                   * quien navega con lector de pantalla: lo que se ahorra es
                   * espacio, no información. */}
                  {!activa && <span className="sr-only md:hidden">{p.titulo}</span>}
                  <p.Icono className="hidden size-4 shrink-0 opacity-45 lg:block" aria-hidden />
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* ── La respuesta, SIEMPRE VISIBLE DE VERDAD ────────────────────
       * Se llamaba así y no lo era: solo el camino de arriba era sticky, y con
       * el retoque abierto por omisión entre esta franja y los controles que
       * la cambian se interponen dos imágenes de 192 px, una cifra enorme y la
       * bitácora entera. En tablet horizontal los cuatro números quedaban
       * fuera de pantalla EXACTAMENTE mientras se teclea el ancho o se rueda
       * el aro. El cliente pregunta «¿y si lo hago más chico?» y había que
       * subir la pantalla para contestarle el precio.
       *
       * `top-[60px]` la cuelga justo debajo del camino, que mide 56 px de
       * control más su aire. Van juntas: son el encabezado de la pantalla. */}
      {ajuste && (
        <div className="sticky top-[60px] z-10 -mx-4 px-4 pb-1">
          <Respuesta ajuste={ajuste} lista={listaValida(lista)} aro={aroDeLaRespuesta} />
        </div>
      )}

      {pestana === "donde" && (
        <DondeVa
          src={src}
          srcOriginal={srcOriginal}
          modelo={modelo}
          tecnica={tecnica}
          lista={lista}
          talla={talla}
          posicion={posicion}
          onPosicion={onPosicion}
          onTalla={onTalla}
          onListo={() => setPestana("hilos")}
          ajuste={ajuste}
          anchoCm={anchoCm}
          altoCm={altoCm}
          onMedida={onMedida}
          onArte={onArte}
          preparacion={preparacion}
          /* Baja para poder rehacer el ajuste con la medida de la previa: el
           * dibujo del bastidor tiene que hablar del arte que se esta
           * decidiendo, no del que ya tiene el pedido. */
          alMaximo={alMaximo}
        />
      )}

      {pestana === "hilos" && (
        <div className="mt-4">
          {/* Los colores salen del arte ORIGINAL: el preparado esta aplanado
           * sobre blanco y ese blanco competiria como un hilo mas. */}
          {/* LOS COLORES SALEN DEL ARTE PREPARADO, NO DEL ORIGINAL.
           *
           * Aqui decia `srcOriginal || src`, o sea que PREFERIA la imagen como
           * la subio el cliente -con su fondo puesto-. Los hilos se proponian
           * entonces a partir de pixeles que el recorte ya habia quitado: un
           * logotipo azul sobre fondo verde proponia hilo verde. El original se
           * sigue pasando como respaldo, por si todavia no hay preparado. */}
          <MapaDeHilos
            src={srcOriginal || src}
            srcAjustado={src}
            /* Los hilos se eligen viendo el logotipo BORDADO, no un recorte
             * plano: decidir sobre un dibujo que no se parece al resultado es
             * decidir a medias. El color se sigue leyendo del arte limpio. */
            srcBordado={srcBordado ?? null}
            amplio
            inicial={mapa}
            onMapa={onMapa}
          />
        </div>
      )}

      {pestana === "resumen" && (
        <div className="mt-4 space-y-4">
          <div className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-6">
            <ResumenDelBordado ajuste={ajuste} mapa={mapa} tecnica={tecnica} />
          </div>

          {/* ── EL ARCHIVO, Y LO QUE SE LE MANDARÍA AL SISTEMA ──────────────
           * Este paso cerraba el estudio diciendo medida, bastidor, tamaño,
           * clave, precio e hilos — y ni una palabra del ARCHIVO. Ni el
           * formato, ni los píxeles, ni que lleva canal alfa, ni qué viaja al
           * ERP. Para el encargo eso es media respuesta: "asegurándonos que es
           * el formato que el punto de venta necesita" se contesta aquí o no
           * se contesta.
           *
           * `EnvioAlSistema` ya existía y ya reproducía los tres
           * procedimientos del NT leídos de su T-SQL (`nt-simulacro.ts`), pero
           * vivía SOLO en la ruta suelta `/logotipo`. Un pedido de tablet
           * nunca corría las reglas de rechazo del ERP contra la medida que sí
           * se cobra. Ahora se corren donde se levanta el pedido. */}
          {preparacion && paraElSistema && (
            <>
              <div className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-6">
                <h3 className="font-display text-lg font-semibold text-foreground">
                  El archivo que sale
                </h3>
                <div className="mt-3 flex flex-wrap items-start gap-4">
                  <img
                    src={src}
                    alt="El arte ya preparado para el sistema"
                    data-testid="arte-final"
                    className="w-40 rounded-xl border border-border bg-[repeating-conic-gradient(#0000_0_25%,#8881_0_50%)_50%/16px_16px]"
                  />
                  <dl className="min-w-56 flex-1 overflow-hidden rounded-xl border border-border text-[12px]">
                    {(
                      [
                        ["Formato", `PNG ${preparacion.anchoPx} × ${preparacion.altoPx} px`],
                        ["Fondo", "transparente, con canal alfa y margen cero"],
                        [
                          "Contorno",
                          `${preparacion.puntos} ${preparacion.puntos === 1 ? "punto" : "puntos"}, ${preparacion.resultado.segmentos.length} segmentos`,
                        ],
                        /* AQUÍ NO VA EL BASTIDOR. Esta tarjeta habla del
                         * ARCHIVO —formato, fondo, contorno—, y el aro no es
                         * una propiedad del archivo: es del bordado, lo
                         * deciden la posición y el tamaño, y ya lo dice la
                         * franja de arriba. Poner aquí el aro con el que el
                         * compilador midió los píxeles dejaba "Bastidor
                         * medido 11 cm" a un palmo de "BASTIDOR 13 cm". */
                      ] as const
                    ).map(([k, v]) => (
                      <div
                        key={k}
                        className="flex items-baseline gap-2 bg-secondary/40 px-2.5 py-1.5 odd:bg-card"
                      >
                        <dt className="w-32 shrink-0 text-[11px] font-semibold text-muted-foreground">
                          {k}
                        </dt>
                        <dd className="min-w-0 flex-1 font-semibold text-foreground">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                  Este es el arte con canal alfa, que es como está el logotipo ya digitalizado que
                  el ERP tiene en producción. Falta confirmar con UNITAM si mostrador además debe
                  subir el JPG aplanado a 350 px — ver la auditoría del bordado.
                </p>
              </div>

              <EnvioAlSistema
                r={paraElSistema}
                sucursal={sucursal}
                agente={agente}
                cliente={cliente}
              />
            </>
          )}
        </div>
      )}

      {/* ── El final de cada paso ──────────────────────────────────────
       * Las pestañas de arriba dicen DÓNDE estás; esto dice qué sigue. Sin un
       * cierre al pie, terminar un paso era subir la pantalla y acordarse de
       * tocar la pestaña de al lado — y en el primer paso, que trae el lugar
       * de todos los días ya puesto, casi nadie lo tocaba y el avance
       * automático nunca se disparaba. El camino tiene que poder recorrerse
       * hacia adelante sin regresar por arriba. */}
      <PieDelPaso
        pestana={pestana}
        onPaso={setPestana}
        onFinalizar={onFinalizar}
        huerfanas={huerfanas.length}
      />
    </div>
  );
}

function PieDelPaso({
  pestana,
  onPaso,
  onFinalizar,
  huerfanas,
}: {
  pestana: Pestana;
  onPaso: (p: Pestana) => void;
  onFinalizar: () => void;
  /** Áreas del logotipo sin hilo asignado. Producción no las puede bordar. */
  huerfanas: number;
}) {
  const final = pestana === "resumen";
  const sigue: Pestana = pestana === "donde" ? "hilos" : "resumen";
  /* SE AVISA, NO SE BLOQUEA.
   *
   * La pantalla sabía que el mapa estaba incompleto —`ResumenDelBordado` ya
   * contaba las huérfanas y ya las pintaba en rojo— y dejaba salir sin decir
   * una palabra. Bloquear tampoco sirve: hay artes cuyas áreas se resuelven en
   * el taller, y un botón muerto sin explicación es peor que el problema. Lo
   * que faltaba era el aviso, al lado del botón y antes de tocarlo. */
  const faltanHilos = final && huerfanas > 0;
  return (
    <div className="mt-4 mb-2 flex flex-wrap items-center justify-end gap-3">
      {faltanHilos && (
        <p
          className="min-w-0 flex-1 text-[11px] leading-snug text-warning-foreground"
          data-testid="aviso-huerfanas"
        >
          {huerfanas === 1
            ? "Queda 1 área del logotipo sin hilo asignado"
            : `Quedan ${huerfanas} áreas del logotipo sin hilo asignado`}
          : producción no las puede bordar hasta que alguien las resuelva.{" "}
          <button
            type="button"
            onClick={() => onPaso("hilos")}
            className="press font-bold text-primary underline underline-offset-2"
          >
            Volver a los hilos
          </button>
        </p>
      )}
      <button
        type="button"
        onClick={() => (final ? onFinalizar() : onPaso(sigue))}
        data-testid={final ? "finalizar-bordado" : `continuar-${pestana}`}
        className="touch press cta-primario inline-flex min-h-12 items-center gap-2 rounded-xl px-8 text-sm font-bold text-primary-foreground"
      >
        {final ? (
          <>
            <Check className="size-4" strokeWidth={3} />
            FINALIZAR
          </>
        ) : (
          <>
            CONTINUAR
            <ChevronRight className="size-4" strokeWidth={3} />
          </>
        )}
      </button>
    </div>
  );
}

/* ── La respuesta de mostrador ───────────────────────────────────────────── */

/** Lo que contesta la pregunta de la clienta: de qué tamaño queda y cuánto
 *  cuesta. Va arriba de todo y en las tres pestañas, porque es lo que cambia
 *  cuando se toca cualquier cosa. */
function Respuesta({
  ajuste,
  lista,
  aro,
}: {
  ajuste: AjusteDeLogotipo;
  lista: Lista;
  /** Ya calculado arriba: la franja y el renglón del sistema dicen el mismo
   *  número porque salen de la misma cuenta, no de dos. */
  aro: number | null;
}) {
  /* El bastidor sale de la MISMA cuenta que el dibujo de al lado. Tenerlo en
   * dos lados con dos cuentas distintas producía lo peor que puede hacer una
   * pantalla: contradecirse a sí misma —"sin aro" arriba y "bastidor de 11 cm"
   * a la derecha—. Que una posición se mida en centímetros libres no quiere
   * decir que se borde sin bastidor: se monta igual, y cuál se monta lo decide
   * `aroParaLaPosicion`. */
  const diagonal = Math.sqrt(ajuste.final.anchoCm ** 2 + ajuste.final.altoCm ** 2);
  const { motivo } = aroParaLaPosicion(topeDeLaPosicionElegida(ajuste.posicion.clave), diagonal);

  /* LA FRANJA NO PUEDE DECIR «CABE SIN CAMBIOS» MIENTRAS EL BASTIDOR DE AL LADO
   * AVISA QUE NO CABE, y hasta aquí lo decía.
   *
   * Son dos reglas distintas, las dos legítimas, y las dos se enseñan juntas:
   *
   *   · `ajuste.cabiaSinAjustar` sale de `encajar` en `ajuste-logo.ts`, que
   *     usa el LADO MAYOR contra el diámetro — la regla literal del ERP
   *     (`ManualMedidasEditor.cs`, `ValidaExcedeMedidas`). Para 13.0 × 10.2 cm
   *     en un aro de 13, el lado mayor es 13: pasa.
   *   · `aroParaLaPosicion` elige el bastidor por la DIAGONAL, que es la
   *     condición geométrica de caber DENTRO del círculo. Esa diagonal mide
   *     16.5 cm: no pasa, y devuelve su motivo.
   *
   * Cuál de las dos es la buena es una pregunta para UNITAM y está declarada
   * como hueco en `ajuste-logo.ts`. Lo que NO se puede hacer mientras tanto es
   * lo que se hacía: afirmar en grande que cabe sin cambios y desmentirlo en
   * chico cuatro centímetros a la derecha. Si el bastidor tiene un motivo, la
   * franja deja de prometer. */
  const pieDeLaMedida = motivo
    ? "no cabe entero en el bastidor"
    : ajuste.cabiaSinAjustar
      ? "cabe sin cambios"
      : "se redujo para caber";
  /* LA ÚNICA SUPERFICIE OSCURA DE LA PANTALLA, y es a propósito.
   *
   * Todo lo demás es papel blanco: el catálogo, la medida, el bastidor, el
   * resumen. Cuando cuatro datos del mismo peso viven sobre el mismo papel que
   * los controles que los producen, dejan de leerse como la RESPUESTA y pasan
   * a ser cuatro cajas más. Esta franja navy es el ancla horizontal de la
   * pantalla: se mira una vez y se sabe qué quedó.
   *
   * Y adentro tampoco pesan igual. La medida final es la pregunta de mostrador
   * —«¿de qué tamaño me queda?»— y va al doble de tamaño que las otras tres,
   * que la acompañan. Cuatro números idénticos obligan a leerlos todos para
   * encontrar el que importa. */
  return (
    <div
      className="mt-3 overflow-hidden rounded-2xl bg-navy shadow-[var(--shadow-glow)]"
      data-testid="respuesta"
    >
      <div className="grid grid-cols-2 gap-px bg-white/12 sm:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <Dato
          destacado
          etiqueta="Queda de"
          valor={`${ajuste.final.anchoCm.toFixed(1)} × ${ajuste.final.altoCm.toFixed(1)} cm`}
          pie={pieDeLaMedida}
        />
        <Dato
          etiqueta="Bastidor"
          valor={aro != null ? `${aro} cm` : "sin bastidor posible"}
          pie={
            ajuste.aroCm != null
              ? "la posición se mide con aro"
              : "la posición se mide en centímetros"
          }
        />
        <Dato
          etiqueta="Tamaño"
          valor={ajuste.tamano.nombre ?? "—"}
          pie={ajuste.tamano.clave ?? "sin clave"}
        />
        {/* EL PIE DICE LA LISTA, y ya no dice «lo decide la posición» —que
         * además era inexacto: el precio es lista × SKU × talla, regla dura
         * del proyecto—. Un monto sin su lista, en la pantalla que el cliente
         * aprueba, es el único dato de aquí que se presentaba como cierto sin
         * serlo. */}
        <Dato
          etiqueta="Cuesta"
          valor={ajuste.tamano.precio != null ? formatoMXN(ajuste.tamano.precio) : "—"}
          pie={`lista ${lista}`}
        />
      </div>
    </div>
  );
}

/** Un dato de la franja de respuesta.
 *
 * Los secundarios se tiñen DEL PROPIO NAVY —blanco a media opacidad sobre él—,
 * no de un gris de paleta: un gris neutro sobre una superficie azulada se ve
 * sucio, y además no seguiría al fondo si el navy cambiara. */
function Dato({
  etiqueta,
  valor,
  pie,
  destacado = false,
}: {
  etiqueta: string;
  valor: string;
  pie: string;
  destacado?: boolean;
}) {
  return (
    <div className={`bg-navy px-3.5 ${destacado ? "py-3" : "py-2.5"}`}>
      <p className="text-[10px] font-bold tracking-[0.14em] text-white/70 uppercase">{etiqueta}</p>
      <p
        className={`mt-0.5 font-display leading-tight font-semibold text-white ${
          destacado ? "text-2xl tracking-[-0.01em]" : "text-base"
        }`}
      >
        {valor}
      </p>
      <p className="mt-0.5 text-[10px] leading-snug text-white/60">{pie}</p>
    </div>
  );
}

/** El título de un apartado dentro de una pestaña: la letra que dice qué
 *  sigue, en font-marca para que se distinga a simple vista del texto de
 *  control de al lado -que se queda en Geist-. Lo que separa un apartado del
 *  siguiente es el margen que trae `className` (aire), no un marco ni una
 *  línea nueva: ya hay bastantes cajas en esta pantalla. */
function Apartado({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <p
      className={`font-marca text-[15px] leading-tight font-semibold text-foreground ${className}`}
    >
      {children}
    </p>
  );
}

/* ── Pestaña 1 · Dónde va ────────────────────────────────────────────────── */

const LUGARES = ["Pecho izquierdo", "Pecho derecho", "Frente centrado", "Manga", "Espalda"];

/** Medio centímetro. Por debajo de eso no hay bordado que valga: es el mínimo
 *  con el que el área trabaja una puntada legible. */
const MINIMO_CM = 0.5;

/** Un empujón de rueda, ya redondeado al décimo de centímetro que se teclea a
 *  mano. Si el redondeo se come el cambio —2.0 × 1.04 vuelve a 2.0— se mueve un
 *  décimo a la fuerza, porque una rueda que no mueve nada se siente rota. */
function conLaRueda(cm: number, factor: number): number {
  const v = Math.round(cm * factor * 10) / 10;
  const movido = v !== cm ? v : Math.round((cm + (factor > 1 ? 0.1 : -0.1)) * 10) / 10;
  return Math.max(MINIMO_CM, movido);
}

function DondeVa({
  src,
  srcOriginal,
  modelo,
  tecnica,
  lista,
  talla,
  posicion,
  onPosicion,
  onTalla,
  onListo,
  ajuste,
  anchoCm,
  altoCm,
  onMedida,
  onArte,
  preparacion,
  alMaximo,
}: {
  onListo: () => void;
  src: string;
  srcOriginal?: string | undefined;
  preparacion: {
    readonly bitacora: readonly string[];
    readonly puntos: number;
    readonly anchoPx: number;
    readonly altoPx: number;
    readonly resultado: import("@/lib/logo-imagen").Resultado;
  } | null;
  anchoCm: number | null;
  altoCm: number | null;
  onMedida: (a: number, b: number) => void;
  onArte: (d: string) => void;
  modelo: string;
  tecnica: string;
  lista: Lista;
  talla: string;
  posicion: string;
  onPosicion: (c: string) => void;
  onTalla: (t: string) => void;
  ajuste: AjusteDeLogotipo | null;
  alMaximo: boolean;
}) {
  /* Cerrado por omisión. Que las veintiuna variantes se abrieran solas era
   * justo lo que hacía ilegible la pantalla. */
  const [verVariantes, setVerVariantes] = useState(false);
  /* El retoque del arte vive AQUÍ y no en otra ventana. Eran dos modales que
   * hablaban del mismo logotipo y obligaban a cerrar uno para abrir el otro.
   *
   * ABIERTO POR DEFAULT, y ahora además ARRIBA DE TODO. Pedido del dueño del
   * producto: la herramienta de recorte/fondo/contorno quedaba detrás de un
   * clic al pie de la pantalla y casi nadie la encontraba. Arranca desplegada
   * y encabeza el paso; quien no la necesita la cierra con el mismo botón. */
  const [retocar, setRetocar] = useState(true);
  /* Lo que el ajuste acaba de generar, todavía sin aplicar.
   *
   * POR QUÉ EXISTE. El arte preparado se veía en una miniatura del compilador,
   * y para verlo dentro del aro —que es donde se decide si sirve— había que
   * aceptarlo antes. Era pedir un acto de fe justo en el paso que existe para
   * no tener que darlo. Ahora el bastidor lo enseña en cuanto se genera.
   *
   * SIGUE SIN APLICARSE. Esto es una vista, no una decisión: el arte del pedido
   * y su medida cambian con USAR LOGOTIPO y no antes. Se dice en pantalla para
   * que nadie confunda lo que está viendo con lo que ya quedó. */
  const [previa, setPrevia] = useState<{
    png: string;
    anchoCm: number | null;
    altoCm: number | null;
  } | null>(null);
  const cerrarRetoque = () => {
    setRetocar(false);
    setPrevia(null);
  };

  /* EL BASTIDOR TIENE QUE ENSEÑAR EL ARTE QUE SE ESTÁ DECIDIENDO.
   *
   * Este era el defecto que se reportó: al oprimir AJUSTAR LOGOTIPO la imagen
   * del bastidor cambiaba —porque `src` sí se actualizaba con la previa— pero
   * el DIBUJO seguía calculado con `anchoCm`/`altoCm`, que son la medida que ya
   * tiene el pedido. Resultado: el logotipo nuevo dibujado al tamaño del
   * viejo, dentro del aro del viejo. La pantalla se llama "Cómo entra en el
   * bastidor" y estaba contestando por otro logotipo.
   *
   * Con la medida de la previa se rehace el ajuste completo —posición, talla,
   * tope y aro— para que el dibujo, el bastidor y el texto de al lado hablen
   * los tres del mismo arte.
   *
   * SIGUE SIN APLICARSE, y eso no cambia: `previa` es una vista. El renglón de
   * `previa-sin-aplicar` que va debajo lo dice con todas sus letras, y el arte
   * del pedido no se mueve hasta USAR LOGOTIPO. */
  const ajusteDeLaPrevia = useMemo(() => {
    if (previa?.anchoCm == null || previa.altoCm == null || !posicion) return null;
    const r = ajustarLogotipo({
      anchoCm: previa.anchoCm,
      altoCm: previa.altoCm,
      posicion,
      talla,
      modelo,
      tipo: 1,
      lista: listaValida(lista),
      alMaximo,
    });
    return esFallo(r) ? null : r;
  }, [previa, posicion, talla, modelo, lista, alMaximo]);

  /** El que manda en el dibujo: el de la previa si hay una, el del pedido si no. */
  const ajusteEnElAro = ajusteDeLaPrevia ?? ajuste;

  /* EL RENGLÓN QUE VIAJARÍA AL SISTEMA, ARMADO CON LA VERDAD DE ESTA PANTALLA.
   *
   * `preparacion.resultado` trae la medida con la que el compilador midió el
   * ARCHIVO —4.30 × 3.40 cm en un aro de 11, en la prueba— y esa no es la
   * medida del bordado: la del bordado la deciden la posición, la talla y el
   * tamaño que se eligió aquí, y son las que se cobran y se firman.
   *
   * Montar el envío tal cual dejaba la pantalla contradiciéndose sola: la
   * franja de arriba decía 10.2 × 8.0 cm en aro 13 y el renglón de abajo 4.30
   * × 3.40 en aro 11, del mismo logotipo y a dos dedos de distancia. Lo que
   * viaja tiene que ser lo que se cobró.
   *
   * Del compilador se conserva lo que solo él sabe —el contorno, sus
   * segmentos, la confianza— y se reemplaza lo que esta pantalla decide. */

  const todas = useMemo(
    () => posicionesDelModelo(modelo).filter((p) => p.sublinea !== "05" && p.sublinea !== "09"),
    [modelo],
  );
  const porLugar = useMemo(() => {
    const m = new Map<string, PosicionDelCatalogo[]>();
    for (const p of todas) {
      const g = encuadreDe(p.descripcion).nombre;
      if (!m.has(g)) m.set(g, []);
      m.get(g)!.push(p);
    }
    return m;
  }, [todas]);

  const actual = buscarPosicion(posicion);
  const lugarActual = actual ? encuadreDe(actual.descripcion).nombre : null;
  const hermanas = lugarActual ? (porLugar.get(lugarActual) ?? []) : [];
  const tallas = actual ? tallasDePosicion(actual) : [];

  const medida = (p: PosicionDelCatalogo) => {
    const m = maximoDe(p, talla);
    if (m == null) return `sin medida en ${talla}`;
    return m.modo === "diametro" ? `aro ${m.aroCm} cm` : `${m.anchoCm} × ${m.altoCm} cm`;
  };

  /** Al cambiar de lugar se toma su primera posición: elegir el lugar es la
   *  decisión, la variante exacta es un detalle que casi nunca se toca. */
  const irALugar = (lugar: string) => {
    const primera = porLugar.get(lugar)?.[0];
    if (primera) {
      onPosicion(clavePosicion(primera));
      setVerVariantes(false);
      /* Elegir el lugar ES terminar este paso. Pedir además un toque en la
       * pestaña de al lado sería cobrar dos veces la misma decisión. El medio
       * segundo deja ver cómo cambió la medida antes de mover la pantalla. */
      avanzar();
    }
  };

  /** Agrandar o achicar el logotipo desde el bastidor, con la rueda o con los
   *  dos botones.
   *
   *  SE MIDE DESDE LO QUE SE VE, no desde lo que se pidió. Si alguien escribió
   *  20 cm en una posición que topa en 8, lo dibujado son 8: rodar hacia abajo
   *  tiene que achicar desde ahí y no gastar quince muescas bajando de 20 a 8
   *  sin que la pantalla se mueva. Hacia arriba el sistema vuelve a reducir y
   *  lo dice en «Qué hizo el sistema»: el tope se ve, no se adivina.
   *
   *  La proporción se conserva siempre. Un logotipo deformado es de los errores
   *  que se descubren ya bordados. */
  const escalarEnElAro = (factor: number) => {
    if (!ajuste) return;
    const { anchoCm: a, altoCm: b } = ajuste.final;
    const ancho = conLaRueda(a, factor);
    onMedida(ancho, Math.max(MINIMO_CM, Math.round((ancho / (a / b)) * 10) / 10));
  };

  /* Se avisa una sola vez por visita: si alguien vuelve a "Medida y lugar" a
   * corregir, la pantalla no se le escapa otra vez de las manos. */
  const [yaAvanzo, setYaAvanzo] = useState(false);
  const avanzar = () => {
    if (yaAvanzo) return;
    setYaAvanzo(true);
    window.setTimeout(onListo, 550);
  };

  /* El panel del compilador, armado aparte para que la cabecera de arriba se
   * lea de un vistazo: ahí lo que importa es el estado abierto/cerrado, no
   * treinta líneas de props en medio del marcado. */
  const compilador = (
    <AjustarLogotipo
      src={src}
      /* LA POSICIÓN Y LA TÉCNICA LAS DECIDE ESTA PANTALLA, no el panel.
       *
       * Hasta aquí el compilador guardaba las suyas y nadie se lo decía, así
       * que el paso 1 tenía dos respuestas vivas a «¿dónde va?» y USAR
       * LOGOTIPO guardaba como medida definitiva una calculada contra la del
       * panel. Ahora hay una sola, y es la de los botones de «El lugar». */
      posicionFijada={posicion}
      tecnicaFijada={tecnicaDelCompilador(tecnica)}
      onResultado={(r) =>
        setPrevia(
          r.lista
            ? { png: r.lista.png, anchoCm: r.anchoCm, altoCm: r.altoCm }
            : /* Sin JPG no hay nada que enseñar, y dejar puesta la previa
               * anterior sería enseñar el ajuste de antes como si fuera el de
               * ahora. */
              null,
        )
      }
      onUsar={(r) => {
        if (r.lista) onArte(r.lista.png);
        if (r.anchoCm != null && r.altoCm != null) onMedida(r.anchoCm, r.altoCm);
        cerrarRetoque();
      }}
    />
  );

  return (
    <>
      {/* ── EL ARTE, PRIMERO ─────────────────────────────────────────────
       * DÓNDE ESTABA Y POR QUÉ SE MOVIÓ. Vivía al FINAL del paso, después de
       * la medida y del bastidor, detrás de un renglón de texto azul del
       * tamaño de un pie de foto. Era la herramienta que decide el recorte, el
       * fondo y el contorno —o sea, de la que sale la proporción con la que se
       * calculan la medida, el aro, el tamaño cobrable y el precio— y estaba
       * presentada como una nota al pie.
       *
       * El orden de la pantalla ahora es el orden del trabajo: se prepara el
       * arte, y con el arte ya limpio se decide de qué tamaño va y dónde.
       *
       * LA CABECERA ES LA TARJETA; EL PANEL NO VA DENTRO DE OTRA CAJA.
       * `AjustarLogotipo` ya dibuja sus propias secciones con su borde y su
       * papel: meterlas en una tarjeta más sería una caja dentro de otra caja,
       * que es exactamente el ruido que esta pantalla vino a quitar. Lo que
       * las une es el estado de la cabecera —teñida y con la flecha girada
       * mientras está abierta—, no un marco que las encierre. */}
      <section className="mt-4">
        <button
          type="button"
          onClick={() => (retocar ? cerrarRetoque() : setRetocar(true))}
          data-testid="retocar-arte"
          aria-expanded={retocar}
          className={`press flex w-full items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition-colors duration-200 ${
            retocar
              ? "border-primary/45 bg-brand-50"
              : "border-border bg-card shadow-[var(--shadow-soft)]"
          }`}
        >
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Sparkles className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-marca text-lg leading-tight font-semibold text-foreground">
              Retoca el arte
            </span>
            <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
              Recorte, fondo y contorno. De aquí sale la proporción con la que se calculan la
              medida, el bastidor y el precio.
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2 text-primary">
            <span className="hidden text-[11px] font-bold tracking-[0.12em] uppercase sm:inline">
              {retocar ? "Ocultar" : "Abrir"}
            </span>
            <ChevronRight
              className={`size-5 transition-transform duration-200 ${retocar ? "rotate-90" : ""}`}
              aria-hidden
            />
          </span>
        </button>
        {retocar && <div data-testid="compilador-en-linea">{compilador}</div>}
      </section>

      <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
        <div className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5">
          {/* ── La medida, a mano ─────────────────────────────────────── */}
          <Apartado>De qué tamaño lo quieres</Apartado>
          {/* La medida que se enseña es la FINAL, la del dibujo de al lado. La
           * pedida solo sobrevive cuando no hay ajuste que calcular; enseñar una
           * y dibujar la otra es la contradicción que este panel existe para no
           * tener. */}
          <MedidaLibre
            anchoCm={ajuste?.final.anchoCm ?? anchoCm}
            altoCm={ajuste?.final.altoCm ?? altoCm}
            onMedida={onMedida}
          />

          <Apartado className="mt-6">El lugar</Apartado>
          <div className="mt-2 flex flex-wrap gap-1.5" data-testid="lugares">
            {LUGARES.filter((l) => porLugar.has(l)).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => irALugar(l)}
                data-testid={`lugar-${l.replace(/\s+/g, "-")}`}
                aria-pressed={l === lugarActual}
                className={`touch press rounded-xl border px-3 py-2 text-xs font-bold ${
                  l === lugarActual
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground"
                }`}
              >
                {l}
              </button>
            ))}
          </div>

          {actual && (
            <>
              <Apartado className="mt-6">La instrucción que recibe producción</Apartado>
              <p
                className="mt-1 rounded-xl border border-border bg-background p-3 text-sm leading-snug text-foreground"
                data-testid="instruccion-posicion"
              >
                {actual.especificacion || actual.descripcion}
              </p>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                {posicion} · máximo {medida(actual)}
              </p>

              {hermanas.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setVerVariantes((v) => !v)}
                    data-testid="ver-variantes"
                    aria-expanded={verVariantes}
                    className="press mt-3 inline-flex items-center gap-1 text-xs font-bold text-primary"
                  >
                    <ChevronRight
                      className={`size-3.5 transition-transform ${verVariantes ? "rotate-90" : ""}`}
                      aria-hidden
                    />
                    {verVariantes ? "Ocultar" : `Ver las ${hermanas.length} formas de bordar aquí`}
                  </button>

                  {verVariantes && (
                    <ul className="mt-2 grid gap-1" data-testid="variantes">
                      {hermanas.map((p) => {
                        const c = clavePosicion(p);
                        const es = c === posicion;
                        return (
                          <li key={c}>
                            <button
                              type="button"
                              onClick={() => {
                                onPosicion(c);
                                avanzar();
                              }}
                              data-testid={`variante-${c}`}
                              aria-pressed={es}
                              className={`w-full rounded-lg px-2 py-1.5 text-left ${
                                es ? "bg-brand-50 ring-1 ring-primary" : "hover:bg-secondary"
                              }`}
                            >
                              <span className="block text-[11px] leading-snug text-foreground">
                                {p.descripcion}
                              </span>
                              <span className="block font-mono text-[10px] text-muted-foreground">
                                {c} · {medida(p)}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              )}

              <Apartado className="mt-6">Talla</Apartado>
              <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="tallas">
                {tallas.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onTalla(t)}
                    data-testid={`talla-${t}`}
                    aria-pressed={t === talla}
                    className={`press rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold ${
                      t === talla
                        ? "border-primary bg-brand-50 text-foreground"
                        : "border-border bg-background text-muted-foreground"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                El máximo se tabula talla por talla. Cambiarla puede cambiar la medida.
              </p>
            </>
          )}
        </div>

        {/* ── El bastidor, dibujado ───────────────────────────────────── */}
        <div className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5">
          <Apartado>Cómo entra en el bastidor</Apartado>
          <div className="mt-2">
            {ajusteEnElAro ? (
              <PreviaDelAro
                posicion={ajusteEnElAro.posicion.clave}
                anchoCm={ajusteEnElAro.final.anchoCm}
                altoCm={ajusteEnElAro.final.altoCm}
                /* Mientras hay un ajuste recién generado, el aro enseña ESE: es
                 * lo que se está decidiendo. El «antes» pasa a ser el arte que
                 * hoy tiene el pedido, que es contra lo que se compara. */
                src={previa?.png ?? src}
                srcOriginal={previa ? src : (srcOriginal ?? null)}
                onEscalar={escalarEnElAro}
              />
            ) : (
              <p className="text-xs text-muted-foreground">
                Ajusta primero la medida del logotipo para poder dibujarlo dentro del aro.
              </p>
            )}
          </div>

          {/* Lo que se ve es el ajuste recién hecho, y todavía no es el del
           * pedido. Decirlo cuesta un renglón; no decirlo cuesta un bordado con
           * el arte que se creyó aplicado. */}
          {previa && (
            <p
              className="mt-2 rounded-lg border border-primary/40 bg-brand-50 p-2 text-[11px] leading-snug text-foreground"
              data-testid="previa-sin-aplicar"
            >
              Así quedó el arte preparado. <b>Todavía no se aplica</b>: con USAR LOGOTIPO se queda
              este
              {previa.anchoCm != null && previa.altoCm != null
                ? ` y su medida de ${previa.anchoCm.toFixed(1)} × ${previa.altoCm.toFixed(1)} cm`
                : ""}
              .
            </p>
          )}

          {/* ── El desglose completo ─────────────────────────────────────
           * Todo lo que se le hizo al logotipo, en el orden en que pasó: primero
           * lo que se le hizo al ARCHIVO —contorno, límites, recorte, JPG— y
           * después lo que se le hizo a la MEDIDA —encuadre en el bastidor, tope
           * de la posición, talla—. Van juntos porque son una sola cadena: el
           * recorte cambia la proporción, la proporción cambia el encuadre, el
           * encuadre cambia el tamaño cobrable y el tamaño cambia el precio. */}
          {preparacion && preparacion.bitacora.length > 0 && (
            <>
              <Apartado className="mt-6">Qué se le hizo al arte</Apartado>
              <ol className="mt-1.5 grid gap-1" data-testid="desglose-del-arte">
                {preparacion.bitacora.map((paso, i) => (
                  <li key={`${i}-${paso}`} className="flex gap-1.5 text-xs leading-snug">
                    <span className="mt-px shrink-0 font-mono text-[10px] text-muted-foreground">
                      {i + 1}.
                    </span>
                    <span className="text-foreground">{paso}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-1 text-[11px] text-muted-foreground" data-testid="limites-del-arte">
                Los límites del logotipo se marcaron con {preparacion.puntos}{" "}
                {preparacion.puntos === 1 ? "punto" : "puntos"} de contorno, y de ahí salió el
                recorte de {preparacion.anchoPx} × {preparacion.altoPx} px con el que se mide.
              </p>
            </>
          )}

          {ajuste && ajuste.cambios.length > 0 && (
            <>
              <Apartado className="mt-6">Qué hizo el sistema con la medida</Apartado>
              <ul className="mt-1.5 grid gap-1.5" data-testid="que-hizo">
                {ajuste.cambios.map((c) => (
                  <li key={c.id} className="text-xs leading-snug">
                    <span className="font-medium text-foreground">{c.que}</span>{" "}
                    <span className="text-muted-foreground">{c.porQue}</span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {ajuste && ajuste.pendientes.length > 0 && (
            <>
              <Apartado className="mt-6">Lo que no se puede prometer</Apartado>
              <ul className="mt-1.5 grid gap-1.5" data-testid="pendientes-del-ajuste">
                {ajuste.pendientes.map((p) => (
                  <li
                    key={p}
                    className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] leading-snug text-amber-900 dark:text-amber-200"
                  >
                    {p}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </>
  );
}

/* ── La medida, escrita a mano ───────────────────────────────────────────── */

/** Ancho y alto en centímetros, a mano.
 *
 * POR QUÉ HACÍA FALTA. El sistema derivaba el tamaño del logotipo del tamaño
 * elegido y de la posición, y no había manera de decirle «este va de 6 × 4». La
 * colaboradora sabe cosas que la tabla no: que el cliente lo quiere chico, que
 * junto a otro logotipo tiene que igualar. Ahora se escribe.
 *
 * La proporción se mantiene por omisión —deformar un logotipo es la clase de
 * error que se descubre bordado— y se puede soltar a sabiendas. */
function MedidaLibre({
  anchoCm,
  altoCm,
  onMedida,
}: {
  anchoCm: number | null;
  altoCm: number | null;
  onMedida: (a: number, b: number) => void;
}) {
  const [ligado, setLigado] = useState(true);

  if (anchoCm == null || altoCm == null) {
    return (
      <p className="mt-1 text-xs text-muted-foreground">
        Sube y ajusta el logotipo para poder darle medida.
      </p>
    );
  }

  const proporcion = anchoCm / altoCm;
  const cambiar = (lado: "ancho" | "alto", valor: number) => {
    if (!Number.isFinite(valor) || valor <= 0) return;
    const v = Math.round(valor * 10) / 10;
    if (!ligado) {
      onMedida(lado === "ancho" ? v : anchoCm, lado === "alto" ? v : altoCm);
      return;
    }
    if (lado === "ancho") onMedida(v, Math.round((v / proporcion) * 10) / 10);
    else onMedida(Math.round(v * proporcion * 10) / 10, v);
  };

  return (
    <div className="mt-1.5">
      <div className="flex flex-wrap items-end gap-2">
        <Campo etiqueta="Ancho" valor={anchoCm} onCambio={(v) => cambiar("ancho", v)} />
        <span className="pb-2 text-sm text-muted-foreground">×</span>
        <Campo etiqueta="Alto" valor={altoCm} onCambio={(v) => cambiar("alto", v)} />
        <span className="pb-2 text-xs text-muted-foreground">cm</span>
        <button
          type="button"
          onClick={() => setLigado((v) => !v)}
          data-testid="ligar-proporcion"
          aria-pressed={ligado}
          className={`press ml-auto rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${
            ligado
              ? "border-primary bg-brand-50 text-foreground"
              : "border-border bg-background text-muted-foreground"
          }`}
        >
          {ligado ? "Proporción ligada" : "Proporción libre"}
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5" data-testid="medidas-rapidas">
        {[4, 6, 8, 10, 13].map((cm) => (
          <button
            key={cm}
            type="button"
            onClick={() => cambiar("ancho", cm)}
            data-testid={`ancho-${cm}`}
            className="press rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-bold text-muted-foreground"
          >
            {cm} cm de ancho
          </button>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Si te pasas del máximo de la posición, el sistema lo reduce y te lo dice.
      </p>
    </div>
  );
}

function Campo({
  etiqueta,
  valor,
  onCambio,
}: {
  etiqueta: string;
  valor: number;
  onCambio: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="block text-[10px] text-muted-foreground uppercase">{etiqueta}</span>
      <input
        type="number"
        inputMode="decimal"
        min={0.5}
        step={0.1}
        value={valor}
        onChange={(e) => onCambio(Number(e.target.value))}
        aria-label={`${etiqueta} en centímetros`}
        data-testid={`medida-${etiqueta.toLowerCase()}`}
        /* 44 px DE ALTO, como todo lo que se toca aquí.
         *
         * El piso global de `styles.css` cubre `button` y `select` — no
         * `input`. Estos dos campos son los controles de captura más tocados
         * del paso 1 y medían 34 px: por debajo del mínimo que el propio
         * proyecto declara innegociable. Y el borde sube a 2 px porque el de
         * 1 px daba 1.34:1 contra el papel, muy lejos del 3:1 que WCAG pide
         * para la frontera de un control. */
        className="mt-0.5 h-11 w-20 rounded-lg border-2 border-input bg-card px-2 text-center font-mono text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
      />
    </label>
  );
}
