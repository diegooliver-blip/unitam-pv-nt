import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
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

  /** Todo cambio de momento pasa por aqui. */
  function irA(m: Momento | null) {
    setMomento(m);
  }

  /* CADA PANTALLA NUEVA EMPIEZA ARRIBA (auditoria B8). El scroll solo se
   * reponía al cambiar de MOMENTO; abrir el estudio desde «Lleva bordado»
   * cambia de bloque dentro de armar y dejaba la pantalla a media altura,
   * con lo nuevo fuera de la vista. Se vigila el estado, no cada botón. */
  const vezQueAbre = abrirEnArmar?.n ?? 0;
  useEffect(() => {
    window.scrollTo({ top: 0 });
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
        <div className="flex flex-1 flex-col">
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

          {/* SIN DESLIZAMIENTO ENTRE MOMENTOS (auditoria C15). Los 420 ms de
           * `slide-in-right/left` eran espera pura en cada cambio de pantalla,
           * y en mostrador se pagan delante del cliente. */}
          <main
            key={folio ? "folio" : (momento ?? "bienvenida")}
            className="flex-1 px-4 py-8 sm:px-6 sm:py-12"
          >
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
      </div>
    </ProveedorAtras>
  );
}
