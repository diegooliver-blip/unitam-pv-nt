import { ArrowRight, RotateCcw, Store, Trash2, UserPlus, UserRoundCheck } from "lucide-react";
import { SUCURSALES } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import { haceCuanto } from "@/lib/borrador";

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
 * SIN ENTRADA ESCALONADA NI ORBE (C3, C14). Lo único que hay que tocar aquí
 * son las dos burbujas, y en el iPad de mostrador (1194×834) tienen que verse
 * sin bajar. Por eso no hay orbe, ni lema, ni párrafo de presentación, y la
 * pantalla aparece entera de una vez.
 *
 * Diseñada para dedo, no para cursor: cada burbuja mide 13 rem de alto como
 * mínimo y no hay nada más tocable en la pantalla.
 */

export function Paso0Bienvenida({
  onElegir,
  onRetomar,
}: {
  onElegir: (modo: "registrado" | "nuevo") => void;
  /* Se avisa si ese borrador traía un cliente YA REGISTRADO. Sin ese dato el
   * flujo lo trataba como alta nueva, y el bloque de cliente —que en alta es
   * una ficha que se cierra sola cuando ya está completa— rebotaba hacia
   * adelante: al regresar con la flecha, la pantalla saltaba otra vez al
   * bordado en vez de quedarse en el cliente. */
  onRetomar: (registrado: boolean) => void;
  /* SIN ORBE (C3). El de 208 px empujaba «Ya es cliente» y «Es la primera
   * vez» debajo del pliegue en el iPad. Sin hueco que medir, el umbral llega
   * de inmediato (`Umbral.tsx`, «Sin destino medible»). Las dos props se
   * siguen aceptando mientras `routes/index.tsx` las pase. */
  refOrbe?: React.Ref<HTMLSpanElement>;
  orbeEnCamino?: boolean;
}) {
  const { encabezado, borrador, retomarBorrador, descartarBorrador } = usePedido();
  const suc = SUCURSALES.find((s) => s.clave === encabezado.sucursal);

  return (
    <div className="mx-auto w-full max-w-4xl">
      <header className="flex flex-col items-center text-center">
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
          className="h-[8.25rem] w-auto max-w-full object-contain"
        />
        <h1 className="mt-6 max-w-[17ch] font-display text-[2.1rem] leading-[1.08] font-semibold text-balance text-[var(--escena-texto)] sm:text-[3rem]">
          <span className="font-marca">Hola,</span> vamos a levantar tu pedido
        </h1>
        {suc && (
          <p className="vidrio mt-4 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold text-[var(--escena-suave)]">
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
        <section className="mt-6 rounded-2xl border border-[color-mix(in_oklab,var(--warning)_55%,transparent)] bg-[color-mix(in_oklab,var(--warning)_14%,transparent)] p-4 backdrop-blur">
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

      <div className="mt-7 grid gap-4 sm:grid-cols-2">
        <Burbuja
          icono={<UserRoundCheck className="size-8" strokeWidth={1.75} />}
          titulo="Ya es cliente"
          detalle="Tres letras de su nombre y trae su lista, su crédito y sus logotipos."
          nota="El camino rápido"
          principal
          onClick={() => onElegir("registrado")}
        />
        <Burbuja
          icono={<UserPlus className="size-8" strokeWidth={1.75} />}
          titulo="Es la primera vez"
          detalle="Sus datos y lo que pide el SAT, una sola vez."
          nota="Se captura una vez"
          onClick={() => onElegir("nuevo")}
        />
      </div>
    </div>
  );
}

/** Blanco grande para dedo: todo el bloque es el botón. Sobre la escena es
 * vidrio, no tarjeta: una tarjeta blanca aquí sería un agujero en el fondo. */
function Burbuja({
  icono,
  titulo,
  detalle,
  nota,
  principal = false,
  onClick,
}: {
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
      className={`press-card vidrio-tocable group flex min-h-[13rem] flex-col items-start gap-3 rounded-2xl p-6 text-left ${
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
