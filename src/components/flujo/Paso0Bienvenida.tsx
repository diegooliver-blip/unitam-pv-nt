import { useEffect, useRef, useState } from "react";
import { RotateCcw, Trash2, UserPlus, UserRoundCheck } from "lucide-react";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { usePedido } from "@/lib/pedido-erp";
import { tituloDelOfrecimiento } from "@/lib/retomar-borrador";
import { nombreParaMostrar, useSesion } from "@/lib/sesion";
import type { LucideIcon } from "lucide-react";
import "./bienvenida.css";

/* Bienvenida · el primer viewport de «El pedido se cose».
 *
 * POR QUÉ EXISTE ANTES DEL PASO 1. El cliente que ya está en la base y el que
 * se captura por primera vez no son el mismo trabajo: el registrado se
 * resuelve con tres letras y un toque; el nuevo, con lo que pide el SAT.
 * Preguntarlo aquí ahorra entrar a una pantalla y descubrir después cuál de
 * los dos caminos tocaba.
 *
 * UNA PREGUNTA, DOS CAMINOS (2026-12-01, Diego: «un diseño completamente
 * nuevo en la página de inicio»). La pregunta, los dos caminos como tarjetas
 * grandes (qué pasa en cada uno en ≤ 6 palabras) y la ruta «Cliente → Prendas
 * → Bordado». Al tocar, la tarjeta se hunde y avanza (`Camino`). Nada más es
 * tocable salvo el pedido a medias, que cuelga como etiqueta.
 *
 * MEDIA PANTALLA DE TALLER (2026-12-02, v47, Diego: fuera las 3 fotos de
 * fondo azul; media pantalla con una foto de costurería en alta definición).
 * A la izquierda (arriba en celular) la foto `Taller`; a la derecha la
 * decisión. Todo en Geist: sin serif.
 *
 * FOTO A SANGRE (2026-12-02, v49, Diego: sin esquinas redondas ni pespunte
 * blanco; la foto de orilla a orilla, minimalista y de alto nivel; la pregunta
 * más chica y centrada; fuera la ruta «1 Cliente · 2 Prendas · 3 Bordado»).
 * La foto llena todo el momento, bajo un velo navy de tokens; la pregunta y
 * los dos caminos van centrados encima, sin tarjeta que los envuelva.
 *
 * Aquí no se monta `TelaViva`: el fondo vivo lo pone el armazón.
 */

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
  const sesion = useSesion();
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
  const elegir = (modo: "registrado" | "nuevo") =>
    borrador ? setPorDescartar({ tipo: "elegir", modo }) : onElegir(modo);

  return (
    <div className="inicio">
      <Taller />

      <div className="inicio__decision">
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
              {/* 2026-12-28 (comentario 9): «Tienes un pedido sin terminar de
               * <cliente>, hace N min — Retomar / Empezar otro». */}
              <span className="tela-etiqueta__titulo" data-testid="borrador-ofrecido">
                {tituloDelOfrecimiento(
                  { en: borrador.en, cliente: borrador.encabezado.cliente },
                  Date.now(),
                )}
              </span>
              <span className="text-[0.95rem] font-normal text-[var(--tela-texto-2)]">
                {borrador.partidas.length}{" "}
                {borrador.partidas.length === 1 ? "partida guardada" : "partidas guardadas"} en
                este equipo
              </span>
              <span className="text-xs leading-snug text-[var(--tela-texto-2)]">
                Si lo retomas habrá que volver a firmar.
              </span>
              <span className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    /* Si ya caducó (más de 72 horas) no se retoma nada. */
                    if (retomarBorrador()) onRetomar(borrador.encabezado.registrado);
                  }}
                  className="tela-chip"
                  aria-pressed="true"
                  data-testid="borrador-retomar"
                >
                  <RotateCcw className="size-4" aria-hidden />
                  Retomar
                </button>
                <button
                  type="button"
                  onClick={() => setPorDescartar({ tipo: "descartar" })}
                  className="tela-chip"
                  data-testid="borrador-empezar-otro"
                >
                  <Trash2 className="size-4" aria-hidden />
                  Empezar otro
                </button>
              </span>
            </div>
          </div>
        )}

        {/* Sin logo grande aquí (Diego, 2026-10-28): la marca ya va en el
         * encabezado; la pregunta abre la portada. */}
        {/* Quién inició sesión (Diego, 2026-12-07: «TODO personalizado para ese
         * usuario»). Una línea chica arriba de la pregunta; no es un logo ni
         * un selector: se cambia desde el pie. */}
        {sesion && (
          <p className="inicio__saludo mov-entra" data-testid="saludo-de-sesion">
            Hola, {nombreParaMostrar(sesion.usuario.nombre)} · Sucursal {sesion.sucursal.clave}
          </p>
        )}
        <h1
          id="pregunta-bienvenida"
          className="inicio__pregunta mov-entra"
          style={{ ["--mov-i" as string]: 0 }}
        >
          ¿Ya es cliente o es la primera vez?
        </h1>

        <div role="group" aria-labelledby="pregunta-bienvenida" className="inicio__caminos">
          <Camino
            key={`registrado-${vuelta}`}
            id="burbuja-registrado"
            tono="claro"
            orden={1}
            icono={UserRoundCheck}
            etiqueta="Ya es cliente"
            subtitulo="Lo busca y trae sus logotipos"
            onElegir={() => elegir("registrado")}
          />
          <Camino
            key={`nuevo-${vuelta}`}
            id="burbuja-nuevo"
            tono="navy"
            orden={2}
            icono={UserPlus}
            etiqueta="Es la primera vez"
            subtitulo="Captura sus datos una vez"
            onElegir={() => elegir("nuevo")}
          />
        </div>
      </div>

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
              ? "Empezar otro pedido borra de la tablet el que quedó a medias. Para seguirlo, toca «Conservar» y luego «Retomar»."
              : "Se borra de la tablet y no se puede recuperar."
          }
          seguro="Conservar"
          destruir={
            porDescartar.tipo === "elegir" ? "Descartar y empezar otro" : "Descartar pedido"
          }
          onCancelar={() => {
            setPorDescartar(null);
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

/* EL TALLER. Media pantalla de foto: conos de hilo de colores en una máquina
 * de bordar industrial, la materia de la que sale cada bordado. Sólo adorno
 * (aria-hidden): no es un producto del catálogo ni dice nada del pedido.
 *
 * Procedencia: «Colorful spools of thread on an industrial sewing machine»,
 * de PJ Wallace (@pjdoesvideo), Unsplash, https://unsplash.com/photos/KAMaLRggG9g
 * — Licencia Unsplash (uso libre, sin atribución obligatoria). Original
 * 3000 px; derivados AVIF/WebP en public/inicio/ (docs/creditos-imagenes.md).
 * Es la imagen más grande de la portada: carga primero (fetchpriority) y,
 * mientras, se ve su versión de 24 px difuminada (bienvenida.css). */
const TALLER_SIZES = "100vw";

function Taller() {
  return (
    <figure className="inicio__taller" aria-hidden="true">
      <picture>
        <source
          type="image/avif"
          srcSet="/inicio/hilos-1600.avif 1600w, /inicio/hilos-2400.avif 2400w"
          sizes={TALLER_SIZES}
        />
        <source
          type="image/webp"
          srcSet="/inicio/hilos-1600.webp 1600w, /inicio/hilos-2400.webp 2400w"
          sizes={TALLER_SIZES}
        />
        <img
          src="/inicio/hilos-1600.webp"
          alt=""
          width={1600}
          height={1069}
          fetchPriority="high"
          decoding="async"
          draggable={false}
        />
      </picture>
    </figure>
  );
}

/* UN CAMINO. Botón grande: qué es y qué pasa al tocarlo. Al tocar se hunde y,
 * un instante después, se avanza (sin movimiento reducido: al momento). */
const ACUSE_MS = 220;

function Camino({
  id,
  tono,
  orden,
  icono: Icono,
  etiqueta,
  subtitulo,
  onElegir,
}: {
  id: string;
  tono: "claro" | "navy";
  orden: number;
  icono: LucideIcon;
  etiqueta: string;
  subtitulo: string;
  onElegir: () => void;
}) {
  const [elegido, setElegido] = useState(false);
  const reloj = useRef(0);
  useEffect(() => () => window.clearTimeout(reloj.current), []);
  function tocar() {
    if (elegido) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return onElegir();
    setElegido(true);
    reloj.current = window.setTimeout(() => {
      setElegido(false);
      onElegir();
    }, ACUSE_MS);
  }
  return (
    <button
      type="button"
      id={id}
      className="inicio__camino mov-entra mov-toque"
      data-tono={tono}
      data-elegido={elegido || undefined}
      /* El nombre lleva todo lo que se ve (etiqueta + subtítulo): quien dicta
       * «Ya es cliente, lo busca y trae sus logotipos» encuentra el botón. */
      aria-labelledby={`${id}-titulo ${id}-sub`}
      style={{ ["--mov-i" as string]: orden }}
      onClick={tocar}
    >
      <span className="inicio__icono" aria-hidden="true">
        <Icono className="size-7" strokeWidth={1.75} />
      </span>
      <span className="inicio__texto">
        <span id={`${id}-titulo`} className="inicio__etiqueta">
          {etiqueta}
        </span>
        <span id={`${id}-sub`} className="inicio__sub">
          {subtitulo}
        </span>
      </span>
      <span className="inicio__flecha" aria-hidden="true">
        <svg
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </span>
    </button>
  );
}
