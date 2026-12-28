import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { Partida, RenglonTalla } from "@/lib/calculo";
import { usePedido } from "@/lib/pedido-erp";
import { abrirEnDonde } from "@/lib/resolver-alarma";
import {
  activarGrupo,
  claveDeEdicion,
  cambiarCantidadDeGrupo,
  fusionarIguales,
  hayIguales,
  quitarGrupo,
  renglonesQueViajan,
  resumenDeGrupos,
  resumenPorTalla,
  separables,
  separarPiezas,
  tieneGrupos,
  TOPE_DE_RENGLONES_POR_PARTIDA,
  tallaEnEdicion,
  yaNoCabeOtroGrupo,
} from "@/lib/personalizacion/grupos-de-piezas";

/* «PERSONALIZAR POR GRUPOS» (orden de Diego, 2026-12-09). En la prenda del
 * estudio: cada talla con sus piezas, separar N en un grupo nuevo, elegir qué
 * grupo se edita (lo que se ponga en el estudio cae SÓLO en él) y el resumen.
 * La lógica es de `lib/personalizacion/grupos-de-piezas.ts`; aquí sólo se pinta. */

const BOTON =
  "min-h-11 rounded-lg border border-border bg-card px-3 text-sm font-semibold text-foreground disabled:opacity-40";
const BOTON_CHICO =
  "grid size-11 place-items-center rounded-lg border border-border bg-card text-base font-bold text-foreground disabled:opacity-40";

/** «Editando: 3 piezas de 36 — los demás grupos no cambian»: a qué piezas le cae
 *  lo que se pone en el estudio (2026-12-09: SIEMPRE A LA VISTA). Lo usa también
 *  el botón «Personalizar piezas», que vive fuera de la hoja (2026-12-28). */
export function textoDeLoQueSeEdita(partida: Partida): string {
  const tallas = resumenPorTalla(partida);
  const enEdicion = tallaEnEdicion(partida);
  const piezas = tallas
    .filter((t) => (enEdicion ? t.sku === enEdicion : true))
    .map((t) => {
      const g = t.grupos.find((x) => x.activo);
      const n = g?.cantidad ?? 0;
      return `${n} ${n === 1 ? "pieza" : "piezas"} de ${t.talla}`;
    })
    .join(" · ");
  return `Editando: ${piezas}${tallas.some((t) => t.grupos.length > 1) ? " — los demás grupos no cambian" : ""}`;
}

export function PersonalizarPorGrupos({
  partida,
  onVerTalla,
}: {
  partida: Partida;
  /** La talla que el estudio debe previsualizar al elegir un grupo suyo. */
  onVerTalla?: (sku: string) => void;
}) {
  const { actualizarPartida } = usePedido();
  /* COMPACTO (2026-12-09, tras el recorrido en pantalla): cerrado es un renglón
   * de 32 px; abierto, un panel que FLOTA sobre el estudio (no lo empuja), con
   * alto máximo y scroll propio. Se cierra al tocar fuera o al elegir grupo. */
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);
  const [aSeparar, setASeparar] = useState<Record<string, number>>({});
  const tallas = resumenPorTalla(partida);
  const conGrupos = partida.renglones.some(tieneGrupos);
  /* Sólo el candado que apunta a una talla viva (auditoría 2026-12-09). */
  const enEdicion = tallaEnEdicion(partida);

  const cambiar = (sku: string, f: (r: RenglonTalla) => RenglonTalla, enfocar = true) => {
    const cambio = {
      renglones: partida.renglones.map((r) => (r.sku === sku ? f(r) : r)),
      ...(enfocar ? { grupoEnEdicion: sku } : {}),
    };
    /* El estudio se vuelve a montar al cambiar de grupo: que NO regrese a
     * «1 Logotipo» si el pedido ya tiene logotipos (abre en «Dónde va», con la
     * bandeja de todos los del pedido). */
    if (claveDeEdicion({ ...partida, ...cambio }) !== claveDeEdicion(partida))
      abrirEnDonde(partida.id);
    actualizarPartida(partida.id, cambio);
    if (enfocar) {
      onVerTalla?.(sku);
      setAbierto(false);
    }
  };
  const editarTodas = () => {
    abrirEnDonde(partida.id);
    actualizarPartida(partida.id, { grupoEnEdicion: undefined } as unknown as Partial<Partida>);
  };

  if (tallas.length === 0) return null;
  const viajan = renglonesQueViajan(partida);
  /* En el tope ya no se separa (auditoría 2026-12-09): el cierre frenaría. */
  const enElTope = yaNoCabeOtroGrupo(partida);

  return (
    <section ref={caja} data-testid="grupos-de-piezas" className="relative z-30 mb-1">
      <div className="flex h-8 items-center gap-2">
        <button
          type="button"
          data-testid="grupos-abrir"
          aria-expanded={abierto}
          aria-controls="grupos-panel"
          onClick={() => setAbierto((v) => !v)}
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground"
        >
          Personalizar por grupos
          <ChevronDown
            aria-hidden
            className={`size-3.5 transition-transform ${abierto ? "rotate-180" : ""}`}
          />
        </button>
        {/* SIEMPRE A LA VISTA, también con el panel cerrado (2026-12-09): a qué
         * piezas le cae lo que se ponga en el estudio. Nadie debe personalizar
         * creyendo que aplica a todas las piezas de la talla. */}
        {conGrupos && (
          <p
            data-testid="grupos-editando"
            role="status"
            className="h-8 shrink-0 rounded-lg border border-primary bg-primary/10 px-2.5 text-xs leading-[30px] font-semibold whitespace-nowrap text-foreground"
          >
            {textoDeLoQueSeEdita(partida)}
          </p>
        )}
        <span
          data-testid="grupos-resumen"
          title={conGrupos ? resumenDeGrupos(partida) : undefined}
          className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground"
        >
          {conGrupos
            ? resumenDeGrupos(partida)
            : "Separa piezas de una talla para bordarlas distinto"}
        </span>
      </div>

      {abierto && (
        <div
          id="grupos-panel"
          data-testid="grupos-panel"
          className="absolute top-full left-0 mt-1 max-h-[min(60dvh,26rem)] w-[min(36rem,100%)] space-y-3 overflow-y-auto overscroll-contain rounded-xl border border-border bg-card p-3 shadow-[var(--elevacion-4)]"
        >
          {tallas.map((t) => {
            const r = partida.renglones.find((x) => x.sku === t.sku)!;
            const max = separables(r);
            const n = Math.min(Math.max(1, aSeparar[t.sku] ?? 1), Math.max(1, max));
            /* El grupo del que se separa ya trae algo (aunque sea un logotipo sin
             * posición): se ofrece empezar igual y cambiar sólo lo distinto. */
            const conAlgo = Object.keys(r.elecciones).length > 0;
            return (
              <div key={t.sku} data-testid={`grupos-talla-${t.talla}`} className="space-y-2">
                <p className="text-sm font-semibold text-foreground">
                  Talla {t.talla} · {r.cantidad} {r.cantidad === 1 ? "pieza" : "piezas"}
                </p>
                <ul className="space-y-1">
                  {t.grupos.map((g) => {
                    const editando = (!enEdicion || enEdicion === t.sku) && g.activo;
                    return (
                      <li
                        key={g.id}
                        data-testid={`grupo-${t.talla}-${g.id}`}
                        data-editando={editando ? "si" : undefined}
                        className={`flex flex-wrap items-center gap-2 rounded-lg border px-2 py-1 ${editando ? "border-primary bg-primary/10" : "border-border"}`}
                      >
                        <button
                          type="button"
                          data-testid="grupo-editar"
                          aria-pressed={editando}
                          onClick={() => cambiar(t.sku, (x) => activarGrupo(x, g.id))}
                          className="min-h-11 flex-1 text-left text-sm text-foreground"
                        >
                          <strong>{g.cantidad}</strong> {g.que}
                          {editando ? " · editando en el estudio" : " · tocar para editar"}
                        </button>
                        {t.grupos.length > 1 && (
                          <>
                            <button
                              type="button"
                              aria-label={`Una pieza menos en este grupo de talla ${t.talla}`}
                              className={BOTON_CHICO}
                              disabled={g.cantidad <= 1}
                              onClick={() =>
                                cambiar(
                                  t.sku,
                                  (x) => cambiarCantidadDeGrupo(x, g.id, g.cantidad - 1),
                                  false,
                                )
                              }
                            >
                              −
                            </button>
                            <button
                              type="button"
                              aria-label={`Una pieza más en este grupo de talla ${t.talla}`}
                              className={BOTON_CHICO}
                              onClick={() =>
                                cambiar(
                                  t.sku,
                                  (x) => cambiarCantidadDeGrupo(x, g.id, g.cantidad + 1),
                                  false,
                                )
                              }
                            >
                              +
                            </button>
                            <button
                              type="button"
                              className={BOTON}
                              onClick={() => cambiar(t.sku, (x) => quitarGrupo(x, g.id), false)}
                            >
                              Deshacer grupo
                            </button>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">Separar</span>
                  <button
                    type="button"
                    aria-label="Separar una pieza menos"
                    className={BOTON_CHICO}
                    disabled={n <= 1}
                    onClick={() => setASeparar((s) => ({ ...s, [t.sku]: n - 1 }))}
                  >
                    −
                  </button>
                  <output
                    data-testid={`grupos-n-${t.talla}`}
                    className="w-8 text-center text-sm font-bold"
                  >
                    {max === 0 ? 0 : n}
                  </output>
                  <button
                    type="button"
                    aria-label="Separar una pieza más"
                    className={BOTON_CHICO}
                    disabled={n >= max}
                    onClick={() => setASeparar((s) => ({ ...s, [t.sku]: n + 1 }))}
                  >
                    +
                  </button>
                  {/* DOS MANERAS DE EMPEZAR EL GRUPO NUEVO, las dos a la vista y
                   * ninguna elegida de antemano: igual que el grupo del que sale
                   * (se cambia sólo lo distinto) o sin bordado. */}
                  {conAlgo && (
                    <button
                      type="button"
                      data-testid={`grupos-separar-igual-${t.talla}`}
                      className={BOTON}
                      disabled={max === 0 || enElTope}
                      onClick={() => cambiar(t.sku, (x) => separarPiezas(x, n, true))}
                    >
                      Separar {max === 0 ? "" : n} · empezar igual que este grupo
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid={`grupos-separar-${t.talla}`}
                    className={BOTON}
                    disabled={max === 0 || enElTope}
                    onClick={() => cambiar(t.sku, (x) => separarPiezas(x, n))}
                  >
                    Separar {max === 0 ? "" : n}{" "}
                    {conAlgo ? "· empezar sin bordado" : "en un grupo nuevo"}
                  </button>
                  {hayIguales(r) && (
                    <button
                      type="button"
                      className={BOTON}
                      onClick={() => cambiar(t.sku, fusionarIguales, false)}
                    >
                      Juntar los iguales
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {enEdicion && (
            <button
              type="button"
              data-testid="grupos-editar-todas"
              className={BOTON}
              onClick={editarTodas}
            >
              Dejar de editar sólo esta talla
            </button>
          )}
          {enElTope && viajan <= TOPE_DE_RENGLONES_POR_PARTIDA && (
            <p
              role="status"
              data-testid="grupos-en-el-tope"
              className="text-xs font-semibold text-foreground"
            >
              Esta prenda ya lleva {viajan} combinaciones de talla y grupo, el máximo por prenda:
              para separar otro grupo, junta o deshaz alguno.
            </p>
          )}
          {viajan > TOPE_DE_RENGLONES_POR_PARTIDA && (
            <p role="alert" className="text-xs font-semibold text-destructive">
              Esta prenda lleva {viajan} combinaciones de talla y grupo; el pedido admite{" "}
              {TOPE_DE_RENGLONES_POR_PARTIDA} por prenda. Junta grupos o captura la prenda otra vez.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
