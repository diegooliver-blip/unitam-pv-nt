import { ArrowRight, RotateCcw, Store, Trash2, UserPlus, UserRoundCheck } from "lucide-react";
import { SUCURSALES } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import { haceCuanto } from "@/lib/borrador";
import { OrbeReno } from "@/components/escena/OrbeReno";

/* Bienvenida · la pantalla con la que arranca la tablet, y el primer segundo
 * de la atención.
 *
 * POR QUÉ EXISTE ANTES DEL PASO 1. El camino del cliente que ya está en la
 * base y el del que se captura por primera vez no son el mismo trabajo. El
 * registrado se resuelve escribiendo tres letras y tocando su nombre; el nuevo
 * hay que capturarlo con lo que el SAT exige. Preguntarlo aquí, con dos
 * blancos grandes, ahorra a la vendedora entrar a una pantalla y descubrir
 * después cuál de los dos caminos le tocaba.
 *
 * POR QUÉ ES LO ÚNICO DE TODO EL SISTEMA QUE SE PERMITE SER UNA ENTRADA.
 *
 * Es la única pantalla donde no hay un pedido que armar todavía: no hay nada
 * que apurar, y sí hay algo que establecer —que esto no es el ERP—. El orbe
 * aparece primero y saluda, el título entra detrás, y las dos burbujas al
 * final. Media docena de fotogramas, no una animación de portada: en cuanto se
 * elige camino, la escena ya no vuelve a hacer una entrada así.
 *
 * Diseñada para dedo, no para cursor: cada burbuja mide más de 15 rem de alto,
 * están separadas para que no se toque una por otra, y no hay nada más tocable
 * en la pantalla. Es la pantalla con menos decisiones de todo el sistema, a
 * propósito.
 */

export function Paso0Bienvenida({
  onElegir,
  onRetomar,
  refOrbe,
  orbeEnCamino = false,
}: {
  onElegir: (modo: "registrado" | "nuevo") => void;
  /* Se avisa si ese borrador traía un cliente YA REGISTRADO. Sin ese dato el
   * flujo lo trataba como alta nueva, y el bloque de cliente —que en alta es
   * una ficha que se cierra sola cuando ya está completa— rebotaba hacia
   * adelante: al regresar con la flecha, la pantalla saltaba otra vez al
   * bordado en vez de quedarse en el cliente. */
  onRetomar: (registrado: boolean) => void;
  /** El hueco del orbe, para que el umbral sepa a dónde tiene que llegar. */
  refOrbe?: React.Ref<HTMLSpanElement>;
  /** Mientras el orbe del umbral está en camino, este queda vacío: dos orbes a
   * la vez romperían el plano continuo justo en el último frame. */
  orbeEnCamino?: boolean;
}) {
  const { encabezado, borrador, retomarBorrador, descartarBorrador } = usePedido();
  const suc = SUCURSALES.find((s) => s.clave === encabezado.sucursal);

  return (
    <div className="mx-auto w-full max-w-4xl">
      <header className="flex flex-col items-center text-center">
        {/* `inline-grid` para que el hueco mida EXACTAMENTE el orbe. Un span
         * en línea heredaría la altura de renglón y el viaje aterrizaría unos
         * píxeles arriba de su sitio, que es la clase de error que solo se ve
         * cuando ya está en la tablet. */}
        <span
          ref={refOrbe}
          className={`entra-escena inline-grid ${orbeEnCamino ? "umbral-hueco" : ""}`}
        >
          {/* DOS VECES EL TAMANO ORIGINAL, no tres.
           *
           * Se subio de 104 a 312 y se bajo un paso: a 312 el orbe se comia la
           * pantalla y empujaba el titulo y las dos burbujas —que son lo unico
           * que hay que tocar aqui— por debajo del pliegue en la tablet. A 208
           * sigue siendo lo primero que se ve y los anillos se siguen viendo
           * girar, que era lo que a 104 se perdia, pero el titulo y los dos
           * caminos vuelven a caber arriba sin bajar. */}
          <OrbeReno tam={208} />
        </span>

        <img
          src="/logo-unitam.png"
          alt="UNITAM Uniformes"
          width={200}
          height={64}
          /* Sin invertir: esta pantalla es clara y el logo ya es navy sobre
           * blanco, que es como esta hecho. El del encabezado si se invierte,
           * pero solo cuando va sobre la escena oscura. */
          /* Tres veces mas alto (44 px a 132), con `max-w-full` para que en una
           * pantalla angosta encoja por ancho en vez de desbordarse: a 132 px
           * de alto el logo mide unos 412 de ancho, mas que un telefono. */
          className="entra-escena mt-8 h-[8.25rem] w-auto max-w-full object-contain"
          style={{ "--i": 1 } as React.CSSProperties}
        />
        <p
          className="entra-escena mt-2.5 text-[11px] font-bold tracking-[0.2em] text-[var(--escena-tenue)] uppercase"
          style={{ "--i": 2 } as React.CSSProperties}
        >
          Uniformando a México desde 1956
        </p>

        <h1
          className="entra-escena mt-7 max-w-[17ch] font-display text-[2.1rem] leading-[1.08] font-semibold text-balance text-[var(--escena-texto)] sm:text-[3rem]"
          style={{ "--i": 3 } as React.CSSProperties}
        >
          <span className="font-marca">Hola,</span> vamos a levantar tu pedido
        </h1>
        <p
          className="entra-escena mt-3.5 max-w-lg text-base leading-relaxed text-[var(--escena-suave)]"
          style={{ "--i": 4 } as React.CSSProperties}
        >
          Te voy a hacer solo las preguntas que hacen falta, una por una, y el pedido se va
          escribiendo solo mientras platicamos.
        </p>

        {suc && (
          <p
            className="entra-escena vidrio mt-5 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold text-[var(--escena-suave)]"
            style={{ "--i": 5 } as React.CSSProperties}
          >
            <Store className="size-3.5" />
            Sucursal {suc.clave} · serie {suc.serie}
          </p>
        )}
      </header>

      {/* Pedido a medias que quedó en esta tablet. No se restaura solo: el
       * cliente que está enfrente puede no ser el de hace una hora, así que
       * se pregunta. Retomarlo pide firmar otra vez, y eso es correcto: una
       * firma aprueba un diseño que se vio, no uno que salió del disco. */}
      {borrador && (
        <section
          className="entra-escena mt-8 rounded-2xl border border-[color-mix(in_oklab,var(--warning)_55%,transparent)] bg-[color-mix(in_oklab,var(--warning)_14%,transparent)] p-4 backdrop-blur"
          style={{ "--i": 6 } as React.CSSProperties}
        >
          <p className="text-[11px] font-bold tracking-[0.14em] text-[color-mix(in_oklab,var(--warning)_70%,white)] uppercase">
            Quedó un pedido a medias
          </p>
          <p className="mt-1 text-sm text-[var(--escena-texto)]">
            <span className="font-semibold">
              {borrador.encabezado.cliente || "Sin cliente capturado"}
            </span>
            {" · "}
            {borrador.partidas.length} {borrador.partidas.length === 1 ? "partida" : "partidas"}
            {" · guardado "}
            {haceCuanto(borrador.en)}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--escena-tenue)]">
            Se guarda solo mientras se captura, por si la tablet se recarga o se cierra. Si lo
            retomas habrá que volver a firmar: la firma aprueba un diseño que el cliente vio, y eso
            se hace de nuevo.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                retomarBorrador();
                onRetomar(borrador.encabezado.registrado);
              }}
              className="touch press inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-azure px-5 text-sm font-bold text-white"
            >
              <RotateCcw className="size-4" />
              Retomar ese pedido
            </button>
            <button
              type="button"
              onClick={descartarBorrador}
              className="touch press vidrio-tocable inline-flex items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-[var(--escena-suave)]"
            >
              <Trash2 className="size-4" />
              Descartarlo
            </button>
          </div>
        </section>
      )}

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        <Burbuja
          i={7}
          icono={<UserRoundCheck className="size-8" strokeWidth={1.75} />}
          titulo="Ya es cliente"
          detalle="Está en la base: escribo tres letras de su nombre y se completa solo, con su lista de precios, su crédito y sus logotipos ya digitalizados."
          nota="El camino rápido"
          principal
          onClick={() => onElegir("registrado")}
        />
        <Burbuja
          i={8}
          icono={<UserPlus className="size-8" strokeWidth={1.75} />}
          titulo="Es la primera vez"
          detalle="Capturamos sus datos una sola vez —incluido lo que el SAT pide para facturar— y queda listo para la próxima."
          nota="Se captura una vez"
          onClick={() => onElegir("nuevo")}
        />
      </div>

      <p
        className="entra-escena mt-8 text-center text-xs leading-relaxed text-[var(--escena-tenue)]"
        style={{ "--i": 9 } as React.CSSProperties}
      >
        Si te equivocas aquí no pasa nada: puedes cambiar de camino con el botón{" "}
        <span className="font-semibold text-[var(--escena-suave)]">Atrás</span>, que acompaña todo
        el proceso.
      </p>
    </div>
  );
}

/** Blanco grande para dedo: todo el bloque es el botón. Sobre la escena es
 * vidrio, no tarjeta: una tarjeta blanca aquí sería un agujero en el fondo. */
function Burbuja({
  i,
  icono,
  titulo,
  detalle,
  nota,
  principal = false,
  onClick,
}: {
  i: number;
  icono: React.ReactNode;
  titulo: string;
  detalle: string;
  nota: string;
  principal?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ "--i": i } as React.CSSProperties}
      className={`entra-escena press-card vidrio-tocable group flex min-h-[15rem] flex-col items-start gap-3 rounded-2xl p-6 text-left sm:min-h-[17rem] ${
        principal
          ? "border-[color-mix(in_oklab,var(--escena-azure)_58%,transparent)] shadow-[0_28px_60px_-28px_color-mix(in_oklab,var(--escena-azure)_70%,transparent)]"
          : ""
      }`}
    >
      <span
        className={`grid size-16 shrink-0 place-items-center rounded-2xl ${
          principal
            ? "bg-azure text-white"
            : "bg-[var(--escena-velo-alto)] text-[var(--escena-texto)]"
        }`}
      >
        {icono}
      </span>
      <span className="mt-1 block text-[10px] font-bold tracking-[0.16em] text-[color-mix(in_oklab,var(--escena-azure)_45%,white)] uppercase">
        {nota}
      </span>
      <span className="block font-display text-2xl leading-tight font-semibold text-[var(--escena-texto)]">
        {titulo}
      </span>
      <span className="block flex-1 text-sm leading-relaxed text-[var(--escena-suave)]">
        {detalle}
      </span>
      <span
        className={`mt-1 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-base font-bold ${
          principal
            ? "cta-escena"
            : "border border-[var(--escena-linea)] text-[var(--escena-texto)]"
        }`}
      >
        Empezar
        <ArrowRight className="flecha size-5" strokeWidth={2.5} />
      </span>
    </button>
  );
}
