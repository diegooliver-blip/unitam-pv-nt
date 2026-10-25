import { CodigoDelPedido } from "@/components/flujo/cierre/CodigoDelPedido";
import { useEffect, useMemo, useRef } from "react";
import { DocumentoPedido } from "@/components/DocumentoPedido";
import { Home, Mail, Printer } from "lucide-react";
import { DescargaPdf } from "@/components/flujo/DescargaPdf";
import { EntregaADiseno } from "@/components/flujo/EntregaADiseno";
import { EnvioAlPuntoDeVenta } from "@/components/flujo/cierre/EnvioAlPuntoDeVenta";
import { fichasConArte } from "@/components/flujo/ficha-del-pedido";
import type { EntradaDelPdf } from "@/lib/pdf/entrada";
import type { AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";
import { ESTATUS, SUCURSALES, formatoMXN } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import { Celebracion } from "@/components/tela";
import "./cierre-tela.css";
import { MarcaUnitam } from "@/components/MarcaUnitam";

export function ComprobanteLevantado({
  folio,
  conArte,
  altasNT,
  entradaDelPdf,
  onSiguienteCliente,
}: {
  folio: string;
  conArte: ReturnType<typeof fichasConArte>;
  altasNT: (AltaDeLogotipoNT | null | "catalogo")[];
  entradaDelPdf: EntradaDelPdf | null;
  onSiguienteCliente: () => void;
}) {
  const {
    encabezado: e,
    partidas,
    totales: t,
    entrega,
    observaciones,
    firma,
    pagos,
    levantado,
    llaveLevantada,
    setEleccion,
    setPdfGenerado,
  } = usePedido();
  const suc = SUCURSALES.find((s) => s.clave === e.sucursal);
  const inicial = ESTATUS.find((s) => s.codigo === "A1");
  /* La ficha y su arte salen emparejados de `fichasConArte` y se separan aquí
   * sólo para pasarlos; no se vuelven a casar por índice en ningún otro lado. */
  const fichas = useMemo(() => conArte.map((f) => f.ficha), [conArte]);
  const artes = useMemo(() => conArte.map((f) => f.arte), [conArte]);

  /* AL LEVANTAR, EL FOLIO SE VE (auditoría B8). «Levantar el pedido» está al
   * fondo de un cierre largo; al cambiar al comprobante, el scroll se quedaba
   * abajo y «Pedido levantado» con su folio quedaban fuera de la vista. */
  const avisoLevantado = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    if (!folio) return;
    avisoLevantado.current?.scrollIntoView({ behavior: "smooth", block: "start" });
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
      />
      {/* SIN AURORA (auditoría C20): el degradado del folio se animaba en
       * bucle infinito detrás del comprobante, gastando la tablet y
       * distrayendo del folio, que es lo que hay que leer aquí. */}
      {/* A LA VISTA SIN SCROLL (rediseño): en horizontal el recibo va a la
       * izquierda y lo que se lleva Diseño a la derecha; la salida —«Siguiente
       * cliente»— queda pegada al pie del momento en las dos orientaciones. */}
      <div className="comprobante-tela mx-auto w-full text-center">
        <div className="comprobante-tela__recibo">
          {/* El recibo es de UNITAM: la marca lo encabeza (Diego, 2026-10-23). */}
          <MarcaUnitam tamano="etiqueta" className="mb-3" />
          <CodigoDelPedido folio={folio} folioProvisional={folio} sucursal="" />
          {/* El check se DIBUJA, no aparece de golpe: es la prueba visual de
           * que el pedido ya quedó, no un ícono decorativo cualquiera. */}
          <span className="pop-in mx-auto grid size-12 place-items-center rounded-full bg-success/15">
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
          {/* El festejo de hilo: una vez por folio. Los montos no se animan. */}
          <Celebracion disparo={1} motivo="pedido" mensaje={`Pedido levantado, folio ${folio}`} />
          <h2
            ref={avisoLevantado}
            className="mt-3 scroll-mt-24 font-[family-name:var(--tela-letra-pregunta)] text-3xl font-semibold text-foreground"
          >
            Pedido levantado
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Entrégale el comprobante al cliente y despáchalo.
          </p>

          {/* Ya estamos sobre la hoja de papel: el comprobante no necesita
           * otra caja encima de la caja. Un divisor y la jerarquía
           * tipográfica bastan para separarlo del encabezado. */}
          <div
            className="entra-escena mt-4 border-t border-border pt-3 text-left"
            style={{ ["--i" as string]: "1" }}
          >
            <p className="text-[12px] font-semibold text-muted-foreground">Folio</p>
            {/* EL FOLIO COSIDO: la etiqueta grande que se lee en voz alta. */}
            <p
              data-testid="folio-cosido"
              className="cierre-tela__folio font-mono text-3xl font-bold break-all text-foreground"
            >
              {folio}
            </p>
            <dl className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
              {(
                [
                  ["Cliente", e.cliente],
                  ["Sucursal", `${suc?.clave} · serie ${suc?.serie}`],
                  ["Piezas", String(t.prendas)],
                  ["Estatus", inicial?.nombre ?? "ABIERTO"],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="truncate font-semibold text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
            {/* EL TOTAL DEL SERVIDOR, no el de la tablet: es el que quedó
             * guardado con el folio. Coinciden al centavo o no habría folio. */}
            <p className="mt-3 border-t-2 border-foreground/15 pt-3 font-display text-4xl font-black tracking-tight tabular-nums text-foreground">
              {formatoMXN(levantado?.montos.total ?? t.total)}
            </p>
            {levantado && !levantado.almacen.durable && (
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
          {/* LO QUE SE LLEVA DISEÑO. Va ANTES de los botones porque es parte
           * de lo que el pedido dejó, no una acción más: los botones cierran
           * la pantalla —el último es «Siguiente cliente»— y lo que se lee
           * después de la salida no se lee. Con un pedido sin logotipo no se
           * dibuja nada. */}
          <EntregaADiseno
            fichas={fichas}
            artes={artes}
            altas={altasNT}
            cliente={e.cliente}
            folio={folio}
            descripciones={conArte.map(
              ({ logotipo }) =>
                logotipo.usos.map((u) => (u.eleccion.descripcion ?? "").trim()).find(Boolean) ?? "",
            )}
            onDescripcion={(i, valor) => {
              /* En CADA uso del logotipo: es un solo arte en varias prendas y
               * un solo nombre en el NT. `soloEsta` para no tocar otras tallas
               * que lleven otro logotipo en la misma posición. */
              for (const u of conArte[i]?.logotipo.usos ?? [])
                setEleccion(u.partida.id, u.renglon.sku, u.posicion, { descripcion: valor }, true);
            }}
          />

          {/* EL PEDIDO SALE SOLO AL PUNTO DE VENTA (PRUEBAS): Usp_InsPedidoPv
           * por el bridge, con los JPG (`EnvioAlPuntoDeVenta`, Diego
           * 2026-10-13). Va después del nombre del logotipo, que es lo único
           * que falta teclear para que el alta pase. `EnvioAlNT` (camino por
           * servidor, nunca conectado) queda sin usar hasta que haya túnel. */}
          <EnvioAlPuntoDeVenta llave={llaveLevantada} conArte={conArte} altasNT={altasNT} />
        </div>

        {/* IMPRIMIR SACA LA HOJA DE LA SUCURSAL; ESTO ENTREGA EL ARCHIVO DEL
         * CLIENTE. Son dos cosas distintas y por eso son dos botones. La huella
         * del PDF se guarda fuera del documento: un archivo no puede contener
         * su propio hash. Va FUERA de la barra pegada de abajo: con el selector
         * de documento (2026-10-14) la barra crecía a casi toda la pantalla y
         * tapaba el paquete de Diseño. */}
        {entradaDelPdf && (
          <div className="comprobante-tela__documentos">
            <DescargaPdf
              entrada={entradaDelPdf}
              onGenerado={(pdf) =>
                setPdfGenerado({
                  sha256: pdf.sha256Pdf,
                  bytes: pdf.bytes,
                  en: new Date().toISOString(),
                })
              }
            />
          </div>
        )}

        <div className="comprobante-tela__acciones">
          <div className="entra-escena flex flex-wrap gap-2" style={{ ["--i" as string]: "3" }}>
            <button
              type="button"
              onClick={() => window.print()}
              className="touch press inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
            >
              <Printer className="size-4" />
              Imprimir
            </button>
            {e.correo && (
              <button
                type="button"
                className="touch press inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
              >
                <Mail className="size-4" />
                Enviar
              </button>
            )}
            <button type="button" onClick={onSiguienteCliente} className="tela-boton-hilo w-full">
              <Home className="size-5" />
              Siguiente cliente
            </button>
          </div>

          <p
            className="entra-escena mt-2 text-[11px] leading-snug text-warning-foreground"
            style={{ ["--i" as string]: "4" }}
          >
            {levantado?.almacen.durable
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
