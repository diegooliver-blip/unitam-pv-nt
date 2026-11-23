import type { ClaveDeTexto, OpcionDeClaveDeTexto } from "@/lib/texto-reparto";
import "./texto/prenda-del-texto.css";

/* LA CLAVE DEL TEXTO (Diego, 2026-11-23): «la primera petición en la parte de
 * textos sería la clave del texto». Tras tocar «Texto» en la compuerta, lo
 * primero es elegir LG006A (1 renglón) o LG007A (2 renglones), con el precio de
 * la lista de la partida (`opcionesDeClaveDeTexto`). ESTRICTA: nada viene
 * elegido; sigue siendo el tap 3 de la cadena (elegir logo/texto), no se fusiona
 * con otro. La que no cabe en la prenda (tope de 3 renglones, `clavesQueCaben`)
 * sale deshabilitada con su motivo. Sin precio en la lista: lo dice, nunca $0.
 * VISUAL (Diego, tarde del 23-nov: «MUCHO más visual»): cada tarjeta es una
 * camisa donde se cosen 1 o 2 renglones; clave y precio como dato secundario.
 * Elegida, la tarjeta se encoge a una tira para dejarle el sitio a la prenda. */

/** Camisa propia, sencilla: el bordado del pecho se «cose» con 1 o 2 hilos. */
function CamisaConRenglones({ renglones }: { renglones: 1 | 2 }) {
  return (
    <svg className="cvt-camisa" viewBox="0 0 120 110" aria-hidden>
      <path
        d="M42 8 L22 16 L4 40 L18 52 L28 42 L28 104 L92 104 L92 42 L102 52 L116 40 L98 16 L78 8 Q60 22 42 8 Z"
        fill="currentColor"
        opacity="0.16"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M42 8 Q60 22 78 8" fill="none" stroke="currentColor" strokeWidth="2" />
      <line
        x1="60"
        y1="20"
        x2="60"
        y2="104"
        stroke="currentColor"
        strokeWidth="1.2"
        opacity="0.5"
      />
      {renglones === 1 ? (
        <line className="cvt-hilo" x1="68" y1="40" x2="86" y2="40" pathLength={34} />
      ) : (
        <>
          <line className="cvt-hilo" x1="68" y1="36" x2="86" y2="36" pathLength={34} />
          <line className="cvt-hilo" x1="68" y1="44" x2="86" y2="44" pathLength={34} />
        </>
      )}
    </svg>
  );
}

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
  const abierta = valor === null;
  return (
    <div
      role="group"
      aria-label="¿Qué clave de texto lleva?"
      data-testid="clave-del-texto"
      data-pendiente={abierta ? "si" : "no"}
      className="space-y-2"
    >
      {abierta && (
        <p className="text-center text-[17px] font-extrabold text-foreground">
          ¿Cuántos renglones?
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        {opciones.map((o) => {
          const cabe = caben.includes(o.clave) || valor === o.clave;
          return (
            <button
              key={o.clave}
              type="button"
              data-testid={`clave-texto-${o.clave}`}
              aria-pressed={valor === o.clave}
              aria-label={o.etiqueta}
              disabled={!cabe}
              title={cabe ? o.descripcionErp : motivo}
              onClick={() => onElegir(o.clave)}
              className={`cvt-tarjeta touch ${abierta ? "" : "cvt-tarjeta--tira"}`}
            >
              {abierta && <CamisaConRenglones renglones={o.renglones} />}
              <span className="cvt-renglones">
                {o.renglones} {o.renglones === 1 ? "renglón" : "renglones"}
              </span>
              <span className="cvt-dato">
                {o.clave} ·{" "}
                {o.precio == null ? "sin precio en esta lista" : `$${o.precio.toFixed(2)}`}
              </span>
              {!cabe && (
                <span
                  className="text-[11px] font-semibold text-warning-foreground"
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
