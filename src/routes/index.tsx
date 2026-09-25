import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { SUCURSALES } from "@/lib/datos-reales";
import { PedidoProvider, usePedido } from "@/lib/pedido-erp";
import { reducido } from "@/lib/motion";
import { Header } from "@/components/Header";
import { Armar } from "@/components/momentos/Armar";
import { Cerrar } from "@/components/momentos/Cerrar";
import { tieneBordado, type Momento } from "@/lib/momentos";
import { marcadasSinBordado } from "@/lib/bordado-para-todas";
import { bordadosDeRenglon } from "@/lib/calculo";
import { Paso0Bienvenida } from "@/components/flujo/Paso0Bienvenida";
import { REVELA_MS, Umbral, type EstadoUmbral } from "@/components/escena/Umbral";
import { ProveedorAtras, useRegistroAtras } from "@/lib/atras";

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
  /** Direccion del ultimo cambio. Viste la transicion; no decide nada. */
  const [dir, setDir] = useState<1 | -1>(1);
  const [confirmando, setConfirmando] = useState(false);
  /** Qué bloque tiene abierto el momento de armar. Lo reporta `Armar`. */
  const [bloque, setBloque] = useState<"cliente" | "prendas" | "bordado">("cliente");

  /* EL UMBRAL · la pantalla en reposo, delante de todo lo demás.
   *
   * Vive aquí y no dentro de la bienvenida porque tiene que tapar TODO —el
   * encabezado y el pie incluidos—, y porque el orbe que viaja tiene que poder
   * medir su destino dentro de la bienvenida ya montada. Ver Umbral.tsx.
   *
   * Se muestra al cargar la tablet Y AL VOLVER AL INICIO. La casita no lleva a
   * la bienvenida: lleva a la pantalla en reposo, que es donde la tablet tiene
   * que quedarse entre un cliente y el siguiente. Un formulario en blanco
   * esperando al próximo cliente dice "aquí hay un trámite a medias"; el orbe
   * respirando dice que el mostrador está libre. El toque para entrar de nuevo
   * no es un peaje: es el saludo del cliente que llega. */
  const [umbral, setUmbral] = useState<EstadoUmbral>("esperando");
  /** Se destapa a mitad del viaje, no al final: ver REVELA_MS. */
  const [revelada, setRevelada] = useState(false);
  /** El hueco que la bienvenida le reserva al orbe. Es el destino del viaje. */
  const huecoDelOrbe = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (umbral !== "viajando") return;
    const t = window.setTimeout(() => setRevelada(true), REVELA_MS);
    return () => window.clearTimeout(t);
  }, [umbral]);

  /* Estable a propósito: el efecto que anima el viaje lo lleva entre sus
   * dependencias, y una función nueva en cada render reiniciaría la animación
   * a media pantalla. */
  const llegoElOrbe = useCallback(() => setUmbral("fin"), []);
  const { encabezado, totales, partidas, opciones, folio, reiniciar } = usePedido();
  /* El carrito se abre desde el header y desde el catálogo; por eso vive aquí. */
  const [carritoAbierto, setCarritoAbierto] = useState(false);
  /* Un bloque de armar pedido desde fuera (carrito o cierre). */
  const [abrirEnArmar, setAbrirEnArmar] = useState<{
    bloque: "prendas" | "bordado";
    partida?: string | undefined;
    n: number;
  } | null>(null);
  const suc = SUCURSALES.find((s) => s.clave === encabezado.sucursal);

  const hayCaptura = encabezado.cliente.trim().length > 0 || partidas.length > 0;

  /* LA BIENVENIDA ES LA UNICA PANTALLA CLARA, y no es un capricho de estilo.
   *
   * Es la unica donde todavia no hay un pedido que armar: no hay documento que
   * iluminar sobre un fondo oscuro, hay una marca, dos caminos y una decision.
   * En blanco se lee como lo que es -una entrada-, y el salto a la escena navy
   * al elegir camino marca el momento en que empieza el trabajo.
   *
   * Cambia la piel, no el esqueleto: `.escena-clara` redefine los mismos
   * tokens que ya usan los componentes (ver src/styles-escena.css), asi que no
   * hay una segunda version de la bienvenida que mantener. */
  const enLaBienvenida = momento === null && !folio;

  /* LA PANTALLA DEL CLIENTE YA REGISTRADO, Y POR QUÉ SE VE DISTINTA.
   *
   * Es el primer momento de la atención: el cliente acaba de llegar, todavía
   * no hay pedido, y lo único que hay que hacer es reconocerlo. Ahí la escena
   * hace tres cosas que no hace en ninguna otra pantalla:
   *
   *   · el encabezado es una BARRA BLANCA —el logo se queda navy, que es como
   *     está hecho, en vez de invertirse a blanco sobre el vidrio—;
   *   · el fondo RESPIRA en lugar de derivar: mismo navy, mismos tres focos de
   *     azure, otro aliento (ver `.escena-respira`);
   *   · y el orbe vuelve al tamaño con el que saludó en el inicio.
   *
   * En cuanto se pasa al catálogo la escena vuelve a ser la de siempre: ahí ya
   * hay un pedido que armar y el fondo tiene que quitarse de en medio. */
  const enElCliente =
    momento === "armar" && !folio && modo === "registrado" && bloque === "cliente";

  /** Todo cambio de momento pasa por aqui: direccion y scroll dichos una vez. */
  function irA(m: Momento | null) {
    setDir(m === "cerrar" || (m === "armar" && momento === null) ? 1 : -1);
    setMomento(m);
    window.scrollTo({ top: 0, behavior: reducido() ? "auto" : "smooth" });
  }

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
    if (falta) return irABordar(falta.id);
    const sinGenerar =
      tieneBordado(partidas, opciones) &&
      !partidas.some((p) => p.renglones.some((r) => bordadosDeRenglon(r).some((b) => b.generado)));
    if (sinGenerar) return irABordar();
    irA("cerrar");
  }

  function volverAlInicio() {
    reiniciar();
    setDir(-1);
    setMomento(null);
    setModo(null);
    setBloque("cliente");
    setAbrirEnArmar(null);
    setCarritoAbierto(false);
    setConfirmando(false);
    /* Y DE VUELTA AL UMBRAL, no a la bienvenida.
     *
     * Los dos estados se reponen juntos: `revelada` es lo que destapa el
     * sistema a mitad del viaje, y dejarlo en true mostraría la bienvenida
     * completa DEBAJO del orbe en reposo —el umbral se vería transparente—.
     * Volver los dos a su punto de partida deja la tablet exactamente como
     * estaba al encenderla. */
    setUmbral("esperando");
    setRevelada(false);
    window.scrollTo({ top: 0 });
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

  return (
    /* LA ESCENA ENVUELVE TODO EL FLUJO.
     *
     * No es un fondo bonito: es la superficie sobre la que RENO pregunta. Vive
     * aquí y no en cada pantalla porque atravesar el pedido no debe sentirse
     * como cambiar de sitio -el fondo no parpadea entre momentos, solo cambia
     * lo que flota encima-. Ver src/styles-escena.css. */
    <ProveedorAtras value={atras}>
      <div
        className={`escena flex min-h-screen flex-col ${
          enLaBienvenida ? "escena-clara" : enElCliente ? "escena-respira" : ""
        }`}
      >
        {/* TODO EL SISTEMA, DEBAJO DEL UMBRAL.
         *
         * Se monta desde el primer frame aunque no se vea: de aquí sale la
         * medida a la que el orbe tiene que llegar, y una medida solo existe si
         * el contenido ya ocupó su sitio. `umbral-espera` lo esconde con
         * `visibility`, que quita la vista sin quitar el espacio.
         *
         * El fondo se queda FUERA de este envoltorio —vive en `.escena`—, así
         * que el umbral hereda el mismo blanco con sus manchas derivando, que es
         * justo lo que se pidió: la misma pantalla, sin nada encima. */}
        <div
          className={`flex flex-1 flex-col ${
            umbral === "fin" ? "" : revelada ? "umbral-revela" : "umbral-espera"
          }`}
        >
          <Header
            sobreEscena={!enLaBienvenida && !enElCliente}
            flotante={enElCliente}
            puedeVolver={momento !== null}
            onAtras={atras.volver}
            onInicio={() => (hayCaptura && !folio ? setConfirmando(true) : volverAlInicio())}
            carritoAbierto={carritoAbierto}
            onCarrito={setCarritoAbierto}
            onPagar={momento === "cerrar" ? undefined : pagar}
            onPersonalizar={irABordar}
          />

          <main
            key={folio ? "folio" : (momento ?? "bienvenida")}
            className={`flex-1 px-4 py-8 sm:px-6 sm:py-12 ${
              dir === 1 ? "slide-in-right" : "slide-in-left"
            }`}
          >
            {folio ? (
              <Cerrar onAtras={() => irA("armar")} onSiguienteCliente={volverAlInicio} />
            ) : momento === null ? (
              <Paso0Bienvenida
                refOrbe={huecoDelOrbe}
                orbeEnCamino={umbral !== "fin"}
                onElegir={(m) => {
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
          </main>

          {confirmando && (
            <div className="backdrop-in fixed inset-0 z-50 grid place-items-center bg-[color-mix(in_oklab,var(--escena-tinta)_70%,transparent)] p-4 backdrop-blur-sm">
              <div className="sheet-up hoja w-full max-w-sm rounded-2xl p-5">
                <h2 className="font-display text-base font-semibold text-foreground">
                  ¿Empezar un pedido nuevo?
                </h2>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  Se pierde lo capturado
                  {partidas.length > 0 &&
                    `: ${totales.prendas} piezas en ${partidas.length} partida${partidas.length > 1 ? "s" : ""}`}
                  .
                </p>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmando(false)}
                    className="touch press flex-1 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
                  >
                    Seguir aquí
                  </button>
                  <button
                    type="button"
                    onClick={volverAlInicio}
                    className="touch press flex-1 rounded-xl bg-destructive px-4 text-sm font-bold text-destructive-foreground"
                  >
                    Empezar de nuevo
                  </button>
                </div>
              </div>
            </div>
          )}

          <footer className="border-t border-[var(--escena-linea)] px-4 py-3 text-[11px] text-[var(--escena-tenue)] sm:px-6">
            <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                IVA {(totales.tasaIva * 100).toFixed(0)} % · lista {encabezado.lista}
              </span>
              <span>Serie {suc?.serie}</span>
              <span className="ml-auto">Captura: USUARIO DE PRUEBAS</span>
            </div>
          </footer>
        </div>

        <Umbral
          estado={umbral}
          destino={huecoDelOrbe}
          onTocar={() => setUmbral("viajando")}
          onLlegar={llegoElOrbe}
        />
      </div>
    </ProveedorAtras>
  );
}
