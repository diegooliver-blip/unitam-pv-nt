import { useState } from "react";
import { listasDeBordadoDelEncabezado } from "@/lib/erp/listas-del-cliente";
import { BitacoraDeListas, useAnotarCambioDeLista } from "@/components/BitacoraDeListas";
import { superFastDelPedido } from "@/lib/erp/marca-super-fast";
import { Minus, Plus, TriangleAlert, X } from "lucide-react";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { importeDeRenglon, type Partida } from "@/lib/calculo";
import { digitalizacionesDe } from "@/lib/digitalizacion";
import {
  conModeloNuevo,
  bordadosDeLaTalla,
  conTalla,
  listasParaElSelector,
  nombreDeVariante,
  piezasConCorte,
  problemasDeLaPartida,
  sinTalla,
  tallasQueSeOfrecenDelModelo,
  variantesDelModelo,
} from "@/lib/edicion-pedido";
import { precioOficialDe, conLista } from "@/lib/precio-de-partida";
import { usePedido } from "@/lib/pedido-erp";
import { useArticuloDelErp } from "@/lib/erp/bridge-cliente";
import {
  avisosDeTalla,
  CANTIDAD_MAXIMA_DEL_CAMPO,
  estadoDeCapturaDeTalla,
} from "@/lib/erp/estado-de-talla";
import { formatoMXN, listaValida } from "@/lib/precios";

/* EDITAR UNA LÍNEA DEL PEDIDO, AHÍ MISMO (7-C).
 *
 * Vive en el carrito y en el desglose del cierre: la misma pieza en los dos
 * lugares, para que la colaboradora corrija sin volver al catálogo. Todo lo que
 * toca escribe el estado del pedido (`usePedido`) y el total se recalcula solo
 * con `calcularTotales`; aquí no se suma ni se redondea nada.
 *
 * Lo que se puede cambiar: piezas por talla (stepper de 44 px), agregar o
 * quitar tallas del modelo, el modelo/color dentro del mismo genérico, la
 * lista de la prenda y la del bordado. El bordado se edita con «Editar
 * bordado» (`InterruptorBordado`), que ya existía. La lógica pura está en
 * `src/lib/edicion-pedido.ts`. */

type ConListas = {
  listasHabilitadas?: readonly string[] | undefined;
  prioridad?: number | null | undefined;
  sucursal?: string;
};

export function EditorDePartida({
  partida: p,
  conImporte = false,
}: {
  partida: Partida;
  /** Sólo el carrito (2026-12-21): cada talla enseña además su importe en una
   *  celda propia. En el cierre, la hoja y el estudio el renglón no cambia. */
  conImporte?: boolean;
}) {
  const { actualizarPartida, actualizarRenglon, encabezado, setEncabezado } = usePedido();
  const anotarCambioDeLista = useAnotarCambioDeLista();
  /* El cambio de lista de esta prenda o de su bordado queda en bitácora
   * con «Total anterior → nuevo» (MEJORAS-2026-10-14 §2). */
  const anotar = (alcance: "prenda" | "bordado", anterior: string, nueva: string) => {
    const parche = anotarCambioDeLista({ alcance, anterior, nueva, partidaId: p.id });
    if (parche) setEncabezado(parche);
  };
  const listas = listasParaElSelector(encabezado as ConListas);
  /* El bordado sólo en las listas del cliente donde tiene precio (2026-10-14). */
  const listasBordado = listasDeBordadoDelEncabezado(encabezado as ConListas);
  /* Las tallas que el último cambio de modelo dejó fuera: se avisan en la
   * línea hasta el siguiente cambio. Es aviso, no dato del pedido. */
  const [sinLugar, setSinLugar] = useState<{ talla: string; cantidad: number }[]>([]);
  const [agregando, setAgregando] = useState(false);
  /* QUITAR UNA TALLA SE PREGUNTA (Diego, 2026-10-16): se van sus piezas y,
   * si las traía, sus bordados. Bajar con «−» NO se pregunta: deja el renglón
   * en 0 sin borrarlo y «+» lo regresa en un toque. */
  const [tallaPorQuitar, setTallaPorQuitar] = useState<{
    sku: string;
    talla: string;
    cantidad: number;
    bordados: number;
  } | null>(null);

  const variantes = variantesDelModelo(p.modelo);
  /* La regla del NT por talla también aquí (estado-de-talla.ts): el «+» se
   * apaga en el tope y no se ofrece una talla que el NT no deja capturar.
   * Sin ERP vivo, `captura` es null y todo queda como antes. */
  const articulo = useArticuloDelErp(p.modelo).r?.datos ?? null;
  const captura = (talla: string) =>
    articulo
      ? estadoDeCapturaDeTalla(
          talla,
          articulo.tallas.find((x) => x.talla.trim().toUpperCase() === talla.toUpperCase()) ?? null,
          listaValida(p.lista),
        )
      : null;
  const libres = tallasQueSeOfrecenDelModelo(p.modelo).filter(
    (t) =>
      !p.renglones.some((r) => r.talla === t) &&
      precioOficialDe(p.modelo, t, p.lista) > 0 &&
      captura(t)?.habilitada !== false,
  );
  /* También los de un grupo de piezas apartado (auditoría 2026-12-09). */
  const llevaBordado = p.renglones.some((r) => bordadosDeLaTalla(r) > 0);
  const problemas = problemasDeLaPartida(p, listas, listasBordado);

  const selector =
    "min-h-11 rounded-lg border border-border bg-card px-2 text-xs font-semibold text-foreground";

  return (
    <div className="ep mt-2 space-y-2" data-testid="editor-partida">
      <ul className="ep-tallas space-y-1">
        {p.renglones.map((r) => {
          const tope = captura(r.talla)?.tope ?? null;
          const enTope = r.cantidad >= (tope ?? CANTIDAD_MAXIMA_DEL_CAMPO);
          return (
            <li key={r.sku} className="ep-talla flex flex-wrap items-center gap-2 text-xs">
              <span className="ep-talla__nombre w-12 font-bold text-foreground">{r.talla}</span>
              <div className="ep-paso flex items-center rounded-lg border border-border bg-card">
                <button
                  type="button"
                  aria-label={`Una pieza menos de la talla ${r.talla}`}
                  disabled={r.cantidad <= 0}
                  onClick={() => actualizarRenglon(p.id, r.sku, { cantidad: r.cantidad - 1 })}
                  className="press grid size-11 place-items-center text-muted-foreground disabled:opacity-40"
                >
                  <Minus className="size-4" />
                </button>
                {/* La llave hace que la cifra «ruede» al cambiar (sólo en el carrito). */}
                <span
                  key={r.cantidad}
                  aria-label={`Piezas de la talla ${r.talla}`}
                  data-piezas={r.cantidad}
                  className="ep-cant w-8 text-center font-mono font-bold tabular-nums text-foreground"
                >
                  {r.cantidad}
                </span>
                <button
                  type="button"
                  aria-label={`Una pieza más de la talla ${r.talla}${enTope && tope != null ? `, máximo ${tope}` : ""}`}
                  disabled={enTope}
                  onClick={() => actualizarRenglon(p.id, r.sku, { cantidad: r.cantidad + 1 })}
                  className="press grid size-11 place-items-center text-primary disabled:opacity-40"
                >
                  <Plus className="size-4" />
                </button>
              </div>
              <span className="ep-precio flex-1 text-right font-mono tabular-nums text-muted-foreground">
                {formatoMXN(r.precio)}
                <span className="ep-sufijo">
                  {" c/u"}
                  <span className="ep-sufijo__iva"> + IVA</span>
                </span>
                {r.recorte ? " · manga corta" : ""}
                {tope != null && (
                  <span
                    data-testid="tope-talla"
                    className={r.cantidad > tope ? "font-bold text-destructive" : ""}
                  >
                    {` · máx. ${tope}`}
                  </span>
                )}
              </span>
              {conImporte && (
                <span
                  key={`importe-${r.cantidad}-${r.precio}`}
                  data-testid="importe-de-talla"
                  aria-label={`Importe de la talla ${r.talla}`}
                  className="ep-importe"
                >
                  {formatoMXN(importeDeRenglon(r))}
                </span>
              )}
              {p.renglones.length > 1 && (
                <button
                  type="button"
                  aria-label={`Quitar la talla ${r.talla}`}
                  onClick={() =>
                    setTallaPorQuitar({
                      sku: r.sku,
                      talla: r.talla,
                      cantidad: r.cantidad,
                      bordados: bordadosDeLaTalla(r),
                    })
                  }
                  className="ep-quitar press grid size-11 place-items-center rounded-lg text-muted-foreground"
                >
                  <X className="size-4" />
                </button>
              )}
              {/* R12 (estado-de-talla.ts) · una línea discreta, sin conteos. */}
              {(r.soloCotizacion || avisosDeTalla(captura(r.talla), r.cantidad).excede) && (
                <p className="ep-aviso basis-full pl-14 text-[11px] leading-snug font-semibold text-destructive">
                  {r.soloCotizacion ? (
                    <span data-testid="renglon-solo-cotizacion">
                      Sólo cotización: sin existencia
                    </span>
                  ) : (
                    <span data-testid="renglon-excede">
                      {avisosDeTalla(captura(r.talla), r.cantidad).excede}
                    </span>
                  )}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      {/* En el carrito lo de abajo se pliega por fila (`.ep-extras`). */}
      <div className="ep-extras space-y-2">
        {libres.length > 0 && (
          <div>
            <button
              type="button"
              aria-expanded={agregando}
              onClick={() => setAgregando((v) => !v)}
              className="press inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-dashed border-border px-3 text-xs font-semibold text-primary"
            >
              <Plus className="size-3.5" />
              Agregar talla
            </button>
            {agregando && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {libres.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-label={`Agregar la talla ${t}`}
                    onClick={() => {
                      actualizarPartida(p.id, conTalla(p, t, 1));
                      setAgregando(false);
                    }}
                    className="press inline-grid min-h-11 min-w-11 place-items-center rounded-lg border border-border bg-card px-2 text-xs font-semibold"
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {variantes.length > 1 && (
            <label className="flex flex-col gap-0.5 text-[10px] font-semibold text-muted-foreground">
              Modelo · color
              <select
                aria-label="Modelo o color de la prenda"
                value={p.modelo}
                onChange={(ev) => {
                  const nueva = variantes.find((v) => v.sku === ev.target.value);
                  if (!nueva) return;
                  const { partida, tallasSinLugar } = conModeloNuevo(p, nueva);
                  setSinLugar(tallasSinLugar);
                  actualizarPartida(p.id, partida);
                }}
                className={selector}
              >
                {variantes.map((v) => (
                  <option key={v.sku} value={v.sku}>
                    {v.sku} · {nombreDeVariante(v)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex flex-col gap-0.5 text-[10px] font-semibold text-muted-foreground">
            Lista de la prenda
            <select
              aria-label="Lista de precios de la prenda"
              value={p.lista}
              onChange={(ev) => {
                anotar("prenda", p.lista, ev.target.value);
                actualizarPartida(p.id, conLista([p], ev.target.value)[0]!);
              }}
              className={selector}
            >
              {listas.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          {llevaBordado && (
            <label className="flex flex-col gap-0.5 text-[10px] font-semibold text-muted-foreground">
              Lista del bordado
              <select
                aria-label="Lista de precios del bordado"
                value={p.listaBordado ?? p.lista}
                /* Una vez elegida, la lista del bordado queda fija aunque cambie
                 * la de la prenda: en el ERP son independientes (H8). */
                onChange={(ev) => {
                  anotar("bordado", p.listaBordado ?? p.lista, ev.target.value);
                  actualizarPartida(p.id, { listaBordado: ev.target.value });
                }}
                className={selector}
              >
                {/* La lista actual se enseña aunque ya no sirva, para que el
                 * problema de la línea se entienda; las demás, sólo las válidas. */}
                {[
                  ...((listasBordado as readonly string[]).includes(p.listaBordado ?? p.lista)
                    ? []
                    : [p.listaBordado ?? p.lista]),
                  ...listasBordado,
                ].map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <BitacoraDeListas partidaId={p.id} />
      </div>

      {sinLugar.length > 0 && (
        <p
          role="status"
          className="ep-nota flex items-start gap-1.5 text-[11px] font-semibold text-warning-foreground"
        >
          <TriangleAlert className="mt-px size-3.5 shrink-0" />
          El modelo nuevo no tiene{" "}
          {sinLugar.map((t) => `${t.talla} (${t.cantidad} pzas)`).join(", ")}: esas piezas salieron
          de la línea. Agrega otra talla si las lleva.
        </p>
      )}
      {problemas.length > 0 && (
        <ul
          data-testid="problemas-partida"
          className="ep-nota space-y-0.5 rounded-lg border border-destructive/40 bg-destructive/5 px-2.5 py-1.5 text-[11px] font-semibold text-destructive"
        >
          {problemas.map((x, i) => (
            <li key={`${x.tipo}-${i}`} className="flex items-start gap-1.5">
              <TriangleAlert className="mt-px size-3.5 shrink-0" />
              {x.motivo}
            </li>
          ))}
          <li className="font-normal">Esto frena el cierre hasta corregirlo.</li>
        </ul>
      )}
      {tallaPorQuitar && (
        <ConfirmarAccion
          titulo={`¿Quitar la talla ${tallaPorQuitar.talla}? Se pierde${
            tallaPorQuitar.cantidad === 1 ? " 1 pieza" : `n ${tallaPorQuitar.cantidad} piezas`
          }${
            tallaPorQuitar.bordados > 0
              ? ` y ${tallaPorQuitar.bordados === 1 ? "su bordado" : `sus ${tallaPorQuitar.bordados} bordados`}`
              : ""
          }`}
          detalle={`La talla sale de ${p.descripcion}; para recuperarla habrá que agregarla y capturarla otra vez.`}
          seguro="Conservar"
          destruir="Quitar talla"
          onCancelar={() => setTallaPorQuitar(null)}
          onConfirmar={() => {
            actualizarPartida(p.id, sinTalla(p, tallaPorQuitar.sku));
            setTallaPorQuitar(null);
          }}
        />
      )}
    </div>
  );
}

/** Una cifra que entra de abajo al cambiar: solo transform y opacity, y la
 *  caja no cambia de tamaño porque la cifra es mono y tabular. */
function CifraViva({ valor }: { valor: string }) {
  return (
    <span className="inline-block overflow-hidden align-bottom">
      <span key={valor} className="cifra-sube inline-block font-mono font-bold">
        {valor}
      </span>
    </span>
  );
}

/* LOS CONTADORES DEL CARRITO (7-I). Todo sale del estado del pedido y del
 * mismo `calcularTotales`; SuperFast es la marca del pedido, sin monto. */
export function ContadoresEnVivo() {
  const { partidas, totales, encabezado } = usePedido();
  const digitalizaciones = digitalizacionesDe(partidas, listaValida(encabezado.lista)).length;
  const cortes = piezasConCorte(partidas);
  const celdas: { etiqueta: string; valor: string; prueba: string }[] = [
    { etiqueta: "Prendas", valor: String(totales.prendas), prueba: "prendas" },
    { etiqueta: "Logotipos", valor: String(totales.totalLogotipos), prueba: "logotipos" },
    { etiqueta: "Digitalizaciones", valor: String(digitalizaciones), prueba: "digitalizaciones" },
    { etiqueta: "Cortes de manga", valor: String(cortes), prueba: "cortes" },
  ];
  return (
    <dl
      data-testid="contadores-carrito"
      className="grid grid-cols-3 gap-x-3 gap-y-1.5 text-[11px] sm:grid-cols-6"
    >
      {celdas.map((c) => (
        <div key={c.prueba} data-testid={`contador-${c.prueba}`} className="min-w-0">
          <dt className="line-clamp-2 leading-tight break-words text-muted-foreground">
            {c.etiqueta}
          </dt>
          <dd className="text-sm text-foreground">
            <CifraViva valor={c.valor} />
          </dd>
        </div>
      ))}
      <div data-testid="contador-superfast" className="min-w-0">
        <dt className="line-clamp-2 leading-tight break-words text-muted-foreground">SuperFast</dt>
        {/* Sólo la marca (Diego, 2026-10-06): basta una partida marcada para que
         * el pedido viaje con @pSuperFast='S' (marca-super-fast.ts). */}
        <dd className="text-sm font-bold text-foreground">
          {superFastDelPedido(partidas) === "S" ? "Sí" : "No"}
        </dd>
      </div>
      <div data-testid="contador-total" className="min-w-0">
        <dt className="line-clamp-2 leading-tight break-words text-muted-foreground">
          Total con IVA
        </dt>
        <dd className="text-sm text-foreground">
          <CifraViva valor={formatoMXN(totales.total)} />
        </dd>
      </div>
    </dl>
  );
}
