import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Home, LogOut } from "lucide-react";
import { quienSoy, salirDePlataforma } from "@/server/plataforma/login";
import { RUTA_DE_ENTRAR } from "@/lib/sesion-cliente";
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

/** ¿Hay sesión propia? Pregunta una vez a `quienSoy` (nunca devuelve el token). */
function useConSesion(): boolean {
  const [con, setCon] = useState(false);
  useEffect(() => {
    let vivo = true;
    quienSoy()
      .then((u) => vivo && setCon(Boolean(u)))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);
  return con;
}

async function salir(): Promise<void> {
  try {
    await salirDePlataforma();
  } finally {
    window.location.assign(RUTA_DE_ENTRAR);
  }
}

export function Header({
  puedeVolver,
  onAtras,
  onInicio,
  carritoAbierto: abiertoDeFuera,
  onCarrito,
  onPagar,
  onPersonalizar,
  enMedio,
}: {
  /** Hay algo atrás a donde volver. En la bienvenida, no. */
  puedeVolver: boolean;
  onAtras: () => void;
  onInicio: () => void;
  /* `sobreEscena` y `flotante` eran la piel de la escena navy (vidrio o barra
   * blanca). En «El pedido se cose» el fondo es siempre tela blanca y el
   * encabezado flota igual en todas las pantallas: se aceptan para no romper
   * a quien los pase, y ya no cambian nada. */
  sobreEscena?: boolean;
  flotante?: boolean;
  /* EL CARRITO SE PUEDE ABRIR DESDE FUERA. El catálogo lo abre con su botón
   * de «Ver carrito»; si la ruta no lo controla, el header lo lleva solo. */
  carritoAbierto?: boolean;
  onCarrito?: (abierto: boolean) => void;
  /** Del carrito al cierre (o al bordado de lo que falte). Lo decide la ruta. */
  onPagar?: (() => void) | undefined;
  /** Del carrito al estudio de bordado de esa partida. */
  onPersonalizar?: ((partidaId?: string) => void) | undefined;
  /* Lo que cuelga entre la marca y el carrete: el hilo del pedido. En
   * horizontal va en medio de la banda; en vertical baja a su propia fila. */
  enMedio?: ReactNode;
}) {
  const { encabezado, totales, folio } = usePedido();
  const suc = SUCURSALES.find((s) => s.clave === encabezado.sucursal);
  const llaveCarrito = useLlaveDeCambio(totales.prendas);
  /* El carrito se consulta desde cualquier pantalla. Si la ruta lo controla
   * (para abrirlo desde el catálogo), manda la ruta; si no, vive aquí. */
  const [abiertoPropio, setAbiertoPropio] = useState(false);
  const carritoAbierto = abiertoDeFuera ?? abiertoPropio;
  const setCarritoAbierto = (v: boolean) => (onCarrito ? onCarrito(v) : setAbiertoPropio(v));
  const conSesion = useConSesion();

  return (
    <header className="armazon-cabeza encabezado-app">
      <div className="armazon-cabeza__marca">
        <button
          type="button"
          onClick={onInicio}
          title="Empezar un pedido nuevo"
          className="armazon-boton"
        >
          <Home className="size-5" aria-hidden />
          <span className="sr-only">Volver al inicio</span>
        </button>
        {/* Atrás global: acompaña todo el proceso. En tablet es el gesto que
         * la vendedora busca primero cuando se equivocó de pantalla. */}
        <button
          type="button"
          disabled={!puedeVolver || Boolean(folio)}
          onClick={onAtras}
          title="Regresar un paso"
          className="armazon-boton"
        >
          <ArrowLeft className="size-5" aria-hidden />
          <span className="sr-only">Atras</span>
        </button>
        <img
          src="/logo-unitam.png"
          alt={`UNITAM · sucursal ${suc?.clave ?? ""}`}
          width={132}
          height={42}
          className="armazon-marca"
        />
        {/* SALIR: discreto, sólo con sesión propia (login de `/entrar`). Borra
         * la cookie en el servidor y vuelve a la puerta. */}
        {conSesion && (
          <button
            type="button"
            onClick={() => void salir()}
            title="Cerrar la sesión de esta tablet"
            className="ml-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
            data-testid="boton-salir"
          >
            <LogOut className="size-3.5" aria-hidden />
            Salir
          </button>
        )}
      </div>

      {enMedio && <div className="armazon-cabeza__hilo">{enMedio}</div>}

      {/* EL CARRITO ES UN CARRETE. Abre la hoja del carrito encima de lo que
       * se esté haciendo; `#icono-carrito` sigue siendo el destino del vuelo
       * de la prenda (`volarAlCarrito`), así que esa animación no se entera. */}
      <div className="armazon-cabeza__carrete">
        <button
          type="button"
          onClick={() => setCarritoAbierto(true)}
          aria-haspopup="dialog"
          aria-expanded={carritoAbierto}
          title="Ver lo que llevas en el carrito"
          className="armazon-carrete"
        >
          <span id="icono-carrito" className="armazon-carrete__bobina">
            <span key={`t${llaveCarrito}`} className={llaveCarrito > 0 ? "tilt-once" : undefined}>
              <Carrete />
            </span>
            {totales.prendas > 0 && (
              <span key={`b${llaveCarrito}`} className="armazon-carrete__cuenta pop-in">
                {totales.prendas}
              </span>
            )}
          </span>
          <span className="armazon-carrete__rotulo">Carrito</span>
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

/** Un carrete de hilo: dos tapas y el hilo enrollado, con la punta suelta. */
function Carrete() {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden>
      <rect x="7" y="3" width="18" height="4" rx="1.5" fill="var(--tela-navy)" />
      <rect x="7" y="25" width="18" height="4" rx="1.5" fill="var(--tela-navy)" />
      <rect x="10" y="7" width="12" height="18" fill="var(--tela-azure-suave)" />
      <path
        d="M10 10h12M10 13.5h12M10 17h12M10 20.5h12"
        stroke="var(--tela-azure)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M22 20.5c3 0 4 2 4.5 5"
        stroke="var(--tela-azure)"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeDasharray="2 2"
      />
    </svg>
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
