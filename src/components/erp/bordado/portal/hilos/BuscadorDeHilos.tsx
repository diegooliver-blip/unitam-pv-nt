import { useDeferredValue, useId, useMemo, useRef, useState } from "react";
import { buscarHilo } from "@/lib/hilos-mapa";
import { CATALOGO_PARA_BUSCAR, nombreDelHilo, type HiloDelCatalogo } from "@/lib/catalogo-hilos";

/* EL BUSCADOR DEL CATÁLOGO. Filtra por nombre, clave IRIS o alias en español
 * (`buscarHilo`, orden del ERP). Cuadrícula de miniaturas: el color del hilo es
 * dato de producto y se pinta tal cual; si el catálogo no trae su color, la
 * miniatura lo dice en vez de inventar uno. Teclado: flechas y Enter. */

const MAXIMO_A_LA_VISTA = 48;
const COLUMNAS = 4;

type Props = {
  activo: string | null;
  enElMapa: ReadonlySet<string>;
  onElegir(h: HiloDelCatalogo): void;
  onAgregar(h: HiloDelCatalogo): void;
  /** Motivo por el que no se puede agregar (reglas del ERP), o null. */
  motivoDe(h: HiloDelCatalogo): string | null;
};

export function BuscadorDeHilos({ activo, enElMapa, onElegir, onAgregar, motivoDe }: Props) {
  const [texto, setTexto] = useState("");
  const termino = useDeferredValue(texto);
  const [foco, setFoco] = useState(0);
  const lista = useRef<HTMLUListElement>(null);
  const id = useId();
  const todos = useMemo(() => buscarHilo(CATALOGO_PARA_BUSCAR, termino), [termino]);
  const vista = todos.slice(0, MAXIMO_A_LA_VISTA);
  const enFoco = vista[Math.min(foco, vista.length - 1)];

  const teclas = (e: React.KeyboardEvent) => {
    const paso =
      e.key === "ArrowRight"
        ? 1
        : e.key === "ArrowLeft"
          ? -1
          : e.key === "ArrowDown"
            ? COLUMNAS
            : e.key === "ArrowUp"
              ? -COLUMNAS
              : 0;
    if (paso !== 0) {
      e.preventDefault();
      const n = Math.max(0, Math.min(vista.length - 1, foco + paso));
      setFoco(n);
      lista.current
        ?.querySelector(`[data-i="${n}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }
    if (e.key === "Enter" && enFoco) {
      e.preventDefault();
      if (!enElMapa.has(enFoco.clave) && !motivoDe(enFoco)) onAgregar(enFoco);
      else onElegir(enFoco);
    }
  };

  const motivoFoco = enFoco && !enElMapa.has(enFoco.clave) ? motivoDe(enFoco) : null;

  return (
    <section className="hl-buscador" aria-labelledby={`${id}-t`} data-testid="hilos-buscador">
      <h3 id={`${id}-t`} className="hl-h3">
        Buscar en el catálogo
      </h3>
      <input
        type="search"
        className="hl-campo"
        placeholder="Nombre, clave o color (rojo, 1018…)"
        aria-label="Buscar hilo por nombre, clave o color"
        aria-controls={`${id}-l`}
        aria-activedescendant={enFoco ? `${id}-o-${enFoco.clave}` : undefined}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setFoco(0);
        }}
        onKeyDown={teclas}
        data-testid="hilos-buscar"
      />
      <p className="hl-nota" aria-live="polite">
        <span className="tabular-nums">{todos.length}</span> hilos
        {todos.length > MAXIMO_A_LA_VISTA && (
          <>
            {" "}
            · se ven <span className="tabular-nums">{MAXIMO_A_LA_VISTA}</span>, escribe para filtrar
          </>
        )}
      </p>
      <ul
        ref={lista}
        id={`${id}-l`}
        role="listbox"
        aria-label="Hilos del catálogo"
        className="hl-rejilla"
        tabIndex={-1}
        onKeyDown={teclas}
      >
        {vista.map((h, i) => {
          const yaEsta = enElMapa.has(h.clave);
          return (
            <li
              key={h.clave}
              id={`${id}-o-${h.clave}`}
              data-i={i}
              role="option"
              aria-selected={activo === h.clave}
              className="hl-opcion"
              data-foco={i === foco ? "si" : "no"}
              data-activo={activo === h.clave ? "si" : "no"}
              data-testid={`hilo-catalogo-${h.clave}`}
              onClick={() => {
                setFoco(i);
                onElegir(h);
              }}
            >
              <Miniatura rgb={h.rgb} />
              <span className="hl-opcion__clave tabular-nums">{h.clave}</span>
              <span className="hl-opcion__nombre">{nombreDelHilo(h)}</span>
              {h.rgbSospechoso && <span className="hl-sello">Color por confirmar</span>}
              {!h.disponible && <span className="hl-sello">Sin existencia</span>}
              {yaEsta && <span className="hl-sello hl-sello--ok">Ya está</span>}
            </li>
          );
        })}
      </ul>
      {enFoco && (
        <div className="hl-buscador__accion">
          <button
            type="button"
            className="hl-boton hl-boton--primario"
            disabled={enElMapa.has(enFoco.clave) || motivoFoco != null}
            onClick={() => onAgregar(enFoco)}
            data-testid="hilos-agregar"
          >
            {enElMapa.has(enFoco.clave) ? `${enFoco.clave} ya está` : `Agregar ${enFoco.clave}`}
          </button>
          {motivoFoco && (
            <p className="hl-motivo" role="alert" data-testid="hilos-motivo">
              {motivoFoco}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/** La miniatura del hilo: un carrete con su color tal cual, o rayado si el
 *  catálogo no trae color (no se inventa). */
export function Miniatura({ rgb, grande }: { rgb: string; grande?: boolean }) {
  return (
    <span
      className={`hl-carrete${grande ? " hl-carrete--grande" : ""}${rgb ? "" : " hl-carrete--sin"}`}
      aria-hidden="true"
      title={rgb ? undefined : "El catálogo no trae el color de este hilo"}
    >
      <span className="hl-carrete__hilo" style={rgb ? { background: rgb } : undefined} />
    </span>
  );
}
