import { useMemo } from "react";
import { AlertTriangle, Check, LoaderCircle, X } from "lucide-react";
import { esPendiente, validarAlta, type AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";

/* «LISTO PARA EL NT» · una línea de estado, la misma en /logotipo y en el cierre.
 *
 * Lo que dice sale de `validarAlta`, no de esta pantalla: los errores con su
 * frase (son lo que hay que arreglar) y los pendientes solo por su nombre de
 * campo (son catálogos del NT que todavía no tenemos, y su porqué completo va
 * en el `title`). Nada más: la ficha ya dice lo demás. */

export function ListoParaElNT({
  alta,
  preparando = false,
  conConexion = true,
}: {
  alta: AltaDeLogotipoNT | null;
  preparando?: boolean;
  /** Decir que se manda al conectar el endpoint. /logotipo ya lo dice aparte. */
  conConexion?: boolean;
}) {
  const v = useMemo(() => (alta ? validarAlta(alta) : null), [alta]);

  if (preparando || !alta || !v) {
    return (
      <p
        className="mt-3.5 flex gap-2 text-[11px] text-muted-foreground"
        data-testid="listo-para-el-nt"
        data-estado="preparando"
        role="status"
      >
        <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden />
        <span>Preparando el alta para el NT…</span>
      </p>
    );
  }

  const img = esPendiente(alta.imagen) ? null : alta.imagen.valor;
  const estado =
    v.errores.length > 0 ? "errores" : v.pendientes.length > 0 ? "pendientes" : "listo";

  return (
    <div
      className="mt-3.5 rounded-xl border border-border p-3 text-[11px] leading-snug"
      data-testid="listo-para-el-nt"
      data-estado={estado}
      data-errores={v.errores.length}
      data-pendientes={v.pendientes.length}
      data-imagen={img ? `${img.mime} ${img.anchoPx}x${img.altoPx}` : ""}
    >
      <p
        className={`flex items-start gap-2 font-bold ${
          estado === "errores"
            ? "text-destructive"
            : estado === "pendientes"
              ? "text-warning-foreground"
              : "text-success"
        }`}
      >
        {estado === "errores" ? (
          <X className="mt-0.5 size-4 shrink-0" strokeWidth={3} aria-hidden />
        ) : estado === "pendientes" ? (
          <AlertTriangle className="mt-0.5 size-4 shrink-0" strokeWidth={3} aria-hidden />
        ) : (
          <Check className="mt-0.5 size-4 shrink-0" strokeWidth={3} aria-hidden />
        )}
        <span>
          {estado === "errores"
            ? `Alta para el NT: ${v.errores.length} ${v.errores.length === 1 ? "cosa" : "cosas"} por resolver`
            : estado === "pendientes"
              ? "Listo para el NT, salvo lo que da su catálogo"
              : "Listo para el NT"}
          {img ? ` · JPG ${img.anchoPx} × ${img.altoPx} px` : ""}
        </span>
      </p>
      {v.errores.length > 0 && (
        <ul className="mt-1.5 grid gap-0.5 text-foreground" data-testid="errores-del-alta">
          {v.errores.map((e, i) => (
            <li key={`${e.campo}-${i}`}>• {e.que}</li>
          ))}
        </ul>
      )}
      {v.pendientes.length > 0 && (
        <p className="mt-1.5 text-muted-foreground" data-testid="pendientes-del-alta">
          Esperan catálogo del NT:{" "}
          {v.pendientes.map((p, i) => (
            <span key={p.campo} title={p.motivo} className="font-mono text-foreground">
              {i > 0 ? " · " : ""}
              {p.campo}
            </span>
          ))}
        </p>
      )}
      {conConexion && (
        <p className="mt-1.5 text-muted-foreground">
          Se manda al NT cuando se conecte el endpoint de altas.
        </p>
      )}
    </div>
  );
}
