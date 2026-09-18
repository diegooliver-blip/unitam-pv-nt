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
import { PreviaDelAro } from "@/components/erp/PreviaDelAro";
import { aroParaLaPosicion, topeDeLaPosicionElegida } from "@/lib/aro-posicion";
import { MapaDeHilos } from "@/components/erp/MapaDeHilos";
import { AjustarLogotipo } from "@/components/erp/AjustarLogotipo";
import { ResumenDelBordado } from "@/components/erp/ResumenDelBordado";
import type { MapaDeHilos as Mapa } from "@/lib/hilos-mapa";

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
  } | null;
};

export function EstudioDeBordado({
  src,
  srcOriginal,
  srcBordado,
  modelo,
  tecnica,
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
      lista: "MENUDEO",
      alMaximo,
    });
    return esFallo(r) ? null : r;
  }, [anchoCm, altoCm, posicion, talla, modelo, alMaximo]);

  return (
    <div className="mx-auto max-w-5xl" data-testid="estudio-de-bordado">
      {/* ── Las tres pestañas ──────────────────────────────────────────── */}
      <nav className="sticky top-0 z-10 -mx-4 flex gap-1 bg-background px-4 pt-1 pb-2">
        {PESTANAS.map((p) => {
          const activa = p.id === pestana;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPestana(p.id)}
              data-testid={`pestana-${p.id}`}
              aria-current={activa ? "step" : undefined}
              className={`touch press flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 ${
                activa
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              <p.Icono className="size-4 shrink-0" aria-hidden />
              {/* EL NÚMERO Y EL TÍTULO EN font-marca, más grandes que antes:
               * son el mapa de las tres pestañas y tienen que leerse antes que
               * cualquier otra letra de la fila. */}
              <span className="flex min-w-0 items-baseline gap-1 truncate">
                <span className="font-marca text-base leading-none font-semibold">{p.n}</span>
                <span className="font-marca truncate text-[13px] leading-none font-semibold">
                  {p.titulo}
                </span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* ── La respuesta, siempre visible ──────────────────────────────── */}
      {ajuste && <Respuesta ajuste={ajuste} />}

      {pestana === "donde" && (
        <DondeVa
          src={src}
          srcOriginal={srcOriginal}
          modelo={modelo}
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
        <div className="mt-4 rounded-2xl border border-border bg-card p-4">
          <ResumenDelBordado ajuste={ajuste} mapa={mapa} tecnica={tecnica} />
        </div>
      )}

      {/* ── El final de cada paso ──────────────────────────────────────
       * Las pestañas de arriba dicen DÓNDE estás; esto dice qué sigue. Sin un
       * cierre al pie, terminar un paso era subir la pantalla y acordarse de
       * tocar la pestaña de al lado — y en el primer paso, que trae el lugar
       * de todos los días ya puesto, casi nadie lo tocaba y el avance
       * automático nunca se disparaba. El camino tiene que poder recorrerse
       * hacia adelante sin regresar por arriba. */}
      <PieDelPaso pestana={pestana} onPaso={setPestana} onFinalizar={onFinalizar} />
    </div>
  );
}

function PieDelPaso({
  pestana,
  onPaso,
  onFinalizar,
}: {
  pestana: Pestana;
  onPaso: (p: Pestana) => void;
  onFinalizar: () => void;
}) {
  const final = pestana === "resumen";
  const sigue: Pestana = pestana === "donde" ? "hilos" : "resumen";
  return (
    <div className="mt-4 mb-2 flex justify-end">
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
function Respuesta({ ajuste }: { ajuste: AjusteDeLogotipo }) {
  /* El bastidor sale de la MISMA cuenta que el dibujo de al lado. Tenerlo en
   * dos lados con dos cuentas distintas producía lo peor que puede hacer una
   * pantalla: contradecirse a sí misma —"sin aro" arriba y "bastidor de 11 cm"
   * a la derecha—. Que una posición se mida en centímetros libres no quiere
   * decir que se borde sin bastidor: se monta igual, y cuál se monta lo decide
   * `aroParaLaPosicion`. */
  const diagonal = Math.sqrt(ajuste.final.anchoCm ** 2 + ajuste.final.altoCm ** 2);
  const { aro } = aroParaLaPosicion(topeDeLaPosicionElegida(ajuste.posicion.clave), diagonal);
  return (
    <div
      className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-4"
      data-testid="respuesta"
    >
      <Dato
        etiqueta="Queda de"
        valor={`${ajuste.final.anchoCm.toFixed(1)} × ${ajuste.final.altoCm.toFixed(1)} cm`}
        pie={ajuste.cabiaSinAjustar ? "cabe sin cambios" : "se redujo para caber"}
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
      <Dato
        etiqueta="Cuesta"
        valor={ajuste.tamano.precio != null ? formatoMXN(ajuste.tamano.precio) : "—"}
        pie="lo decide la posición"
      />
    </div>
  );
}

function Dato({ etiqueta, valor, pie }: { etiqueta: string; valor: string; pie: string }) {
  return (
    <div className="bg-card px-3 py-2.5">
      <p className="text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
        {etiqueta}
      </p>
      <p className="mt-0.5 font-display text-base leading-tight font-semibold text-foreground">
        {valor}
      </p>
      <p className="text-[10px] text-muted-foreground">{pie}</p>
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
  } | null;
  anchoCm: number | null;
  altoCm: number | null;
  onMedida: (a: number, b: number) => void;
  onArte: (d: string) => void;
  modelo: string;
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
   * ABIERTO POR DEFAULT. Pedido del dueño del producto: la herramienta de
   * recorte/fondo/contorno quedaba detrás de un clic y casi nadie la
   * encontraba. Arranca desplegada; quien no la necesita la cierra con el
   * mismo botón. */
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
      lista: "MENUDEO",
      alMaximo,
    });
    return esFallo(r) ? null : r;
  }, [previa, posicion, talla, modelo, alMaximo]);

  /** El que manda en el dibujo: el de la previa si hay una, el del pedido si no. */
  const ajusteEnElAro = ajusteDeLaPrevia ?? ajuste;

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

  return (
    <>
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
        <div className="min-w-0 rounded-2xl border border-border bg-card p-4">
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
        <div className="min-w-0 rounded-2xl border border-border bg-card p-4">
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

      {/* ── Retocar el arte, fuera de la rejilla ─────────────────────────
       * POR QUÉ AQUÍ Y NO DENTRO DE LA TARJETA DE LA IZQUIERDA. Esta opción
       * arranca desplegada -pedido del dueño del producto- y su panel
       * (AjustarLogotipo) puede ser alto. Si viviera dentro de la tarjeta de
       * "De qué tamaño lo quieres", abrir por default empujaría el bastidor
       * de la derecha fuera de la vista en una pantalla angosta: justo la
       * medida y el bastidor que no se pueden perder. Puesta DESPUÉS de las
       * dos tarjetas, abrirla nunca las mueve: ya están arriba.
       *
       * SIN TARJETA PROPIA a propósito: AjustarLogotipo ya dibuja sus propias
       * secciones con `rounded-2xl border` -ponerle otra caja encima sería la
       * caja de más que sobra en esta pantalla. */}
      <div className="mt-6">
        <button
          type="button"
          onClick={() => (retocar ? cerrarRetoque() : setRetocar(true))}
          data-testid="retocar-arte"
          aria-expanded={retocar}
          className="press inline-flex items-center gap-1.5 text-sm font-bold text-primary"
        >
          <Sparkles className="size-4" aria-hidden />
          {retocar ? "Ocultar el retoque del arte" : "Retocar el arte (recorte, fondo, contorno)"}
        </button>
        {retocar && (
          <div className="mt-2 border-t border-border pt-3" data-testid="compilador-en-linea">
            <AjustarLogotipo
              src={src}
              onResultado={(r) =>
                setPrevia(
                  r.lista
                    ? { png: r.lista.png, anchoCm: r.anchoCm, altoCm: r.altoCm }
                    : /* Sin JPG no hay nada que enseñar, y dejar puesta la
                       * previa anterior sería enseñar el ajuste de antes como
                       * si fuera el de ahora. */
                      null,
                )
              }
              onUsar={(r) => {
                if (r.lista) onArte(r.lista.png);
                if (r.anchoCm != null && r.altoCm != null) onMedida(r.anchoCm, r.altoCm);
                cerrarRetoque();
              }}
            />
          </div>
        )}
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
        className="mt-0.5 w-20 rounded-lg border border-input bg-background px-2 py-1.5 text-center font-mono text-sm outline-none focus:border-primary"
      />
    </label>
  );
}
