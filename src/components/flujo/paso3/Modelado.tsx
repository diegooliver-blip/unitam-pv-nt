import { useEffect, useMemo, useState } from "react";
import { renglonesPorGrupo, resumenDeGrupos, tieneGrupos } from "@/lib/personalizacion/grupos-de-piezas";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { fotoDe } from "@/lib/fotos";
import { vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { genericoDeSku } from "@/lib/posiciones-de-la-prenda";
import { cargoEnLaPosicion, cargosDeDigitalizacion } from "@/lib/digitalizacion";
import { bordadosDe, bordadosDeRenglon, usePedido } from "@/lib/pedido-erp";
import type { Partida, RenglonTalla } from "@/lib/calculo";
import { BordadoCompuesto } from "./BordadoCompuesto";
import { ClaveDeLogo } from "./ClaveDeLogo";
import { VisorDeVistas, VUELTA, vistasDeLaVuelta } from "./VisorDeVistas";
import "./revisar-y-confirmar.css";

/* ── Modelado: la prenda ya bordada, una sola vez por prenda ─────────────
 *
 * El bordado se compone en el navegador sobre la foto real, en las mismas
 * coordenadas y con la misma escala que usa el editor. El acabado de hilo se
 * consigue con capas CSS (relieve, saturación y trama de puntada) en vez de
 * tocar los píxeles: el arte vive en otro dominio y leerlo desde un canvas lo
 * contaminaría. Es 2D con coordenadas fijas, la misma técnica ya aprobada.
 *
 * v40 · UN RENDER POR PRENDA. Antes salía un bloque por partida × talla ×
 * vista: cinco prendas en cuatro tallas eran veinte fotos casi iguales, porque
 * `setEleccion` replica el bordado en todas las tallas de la partida. Ahora
 * sale UNA foto por prenda, con el primer renglón bordado como representante,
 * y las tallas van como texto debajo. Las demás vistas viven en el visor
 * (`VisorDeVistas`), que se abre al tocar la foto.
 *
 * El mismo modelo en varios colores (mismo genérico: los 10 primeros
 * caracteres del SKU) es un solo render con chips de color, SIEMPRE QUE lleve
 * el mismo bordado. Si dos colores llevan bordados distintos no se fusionan:
 * cada uno enseña el suyo, o se aprobaría algo que no es.
 */

/* 4.3 SIN CONTROLES (Diego, 2026-10-20): fuera «Arrastra la luz» y «Comparar
 * con el original». La luz queda fija en su ángulo de siempre y se ve el
 * bordado realista: es lo de omisión de `BordadoCompuesto` (`REALISTA`). */

/** Columnas de la rejilla según cuántas prendas hay: 2 → 2, 3 → 3, 4 → 2×2,
 *  5-6 → 3, 7-8 → 4, más → 5. */
function columnasDe(n: number): number {
  if (n <= 3) return Math.max(1, n);
  if (n === 4) return 2;
  if (n <= 6) return 3;
  if (n <= 8) return 4;
  return 5;
}

type Grupo = {
  llave: string;
  partidas: Partida[];
  /** El renglón que representa a cada partida del grupo (mismo orden). */
  renglones: RenglonTalla[];
};

/** Lo que define un bordado para decidir si dos colores se pueden fusionar:
 *  posición, modo, logotipo, texto, tamaño y técnica. */
function firmaDelBordado(r: RenglonTalla): string {
  return JSON.stringify(
    Object.entries(r.elecciones)
      .filter(([, e]) => e.logo || e.texto.texto.trim())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, e]) => [
        k,
        e.modo,
        e.logo,
        e.logoNombre,
        e.texto,
        e.tamano,
        e.tipo,
        e.arte?.anchoCm,
      ]),
  );
}

function agrupar(partidas: Partida[]): Grupo[] {
  const grupos = new Map<string, Grupo>();
  for (const p of partidas) {
    /* Con grupos de piezas (2026-12-09) el bordado puede estar en un grupo
     * apartado: se busca en todos, no sólo en el activo. */
    const r = renglonesPorGrupo(p.renglones).find(
      (x) => x.cantidad > 0 && bordadosDeRenglon(x).length > 0,
    );
    if (!r) continue;
    const llave = `${genericoDeSku(r.sku || p.modelo)}|${firmaDelBordado(r)}`;
    const g = grupos.get(llave);
    if (g) {
      g.partidas.push(p);
      g.renglones.push(r);
    } else grupos.set(llave, { llave, partidas: [p], renglones: [r] });
  }
  return [...grupos.values()];
}

/** La vista que lleva más bordados; el frente gana los empates. */
function vistaPrincipal(r: RenglonTalla): string {
  const cuenta = new Map<string, number>();
  for (const pos of posicionesParaDibujar(r.elecciones, r.sku)) {
    const v = vistaDeLaPosicion(pos);
    cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
  }
  let mejor = "Frente";
  for (const v of VUELTA) if ((cuenta.get(v) ?? 0) > (cuenta.get(mejor) ?? 0)) mejor = v;
  return mejor;
}

/** «CH 2 · M 3 · L 1», sumando los colores del grupo, en el orden capturado. */
function tallasEnTexto(partidas: Partida[]): string {
  /* Con grupos, «32 10» haría creer que las 10 van como la previa: se dice
   * cuántas van con qué («32: 7 sin bordado · 3 con logotipo A»). */
  if (partidas.some((p) => p.renglones.some(tieneGrupos)))
    return partidas.map((p) => resumenDeGrupos(p)).join(" · ");
  const piezas = new Map<string, number>();
  for (const p of partidas)
    for (const r of p.renglones)
      if (r.cantidad > 0) piezas.set(r.talla, (piezas.get(r.talla) ?? 0) + r.cantidad);
  return [...piezas].map(([t, n]) => `${t} ${n}`).join(" · ");
}

/** Las claves de logotipo del catálogo que lleva el renglón (sin repetir). El
 *  arte del cliente todavía no tiene clave: se dice, no se inventa una. */
function clavesDe(r: RenglonTalla): { claves: string[]; arteDelCliente: boolean } {
  const claves = new Set<string>();
  let arteDelCliente = false;
  for (const e of bordadosDeRenglon(r)) {
    if (e.modo !== "imagen" || !e.logo) continue;
    if (e.arteDelCliente) arteDelCliente = true;
    else claves.add(e.logo);
  }
  return { claves: [...claves], arteDelCliente };
}

export function Modelado({
  onVolver,
  onContinuar,
  soloPartida,
}: {
  onVolver: () => void;
  onContinuar: () => void;
  /** «Revisar y confirmar» de UNA prenda (ventana de «Personalizar esta
   *  prenda», 2026-11-13): sólo esa partida, no el pedido entero. */
  soloPartida?: string;
}) {
  const { partidas: todas, eliminarPartida } = usePedido();
  /* LA TACHITA DE CADA PRENDA (Diego, 2026-12-04: «arriba en la esquinita, una
   * tachita, por si quiero eliminar esa prenda del pedido»). Quita la prenda
   * ENTERA —sus tallas y todo lo que se le personalizó—, así que pregunta
   * antes, diciendo qué se va. Con varios colores en la misma tarjeta, quita
   * el color que se está viendo. */
  const [porEliminar, setPorEliminar] = useState<Partida | null>(null);
  const partidas = useMemo(
    () => (soloPartida ? todas.filter((p) => p.id === soloPartida) : todas),
    [todas, soloPartida],
  );
  const grupos = useMemo(
    () => agrupar(partidas.filter((p) => bordadosDe(p).length > 0)),
    [partidas],
  );
  const cargos = useMemo(() => cargosDeDigitalizacion(partidas), [partidas]);
  /* Qué color se está viendo en cada grupo (por llave); el primero si nada. */
  const [color, setColor] = useState<Record<string, number>>({});
  const [visor, setVisor] = useState<{
    foto: ReturnType<typeof fotoDe>;
    renglon: RenglonTalla;
    titulo: string;
    vista: string;
    cursor?: { x: number; y: number } | undefined;
  } | null>(null);
  /* Sin ninguna prenda bordada que revisar (se eliminó la última), esta
   * pantalla no tiene qué enseñar: se regresa al estudio. */
  const sinPrendas = grupos.length === 0;
  useEffect(() => {
    if (sinPrendas && !soloPartida) onVolver();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo al quedarse sin prendas
  }, [sinPrendas]);
  const columnas = columnasDe(grupos.length);
  const filas = Math.max(1, Math.ceil(grupos.length / columnas));

  return (
    <div
      className="revision-bordado mx-auto w-full max-w-7xl"
      data-prendas={grupos.length}
      style={{ ["--columnas" as string]: String(columnas), ["--filas" as string]: String(filas) }}
    >
      <header className="revision-bordado__titulo">
        <p className="text-[13px] font-semibold text-primary">Tu bordado, generado</p>
        <h2 className="estudio-pregunta__texto mt-0.5">Así van a quedar tus prendas</h2>
      </header>

      <ul className="revision-bordado__prendas">
        {grupos.map((g, iG) => {
          const i = Math.min(color[g.llave] ?? 0, g.partidas.length - 1);
          const p = g.partidas[i]!;
          const r = g.renglones[i]!;
          const foto = fotoDe(p.modelo);
          const vista = vistaPrincipal(r);
          const { claves, arteDelCliente } = clavesDe(r);
          const conDigitalizacion = g.partidas.some((pp, k) =>
            Object.keys(g.renglones[k]!.elecciones).some((pos) =>
              cargoEnLaPosicion(cargos, pp.id, pos),
            ),
          );
          const unaSolaVista = vistasDeLaVuelta(foto).length <= 1;
          return (
            <li
              key={g.llave}
              className="render-prenda revision-bordado__prenda"
              style={{ ["--i" as string]: String(iG) }}
              data-testid="render-de-prenda"
              data-partida={g.partidas.map((x) => x.id).join(" ")}
            >
              {!soloPartida && (
                <button
                  type="button"
                  className="revision-bordado__eliminar press"
                  data-testid="eliminar-prenda-de-la-revision"
                  aria-label={`Eliminar ${p.descripcion} del pedido`}
                  title="Eliminar esta prenda del pedido"
                  onClick={() => setPorEliminar(p)}
                >
                  <X className="size-4" strokeWidth={2.75} aria-hidden />
                </button>
              )}
              <button
                type="button"
                /* Con clic de ratón la lupa sale ya en el cursor (ver `VisorDeVistas`);
                 * con teclado (detail 0) no hay punto. */
                onClick={(ev) =>
                  setVisor({
                    foto,
                    renglon: r,
                    titulo: p.descripcion,
                    vista,
                    cursor: ev.detail > 0 ? { x: ev.clientX, y: ev.clientY } : undefined,
                  })
                }
                className="revision-bordado__foto text-left"
                aria-label={`Ver ${p.descripcion} en 4 vistas`}
              >
                <BordadoCompuesto foto={foto} vista={vista} renglon={r} />
                <span className="render-prenda__vista">
                  {vista}
                  {!unaSolaVista && " · toca para ver 4 vistas"}
                </span>
              </button>

              <div className="revision-bordado__ficha">
                {g.partidas.length > 1 && (
                  <div className="mb-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Color">
                    {g.partidas.map((pp, k) => (
                      <button
                        key={pp.id}
                        type="button"
                        onClick={() => setColor((c) => ({ ...c, [g.llave]: k }))}
                        aria-pressed={k === i}
                        className="render-prenda__color press"
                      >
                        {pp.color || "sin color capturado"}
                      </button>
                    ))}
                  </div>
                )}

                <h3 className="text-sm font-bold text-foreground">{p.descripcion}</h3>
                <p className="text-xs text-muted-foreground">
                  {g.partidas.length > 1
                    ? `${g.partidas.length} colores`
                    : p.color || "sin color capturado"}
                  {" · "}
                  {p.material || "sin material capturado"}
                </p>
                <p className="mt-1 text-xs font-semibold text-foreground tabular-nums">
                  {tallasEnTexto(g.partidas)}
                </p>
                {(claves.length > 0 || arteDelCliente) && (
                  <p className="revision-bordado__claves mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                    {claves.map((c) => (
                      <ClaveDeLogo key={c} clave={c} />
                    ))}
                    {arteDelCliente && <ClaveDeLogo clave={null} arteDelCliente />}
                  </p>
                )}
                {conDigitalizacion && (
                  <p className="render-prenda__digitalizacion mt-1.5">Incluye digitalización</p>
                )}
                {unaSolaVista && foto && (
                  <p className="mt-1.5 text-[11px] leading-snug text-warning-foreground">
                    De este modelo solo hay una vista fotográfica. Las demás quedan pendientes de
                    recibir, así que no se simulan.
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {/* Placeholder honesto obligatorio: discreto, nunca borrado. */}
      <p className="revision-bordado__aviso" data-testid="aviso-simulacion-de-hilo">
        Esta previsualización compone el arte real sobre la foto real, en la posición y el tamaño
        que se van a bordar. El acabado de hilo es una simulación: la puntada definitiva la produce
        el taller.
      </p>

      <div className="revision-bordado__barra">
        <button type="button" onClick={onVolver} data-variante="suave" className="tela-boton-hilo">
          <ArrowLeft className="size-4" />
          Cambiar algo
        </button>
        <button
          type="button"
          onClick={onContinuar}
          data-avanza="si"
          className="tela-boton-hilo flex-1"
        >
          {/* En la ventana de una prenda el botón sólo cierra: no promete la
           * firma que no abre (revisor, 2026-11-13). */}
          {soloPartida ? "Listo, volver al resumen" : "Revisar y firmar"}
          <ArrowRight className="flecha size-5" strokeWidth={2.5} />
        </button>
      </div>

      {porEliminar && (
        <ConfirmarAccion
          titulo={`¿Eliminar ${porEliminar.descripcion} del pedido?`}
          detalle={`Se quita la prenda completa${porEliminar.color ? ` (${porEliminar.color})` : ""}: ${tallasEnTexto([porEliminar]) || "sin tallas"} y todo lo que se le personalizó (logotipos y textos). Las demás prendas se quedan igual.`}
          seguro="Conservar la prenda"
          destruir="Eliminar prenda"
          testId="confirmar-eliminar-prenda"
          seguroTestId="confirmar-eliminar-prenda-no"
          destruirTestId="confirmar-eliminar-prenda-si"
          onCancelar={() => setPorEliminar(null)}
          onConfirmar={() => {
            eliminarPartida(porEliminar.id);
            setPorEliminar(null);
          }}
        />
      )}

      {visor && (
        <VisorDeVistas
          foto={visor.foto}
          renglon={visor.renglon}
          titulo={visor.titulo}
          vistaInicial={visor.vista}
          onCerrar={() => setVisor(null)}
          cursorInicial={visor.cursor}
        />
      )}
    </div>
  );
}
