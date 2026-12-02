import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Download,
  ExternalLink,
  FileText,
  History,
  Minus,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { bridge, useHistorialDelCliente, usePedidosDelCliente } from "@/lib/erp/bridge-cliente";
import type { CompraAnterior, PedidoDelErp, PedidoEnLista } from "@/lib/erp/contrato-bridge";
import { usePedido } from "@/lib/pedido-erp";
import { fotoDe } from "@/lib/fotos";
import { formatoMXN } from "@/lib/precios";
import { urlArteLogo } from "@/lib/logos-norte-url";
import { abrirEnPestanaNueva, descargarArchivo } from "@/lib/descargar-archivo";
import type { HojaDelPedidoRpt } from "@/lib/erp/hoja-rpt";
import { urlImagenDePosicionDelNt, urlImagenDelNt } from "@/lib/erp/imagen-del-nt";
import type { ImagenesDeLaHoja } from "@/lib/pdf/hoja-de-pedido-erp";
import {
  agruparPorAnio,
  fechaCorta,
  filtrarHistorial,
  llaveDe,
  resumirPedido,
  tonoDeEstatus,
} from "@/lib/historial-de-pedidos";
import { folioVisible } from "@/lib/repetir-ultimo-pedido";
import { CargandoEnLinea } from "../estados/Cargando";
import { AvisoDeFalla, BotonDeCompra, useRepetirCompra } from "./ComprasAnteriores";
import "./historial-de-pedidos.css";

/* HISTORIAL DE PEDIDOS (Diego, 2026-11-24).
 *
 * «Quita las cajas de último pedido / últimos pedidos del catálogo; botón
 * flotante a la derecha, azul oscuro, HISTORIAL DE PEDIDOS, que despliega la
 * lista TOTAL del cliente; dentro, VER HOJA DE PEDIDO.»
 *  · La lista total (Spu_Pedidos_Lkp, ligera) se pide al identificar al
 *    cliente: `RepetirUltimoPedido` del paso 1 la precarga y aquí sale de la
 *    misma llave. Los 5 más recientes traen además estatus, piezas y modelos
 *    (`pedidosDelCliente`).
 *  · El detalle (spu_Pedidos_Sel) se lee al abrir un pedido; la hoja PDF es la
 *    plantilla oficial RptPedido del NT reproducida (`hoja-de-pedido-erp.ts`).
 *  · «Comprar otra vez» es el mismo `useRepetirCompra` de siempre. */

type Detalle =
  | { estado: "cargando" }
  | { estado: "listo"; p: PedidoDelErp }
  | { estado: "falla"; texto: string };

const leerDetalle = async (p: PedidoEnLista): Promise<Detalle> => {
  try {
    const d = await bridge.pedido(p.serie, p.folio);
    if (!d) return { estado: "falla", texto: "El ERP no contestó." };
    if (!d.datos) return { estado: "falla", texto: "El ERP ya no tiene este pedido." };
    return { estado: "listo", p: d.datos };
  } catch {
    return { estado: "falla", texto: "No pude leer el pedido del ERP." };
  }
};

export function HistorialDePedidos() {
  const { encabezado } = usePedido();
  const clave = encabezado.registrado ? encabezado.clienteClave.trim() : "";
  const consultar = clave && bridge.activo ? clave : null;
  const { r, cargando, reintentar } = useHistorialDelCliente(consultar);
  const recientes = usePedidosDelCliente(consultar, 5);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [abierto]);

  if (!consultar) return null;
  const total = r?.datos.length;
  return (
    <>
      <button
        type="button"
        className="historial-boton press"
        onClick={() => setAbierto(true)}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        data-testid="historial-abrir"
        aria-label="Historial de pedidos"
        title="Historial de pedidos"
      >
        <History className="size-5" aria-hidden />
        {/* Pestaña angosta en la orilla (2026-11-30): con el catálogo de tienda
         * el botón ancho tapaba la tarjeta de la última columna. */}
        <span className="sr-only">Historial de pedidos</span>
        {total != null && <span className="historial-boton__cuenta">{total}</span>}
      </button>
      <div
        className={`historial-velo ${abierto ? "is-abierto" : ""}`}
        onClick={() => setAbierto(false)}
        aria-hidden
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Historial de pedidos"
        className={`historial-panel vidrio-menu ${abierto ? "is-abierto" : ""}`}
        data-testid="historial-panel"
        inert={!abierto}
      >
        {abierto && (
          <PanelDelHistorial
            nombre={encabezado.cliente.trim()}
            clave={clave}
            lista={r?.datos ?? null}
            simulado={r?.origen === "simulado"}
            cargando={cargando}
            reintentar={reintentar}
            recientes={recientes.r?.datos ?? []}
            cerrar={() => setAbierto(false)}
          />
        )}
      </aside>
    </>
  );
}

function PanelDelHistorial({
  nombre,
  clave,
  lista,
  simulado,
  cargando,
  reintentar,
  recientes,
  cerrar,
}: {
  nombre: string;
  clave: string;
  lista: PedidoEnLista[] | null;
  simulado: boolean;
  cargando: boolean;
  reintentar: () => void;
  recientes: CompraAnterior[];
  cerrar: () => void;
}) {
  const [q, setQ] = useState("");
  const [abierto, setAbierto] = useState<string | null>(null);
  const [detalles, setDetalles] = useState<Record<string, Detalle>>({});
  const [hoja, setHoja] = useState<{ folio: string; p: PedidoDelErp } | null>(null);
  const repetir = useRepetirCompra();
  /* Copiada la compra, el panel se cierra solo (un toque menos): se deja ver
   *  «Ya copiada» un instante y la colaboradora queda en el catálogo. */
  const copiada = repetir.copiadaLlave;
  const cerrarRef = useRef(cerrar);
  cerrarRef.current = cerrar;
  const copiadaAlAbrir = useRef(copiada);
  useEffect(() => {
    if (!copiada || copiada === copiadaAlAbrir.current) return;
    const t = setTimeout(() => cerrarRef.current(), 900);
    return () => clearTimeout(t);
  }, [copiada]);
  const porLlave = useMemo(() => new Map(recientes.map((c) => [llaveDe(c), c])), [recientes]);
  const grupos = useMemo(() => agruparPorAnio(filtrarHistorial(lista ?? [], q)), [lista, q]);

  const alternar = (p: PedidoEnLista) => {
    const k = llaveDe(p);
    setAbierto((a) => (a === k ? null : k));
    const d = detalles[k];
    if (!d || d.estado === "falla") {
      setDetalles((x) => ({ ...x, [k]: { estado: "cargando" } }));
      void leerDetalle(p).then((r) => setDetalles((x) => ({ ...x, [k]: r })));
    }
  };

  return (
    <div className="historial-contenido">
      <header className="historial-cabeza">
        <div className="min-w-0">
          <h2 className="historial-titulo">Historial de pedidos</h2>
          <p className="historial-sub">
            {nombre || "Cliente"} · {clave}
            {lista && ` · ${lista.length} ${lista.length === 1 ? "pedido" : "pedidos"}`}
          </p>
        </div>
        <button
          type="button"
          className="historial-cerrar press"
          onClick={cerrar}
          aria-label="Cerrar historial"
          data-testid="historial-cerrar"
        >
          <X className="size-5" aria-hidden />
        </button>
      </header>
      {lista && lista.length > 6 && (
        <label className="historial-buscar">
          <Search className="size-4 shrink-0" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar folio, sucursal, año o mes"
            data-testid="historial-buscar"
          />
        </label>
      )}
      {simulado && <p className="historial-nota">Datos de ejemplo (ERP simulado).</p>}
      <AvisoDeFalla repetir={repetir} />
      <div className="historial-lista">
        {cargando && !lista && <CargandoEnLinea texto="Leyendo los pedidos del cliente…" />}
        {!cargando && !lista && (
          <div className="historial-vacio" role="alert">
            <p>No pude leer los pedidos: el ERP no contestó.</p>
            <button type="button" className="historial-accion press" onClick={reintentar}>
              <RotateCcw className="size-4" aria-hidden /> Reintentar
            </button>
          </div>
        )}
        {lista && lista.length === 0 && (
          <p className="historial-vacio">Este cliente no tiene pedidos en el ERP.</p>
        )}
        {lista && lista.length > 0 && grupos.length === 0 && (
          <p className="historial-vacio">Ningún pedido coincide con «{q}».</p>
        )}
        {grupos.map((g) => (
          <section key={g.anio} aria-label={`Pedidos de ${g.anio}`}>
            <h3 className="historial-anio">
              {g.anio} <span>· {g.pedidos.length}</span>
            </h3>
            <ul className="historial-ul">
              {g.pedidos.map((p) => {
                const k = llaveDe(p);
                return (
                  <FilaDelPedido
                    key={k}
                    p={p}
                    reciente={porLlave.get(k)}
                    abierto={abierto === k}
                    detalle={detalles[k]}
                    alternar={() => alternar(p)}
                    verHoja={(d) => setHoja({ folio: folioVisible(p), p: d })}
                    repetir={repetir}
                  />
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      {repetir.modal}
      {hoja && (
        <VisorDeHoja
          folio={hoja.folio}
          pedido={hoja.p}
          cliente={{ clave, nombre }}
          cerrar={() => setHoja(null)}
        />
      )}
    </div>
  );
}

function Estatus({ texto }: { texto: string }) {
  if (!texto) return null;
  return (
    <span className={`historial-estatus historial-estatus--${tonoDeEstatus(texto)}`}>{texto}</span>
  );
}

/** LA MINIATURA DEL LOGOTIPO (Diego, 2026-11-25: «no se ven, se ven vacíos
 *  todos»). El PNG publicado sólo existe para ~5 000 logotipos de NORTE; antes,
 *  al fallar, el componente se desmontaba y el respaldo global al NT
 *  (`imagen-del-nt.ts`) ya no tenía <img> que cambiar. Ahora prueba en orden
 *  PNG publicado → imagen del NT por el bridge, y sólo se esconde si fallan las dos. */
function LogoMini({ clave }: { clave: string }) {
  const fuentes = useMemo(
    () => [urlArteLogo(clave), urlImagenDelNt(clave)].filter((x): x is string => !!x),
    [clave],
  );
  const [i, setI] = useState(0);
  const [ok, setOk] = useState(false);
  if (!clave || i >= fuentes.length) return null;
  return (
    <img
      key={fuentes[i]}
      src={fuentes[i]}
      alt=""
      data-respaldo-nt="si"
      className="historial-logo-img"
      style={ok ? undefined : { visibility: "hidden" }}
      onLoad={() => setOk(true)}
      onError={() => {
        setOk(false);
        setI((x) => x + 1);
      }}
    />
  );
}

function FilaDelPedido({
  p,
  reciente,
  abierto,
  detalle,
  alternar,
  verHoja,
  repetir,
}: {
  p: PedidoEnLista;
  reciente: CompraAnterior | undefined;
  abierto: boolean;
  detalle: Detalle | undefined;
  alternar: () => void;
  verHoja: (d: PedidoDelErp) => void;
  repetir: ReturnType<typeof useRepetirCompra>;
}) {
  const listo = detalle?.estado === "listo" ? detalle.p : null;
  const res = listo ? resumirPedido(listo) : null;
  const estatus = listo?.estatus || reciente?.estatus || "";
  const piezas = res?.piezas ?? reciente?.piezas;
  const modelos = reciente?.modelos ?? listo?.partidas.map((x) => x.clave) ?? [];
  return (
    <li className={`historial-fila ${abierto ? "is-abierta" : ""}`} data-testid="historial-pedido">
      <button
        type="button"
        className="historial-fila__cabeza"
        onClick={alternar}
        aria-expanded={abierto}
      >
        <span className="historial-fila__folio">{folioVisible(p)}</span>
        <span className="historial-fila__fecha">{fechaCorta(p.fecha)}</span>
        <span className="historial-fila__total">{formatoMXN(p.total)}</span>
        <span className="historial-fila__meta">
          Sucursal {p.sucursal}
          {piezas != null && ` · ${piezas} ${piezas === 1 ? "pieza" : "piezas"}`}
        </span>
        <span className="historial-fila__der">
          <Estatus texto={estatus} />
          <ChevronDown className="historial-fila__flecha size-5" aria-hidden />
        </span>
      </button>
      {abierto && (
        <div className="historial-fila__cuerpo">
          {detalle?.estado === "cargando" && <CargandoEnLinea texto="Leyendo el pedido…" />}
          {detalle?.estado === "falla" && (
            <p className="historial-nota" role="alert">
              {detalle.texto}{" "}
              <button type="button" className="underline" onClick={alternar}>
                Cerrar
              </button>
            </p>
          )}
          {listo && res && (
            <>
              {modelos.length > 0 && (
                <div className="historial-modelos">
                  {[...new Set(modelos)].slice(0, 6).map((m) => {
                    const foto = fotoDe(m);
                    return foto ? (
                      <img key={m} src={foto.mini} alt="" className="historial-modelo" />
                    ) : (
                      <span key={m} className="historial-modelo historial-modelo--sin">
                        sin foto
                      </span>
                    );
                  })}
                </div>
              )}
              <dl className="historial-datos">
                <div>
                  <dt>Prendas</dt>
                  <dd>
                    {res.prendas} {res.prendas === 1 ? "partida" : "partidas"} · {res.piezas} pz
                  </dd>
                </div>
                <div>
                  <dt>Super Fast</dt>
                  <dd>{res.fast == null ? "Sin dato" : res.fast ? "Sí" : "No"}</dd>
                </div>
                {res.servicios.length > 0 && (
                  <div>
                    <dt>Servicios</dt>
                    <dd>
                      {res.servicios.map((s) => `${s.descripcion} ×${s.cantidad}`).join(", ")}
                    </dd>
                  </div>
                )}
                {res.textos.length > 0 && (
                  <div>
                    <dt>Textos</dt>
                    <dd>{res.textos.length} distintos</dd>
                  </div>
                )}
              </dl>
              {res.logos.length > 0 ? (
                <ul className="historial-logos">
                  {res.logos.map((l) => (
                    <li key={l.logo || l.descripcion}>
                      <span className="historial-logo">
                        <LogoMini clave={l.logo} />
                      </span>
                      <span className="min-w-0">
                        <b>{l.logo}</b> {l.descripcion}
                        <small>{l.posiciones.join(" · ") || "Posición sin dato"}</small>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="historial-nota">Sin logotipos.</p>
              )}
              <div className="historial-acciones">
                <button
                  type="button"
                  className="historial-accion historial-accion--fuerte press"
                  onClick={() => verHoja(listo)}
                  data-testid="historial-ver-hoja"
                >
                  <FileText className="size-4" aria-hidden /> Ver hoja de pedido
                </button>
                {res.prendas > 0 && (
                  <BotonDeCompra
                    compra={p}
                    repetir={repetir}
                    texto="Comprar otra vez"
                    testId="historial-comprar-otra-vez"
                  />
                )}
              </div>
            </>
          )}
        </div>
      )}
    </li>
  );
}

/** Baja el PNG publicado de cada logotipo; `null` = no está (o el blob no
 *  deja leerlo): la hoja lo declara. */
async function imagenesDeLogos(p: PedidoDelErp): Promise<Map<string, Uint8Array | null>> {
  const claves = [
    ...new Set(p.partidas.flatMap((x) => x.logos.map((l) => l.logo)).filter(Boolean)),
  ];
  return new Map(
    await Promise.all(
      claves.map(async (c) => {
        try {
          const r = await fetch(urlArteLogo(c));
          return [c, r.ok ? new Uint8Array(await r.arrayBuffer()) : null] as const;
        } catch {
          return [c, null] as const;
        }
      }),
    ),
  );
}

async function bytesDe(url: string | null): Promise<Uint8Array | null> {
  if (!url) return null;
  try {
    const r = await fetch(url);
    return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

/** Las imágenes que RptPedido pinta, del mismo servidor del NT por el bridge:
 *  logotipo `<sucursal>/<clave>.jpg`, posición o cinta, y el logotipo de la
 *  empresa. `null` = no está: la hoja lo declara o lo deja vacío como el NT. */
async function imagenesDeLaHojaRpt(h: HojaDelPedidoRpt): Promise<ImagenesDeLaHoja> {
  const detalle = h.personalizaciones.flatMap((p) => p.detalle);
  const logos = [...new Set(detalle.filter((d) => d.esLogo && d.logo).map((d) => d.logo))];
  const pos = [
    ...new Set(
      detalle
        .filter((d) => d.posicion)
        .map((d) => `${d.esLogo ? "posicion" : "cinta"}:${d.posicion}`),
    ),
  ];
  const [l, p, empresa] = await Promise.all([
    Promise.all(logos.map(async (c) => [c, await bytesDe(urlImagenDelNt(c, h.sucursal))] as const)),
    Promise.all(
      pos.map(async (k) => {
        const [tipo, clave] = k.split(":") as ["posicion" | "cinta", string];
        return [k, await bytesDe(urlImagenDePosicionDelNt(tipo, clave))] as const;
      }),
    ),
    bytesDe("/logo-unitam.png"),
  ]);
  return { logos: new Map(l), posiciones: new Map(p), empresa };
}

function VisorDeHoja({
  folio,
  pedido,
  cliente,
  cerrar,
}: {
  folio: string;
  pedido: PedidoDelErp;
  cliente: { clave: string; nombre: string };
  cerrar: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [bytesPdf, setBytesPdf] = useState<Uint8Array | null>(null);
  const [falla, setFalla] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const urlRef = useRef<string | null>(null);
  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        /* 2026-11-25 · La hoja de «Vista previa» del NT (spu_Pedidos_Rpt en
         * solo lectura). Si el bridge no la da (sin modo directo, versión vieja
         * o caído), la de antes, armada con el detalle. */
        const rpt = await bridge.hojaDelPedido(pedido.serie, pedido.folio).catch(() => null);
        const mod = await import("@/lib/pdf/hoja-de-pedido-erp");
        const bytes = rpt?.datos
          ? await mod.generarHojaDelPedidoRpt(rpt.datos, await imagenesDeLaHojaRpt(rpt.datos))
          : await mod.generarHojaDePedidoErp(pedido, cliente, await imagenesDeLogos(pedido));
        if (!vivo) return;
        const u = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
        urlRef.current = u;
        setUrl(u);
        setBytesPdf(bytes);
      } catch {
        if (vivo) setFalla("Sin hoja disponible: no se pudo armar el PDF con los datos del ERP.");
      }
    })();
    return () => {
      vivo = false;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, [pedido, cliente.clave, cliente.nombre]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      className="historial-visor"
      role="dialog"
      aria-modal="true"
      aria-label={`Hoja del pedido ${folio}`}
    >
      <div className="historial-visor__barra">
        <b>Hoja del pedido {folio}</b>
        <span className="historial-visor__acciones">
          {url && (
            <>
              <span className="historial-visor__zoom" role="group" aria-label="Acercamiento">
                <button
                  type="button"
                  className="historial-accion press"
                  onClick={() => setZoom((z) => Math.max(ZOOM_MIN, z - ZOOM_PASO))}
                  disabled={zoom <= ZOOM_MIN}
                  aria-label="Alejar"
                  data-testid="historial-hoja-alejar"
                >
                  <Minus className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className="historial-visor__zoom-valor press"
                  onClick={() => setZoom(1)}
                  aria-label="Ajustar al ancho"
                  title="Ajustar al ancho"
                >
                  {Math.round(zoom * 100)} %
                </button>
                <button
                  type="button"
                  className="historial-accion press"
                  onClick={() => setZoom((z) => Math.min(ZOOM_MAX, z + ZOOM_PASO))}
                  disabled={zoom >= ZOOM_MAX}
                  aria-label="Acercar"
                  data-testid="historial-hoja-acercar"
                >
                  <Plus className="size-4" aria-hidden />
                </button>
              </span>
              {/* v50 · Ninguno de los dos navega ESTA pestaña: en iPad
               * un ancla con descarga abría el PDF encima de la app y se perdía el
               * pedido (Diego, 2026-12-02). */}
              <button
                type="button"
                className="historial-accion press"
                data-testid="historial-hoja-abrir"
                onClick={() => {
                  if (bytesPdf)
                    abrirEnPestanaNueva(
                      new Blob([bytesPdf as BlobPart], { type: "application/pdf" }),
                    );
                }}
              >
                <ExternalLink className="size-4" aria-hidden /> Abrir
              </button>
              <button
                type="button"
                className="historial-accion press"
                data-testid="historial-hoja-descargar"
                onClick={() => {
                  if (bytesPdf)
                    descargarArchivo(
                      new Blob([bytesPdf as BlobPart], { type: "application/pdf" }),
                      `pedido-${folio}.pdf`,
                    );
                }}
              >
                <Download className="size-4" aria-hidden /> Descargar
              </button>
            </>
          )}
          <button
            type="button"
            className="historial-cerrar press"
            onClick={cerrar}
            aria-label="Cerrar la hoja"
            data-testid="historial-hoja-cerrar"
          >
            <X className="size-5" aria-hidden />
          </button>
        </span>
      </div>
      {falla && <p className="historial-vacio">{falla}</p>}
      {!url && !falla && <CargandoEnLinea texto="Armando la hoja del pedido…" />}
      {bytesPdf && <HojaEnLienzos bytes={bytesPdf} folio={folio} zoom={zoom} />}
    </div>
  );
}

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3;
const ZOOM_PASO = 0.25;

type PdfDoc = import("pdfjs-dist").PDFDocumentProxy;

/* 2026-11-25 (noche) · La hoja se pinta aquí mismo, página por página en
 * lienzos con pdf.js (ya dependencia: `entrada-de-imagen.ts`). El visor de PDF
 * nativo (iframe con blob) no se pinta en el Chrome de mostrador ni en iPad y
 * obligaba a descargar la hoja para verla. Zoom 1 = ancho del panel; nítida
 * con devicePixelRatio. */
function HojaEnLienzos({ bytes, folio, zoom }: { bytes: Uint8Array; folio: string; zoom: number }) {
  const marcoRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [falla, setFalla] = useState<string | null>(null);
  const [ancho, setAncho] = useState(0);

  useEffect(() => {
    let vivo = true;
    let destruir: (() => Promise<void>) | null = null;
    void (async () => {
      try {
        const [pdfjs, { default: urlDelWorker }] = await Promise.all([
          import("pdfjs-dist"),
          import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
        ]);
        pdfjs.GlobalWorkerOptions.workerSrc = urlDelWorker;
        /* Copia: pdf.js se queda con el búfer que recibe. */
        const tarea = pdfjs.getDocument({ data: bytes.slice() });
        destruir = () => tarea.destroy();
        if (!vivo) return void tarea.destroy();
        const d = await tarea.promise;
        if (vivo) setDoc(d);
      } catch {
        if (vivo)
          setFalla("No se pudo mostrar la hoja aquí. Usa «Abrir» o «Descargar» para verla.");
      }
    })();
    return () => {
      vivo = false;
      void destruir?.();
    };
  }, [bytes]);

  useEffect(() => {
    const el = marcoRef.current;
    if (!el) return;
    /* SIN PARPADEO (Diego, 2026-11-25: «parpadea demasiado»): al aparecer la
     * barra de desplazamiento el ancho baja unos px, se volvía a dibujar, la
     * barra cambiaba y así en ciclo. Sólo un cambio real (> 24 px) redibuja. */
    const medir = () => {
      const nuevo = Math.floor(el.clientWidth);
      setAncho((a) => (Math.abs(nuevo - a) > 24 ? nuevo : a));
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const total = doc?.numPages ?? 0;
  return (
    <div
      ref={marcoRef}
      className="historial-visor__pdf"
      data-testid="historial-hoja-pdf"
      data-paginas={total || undefined}
    >
      {falla && <p className="historial-vacio">{falla}</p>}
      {!doc && !falla && <CargandoEnLinea texto="Dibujando la hoja…" />}
      {doc &&
        ancho > 0 &&
        Array.from({ length: total }, (_, i) => (
          <PaginaEnLienzo
            key={i + 1}
            doc={doc}
            numero={i + 1}
            total={total}
            ancho={ancho}
            zoom={zoom}
          />
        ))}
    </div>
  );
}

function PaginaEnLienzo({
  doc,
  numero,
  total,
  ancho,
  zoom,
}: {
  doc: PdfDoc;
  numero: number;
  total: number;
  ancho: number;
  zoom: number;
}) {
  const lienzoRef = useRef<HTMLCanvasElement>(null);
  const [falla, setFalla] = useState(false);
  const [lista, setLista] = useState(false);
  useEffect(() => {
    let vivo = true;
    let cancelar: (() => void) | null = null;
    void (async () => {
      try {
        const pagina = await doc.getPage(numero);
        const lienzo = lienzoRef.current;
        if (!vivo || !lienzo) return;
        /* Ancho útil: el panel menos el relleno del marco (1 rem por lado). */
        const util = Math.max(240, ancho - 32);
        const base = pagina.getViewport({ scale: 1 });
        const vista = pagina.getViewport({ scale: (util / base.width) * zoom });
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        /* Se dibuja en un lienzo aparte y se copia al final: el visible no se
         * queda en blanco mientras se vuelve a dibujar al cambiar el zoom. */
        const tmp = document.createElement("canvas");
        tmp.width = Math.round(vista.width * dpr);
        tmp.height = Math.round(vista.height * dpr);
        const ctx = tmp.getContext("2d");
        if (!ctx) throw new Error("sin lienzo");
        const render = pagina.render({
          canvas: tmp,
          canvasContext: ctx,
          viewport: vista,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        cancelar = () => render.cancel();
        await render.promise;
        if (!vivo) return;
        lienzo.width = tmp.width;
        lienzo.height = tmp.height;
        lienzo.style.width = `${Math.round(vista.width)}px`;
        lienzo.style.height = `${Math.round(vista.height)}px`;
        lienzo.getContext("2d")?.drawImage(tmp, 0, 0);
        setLista(true);
        setFalla(false);
      } catch (e) {
        if (vivo && (e as { name?: string } | null)?.name !== "RenderingCancelledException")
          setFalla(true);
      }
    })();
    return () => {
      vivo = false;
      cancelar?.();
    };
  }, [doc, numero, ancho, zoom]);
  return (
    <figure className="historial-visor__pagina">
      <canvas
        ref={lienzoRef}
        role="img"
        aria-label={`Página ${numero} de ${total}`}
        data-testid="historial-hoja-pagina"
        data-lista={lista || undefined}
      />
      {falla && (
        <figcaption className="historial-vacio">
          No se pudo dibujar la página {numero}. Usa «Abrir» o «Descargar».
        </figcaption>
      )}
    </figure>
  );
}
