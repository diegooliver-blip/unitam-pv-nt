import { Image as IconoImagen, Type } from "lucide-react";
import "./que-va.css";

/* «¿QUÉ LLEVA?» · LOGOTIPO · TEXTO (Diego, 2026-10-28; retomado 2026-11-14:
 * «YA implementes todo lo de textos»).
 *
 * La primera pregunta de la posición: dos opciones grandes que entran
 * escalonadas. ESTRICTA: mientras no se toque una, nada queda elegido por
 * omisión y no se enseña nada más (ni QR, ni base de datos, ni esta tablet).
 * «Logotipo» deja el camino de siempre —los tres orígenes, intactos—;
 * «Texto» abre ahí mismo el editor del texto con las reglas del ERP.
 *
 * Elegir aquí es el tap 3 de la cadena (elegir logo/texto): no se fusiona ni
 * se preselecciona. Las cintas reflejantes siguen en pausa (no se ofrecen). */

export type QueVa = "imagen" | "texto";

export function QueVaEnLaPosicion({
  valor,
  onElegir,
  plegada = false,
}: {
  /** Ya se eligió y se avanzó (Diego, 2026-12-02: «lo que ya se escogió va
   *  desapareciendo»): la pregunta se pliega; «Atrás» la vuelve a abrir. */
  plegada?: boolean;
  /** `null` = todavía no se elige: la compuerta está cerrada. */
  valor: QueVa | null;
  onElegir: (q: QueVa) => void;
}) {
  /* El nombre accesible conserva el de siempre («Un logotipo», «Un texto»):
   * así lo buscan quien usa lector de pantalla y la batería e2e. */
  const opciones = [
    /* ESTUDIO LIMPIO (v44 · P6): sin subtítulo; las tres maneras de pasar el
     * logotipo se ven justo abajo. */
    ["imagen", "Logotipo", null, IconoImagen, "Un logotipo", "/bordado/logotipo-bordado"],
    ["texto", "Texto", null, Type, "Un texto", "/bordado/texto-bordado"],
  ] as const;
  return (
    <div
      className="estudio-que-va que-va"
      role="group"
      aria-label="¿Qué lleva esta posición?"
      data-testid="que-va-en-la-posicion"
      data-pendiente={valor === null ? "si" : "no"}
      data-plegada={plegada ? "si" : "no"}
      aria-hidden={plegada || undefined}
      inert={plegada || undefined}
    >
      {opciones.map(([q, etiqueta, sub, Icono, nombre, foto], i) => (
        <button
          key={q}
          type="button"
          aria-label={nombre}
          data-testid={`que-va-${q === "imagen" ? "logotipo" : q}`}
          aria-pressed={valor === q}
          tabIndex={plegada ? -1 : undefined}
          onClick={() => onElegir(q)}
          className="press estudio-que-va__burbuja que-va__opcion"
          style={{ ["--i" as string]: i }}
        >
          {/* TARJETAS GRANDES CON FOTO (Diego, 2026-12-02). Fotos de Unsplash
           * (Unsplash License), créditos en docs/creditos-imagenes.md. */}
          <picture className="que-va__foto" aria-hidden>
            <source srcSet={`${foto}.avif`} type="image/avif" />
            <img
              src={`${foto}.webp`}
              alt=""
              width={720}
              height={540}
              decoding="async"
              loading="eager"
            />
          </picture>
          <Icono className="que-va__icono size-6 shrink-0" aria-hidden />
          <span className="que-va__textos">
            <span className="que-va__etiqueta">{etiqueta}</span>
            {sub && <span className="que-va__sub">{sub}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}
