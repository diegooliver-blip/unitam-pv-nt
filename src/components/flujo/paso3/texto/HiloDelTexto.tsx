import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { cveColorDelErp, nombreDelHilo, type HiloDelCatalogo } from "@/lib/catalogo-hilos";
import { HILOS_DEL_ESTUDIO } from "@/lib/hilos-mapa";
import {
  buscarHiloDeTexto,
  descripcionDelHilo,
  hilosMasUsados,
} from "@/lib/bordado/buscar-hilo-de-texto";
import { useHilosDeTextoDelCliente } from "@/lib/erp/bridge-cliente";
import { usePedido } from "@/lib/pedido-erp";
import "./hilo-del-texto.css";

/* EL HILO DEL TEXTO, CON BUSCADOR Y DESCRIPCIÓN (orden de Diego, 2026-12-09:
 * «agrega un buscador… con el código y nombre… cuando se identifica al cliente
 * que también se carguen los colores de hilos que más utiliza… ahorita sólo se
 * ve el círculo; necesito una mini descripción en cada color»).
 *
 *  1. «Los que más usa este cliente»: sólo si el ERP le conoce textos bordados
 *     (`/erp/cliente/:clave/hilos-de-texto`); sin historial, sin bridge o con
 *     un bridge sin la ruta, la fila no existe.
 *  2. Buscador: la regla del ERP (clave o nombre, por contención;
 *     `src/lib/bordado/buscar-hilo-de-texto.ts`).
 *  3. Cada color: círculo + clave + nombre. El elegido, con anillo y palomita.
 *
 * El catálogo y su orden no cambian (los del estudio de hilos, DEFINIDO
 * 2026-11-24): sin escribir nada se ven todos, en el mismo orden. */

const sePuedeElegir = (h: HiloDelCatalogo) => h.disponible && cveColorDelErp(h.clave) != null;

function Pastilla({
  h,
  elegido,
  onElegir,
  veces,
}: {
  h: HiloDelCatalogo;
  elegido: boolean;
  onElegir: (clave: string) => void;
  /** Sólo en «los que más usa»: renglones bordados con ese color. */
  veces?: number;
}) {
  const d = descripcionDelHilo(h);
  const nombre = nombreDelHilo(h);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={elegido}
      aria-label={`${nombre} · ${h.clave}`}
      title={
        veces == null
          ? `${nombre} · ${h.clave}`
          : `${nombre} · ${h.clave} · ${veces} ${veces === 1 ? "texto" : "textos"} en sus pedidos`
      }
      data-clave={h.clave}
      data-nombre={nombre}
      disabled={!sePuedeElegir(h)}
      onClick={() => onElegir(h.clave)}
      className="press tc-hilo-chip"
    >
      <span aria-hidden className="tc-hilo-chip__color" style={{ background: h.rgb }} />
      <span className="tc-hilo-chip__texto">
        <span className="tc-hilo-chip__clave tabular-nums">{d.clave}</span>
        <span className="tc-hilo-chip__nombre">{d.nombre}</span>
      </span>
    </button>
  );
}

export function HiloDelTexto({
  n,
  valor,
  onElegir,
}: {
  /** Renglón del texto (1, 2 o 3). */
  n: 1 | 2 | 3;
  /** Clave IRIS elegida, o null. */
  valor: string | null;
  onElegir: (clave: string) => void;
}) {
  const [busca, setBusca] = useState("");
  const { encabezado } = usePedido();
  const cliente = encabezado.clienteClave.trim().toUpperCase();
  const usos = useHilosDeTextoDelCliente(cliente || null);
  const frecuentes = useMemo(() => hilosMasUsados(usos), [usos]);
  const lista = useMemo(() => buscarHiloDeTexto(busca), [busca]);

  return (
    <div className="tc-hilo mt-2">
      {frecuentes.length > 0 && (
        <div
          className="tc-hilo-frecuentes"
          role="radiogroup"
          aria-label={`Hilos que más usa este cliente, renglón ${n}`}
          data-testid={`hilos-del-cliente-${n}`}
        >
          <span className="tc-hilo-frecuentes__titulo">Los que más usa este cliente</span>
          <div className="tc-hilo-fila">
            {frecuentes.map((f) => (
              <Pastilla
                key={f.hilo.clave}
                h={f.hilo}
                elegido={f.hilo.clave === valor}
                onElegir={onElegir}
                veces={f.renglones}
              />
            ))}
          </div>
        </div>
      )}
      <label className="tc-hilo-busca">
        <Search aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Busca el hilo: clave o nombre (1018, rojo…)"
          aria-label={`Buscar el color del hilo del renglón ${n} por clave o nombre`}
          data-testid={`buscar-hilo-${n}`}
          autoComplete="off"
        />
        {busca.trim() !== "" && (
          <span className="tc-hilo-busca__cuantos tabular-nums" aria-live="polite">
            {lista.length} de {HILOS_DEL_ESTUDIO.length}
          </span>
        )}
      </label>
      <div
        role="radiogroup"
        aria-label={`Color del renglón ${n}`}
        data-testid={`hilo-renglon-${n}`}
        data-valor={valor ?? ""}
        className="tc-hilos tc-hilo-fila"
      >
        {lista.map((h) => (
          <Pastilla key={h.clave} h={h} elegido={h.clave === valor} onElegir={onElegir} />
        ))}
        {lista.length === 0 && (
          <p className="tc-hilo-vacio" data-testid={`hilo-sin-resultados-${n}`}>
            Ningún hilo del catálogo coincide con «{busca.trim()}».
          </p>
        )}
      </div>
    </div>
  );
}
