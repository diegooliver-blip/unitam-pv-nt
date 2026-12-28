import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { haceCuanto } from "@/lib/erp/bridge-cliente";
import { sucursalDeConsulta } from "@/lib/erp/identidad";
import {
  avisoDeTraspaso,
  tablaNacional,
  TRASPASO_INTEGRADO,
  type FilaNacional,
} from "@/lib/erp/existencias-nacionales";
import { existenciasNacionales, type RespuestaNacional } from "@/server/erp/existencias-nacionales";

/* EXISTENCIAS A NIVEL NACIONAL (comentario 8 de Diego, 2026-12-28): «estas son
 * las sucursales con disponibilidad de esa prenda». Pestaña de la hoja
 * «Existencias» (ExistenciasDeLaPrenda.tsx). La tabla la arma `tablaNacional`;
 * aquí sólo se pinta. «Solicitar traspaso» se ve pero AÚN NO se integra:
 * al tocarlo explica lo que hará (docs/futuro/traspasos-entre-sucursales.md). */

export function ExistenciasNacionales({
  sku,
  etiquetaDeTalla,
  ordenDeTalla,
  tallaInicial,
}: {
  sku: string;
  etiquetaDeTalla: (talla: string) => string | undefined;
  ordenDeTalla: (talla: string) => number | undefined;
  tallaInicial?: string | null;
}) {
  const [consultando, setConsultando] = useState(true);
  const [respuesta, setRespuesta] = useState<RespuestaNacional | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [talla, setTalla] = useState<string | null>(tallaInicial ?? null);
  const [nota, setNota] = useState<FilaNacional | null>(null);
  const vuelta = useRef(0);
  const propia = sucursalDeConsulta();

  const consultar = useCallback(() => {
    const esta = ++vuelta.current;
    setConsultando(true);
    setFallo(null);
    void existenciasNacionales({ data: { sku13: sku, sucursal: propia } })
      .then((r) => {
        if (vuelta.current === esta) setRespuesta(r);
      })
      .catch((e: unknown) => {
        if (vuelta.current === esta) setFallo(String(e instanceof Error ? e.message : e));
      })
      .finally(() => {
        if (vuelta.current === esta) setConsultando(false);
      });
  }, [sku, propia]);

  useEffect(() => {
    consultar();
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      vuelta.current++;
    };
  }, [consultar]);

  const tabla = useMemo(
    () =>
      respuesta?.existencias
        ? tablaNacional({
            sku13: sku,
            filas: respuesta.existencias,
            contactos: respuesta.contactos,
            ubicaciones: respuesta.ubicaciones,
            sucursalPropia: propia,
            talla,
            ordenDeTalla,
          })
        : null,
    [respuesta, sku, propia, talla, ordenDeTalla],
  );
  const nombreTalla = (t: string) => etiquetaDeTalla(t) ?? t;

  if (consultando && !respuesta)
    return (
      <p className="existencias-hoja__estado" role="status" data-testid="nacional-consultando">
        Consultando el ERP en todas las sucursales…
      </p>
    );
  if (!tabla)
    return (
      <div className="existencias-hoja__estado" role="alert" data-testid="nacional-sin-erp">
        <p className="font-semibold">El ERP no respondió.</p>
        <p>
          No hay cifras que enseñar: no se muestra ninguna de relleno.
          {fallo || respuesta?.motivos.length ? (
            <span className="existencias-tabla__nota">
              {" "}
              ({fallo ?? respuesta?.motivos.join(" · ")})
            </span>
          ) : null}
        </p>
        <button type="button" onClick={consultar} className="existencias-hoja__reintentar">
          Reintentar
        </button>
      </div>
    );

  return (
    <>
      <div className="nacional-barra">
        <p className="nacional-contador" data-testid="nacional-contador">
          <strong className="tabular-nums">{tabla.conDisponibilidad}</strong>{" "}
          {tabla.conDisponibilidad === 1
            ? "sucursal con disponibilidad"
            : "sucursales con disponibilidad"}
          {talla ? ` en talla ${nombreTalla(talla)}` : ""}
          <span className="existencias-tabla__nota">
            {" "}
            · <span className="tabular-nums">{tabla.totalNacional}</span> pzas en el país
          </span>
        </p>
        <div className="nacional-tallas" role="group" aria-label="Filtrar por talla">
          <button
            type="button"
            aria-pressed={talla === null}
            onClick={() => setTalla(null)}
            className="nacional-talla"
            data-testid="nacional-talla-todas"
          >
            Todas
          </button>
          {tabla.tallas.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={talla === t}
              onClick={() => setTalla(t)}
              className="nacional-talla"
              data-testid={`nacional-talla-${t}`}
            >
              {nombreTalla(t)}
            </button>
          ))}
        </div>
      </div>

      {respuesta && respuesta.motivos.length > 0 && (
        <p className="existencias-hoja__aviso" data-testid="nacional-incompleto">
          Datos incompletos del ERP: {respuesta.motivos.join(" · ")}
        </p>
      )}

      <div className="existencias-hoja__cuerpo">
        <table className="existencias-tabla nacional-tabla" data-testid="tabla-nacional">
          <thead>
            <tr>
              <th scope="col">Sucursal</th>
              <th scope="col">Ciudad</th>
              <th scope="col">Teléfono</th>
              {talla ? (
                <th scope="col" className="existencias-tabla__num">
                  Talla {nombreTalla(talla)}
                </th>
              ) : (
                <th scope="col">Por talla</th>
              )}
              <th scope="col" className="existencias-tabla__num">
                Total
              </th>
              <th scope="col">
                <span className="sr-only">Traspaso</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {tabla.filas.map((s) => (
              <tr
                key={s.clave}
                data-testid={`nacional-${s.clave}`}
                data-propia={s.propia || undefined}
                className={s.propia ? "nacional-fila--propia" : undefined}
              >
                <th scope="row">
                  <span className="nacional-sucursal">{s.nombre}</span>
                  {s.propia && <span className="nacional-chip">Tu sucursal</span>}
                  {s.enConteo && (
                    <span className="existencias-tabla__nota"> · en conteo físico</span>
                  )}
                </th>
                <td className="nacional-ciudad">
                  {s.ciudad ?? (
                    <span className="existencias-tabla__nota">
                      {tabla.hayCiudades ? "Sin ciudad en el ERP" : "Sin dato del ERP"}
                    </span>
                  )}
                </td>
                <td className="nacional-tel">
                  {s.telefonos.length === 0 ? (
                    <span className="existencias-tabla__nota">
                      {respuesta?.contactos ? "Sin teléfono en el ERP" : "Sin dato del ERP"}
                    </span>
                  ) : (
                    s.telefonos.map((tel) => (
                      <a
                        key={tel}
                        href={`tel:${tel.replace(/[^\d+]/g, "")}`}
                        className="tabular-nums"
                      >
                        {tel}
                      </a>
                    ))
                  )}
                </td>
                {talla ? (
                  <td className="existencias-tabla__num tabular-nums">
                    <span className="nacional-cifra" data-cero={s.enFoco === 0 || undefined}>
                      {s.enFoco}
                    </span>
                  </td>
                ) : (
                  <td>
                    <span className="nacional-por-talla">
                      {tabla.tallas
                        .filter((t) => (s.porTalla[t] ?? 0) > 0)
                        .map((t) => (
                          <span key={t} className="nacional-pastilla tabular-nums">
                            {nombreTalla(t)} <strong>{s.porTalla[t]}</strong>
                          </span>
                        ))}
                      {s.total === 0 && <span className="existencias-tabla__nota">Sin piezas</span>}
                    </span>
                  </td>
                )}
                <td className="existencias-tabla__num tabular-nums">{s.total}</td>
                <td>
                  {!s.propia && s.enFoco > 0 && (
                    <button
                      type="button"
                      aria-disabled={!TRASPASO_INTEGRADO}
                      data-testid={`solicitar-traspaso-${s.clave}`}
                      onClick={() => setNota(s)}
                      className="nacional-traspaso"
                    >
                      Solicitar traspaso
                      <span className="nacional-traspaso__pronto">Próximamente</span>
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {tabla.conDisponibilidad === 0 && (
          <p className="existencias-hoja__estado" data-testid="nacional-ninguna">
            Ninguna otra sucursal tiene disponible
            {talla ? ` la talla ${nombreTalla(talla)}` : " esta prenda"}.
          </p>
        )}
      </div>

      <footer className="existencias-hoja__pie">
        <span>
          {respuesta ? `ERP consultado ${haceCuanto(respuesta.al)}` : ""} · Disponible = existencia
          menos lo asignado y los traspasos pendientes (Spu_ExistenciaxSuc). En conteo físico cuenta
          0.
        </span>
        <button type="button" onClick={consultar} className="existencias-hoja__reintentar">
          {consultando ? "Consultando…" : "Volver a consultar"}
        </button>
      </footer>

      {nota && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Solicitar traspaso: próximamente"
          className="nacional-nota"
          data-testid="nota-traspaso"
        >
          <p className="nacional-nota__titulo">Solicitar traspaso · próximamente</p>
          <p>
            Aquí se abrirá una ventanita para levantar la solicitud de traspaso a{" "}
            <strong>{nota.nombre}</strong> (prenda, talla y piezas). A esa sucursal le llegará
            dentro de la plataforma una alarma que no se quita hasta que la atiendan:
          </p>
          <blockquote className="nacional-nota__aviso">
            «{avisoDeTraspaso("XXXX", propia)}»
          </blockquote>
          <p className="existencias-tabla__nota">
            La comunicación entre tiendas y la solicitud de traspaso aún no se integran. Mientras
            tanto, llama a la sucursal.
          </p>
          <button
            type="button"
            onClick={() => setNota(null)}
            className="existencias-hoja__reintentar"
            autoFocus
          >
            Entendido
          </button>
        </div>
      )}
    </>
  );
}
