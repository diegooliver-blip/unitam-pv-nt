import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
 * Al tocar, ESE mostrador crece hasta cubrir la pantalla (velo con
 * `clip-path` animado por WAAPI), el otro se retira y se avanza al paso 1 a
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
  const [cubre, setCubre] = useState<null | DOMRect>(null);
  const tomado = useRef(false);
  const reloj = useRef(0);
  const velo = useRef<HTMLDivElement>(null);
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
    const desde = `inset(${cubre.top}px ${w - cubre.right}px ${h - cubre.bottom}px ${cubre.left}px round 28px)`;
    try {
      el.animate(
        [
          { clipPath: desde, opacity: 0.94 },
          { clipPath: "inset(0px 0px 0px 0px round 0px)", opacity: 1 },
        ],
        { duration: CRECE_MS, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" },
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
    setCubre(boton.getBoundingClientRect());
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

      {cubre && <div ref={velo} className="mostrador-cubre" aria-hidden="true" />}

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

/* El retazo de tela sobre el que se cose: orilla de arriba ondulada. */
const TELA =
  "M22 140 Q 60 133 102 139 T 182 137 T 238 140 V156 a3 3 0 0 1 -3 3 H25 a3 3 0 0 1 -3 -3 Z";

/** «Ya es cliente»: el carrete ya cosido, la tela con su pespunte hecho y la
 *  etiqueta con ojal —ya lleva su palomita— que se mece colgada del alfiler. */
function EscenaYaCosido() {
  const vueltas = Array.from({ length: 15 }, (_, i) => 39 + i * 5.4);
  return (
    <svg className="mostrador__escena" viewBox="0 0 260 170" focusable="false">
      <path className="mo-tela" d={TELA} />
      <path className="mo-tela__doblez" d="M30 152 Q 90 148 150 152 T 232 151" />
      <path className="mo-puntadas mo-corre" d="M36 147 H224" />
      <g className="mo-respira">
        <rect className="mo-carrete__alma" x="62" y="36" width="52" height="80" rx="4" />
        {vueltas.map((y) => (
          <line key={y} className="mo-carrete__vuelta" x1="63" x2="113" y1={y} y2={y + 1.5} />
        ))}
        <rect className="mo-carrete__brillo" x="70" y="36" width="8" height="80" />
        <rect className="mo-carrete__ceja" x="54" y="26" width="68" height="11" rx="3" />
        <rect className="mo-carrete__ceja" x="54" y="115" width="68" height="11" rx="3" />
      </g>
      <path className="mo-hilo" d="M114 70 C 138 66, 150 32, 178 34" />
      <g className="mo-mece">
        <line className="mo-hilo" x1="178" y1="34" x2="178" y2="58" />
        <path
          className="mo-etiqueta"
          d="M160 66 L178 53 L196 66 V122 a4 4 0 0 1 -4 4 H164 a4 4 0 0 1 -4 -4 Z"
        />
        <circle className="mo-ojal" cx="178" cy="66" r="4.5" />
        <rect className="mo-renglon" x="166" y="80" width="24" height="3" rx="1.5" />
        <rect className="mo-renglon" x="166" y="88" width="16" height="3" rx="1.5" />
        <polyline className="mo-palomita" points="168,106 175,113 189,99" />
      </g>
      <circle className="mo-alfiler" cx="178" cy="34" r="3.6" />
    </svg>
  );
}

/** «Es la primera vez»: la etiqueta todavía en blanco y la aguja que baja,
 *  atraviesa la tela y deja la primera puntada. */
function EscenaPrimeraPuntada() {
  return (
    <svg className="mostrador__escena" viewBox="0 0 260 170" focusable="false">
      <path className="mo-tela" d={TELA} />
      <path className="mo-tela__doblez" d="M30 152 Q 90 148 150 152 T 232 151" />
      <g transform="rotate(-7 100 92)">
        <path
          className="mo-etiqueta"
          d="M68 62 L100 40 L132 62 V130 a5 5 0 0 1 -5 5 H73 a5 5 0 0 1 -5 -5 Z"
        />
        <path className="mo-orilla" d="M75 66 L100 49 L125 66 V128 H75 Z" />
        <circle className="mo-ojal" cx="100" cy="60" r="5" />
      </g>
      <path className="mo-primera" d="M150 147 H174" />
      <g className="mo-cose">
        <path className="mo-hilo" d="M204.2 80.8 C 228 70, 238 112, 252 98" />
        <polygon
          className="mo-aguja"
          points="164,128 172.2,121.8 211.1,76.1 207.7,73.3 168.8,119"
        />
        <circle className="mo-aguja" cx="209.4" cy="74.7" r="2.2" />
        <ellipse
          className="mo-aguja__ojo"
          cx="204.2"
          cy="80.8"
          rx="0.9"
          ry="3.2"
          transform="rotate(40.4 204.2 80.8)"
        />
      </g>
    </svg>
  );
}
