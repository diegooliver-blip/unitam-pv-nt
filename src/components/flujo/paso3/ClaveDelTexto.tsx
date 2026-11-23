import type { ClaveDeTexto, OpcionDeClaveDeTexto } from "@/lib/texto-reparto";

/* LA CLAVE DEL TEXTO (Diego, 2026-11-23): «la primera petición en la parte de
 * textos sería la clave del texto». Tras tocar «Texto» en la compuerta, lo
 * primero es elegir LG006A (1 renglón) o LG007A (2 renglones), con el precio de
 * la lista de la partida (`opcionesDeClaveDeTexto`). ESTRICTA: nada viene
 * elegido; sigue siendo el tap 3 de la cadena (elegir logo/texto), no se fusiona
 * con otro. La que no cabe en la prenda (tope de 3 renglones, `clavesQueCaben`)
 * sale deshabilitada con su motivo. Sin precio en la lista: lo dice, nunca $0. */

export function ClaveDelTexto({
  opciones,
  caben,
  usados,
  valor,
  onElegir,
}: {
  opciones: readonly OpcionDeClaveDeTexto[];
  /** Las claves que todavía caben en la prenda (sin contar esta posición). */
  caben: readonly ClaveDeTexto[];
  /** Renglones que ya llevan las OTRAS posiciones de texto de la prenda. */
  usados: number;
  /** `null` = todavía no se elige. */
  valor: ClaveDeTexto | null;
  onElegir: (c: ClaveDeTexto) => void;
}) {
  const libres = 3 - usados;
  const motivo =
    libres <= 0
      ? `Ya van ${usados} de 3 renglones en esta prenda: no cabe otro texto.`
      : `Ya van ${usados} de 3 renglones en esta prenda: sólo cabe ${libres} ${libres === 1 ? "renglón" : "renglones"} más.`;
  return (
    <div
      role="group"
      aria-label="¿Qué clave de texto lleva?"
      data-testid="clave-del-texto"
      data-pendiente={valor === null ? "si" : "no"}
      className="space-y-2"
    >
      <p className="text-[14px] font-bold text-foreground">
        {valor === null ? "Primero, ¿cuántos renglones lleva este texto?" : "Clave del texto"}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {opciones.map((o) => {
          const cabe = caben.includes(o.clave) || valor === o.clave;
          return (
            <button
              key={o.clave}
              type="button"
              data-testid={`clave-texto-${o.clave}`}
              aria-pressed={valor === o.clave}
              disabled={!cabe}
              title={cabe ? undefined : motivo}
              onClick={() => onElegir(o.clave)}
              className="press touch flex min-h-16 flex-col items-start justify-center rounded-2xl border-2 border-border bg-card px-4 py-3 text-left aria-pressed:border-primary aria-pressed:bg-primary/10 disabled:opacity-50"
            >
              <span className="text-[17px] font-extrabold text-foreground">{o.etiqueta}</span>
              <span className="text-[11px] text-muted-foreground">{o.descripcionErp}</span>
              {!cabe && (
                <span
                  className="mt-1 text-[11px] font-semibold text-warning-foreground"
                  data-testid={`clave-texto-${o.clave}-motivo`}
                >
                  {motivo}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
