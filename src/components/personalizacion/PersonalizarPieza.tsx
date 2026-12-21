import { useMemo, useRef, useState } from "react";
import { encimadosQueNacen, motivoEncimado } from "@/lib/bordados-sin-encimar";
import type { Partida } from "@/lib/calculo";
import { nombreDeVariante, tallasQueSeOfrecenDelModelo, variantesDelModelo } from "@/lib/edicion-pedido";
import { seRecortaLaManga } from "@/lib/manga-del-renglon";
import { usePedido } from "@/lib/pedido-erp";
import { activarGrupo, gruposDe, separarPiezas } from "@/lib/personalizacion/grupos-de-piezas";
import {
  costoDelCorte,
  lineasDelResumen,
  personalizarPiezas,
  SALIDA_DEJAR_IGUAL,
  type BloqueoDePersonalizar,
  type CambioDePiezas,
  type FuenteDeExistencias,
  type LineaDelResumen,
} from "@/lib/personalizacion/personalizar-piezas";
import "./personalizar-pieza.css";

/* PERSONALIZAR PIEZA (comentario 17 de sucursal, 2026-12-21).
 *
 * Primero se escogen piezas (un contador por línea de la prenda, o «todas») y
 * luego UN menú con todo: corte de manga, color, talla, modelo y bordado. Cada
 * cambio se escribe con `respaldar()` antes y deja la franja «Deshacer».
 *
 * RAPIDEZ: los contadores son estado local; el pedido sólo se recalcula al
 * aplicar (`personalizarPiezas`, < 1 ms con 100 piezas), nunca por toque.
 * La combinación de hilo (comentario 8) la monta su equipo: aquí no se pinta. */

type Props = {
  partida: Partida;
  onCerrar: () => void;
  /** Existencia viva del destino. Sin ella no hay tope, y la ventana lo dice. */
  existencia?: FuenteDeExistencias;
  /** Abre el estudio existente sobre el grupo ya apartado y activo. */
  onBordado?: (partidaId: string, sku: string) => void;
};

const llave = (l: LineaDelResumen) => `${l.sku}|${l.manga}|${l.bordado}`;

export function PersonalizarPieza({ partida: inicial, onCerrar, existencia, onBordado }: Props) {
  const { partidas, actualizarPartida, agregarPartidas, respaldar, deshacer } = usePedido();
  const partida = partidas.find((p) => p.id === inicial.id) ?? inicial;
  const lineas = useMemo(() => lineasDelResumen(partida), [partida]);
  const [cuenta, setCuenta] = useState<Record<string, number>>({});
  const [hecho, setHecho] = useState<{ texto: string; avisos: string[] } | null>(null);
  const [bloqueo, setBloqueo] = useState<BloqueoDePersonalizar | null>(null);
  const [modelo, setModelo] = useState("");
  const colorRef = useRef<HTMLSelectElement>(null);

  const elegidas = lineas.reduce((a, l) => a + Math.min(cuenta[llave(l)] ?? 0, l.cantidad), 0);
  const deMangaLarga = seRecortaLaManga(partida.modelo);
  const colores = useMemo(
    () => variantesDelModelo(partida.modelo).filter((v) => v.sku !== partida.modelo),
    [partida.modelo],
  );
  const tallas = useMemo(() => tallasQueSeOfrecenDelModelo(partida.modelo), [partida.modelo]);
  const poner = (l: LineaDelResumen, n: number) =>
    setCuenta((c) => ({ ...c, [llave(l)]: Math.max(0, Math.min(l.cantidad, n)) }));

  /** Las piezas elegidas, grupo por grupo (una línea puede juntar varios). */
  const seleccion = () =>
    lineas.flatMap((l) => {
      let faltan = Math.min(cuenta[llave(l)] ?? 0, l.cantidad);
      const r = partida.renglones.find((x) => x.sku === l.sku);
      if (!r || faltan === 0) return [];
      return gruposDe(r)
        .filter((g) => l.grupos.includes(g.id))
        .flatMap((g) => {
          const n = Math.min(faltan, g.cantidad);
          faltan -= n;
          return n > 0 ? [{ partidaId: partida.id, sku: l.sku, grupoId: g.id, cantidad: n }] : [];
        });
    });

  function aplicar(cambio: CambioDePiezas) {
    let actuales = partidas;
    const textos: string[] = [];
    const avisos: string[] = [];
    for (const s of seleccion()) {
      const r = personalizarPiezas({ partidas: actuales }, s, cambio, existencia ? { existencia } : {});
      if (r.bloqueo) {
        setBloqueo(r.bloqueo);
        return;
      }
      if (!r.aplicado) continue;
      actuales = r.partidas;
      textos.push(r.enPalabras + (r.costo.texto ? ` (${r.costo.texto})` : ""));
      avisos.push(...r.avisos, ...r.sinLugar.map((x) => x.motivo));
    }
    if (actuales === partidas) return;
    respaldar("Personalizar pieza");
    for (const p of actuales) {
      const antes = partidas.find((x) => x.id === p.id);
      if (!antes) {
        const { id: _i, grupo: _g, express: _e, ...nueva } = p;
        agregarPartidas([nueva], "Personalizar pieza");
      } else if (antes !== p) actualizarPartida(p.id, { renglones: p.renglones });
    }
    setCuenta({});
    setBloqueo(null);
    /* C47: lo que la pieza deje encimado a tamaño real se dice aquí. */
    avisos.push(...encimadosQueNacen(partidas, actuales).map(motivoEncimado));
    setHecho({ texto: textos.join(" · "), avisos: [...new Set(avisos)] });
  }

  /** Aparta las piezas elegidas de UNA línea y abre el estudio sobre ellas. */
  function bordar() {
    const [s] = seleccion();
    const r = s && partida.renglones.find((x) => x.sku === s.sku);
    if (!s || !r || !onBordado) return;
    const delGrupo = activarGrupo(r, s.grupoId);
    const apartado = separarPiezas(delGrupo, s.cantidad, true);
    respaldar("Personalizar pieza");
    actualizarPartida(partida.id, {
      renglones: partida.renglones.map((x) => (x === r ? apartado : x)),
      grupoEnEdicion: s.sku,
    });
    onBordado(partida.id, s.sku);
  }

  return (
    <div className="pieza-ventana" role="dialog" aria-modal="true" aria-label="Personalizar pieza" data-testid="personalizar-pieza">
      <div className="pieza-ventana__caja">
        <header className="pieza-ventana__barra">
          <div>
            <p className="pieza-ventana__eyebrow">Personalizar pieza</p>
            <p className="pieza-ventana__titulo">{partida.descripcion || partida.modelo}</p>
          </div>
          <button type="button" className="pieza-boton" onClick={onCerrar} data-testid="pieza-cerrar">
            Listo
          </button>
        </header>

        {hecho && (
          <div role="status" className="pieza-franja" data-testid="pieza-hecho">
            <span className="pieza-franja__texto">
              {hecho.texto}
              {hecho.avisos.map((a) => (
                <small key={a}>{a}</small>
              ))}
            </span>
            <button
              type="button"
              className="pieza-boton pieza-boton--claro"
              data-testid="pieza-deshacer"
              onClick={() => {
                deshacer();
                setHecho(null);
              }}
            >
              Deshacer
            </button>
          </div>
        )}

        {bloqueo && (
          <div role="alert" className="pieza-bloqueo" data-testid="pieza-bloqueo">
            <p>{bloqueo.motivo}</p>
            <div className="pieza-bloqueo__salidas">
              {bloqueo.salidas.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="pieza-boton"
                  data-testid={s === SALIDA_DEJAR_IGUAL ? "pieza-dejar-igual" : "pieza-otra-salida"}
                  onClick={() => {
                    setBloqueo(null);
                    if (s !== SALIDA_DEJAR_IGUAL) colorRef.current?.focus();
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        <section aria-label="Escoge las piezas">
          <h3 className="pieza-seccion">1 · ¿Cuáles piezas?</h3>
          <ul className="pieza-lineas">
            {lineas.map((l) => {
              const n = Math.min(cuenta[llave(l)] ?? 0, l.cantidad);
              return (
                <li key={llave(l)} className="pieza-linea" data-testid="pieza-linea" data-talla={l.talla}>
                  <span className="pieza-linea__texto">{l.texto}</span>
                  <span className="pieza-contador">
                    <button type="button" className="pieza-boton" aria-label={`Una menos de ${l.talla}`} disabled={n === 0} onClick={() => poner(l, n - 1)} data-testid="pieza-menos">
                      −
                    </button>
                    <output aria-live="polite" data-testid="pieza-cuenta">{n}</output>
                    <button type="button" className="pieza-boton" aria-label={`Una más de ${l.talla}`} disabled={n >= l.cantidad} onClick={() => poner(l, n + 1)} data-testid="pieza-mas">
                      +
                    </button>
                    <button type="button" className="pieza-boton" onClick={() => poner(l, l.cantidad)} data-testid="pieza-todas">
                      Todas
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-label="Qué se les cambia" className={elegidas > 0 ? "pieza-menu pieza-menu--abierto" : "pieza-menu"} data-testid="pieza-menu" hidden={elegidas === 0}>
          <h3 className="pieza-seccion">
            2 · ¿Qué les cambias a {elegidas === 1 ? "esa pieza" : `esas ${elegidas} piezas`}?
          </h3>
          {deMangaLarga && (
            <div className="pieza-opcion">
              <span>
                Corte de manga <small>{costoDelCorte(elegidas).texto}</small>
              </span>
              <span className="pieza-opcion__botones">
                <button type="button" className="pieza-boton" data-testid="pieza-cortar" onClick={() => aplicar({ manga: "Corta" })}>
                  Cortar la manga
                </button>
                <button type="button" className="pieza-boton" data-testid="pieza-manga-larga" onClick={() => aplicar({ manga: "Original" })}>
                  Dejar manga larga
                </button>
              </span>
            </div>
          )}
          {colores.length > 0 && (
            <label className="pieza-opcion">
              <span>Color</span>
              <select ref={colorRef} className="pieza-campo" value="" data-testid="pieza-color" onChange={(e) => e.target.value && aplicar({ modelo: e.target.value })}>
                <option value="">El mismo</option>
                {colores.map((v) => (
                  <option key={v.sku} value={v.sku}>
                    {nombreDeVariante(v)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {tallas.length > 1 && (
            <label className="pieza-opcion">
              <span>Talla</span>
              <select className="pieza-campo" value="" data-testid="pieza-talla" onChange={(e) => e.target.value && aplicar({ talla: e.target.value })}>
                <option value="">La misma</option>
                {tallas.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="pieza-opcion">
            <span>Modelo</span>
            <span className="pieza-opcion__botones">
              <input className="pieza-campo" value={modelo} onChange={(e) => setModelo(e.target.value.toUpperCase())} placeholder="Clave del modelo" data-testid="pieza-modelo" />
              <button type="button" className="pieza-boton" disabled={!modelo.trim()} data-testid="pieza-modelo-aplicar" onClick={() => aplicar({ modelo: modelo.trim() })}>
                Cambiar
              </button>
            </span>
          </label>
          {onBordado && (
            <div className="pieza-opcion">
              <span>Bordado</span>
              <button type="button" className="pieza-boton" data-testid="pieza-bordado" onClick={bordar}>
                Cambiar su bordado
              </button>
            </div>
          )}
          {!existencia && (
            <p className="pieza-nota">Existencia sin verificar con el ERP: al cambiar color o talla no hay tope.</p>
          )}
        </section>
      </div>
    </div>
  );
}
