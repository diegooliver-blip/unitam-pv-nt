import { useEffect, useRef } from "react";
import type { AreaDelLogo } from "@/lib/hilos-mapa";
import { CATALOGO_PARA_BUSCAR, type HiloDelCatalogo } from "@/lib/catalogo-hilos";
import { BuscadorDeHilos } from "./BuscadorDeHilos";
import type { OpcionDelSelector } from "./estudio";

/* EL SELECTOR ÚNICO DEL ESTUDIO (comentario 23, P23-R2). Tocar una muestra o
 * una zona del logotipo abre ESTO y nada más: primero los más parecidos por
 * ΔE (el primero dice «el más parecido»), luego el buscador único y al final
 * los usados recientemente. Un toque asigna y cierra; cerrar no avanza. */

const POR_CLAVE = new Map(CATALOGO_PARA_BUSCAR.map((h) => [h.clave, h]));

type Props = {
  area: AreaDelLogo;
  titulo: string;
  opciones: readonly OpcionDelSelector[];
  recientes: readonly string[];
  enElMapa: ReadonlySet<string>;
  motivoDe(h: HiloDelCatalogo): string | null;
  onElegir(h: { clave: string; nombre: string; rgb: string }): void;
  onCerrar(): void;
};

const fondoDe = (rgb: string) => ({ ["--hebra" as string]: rgb });

export function SelectorDeHilo({
  area,
  titulo,
  opciones,
  recientes,
  enElMapa,
  motivoDe,
  onElegir,
  onCerrar,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>("button[data-primero]")?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onCerrar]);
  const usados = recientes.map((c) => POR_CLAVE.get(c)).filter((h): h is HiloDelCatalogo => !!h);
  const detectado = `rgb(${area.color.r}, ${area.color.g}, ${area.color.b})`;

  return (
    <div className="hl-selector-velo" onPointerDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div
        ref={ref}
        className="hl-selector"
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        data-testid="selector-de-hilo"
        data-zona={area.id}
      >
        <header className="hl-selector__cabeza">
          <span className="hl-muestra__hilo" style={fondoDe(detectado)} aria-hidden="true" />
          <div>
            <p className="hl-ceja">Color del logotipo</p>
            <h3 className="hl-selector__titulo">{titulo}</h3>
          </div>
          <button
            type="button"
            className="hl-selector__cerrar"
            onClick={onCerrar}
            aria-label="Cerrar sin cambiar"
            data-testid="selector-cerrar"
          >
            ×
          </button>
        </header>

        <section aria-label="Los más parecidos">
          <p className="hl-selector__seccion">Los más parecidos</p>
          {opciones.length === 0 ? (
            <p className="hl-nota">La carta de hilos no trae colores para comparar.</p>
          ) : (
            <ul className="hl-selector__lista">
              {opciones.map((o, i) => {
                const motivo = POR_CLAVE.get(o.clave) ? motivoDe(POR_CLAVE.get(o.clave)!) : null;
                return (
                  <li key={o.clave} style={{ ["--i" as string]: i }}>
                    <button
                      type="button"
                      className="hl-opcion"
                      data-primero={i === 0 ? "si" : undefined}
                      data-mas-parecido={o.masParecido ? "si" : "no"}
                      disabled={motivo != null}
                      title={motivo ?? `ΔE00 ${o.deltaE.toFixed(1)}`}
                      onClick={() => onElegir(o)}
                      data-testid={`selector-opcion-${o.clave}`}
                    >
                      <span className="hl-muestra__hilo" style={fondoDe(o.rgb)} aria-hidden="true" />
                      <span className="hl-opcion__txt">
                        <span className="hl-mono">{o.clave}</span>
                        <span className="hl-opcion__nombre">
                          {POR_CLAVE.get(o.clave)?.erp?.nombre ?? o.nombre}
                        </span>
                      </span>
                      <span className="hl-opcion__nivel" data-nivel={o.enPalabras}>
                        {o.masParecido ? `El más parecido · ${o.enPalabras}` : o.enPalabras}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-label="Buscar en la carta">
          <p className="hl-selector__seccion">Buscar por nombre o clave</p>
          <BuscadorDeHilos
            activo={null}
            enElMapa={enElMapa}
            onElegir={onElegir}
            onAgregar={onElegir}
            motivoDe={motivoDe}
          />
        </section>

        {usados.length > 0 && (
          <section aria-label="Usados recientemente" data-testid="selector-recientes">
            <p className="hl-selector__seccion">Usados recientemente</p>
            <div className="hl-selector__recientes">
              {usados.map((h) => (
                <button
                  key={h.clave}
                  type="button"
                  className="hl-opcion hl-opcion--chica"
                  disabled={motivoDe(h) != null}
                  onClick={() => onElegir(h)}
                  data-testid={`selector-reciente-${h.clave}`}
                >
                  <span className="hl-muestra__hilo" style={fondoDe(h.rgb)} aria-hidden="true" />
                  <span className="hl-mono">{h.clave}</span>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
