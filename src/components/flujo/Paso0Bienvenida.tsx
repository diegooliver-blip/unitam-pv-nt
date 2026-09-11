import { ArrowRight, RotateCcw, Store, Trash2, UserPlus, UserRoundCheck } from "lucide-react";
import { SUCURSALES } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import { haceCuanto } from "@/lib/borrador";

/* Bienvenida · la pantalla con la que arranca la tablet.
 *
 * Por qué existe antes del paso 1: el camino del cliente que ya está en la
 * base y el del que se captura por primera vez no son el mismo trabajo. El
 * registrado se resuelve escribiendo tres letras y tocando su nombre; el nuevo
 * hay que capturarlo con lo que el SAT exige. Preguntarlo aquí, con dos
 * blancos grandes, ahorra a la vendedora entrar a una pantalla y descubrir
 * después cuál de los dos caminos le tocaba.
 *
 * Diseñada para dedo, no para cursor: cada burbuja mide más de 200 px de alto,
 * están separadas para que no se toque una por otra, y no hay nada más
 * tocable en la pantalla. Es la pantalla con menos decisiones de todo el
 * sistema, a propósito.
 */

export function Paso0Bienvenida({
  onElegir,
  onRetomar,
}: {
  onElegir: (modo: "registrado" | "nuevo") => void;
  onRetomar: () => void;
}) {
  const { encabezado, borrador, retomarBorrador, descartarBorrador } = usePedido();
  const suc = SUCURSALES.find((s) => s.clave === encabezado.sucursal);

  return (
    <div className="aurora mx-auto w-full max-w-4xl">
      <header className="flex flex-col items-center text-center">
        <img
          src="/logo-unitam.png"
          alt="UNITAM Uniformes"
          width={200}
          height={64}
          className="h-14 w-auto"
        />
        <p className="mt-2 text-[11px] font-bold tracking-[0.16em] text-muted-foreground uppercase">
          Uniformando a México desde 1956
        </p>
        <h1 className="mt-6 font-display text-3xl leading-tight font-semibold text-foreground sm:text-4xl">
          Bienvenida al sistema digital de pedidos
        </h1>
        <p className="mt-2.5 max-w-lg text-base text-muted-foreground">
          Para empezar, dime con quién estás atendiendo. Con eso preparo la pantalla correcta y no
          te pido dos veces lo mismo.
        </p>
        {suc && (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-semibold text-muted-foreground">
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
        <section className="pop-in mt-7 rounded-2xl border border-warning bg-warning/10 p-4">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warning-foreground uppercase">
            Quedó un pedido a medias
          </p>
          <p className="mt-1 text-sm text-foreground">
            <span className="font-semibold">
              {borrador.encabezado.cliente || "Sin cliente capturado"}
            </span>
            {" · "}
            {borrador.partidas.length} {borrador.partidas.length === 1 ? "partida" : "partidas"}
            {" · guardado "}
            {haceCuanto(borrador.en)}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Se guarda solo mientras se captura, por si la tablet se recarga o se cierra. Si lo
            retomas habrá que volver a firmar: la firma aprueba un diseño que el cliente vio, y eso
            se hace de nuevo.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                retomarBorrador();
                onRetomar();
              }}
              className="touch press inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-navy px-5 text-sm font-bold text-white"
            >
              <RotateCcw className="size-4" />
              Retomar ese pedido
            </button>
            <button
              type="button"
              onClick={descartarBorrador}
              className="touch press inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-muted-foreground"
            >
              <Trash2 className="size-4" />
              Descartarlo
            </button>
          </div>
        </section>
      )}

      <div className="mt-9 grid gap-4 sm:grid-cols-2 [&>*]:stagger">
        <Burbuja
          icono={<UserRoundCheck className="size-8" strokeWidth={1.75} />}
          titulo="Cliente ya registrado"
          detalle="Está en la base: escribo tres letras de su nombre y se completa solo, con su lista de precios, su crédito y sus logotipos ya digitalizados."
          nota="El camino rápido"
          principal
          onClick={() => onElegir("registrado")}
        />
        <Burbuja
          icono={<UserPlus className="size-8" strokeWidth={1.75} />}
          titulo="Cliente nuevo"
          detalle="Es la primera vez que compra. Capturamos sus datos una sola vez —incluido lo que el SAT pide para facturar— y queda listo para la próxima."
          nota="Se captura una vez"
          onClick={() => onElegir("nuevo")}
        />
      </div>

      <p className="mt-7 text-center text-xs leading-relaxed text-muted-foreground">
        Si te equivocas aquí no pasa nada: en el paso siguiente puedes cambiar de camino con el
        botón <span className="font-semibold text-foreground">Atrás</span>, que acompaña todo el
        proceso.
      </p>
    </div>
  );
}

/** Blanco grande para dedo: 220 px de alto, todo el bloque es el botón. */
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
      className={`press-card group flex min-h-[15rem] flex-col items-start gap-3 rounded-2xl border p-6 text-left transition-shadow sm:min-h-[17rem] ${
        principal
          ? "border-primary bg-brand-50 shadow-[var(--shadow-soft)]"
          : "border-border bg-card"
      }`}
    >
      <span
        className={`grid size-16 shrink-0 place-items-center rounded-2xl ${
          principal ? "bg-primary text-primary-foreground" : "bg-secondary text-primary"
        }`}
      >
        {icono}
      </span>
      <span className="mt-1 block text-[10px] font-bold tracking-[0.16em] text-primary uppercase">
        {nota}
      </span>
      <span className="block font-display text-2xl leading-tight font-semibold text-foreground">
        {titulo}
      </span>
      <span className="block flex-1 text-sm leading-relaxed text-muted-foreground">{detalle}</span>
      <span
        className={`mt-1 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-base font-bold ${
          principal
            ? "cta-primario text-primary-foreground shadow-[var(--shadow-glow)]"
            : "border border-primary bg-card text-primary"
        }`}
      >
        Empezar
        <ArrowRight className="flecha size-5" strokeWidth={2.5} />
      </span>
    </button>
  );
}
