import { useMemo } from "react";
import { AlertTriangle, Check, LoaderCircle, X } from "lucide-react";
import { esPendiente, validarAlta, type AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";

/** `descripcion` del alta es varchar(60) (`alta-nt/contrato.ts:67`). */
export const LARGO_DESCRIPCION_NT = 60;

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
  descripcion,
}: {
  alta: AltaDeLogotipoNT | null;
  preparando?: boolean;
  /** Decir que se manda al conectar el endpoint. /logotipo ya lo dice aparte. */
  conConexion?: boolean;
  /** EL NOMBRE DEL LOGOTIPO EN EL NT, tecleado aquí. Es el único parámetro del
   *  alta que no sale del arte ni del pedido: lo decide una persona. Sin valor
   *  por omisión —un nombre inventado entraría al catálogo del NT como si
   *  alguien lo hubiera elegido—; vacío, el alta lo marca como error. */
  descripcion?: { valor: string; onCambiar: (v: string) => void };
}) {
  const v = useMemo(() => (alta ? validarAlta(alta) : null), [alta]);
  const campoNombre = descripcion ? (
    <label className="mt-2 block" data-testid="nombre-para-el-nt">
      <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
        Nombre del logotipo para el NT
      </span>
      <input
        value={descripcion.valor}
        maxLength={LARGO_DESCRIPCION_NT}
        onChange={(ev) => descripcion.onCambiar(ev.target.value.slice(0, LARGO_DESCRIPCION_NT))}
        placeholder="Como lo va a buscar Diseño"
        aria-label="Nombre del logotipo para el NT"
        className="min-h-11 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus:border-primary"
      />
      <span className="mt-0.5 block text-right text-[10px] tabular-nums text-muted-foreground">
        {descripcion.valor.length}/{LARGO_DESCRIPCION_NT}
      </span>
    </label>
  ) : null;

  if (preparando || !alta || !v) {
    /* Preparando o no, el nombre se puede ir tecleando. */
    return (
      <>
        <p
          className="mt-3.5 flex gap-2 text-[11px] text-muted-foreground"
          data-testid="listo-para-el-nt"
          data-estado="preparando"
          role="status"
        >
          <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden />
          <span>Preparando el alta para el NT…</span>
        </p>
        {campoNombre}
      </>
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
      {campoNombre}
      {conConexion && (
        <p className="mt-1.5 text-muted-foreground">
          Se manda al NT cuando se conecte el endpoint de altas.
        </p>
      )}
    </div>
  );
}
