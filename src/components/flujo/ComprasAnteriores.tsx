import { useRef, useState, type ReactNode } from "react";
import { RotateCcw, X } from "lucide-react";
import {
  bridge,
  useComprasDelCliente,
  useHistorialDelCliente,
  usePedidosDelCliente,
} from "@/lib/erp/bridge-cliente";
import {
  comprarOtraVez,
  modelosFueraDelCatalogo,
  observacionesAlCopiar,
  type AvisoDeCopia,
  type PartidaNueva,
} from "@/lib/comprar-otra-vez";
import type { ArticuloDelErp, CompraAnterior } from "@/lib/erp/contrato-bridge";
import { usePedido } from "@/lib/pedido-erp";
import { formatoMXN } from "@/lib/precios";
import {
  folioVisible,
  loQueSePierde,
  mensajeDeFalla,
  resumenDeCopia,
  textoDeFranja,
  textoDeLoQueEntra,
  ultimaCompraVigente,
} from "@/lib/repetir-ultimo-pedido";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { CargandoEnLinea } from "../estados/Cargando";

/* HISTORIAL DE COMPRAS + «REPETIR ÚLTIMO PEDIDO» (Diego, 2026-10-06 y
 * 2026-11-12).
 *
 * Sólo con cliente registrado y bridge activo. Las compras salen del ERP
 * (Spu_Pedidos_Lkp + spu_Pedidos_Sel). Arriba, el botón principal repite la
 * compra más reciente que no esté cancelada; debajo siguen las demás. La
 * copia fiel la hace `comprar-otra-vez.ts` (precios de hoy, nombres por
 * pieza, manga corta, medida del logotipo fija): aquí sólo el acceso.
 *  · Un toque lee la compra y pregunta antes de tocar el carrito: cuántas
 *    prendas entran, cuáles no y por qué; con carrito lleno, «Agregar a lo que
 *    hay» o «Reemplazar» (dice qué se pierde). «Cancelar» tiene el foco.
 *  · Doble toque no duplica (hallazgo 56): el botón se apaga mientras lee, y
 *    el folio copiado queda «Ya copiada · Deshacer» en este pedido.
 *  · Los avisos viven en el pedido (`copiaDeCompra`), no aquí: la franja
 *    (`FranjaDeCopia`) sigue al abrir una prenda o cambiar de paso (hallazgo 68).
 *  · ERP caído o 404: mensaje claro y «Reintentar» (hallazgo 93).
 * Los bordados entran SIN generar: el cliente vuelve a generar y a firmar
 * (los 6 toques intocables). Sin ERP el bloque no aparece. */

const fecha = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/* «Logotipos que ha usado» ya no vive aquí: Diego, 2026-10-19, «no lo
 * muestres en el catálogo, muéstralo en la sección de logotipos». Está en
 * 4.1 (`DeDondeSale.tsx`), plegado bajo el último que usó. */

/** Basta folio y serie: el historial total trae renglones ligeros. */
type CompraACopiar = Pick<CompraAnterior, "serie" | "folio">;

type Propuesta = {
  compra: CompraACopiar;
  partidas: PartidaNueva[];
  avisos: AvisoDeCopia[];
  /** Las observaciones de la compra (`pvpedobserv`), si las trae. */
  observaciones?: string;
};
type Falla = { compra: CompraACopiar; texto: string; avisos?: AvisoDeCopia[] };

/** Leer una compra, preguntar y copiarla. Lo comparten la tarjeta del
 *  cliente (paso 1) y el catálogo (paso 2). */
export function useRepetirCompra() {
  const {
    encabezado,
    partidas,
    agregarPartidas,
    copiaDeCompra,
    registrarCopia,
    observaciones,
    setObservaciones,
  } = usePedido();
  const [leyendo, setLeyendo] = useState<string | null>(null);
  /* El estado tarda un render: el ref corta el segundo toque en el mismo. */
  const enVuelo = useRef(false);
  const [propuesta, setPropuesta] = useState<Propuesta | null>(null);
  const [falla, setFalla] = useState<Falla | null>(null);

  const iniciar = async (c: CompraACopiar) => {
    if (enVuelo.current) return;
    enVuelo.current = true;
    const id = `${c.serie}${c.folio}`;
    setLeyendo(id);
    setFalla(null);
    try {
      const d = await bridge.pedido(c.serie, c.folio);
      if (!d) {
        setFalla({ compra: c, texto: mensajeDeFalla("sin-respuesta") });
        return;
      }
      if (!d.datos) {
        setFalla({ compra: c, texto: mensajeDeFalla("no-existe") });
        return;
      }
      /* Modelos fuera del catálogo de la plataforma: el ERP dice si siguen
       * vigentes y cuánta existencia hay (fresco: el tope de un descontinuado
       * no se toma de una copia vieja). */
      const articulos = new Map<string, ArticuloDelErp | null>(
        await Promise.all(
          modelosFueraDelCatalogo(d.datos).map(
            async (m) =>
              [m, (await bridge.articulo(m, true).catch(() => null))?.datos ?? null] as const,
          ),
        ),
      );
      const r = comprarOtraVez(d.datos, encabezado.lista, articulos);
      if (r.partidas.length === 0) {
        setFalla({
          compra: c,
          texto: `Ninguna prenda de ${folioVisible(c)} se puede copiar. Captúrala a mano.`,
          avisos: r.avisos,
        });
        return;
      }
      setPropuesta({ compra: c, ...r });
    } catch {
      setFalla({ compra: c, texto: mensajeDeFalla("error") });
    } finally {
      enVuelo.current = false;
      setLeyendo(null);
    }
  };

  const copiar = (reemplazar: boolean) => {
    if (!propuesta) return;
    const { compra, partidas: nuevas, avisos } = propuesta;
    const folio = folioVisible(compra);
    const antes = reemplazar ? partidas : null;
    const ids = agregarPartidas(nuevas, `Repetir ${folio}`, { reemplazar });
    /* NV-4 · Las observaciones de la compra pasan al pedido de hoy (se ven y
     * se editan en el cierre); «Deshacer» devuelve las que había. */
    const puestas = propuesta.observaciones
      ? observacionesAlCopiar(observaciones, propuesta.observaciones)
      : observaciones;
    if (puestas !== observaciones) setObservaciones(puestas);
    registrarCopia({
      folio,
      llave: `${compra.serie}${compra.folio}`,
      ids,
      antes,
      avisos,
      ...(puestas !== observaciones ? { observaciones: { antes: observaciones, puestas } } : {}),
    });
    setPropuesta(null);
  };

  let modal: ReactNode = null;
  if (propuesta) {
    const { compra, partidas: nuevas, avisos } = propuesta;
    const res = resumenDeCopia(nuevas.length, avisos);
    const piezas = loQueSePierde(nuevas).piezas;
    const hoy = loQueSePierde(partidas);
    const lleno = hoy.prendas > 0;
    modal = (
      <ConfirmarAccion
        titulo={`¿Copiar ${plural(res.entran, "prenda", "prendas")} de ${folioVisible(compra)}?`}
        testId="repetir-confirmar"
        seguro="Cancelar"
        seguroTestId="repetir-cancelar"
        destruir={lleno ? "Reemplazar" : `Copiar ${plural(res.entran, "prenda", "prendas")}`}
        destruye={lleno}
        destruirTestId={lleno ? "repetir-reemplazar" : "repetir-copiar"}
        {...(lleno
          ? {
              alterna: {
                texto: "Agregar a lo que hay",
                onClick: () => copiar(false),
                testId: "repetir-agregar",
              },
            }
          : {})}
        onCancelar={() => setPropuesta(null)}
        onConfirmar={() => copiar(lleno)}
        detalle={
          <>
            <p data-testid="repetir-entran">
              {textoDeLoQueEntra(res.entran, piezas)} con precios de hoy. Los bordados hay que
              volver a generarlos y firmarlos.
            </p>
            <ListaDeAvisos titulo="No entran:" lista={res.noEntran} />
            {res.revisar.length > 0 && (
              <p className="mt-2">
                Después de copiar, revisa {plural(res.revisar.length, "cosa", "cosas")} (te quedan
                anotadas arriba).
              </p>
            )}
            {lleno && (
              <p className="mt-2 font-semibold text-[var(--tela-tinta)]">
                «Reemplazar» quita {plural(hoy.prendas, "la prenda", "las prendas")} que ya hay en
                el pedido ({plural(hoy.piezas, "pieza", "piezas")}).
              </p>
            )}
          </>
        }
      />
    );
  }

  return {
    iniciar,
    leyendo,
    falla,
    cerrarFalla: () => setFalla(null),
    modal,
    copiadaLlave: copiaDeCompra?.llave ?? null,
  };
}

function ListaDeAvisos({ titulo, lista }: { titulo: string; lista: readonly AvisoDeCopia[] }) {
  if (lista.length === 0) return null;
  return (
    <div className="mt-2">
      <p className="font-semibold text-[var(--tela-tinta)]">{titulo}</p>
      <ul className="list-disc pl-5">
        {lista.map((a, i) => (
          <li key={i} className="whitespace-pre-line">
            {a.renglon ? `${a.renglon}: ${a.motivo}` : a.motivo}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** El botón de una compra: «Repetir…», «Revisando…» o «Ya copiada · Deshacer». */
export function BotonDeCompra({
  compra,
  repetir,
  texto,
  testId,
}: {
  compra: CompraACopiar;
  repetir: ReturnType<typeof useRepetirCompra>;
  texto: string;
  testId: string;
}) {
  const { deshacerCopia } = usePedido();
  const id = `${compra.serie}${compra.folio}`;
  if (repetir.copiadaLlave === id)
    return (
      <div className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-[var(--tela-borde)] px-3 text-sm">
        <span className="font-semibold text-[var(--tela-exito)]">Ya copiada</span>
        <button
          type="button"
          className="press min-h-11 px-2 font-semibold text-[var(--tela-navy)] underline"
          onClick={deshacerCopia}
          data-testid={`${testId}-deshacer`}
        >
          Deshacer
        </button>
      </div>
    );
  return (
    <button
      type="button"
      className="press min-h-11 rounded-xl bg-[var(--tela-navy)] px-3 text-sm font-semibold text-white disabled:opacity-60"
      disabled={repetir.leyendo !== null}
      aria-busy={repetir.leyendo === id}
      onClick={() => void repetir.iniciar(compra)}
      data-testid={testId}
    >
      {repetir.leyendo === id ? "Revisando la compra…" : texto}
    </button>
  );
}

export function AvisoDeFalla({ repetir }: { repetir: ReturnType<typeof useRepetirCompra> }) {
  const f = repetir.falla;
  if (!f) return null;
  return (
    <div
      role="alert"
      className="mt-2 rounded-xl border border-[var(--tela-aviso)] bg-[var(--tela-papel)] p-3 text-sm text-[var(--tela-tinta)]"
      data-testid="repetir-falla"
    >
      <p>{f.texto}</p>
      {f.avisos && <ListaDeAvisos titulo="Por qué:" lista={f.avisos} />}
      <div className="mt-2 flex gap-3">
        <button
          type="button"
          className="press inline-flex min-h-11 items-center gap-1 rounded-xl bg-[var(--tela-navy)] px-3 font-semibold text-white"
          onClick={() => void repetir.iniciar(f.compra)}
          data-testid="repetir-reintentar"
        >
          <RotateCcw className="size-4" aria-hidden /> Reintentar
        </button>
        <button
          type="button"
          className="press min-h-11 px-2 underline"
          onClick={repetir.cerrarFalla}
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}

function ListaSinConexion({ reintentar }: { reintentar: () => void }) {
  return (
    <div className="mt-3 flex items-center gap-3 text-sm text-[var(--tela-texto-2)]" role="alert">
      <span>No pude leer las compras anteriores: el ERP no contestó.</span>
      <button
        type="button"
        className="press inline-flex min-h-11 items-center gap-1 font-semibold text-[var(--tela-navy)] underline"
        onClick={reintentar}
        data-testid="compras-reintentar"
      >
        <RotateCcw className="size-4" aria-hidden /> Reintentar
      </button>
    </div>
  );
}

/** La tarjeta grande «Repetir último pedido»: folio, fecha, piezas y total. */
function TarjetaUltimo({
  compra,
  repetir,
}: {
  compra: CompraAnterior;
  repetir: ReturnType<typeof useRepetirCompra>;
}) {
  return (
    <div
      className="flex flex-col gap-2 rounded-[var(--tela-radio-l)] border border-[var(--tela-papel-borde)] bg-[var(--tela-papel)] p-4 shadow-[var(--tela-sombra-1)] [@media(max-height:780px)]:gap-1.5 [@media(max-height:780px)]:p-3"
      data-testid="repetir-ultimo"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-[var(--tela-tinta)]">
        <span className="font-semibold">Última compra · {folioVisible(compra)}</span>
        <span className="text-[var(--tela-texto-2)]">{fecha(compra.fecha)}</span>
      </div>
      <div className="flex items-baseline justify-between text-sm text-[var(--tela-tinta)]">
        <span>{plural(compra.piezas, "pieza", "piezas")}</span>
        <span className="font-semibold">{formatoMXN(compra.total)}</span>
      </div>
      <BotonDeCompra
        compra={compra}
        repetir={repetir}
        texto="Repetir último pedido"
        testId="repetir-ultimo-pedido"
      />
    </div>
  );
}

/** Paso 1: el acceso directo bajo la tarjeta del cliente. */
/** v49 (Diego 2026-12-02): la pantalla «¿A nombre de quién?» ya no enseña
 *  compras; sólo deja pedidos en segundo plano el historial y «Lo que suele
 *  comprar» del cliente identificado, para que el catálogo los tenga listos. */
export function PrecargaDelCliente() {
  const { encabezado } = usePedido();
  const clave = encabezado.registrado ? encabezado.clienteClave.trim() : "";
  useHistorialDelCliente(clave && bridge.activo ? clave : null);
  useComprasDelCliente(clave || null);
  return null;
}

export function RepetirUltimoPedido() {
  const { encabezado } = usePedido();
  const clave = encabezado.registrado ? encabezado.clienteClave.trim() : "";
  const { r, cargando, reintentar } = usePedidosDelCliente(clave || null, 5);
  /* Precarga del «Historial de pedidos» del catálogo (2026-11-24): la lista
   * total se pide al identificar al cliente, en segundo plano. */
  useHistorialDelCliente(clave && bridge.activo ? clave : null);
  /* v44 · «Lo que suele comprar» también se pide aquí, en paralelo: al
   * llegar al catálogo ya está en la caché (10 min por cliente). */
  useComprasDelCliente(clave || null);
  const repetir = useRepetirCompra();
  if (!clave || !bridge.activo) return null;
  if (cargando) return <CargandoEnLinea className="mt-3" texto="Buscando su última compra…" />;
  if (!r) return <ListaSinConexion reintentar={reintentar} />;
  const ultima = ultimaCompraVigente(r.datos);
  if (!ultima) return null;
  return (
    <section className="mx-auto mt-3 w-full max-w-xl" aria-label="Repetir último pedido">
      <TarjetaUltimo compra={ultima} repetir={repetir} />
      <AvisoDeFalla repetir={repetir} />
      {repetir.modal}
    </section>
  );
}

/* Paso 2: las cajas «Compras anteriores» se fueron del catálogo (Diego,
 * 2026-11-24): ahora viven en el botón flotante «Historial de pedidos»
 * (`HistorialDePedidos.tsx`), que reutiliza `useRepetirCompra`. */

/** La franja «Copiado de PB123 · N cosas por revisar». Vive en el momento
 *  Armar (no en el catálogo): sigue al abrir una prenda o cambiar de paso, y
 *  sólo se va con la ✕ o con «Deshacer». */
export function FranjaDeCopia() {
  const { copiaDeCompra: c, cerrarAvisosDeCopia, deshacerCopia } = usePedido();
  const [abierta, setAbierta] = useState(false);
  if (!c || c.avisosCerrados) return null;
  const noEntran = c.avisos.filter((a) => a.nivel !== "info");
  const revisar = c.avisos.filter((a) => a.nivel === "info");
  return (
    <div
      role="status"
      data-testid="franja-de-copia"
      className="mx-auto mb-3 w-full rounded-[var(--tela-radio-m)] border border-[var(--tela-papel-borde)] bg-[var(--tela-azure-suave)] px-4 py-2 text-sm text-[var(--tela-tinta)]"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold">{textoDeFranja(c.folio, c.avisos.length)}</span>
        {c.avisos.length > 0 && (
          <button
            type="button"
            className="press min-h-11 px-1 font-semibold text-[var(--tela-navy)] underline"
            aria-expanded={abierta}
            onClick={() => setAbierta((a) => !a)}
            data-testid="franja-ver"
          >
            {abierta ? "Ocultar" : "Ver qué revisar"}
          </button>
        )}
        <button
          type="button"
          className="press min-h-11 px-1 font-semibold text-[var(--tela-navy)] underline"
          onClick={deshacerCopia}
          data-testid="franja-deshacer"
        >
          Deshacer la copia
        </button>
        <button
          type="button"
          className="press ml-auto grid size-11 place-items-center rounded-full"
          aria-label="Cerrar avisos de la copia"
          onClick={cerrarAvisosDeCopia}
          data-testid="franja-cerrar"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      {abierta && (
        <div className="pb-2">
          <ListaDeAvisos titulo="No se pudo copiar:" lista={noEntran} />
          <ListaDeAvisos titulo="Para revisar:" lista={revisar} />
        </div>
      )}
    </div>
  );
}
