import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChartNoAxesColumn, RotateCcw, X } from "lucide-react";
import { formatoMXN } from "@/lib/precios";
import { useNivelAtras } from "@/lib/atras";
import { nombrePropio } from "@/lib/nombre-propio";
import { useVentasAcumuladasDelCliente } from "@/lib/erp/bridge-cliente";
import type { VentasAcumuladasDelCliente } from "@/lib/erp/contrato-bridge";
import {
  DE_QUIEN_ES_LA_SUMA,
  faltaParaCadaLista,
  nombreDelMes,
  NOTA_DEL_PEDIDO_DE_HOY,
  QUE_CUENTA_LA_COLUMNA_VENTAS,
  sinVentas,
  UMBRAL_DISTRIBUIDOR_6_MESES,
  UMBRAL_MAYOREO_6_MESES,
} from "@/lib/erp/ventas-acumuladas";

/* VENTAS ACUMULADAS (Diego, 2026-12-09): «cuando se identifica al cliente,
 * agreguemos un botón para VENTAS ACUMULADAS: […] POR MES de ese cliente, en
 * los últimos 6 MESES nada más. Con esto ellas definen si se le puede dar a
 * ESE cliente precio de MAYOREO o DISTRIBUIDOR».
 *
 * El botón vive en la tarjeta «Cliente identificado» y sólo con cliente del
 * ERP (con clave). La consulta sale al ABRIR la hoja, no antes. Las cifras son
 * las de `spu_VentasRFC` («Ventas de 6 meses» del ERP); los umbrales de
 * `fncClasifCli` van como referencia: aquí no se cambia ninguna lista ni
 * precio. Sin respuesta del ERP se dice; nunca una cifra de relleno. */

export function BotonVentasAcumuladas({ clave, nombre }: { clave: string; nombre: string }) {
  const [abierta, setAbierta] = useState(false);
  if (!clave.trim()) return null;
  return (
    <>
      <button
        type="button"
        data-testid="ventas-acumuladas"
        onClick={() => setAbierta(true)}
        className="press inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--tela-borde)] bg-[var(--tela-fondo)] px-4 text-sm font-semibold text-[var(--tela-navy)]"
      >
        <ChartNoAxesColumn className="size-4" aria-hidden />
        Ventas acumuladas
      </button>
      {abierta && (
        <HojaDeVentasAcumuladas clave={clave} nombre={nombre} onCerrar={() => setAbierta(false)} />
      )}
    </>
  );
}

const TITULO = "Ventas acumuladas · últimos 6 meses";

function HojaDeVentasAcumuladas({
  clave,
  nombre,
  onCerrar,
}: {
  clave: string;
  nombre: string;
  onCerrar: () => void;
}) {
  const { r, cargando, reintentar } = useVentasAcumuladasDelCliente(clave);
  /* Atrás (flecha o navegador) cierra la hoja antes que cualquier otro nivel. */
  useNivelAtras({ profundidad: 9, puede: () => true, volver: onCerrar });
  useEffect(() => {
    const alTeclear = (ev: KeyboardEvent) => ev.key === "Escape" && onCerrar();
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [onCerrar]);
  const datos = r?.datos ?? null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={TITULO}
      data-testid="hoja-ventas-acumuladas"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-3"
      onClick={onCerrar}
    >
      <div
        className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--tela-radio-l)] bg-[var(--tela-fondo)] text-[var(--tela-tinta)] shadow-[var(--tela-sombra-3)]"
        onClick={(ev) => ev.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--tela-borde)] bg-[var(--tela-papel)] px-5 py-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold leading-tight">{TITULO}</h2>
            <p
              className="truncate text-sm text-[var(--tela-texto-2)]"
              data-testid="ventas-acumuladas-cliente"
              title={nombre}
            >
              {nombrePropio(nombre)}
            </p>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            data-testid="cerrar-ventas-acumuladas"
            className="press inline-flex size-11 flex-none items-center justify-center rounded-full text-[var(--tela-navy)]"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 py-3">
          {cargando ? (
            <p
              role="status"
              data-testid="ventas-acumuladas-cargando"
              className="py-8 text-center text-sm text-[var(--tela-texto-2)]"
            >
              Consultando el ERP…
            </p>
          ) : !datos ? (
            <div
              data-testid="ventas-acumuladas-falla"
              className="flex flex-col items-center gap-3 py-8"
            >
              <p role="alert" className="text-center text-sm font-semibold">
                No se pudo consultar el ERP
              </p>
              <button
                type="button"
                onClick={reintentar}
                className="press inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--tela-borde)] bg-[var(--tela-fondo)] px-4 text-sm font-semibold text-[var(--tela-navy)]"
              >
                <RotateCcw className="size-4" aria-hidden />
                Consultar otra vez
              </button>
            </div>
          ) : (
            <Contenido datos={datos} />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Contenido({ datos }: { datos: VentasAcumuladasDelCliente }) {
  const vacio = sinVentas(datos);
  return (
    <div className="flex flex-col gap-2.5">
      <p data-testid="ventas-acumuladas-alcance" className="text-sm text-[var(--tela-texto-2)]">
        {DE_QUIEN_ES_LA_SUMA[datos.alcance]}
      </p>
      {vacio ? (
        <p data-testid="ventas-acumuladas-vacio" className="py-4 text-center text-sm font-semibold">
          Sin ventas en los últimos 6 meses
        </p>
      ) : (
        <table
          data-testid="ventas-acumuladas-tabla"
          className="w-full border-collapse text-sm tabular-nums"
        >
          <thead>
            <tr className="border-b border-[var(--tela-borde)] text-left text-xs font-semibold text-[var(--tela-texto-2)]">
              <th scope="col" className="py-1.5 pr-2 font-semibold">
                Mes
              </th>
              <th scope="col" className="px-2 py-1.5 text-right font-semibold">
                Ventas
              </th>
              <th scope="col" className="px-2 py-1.5 text-right font-semibold">
                Monto del mes
              </th>
              <th scope="col" className="py-1.5 pl-2 text-right font-semibold">
                Acumulado
              </th>
            </tr>
          </thead>
          <tbody>
            {datos.meses.map((m) => (
              <tr key={`${m.anio}-${m.mes}`} className="border-b border-[var(--tela-borde)]">
                <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                  {nombreDelMes(m.anio, m.mes)}
                  {m.parcial && (
                    <span className="ml-1.5 text-xs text-[var(--tela-texto-2)]">
                      desde el día {Number(datos.desde.slice(8, 10))}
                    </span>
                  )}
                </th>
                <td className="px-2 py-1.5 text-right">{m.ventas}</td>
                <td className="px-2 py-1.5 text-right">{formatoMXN(m.monto)}</td>
                <td className="py-1.5 pl-2 text-right">{formatoMXN(m.acumulado)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <th scope="row" colSpan={3} className="py-2 pr-2 text-left">
                Total de los 6 meses
              </th>
              <td data-testid="ventas-acumuladas-total" className="py-2 pl-2 text-right">
                {formatoMXN(datos.total)}
              </td>
            </tr>
          </tfoot>
        </table>
      )}
      <p className="text-xs text-[var(--tela-texto-2)]">
        Subtotales sin IVA · facturas menos notas de crédito · todas las sucursales
      </p>
      {!vacio && (
        <p
          data-testid="ventas-acumuladas-que-cuenta"
          className="text-xs text-[var(--tela-texto-2)]"
        >
          {QUE_CUENTA_LA_COLUMNA_VENTAS}
        </p>
      )}
      <div
        data-testid="ventas-acumuladas-referencia"
        className="rounded-[var(--tela-radio-m)] border border-[var(--tela-borde)] bg-[var(--tela-papel)] px-3 py-2 text-sm"
      >
        <p className="text-[var(--tela-texto-2)]">
          El ERP da MAYOREO desde {formatoMXN(UMBRAL_MAYOREO_6_MESES)} y DISTRIBUIDOR desde{" "}
          {formatoMXN(UMBRAL_DISTRIBUIDOR_6_MESES)} acumulados en 6 meses. {NOTA_DEL_PEDIDO_DE_HOY}
        </p>
        <ul className="mt-1 flex flex-wrap gap-x-6 gap-y-0.5">
          {faltaParaCadaLista(datos.total).map((f) => (
            <li key={f.lista} data-testid={`falta-${f.lista.toLowerCase()}`}>
              <span className="font-semibold">{f.lista}:</span>{" "}
              {f.alcanza ? (
                <span className="font-semibold text-[var(--tela-exito)]">ya lo alcanza</span>
              ) : (
                <>con lo acumulado le faltan {formatoMXN(f.falta)}</>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
