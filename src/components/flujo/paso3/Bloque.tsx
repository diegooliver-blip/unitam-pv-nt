import { Check } from "lucide-react";

/* UN PASO DE LA ENTREVISTA · abierto cuando toca, encogido cuando ya se
 * contestó.
 *
 * POR QUÉ CAMBIÓ. Los cuatro bloques se pintaban ABIERTOS A LA VEZ: talla,
 * posiciones, qué va ahí, tamaño y técnica, más la autorización. De golpe, la
 * pantalla entera. Reportado desde mostrador con todas sus letras: "está súper
 * difícil". Y lo estaba: no por lo que pide, sino por pedirlo todo junto sin
 * decir por dónde empezar.
 *
 * Ahora se pregunta de una en una. El paso abierto es el único que se ve
 * entero; los que ya se contestaron se encogen a un renglón que dice la
 * respuesta y se vuelve a abrir con un toque; los que todavía no tocan quedan
 * apagados, visibles —para que se sepa cuánto falta— pero sin nada que leer.
 *
 * NO ES UN ASISTENTE DE PANTALLAS. Todo sigue en la misma hoja y se puede
 * volver a cualquier paso con un toque, sin perder lo que viene después: el
 * orden es una sugerencia, no un riel.
 */
/* UN RENGLÓN DE LA ENTREVISTA · tres estados, y los tres se ven
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * QUÉ ERA, y por qué se rehace. `if (!abierto) return null`: un paso contestado
 * DESAPARECÍA. La idea era que la tira de pastillas de arriba dijera «dónde
 * estoy» y «qué llevo», y que la pregunta abierta se quedara sola con la
 * prenda. Dos consecuencias, y las dos se reportaron:
 *
 *   · Para corregir una respuesta había que reconocerla en una pastilla de
 *     120 px, arriba, fuera del sitio donde se contestó.
 *   · Y lo que quedaba en pantalla no era el formulario: era un hueco con una
 *     pregunta flotando. No se veía cuánto falta ni qué se lleva.
 *
 * QUÉ ES AHORA. Un renglón por pregunta, siempre, y su forma dice en qué estado
 * está — que es la petición literal: todo en el mismo formulario, presentado
 * poco a poco.
 *
 *   CONTESTADO   ✓  Lugar        Pecho izquierdo          [cambiar]
 *   ABIERTO      la pregunta grande, con sus controles
 *   PENDIENTE    ○  De qué color
 *
 * El contestado es un botón entero, así que corregir es un toque sobre la
 * respuesta misma. El pendiente NO es tocable a propósito: enseña el camino que
 * viene sin invitar a saltárselo, porque las preguntas de abajo dependen de las
 * de arriba —el bastidor depende del lugar, el precio del tamaño—.
 */
export function Bloque({
  n,
  titulo,
  corto,
  ayuda,
  children,
  abierto = true,
  hecho = false,
  resumen,
  detalle,
  detalleTestId,
  onAbrir,
}: {
  n: number;
  titulo: string;
  /** El nombre corto, para el renglón ya contestado. La pregunta entera no cabe
   *  en la columna de la etiqueta y empuja la respuesta. */
  corto: string;
  ayuda?: string;
  children: React.ReactNode;
  /** El único que se pinta entero. */
  abierto?: boolean;
  /** Ya tiene respuesta: se encoge a un renglón con ella. */
  hecho?: boolean;
  /** La respuesta, en una línea, para el estado encogido. */
  resumen?: React.ReactNode;
  /** Un segundo renglón del encogido, para lo que el sistema averiguó solo
   *  —cuántos hilos trae el arte, cuánto cuesta digitalizarlo—. */
  detalle?: React.ReactNode;
  /** Su gancho de prueba, cuando ese detalle es un dato que se comprueba desde
   *  fuera. Sin esto llevaría uno genérico por número de paso. */
  detalleTestId?: string;
  onAbrir?: () => void;
}) {
  /* ── CONTESTADO ─────────────────────────────────────────────────────── */
  if (!abierto && hecho) {
    return (
      <button
        type="button"
        onClick={onAbrir}
        data-testid={`paso-${n}`}
        data-estado="hecho"
        className="press flex w-full items-center gap-3 rounded-2xl border-2 border-success/40 bg-success/8 px-3.5 py-3 text-left transition-colors duration-200"
      >
        <Check className="palomea size-4 shrink-0 text-success" strokeWidth={3.5} aria-hidden />
        <span className="w-20 shrink-0 text-[11px] font-bold tracking-[0.12em] text-success uppercase">
          {corto}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold text-foreground">
            {resumen ?? "sin respuesta"}
          </span>
          {detalle && (
            <span
              className="block truncate text-[12px] text-muted-foreground"
              data-testid={detalleTestId ?? `detalle-paso-${n}`}
            >
              {detalle}
            </span>
          )}
        </span>
        <span className="shrink-0 text-[11px] font-bold tracking-[0.12em] text-azure uppercase">
          cambiar
        </span>
      </button>
    );
  }

  /* ── PENDIENTE ──────────────────────────────────────────────────────── */
  if (!abierto) {
    return (
      <div
        data-testid={`paso-${n}`}
        data-estado="pendiente"
        className="flex items-center gap-3 rounded-2xl border border-dashed border-border px-3.5 py-3"
      >
        <span
          aria-hidden
          className="size-4 shrink-0 rounded-full border-2 border-dashed border-muted-foreground/50"
        />
        <span className="text-[13px] font-semibold text-muted-foreground/80">{corto}</span>
      </div>
    );
  }

  /* ── ABIERTO · la pregunta, sola y grande ────────────────────────────
   *
   * Sin el círculo del número —el renglón de arriba ya dice cuántas van— y con
   * el título al tamaño que le toca a lo único que hay que contestar. La
   * tipografía de marca (Playfair) separa la PREGUNTA de las opciones, que van
   * en Geist: el contraste entre las dos es la señal de jerarquía, no el tamaño
   * solo. */
  return (
    <section
      className="entra-escena rounded-2xl border-2 border-azure/45 bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5"
      data-paso={n}
      data-testid={`paso-${n}`}
      data-estado="abierto"
    >
      <h3 className="font-marca text-[19px] leading-tight font-semibold text-balance text-foreground sm:text-[22px]">
        {titulo}
      </h3>
      {/* La ayuda se topa en 64 caracteres: heredaba el ancho de la hoja y
       * llegaba a 176 por renglon, casi el triple del limite de lectura. */}
      {ayuda && (
        <p className="mt-1 max-w-[64ch] text-[13px] leading-relaxed text-muted-foreground">
          {ayuda}
        </p>
      )}
      <div className="mt-4">{children}</div>
    </section>
  );
}
