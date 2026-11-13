import { useState } from "react";
import { RotateCcw, Trash2, UserPlus, UserRoundCheck } from "lucide-react";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { usePedido } from "@/lib/pedido-erp";
import { haceCuanto } from "@/lib/borrador";
import { BurbujaOpcion, Pregunta } from "@/components/tela";

/* Bienvenida · el primer viewport de «El pedido se cose».
 *
 * POR QUÉ EXISTE ANTES DEL PASO 1. El cliente que ya está en la base y el que
 * se captura por primera vez no son el mismo trabajo: el registrado se
 * resuelve con tres letras y un toque; el nuevo, con lo que pide el SAT.
 * Preguntarlo aquí ahorra entrar a una pantalla y descubrir después cuál de
 * los dos caminos tocaba.
 *
 * UNA PREGUNTA, DOS BURBUJAS (contrato `.impeccable/surfaces/src-routes-
 * index-tsx.md`, FIRST VIEWPORT). La pregunta en Playfair al centro y las dos
 * respuestas flotando como burbujas grandes (≥ 216 px; `flujo:27` pide > 200).
 * Al tocar, la burbuja «vuela» y SOLO ENTONCES se avanza (`BurbujaOpcion`).
 * Nada más es tocable salvo el pedido a medias, que cuelga como etiqueta.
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
      <div className={borrador ? "mt-5" : "mt-[clamp(1.5rem,8vh,4.5rem)]"}>
        <Pregunta id="pregunta-bienvenida" texto="¿Ya es cliente o es la primera vez?" />
      </div>

      <div
        role="group"
        aria-labelledby="pregunta-bienvenida"
        className="tela-burbujas mt-[clamp(1.75rem,6vh,3.5rem)]"
      >
        <BurbujaOpcion
          tamano="grande"
          desfase={0}
          icono={UserRoundCheck}
          etiqueta="Ya es cliente"
          subtitulo="Tres letras de su nombre y trae su lista y sus logotipos."
          key={`registrado-${vuelta}`}
          id="burbuja-registrado"
          onElegir={() => elegir("registrado")}
        />
        <BurbujaOpcion
          tamano="grande"
          desfase={1}
          icono={UserPlus}
          etiqueta="Es la primera vez"
          subtitulo="Cliente nuevo: sus datos, una sola vez."
          key={`nuevo-${vuelta}`}
          id="burbuja-nuevo"
          onElegir={() => elegir("nuevo")}
        />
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
              ? "Empezar otro pedido borra de la tablet el que quedó a medias. Para seguirlo, toca «Conservar» y luego «Retomar ese pedido»."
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
