import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Layers, X } from "lucide-react";
import type { Partida } from "@/lib/calculo";
import { usePedido } from "@/lib/pedido-erp";
import { abrirEnDonde } from "@/lib/resolver-alarma";
import { textoDeLoQueSeEdita } from "./PersonalizarPorGrupos";
import { posicionDeClave } from "@/lib/mapa-de-posiciones";
import {
  claveDeEdicion,
  tallaEnEdicion,
  tieneGrupos,
} from "@/lib/personalizacion/grupos-de-piezas";
import {
  aplicarTabla,
  clavesDeTexto,
  filasAgrupadas,
  filasDeLaPartida,
  igualParaTodas,
  opcionesDeLogo,
  rellenarHaciaAbajo,
  repartirPegado,
  RENGLONES_POR_PIEZA,
  type FilaDePieza,
} from "@/lib/personalizacion/tabla-de-piezas";

/* «PERSONALIZAR PIEZAS» (comentarios 5, 6, 11 y «quitar Personalizar por
 * grupos» de Diego, 2026-12-28). UN botón en el estudio abre la hoja con todo:
 * la prenda y su personalización (lo que antes era «Prenda: … / Lleva: …»), los
 * grupos por talla (lo que hacía «Personalizar por grupos») y la TABLA DE
 * PIEZAS: una fila por pieza con su logotipo y sus 3 renglones, como hoja de
 * cálculo (Tab/Enter avanzan, pegar desde Excel o WhatsApp reparte solo).
 * La lógica es de `lib/personalizacion/tabla-de-piezas.ts`; aquí sólo se pinta. */

const BOTON_CHICO =
  "min-h-9 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground disabled:opacity-40";

export function PersonalizarPiezas({
  partida,
  partidas,
  cabecera,
}: {
  partida: Partida;
  /** Todo el pedido: los logotipos de las demás prendas también se ofrecen. */
  partidas: readonly Partida[];
  /** La prenda, su personalización y los grupos por talla (lo de antes). */
  cabecera: ReactNode;
}) {
  const [abierta, setAbierta] = useState(false);
  /* Elegir OTRA prenda desde la hoja la cierra: se quiere ver esa prenda en el
   * estudio, no la tabla encima de ella. */
  /* Lo mismo al elegir qué GRUPO se edita (separar o «editar» un grupo): se
   * cierra para bordar ese grupo en la prenda. */
  const llave = `${partida.id}${claveDeEdicion(partida)}`;
  const [deLaPartida, setDeLaPartida] = useState(llave);
  if (deLaPartida !== llave) {
    setDeLaPartida(llave);
    setAbierta(false);
  }
  const conGrupos = partida.renglones.some(tieneGrupos);
  return (
    <>
      <button
        type="button"
        data-testid="personalizar-piezas-abrir"
        onClick={() => setAbierta(true)}
        className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground"
      >
        <Layers aria-hidden className="size-3.5" />
        Personalizar piezas
      </button>
      {/* SIEMPRE A LA VISTA (DEFINIDO 2026-12-09): a qué piezas le cae lo que se
       * ponga en el estudio, también con la hoja cerrada. */}
      {conGrupos && (
        <p
          data-testid="personalizar-piezas-editando"
          role="status"
          className="h-8 shrink-0 rounded-lg border border-primary bg-primary/10 px-2.5 text-xs leading-[30px] font-semibold whitespace-nowrap text-foreground"
        >
          {textoDeLoQueSeEdita(partida)}
        </p>
      )}
      {abierta && (
        <HojaDePiezas
          /* Otra prenda o cambio de grupos desde la cabecera: la tabla se vuelve a leer. */
          key={`${partida.id}${claveDeEdicion(partida)}`}
          partida={partida}
          partidas={partidas}
          cabecera={cabecera}
          onCerrar={() => setAbierta(false)}
        />
      )}
    </>
  );
}

function HojaDePiezas({
  partida,
  partidas,
  cabecera,
  onCerrar,
}: {
  partida: Partida;
  partidas: readonly Partida[];
  cabecera: ReactNode;
  onCerrar: () => void;
}) {
  const { actualizarPartida } = usePedido();
  const claves = useMemo(() => clavesDeTexto(partida), [partida]);
  const [claveTexto, setClaveTexto] = useState<string | null>(claves[0] ?? null);
  const opciones = useMemo(
    () =>
      opcionesDeLogo(
        partida,
        partidas.filter((p) => p.id !== partida.id),
      ),
    [partida, partidas],
  );
  const [filas, setFilas] = useState<FilaDePieza[]>(() => filasDeLaPartida(partida, claveTexto));
  const [sel, setSel] = useState(0);
  const [aviso, setAviso] = useState<string | null>(null);
  const tabla = useRef<HTMLTableElement>(null);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [onCerrar]);

  const cambiarClave = (k: string) => {
    setClaveTexto(k);
    setFilas(filasDeLaPartida(partida, k));
  };
  const escribir = (i: number, j: number, v: string) =>
    setFilas((fs) =>
      fs.map((f, n) =>
        n === i
          ? { ...f, textos: f.textos.map((t, m) => (m === j ? v : t)) as FilaDePieza["textos"] }
          : f,
      ),
    );
  const enfocar = (i: number, j: number) =>
    tabla.current?.querySelector<HTMLInputElement>(`[data-celda="${i}-${j}"]`)?.focus();
  const alTeclear = (e: React.KeyboardEvent<HTMLInputElement>, i: number, j: number) => {
    if (e.key === "Enter") {
      e.preventDefault();
      enfocar(e.shiftKey ? Math.max(0, i - 1) : Math.min(filas.length - 1, i + 1), j);
    }
  };
  const alPegar = (e: React.ClipboardEvent<HTMLInputElement>, i: number, j: number) => {
    const texto = e.clipboardData.getData("text");
    if (!/[\t\r\n]/.test(texto)) return;
    e.preventDefault();
    const r = repartirPegado(filas, texto, i, j);
    setFilas(r.filas);
    setAviso(
      `Se repartieron ${r.escritas} ${r.escritas === 1 ? "celda" : "celdas"} fila por fila` +
        (r.sobran.length > 0
          ? `; ${r.sobran.length} ${r.sobran.length === 1 ? "renglón no tuvo" : "renglones no tuvieron"} pieza: ${r.sobran.join(" · ")}`
          : "."),
    );
  };
  const guardar = () => {
    const r = aplicarTabla(partida, filas, claveTexto, opciones);
    abrirEnDonde(partida.id);
    actualizarPartida(partida.id, {
      renglones: r.renglones,
      grupoEnEdicion: undefined,
    } as unknown as Partial<Partida>);
    if (r.avisos.length > 0) setAviso(r.avisos.join(" "));
    else onCerrar();
  };

  const grupos = filasAgrupadas(filas);
  const vista = filas[sel];
  const nombreDePos = (k: string) =>
    posicionDeClave(k, partida.renglones[0]?.sku ?? "")?.nombre ?? k;
  const sinTexto = claveTexto === null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Personalizar piezas"
      data-testid="personalizar-piezas"
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-foreground/40 p-3"
    >
      <div className="flex w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-[var(--elevacion-4)]">
        <header className="flex items-center gap-3 border-b border-border px-4 py-2">
          <h2 className="text-base font-semibold text-foreground">Personalizar piezas</h2>
          <span className="text-xs text-muted-foreground">
            {partida.descripcion} · {filas.length} {filas.length === 1 ? "pieza" : "piezas"} ·{" "}
            {grupos.length}{" "}
            {grupos.length === 1 ? "combinación distinta" : "combinaciones distintas"}
          </span>
          <button
            type="button"
            data-testid="personalizar-piezas-cerrar"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="ml-auto grid size-9 place-items-center rounded-lg border border-border"
          >
            <X aria-hidden className="size-4" />
          </button>
        </header>

        <div className="flex flex-wrap items-start gap-2 border-b border-border px-4 py-2">
          {cabecera}
        </div>

        <div className="flex min-h-0 flex-1 gap-3 p-3">
          <div className="min-h-0 flex-1 overflow-auto">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5 font-semibold text-foreground">
                Texto en
                <select
                  data-testid="piezas-posicion-texto"
                  value={claveTexto ?? ""}
                  disabled={claves.length === 0}
                  onChange={(e) => cambiarClave(e.target.value)}
                  className="min-h-9 rounded-lg border border-border bg-card px-2"
                >
                  {claves.length === 0 && <option value="">Sin texto en la prenda</option>}
                  {claves.map((k) => (
                    <option key={k} value={k}>
                      {nombreDePos(k)}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                data-testid="piezas-igual-todas"
                className={BOTON_CHICO}
                onClick={() =>
                  setFilas((f) =>
                    [0, 1, 2].reduce(
                      (a, j) => igualParaTodas(a, sel, j),
                      igualParaTodas(f, sel, "logo"),
                    ),
                  )
                }
              >
                Igual para todas (como la pieza {sel + 1})
              </button>
              <button
                type="button"
                data-testid="piezas-rellenar-abajo"
                className={BOTON_CHICO}
                onClick={() =>
                  setFilas((f) =>
                    [0, 1, 2].reduce(
                      (a, j) => rellenarHaciaAbajo(a, sel, j),
                      rellenarHaciaAbajo(f, sel, "logo"),
                    ),
                  )
                }
              >
                Rellenar hacia abajo
              </button>
              <span className="text-muted-foreground">
                Pega una columna de Excel o una lista de WhatsApp en cualquier celda: se reparte
                sola.
              </span>
            </div>
            {sinTexto && (
              <p
                data-testid="piezas-sin-texto"
                className="mb-2 rounded-lg border border-border bg-muted px-3 py-2 text-xs text-foreground"
              >
                Para escribir textos por pieza, primero pon un texto en la prenda («+ Texto»): de
                ahí salen la posición, la letra y el hilo. Los logotipos sí se pueden asignar ya.
              </p>
            )}
            <table
              ref={tabla}
              data-testid="tabla-de-piezas"
              className="w-full border-collapse text-sm"
            >
              <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-1 py-1">Pieza</th>
                  <th className="px-1 py-1">Talla</th>
                  <th className="px-1 py-1">Logotipo</th>
                  {Array.from({ length: RENGLONES_POR_PIEZA }, (_, j) => (
                    <th key={j} className="px-1 py-1">
                      Renglón {j + 1}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map((f, i) => (
                  <tr
                    key={i}
                    data-testid={`pieza-${i + 1}`}
                    onFocusCapture={() => setSel(i)}
                    className={i === sel ? "bg-primary/10" : ""}
                  >
                    <td className="px-1 py-0.5 font-semibold tabular-nums">{i + 1}</td>
                    <td className="px-1 py-0.5">{f.talla}</td>
                    <td className="px-1 py-0.5">
                      <select
                        data-testid={`pieza-${i + 1}-logo`}
                        value={f.logo ?? ""}
                        onChange={(e) =>
                          setFilas((fs) =>
                            fs.map((x, n) =>
                              n === i ? { ...x, logo: e.target.value || null } : x,
                            ),
                          )
                        }
                        className="min-h-9 w-full rounded-md border border-border bg-card px-1"
                      >
                        <option value="">Sin logotipo</option>
                        {opciones.map((o) => (
                          <option key={o.llave} value={o.llave}>
                            {o.letra} ·{" "}
                            {o.nombre.length > 24 ? `${o.nombre.slice(0, 24)}…` : o.nombre}
                          </option>
                        ))}
                      </select>
                    </td>
                    {f.textos.map((t, j) => (
                      <td key={j} className="px-1 py-0.5">
                        <input
                          data-celda={`${i}-${j}`}
                          data-testid={`pieza-${i + 1}-renglon-${j + 1}`}
                          value={t}
                          disabled={sinTexto}
                          onChange={(e) => escribir(i, j, e.target.value)}
                          onKeyDown={(e) => alTeclear(e, i, j)}
                          onPaste={(e) => alPegar(e, i, j)}
                          className="min-h-9 w-full rounded-md border border-border bg-card px-2"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <aside className="w-64 shrink-0 space-y-3 overflow-auto">
            <div data-testid="piezas-vista" className="rounded-xl border border-border p-3">
              <p className="text-xs text-muted-foreground">
                Pieza {sel + 1} · {vista?.talla}
                {vista?.logo
                  ? ` · logotipo ${opciones.find((o) => o.llave === vista.logo)?.letra ?? ""}`
                  : ""}
              </p>
              <div className="mt-2 rounded-lg bg-muted px-3 py-4 text-center font-semibold leading-tight text-foreground">
                {(vista?.textos ?? [])
                  .filter((t) => t.trim())
                  .map((t, j) => (
                    <div key={j}>{t}</div>
                  ))}
                {(vista?.textos ?? []).every((t) => !t.trim()) && (
                  <span className="text-xs font-normal text-muted-foreground">Sin texto</span>
                )}
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Los 3 renglones van juntos, como un solo bloque, en{" "}
                {claveTexto ? nombreDePos(claveTexto) : "—"}. La medida real la sigue dando el
                estudio.
              </p>
            </div>
            <div className="rounded-xl border border-border p-3 text-xs">
              <p className="font-semibold text-foreground">Así se agrupan</p>
              <ul data-testid="piezas-agrupadas" className="mt-1 space-y-0.5 text-muted-foreground">
                {grupos.map((g, k) => (
                  <li key={k}>
                    {g.piezas} × {g.fila.talla}
                    {g.fila.logo
                      ? ` · ${opciones.find((o) => o.llave === g.fila.logo)?.letra ?? "?"}`
                      : ""}
                    {g.fila.textos.some((t) => t.trim())
                      ? ` · ${g.fila.textos.filter((t) => t.trim()).join(" / ")}`
                      : ""}
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>

        <footer className="flex items-center gap-3 border-t border-border px-4 py-2">
          {aviso && (
            <p
              role="status"
              data-testid="piezas-aviso"
              className="min-w-0 flex-1 text-xs text-foreground"
            >
              {aviso}
            </p>
          )}
          <button
            type="button"
            data-testid="personalizar-piezas-aplicar"
            onClick={guardar}
            className="ml-auto min-h-11 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground"
          >
            Aplicar a las {filas.length} piezas
          </button>
        </footer>
      </div>
    </div>
  );
}
