import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { SUCURSALES } from "@/lib/datos-reales";
import { PedidoProvider, usePedido } from "@/lib/pedido-erp";
import { Header } from "@/components/Header";
import { Armar } from "@/components/momentos/Armar";
import { Cerrar } from "@/components/momentos/Cerrar";
import { tieneBordado, type Momento } from "@/lib/momentos";
import {
  marcadasSinBordado,
  origenDelBordado,
  origenGenerado,
  porVerificar,
} from "@/lib/bordado-para-todas";
import { bordadosSinGenerar } from "@/lib/cierre";
import { Paso0Bienvenida } from "@/components/flujo/Paso0Bienvenida";
import { ProveedorAtras, useRegistroAtras } from "@/lib/atras";
import { Escena, HiloDelPedido, TelaViva, type PasoDelHilo } from "@/components/tela";
import { useDireccion } from "@/components/tela/useDireccion";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "UNITAM · Levantamiento de Pedidos" },
      {
        name: "description",
        content:
          "Plataforma de mostrador de Uniformes de Tampico: levanta un pedido completo, con bordado y firma, en menos de tres minutos.",
      },
      { property: "og:title", content: "UNITAM · Levantamiento de Pedidos" },
      {
        property: "og:description",
        content: "Dos momentos, datos reales del ERP, pensado para tablet de mostrador.",
      },
    ],
  }),
  component: () => (
    <PedidoProvider>
      <Flujo />
    </PedidoProvider>
  ),
});

function Flujo() {
  /* Dos momentos, no cuatro pasos. "armar" es quien es el cliente, que lleva y
   * como va bordado, todo en un solo lienzo; "cerrar" es el resumen, la
   * entrega, los cargos, la firma y la confirmacion.
   *
   * null es la bienvenida: elegir con quien se atiende no es un momento del
   * pedido, es lo que se pregunta antes de empezar. */
  const [momento, setMomento] = useState<Momento | null>(null);
  const [modo, setModo] = useState<"registrado" | "nuevo" | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  /** Qué bloque tiene abierto el momento de armar. Lo reporta `Armar`. */
  const [bloque, setBloque] = useState<"cliente" | "prendas" | "bordado">("cliente");

  /* SIN PANTALLA EN REPOSO (auditoria C1). La tablet abre directo en la
   * bienvenida, y la casita regresa ahi mismo: el toque de «Toca la pantalla»
   * era un peaje delante de cada cliente, y el viaje del orbe, tiempo muerto
   * en un mostrador con fila. */
  const {
    encabezado,
    totales,
    partidas,
    opciones,
    folio,
    reiniciar,
    borrador,
    descartarBorrador,
    aplicarBordadoATodas,
  } = usePedido();
  /* El carrito se abre desde el header y desde el catálogo; por eso vive aquí. */
  const [carritoAbierto, setCarritoAbierto] = useState(false);
  /* Un bloque de armar pedido desde fuera (carrito o cierre). */
  const [abrirEnArmar, setAbrirEnArmar] = useState<{
    bloque: "cliente" | "prendas" | "bordado";
    partida?: string | undefined;
    n: number;
  } | null>(null);
  const suc = SUCURSALES.find((s) => s.clave === encabezado.sucursal);

  const hayCaptura = encabezado.cliente.trim().length > 0 || partidas.length > 0;

  /** Todo cambio de momento pasa por aqui. */
  function irA(m: Momento | null) {
    setMomento(m);
  }

  /* CADA PANTALLA NUEVA EMPIEZA ARRIBA (auditoria B8). El scroll solo se
   * reponía al cambiar de MOMENTO; abrir el estudio desde «Lleva bordado»
   * cambia de bloque dentro de armar y dejaba la pantalla a media altura,
   * con lo nuevo fuera de la vista. Se vigila el estado, no cada botón. */
  const vezQueAbre = abrirEnArmar?.n ?? 0;
  const lienzo = useRef<HTMLElement>(null);
  useEffect(() => {
    window.scrollTo({ top: 0 });
    lienzo.current?.scrollTo({ top: 0 });
  }, [momento, bloque, folio, vezQueAbre]);

  /** Al estudio de bordado, con esa prenda. Desde cualquier momento. */
  function irABordar(partida?: string) {
    setAbrirEnArmar((a) => ({ bloque: "bordado", partida, n: (a?.n ?? 0) + 1 }));
    if (momento !== "armar") irA("armar");
  }

  /* «PAGAR AHORA» · al cierre, salvo que falte bordar algo.
   *
   * Si una prenda está marcada con bordado y no tiene ninguno, o si hay
   * bordados que todavía no se generan, se va primero al estudio: ahí siguen
   * en su orden activar, elegir y generar; la firma y la confirmación son del
   * cierre. Ningún toque se salta ni se da por dado. */
  function pagar() {
    /* Con el bordado apagado no se manda a bordar nada: sería un ciclo sin
     * salida entre «Revisar y cerrar» y el estudio. */
    const falta = opciones.incluirLogo ? marcadasSinBordado(partidas)[0] : undefined;
    /* EL MISMO LOGOTIPO EN TODAS LAS MARCADAS (decisión del negocio,
     * 2026-09-29). Si ya hay un bordado generado —el cliente ya vio ese
     * logotipo— las demás prendas marcadas lo reciben en las mismas
     * posiciones, de cualquier familia, y se va al cierre. Antes se mandaba al
     * estudio a definir cada una: «me pide que falta definir el bordado en las
     * prendas que no son de la misma familia». Sin un origen generado, sí hay
     * que ir al estudio: no hay nada visto que copiar. */
    const origen = falta ? origenDelBordado(partidas) : null;
    if (falta && origen && origenGenerado(origen)) {
      aplicarBordadoATodas(origen.id, { soloVacias: true });
      return irA("cerrar");
    }
    if (falta) return irABordar(falta.id);
    /* TODOS generados, no uno: con dos bordados y uno solo generado, el otro
     * llegaba a la firma sin que el cliente lo hubiera visto. */
    const sinGenerar = tieneBordado(partidas, opciones) && bordadosSinGenerar(partidas) > 0;
    /* Al estudio EN la primera por verificar (una de otra familia tras
     * «Aplicar a todas»); las de la familia del origen ya generado no paran. */
    if (sinGenerar) return irABordar(porVerificar(partidas)[0]?.id);
    irA("cerrar");
  }

  function volverAlInicio() {
    reiniciar();
    setMomento(null);
    setModo(null);
    setBloque("cliente");
    setAbrirEnArmar(null);
    setCarritoAbierto(false);
    setConfirmando(false);
  }

  /* LA FLECHA RETROCEDE UN PASO, NO HASTA LA BIENVENIDA.
   *
   * `irA(momento === "cerrar" ? "armar" : null)` era TODO lo que hacía: desde
   * cualquier punto de armar —eligiendo el tamaño del tercer bordado, por
   * ejemplo— un toque te dejaba en la pantalla de entrada. El pedido nunca se
   * perdía, pero volver a entrar y rehacer los mismos toques se siente como
   * empezar de cero, y en mostrador se paga en tiempo delante del cliente.
   *
   * Ahora eso es solo EL FONDO: lo que pasa cuando ya no queda ningún paso que
   * deshacer adentro. Cada pantalla con pasos propios —los bloques de armar,
   * la entrevista del bordado, el modelado— dice cómo retroceder en los suyos,
   * y la flecha usa el más profundo que pueda. Ver `src/lib/atras.tsx`. */
  const atras = useRegistroAtras(() => irA(momento === "cerrar" ? "armar" : null));

  /* EL HILO LLEVA AL PASO de cada etiqueta con los mismos caminos de
   * siempre: cliente y prendas abren ese bloque de armar; bordado va por
   * `irABordar`; entrega y total, por `pagar` (que decide si falta bordar).
   * En la bienvenida y con folio el hilo solo se lee. */
  function alHilo(paso: PasoDelHilo) {
    if (paso === "bordado") return irABordar();
    if (paso === "cliente" || paso === "prendas") {
      setAbrirEnArmar((a) => ({ bloque: paso, n: (a?.n ?? 0) + 1 }));
      if (momento !== "armar") irA("armar");
      return;
    }
    if (momento !== "cerrar") pagar();
  }

  /* CADA MOMENTO AVANZA. La Escena remonta el contenido al cambiar de clave
   * (lo mismo que hacía el `key` del <main>) y lo desliza: a la izquierda al
   * avanzar, a la derecha al volver. */
  const claveMomento = folio ? "folio" : (momento ?? "bienvenida");
  const direccion = useDireccion(
    { bienvenida: 0, armar: 1, cerrar: 2, folio: 3 }[claveMomento] ?? 0,
  );

  return (
    /* EL MUNDO ENVUELVE TODO EL FLUJO: una sola tela viva de fondo, el hilo
     * del pedido arriba y el momento en medio. El fondo no parpadea entre
     * momentos; solo cambia lo que flota encima. Ver src/styles-armazon.css. */
    <ProveedorAtras value={atras}>
      <div className="tela-mundo armazon">
        <TelaViva />
        <Header
          puedeVolver={momento !== null}
          onAtras={atras.volver}
          onInicio={() => (hayCaptura && !folio ? setConfirmando(true) : volverAlInicio())}
          carritoAbierto={carritoAbierto}
          onCarrito={setCarritoAbierto}
          onPagar={momento === "cerrar" ? undefined : pagar}
          onPersonalizar={irABordar}
          enMedio={<HiloDelPedido onIrA={folio || momento === null ? undefined : alHilo} />}
        />

        <main ref={lienzo} className="armazon__momento">
          <Escena clave={claveMomento} direccion={direccion} className="armazon__escena">
            {folio ? (
              <Cerrar onAtras={() => irA("armar")} onSiguienteCliente={volverAlInicio} />
            ) : momento === null ? (
              <Paso0Bienvenida
                onElegir={(m) => {
                  /* Elegir camino es no retomar. Mientras el borrador sigue
                   * OFRECIDO el pedido no se guarda (ver `pedido-erp.tsx`), así
                   * que dejarlo colgado aquí hacía que todo lo que se capturara
                   * después no llegara al disco: una recarga lo perdía. */
                  if (borrador) descartarBorrador();
                  setModo(m);
                  irA("armar");
                }}
                /* Al retomar un borrador se entra por armar, que es donde se
                 * confirma con quien se esta atendiendo. Y se recupera el
                 * CAMINO —registrado o alta nueva— porque de eso depende qué
                 * bloque es el de cliente: sin esto, un borrador de cliente
                 * registrado entraba por la ficha de alta, que se cierra sola
                 * cuando ya está completa, y al regresar con la flecha la
                 * pantalla rebotaba otra vez al bordado. */
                onRetomar={(registrado) => {
                  setModo(registrado ? "registrado" : "nuevo");
                  irA("armar");
                }}
              />
            ) : momento === "armar" ? (
              <Armar
                modo={modo ?? "nuevo"}
                onCerrar={pagar}
                abrir={abrirEnArmar}
                onVerCarrito={() => setCarritoAbierto(true)}
                /* Buscar y no encontrar es un desenlace legitimo, no un error: se
                 * cambia de camino sin volver a la bienvenida y sin perder lo que
                 * ya se hubiera tecleado. */
                onClienteNuevo={() => setModo("nuevo")}
                onBloque={setBloque}
              />
            ) : (
              <Cerrar
                onAtras={() => irA("armar")}
                onSiguienteCliente={volverAlInicio}
                onIrBordado={irABordar}
              />
            )}
          </Escena>
        </main>

        {confirmando && (
          <SobreLaPantalla>
            <div
              className="armazon-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="empezar-de-nuevo"
            >
              <div className="armazon-modal__hoja tela-tarjeta">
                <h2 id="empezar-de-nuevo" className="armazon-modal__pregunta">
                  ¿Empezar un pedido nuevo?
                </h2>
                <p className="armazon-modal__texto">
                  Se pierde lo capturado
                  {partidas.length > 0 &&
                    `: ${totales.prendas} piezas en ${partidas.length} partida${partidas.length > 1 ? "s" : ""}`}
                  .
                </p>
                <div className="armazon-modal__botones">
                  <button
                    type="button"
                    onClick={() => setConfirmando(false)}
                    className="tela-boton-hilo"
                    data-variante="suave"
                  >
                    Seguir aquí
                  </button>
                  <button
                    type="button"
                    onClick={volverAlInicio}
                    className="tela-boton-hilo armazon-modal__perder"
                  >
                    Empezar de nuevo
                  </button>
                </div>
              </div>
            </div>
          </SobreLaPantalla>
        )}

        {/* El pie, cosido: lo que el servidor va a usar para calcular. */}
        <footer className="armazon__pie">
          <span>
            IVA {(totales.tasaIva * 100).toFixed(0)} % · lista {encabezado.lista}
          </span>
          <span>Serie {suc?.serie}</span>
          {/* Los avisos de la tablet viven UNA vez, aquí, no en cada pantalla. */}
          {encabezado.sucursal === "PRUEBAS" && (
            <span className="armazon__pie-aviso">Sucursal PRUEBAS · sin confirmar</span>
          )}
          {!encabezado.agente.trim() && (
            <span className="armazon__pie-aviso">Quién atiende · sin capturar</span>
          )}
          <span>Captura: USUARIO DE PRUEBAS</span>
        </footer>
      </div>
    </ProveedorAtras>
  );
}
