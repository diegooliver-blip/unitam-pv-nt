import { useEffect, useState } from "react";
import { RefreshCw, TriangleAlert, X } from "lucide-react";
import { MarcaDemo } from "@/components/MarcaDemo";
import { usePedido } from "@/lib/pedido-erp";
import type { Eleccion, Partida } from "@/lib/calculo";
import { renglonesPorGrupo, tieneGrupos } from "@/lib/personalizacion/grupos-de-piezas";
import { nombreDeLogo } from "@/lib/logos-norte-url";
import {
  buscarLogotipos,
  logotiposDelCliente,
  type LogotipoDelIndice,
} from "@/server/logotipos/catalogo";
import {
  cargosDeRecodificacion,
  conPrecio,
  observacionDeRecodificacion,
  textoDelCargo,
  type Recodificar,
} from "@/lib/erp/recodificacion";
import { cargoDigitalizacion, formatoMXN, listaValida } from "@/lib/precios";
import {
  recodificarDe,
  useEvaluacionDeRecodificacion,
} from "@/components/erp/bordado/AvisoDeRecodificacion";
import { CargandoEnLinea } from "../../estados/Cargando";
import { EstadoVacio } from "../../estados/EstadoVacio";
import { sucursalDelEnvio } from "@/lib/erp/identidad";

/* LOGOTIPOS POR PRENDA Y POSICIÓN EN EL RESUMEN (Diego, 2026-10-06).
 *
 * Se AGREGA debajo de las opciones desplegadas de cada prenda; no quita nada.
 * Cada bordado con logotipo trae una × que abre el selector («Logotipos del
 * cliente» / «Buscar en todos los digitalizados»). El logotipo elegido va en
 * esa posición de esa prenda y, si se marcan, en otras prendas y posiciones
 * que ya llevan bordado: una celda (prenda, posición) = un logotipo, se
 * REEMPLAZA el que tenía, nunca se agrega una posición fuera del catálogo de
 * la prenda. Nunca marca `generado: true`: `setEleccion` lo baja y la firma
 * cae sola (`firmadoSobre`).
 *
 * Un logotipo de otra sucursal pide recodificar (`recodificacion.ts`); con
 * «Recodificar y usar» la elección lleva `recodificar` y el cargo sale en la
 * nota: digitalización LG012A/LG013A a precio de lista (Diego, 2026-10-16). La
 * dueña ya no se fija a "NORTE": sale de la ficha del ERP. */

type Celda = { partidaId: string; posicion: string; etiqueta: string };

const esLogo = (e: Eleccion) => e.modo === "imagen" && Boolean(e.logo || e.logoNombre);

function posicionesConLogo(p: Partida): Map<string, Eleccion> {
  const m = new Map<string, Eleccion>();
  for (const r of p.renglones) {
    if (r.cantidad <= 0) continue;
    for (const [pos, e] of Object.entries(r.elecciones))
      if (esLogo(e) && !m.has(pos)) m.set(pos, e);
  }
  return m;
}

export function LogotiposPorPrenda({ partida }: { partida: Partida }) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const { lista } = usePedido().encabezado;
  const posiciones = [...posicionesConLogo(partida)];
  if (posiciones.length === 0) return null;
  return (
    <div className="mt-2 border-t border-border pt-2" data-testid="logotipos-por-prenda">
      <p className="text-[11px] font-semibold text-muted-foreground">Logotipo de cada posición</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {posiciones.map(([pos, e]) => (
          <li
            key={pos}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-card pl-3 text-xs"
          >
            <span className="font-semibold">{pos}</span>
            <span className="text-muted-foreground">· {nombreDeLogo(e.logo, e.logoNombre)}</span>
            {e.recodificar && (
              <span className="font-semibold text-warning-foreground">· recodificar</span>
            )}
            <button
              type="button"
              aria-label={`Cambiar el logotipo de ${pos}`}
              onClick={() => setAbierta(abierta === pos ? null : pos)}
              className="press inline-grid size-11 place-items-center text-muted-foreground"
            >
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      {/* Con grupos de piezas (2026-12-09) el aviso cuenta también los
       * logotipos de los grupos apartados; sin grupos, lo de siempre. */}
      {conPrecio(
        cargosDeRecodificacion(
          partida.renglones.some(tieneGrupos)
            ? renglonesPorGrupo(partida.renglones)
                .filter((r) => r.cantidad > 0)
                .flatMap((r) => Object.values(r.elecciones).filter(esLogo))
            : posicionesConLogo(partida).values(),
        ),
        (imp) => cargoDigitalizacion(listaValida(lista), imp),
      ).map((c) => (
        <p
          key={c.cveLogo}
          className="mt-1 text-[11px] font-semibold text-warning-foreground"
          data-testid="cargo-recodificacion"
        >
          {textoDelCargo(c)} {formatoMXN(c.monto ?? 0)}
        </p>
      ))}
      {abierta && (
        <SelectorDeLogotipo
          partida={partida}
          posicion={abierta}
          onCerrar={() => setAbierta(null)}
        />
      )}
    </div>
  );
}

function SelectorDeLogotipo({
  partida,
  posicion,
  onCerrar,
}: {
  partida: Partida;
  posicion: string;
  onCerrar: () => void;
}) {
  const { partidas, encabezado, setEleccion } = usePedido();
  const [pestana, setPestana] = useState<"cliente" | "todos">("cliente");
  const [q, setQ] = useState("");
  const [filas, setFilas] = useState<LogotipoDelIndice[] | null>(null);
  const [elegido, setElegido] = useState<LogotipoDelIndice | null>(null);
  const [destinos, setDestinos] = useState<Set<string>>(
    () => new Set([`${partida.id}|${posicion}`]),
  );

  useEffect(() => {
    let vivo = true;
    setFilas(null);
    const cliente = encabezado.cliente.trim();
    const pedir =
      pestana === "cliente"
        ? cliente.length >= 3
          ? logotiposDelCliente({ data: { cliente: cliente.slice(0, 200) } })
          : Promise.resolve({ filas: [] })
        : q.trim().length >= 2
          ? buscarLogotipos({ data: { q: q.trim().slice(0, 80), limite: 30 } })
          : Promise.resolve({ filas: [] });
    pedir.then((r) => vivo && setFilas(r.filas)).catch(() => vivo && setFilas([]));
    return () => {
      vivo = false;
    };
  }, [pestana, q, encabezado.cliente]);

  const celdas: Celda[] = partidas.flatMap((p) =>
    [...posicionesConLogo(p).keys()].map((pos) => ({
      partidaId: p.id,
      posicion: pos,
      etiqueta: `${p.descripcion} · ${pos}`,
    })),
  );

  /* La dueña sale de la ficha del ERP (bridge, sólo SELECT); sin ERP, del
   * origen del índice, dicho en pantalla (AvisoDeRecodificacion.tsx). */
  const { evaluacion: ev } = useEvaluacionDeRecodificacion(
    elegido?.clave ?? null,
    sucursalDelEnvio(),
    encabezado.lista,
  );

  const aplicar = (recodificar: Recodificar | null) => {
    if (!elegido) return;
    for (const k of destinos) {
      const [pid, pos] = k.split("|") as [string, string];
      const p = partidas.find((x) => x.id === pid);
      const r = p?.renglones.find((x) => x.cantidad > 0 && x.elecciones[pos]);
      if (!p || !r) continue;
      setEleccion(pid, r.sku, pos, {
        modo: "imagen",
        logo: elegido.clave,
        logoNombre: elegido.descripcion,
        arteDelCliente: false,
        recodificar,
        /* De esta sucursal: se anota cuál (2026-12-09, `ligaDe`). */
        logoDeSucursal:
          !recodificar && ev?.tipo === "misma-sucursal" && ev.deSucursal
            ? { clave: elegido.clave, sucursal: ev.deSucursal.trim().toUpperCase() }
            : null,
      });
    }
    onCerrar();
  };

  const pestanaCls = (activa: boolean) =>
    `press min-h-11 rounded-lg border px-3 text-xs font-bold ${
      activa
        ? "border-primary bg-brand-100 text-primary"
        : "border-border bg-card text-muted-foreground"
    }`;

  return (
    <div
      className="mt-2 rounded-xl border border-border bg-secondary p-3"
      data-testid="selector-de-logotipo"
    >
      <div className="flex flex-wrap gap-1.5" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={pestana === "cliente"}
          className={pestanaCls(pestana === "cliente")}
          onClick={() => setPestana("cliente")}
        >
          Logotipos del cliente
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={pestana === "todos"}
          className={pestanaCls(pestana === "todos")}
          onClick={() => setPestana("todos")}
        >
          Buscar en todos los digitalizados
        </button>
      </div>
      {pestana === "todos" && (
        <input
          value={q}
          onChange={(ev) => setQ(ev.target.value)}
          placeholder="Clave o descripción (p. ej. IMSS)"
          className="mt-2 min-h-11 w-full rounded-lg border border-border bg-card px-3 text-sm"
        />
      )}
      <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
        {filas === null && (
          <li>
            <CargandoEnLinea className="text-xs" texto="Buscando…" />
          </li>
        )}
        {filas?.length === 0 && (
          <li>
            <EstadoVacio
              compacto
              titulo={
                pestana === "cliente"
                  ? "Sin logotipos a nombre de este cliente."
                  : "Escribe al menos 2 letras."
              }
            />
          </li>
        )}
        {filas?.map((f) => (
          <li key={f.clave}>
            <button
              type="button"
              aria-pressed={elegido?.clave === f.clave}
              onClick={() => setElegido(f)}
              className={`press flex min-h-11 w-full items-center justify-between rounded-lg border px-3 text-left text-xs ${
                elegido?.clave === f.clave ? "border-primary bg-brand-100" : "border-border bg-card"
              }`}
            >
              <span className="font-semibold">{f.descripcion}</span>
              <span className="text-muted-foreground">{f.clave}</span>
            </button>
          </li>
        ))}
      </ul>

      {elegido && (
        <fieldset className="mt-3">
          <legend className="text-[11px] font-semibold text-muted-foreground">
            Aplicar también en (prenda · posición)
          </legend>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {celdas.map((c) => {
              const k = `${c.partidaId}|${c.posicion}`;
              const on = destinos.has(k);
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setDestinos((s) => {
                      const n = new Set(s);
                      if (on) n.delete(k);
                      else n.add(k);
                      return n;
                    })
                  }
                  className={pestanaCls(on)}
                >
                  {c.etiqueta}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {elegido && ev && ev.tipo !== "misma-sucursal" && ev.tipo !== "bloqueado" && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-warning-foreground/40 bg-card p-3 text-xs"
        >
          <p className="flex items-start gap-1.5 font-semibold text-warning-foreground">
            <TriangleAlert className="mt-px size-3.5 shrink-0" />
            {ev.motivo}
            {ev.cargo && ` · sin costo (${ev.cargo.articulo} $0.00)`}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={destinos.size === 0}
              onClick={() =>
                aplicar(
                  recodificarDe(
                    ev,
                    elegido.clave,
                    ev.deSucursal,
                    observacionDeRecodificacion(elegido.clave, ev.deSucursal),
                    sucursalDelEnvio(),
                  ),
                )
              }
              className="press inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-primary bg-primary px-3 font-bold text-primary-foreground"
            >
              <RefreshCw className="size-4" />
              Recodificar y usar
            </button>
            <button
              type="button"
              onClick={onCerrar}
              className="press min-h-11 rounded-lg border border-border bg-card px-3 font-semibold"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
      {elegido && ev?.tipo === "bloqueado" && (
        <p role="alert" className="mt-3 text-xs font-semibold text-destructive">
          {ev.motivo}
        </p>
      )}
      {elegido && ev?.tipo === "misma-sucursal" && (
        <button
          type="button"
          disabled={destinos.size === 0}
          onClick={() => aplicar(null)}
          className="press mt-3 min-h-11 rounded-lg border border-primary bg-primary px-3 text-xs font-bold text-primary-foreground"
        >
          Usar este logotipo
        </button>
      )}
    </div>
  );
}
