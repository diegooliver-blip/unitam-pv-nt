import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, ImageOff, MonitorSmartphone, X } from "lucide-react";
import { useFichaDeRecodificacion, useHilosDeLogotipo } from "@/lib/erp/bridge-cliente";
import { useNivelAtras } from "@/lib/atras";
import {
  acotarZoom,
  datosDeLaVistaPrevia,
  ETIQUETA_UTILIZAR,
  FichaParaLaVistaPrevia,
  hayAnterior,
  haySiguiente,
  HiloDelLogotipo,
  hilosALaVista,
  pasoDelGesto,
  vecinoEnLaLista,
  type LogoEnVistaPrevia,
} from "@/lib/erp/vista-previa-del-logotipo";
import { z } from "zod";
import { fuenteYaResuelta, resolverMiniatura } from "./MiniaturaDeLogo";
import "./vista-previa-del-logotipo.css";

/* VISTA PREVIA DEL LOGOTIPO (comentario 5 de sucursal, 2026-12-21).
 *
 * Tocar un logotipo lo ABRE aquí; elegirlo es el botón «Utilizar este
 * logotipo», que llama a lo mismo de siempre (sigue el aviso de recodificación
 * o de digitalización). No fusiona ni preselecciona nada de la cadena del
 * bordado: es un toque de confirmación dentro de «elegir logo».
 *
 * La imagen es la misma que ya cargó la miniatura del renglón (misma URL, en
 * la caché del navegador), así que abre sin esperar; la anterior y la siguiente
 * se precargan. Lo que el ERP no trae no se enseña. */

export interface PropsDeLaVistaPrevia {
  /** Los resultados entre los que se desliza, en el orden de la lista. */
  lista: readonly LogoEnVistaPrevia[];
  indice: number;
  onIndice: (i: number) => void;
  /** La sucursal que pide (para la ficha del ERP). */
  sucursal: string;
  /** Color CSS de la prenda del pedido; sin prenda no se ofrece verlo sobre ella. */
  colorDePrenda?: string | null | undefined;
  /** Texto del botón principal. Por omisión «Utilizar este logotipo». */
  etiquetaDeAccion?: string | undefined;
  onUtilizar: (logo: LogoEnVistaPrevia) => void;
  onRegresar: () => void;
}

type Punto = { x: number; y: number };

export function VistaPreviaDelLogotipo({
  lista,
  indice,
  onIndice,
  sucursal,
  colorDePrenda = null,
  etiquetaDeAccion = ETIQUETA_UTILIZAR,
  onUtilizar,
  onRegresar,
}: PropsDeLaVistaPrevia) {
  const total = lista.length;
  const i = Math.min(Math.max(0, indice), Math.max(0, total - 1));
  const logo = lista[i];
  const clave = (logo?.clave ?? "").trim().toUpperCase();
  const [paraElCliente, setParaElCliente] = useState(false);
  const [sobrePrenda, setSobrePrenda] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [corrimiento, setCorrimiento] = useState<Punto>({ x: 0, y: 0 });

  /* La imagen: la que ya resolvió la miniatura; si no, se resuelve ahora. */
  const [fuente, setFuente] = useState<string | null | undefined>(() => fuenteYaResuelta(clave));
  useEffect(() => {
    setZoom(1);
    setCorrimiento({ x: 0, y: 0 });
    const ya = fuenteYaResuelta(clave);
    setFuente(ya);
    if (!clave) return;
    let vivo = true;
    if (ya === undefined) void resolverMiniatura(clave).then((u) => vivo && setFuente(u));
    /* Anterior y siguiente, listas antes de deslizar. */
    for (const paso of [-1, 1] as const) {
      const v = lista[vecinoEnLaLista(i, total, paso)];
      if (v && v.clave !== logo?.clave) void resolverMiniatura(v.clave);
    }
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  const fichaCruda = useFichaDeRecodificacion(clave || null, sucursal).r?.datos;
  const ficha = useMemo(() => {
    const v = FichaParaLaVistaPrevia.safeParse(fichaCruda);
    return v.success ? v.data : null;
  }, [fichaCruda]);
  /* Un bridge sin la ruta de hilos contesta 404: no hay datos y no se enseñan. */
  const hilosCrudos = useHilosDeLogotipo(clave || null).r?.datos;
  const hilos = useMemo(() => {
    const v = z.array(HiloDelLogotipo).safeParse(hilosCrudos);
    return v.success ? hilosALaVista(v.data) : [];
  }, [hilosCrudos]);

  const datos = logo ? datosDeLaVistaPrevia(logo, ficha, { paraElCliente }) : [];
  const nombre = datos.find((d) => d.id === "nombre")?.valor ?? "";
  const detalles = datos.filter((d) => d.id !== "clave" && d.id !== "nombre");

  const ir = (paso: -1 | 1) => {
    const n = vecinoEnLaLista(i, total, paso);
    if (n !== i) onIndice(n);
  };

  useNivelAtras({
    profundidad: 6,
    puede: () => true,
    volver: () => (paraElCliente ? setParaElCliente(false) : onRegresar()),
  });
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") ir(-1);
      else if (e.key === "ArrowRight") ir(1);
      else if (e.key === "Escape") {
        e.stopPropagation();
        if (paraElCliente) setParaElCliente(false);
        else onRegresar();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  /* GESTOS PROPIOS (sin librerías): dos dedos = zoom; uno = mover la imagen
   * ampliada o, sin zoom, deslizar al logotipo de al lado. */
  const dedos = useRef(new Map<number, Punto>());
  const gesto = useRef<{ inicio: Punto; distancia: number; zoom: number; corr: Punto } | null>(
    null,
  );
  const separacion = () => {
    const [a, b] = [...dedos.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const alBajar = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    gesto.current = {
      inicio: { x: e.clientX, y: e.clientY },
      distancia: separacion(),
      zoom,
      corr: corrimiento,
    };
  };
  const alMover = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dedos.current.has(e.pointerId) || !gesto.current) return;
    dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesto.current;
    if (dedos.current.size >= 2 && g.distancia > 0) {
      setZoom(acotarZoom(g.zoom * (separacion() / g.distancia)));
    } else if (dedos.current.size === 1 && g.zoom > 1.02) {
      setCorrimiento({
        x: g.corr.x + (e.clientX - g.inicio.x),
        y: g.corr.y + (e.clientY - g.inicio.y),
      });
    }
  };
  const alSoltar = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gesto.current;
    const eranVarios = dedos.current.size > 1;
    dedos.current.delete(e.pointerId);
    if (g && !eranVarios) {
      const paso = pasoDelGesto(e.clientX - g.inicio.x, e.clientY - g.inicio.y, g.zoom);
      if (paso !== 0) ir(paso);
    }
    if (dedos.current.size === 0) {
      gesto.current = null;
      setZoom((z0) => {
        if (z0 <= 1.02) setCorrimiento({ x: 0, y: 0 });
        return z0 <= 1.02 ? 1 : z0;
      });
    } else {
      const [queda] = [...dedos.current.values()];
      if (queda) gesto.current = { inicio: queda, distancia: 0, zoom, corr: corrimiento };
    }
  };
  const alDobleToque = () => {
    setCorrimiento({ x: 0, y: 0 });
    setZoom((z0) => (z0 > 1.02 ? 1 : 2.5));
  };

  if (!logo || typeof document === "undefined") return null;

  const fondo = sobrePrenda && colorDePrenda ? colorDePrenda : undefined;
  const lienzo = (
    <div
      className="vpl-lienzo"
      data-testid="vista-previa-lienzo"
      data-fondo={fondo ? "prenda" : "neutro"}
      data-zoom={zoom > 1.02 ? "si" : "no"}
      style={fondo ? { background: fondo } : undefined}
      onPointerDown={alBajar}
      onPointerMove={alMover}
      onPointerUp={alSoltar}
      onPointerCancel={alSoltar}
      onDoubleClick={alDobleToque}
    >
      {fuente ? (
        <img
          key={clave}
          src={fuente}
          alt={nombre || `Logotipo ${clave}`}
          draggable={false}
          decoding="async"
          data-testid="vista-previa-imagen"
          className="vpl-imagen"
          style={{
            transform: `translate3d(${corrimiento.x}px, ${corrimiento.y}px, 0) scale(${zoom})`,
          }}
        />
      ) : fuente === null ? (
        <span className="vpl-sin-imagen" data-testid="vista-previa-sin-imagen">
          <ImageOff className="size-6" aria-hidden />
          Imagen pendiente: está en el servidor de imágenes del NT
        </span>
      ) : (
        <span className="skeleton vpl-espera" aria-hidden />
      )}
    </div>
  );

  const flechas = total > 1 && (
    <>
      <button
        type="button"
        className="vpl-flecha vpl-flecha--ant press"
        aria-label="Logotipo anterior"
        data-testid="vista-previa-anterior"
        disabled={!hayAnterior(i)}
        onClick={() => ir(-1)}
      >
        <ChevronLeft className="size-6" aria-hidden />
      </button>
      <button
        type="button"
        className="vpl-flecha vpl-flecha--sig press"
        aria-label="Logotipo siguiente"
        data-testid="vista-previa-siguiente"
        disabled={!haySiguiente(i, total)}
        onClick={() => ir(1)}
      >
        <ChevronRight className="size-6" aria-hidden />
      </button>
    </>
  );

  return createPortal(
    <div
      className="vpl"
      role="dialog"
      aria-modal="true"
      aria-label={paraElCliente ? "Logotipo para el cliente" : `Vista previa del logotipo ${clave}`}
      data-testid="vista-previa-del-logotipo"
      data-clave={clave}
      data-modo={paraElCliente ? "cliente" : "mostrador"}
    >
      {paraElCliente ? (
        <div className="vpl-cliente" data-testid="vista-previa-para-el-cliente">
          <button
            type="button"
            className="vpl-cerrar press"
            aria-label="Salir de la vista para el cliente"
            data-testid="salir-de-ensenar-al-cliente"
            onClick={() => setParaElCliente(false)}
          >
            <X className="size-5" aria-hidden />
          </button>
          <div className="vpl-escena">
            {lienzo}
            {flechas}
          </div>
          {nombre && (
            <p className="vpl-cliente__nombre" data-testid="vista-previa-nombre">
              {nombre}
            </p>
          )}
        </div>
      ) : (
        <div className="vpl-hoja">
          <header className="vpl-cabeza">
            <button
              type="button"
              className="vpl-regresar press"
              data-testid="vista-previa-regresar"
              onClick={onRegresar}
            >
              <ArrowLeft className="size-4" aria-hidden />
              Regresar
            </button>
            <p className="vpl-titulo">
              <span className="vpl-clave" data-testid="vista-previa-clave">
                {clave}
              </span>
              {nombre && (
                <span className="vpl-nombre" data-testid="vista-previa-nombre">
                  {nombre}
                </span>
              )}
            </p>
            {total > 1 && (
              <span className="vpl-cuenta" data-testid="vista-previa-posicion">
                {i + 1} de {total}
              </span>
            )}
          </header>

          <div className="vpl-cuerpo">
            <div className="vpl-escena">
              {lienzo}
              {flechas}
              <div className="vpl-herramientas">
                {colorDePrenda && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={sobrePrenda}
                    className="vpl-chip press"
                    data-testid="ver-sobre-la-prenda"
                    onClick={() => setSobrePrenda((v) => !v)}
                  >
                    <span
                      className="vpl-muestra"
                      style={{ background: colorDePrenda }}
                      aria-hidden
                    />
                    {sobrePrenda ? "Ver sobre fondo neutro" : "Ver sobre el color de la prenda"}
                  </button>
                )}
                {fuente && (
                  <button
                    type="button"
                    className="vpl-chip press"
                    data-testid="ensenar-al-cliente"
                    onClick={() => setParaElCliente(true)}
                  >
                    <MonitorSmartphone className="size-4" aria-hidden />
                    Enseñar al cliente
                  </button>
                )}
              </div>
            </div>

            <div className="vpl-datos" data-testid="vista-previa-datos">
              <dl>
                {detalles.map((d) => (
                  <div key={d.id} className="vpl-dato" data-testid={`vista-previa-${d.id}`}>
                    <dt>{d.etiqueta}</dt>
                    <dd>
                      {d.valor}
                      {d.nota && <span className="vpl-nota">{d.nota}</span>}
                    </dd>
                  </div>
                ))}
                {hilos.length > 0 && (
                  <div className="vpl-dato" data-testid="vista-previa-hilos">
                    <dt>Colores de hilo</dt>
                    <dd>
                      <ul className="vpl-hilos">
                        {hilos.map((h) => (
                          <li key={h.clave}>
                            {h.rgb && (
                              <span
                                className="vpl-muestra"
                                style={{ background: h.rgb }}
                                aria-hidden
                              />
                            )}
                            <span className="font-mono">{h.clave}</span>
                            {h.nombre && <span>{h.nombre}</span>}
                          </li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          <footer className="vpl-pie">
            <button
              type="button"
              className="vpl-utilizar press"
              data-testid="utilizar-este-logotipo"
              onClick={() => onUtilizar(logo)}
            >
              {etiquetaDeAccion}
            </button>
          </footer>
        </div>
      )}
    </div>,
    document.body,
  );
}
