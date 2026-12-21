import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { LoaderCircle, Search, SearchX, TriangleAlert, X } from "lucide-react";
import {
  buscar,
  partirResaltado,
  prepararIndice,
  type CamposDeBusqueda,
  type Rango,
  type Resaltes,
} from "@/lib/buscador/motor";

/* EL BUSCADOR DE LISTA · componente único (comentario 4 de sucursal, 2026-12-21).
 *
 * Campo arriba con X para borrar; la lista se filtra al escribir y pinta lo que
 * coincidió; con 0 resultados dice qué se buscó y ofrece una salida. Las reglas
 * de búsqueda son las de `src/lib/buscador/motor.ts`, iguales en toda la
 * plataforma. Dos modos:
 *  · local: recibe `items` y los filtra aquí;
 *  · servidor: recibe `consultar(q, signal)`; espera un momento tras la última
 *    tecla, cancela la consulta anterior y enseña «Buscando…» o el error con
 *    «Reintentar».
 * El teclado en pantalla del modo Touch sale solo al enfocar el campo: es un
 * `<input>` normal. */

/** Pinta un texto con sus coincidencias. El color sale de los tokens. */
export function Resaltado({
  texto,
  rangos,
}: {
  texto: string;
  rangos?: readonly Rango[] | undefined;
}) {
  if (!rangos || rangos.length === 0) return <>{texto}</>;
  return (
    <>
      {partirResaltado(texto, rangos).map((t, i) =>
        t.marcado ? (
          <mark key={i} className="rounded-[3px] bg-warning/30 text-inherit">
            {t.texto}
          </mark>
        ) : (
          <span key={i}>{t.texto}</span>
        ),
      )}
    </>
  );
}

export interface RenglonDelBuscador {
  resaltes: Resaltes;
  /** El renglón donde está el cursor del teclado. */
  activo: boolean;
  /** El que ya está elegido. */
  elegido: boolean;
}

export interface TestidsDelBuscador {
  raiz?: string;
  campo?: string;
  borrar?: string;
  lista?: string;
  opcion?: string;
  vacio?: string;
  verMas?: string;
}

export interface PropsDelBuscador<T> {
  /** Modo local: la lista completa, en el orden en que debe salir. */
  items?: readonly T[] | undefined;
  /** Modo servidor: quién responde a lo escrito. Si se da, manda sobre `items`. */
  consultar?: ((q: string, signal: AbortSignal) => Promise<readonly T[]>) | undefined;
  /** Por dónde se encuentra cada elemento. Función estable (fuera del render). */
  campos: (item: T) => CamposDeBusqueda;
  /** Identidad del elemento. Función estable. */
  llave: (item: T) => string;
  onElegir: (item: T) => void;
  /** La `llave` del que ya está elegido. */
  elegida?: string | null | undefined;
  /** Cómo se pinta un renglón. Sin esto: nombre, extras y clave resaltados. */
  renderRenglon?: ((item: T, r: RenglonDelBuscador) => ReactNode) | undefined;
  placeholder?: string | undefined;
  /** Nombre accesible del campo y de la lista. */
  etiqueta: string;
  /** `false` apaga el error de dedo (listas que replican al ERP). */
  tolerancia?: boolean | undefined;
  autoFocus?: boolean | undefined;
  /** Qué hacer cuando no hay resultados («Dar de alta», «Ver todas»…). */
  salida?: { etiqueta: string; onClick: (consulta: string) => void } | undefined;
  /** Cuántos renglones se pintan antes de «Ver más». */
  tope?: number | undefined;
  /** Milisegundos de espera tras la última tecla (modo servidor). */
  esperaMs?: number | undefined;
  /** Mínimo de letras para preguntarle al servidor. */
  minimoDeLetras?: number | undefined;
  testids?: TestidsDelBuscador | undefined;
  className?: string | undefined;
  /** Clases de la lista (alto máximo, etc.). */
  claseDeLista?: string | undefined;
}

const SIN_RESALTES: Resaltes = { nombre: [], clave: [], extras: [] };
const TOPE = 200;
const SIN_ITEMS: readonly unknown[] = [];

type EstadoDelServidor<T> =
  | { tipo: "quieto"; items: readonly T[] }
  | { tipo: "buscando"; items: readonly T[] }
  | { tipo: "error"; items: readonly T[] };

export function BuscadorDeLista<T>({
  items,
  consultar,
  campos,
  llave,
  onElegir,
  elegida,
  renderRenglon,
  placeholder,
  etiqueta,
  tolerancia,
  autoFocus = false,
  salida,
  tope = TOPE,
  esperaMs = 180,
  minimoDeLetras = 1,
  testids = {},
  className = "",
  claseDeLista = "max-h-72",
}: PropsDelBuscador<T>) {
  const id = useId();
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(0);
  const [visibles, setVisibles] = useState(tope);
  const [intento, setIntento] = useState(0);
  const [remoto, setRemoto] = useState<EstadoDelServidor<T>>({ tipo: "quieto", items: [] });
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const enServidor = Boolean(consultar);
  const consulta = q.trim();

  /* MODO SERVIDOR: espera corta, cancela la anterior, y sólo cuenta la última. */
  useEffect(() => {
    if (!consultar) return;
    if (consulta.length < minimoDeLetras) {
      setRemoto({ tipo: "quieto", items: [] });
      return;
    }
    const corte = new AbortController();
    setRemoto((r) => ({ tipo: "buscando", items: r.items }));
    const reloj = setTimeout(() => {
      consultar(consulta, corte.signal).then(
        (r) => !corte.signal.aborted && setRemoto({ tipo: "quieto", items: r }),
        () => !corte.signal.aborted && setRemoto((r) => ({ tipo: "error", items: r.items })),
      );
    }, esperaMs);
    return () => {
      clearTimeout(reloj);
      corte.abort();
    };
  }, [consulta, intento, consultar, esperaMs, minimoDeLetras]);

  const locales = items ?? (SIN_ITEMS as readonly T[]);
  const fuente = consultar ? remoto.items : locales;
  const indice = useMemo(() => prepararIndice(fuente, { campos }), [fuente, campos]);
  const resultados = useMemo(() => {
    const hallados = buscar(indice, consulta, { tolerancia });
    if (!enServidor) return hallados;
    /* El servidor ya filtró y ordenó: aquí sólo se pinta lo que coincide. */
    const porPosicion = new Map(hallados.map((h) => [h.posicion, h.resaltes]));
    return fuente.map((item, posicion) => ({
      item,
      posicion,
      resaltes: porPosicion.get(posicion) ?? SIN_RESALTES,
    }));
  }, [indice, consulta, tolerancia, enServidor, fuente]);

  useEffect(() => {
    setCursor(0);
    setVisibles(tope);
    if (lista.current) lista.current.scrollTop = 0;
  }, [consulta, tope]);

  const pintados = resultados.slice(0, visibles);
  const faltan = resultados.length - pintados.length;
  const idDe = (i: number) => `${id}-op-${i}`;

  useEffect(() => {
    document.getElementById(idDe(cursor))?.scrollIntoView?.({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor]);

  const borrar = () => {
    setQ("");
    campo.current?.focus();
  };

  const alTeclear = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = pintados.length;
      if (n > 0) setCursor((c) => (c + (e.key === "ArrowDown" ? 1 : n - 1)) % n);
    } else if (e.key === "Home" && pintados.length > 0) {
      e.preventDefault();
      setCursor(0);
    } else if (e.key === "End" && pintados.length > 0) {
      e.preventDefault();
      setCursor(pintados.length - 1);
    } else if (e.key === "Enter") {
      const r = pintados[cursor];
      if (r) {
        e.preventDefault();
        onElegir(r.item);
      }
    } else if (e.key === "Escape" && q) {
      e.preventDefault();
      e.stopPropagation();
      setQ("");
    }
  };

  const buscando = enServidor && remoto.tipo === "buscando";
  const conError = enServidor && remoto.tipo === "error";
  const esperaLetras = enServidor && consulta.length < minimoDeLetras;
  const sinResultados = !buscando && !conError && !esperaLetras && resultados.length === 0;

  return (
    <div
      className={className}
      data-testid={testids.raiz}
      data-buscador={enServidor ? "servidor" : "local"}
    >
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          ref={campo}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={`${id}-lista`}
          aria-autocomplete="list"
          aria-activedescendant={pintados.length > 0 ? idDe(cursor) : undefined}
          aria-label={etiqueta}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          autoFocus={autoFocus}
          data-testid={testids.campo}
          value={q}
          onChange={(ev) => setQ(ev.target.value)}
          onKeyDown={alTeclear}
          placeholder={placeholder}
          className="min-h-11 w-full rounded-xl border border-border bg-card pr-12 pl-9 text-[13px] text-foreground"
        />
        {buscando && (
          <LoaderCircle
            className="pointer-events-none absolute top-1/2 right-12 size-4 -translate-y-1/2 animate-spin text-muted-foreground"
            aria-hidden
          />
        )}
        {q !== "" && (
          <button
            type="button"
            onClick={borrar}
            aria-label="Borrar lo escrito"
            data-testid={testids.borrar}
            className="press absolute top-0 right-0 grid size-11 place-items-center rounded-xl text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {buscando
          ? "Buscando…"
          : conError
            ? "No se pudo buscar."
            : consulta
              ? `${resultados.length} ${resultados.length === 1 ? "resultado" : "resultados"}`
              : ""}
      </p>

      {conError && (
        <div
          className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-[13px] text-foreground"
          role="alert"
        >
          <TriangleAlert className="size-4 shrink-0 text-destructive" aria-hidden />
          <span className="min-w-0 flex-1">No se pudo buscar. Revisa la conexión.</span>
          <button
            type="button"
            onClick={() => setIntento((n) => n + 1)}
            className="press min-h-11 rounded-xl border border-border px-3 text-[13px] font-semibold text-foreground hover:bg-secondary"
          >
            Reintentar
          </button>
        </div>
      )}

      {buscando && resultados.length === 0 && (
        <p className="mt-2 px-3 py-3 text-[13px] text-muted-foreground">Buscando…</p>
      )}

      {sinResultados && (
        <div
          className="mt-2 flex flex-col items-center gap-2 rounded-xl bg-card px-3 py-4 text-center"
          data-testid={testids.vacio}
        >
          <SearchX className="size-5 text-muted-foreground" aria-hidden />
          <p className="text-[13px] font-semibold text-foreground">
            {consulta ? (
              <>
                Nada con «<span className="break-all">{consulta}</span>»
              </>
            ) : (
              "No hay nada en esta lista"
            )}
          </p>
          {consulta && (
            <p className="text-[12px] text-muted-foreground">
              Prueba con otra palabra, con menos letras o con la clave.
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            {consulta && (
              <button
                type="button"
                onClick={borrar}
                className="press min-h-11 rounded-xl border border-border px-3 text-[13px] font-semibold text-foreground hover:bg-secondary"
              >
                Borrar y ver todo
              </button>
            )}
            {salida && (
              <button
                type="button"
                onClick={() => salida.onClick(consulta)}
                className="press min-h-11 rounded-xl border border-azure px-3 text-[13px] font-semibold text-azure hover:bg-azure-soft"
              >
                {salida.etiqueta}
              </button>
            )}
          </div>
        </div>
      )}

      <ul
        ref={lista}
        id={`${id}-lista`}
        role="listbox"
        aria-label={etiqueta}
        aria-busy={buscando}
        data-testid={testids.lista}
        hidden={pintados.length === 0}
        className={`mt-2 space-y-1 overflow-y-auto overscroll-contain transition-opacity ${
          buscando ? "opacity-60" : "opacity-100"
        } ${claseDeLista}`}
      >
        {pintados.map((r, i) => {
          const k = llave(r.item);
          const elegido = elegida != null && k === elegida;
          const activo = i === cursor;
          const c = renderRenglon ? null : campos(r.item);
          return (
            <li key={k} role="presentation">
              <button
                type="button"
                id={idDe(i)}
                role="option"
                aria-selected={elegido}
                tabIndex={-1}
                data-testid={testids.opcion}
                data-llave={k}
                data-activo={activo || undefined}
                onClick={() => onElegir(r.item)}
                onPointerMove={() => cursor !== i && setCursor(i)}
                className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-[13px] text-foreground ${
                  elegido ? "bg-azure-soft font-semibold ring-1 ring-azure" : "bg-card"
                } ${activo && !elegido ? "bg-azure-soft" : ""}`}
              >
                {renderRenglon
                  ? renderRenglon(r.item, { resaltes: r.resaltes, activo, elegido })
                  : c && (
                      <>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">
                            <Resaltado texto={c.nombre} rangos={r.resaltes.nombre} />
                          </span>
                          {c.extras?.[0] && (
                            <span className="block truncate text-[11px] text-muted-foreground">
                              <Resaltado texto={c.extras[0]} rangos={r.resaltes.extras[0]} />
                            </span>
                          )}
                        </span>
                        {c.clave && (
                          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                            <Resaltado texto={c.clave} rangos={r.resaltes.clave} />
                          </span>
                        )}
                      </>
                    )}
              </button>
            </li>
          );
        })}
        {faltan > 0 && (
          <li role="presentation">
            <button
              type="button"
              data-testid={testids.verMas}
              onClick={() => setVisibles((v) => v + tope)}
              className="press min-h-11 w-full rounded-lg border border-border bg-card px-3 text-[13px] font-semibold text-azure hover:bg-azure-soft"
            >
              Ver {Math.min(faltan, tope)} más · quedan {faltan}
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}
