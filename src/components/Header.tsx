import { useEffect, useState } from "react";
import { ArrowLeft, Home, ShoppingCart } from "lucide-react";
import { SUCURSALES } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import { useLlaveDeCambio } from "@/lib/motion";
import { CarritoHoja } from "@/components/CarritoHoja";

/* El ancla de marca.
 *
 * NOTA SOBRE R1 Y §1.2 DE v35, QUE SE CONTRADICEN. R1 dice que el header no se
 * toca ni en contenido; §1.2 ordena eliminar el stepper "Paso 2 de 4". El
 * stepper vivia aqui dentro. Se resolvio a favor de §1.2 para el indicador y a
 * favor de R1 para todo lo demas: el cromo -inicio, atras, logo, carrito- se
 * quedo byte a byte igual, y se probo con un diff de pixeles. El avance ahora
 * se lee en la ficha, que es donde el cliente ve su pedido incompleto.
 *
 * Vivia dentro de routes/index.tsx, en la misma funcion que la maquina de
 * pasos y la cascada de ternarios del main. Ahi no habia forma de demostrar
 * que un rediseno de lo de abajo no lo tocaba: el diff siempre salia sucio.
 * Aqui si: este archivo se queda igual aunque el flujo cambie entero.
 *
 * Lo que entra por props es solo lo que el header no puede saber por si
 * mismo -en que paso va el pedido y a donde puede ir-; el resto lo lee del
 * estado del pedido, que es su fuente, y la sombra al hacer scroll es suya.
 */

export function Header({
  puedeVolver,
  onAtras,
  onInicio,
  sobreEscena = false,
  flotante = false,
  carritoAbierto: abiertoDeFuera,
  onCarrito,
  onPagar,
  onPersonalizar,
}: {
  /** Hay algo atrás a donde volver. En la bienvenida, no. */
  puedeVolver: boolean;
  onAtras: () => void;
  onInicio: () => void;
  /* El cromo es el mismo -mismos botones, mismo orden, mismo logo-; lo único
   * que cambia es sobre qué está apoyado. Encima de la escena navy, una barra
   * blanca sería un tajo horizontal: se vuelve vidrio. R1 protege el
   * contenido del header, no su superficie. */
  sobreEscena?: boolean;
  /* BARRA BLANCA SOBRE LA ESCENA OSCURA. No es lo mismo que `!sobreEscena`:
   * en la bienvenida el fondo ya es claro y la barra se apoya en él, aquí
   * flota sobre el navy y necesita su sombra desde el primer frame para
   * leerse como una barra y no como un corte. El logo se queda navy —sin
   * invertir— porque abajo hay blanco, que es justo el contraste que pide. */
  flotante?: boolean;
  /* EL CARRITO SE PUEDE ABRIR DESDE FUERA. El catálogo lo abre con su botón
   * de «Ver carrito»; si la ruta no lo controla, el header lo lleva solo. */
  carritoAbierto?: boolean;
  onCarrito?: (abierto: boolean) => void;
  /** Del carrito al cierre (o al bordado de lo que falte). Lo decide la ruta. */
  onPagar?: (() => void) | undefined;
  /** Del carrito al estudio de bordado de esa partida. */
  onPersonalizar?: ((partidaId?: string) => void) | undefined;
}) {
  const { encabezado, totales, folio } = usePedido();
  const suc = SUCURSALES.find((s) => s.clave === encabezado.sucursal);
  const llaveCarrito = useLlaveDeCambio(totales.prendas);
  const [conSombra, setConSombra] = useState(false);
  /* El carrito se consulta desde cualquier pantalla. Si la ruta lo controla
   * (para abrirlo desde el catálogo), manda la ruta; si no, vive aquí. */
  const [abiertoPropio, setAbiertoPropio] = useState(false);
  const carritoAbierto = abiertoDeFuera ?? abiertoPropio;
  const setCarritoAbierto = (v: boolean) => (onCarrito ? onCarrito(v) : setAbiertoPropio(v));

  /* Sombra del header solo con scroll: antes estaba plano siempre. */
  useEffect(() => {
    const on = () => setConSombra(window.scrollY > 4);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header
      className={`encabezado-app sticky top-0 z-30 border-b backdrop-blur transition-shadow duration-200 ${
        sobreEscena
          ? "border-[var(--escena-linea)] bg-[color-mix(in_oklab,var(--escena-tinta)_72%,transparent)]"
          : flotante
            ? "border-transparent bg-white"
            : "border-border bg-card/95"
      }`}
      style={{
        boxShadow: conSombra
          ? "var(--shadow-soft)"
          : flotante
            ? "0 10px 30px -18px rgb(5 15 34 / 55%)"
            : "none",
      }}
    >
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onInicio}
            title="Empezar un pedido nuevo"
            className={`press grid size-11 place-items-center rounded-xl border ${
              sobreEscena
                ? "vidrio-tocable text-[var(--escena-suave)]"
                : "border-border bg-card text-muted-foreground"
            }`}
          >
            <Home className="size-4" />
            <span className="sr-only">Volver al inicio</span>
          </button>
          {/* Atras global: acompana todo el proceso, no solo los pasos que
           * traen su propio boton al pie. En tablet es el gesto que la
           * vendedora busca primero cuando se equivoco de pantalla. */}
          <button
            type="button"
            disabled={!puedeVolver || Boolean(folio)}
            onClick={onAtras}
            title="Regresar un paso"
            className={`press grid size-11 place-items-center rounded-xl border disabled:opacity-35 ${
              sobreEscena
                ? "vidrio-tocable text-[var(--escena-texto)]"
                : "border-border bg-card text-foreground"
            }`}
          >
            <ArrowLeft className="size-5" />
            <span className="sr-only">Atras</span>
          </button>
          <img
            src="/logo-unitam.png"
            alt={`UNITAM · sucursal ${suc?.clave ?? ""}`}
            width={132}
            height={42}
            className={`h-8 w-auto ${sobreEscena ? "brightness-0 invert" : ""}`}
          />
        </div>

        {/* EL CARRITO SE TOCA.
         *
         * Era un `span` con un globito: decía cuántas piezas hay y no dejaba
         * ver cuáles. Ahora es un botón —el mismo cromo, mismo orden, mismo
         * tamaño— que abre la hoja del carrito encima de lo que se esté
         * haciendo. `#icono-carrito` sigue siendo el destino del vuelo de la
         * prenda (`volarAlCarrito`), así que esa animación no se entera. */}
        <button
          type="button"
          onClick={() => setCarritoAbierto(true)}
          aria-haspopup="dialog"
          aria-expanded={carritoAbierto}
          title="Ver lo que llevas en el carrito"
          className="press ml-auto flex items-center gap-2"
        >
          <span
            id="icono-carrito"
            className={`relative grid size-9 place-items-center rounded-xl border ${
              sobreEscena ? "vidrio text-white" : "border-border bg-card text-primary"
            }`}
          >
            <span key={`t${llaveCarrito}`} className={llaveCarrito > 0 ? "tilt-once" : undefined}>
              <ShoppingCart className="size-4" />
            </span>
            {totales.prendas > 0 && (
              <span
                key={`b${llaveCarrito}`}
                className={`pop-in absolute -top-1.5 -right-1.5 grid min-w-4 place-items-center rounded-full px-1 text-[9px] font-bold tabular-nums ${
                  sobreEscena ? "bg-azure text-white" : "bg-primary text-primary-foreground"
                }`}
              >
                {totales.prendas}
              </span>
            )}
          </span>
          <span
            className={`text-[10px] font-bold tracking-[0.16em] uppercase ${
              sobreEscena ? "text-[var(--escena-suave)]" : "text-foreground"
            }`}
          >
            Carrito
          </span>
          <span className="sr-only">
            {totales.prendas === 0
              ? "vacío"
              : `${totales.prendas} ${totales.prendas === 1 ? "pieza" : "piezas"}`}
          </span>
        </button>
      </div>

      <CarritoHoja
        abierto={carritoAbierto}
        onCerrar={() => setCarritoAbierto(false)}
        onPagar={onPagar}
        onPersonalizar={onPersonalizar}
      />
    </header>
  );
}

/** El check no aparece: se dibuja. */
function CheckDibujado() {
  return (
    <svg viewBox="0 0 24 24" className="size-3" fill="none" aria-hidden>
      <path
        d="M4 12.5 9.5 18 20 6.5"
        stroke="currentColor"
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="draw-stroke"
        style={{ ["--largo" as string]: "26" }}
      />
    </svg>
  );
}
