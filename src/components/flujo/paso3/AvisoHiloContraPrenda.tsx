import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { AlertTriangle } from "lucide-react";
import { tonoDeLaFoto } from "@/components/erp/bordado/portal/MuestraEnTela";
import { avisosDeHiloDeLaPartida, leerTono } from "@/lib/bordado/hilo-contra-prenda";
import type { Partida } from "@/lib/calculo";
import { fotoDe } from "@/lib/fotos";
import { posicionParaCliente } from "@/lib/presentacion-de-cobro";

/* AVISO «EL HILO SE PIERDE SOBRE LA PRENDA» (orden de Diego, 9-dic-2026).
 *
 * Sólo avisa: no bloquea, no pide confirmación, no guarda nada. La regla es
 * pura y vive en `src/lib/bordado/hilo-contra-prenda.ts`. Aquí sólo se lee el
 * tono de la foto real del modelo (la misma lectura de `MuestraEnTela`) y se
 * pinta. Se recalcula solo: depende de la partida (color, logotipo, hilos,
 * texto) y de la foto. Mientras la foto se lee no se enseña nada, para no
 * avisar por nombre y desdecirse medio segundo después.
 *
 * Colores: sólo tokens (`--color-warning-500`); la tinta es la del contenedor,
 * así se lee igual en el estudio (oscuro) y en la hoja (clara). */

const caja: CSSProperties = {
  display: "flex",
  alignItems: "flex-start",
  gap: 8,
  margin: "8px 0",
  padding: "10px 12px",
  borderRadius: 12,
  border: "1px solid color-mix(in oklab, var(--color-warning-500) 55%, transparent)",
  background: "color-mix(in oklab, var(--color-warning-500) 14%, transparent)",
  fontSize: 14,
  lineHeight: 1.35,
  textAlign: "left",
};
const plegado: CSSProperties = { ...caja, display: "block", margin: "0 0 2px", padding: "3px 12px", fontSize: 13 };
const resumen: CSSProperties = { display: "flex", alignItems: "center", gap: 8, cursor: "pointer", minHeight: 24 };
const icono: CSSProperties = { color: "var(--color-warning-500)", flexShrink: 0, marginTop: 1 };

/** `undefined` = leyendo la foto · `null` = sin foto o no se pudo leer. */
function useTonoDeLaPrenda(modelo: string) {
  const foto = fotoDe(modelo)?.mini ?? null;
  const [v, setV] = useState<{ foto: string; css: string | null } | null>(null);
  useEffect(() => {
    if (foto === null) return;
    let vivo = true;
    void tonoDeLaFoto(foto).then((css) => {
      if (vivo) setV({ foto, css });
    });
    return () => {
      vivo = false;
    };
  }, [foto]);
  if (foto === null) return null;
  return v && v.foto === foto ? leerTono(v.css) : undefined;
}

export function AvisoHiloContraPrenda({
  partida,
  posicion,
  compacto = false,
}: {
  partida: Partida;
  /** Un renglón plegable (se abre al tocarlo): mientras el panel pregunta otra
   *  cosa y no hay alto que regalar. El aviso sigue a la vista y completo adentro. */
  compacto?: boolean;
  /** Sólo los avisos de esta posición. Sin ella, todos los de la prenda. */
  posicion?: string | undefined;
}) {
  const tono = useTonoDeLaPrenda(partida.modelo);
  const avisos = useMemo(
    () =>
      tono === undefined
        ? []
        : avisosDeHiloDeLaPartida(partida, tono).filter((a) => !posicion || a.posicion === posicion),
    [partida, tono, posicion],
  );
  if (avisos.length === 0) return null;
  if (compacto)
    return (
      <details data-testid="aviso-hilo-contra-prenda" data-compacto="si" role="status" style={plegado}>
        <summary style={resumen}>
          <AlertTriangle aria-hidden className="size-4" style={icono} />
          <span>
            <strong>
              {avisos.length === 1 ? "Un hilo casi no se va a ver" : `${avisos.length} hilos casi no se van a ver`}
            </strong>{" "}
            sobre la prenda · ver
          </span>
        </summary>
        {avisos.map((a) => (
          <p key={`${a.posicion}|${a.que}`} style={{ margin: "4px 0 2px", fontSize: 13, lineHeight: 1.35 }}>
            <strong>{posicionParaCliente(a.posicion, partida.modelo)}:</strong> {a.mensaje}
          </p>
        ))}
      </details>
    );
  return (
    <div data-testid="aviso-hilo-contra-prenda" role="status">
      {avisos.map((a) => (
        <p
          key={`${a.posicion}|${a.que}`}
          style={caja}
          data-posicion={a.posicion}
          data-hilos={a.choques.map((c) => c.clave).join(",")}
          data-motivo={a.choques.map((c) => c.motivo).join(",")}
        >
          <AlertTriangle aria-hidden className="size-4" style={icono} />
          <span>
            <strong>{posicionParaCliente(a.posicion, partida.modelo)}:</strong> {a.mensaje}
          </span>
        </p>
      ))}
    </div>
  );
}
