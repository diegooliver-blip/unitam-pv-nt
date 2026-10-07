import { MarcaDemo } from "@/components/MarcaDemo";
import { formatoMXN } from "@/lib/datos-reales";
import {
  detalleDeBordado,
  importeDeDigitalizacion,
  type LineaDeDigitalizacion,
  type RenglonDePrenda,
} from "@/lib/presentacion-de-cobro";

/* LA NOTA DE COBRO EN PANTALLA · cómo se lee lo que se cobra.
 *
 * Forma de documento, no de tarjeta: concepto a la izquierda, importe a la
 * derecha en cifras tabulares, separadores finos. Ningún monto se calcula
 * aquí; todos vienen de `presentacionDeCobro` (src/lib/presentacion-de-cobro.ts),
 * que cuadra contra los totales del servidor. Las claves del ERP van en letra
 * chica (`.nota-cobro__clave`) y en el `title`, para la colaboradora. */

/** El renglón de la prenda y, sangrados debajo, sus bordados y cargos. */
export function RenglonesDePrenda({ prenda }: { prenda: RenglonDePrenda }) {
  return (
    <div className="nota-cobro mt-3" data-testid="nota-prenda">
      <div className="nota-cobro__fila">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-foreground">
            {prenda.tallas}
            <span className="font-normal text-muted-foreground">
              {" "}
              · {prenda.piezas} {prenda.piezas === 1 ? "pieza" : "piezas"}
              {prenda.unitario != null && <> · {formatoMXN(prenda.unitario)} c/u</>}
            </span>
          </p>
          {prenda.clasificacion && (
            <p className="text-[11px] text-muted-foreground" data-testid="nota-clasificacion">
              {prenda.clasificacion}
            </p>
          )}
        </div>
        <span className="nota-cobro__importe">{formatoMXN(prenda.subtotal)}</span>
      </div>

      {prenda.bordados.map((b) => (
        <div
          key={b.id}
          className="nota-cobro__fila nota-cobro__fila--sub"
          data-testid="nota-bordado"
          title={b.claveInterna}
        >
          <div className="min-w-0">
            <p className="text-xs text-foreground">{b.texto}</p>
            <p
              className={`text-[11px] ${b.sinPrecio ? "text-warning-foreground" : "text-muted-foreground"}`}
            >
              {detalleDeBordado(b, formatoMXN)}
              <span className="nota-cobro__clave"> · {b.claveInterna}</span>
            </p>
          </div>
          <span className="nota-cobro__importe">{formatoMXN(b.importe)}</span>
        </div>
      ))}

      {prenda.cargos.map((c) => (
        <div key={c.texto} className="nota-cobro__fila nota-cobro__fila--sub">
          <p className="text-xs text-warning-foreground">
            {c.texto}
            {c.demo && <MarcaDemo que={c.texto} />}
          </p>
          <span className="nota-cobro__importe">{formatoMXN(c.importe)}</span>
        </div>
      ))}
    </div>
  );
}

/** Una línea del bloque «Digitalización (cargo único por diseño)». */
export function LineaDigitalizacion({
  d,
  etiquetaIva,
}: {
  d: LineaDeDigitalizacion;
  etiquetaIva: string;
}) {
  const cobra = d.importe != null && d.importe > 0;
  return (
    <li
      data-testid="fila-digitalizacion"
      data-estado={d.estado}
      className="nota-cobro__fila"
      title={d.claveInterna}
    >
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-foreground">{d.texto}</p>
        <p className="text-xs text-muted-foreground">
          {d.nota}
          <span data-testid="motivo-digitalizacion" className="nota-cobro__clave">
            {" "}
            · {d.motivo} · {d.claveInterna}
          </span>
        </p>
      </div>
      <div className="text-right">
        {cobra ? (
          <>
            <span className="nota-cobro__importe block">
              {importeDeDigitalizacion(d, formatoMXN)}
            </span>
            <span className="block text-[11px] tabular-nums text-muted-foreground">
              {formatoMXN(d.importeConIva!)} con {etiquetaIva}
            </span>
          </>
        ) : d.estado === "ya-digitalizado" ? (
          <span className="text-xs font-semibold text-primary">Sin costo</span>
        ) : (
          <span className="cierre-tela__aviso inline-block px-2 py-0.5 text-xs font-bold">
            {d.estado === "por-cotizar" ? "Por cotizar" : "Por confirmar"}
          </span>
        )}
      </div>
    </li>
  );
}
