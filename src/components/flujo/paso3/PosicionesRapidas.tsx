import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal, Search, X } from "lucide-react";
import { paraComparar } from "@/lib/buscador/normalizar";
import {
  nombreCorto,
  type PosicionRankeada,
  type RankingDePosiciones,
} from "@/lib/posiciones-mas-usadas";

/* LAS 3 POSICIONES MÁS USADAS + «MÁS» (v44 · P5, Diego 30-nov-2026: «al
 * arrastrar un logotipo, que me salgan solo las 3 posiciones MÁS usadas, las
 * demás, agregar un botón de "MÁS" y ahí dentro esconder TODAS las demás»).
 *
 * Junto a la prenda, mientras se arrastra (o con un logotipo tomado con un
 * toque): tres zonas grandes con su nombre corto y un objetivo fijo «Más (n)».
 * Cada zona es un destino del gesto único (`data-soltar-parte`, medido al
 * empezar el arrastre por `useArrastreDelLogo`): `top:<clave>` coloca en ESA
 * clave del ERP; `mas` abre la hoja con TODAS las demás válidas agrupadas por
 * región y con buscador. El orden es un dato con procedencia
 * (`rankingDePosiciones`, uso real de pvPedKitLog); aquí no se ordena nada.
 *
 * Las zonas viven en el DOM aunque no se vean (`data-visible="no"`): el gesto
 * mide sus destinos en el instante en que el dedo pasa el umbral, antes de que
 * React vuelva a pintar. Sin verse no reciben toques ni foco. */

export const PARTE_MAS = "mas";
export const parteTop = (clave: string) => `top:${clave}`;
export const claveDeParteTop = (parte: string) =>
  parte.startsWith("top:") ? parte.slice(4) : null;

export function ZonasRapidas({
  ranking,
  visible,
  ocupada,
  onElegir,
  onMas,
}: {
  ranking: RankingDePosiciones;
  visible: boolean;
  /** «Aquí está» (la del mismo logotipo) u «Ocupada» (otro bordado), o null. */
  ocupada: (clave: string) => "aqui" | "otra" | null;
  onElegir: (clave: string) => void;
  onMas: () => void;
}) {
  if (ranking.top.length === 0) return null;
  const n = ranking.resto.length;
  return (
    <div
      className="zonas-rapidas"
      data-testid="zonas-rapidas"
      data-visible={visible ? "si" : "no"}
      aria-hidden={visible ? undefined : true}
      role="group"
      aria-label="Las posiciones más usadas"
    >
      {ranking.top.map((p) => {
        const o = ocupada(p.clave);
        return (
          <button
            key={p.clave}
            type="button"
            tabIndex={visible ? 0 : -1}
            className="zonas-rapidas__zona press"
            data-testid="zona-top"
            data-clave={p.clave}
            data-origen={p.origen}
            data-soltar-parte={parteTop(p.clave)}
            data-posicion={nombreCorto(p.nombre)}
            data-soltar-no-disponible={o === "otra" ? "si" : undefined}
            disabled={o === "otra"}
            title={`${p.nombre} · ${p.clave}`}
            onClick={() => onElegir(p.clave)}
          >
            <span className="zonas-rapidas__nombre">{nombreCorto(p.nombre)}</span>
            <small className="zonas-rapidas__ficha">
              {o === "aqui"
                ? "Aquí está"
                : o === "otra"
                  ? "Ocupada"
                  : (p.marca ?? (p.usos ? `${p.clave} · ${p.usos} usos` : p.clave))}
            </small>
          </button>
        );
      })}
      {n > 0 && (
        <button
          type="button"
          tabIndex={visible ? 0 : -1}
          className="zonas-rapidas__zona zonas-rapidas__mas press"
          data-testid="zona-mas"
          data-soltar-parte={PARTE_MAS}
          data-posicion={`Más (${n})`}
          onClick={onMas}
        >
          <MoreHorizontal className="size-4" aria-hidden />
          <span className="zonas-rapidas__nombre">Más ({n})</span>
        </button>
      )}
    </div>
  );
}

/** La hoja de «Más»: TODAS las demás válidas, por región, con buscador. */
export function HojaDeMasPosiciones({
  ranking,
  ocupada,
  onElegir,
  onCerrar,
  detalle,
}: {
  ranking: RankingDePosiciones;
  ocupada: (clave: string) => "aqui" | "otra" | null;
  onElegir: (clave: string) => void;
  onCerrar: () => void;
  /** La descripción del ERP de la clave (lo que distingue dos del mismo lugar). */
  detalle?: (clave: string) => string;
}) {
  const [q, setQ] = useState("");
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    campo.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onCerrar]);
  const enResto = useMemo(() => new Set(ranking.resto.map((p) => p.clave)), [ranking]);
  const norm = paraComparar;
  const filtro = norm(q.trim());
  const pasa = (p: PosicionRankeada) =>
    !filtro ||
    norm(`${p.nombre} ${p.clave} ${p.region} ${detalle?.(p.clave) ?? ""}`).includes(filtro);
  const grupos = ranking.porRegion
    .map((g) => ({ ...g, posiciones: g.posiciones.filter((p) => enResto.has(p.clave) && pasa(p)) }))
    .filter((g) => g.posiciones.length > 0);
  const pr = ranking.procedencia;
  return createPortal(
    <div className="hoja-mas-pos__velo" onClick={onCerrar}>
      <div
        className="hoja-mas-pos vidrio-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Más posiciones"
        data-testid="hoja-mas-posiciones"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="hoja-mas-pos__cabeza">
          <h3>Más posiciones ({ranking.resto.length})</h3>
          <button
            type="button"
            className="press hoja-mas-pos__cerrar"
            onClick={onCerrar}
            data-testid="hoja-mas-cerrar"
          >
            <X className="size-4" aria-hidden /> Cerrar
          </button>
        </header>
        <label className="hoja-mas-pos__buscar">
          <Search className="size-4" aria-hidden />
          <input
            ref={campo}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar: cuello, manga, espalda…"
            aria-label="Buscar posición"
            data-testid="hoja-mas-buscar"
          />
        </label>
        <div className="hoja-mas-pos__lista">
          {grupos.length === 0 && <p className="hoja-mas-pos__vacio">Ninguna coincide.</p>}
          {grupos.map((g) => (
            <section key={g.region} data-region={g.region}>
              <h4>{g.region}</h4>
              <ul>
                {g.posiciones.map((p) => {
                  const o = ocupada(p.clave);
                  return (
                    <li key={p.clave}>
                      <button
                        type="button"
                        className="press"
                        data-testid="mas-posicion"
                        data-clave={p.clave}
                        disabled={o === "otra"}
                        onClick={() => onElegir(p.clave)}
                      >
                        <span>{p.nombre}</span>
                        <small>
                          {detalle?.(p.clave) ? `${detalle(p.clave)} · ` : ""}
                          {p.clave}
                          {o === "aqui" ? " · aquí está" : o === "otra" ? " · ocupada" : ""}
                          {p.marca ? ` · ${p.marca}` : ""}
                        </small>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        <p className="hoja-mas-pos__fuente" data-testid="hoja-mas-fuente">
          Orden: {pr.nivel === "erp" ? "orden del ERP" : `uso real de ${pr.meses} meses`}
          {pr.desde && pr.hasta ? ` (${pr.desde} a ${pr.hasta})` : ""}
        </p>
      </div>
    </div>,
    document.body,
  );
}
