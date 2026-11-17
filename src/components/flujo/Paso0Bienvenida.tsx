import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, RotateCcw, Trash2 } from "lucide-react";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { usePedido } from "@/lib/pedido-erp";
import { haceCuanto } from "@/lib/borrador";
import { Pregunta } from "@/components/tela";
import "./bienvenida-mostradores.css";

/* Bienvenida · el primer viewport de «El pedido se cose».
 *
 * POR QUÉ EXISTE ANTES DEL PASO 1. El cliente que ya está en la base y el que
 * se captura por primera vez no son el mismo trabajo: el registrado se
 * resuelve con tres letras y un toque; el nuevo, con lo que pide el SAT.
 * Preguntarlo aquí ahorra entrar a una pantalla y descubrir después cuál de
 * los dos caminos tocaba.
 *
 * UNA PREGUNTA, DOS MOSTRADORES (docs/rediseno/09-alta-costura.md, idea 4).
 * La pregunta en Playfair y las dos respuestas como mostradores de vidrio de
 * aparador, cada uno ENTERO tocable y con su escena viva en SVG: el carrete
 * ya cosido con su etiqueta que se mece (ya es cliente) y la etiqueta en
 * blanco con la aguja de la primera puntada (es la primera vez).
 * Al tocar, ESE mostrador crece hasta cubrir la pantalla: el velo nace con
 * su rectángulo y su misma materia (`clip-path` por WAAPI) y lleva SU escena,
 * que viaja del hueco de la vitrina al centro creciendo (portada v2: se lee
 * como el mismo mostrador, no como otro color que entra). El otro se retira
 * y se avanza al paso 1 a
 * los `AVANCE_MS`, sin esperar a que la animación termine ni a que exista:
 * sin `Element.animate` o con movimiento reducido se avanza en el mismo toque.
 * Mismo contrato que tenía `BurbujaOpcion`: un toque, un solo `onElegir`.
 *
 * Aquí no se monta `TelaViva`: el fondo vivo lo pone el armazón.
 */

type Modo = "registrado" | "nuevo";
/* El velo crece en CRECE_MS y el paso 1 entra a los AVANCE_MS: dentro de los
 * 600 ms del brief contando el primer cuadro del paso nuevo. */
const CRECE_MS = 440;
const AVANCE_MS = 470;
type Cubre = { boton: DOMRect; vitrina: DOMRect; modo: Modo };

export function Paso0Bienvenida({
  onElegir,
  onRetomar,
  pedidoNoGuardado = false,
}: {
  onElegir: (modo: "registrado" | "nuevo") => void;
  /* Se avisa si ese borrador traía un cliente YA REGISTRADO: sin ese dato el
   * flujo lo trataba como alta nueva y el bloque de cliente rebotaba hacia
   * adelante al regresar con la flecha. */
  onRetomar: (registrado: boolean) => void;
  /** Se recargó a media captura y el pedido no estaba guardado en la tablet:
   *  se vuelve aquí y se dice por qué, en vez de abrir un resumen vacío. */
  pedidoNoGuardado?: boolean;
  /* Sin orbe (C3). Las dos props se siguen aceptando mientras
   * `routes/index.tsx` las pase. */
  refOrbe?: React.Ref<HTMLSpanElement>;
  orbeEnCamino?: boolean;
}) {
  const { borrador, retomarBorrador, descartarBorrador } = usePedido();
  /* EL PEDIDO A MEDIAS NO SE TIRA SIN PREGUNTAR (Diego, 2026-10-16: «dobles
   * verificaciones antes de borrar algo por error… para TODO el website»).
   * Se tira de dos maneras: con «Descartarlo», y eligiendo un camino mientras
   * se ofrece (`routes/index.tsx` lo descarta para que lo nuevo sí se guarde).
   * Las dos pasan por la misma caja. `vuelta` remonta las burbujas al
   * cancelar: la que «voló» se queda volando y ya no se podría tocar. */
  const [porDescartar, setPorDescartar] = useState<
    null | { tipo: "descartar" } | { tipo: "elegir"; modo: "registrado" | "nuevo" }
  >(null);
  const [vuelta, setVuelta] = useState(0);
  /* El mostrador tocado, y el rectángulo desde el que crece el velo. Un ref
   * aparte cierra el segundo toque antes de que React vuelva a pintar. */
  const [elegido, setElegido] = useState<null | Modo>(null);
  const [cubre, setCubre] = useState<null | Cubre>(null);
  const tomado = useRef(false);
  const reloj = useRef(0);
  const velo = useRef<HTMLDivElement>(null);
  const veloEscena = useRef<HTMLDivElement>(null);
  const grupo = useRef<HTMLDivElement>(null);
  useEffect(() => () => window.clearTimeout(reloj.current), []);
  /* `vuelta` (cancelar la caja) deja los dos mostradores tocables otra vez. */
  useEffect(() => {
    tomado.current = false;
    setElegido(null);
    setCubre(null);
  }, [vuelta]);

  /* Las escenas respiran sólo a la vista: fuera de pantalla o con la pestaña
   * oculta se congelan (09-alta-costura, «los bucles se pausan»). */
  useEffect(() => {
    const el = grupo.current;
    if (!el) return;
    let visible = true;
    const pintar = () => el.toggleAttribute("data-quieto", !visible || document.hidden);
    const io =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver(([e]) => {
            visible = e?.isIntersecting ?? true;
            pintar();
          })
        : null;
    io?.observe(el);
    document.addEventListener("visibilitychange", pintar);
    return () => {
      io?.disconnect();
      document.removeEventListener("visibilitychange", pintar);
    };
  }, []);

  /* El velo nace con el rectángulo del mostrador y crece hasta la pantalla.
   * Si `animate` no existe o falla, el avance ya está agendado igual. */
  useLayoutEffect(() => {
    const el = velo.current;
    if (!cubre || !el || typeof el.animate !== "function") return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const b = cubre.boton;
    const v = cubre.vitrina;
    const desde = `inset(${b.top}px ${w - b.right}px ${h - b.bottom}px ${b.left}px round 28px)`;
    const curva = "cubic-bezier(0.16, 1, 0.3, 1)";
    try {
      el.animate(
        [
          { clipPath: desde, opacity: 1 },
          { clipPath: "inset(0px 0px 0px 0px round 0px)", opacity: 1 },
        ],
        { duration: CRECE_MS, easing: curva, fill: "forwards" },
      );
      /* La escena viaja del hueco de su vitrina al centro de la pantalla y
       * crece; al final se desvanece para que el paso 1 entre en blanco. */
      const dx = w / 2 - (v.left + v.width / 2);
      const dy = h * 0.44 - (v.top + v.height / 2);
      const k = Math.min(1.9, (w * 0.62) / Math.max(1, v.width));
      veloEscena.current?.animate(
        [
          { transform: "translate(0, 0) scale(1)", opacity: 1 },
          { transform: `translate(${dx}px, ${dy}px) scale(${k})`, opacity: 1, offset: 0.72 },
          { transform: `translate(${dx}px, ${dy - 8}px) scale(${k * 1.03})`, opacity: 0 },
        ],
        { duration: CRECE_MS, easing: curva, fill: "forwards" },
      );
    } catch {
      /* sin clip-path animable: el velo aparece entero y se avanza igual */
    }
  }, [cubre]);

  const avanzar = (modo: Modo, boton: HTMLElement) => {
    tomado.current = true;
    setElegido(modo);
    const reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducido || typeof boton.animate !== "function") {
      onElegir(modo);
      return;
    }
    const rb = boton.getBoundingClientRect();
    const rv = boton.querySelector(".mostrador__vitrina")?.getBoundingClientRect() ?? rb;
    setCubre({ boton: rb, vitrina: rv, modo });
    reloj.current = window.setTimeout(() => onElegir(modo), AVANCE_MS);
  };

  const elegir = (modo: Modo, boton: HTMLElement) => {
    if (tomado.current) return;
    if (borrador) {
      /* Con un pedido a medias primero se pregunta; no se anima nada que la
       * caja pueda cancelar. */
      tomado.current = true;
      setPorDescartar({ tipo: "elegir", modo });
      return;
    }
    avanzar(modo, boton);
  };
  const estado = (modo: Modo) =>
    elegido === null ? undefined : elegido === modo ? "elegido" : "retira";

  return (
    <div className="relative mx-auto flex w-full max-w-4xl min-[1600px]:max-w-6xl flex-col items-center px-4 pt-2 pb-6 text-center">
      {/* La marca y la sucursal ya las pone el armazón (Header y pie): aquí
       * no se repiten. */}

      {/* El pedido a medias que quedó en esta tablet. No se restaura solo: el
       * cliente de enfrente puede no ser el de hace una hora. Cuelga del hilo
       * como una etiqueta que se ofrece, no como una caja que interrumpe.
       * Retomarlo pide firmar otra vez: la firma aprueba un diseño que se
       * vio, no uno que salió del disco. */}
      {!borrador && pedidoNoGuardado && (
        <p
          role="status"
          data-testid="pedido-no-guardado"
          className="mt-1 max-w-md text-sm font-semibold text-destructive"
        >
          El pedido que estabas capturando no quedó guardado en la tablet. Empieza uno nuevo.
        </p>
      )}
      {borrador && (
        <div className="tela-etiqueta mt-1 cursor-default" style={{ ["--i" as string]: 0 }}>
          <span className="tela-etiqueta__cordon" aria-hidden="true" />
          <div
            role="group"
            aria-label="Pedido a medias"
            className="tela-etiqueta__papel"
            style={{ maxWidth: "min(26rem, 88vw)", padding: "20px 18px 14px" }}
          >
            <span className="tela-etiqueta__ojal" aria-hidden="true" />
            <span className="tela-etiqueta__titulo">Quedó un pedido a medias</span>
            <span className="text-[0.95rem] font-semibold text-[var(--tela-tinta)]">
              {borrador.encabezado.cliente || "Sin cliente capturado"}
              <span className="font-normal text-[var(--tela-texto-2)]">
                {" · "}
                {borrador.partidas.length} {borrador.partidas.length === 1 ? "partida" : "partidas"}
                {" · "}
                {haceCuanto(borrador.en)}
              </span>
            </span>
            <span className="text-xs leading-snug text-[var(--tela-texto-2)]">
              Si lo retomas habrá que volver a firmar.
            </span>
            <span className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  /* Si ya caducó (más de ocho horas) no se retoma nada. */
                  if (retomarBorrador()) onRetomar(borrador.encabezado.registrado);
                }}
                className="tela-chip"
                aria-pressed="true"
              >
                <RotateCcw className="size-4" aria-hidden />
                Retomar ese pedido
              </button>
              <button
                type="button"
                onClick={() => setPorDescartar({ tipo: "descartar" })}
                className="tela-chip"
              >
                <Trash2 className="size-4" aria-hidden />
                Descartarlo
              </button>
            </span>
          </div>
        </div>
      )}

      {/* Sin logo grande aquí (Diego, 2026-10-28): la marca ya va en el
       * encabezado; la pregunta abre la portada. */}
      <div className={borrador ? "mt-5" : "mt-[clamp(0.75rem,4vh,3rem)]"}>
        <Pregunta id="pregunta-bienvenida" texto="¿Ya es cliente o es la primera vez?" />
      </div>

      <div
        ref={grupo}
        role="group"
        aria-labelledby="pregunta-bienvenida"
        className="mostradores mt-[clamp(1.25rem,4.5vh,3rem)]"
      >
        <Mostrador
          key={`registrado-${vuelta}`}
          id="burbuja-registrado"
          etiqueta="Ya es cliente"
          subtitulo="Tres letras de su nombre y trae su lista y sus logotipos."
          escena={<EscenaYaCosido />}
          estado={estado("registrado")}
          onToca={(b) => elegir("registrado", b)}
        />
        <Mostrador
          key={`nuevo-${vuelta}`}
          id="burbuja-nuevo"
          etiqueta="Es la primera vez"
          subtitulo="Cliente nuevo: sus datos, una sola vez."
          escena={<EscenaPrimeraPuntada />}
          estado={estado("nuevo")}
          onToca={(b) => elegir("nuevo", b)}
        />
      </div>

      {cubre && (
        <div ref={velo} className="mostrador-cubre" aria-hidden="true">
          <div
            ref={veloEscena}
            className="mostrador-cubre__escena"
            style={{
              left: cubre.vitrina.left,
              top: cubre.vitrina.top,
              width: cubre.vitrina.width,
              height: cubre.vitrina.height,
            }}
          >
            {cubre.modo === "registrado" ? <EscenaYaCosido /> : <EscenaPrimeraPuntada />}
          </div>
        </div>
      )}

      {porDescartar && borrador && (
        <ConfirmarAccion
          titulo={`¿Descartar el pedido a medias${
            borrador.encabezado.cliente ? ` de ${borrador.encabezado.cliente}` : ""
          }? ${
            borrador.partidas.length > 0
              ? `Se perderán ${borrador.partidas.length} ${
                  borrador.partidas.length === 1 ? "partida" : "partidas"
                }`
              : "Se pierde lo capturado del cliente"
          }`}
          detalle={
            porDescartar.tipo === "elegir"
              ? "Empezar otro pedido borra de la tablet el que quedó a medias. Para seguirlo, toca «Conservar» y luego «Retomar ese pedido»."
              : "Se borra de la tablet y no se puede recuperar."
          }
          seguro="Conservar"
          destruir={
            porDescartar.tipo === "elegir" ? "Descartar y empezar otro" : "Descartar pedido"
          }
          onCancelar={() => {
            setPorDescartar(null);
            tomado.current = false;
            setVuelta((v) => v + 1);
          }}
          onConfirmar={() => {
            const p = porDescartar;
            setPorDescartar(null);
            if (p.tipo === "elegir") onElegir(p.modo);
            else descartarBorrador();
          }}
        />
      )}
    </div>
  );
}

/** Un mostrador de vidrio: la escena arriba, la respuesta abajo. Todo él es
 *  el botón (área de toque entera). */
function Mostrador({
  id,
  etiqueta,
  subtitulo,
  escena,
  estado,
  onToca,
}: {
  id: string;
  etiqueta: string;
  subtitulo: string;
  escena: React.ReactNode;
  estado: "elegido" | "retira" | undefined;
  onToca: (boton: HTMLButtonElement) => void;
}) {
  return (
    <button
      type="button"
      id={id}
      className="mostrador"
      data-estado={estado}
      aria-describedby={`${id}-sub`}
      onClick={(e) => onToca(e.currentTarget)}
    >
      <span className="mostrador__vitrina" aria-hidden="true">
        {escena}
      </span>
      <span className="mostrador__pie">
        <span>
          <span className="mostrador__etiqueta">{etiqueta}</span>
          <span id={`${id}-sub`} className="mostrador__sub">
            {subtitulo}
          </span>
        </span>
        <span className="mostrador__ir" aria-hidden="true">
          <ArrowRight size={24} strokeWidth={2} />
        </span>
      </span>
    </button>
  );
}

/* El retazo de tela sobre el que se cose: lino con su orilla de arriba
 * apenas ondulada y la de abajo recta, como un corte sobre la mesa. */
const TELA =
  "M20 138 Q 64 133 108 138 T 196 136 T 240 138 V153 a2.5 2.5 0 0 1 -2.5 2.5 H22.5 a2.5 2.5 0 0 1 -2.5 -2.5 Z";

/** Las definiciones de materia de una escena: sombra de contacto difusa,
 *  trama de sarga para la tela, cilindro de hilo y acero de la aguja. Los
 *  ids llevan el `useId` de la escena: la misma escena vive dos veces (en el
 *  mostrador y en el velo que crece) sin pisarse. */
function Materia({ id }: { id: string }) {
  return (
    <defs>
      <filter id={`${id}-difusa`} x="-30%" y="-200%" width="160%" height="500%">
        <feGaussianBlur stdDeviation="2.4" />
      </filter>
      <pattern id={`${id}-sarga`} width="4" height="4" patternUnits="userSpaceOnUse">
        <rect width="4" height="4" className="mo-sarga__fondo" />
        <path d="M-1 1 L1 -1 M0 4 L4 0 M3 5 L5 3" className="mo-sarga__hilo" />
      </pattern>
      <linearGradient id={`${id}-cilindro`} x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" className="mo-cil--sombra" />
        <stop offset="0.22" className="mo-cil--luz" />
        <stop offset="0.38" className="mo-cil--brillo" />
        <stop offset="0.62" className="mo-cil--luz" />
        <stop offset="1" className="mo-cil--sombra" />
      </linearGradient>
      <linearGradient id={`${id}-madera`} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" className="mo-ceja--luz" />
        <stop offset="1" className="mo-ceja--sombra" />
      </linearGradient>
      <linearGradient id={`${id}-papel`} x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" className="mo-papel--luz" />
        <stop offset="1" className="mo-papel--sombra" />
      </linearGradient>
      <linearGradient id={`${id}-acero`} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" className="mo-acero--luz" />
        <stop offset="0.5" className="mo-acero--medio" />
        <stop offset="1" className="mo-acero--sombra" />
      </linearGradient>
    </defs>
  );
}

/** «Ya es cliente»: el carrete ya cosido sobre su retazo con el pespunte
 *  hecho, y la etiqueta con ojal —ya lleva su palomita— que se mece colgada
 *  del alfiler. Proporciones de objeto real y sombras de contacto. */
function EscenaYaCosido() {
  const id = useId().replace(/:/g, "");
  const vueltas = Array.from({ length: 26 }, (_, i) => 40.5 + i * 2.9);
  return (
    <svg className="mostrador__escena" viewBox="0 0 260 170" focusable="false">
      <Materia id={id} />
      <ellipse
        className="mo-contacto"
        cx="130"
        cy="157"
        rx="112"
        ry="3.2"
        filter={`url(#${id}-difusa)`}
      />
      <path className="mo-tela" d={TELA} fill={`url(#${id}-sarga)`} />
      <path className="mo-tela__luz" d="M22 139 Q 64 134 108 139 T 196 137 T 238 139" />
      <path className="mo-puntadas mo-corre" d="M34 148 H226" />
      <ellipse
        className="mo-contacto"
        cx="90"
        cy="134"
        rx="40"
        ry="3"
        filter={`url(#${id}-difusa)`}
      />
      <g className="mo-respira">
        <rect
          className="mo-carrete__alma"
          x="64"
          y="38"
          width="52"
          height="88"
          rx="1.5"
          fill={`url(#${id}-cilindro)`}
        />
        {vueltas.map((y) => (
          <line key={y} className="mo-carrete__vuelta" x1="64.5" x2="115.5" y1={y} y2={y + 1.1} />
        ))}
        <rect
          className="mo-carrete__ceja"
          x="56"
          y="30"
          width="68"
          height="8.5"
          rx="2"
          fill={`url(#${id}-madera)`}
        />
        <rect
          className="mo-carrete__ceja"
          x="56"
          y="125.5"
          width="68"
          height="8.5"
          rx="2"
          fill={`url(#${id}-madera)`}
        />
        <rect className="mo-carrete__canto" x="57" y="30.6" width="66" height="1.2" rx="0.6" />
        <rect className="mo-carrete__canto" x="57" y="126.1" width="66" height="1.2" rx="0.6" />
      </g>
      <path className="mo-hilo" d="M116 72 C 140 68, 152 34, 180 34" />
      <g className="mo-mece">
        <line className="mo-hilo" x1="180" y1="34" x2="180" y2="57" />
        <path
          className="mo-etiqueta"
          fill={`url(#${id}-papel)`}
          d="M163 66 L180 54 L197 66 V121 a3 3 0 0 1 -3 3 H166 a3 3 0 0 1 -3 -3 Z"
        />
        <path className="mo-orilla" d="M167.5 68 L180 59 L192.5 68 V119.5 H167.5 Z" />
        <circle className="mo-ojal" cx="180" cy="66" r="3.6" />
        <rect className="mo-renglon" x="169" y="80" width="22" height="1.6" rx="0.8" />
        <rect className="mo-renglon" x="169" y="86" width="14" height="1.6" rx="0.8" />
        <polyline className="mo-palomita" points="171,104 177,110 189,97" />
      </g>
      <circle className="mo-alfiler" cx="180" cy="34" r="3" />
      <circle className="mo-alfiler__brillo" cx="179" cy="33" r="0.9" />
    </svg>
  );
}

/** «Es la primera vez»: la etiqueta todavía en blanco recargada sobre el
 *  retazo y la aguja de acero que baja, atraviesa la tela y deja la primera
 *  puntada. */
function EscenaPrimeraPuntada() {
  const id = useId().replace(/:/g, "");
  return (
    <svg className="mostrador__escena" viewBox="0 0 260 170" focusable="false">
      <Materia id={id} />
      <ellipse
        className="mo-contacto"
        cx="130"
        cy="157"
        rx="112"
        ry="3.2"
        filter={`url(#${id}-difusa)`}
      />
      <path className="mo-tela" d={TELA} fill={`url(#${id}-sarga)`} />
      <path className="mo-tela__luz" d="M22 139 Q 64 134 108 139 T 196 137 T 238 139" />
      <ellipse
        className="mo-contacto"
        cx="104"
        cy="137"
        rx="34"
        ry="2.6"
        filter={`url(#${id}-difusa)`}
      />
      <g transform="rotate(-6 100 92)">
        <path
          className="mo-etiqueta"
          fill={`url(#${id}-papel)`}
          d="M70 62 L100 41 L130 62 V130 a4 4 0 0 1 -4 4 H74 a4 4 0 0 1 -4 -4 Z"
        />
        <path className="mo-orilla" d="M76 65 L100 48 L124 65 V128 H76 Z" />
        <circle className="mo-ojal" cx="100" cy="60" r="4.2" />
      </g>
      <path className="mo-primera" d="M150 147 H174" />
      <g className="mo-cose">
        <path className="mo-hilo" d="M204.2 80.8 C 228 70, 238 112, 252 98" />
        <polygon
          className="mo-aguja"
          fill={`url(#${id}-acero)`}
          points="165,127 171.4,122.3 210.6,76.6 208.1,74.5 168.9,120.2"
        />
        <circle className="mo-aguja" fill={`url(#${id}-acero)`} cx="209.4" cy="75.5" r="1.7" />
        <line className="mo-aguja__brillo" x1="172" y1="119" x2="205" y2="80.5" />
        <ellipse
          className="mo-aguja__ojo"
          cx="205.4"
          cy="79.6"
          rx="0.6"
          ry="2.6"
          transform="rotate(40.4 205.4 79.6)"
        />
      </g>
    </svg>
  );
}
