/* LAS COORDENADAS DEL NT EN PANTALLA (Diego, 2026-10-23).
 *
 *  · `TablaDelContornoNt`: los segmentos tal como viajan en
 *    `logotipos[].contorno` / el XML de `spu_pvuPuntContornoImgLogo_Ins`
 *    (LinIniX, LinIniY, LinFinX, LinFinY, Aro), plegable.
 *  · `ContornoDelOriginalNt`: en una recodificación, el contorno que el original
 *    YA tiene en el NT (`leerContornoDelOriginal`), dibujado sobre su imagen.
 *    Sin contorno: aviso visible, el NT lo pedirá a mano (placeholder honesto). */

import { useEffect, useState } from "react";
import { aSegmentosNt, poligonoDeSegmentos, type SegmentoNt } from "@/lib/erp/contorno-nt";
import { leerContornoDelOriginal, type ContornoDelOriginal } from "@/lib/erp/contorno-del-original";
import { urlImagenDelNt } from "@/lib/erp/imagen-del-nt";
import type { Segmento } from "@/lib/logo-compilador";

export function TablaDelContornoNt({
  segmentos,
  aro,
}: {
  segmentos: readonly (Segmento | SegmentoNt)[];
  aro: number | null;
}) {
  const filas = aSegmentosNt(segmentos, aro);
  return (
    <details className="mt-2 text-xs" data-testid="tabla-contorno-nt">
      <summary className="cursor-pointer font-semibold">
        Coordenadas que llegan al NT ({filas.length} puntos)
      </summary>
      {filas.length < 3 ? (
        <p data-testid="contorno-nt-vacio">Sin contorno: el NT pedirá marcar los puntos a mano.</p>
      ) : (
        <table className="mt-1 tabular-nums">
          <thead>
            <tr>
              <th>#</th>
              <th>LinIniX</th>
              <th>LinIniY</th>
              <th>LinFinX</th>
              <th>LinFinY</th>
              <th>Aro</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>{f.LinIniX}</td>
                <td>{f.LinIniY}</td>
                <td>{f.LinFinX}</td>
                <td>{f.LinFinY}</td>
                <td>{f.Aro}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </details>
  );
}

export function ContornoDelOriginalNt({
  clave,
  sucursal,
}: {
  clave: string;
  sucursal?: string | null;
}) {
  const [c, setC] = useState<{ de: string; v: ContornoDelOriginal } | null>(null);
  useEffect(() => {
    let vivo = true;
    void leerContornoDelOriginal(clave).then((v) => vivo && setC({ de: clave, v }));
    return () => {
      vivo = false;
    };
  }, [clave]);
  const v = c && c.de === clave ? c.v : null;
  if (!v)
    return <span className="block text-xs text-muted-foreground">Leyendo el contorno del NT…</span>;
  if (!v.disponible)
    return (
      <span className="block text-xs font-semibold" data-testid="recod-contorno-aviso">
        No se pudo leer el contorno de {clave} en el NT: {v.motivo}
      </span>
    );
  const poli = poligonoDeSegmentos(v.segmentos);
  if (v.sinContorno || poli.length < 3)
    return (
      <span className="block text-xs font-semibold" data-testid="recod-contorno-aviso">
        {clave} no tiene contorno en el NT: el recodificado nacerá sin puntos y el NT pedirá
        marcarlos a mano.
      </span>
    );
  const xs = poli.map((p) => p.x);
  const ys = poli.map((p) => p.y);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0 || 1;
  const h = Math.max(...ys) - y0 || 1;
  const img = urlImagenDelNt(clave, sucursal);
  const m = Math.max(w, h) * 0.06;
  return (
    <span className="block" data-testid="recod-contorno">
      <svg
        viewBox={`${x0 - m} ${y0 - m} ${w + 2 * m} ${h + 2 * m}`}
        className="block h-40 w-full rounded-lg border border-border bg-card"
        aria-label={`Contorno de ${clave} en el NT`}
        data-vertices={poli.length}
      >
        {/* La imagen del NT ocupa la caja de los vértices («Recortar»). */}
        {img && <image href={img} x={x0} y={y0} width={w} height={h} preserveAspectRatio="none" />}
        <polygon
          points={poli.map((p) => `${p.x},${p.y}`).join(" ")}
          fill="none"
          stroke="currentColor"
          strokeWidth={Math.max(w, h) * 0.012}
        />
      </svg>
      <TablaDelContornoNt
        segmentos={v.segmentos.map((s) => ({ ...s, Aro: v.aro ?? 0 }))}
        aro={v.aro}
      />
    </span>
  );
}
