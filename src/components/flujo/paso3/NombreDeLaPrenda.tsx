import type { Partida } from "@/lib/calculo";

/* LA PRENDA QUE SE EDITA, CON NOMBRE (Diego, 2026-11-24: «mostrar el nombre de
 * la prenda que se edita»). Una ficha de galería sobre el escenario: la
 * descripción en la letra de marca (Playfair, `--font-family-display`) y,
 * debajo, modelo · color · talla(s) en Geist. Sólo presentación: no lee ni
 * escribe nada del pedido más allá de la partida que ya recibe el Editor.
 * Las tallas son las que llevan piezas; la que se mira en el estudio va
 * primero y marcada. Lo que falte (sin color, sin descripción) no se rellena:
 * se omite. */
export function NombreDeLaPrenda({
  partida,
  tallaVista,
}: {
  partida: Pick<Partida, "descripcion" | "modelo" | "color" | "renglones">;
  tallaVista?: string | undefined;
}) {
  const tallas = [...new Set(partida.renglones.filter((r) => r.cantidad > 0).map((r) => r.talla))];
  const piezas = partida.renglones.reduce((s, r) => s + (r.cantidad > 0 ? r.cantidad : 0), 0);
  const nombre = partida.descripcion?.trim() || partida.modelo;
  if (!nombre) return null;
  return (
    <div
      className="estudio-ficha"
      data-testid="nombre-de-la-prenda"
      aria-label={`Prenda: ${nombre}`}
    >
      <p className="estudio-ficha__nombre">{nombre}</p>
      <p className="estudio-ficha__datos">
        {partida.modelo && partida.modelo !== nombre && (
          <span className="estudio-ficha__dato tabular-nums">{partida.modelo}</span>
        )}
        {partida.color && <span className="estudio-ficha__dato">{partida.color}</span>}
        {tallas.length > 0 && (
          <span className="estudio-ficha__dato">
            {tallas.length === 1 ? "Talla " : "Tallas "}
            {tallas.map((t, i) => (
              <span key={t}>
                {i > 0 && ", "}
                <b data-vista={t === tallaVista && tallas.length > 1 ? "si" : undefined}>{t}</b>
              </span>
            ))}
          </span>
        )}
        {piezas > 0 && (
          <span className="estudio-ficha__dato tabular-nums">
            {piezas} {piezas === 1 ? "pieza" : "piezas"}
          </span>
        )}
      </p>
    </div>
  );
}
