import { encuadreEnVista } from "@/lib/bordado";
import { posicionesMarcadas, vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import { type Eleccion } from "@/lib/pedido-erp";
import { urlArteLogo } from "@/lib/logos-norte-url";
import type { PosicionPrevia } from "@/lib/bordado";
import { anchoTextoPct, TextoEnLaPrenda } from "@/components/erp/TextoEnLaPrenda";
import { anchoDelBordadoPct } from "./vistas";

export function BordadoCompuesto({
  foto,
  vista,
  renglon,
  escala = 1,
  mini = false,
  ajustar = (p) => p,
}: {
  foto: { principal: string; vistas: ReadonlyArray<readonly [string, string]> } | null;
  vista: string;
  renglon: { elecciones: Record<string, Eleccion>; sku?: string };
  escala?: number;
  /** Miniatura de la tira de vistas: sin marco propio ni letrero. */
  mini?: boolean;
  /** La posición con el máximo de la talla que se está viendo. */
  ajustar?: (p: PosicionPrevia) => PosicionPrevia;
}) {
  const propia = foto?.vistas.find((v) => v[0] === vista)?.[1];
  const src = foto ? (propia ?? foto.principal) : "";
  /* Si de este modelo no existe la vista que toca, se compone sobre el frente:
   * las coordenadas tienen que ser las del frente, no las de la vista que no
   * llegó. Es lo que dejaba el logotipo de la manga volando. */
  const vistaMostrada = propia ? vista : "Frente";
  /* TODAS las posiciones marcadas, también las del catálogo (cuello, costado…):
   * ver `mapa-de-posiciones.ts`. */
  const enEstaVista = posicionesMarcadas(renglon.elecciones, renglon.sku)
    .filter((p) => vistaDeLaPosicion(p) === vista)
    .map(ajustar);

  return (
    <div
      data-bordados={enEstaVista.length}
      className={`relative aspect-[3/4] w-full overflow-hidden bg-secondary ${
        mini ? "" : "reveal-y rounded-xl border border-border"
      }`}
    >
      {src ? (
        /* Diferida: la pantalla del resultado pinta una prenda tras otra y no
         * tiene por qué esperar a todas las fotos. El marco ya fija 3:4, así
         * que llegar tarde no mueve nada. */
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          width={600}
          height={800}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center px-4 text-center">
          <p className="text-[11px] text-muted-foreground">Foto real pendiente</p>
        </div>
      )}

      {enEstaVista.map((pos) => {
        const e = renglon.elecciones[pos.clave]!;
        const arte =
          e.modo === "imagen" && e.logo
            ? e.arteDelCliente
              ? e.logoNombre.startsWith("data:")
                ? e.logoNombre
                : null
              : urlArteLogo(e.logo)
            : null;
        /* EL TEXTO NO SE MIDE COMO UN LOGOTIPO. Un logotipo ocupa el ancho
         * de su tamaño —chico, mediano, grande—; un texto ocupa lo que midan
         * sus letras. `anchoTextoPct` hace la regla de tres contra la medida
         * real de la posición; devuelve `null` en las posiciones sin medida
         * capturada, y ahí se cae al ancho de la posición y se declara. */
        const anchoTexto = e.modo === "texto" ? anchoTextoPct(pos, e.texto, vistaMostrada) : null;
        return (
          <div
            key={pos.clave}
            data-testid={mini ? "bordado-en-miniatura" : undefined}
            data-posicion={pos.nombre}
            className="pointer-events-none absolute"
            data-giro={encuadreEnVista(pos, vistaMostrada).giroGrados || undefined}
            style={{
              left: `${encuadreEnVista(pos, vistaMostrada).xPct}%`,
              top: `${encuadreEnVista(pos, vistaMostrada).yPct}%`,
              width: `${(anchoTexto ?? anchoDelBordadoPct(pos, e, vistaMostrada)) * escala}%`,
              /* El pico del cuello va inclinado con su hoja. */
              transform: `translate(-50%, -50%) rotate(${encuadreEnVista(pos, vistaMostrada).giroGrados}deg)`,
            }}
          >
            <div className="relative">
              {arte ? (
                <img
                  src={arte}
                  alt=""
                  onError={(ev) => {
                    (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                  }}
                  className="w-full"
                  style={{
                    // Relieve de puntada: sombra interior clara arriba y oscura
                    // abajo, más saturación, como el hilo sobre la tela.
                    filter:
                      "saturate(1.25) contrast(1.08) drop-shadow(0 1px 0 rgba(255,255,255,0.55)) drop-shadow(0 -1px 0 rgba(0,0,0,0.35)) drop-shadow(0 2px 3px rgba(0,0,0,0.35))",
                  }}
                />
              ) : e.modo === "texto" && e.texto.texto.trim() ? (
                <TextoEnLaPrenda texto={e.texto} />
              ) : (
                /* Todavía sin arte: un punto, no un letrero. En la miniatura de
                 * 60 px el «sin arte» se cortaba y ensuciaba la tira. */
                <span
                  aria-label="Sin arte todavía"
                  className="mx-auto block aspect-square w-1/2 max-w-4 min-w-2 rounded-full border-2 border-white bg-[var(--primary)] shadow-[0_0_0_2px_rgba(0,0,0,0.15)]"
                />
              )}

              {/* Trama de puntada sobre el arte */}
              {arte && (
                <span
                  aria-hidden
                  className="absolute inset-0 mix-blend-overlay opacity-40"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(52deg, rgba(255,255,255,0.55) 0 1px, rgba(0,0,0,0.35) 1px 2px)",
                    backgroundSize: "3px 3px",
                  }}
                />
              )}
            </div>
          </div>
        );
      })}

      {enEstaVista.length === 0 && !mini && (
        <span className="absolute right-2 bottom-2 rounded-full bg-navy/70 px-2 py-0.5 text-[11px] font-bold text-white">
          sin bordado en esta vista
        </span>
      )}
    </div>
  );
}
