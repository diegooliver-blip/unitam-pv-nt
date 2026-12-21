import { CodigoDelPedido } from "@/components/flujo/cierre/CodigoDelPedido";
import { useCallback, useEffect, useRef, useState } from "react";
import { comprobanteSegunEnvio } from "@/lib/cierre";
import { reducido } from "@/lib/motion";
import { DocumentoPedido } from "@/components/DocumentoPedido";
import { AlertTriangle, Home, Pencil } from "lucide-react";
import {
  EnvioAlPuntoDeVenta,
  type FaseDelEnvio,
} from "@/components/flujo/cierre/EnvioAlPuntoDeVenta";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { useEnCapaQueSale } from "@/components/tela/Escena";
import { fichasConArte } from "@/components/flujo/ficha-del-pedido";
import type { AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";
import { ESTATUS, SUCURSALES, formatoMXN } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import { Celebracion } from "@/components/tela";
import "./cierre-tela.css";
import "./cierre-alta-costura.css";
import { MarcaUnitam } from "@/components/MarcaUnitam";
import { FechaDeEntrega } from "./FechaDeEntrega";
import type { EntregaDelPedido } from "@/lib/erp/pedido-pv/armar";

export function ComprobanteLevantado({
  folio,
  conArte,
  altasNT,
  onSiguienteCliente,
  onCorregir,
}: {
  /** «Corregir pedido» (CIE-02): tras devolver el pedido a la captura, abre el
   *  carrito para quitar o cambiar lo que el ERP rechazó. */
  onCorregir?: (() => void) | undefined;
  folio: string;
  conArte: ReturnType<typeof fichasConArte>;
  altasNT: (AltaDeLogotipoNT | null | "catalogo")[];
  onSiguienteCliente: () => void;
}) {
  const {
    encabezado: e,
    partidas,
    digitalizaciones,
    opciones,
    totales: t,
    entrega,
    observaciones,
    firma,
    pagos,
    levantado,
    llaveLevantada,
    corregirPedidoLevantado,
  } = usePedido();
  /* El folio del punto de venta; mientras no contesta, no se enseña el
   * provisional EV… como si fuera el folio (Diego, 2026-10-28: «es un folio
   * falso»). */
  const [folioPv, setFolioPv] = useState<string | null>(null);
  const [fechaEntrega, setFechaEntrega] = useState<EntregaDelPedido | null>(null);
  /* «SIGUIENTE CLIENTE» NO TIRA UN PEDIDO QUE NO LLEGÓ (auditoría,
   * 2026-11-12). Sin folio del punto de venta, la tablet es la única copia del
   * pedido (o, en cola, la única que verá su folio o su rechazo): antes de
   * empezar de cero se pregunta, diciendo qué se pierde. Con folio, sale
   * directo como siempre. */
  const [faseEnvio, setFaseEnvio] = useState<FaseDelEnvio>("esperando");
  const [tipoDeRechazo, setTipoDeRechazo] = useState<string | null>(null);
  const alCambiarFase = useCallback((fase: FaseDelEnvio, tipo?: string | null) => {
    setFaseEnvio(fase);
    setTipoDeRechazo(tipo ?? null);
  }, []);
  /* LO QUE SE AFIRMA DEPENDE DE LO QUE CONTESTÓ EL ERP (bitácora 4-dic-2026,
   * CIE-02): «Pedido levantado», palomita y festejo sólo con folio; rechazado,
   * «Pedido NO registrado» y «Corregir pedido». `cierre.ts`. */
  const segunEnvio = comprobanteSegunEnvio(folioPv ? "listo" : faseEnvio, tipoDeRechazo);
  const exito = segunEnvio.tono === "exito";
  const folioVisible = folioPv ?? segunEnvio.sinFolio;
  const corregir = () => {
    corregirPedidoLevantado();
    onCorregir?.();
  };
  /* LA PANTALLA DE ENVÍO (21-dic-2026) lleva «Siguiente cliente» y «Corregir
   * pedido» mientras está abierta: aquí no se repiten. Y el aviso del folio de
   * prueba se calla mientras el pedido viaja (`lib/pantalla-de-envio.ts`). */
  const [pinta, setPinta] = useState({ pantallaAbierta: false, avisoDeAlmacen: false });
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  const saliendo = useEnCapaQueSale();
  const pedirSiguienteCliente = () => {
    if (faseEnvio === "listo" || folioPv) onSiguienteCliente();
    else setConfirmarSalida(true);
  };
  /* EL MOMENTO GRANDE, EN SU ORDEN (alta costura, 2026-11-16): el hilo se
   * remata, el folio cae estampado y, cuando ya asentó, suben los hilos de
   * `Celebracion`. Es sólo un retraso del festejo: «Siguiente cliente» se
   * puede tocar desde el primer cuadro. */
  const [festeja, setFesteja] = useState(false);
  useEffect(() => {
    if (!exito) return;
    const id = window.setTimeout(() => setFesteja(true), reducido() ? 0 : 620);
    return () => window.clearTimeout(id);
  }, [exito]);
  const suc = SUCURSALES.find((s) => s.clave === e.sucursal);
  const inicial = ESTATUS.find((s) => s.codigo === "A1");

  /* AL LEVANTAR, EL FOLIO SE VE (auditoría B8). «Levantar el pedido» está al
   * fondo de un cierre largo; al cambiar al comprobante, el scroll se quedaba
   * abajo y «Pedido levantado» con su folio quedaban fuera de la vista. */
  const avisoLevantado = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    if (!folio) return;
    avisoLevantado.current?.scrollIntoView({
      behavior: reducido() ? "auto" : "smooth",
      block: "start",
    });
  }, [folio]);

  return (
    <>
      <DocumentoPedido
        folio={folio}
        encabezado={e}
        partidas={partidas}
        totales={t}
        entrega={entrega}
        observaciones={observaciones}
        firma={firma}
        pagos={pagos}
        sueltas={digitalizaciones}
        incluirLogo={opciones.incluirLogo}
      />
      {/* SIN AURORA (auditoría C20): el degradado del folio se animaba en
       * bucle infinito detrás del comprobante, gastando la tablet y
       * distrayendo del folio, que es lo que hay que leer aquí. */}
      {/* A LA VISTA SIN SCROLL (rediseño): en horizontal el recibo va a la
       * izquierda y lo que se lleva Diseño a la derecha; la salida —«Siguiente
       * cliente»— queda pegada al pie del momento en las dos orientaciones. */}
      <div className="comprobante-tela comprobante-tela--centrado mx-auto w-full text-center">
        <div className="comprobante-tela__recibo">
          {/* El recibo es de UNITAM: la marca lo encabeza (Diego, 2026-10-23). */}
          <MarcaUnitam tamano="etiqueta" className="mb-3" />
          <CodigoDelPedido folio={folioVisible} folioProvisional={folio} sucursal="" />
          {/* El check se DIBUJA, no aparece de golpe: es la prueba visual de
           * que el pedido ya quedó, no un ícono decorativo cualquiera. */}
          {exito && (
            <span
              data-testid="comprobante-palomita"
              className="pop-in mx-auto grid size-12 place-items-center rounded-full bg-success/15"
            >
              <svg viewBox="0 0 24 24" className="size-7" fill="none" aria-hidden>
                <path
                  d="M4 12.5 9.5 18 20 6.5"
                  stroke="var(--success)"
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="draw-stroke"
                  style={{ ["--largo" as string]: "26" }}
                />
              </svg>
            </span>
          )}
          {segunEnvio.tono === "fallo" && (
            <span
              data-testid="comprobante-sin-registrar"
              className="mx-auto grid size-12 place-items-center rounded-full bg-destructive/15"
            >
              <AlertTriangle className="size-7 text-destructive" aria-hidden="true" />
            </span>
          )}
          {/* El festejo de hilo: una vez por folio, y sólo con folio del ERP.
           * Los montos no se animan. */}
          <Celebracion
            disparo={saliendo || !festeja || !exito ? null : 1}
            motivo="pedido"
            mensaje={`Pedido levantado${folioPv ? `, folio ${folioPv}` : ""}`}
          />
          <h2
            ref={avisoLevantado}
            data-testid="comprobante-titulo"
            data-estado={segunEnvio.tono}
            role={segunEnvio.tono === "fallo" ? "alert" : undefined}
            className={`mt-3 scroll-mt-24 font-[family-name:var(--tela-letra-pregunta)] text-3xl font-semibold ${
              segunEnvio.tono === "fallo" ? "text-destructive" : "text-foreground"
            }`}
          >
            {segunEnvio.titulo}
          </h2>
          <p data-testid="comprobante-detalle" className="mt-1 text-sm text-muted-foreground">
            {segunEnvio.detalle}
          </p>

          {/* Ya estamos sobre la hoja de papel: el comprobante no necesita
           * otra caja encima de la caja. Un divisor y la jerarquía
           * tipográfica bastan para separarlo del encabezado. */}
          <div
            className="entra-escena mt-4 border-t border-border pt-3 text-left"
            style={{ ["--i" as string]: "1" }}
          >
            <p className="text-[12px] font-semibold text-muted-foreground">Folio</p>
            {/* EL FOLIO COSIDO: la etiqueta grande que se lee en voz alta. Cuelga
             * del hilo del pedido, que llega aquí y se REMATA (tres puntadas de
             * regreso y un nudo); el folio cae estampado y su orilla se cose
             * (`cierre-alta-costura.css`). */}
            <span className="cierre-alta__colgado">
              <svg
                className="cierre-alta__remate"
                viewBox="0 0 100 24"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  className="cierre-alta__remate-hilo"
                  vectorEffect="non-scaling-stroke"
                  d="M0 3 C 38 1, 62 24, 100 19"
                />
              </svg>
              <svg className="cierre-alta__nudo" viewBox="0 0 28 28" aria-hidden="true">
                <path className="cierre-alta__remate-puntada" d="M7 11 L10 14" />
                <path className="cierre-alta__remate-puntada" d="M10 8 L13 11" />
                <path className="cierre-alta__remate-puntada" d="M13 5 L16 8" />
                <circle className="cierre-alta__remate-nudo" cx="14" cy="17" r="3.2" />
              </svg>
              <p
                data-testid="folio-cosido"
                className="cierre-tela__folio cierre-alta__folio font-mono text-3xl font-bold break-all text-foreground"
              >
                {folioVisible}
                <span className="cierre-alta__lustre" aria-hidden="true" />
              </p>
            </span>
            <dl className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
              {(
                [
                  ["Cliente", e.cliente],
                  ["Sucursal", `${suc?.clave} · serie ${suc?.serie}`],
                  ["Piezas", String(t.prendas)],
                  ["Estatus", segunEnvio.estatus ?? inicial?.nombre ?? "ABIERTO"],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="truncate font-semibold text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
            {fechaEntrega && <FechaDeEntrega entrega={fechaEntrega} />}
            {/* EL TOTAL DEL SERVIDOR, no el de la tablet: es el que quedó
             * guardado con el folio. Coinciden al centavo o no habría folio. */}
            <p className="mt-3 border-t-2 border-foreground/15 pt-3 font-display text-4xl font-black tracking-tight tabular-nums text-foreground">
              {formatoMXN(levantado?.montos.total ?? t.total)}
            </p>
            {/* Con el folio PB del ERP el pedido YA quedó en el punto de venta: el
             * aviso de «folio de prueba» sólo vale mientras el ERP no contesta
             * (2026-11-27, confundía a las colaboradoras). */}
            {levantado && !levantado.almacen.durable && !folioPv && pinta.avisoDeAlmacen && (
              <p
                role="status"
                data-testid="almacen-no-durable"
                className="mt-3 rounded-xl border border-warning bg-warning/10 px-3 py-2 text-[11px] leading-snug font-semibold text-warning-foreground"
              >
                Folio de prueba. {levantado.almacen.motivo}
              </p>
            )}
          </div>
        </div>

        <div className="comprobante-tela__lado">
          {/* SIN LA ENTREGA A DISEÑO EN PANTALLA (Diego, 2026-10-26: «no
           * muestres todo el JSON ni todo esto»: fichas, posiciones, mapa de
           * hilos, pendientes, alta para el NT y nombre del logotipo). Diseño
           * la recibe con el pedido en el NT; `EntregaADiseno` queda sin usar
           * aquí. El nombre del logotipo para el NT sale por omisión. */}
          {/* EL PEDIDO SALE SOLO AL PUNTO DE VENTA (PRUEBAS): Usp_InsPedidoPv
           * por el bridge, con los JPG (`EnvioAlPuntoDeVenta`, Diego
           * 2026-10-13). Va después del nombre del logotipo, que es lo único
           * que falta teclear para que el alta pase. `EnvioAlNT` (camino por
           * servidor, nunca conectado) queda sin usar hasta que haya túnel. */}
          <EnvioAlPuntoDeVenta
            llave={llaveLevantada}
            conArte={conArte}
            altasNT={altasNT}
            onFolio={setFolioPv}
            onFase={alCambiarFase}
            onEntrega={setFechaEntrega}
            onPinta={setPinta}
            onSiguienteCliente={onSiguienteCliente}
            onCorregir={corregir}
          />
        </div>

        {/* SIN «LOS DOCUMENTOS DEL PEDIDO», IMPRIMIR NI ENVIAR (Diego,
         * 2026-10-28). Sólo queda «Siguiente cliente». */}
        <div className="comprobante-tela__acciones">
          <div className="entra-escena flex flex-wrap gap-2" style={{ ["--i" as string]: "3" }}>
            {segunEnvio.corregir && !pinta.pantallaAbierta && (
              <button
                type="button"
                data-testid="corregir-pedido"
                onClick={corregir}
                className="tela-boton-hilo w-full"
              >
                <Pencil className="size-5" aria-hidden="true" />
                Corregir pedido
              </button>
            )}
            {!pinta.pantallaAbierta && (
              <button
                type="button"
                data-testid="siguiente-cliente"
                data-variante={segunEnvio.corregir ? "suave" : undefined}
                onClick={pedirSiguienteCliente}
                className="tela-boton-hilo w-full"
              >
                <Home className="size-5" />
                Siguiente cliente
              </button>
            )}
          </div>
          {confirmarSalida && (
            <ConfirmarAccion
              testId="confirmar-siguiente-cliente"
              titulo={
                faseEnvio === "en-cola"
                  ? "¿Salir sin el folio del punto de venta?"
                  : "¿Salir? Este pedido todavía no llega al punto de venta"
              }
              detalle={
                faseEnvio === "en-cola"
                  ? "El pedido ya está en la cola y se enviará solo, pero si sales ya no verás su folio PB ni te enterarás si el punto de venta lo rechaza. Mejor espera el folio aquí."
                  : faseEnvio === "fallo"
                    ? `Si sales, este pedido se pierde: no llegó al punto de venta y habría que levantarlo otra vez. Toca «Seguir aquí» y luego «${segunEnvio.corregir ? "Corregir pedido" : "Reintentar"}».`
                    : faseEnvio === "mandando"
                      ? "Se está mandando en este momento. Si sales ahora, puede no llegar y habría que levantarlo otra vez. Espera unos segundos a que aparezca el folio."
                      : "Todavía no sale al punto de venta. Si sales, este pedido se pierde y habría que levantarlo otra vez. Toca «Seguir aquí» y espera el folio."
              }
              seguro="Seguir aquí"
              destruir={faseEnvio === "en-cola" ? "Salir sin el folio" : "Salir y perder el pedido"}
              seguroTestId="siguiente-cliente-quedarse"
              destruirTestId="siguiente-cliente-salir"
              onCancelar={() => setConfirmarSalida(false)}
              onConfirmar={() => {
                setConfirmarSalida(false);
                onSiguienteCliente();
              }}
            />
          )}

          <p
            className="entra-escena mt-2 text-[11px] leading-snug text-warning-foreground"
            style={{ ["--i" as string]: "4" }}
          >
            {folioPv
              ? `El pedido ya quedó en el punto de venta con el folio ${folioPv}.`
              : segunEnvio.tono === "fallo"
                ? "Este pedido no tiene folio del punto de venta."
                : levantado?.almacen.durable
                  ? "El pedido y su folio ya quedaron guardados en el servidor."
                  : levantado
                    ? "El pedido quedó en el servidor de prueba, que no lo conserva."
                    : /* Buzón al punto de venta (2026-10-24): el folio que vale es el PB. */
                      "El pedido viaja al punto de venta: el folio que vale es el PB que contesta el ERP."}
          </p>
        </div>
      </div>
    </>
  );
}
