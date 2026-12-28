import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { bridge, haceCuanto } from "@/lib/erp/bridge-cliente";
import {
  estadoDeLaConsulta,
  resumenDeLlegada,
  type EstadoDeLaConsulta,
  type RespuestaDeExistencias,
} from "@/lib/erp/existencias-de-la-prenda";
import { ExistenciasNacionales } from "./ExistenciasNacionales";
import "./existencias-de-la-prenda.css";

/* EXISTENCIAS DE LA PRENDA (orden de Diego, 2026-12-14): un botón en la hoja de
 * la prenda que abre, a petición, lo que el NT enseña en «Agregar productos»:
 * por talla, cuántas piezas hay en la tienda y cuántas en el almacén, y al
 * abrir el «+» de una talla, cuándo llegan las que vienen de producción.
 *
 * La consulta sale AL ABRIR la hoja y salta la caché del bridge (`?fresco=1`):
 * es «cuántas hay ahora», no la copia con que se pintó la rejilla. No toca la
 * rejilla de tallas (DEFINIDO 2026-10-06: ahí no van conteos ni «En almacén»).
 * La regla pura vive en `existencias-de-la-prenda.ts`.
 *
 * 2026-12-28 (comentario 8 de Diego): la hoja se vuelve una ventana con dos
 * pestañas: «En mi sucursal» (lo de arriba) y «A nivel nacional»
 * (ExistenciasNacionales.tsx: todas las sucursales con disponibilidad, su
 * ciudad, teléfono y el botón «Solicitar traspaso», aún sin integrar). */

export type VistaDeExistencias = "sucursal" | "nacional";

const fechaDeLlegada = (iso: string): string =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("es-MX", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export function BotonExistencias({
  sku,
  descripcion,
  etiquetaDeTalla,
  ordenDeTalla,
  className,
  vistaInicial = "sucursal",
  tallaInicial = null,
  etiqueta = "Existencias",
}: {
  /** Modelo + color (13). */
  sku: string;
  descripcion: string;
  etiquetaDeTalla: (talla: string) => string | undefined;
  ordenDeTalla: (talla: string) => number | undefined;
  className?: string;
  vistaInicial?: VistaDeExistencias;
  /** Talla con que abre filtrada la pestaña nacional. */
  tallaInicial?: string | null;
  etiqueta?: string;
}) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button
        type="button"
        data-testid={
          vistaInicial === "nacional" ? "boton-existencias-nacional" : "boton-existencias"
        }
        onClick={() => setAbierta(true)}
        className={className}
      >
        {etiqueta}
      </button>
      {abierta && (
        <HojaDeExistencias
          sku={sku}
          descripcion={descripcion}
          etiquetaDeTalla={etiquetaDeTalla}
          ordenDeTalla={ordenDeTalla}
          vistaInicial={vistaInicial}
          tallaInicial={tallaInicial}
          onCerrar={() => setAbierta(false)}
        />
      )}
    </>
  );
}

function HojaDeExistencias({
  sku,
  descripcion,
  etiquetaDeTalla,
  ordenDeTalla,
  vistaInicial,
  tallaInicial,
  onCerrar,
}: {
  sku: string;
  descripcion: string;
  etiquetaDeTalla: (talla: string) => string | undefined;
  ordenDeTalla: (talla: string) => number | undefined;
  vistaInicial: VistaDeExistencias;
  tallaInicial: string | null;
  onCerrar: () => void;
}) {
  const [vista, setVista] = useState<VistaDeExistencias>(vistaInicial);
  const [consultando, setConsultando] = useState(true);
  const [respuesta, setRespuesta] = useState<RespuestaDeExistencias>(null);
  const [abiertas, setAbiertas] = useState<ReadonlySet<string>>(new Set());
  const vuelta = useRef(0);

  const consultar = useCallback(() => {
    const esta = ++vuelta.current;
    setConsultando(true);
    const pedido = bridge.activo ? bridge.articulo(sku, true) : Promise.resolve(null);
    void pedido
      .catch(() => null)
      .then((r) => {
        if (vuelta.current !== esta) return;
        setRespuesta(r);
        setConsultando(false);
      });
  }, [sku]);

  useEffect(() => {
    consultar();
    return () => {
      /* Un contador, no un nodo: al cerrar, la respuesta que llegue tarde se descarta. */
      // eslint-disable-next-line react-hooks/exhaustive-deps
      vuelta.current++;
    };
  }, [consultar]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onCerrar();
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [onCerrar]);

  const estado: EstadoDeLaConsulta = estadoDeLaConsulta(consultando, respuesta, ordenDeTalla);
  const alternar = (talla: string) =>
    setAbiertas((v) => {
      const n = new Set(v);
      if (!n.delete(talla)) n.add(talla);
      return n;
    });

  const hoja = (
    <div className="existencias-velo" data-testid="hoja-existencias" onClick={onCerrar}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`Existencias de ${descripcion}`}
        className="existencias-hoja"
        data-vista={vista}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="existencias-hoja__cabeza">
          <div className="min-w-0">
            <h2 className="existencias-hoja__titulo">Existencias</h2>
            <p className="existencias-hoja__modelo">
              {descripcion} · <span className="tabular-nums">{sku}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar existencias"
            className="existencias-hoja__cerrar"
          >
            ✕
          </button>
        </header>
        <div className="existencias-pestanas" role="tablist" aria-label="Dónde buscar">
          {(
            [
              ["sucursal", "En mi sucursal"],
              ["nacional", "A nivel nacional"],
            ] as const
          ).map(([v, texto]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={vista === v}
              data-testid={`pestana-existencias-${v}`}
              onClick={() => setVista(v)}
              className="existencias-pestana"
            >
              {texto}
            </button>
          ))}
        </div>

        {vista === "nacional" ? (
          <ExistenciasNacionales
            sku={sku}
            etiquetaDeTalla={etiquetaDeTalla}
            ordenDeTalla={ordenDeTalla}
            tallaInicial={tallaInicial}
          />
        ) : (
          <>
            {estado.fase === "consultando" && (
              <p
                className="existencias-hoja__estado"
                role="status"
                data-testid="existencias-consultando"
              >
                Consultando el ERP…
              </p>
            )}

            {estado.fase === "sin-respuesta" && (
              <div
                className="existencias-hoja__estado"
                role="alert"
                data-testid="existencias-sin-erp"
              >
                <p className="font-semibold">El ERP no respondió.</p>
                <p>No hay cifras que enseñar: no se muestra ninguna de relleno.</p>
                <button type="button" onClick={consultar} className="existencias-hoja__reintentar">
                  Reintentar
                </button>
              </div>
            )}

            {estado.fase === "sin-tallas" && (
              <p className="existencias-hoja__estado" data-testid="existencias-sin-tallas">
                El ERP no tiene tallas de este modelo en {estado.sucursal}.
              </p>
            )}

            {"tabla" in estado && (
              <>
                {estado.fase === "ultima-conocida" && (
                  <div
                    className="existencias-hoja__aviso"
                    role="alert"
                    data-testid="existencias-copia"
                  >
                    <span>
                      El ERP no respondió. Esto es lo último que dijo ({haceCuanto(estado.al)});
                      puede haber cambiado.
                    </span>
                    <button
                      type="button"
                      onClick={consultar}
                      className="existencias-hoja__reintentar"
                    >
                      Reintentar
                    </button>
                  </div>
                )}
                {estado.fase === "demostracion" && (
                  <p className="existencias-hoja__aviso" data-testid="existencias-demostracion">
                    ERP simulado: estas cifras no son existencias reales.
                  </p>
                )}
                <div className="existencias-hoja__cuerpo">
                  <table className="existencias-tabla" data-testid="tabla-existencias">
                    <thead>
                      <tr>
                        <th scope="col">Talla</th>
                        <th scope="col" className="existencias-tabla__num">
                          En tienda ({estado.tabla.sucursal})
                        </th>
                        <th scope="col" className="existencias-tabla__num">
                          En almacén
                        </th>
                        <th scope="col">Llega a tienda</th>
                      </tr>
                    </thead>
                    <tbody>
                      {estado.tabla.filas.map((f) => {
                        const abierta = abiertas.has(f.talla);
                        const hayLlegadas = f.llegadas.length > 0;
                        return (
                          <Fragment key={f.sku}>
                            <tr data-testid={`existencia-${f.talla}`}>
                              <th scope="row">
                                {etiquetaDeTalla(f.talla) ?? f.talla}
                                {f.descontinuada && (
                                  <span className="existencias-tabla__nota"> · descontinuada</span>
                                )}
                              </th>
                              <td className="existencias-tabla__num tabular-nums">{f.enTienda}</td>
                              <td className="existencias-tabla__num tabular-nums">{f.enAlmacen}</td>
                              <td>
                                {hayLlegadas ? (
                                  <button
                                    type="button"
                                    aria-expanded={abierta}
                                    aria-label={`${abierta ? "Ocultar" : "Ver"} cuándo llega la talla ${f.talla}`}
                                    onClick={() => alternar(f.talla)}
                                    className="existencias-tabla__mas"
                                  >
                                    <span aria-hidden="true" className="existencias-tabla__signo">
                                      {abierta ? "−" : "+"}
                                    </span>
                                    {resumenDeLlegada(f, fechaDeLlegada)}
                                  </button>
                                ) : (
                                  <span className="existencias-tabla__nota">
                                    {resumenDeLlegada(f, fechaDeLlegada)}
                                  </span>
                                )}
                              </td>
                            </tr>
                            {abierta && hayLlegadas && (
                              <tr className="existencias-tabla__detalle">
                                <td colSpan={4}>
                                  <ul data-testid={`llegadas-${f.talla}`}>
                                    {f.llegadas.map((l) => (
                                      <li key={`${l.op}-${l.fecha ?? ""}`}>
                                        <span className="tabular-nums">{l.cantidad} pzas</span>
                                        <span>
                                          {l.fecha
                                            ? fechaDeLlegada(l.fecha)
                                            : "sin fecha en el ERP"}
                                        </span>
                                        <span className="existencias-tabla__nota">{l.op}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th scope="row">Total</th>
                        <td className="existencias-tabla__num tabular-nums">
                          {estado.tabla.totalEnTienda}
                        </td>
                        <td className="existencias-tabla__num tabular-nums">
                          {estado.tabla.totalEnAlmacen}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <footer className="existencias-hoja__pie">
                  <span>
                    {estado.fase === "al-momento" ? `ERP consultado ${haceCuanto(estado.al)}` : ""}{" "}
                    · Disponible = existencia menos lo ya comprometido. La fecha es la que el ERP
                    tiene programada para la orden de producción.
                  </span>
                  <button
                    type="button"
                    onClick={consultar}
                    className="existencias-hoja__reintentar"
                  >
                    Volver a consultar
                  </button>
                </footer>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
  return typeof document !== "undefined" ? createPortal(hoja, document.body) : null;
}
