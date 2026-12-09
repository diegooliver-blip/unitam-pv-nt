import { useEffect, useMemo, useRef, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";
import { BordadoCompuesto } from "@/components/flujo/paso3/BordadoCompuesto";
import { VisorDeVistas, vistasDeLaVuelta } from "@/components/flujo/paso3/VisorDeVistas";
import { bordadosDeRenglon, type Partida } from "@/lib/calculo";
import type { FotoModelo } from "@/lib/fotos";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";

/* LAS 4 VISTAS CON SUS LOGOTIPOS · función premium del resumen (Diego, 2026-10-13).
 *
 * Tocar la foto de una prenda en el resumen abre su frente, sus dos laterales
 * y su espalda A LA VEZ, cada una con los logotipos que se eligieron o
 * subieron, puestos con `BordadoCompuesto` —la misma composición del editor—:
 * lo que el cliente ve aquí es lo que se borda. Tocar una vista la abre en
 * grande en `VisorDeVistas` (girar y acercar).
 *
 * ES SÓLO PARA VER. Estas composiciones no se guardan, no se suben y no viajan
 * a ningún lado: al punto de venta sólo viaja la imagen del logotipo elegido
 * (`EnvioAlPuntoDeVenta` → `/erp/pedido-pv`).
 *
 * Si las tallas de la partida no llevan los mismos bordados, arriba se elige
 * cuál ver; si todas llevan lo mismo, no se pregunta nada. */

type Renglon = Partida["renglones"][number];

/** Las tallas agrupadas por lo que llevan bordado: una opción por combinación. */
function gruposPorBordado(p: Partida): { tallas: string[]; renglon: Renglon }[] {
  const grupos = new Map<string, { tallas: string[]; renglon: Renglon }>();
  /* Cada grupo de piezas de la talla (2026-12-09), no sólo el activo. */
  for (const r of renglonesPorGrupo(p.renglones)) {
    if (bordadosDeRenglon(r).length === 0) continue;
    const llave = JSON.stringify(
      Object.entries(r.elecciones)
        .map(([pos, e]) => [pos, e.modo, e.logo, e.logoNombre, e.tamano, e.texto])
        .sort(),
    );
    const g = grupos.get(llave);
    if (g) {
      if (!g.tallas.includes(r.talla)) g.tallas.push(r.talla);
    }
    else grupos.set(llave, { tallas: [r.talla], renglon: r });
  }
  return [...grupos.values()];
}

export function CuatroVistasDeLaPrenda({
  partida,
  foto,
  titulo,
  onCerrar,
}: {
  partida: Partida;
  foto: FotoModelo;
  titulo: string;
  onCerrar: () => void;
}) {
  const grupos = useMemo(() => gruposPorBordado(partida), [partida]);
  const [g, setG] = useState(0);
  const [grande, setGrande] = useState<string | null>(null);
  const cerrar = useRef<HTMLButtonElement>(null);
  const alCerrar = useRef(onCerrar);
  useEffect(() => {
    alCerrar.current = onCerrar;
  }, [onCerrar]);

  const vistas = vistasDeLaVuelta(foto);
  const elegido = grupos[g] ?? null;
  /* Sin bordado definido todavía: la prenda sola, para que se vea igual. */
  const renglon = elegido
    ? { elecciones: elegido.renglon.elecciones, sku: elegido.renglon.sku }
    : { elecciones: {}, sku: partida.renglones[0]?.sku ?? partida.modelo };

  /* Escape cierra (si el visor grande no está abierto: ése tiene el suyo). */
  useEffect(() => {
    if (grande) return;
    const previo = document.activeElement as HTMLElement | null;
    cerrar.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        alCerrar.current();
      }
    };
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      previo?.focus?.();
    };
  }, [grande]);

  if (grande)
    return (
      <VisorDeVistas
        foto={foto}
        renglon={renglon}
        titulo={titulo}
        vistaInicial={grande}
        onCerrar={() => setGrande(null)}
      />
    );

  return (
    <SobreLaPantalla>
      <div
        className="backdrop-in fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-navy/90 p-4 backdrop-blur"
        role="dialog"
        aria-modal="true"
        aria-label={`${titulo} · 4 vistas con sus logotipos`}
        data-testid="cuatro-vistas"
        onClick={(e) => {
          if (e.target === e.currentTarget) onCerrar();
        }}
      >
        <div className="w-full max-w-3xl">
          <div className="mb-3 flex items-center justify-between gap-3 text-white">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[11px] font-semibold tracking-wide text-white/80 uppercase">
                <Sparkles className="size-3.5" aria-hidden />
                Así quedan sus prendas
              </p>
              <p className="truncate text-base font-bold">{titulo}</p>
            </div>
            <button
              ref={cerrar}
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar las 4 vistas"
              className="touch press grid shrink-0 place-items-center rounded-xl bg-white px-3 text-navy"
            >
              <X className="size-5" />
            </button>
          </div>

          {grupos.length > 1 && (
            <div
              role="radiogroup"
              aria-label="Qué tallas ver"
              className="mb-3 flex flex-wrap gap-2"
              data-testid="cuatro-vistas-tallas"
            >
              {grupos.map((x, i) => (
                <button
                  key={x.tallas.join("-")}
                  type="button"
                  role="radio"
                  aria-checked={i === g}
                  onClick={() => setG(i)}
                  className={`touch press rounded-full border px-3 text-sm font-semibold ${
                    i === g
                      ? "border-white bg-white text-navy"
                      : "border-white/40 text-white hover:bg-white/10"
                  }`}
                >
                  Tallas {x.tallas.join(", ")}
                </button>
              ))}
            </div>
          )}

          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {vistas.map((v) => (
              <li key={v}>
                <button
                  type="button"
                  onClick={() => setGrande(v)}
                  aria-label={`Ver ${v.toLowerCase()} en grande`}
                  data-testid="cuatro-vistas-vista"
                  data-vista={v}
                  className="press block w-full overflow-hidden rounded-xl bg-white text-left shadow-lg transition-transform hover:-translate-y-0.5"
                >
                  <span className="block aspect-[3/4]">
                    <BordadoCompuesto foto={foto} vista={v} renglon={renglon} mini />
                  </span>
                  <span className="block px-2.5 py-1.5 text-xs font-semibold text-navy">{v}</span>
                </button>
              </li>
            ))}
          </ul>

          {!elegido && (
            <p className="mt-3 text-sm text-white/80">
              Esta prenda todavía no lleva bordado: se ve sola.
            </p>
          )}
          <p className="mt-3 text-[11px] text-white/60">
            Vista para el cliente. Al punto de venta sólo viaja la imagen del logotipo elegido.
          </p>
        </div>
      </div>
    </SobreLaPantalla>
  );
}
