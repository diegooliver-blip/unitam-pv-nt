import { createContext, useContext, useEffect, useState } from "react";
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
/* REDISEÑO «El pedido se cose» · UNA PREGUNTA POR PANTALLA.
 * Lo contestado ya no se apila como renglón: se vuelve una etiqueta-chip en la
 * tira de arriba (`.estudio-entrevista` las manda al principio con `order`),
 * sigue siendo el mismo botón con `data-estado="hecho"` y se reabre con un
 * toque. Lo pendiente es un punto discreto. Lo abierto entra de lado, como
 * `Escena`: hacia adelante desde la derecha, hacia atrás desde la izquierda.
 * No se usa `Escena` tal cual porque congela y vuelve a montar al hijo que
 * sale, y el paso 3 monta `Logo` (QR, sesiones): dos Logos a la vez no. */
export const DireccionDelEstudio = createContext<"adelante" | "atras">("adelante");

function useFaseDeEntrada() {
  const [fase, setFase] = useState<"entra" | "quieto">("entra");
  useEffect(() => {
    // Sin transform residual al terminar: rompería los `fixed` de adentro.
    const id = window.setTimeout(() => setFase("quieto"), 640);
    return () => window.clearTimeout(id);
  }, []);
  return fase;
}

function Abierto({
  n,
  titulo,
  ayuda,
  children,
}: {
  n: number;
  titulo: string;
  ayuda?: string | undefined;
  children: React.ReactNode;
}) {
  const dir = useContext(DireccionDelEstudio);
  const fase = useFaseDeEntrada();
  return (
    <section
      className="tela-escena__paso estudio-pregunta"
      data-fase={fase}
      data-direccion={dir}
      data-paso={n}
      data-testid={`paso-${n}`}
      data-estado="abierto"
    >
      <h3 className="estudio-pregunta__texto">{titulo}</h3>
      {ayuda && <p className="estudio-pregunta__ayuda">{ayuda}</p>}
      <div className="estudio-pregunta__cuerpo">{children}</div>
    </section>
  );
}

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
  ayuda?: string | undefined;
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
  /* ── CONTESTADO · una etiqueta en la tira, se reabre con un toque ── */
  if (!abierto && hecho) {
    return (
      <button
        type="button"
        onClick={onAbrir}
        data-testid={`paso-${n}`}
        data-estado="hecho"
        className="press estudio-hecho"
      >
        <Check className="palomea size-4 shrink-0" strokeWidth={3.5} aria-hidden />
        <span className="estudio-hecho__corto">{corto}</span>
        <span className="min-w-0">
          <span className="estudio-hecho__resumen">{resumen ?? "sin respuesta"}</span>
          {detalle && (
            <span
              className="estudio-hecho__detalle"
              data-testid={detalleTestId ?? `detalle-paso-${n}`}
            >
              {detalle}
            </span>
          )}
        </span>
        <span className="estudio-hecho__cambiar">cambiar</span>
      </button>
    );
  }

  /* ── PENDIENTE · un punto: enseña cuánto falta, no invita a saltar ── */
  if (!abierto) {
    return (
      <div data-testid={`paso-${n}`} data-estado="pendiente" className="estudio-pendiente">
        <span aria-hidden className="estudio-pendiente__punto" />
        <span>{corto}</span>
      </div>
    );
  }

  return (
    <Abierto n={n} titulo={titulo} ayuda={ayuda}>
      {children}
    </Abierto>
  );
}
