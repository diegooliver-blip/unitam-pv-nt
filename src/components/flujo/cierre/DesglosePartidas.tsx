import { useState } from "react";
import { MuestraEnTela } from "@/components/erp/bordado/portal/MuestraEnTela";
import { EditorDePartida } from "@/components/EditorDePartida";
import { InterruptorBordado } from "@/components/SeleccionBordado";
import { llevaBordado, tieneBordadoDefinido } from "@/lib/bordado-para-todas";
import { ImageOff, Scissors, Sparkles, Trash2, TriangleAlert } from "lucide-react";
import { SIN_COSTO, bordadosDeRenglon, type Partida } from "@/lib/calculo";
import { bordaLaManga, seRecortaLaManga } from "@/lib/manga-del-renglon";
import { fotoDe } from "@/lib/fotos";
import { nombreDeLogo, urlArteLogo } from "@/lib/logos-norte-url";
import { arteAlNtDe } from "@/lib/imagen-al-nt";
import { formatoMXN } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import { cargosDeDigitalizacion } from "@/lib/digitalizacion";
import { presentacionDeCobro } from "@/lib/presentacion-de-cobro";
import { RenglonesDePrenda } from "./NotaDeCobro";
import { LogotiposPorPrenda } from "./LogotiposPorPrenda";
import { CuatroVistasDeLaPrenda } from "./CuatroVistasDeLaPrenda";

/* EL PEDIDO DEL CIERRE, EDITABLE EN SU LUGAR (Diego, 2026-10-06 — bloqueado en
 * docs/DEFINIDO-POR-DIEGO.md). Cada prenda trae desplegadas sus opciones como
 * en el carrito: tallas y piezas, «Agregar talla», modelo y lista
 * (`EditorDePartida`), Lleva/Sin bordado (`InterruptorBordado`), «Cortar
 * manga» y quitar la prenda. Debajo, su nota de cobro. Los montos siguen
 * saliendo de la nota de cobro (`presentacionDeCobro`), que lee el motor y
 * cuadra con el servidor; aquí no se calcula nada.
 *
 * La lista del encabezado ya se dice una vez en el resumen; por partida sólo
 * se nombra cuando es OTRA lista. */
/** La foto es botón sólo si hay foto que abrir; si no, una caja. */
function Contenedor({
  type,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { "data-testid"?: string }) {
  return type ? (
    <button type={type} {...props} />
  ) : (
    <span {...(props as React.HTMLAttributes<HTMLSpanElement>)} />
  );
}

export function DesglosePartidas({
  onIrBordado,
}: {
  onIrBordado?: ((partidaId?: string) => void) | undefined;
}) {
  const { partidas, folio, encabezado, opciones, totales, eliminarPartida } = usePedido();
  /** La partida cuyas 4 vistas están abiertas (función premium, 2026-10-13). */
  const [vistasDe, setVistasDe] = useState<string | null>(null);
  const abierta = partidas.find((x) => x.id === vistasDe) ?? null;
  const fotoAbierta = abierta ? fotoDe(abierta.modelo) : null;
  const nota = presentacionDeCobro({
    partidas,
    opciones,
    totales,
    digitalizaciones: cargosDeDigitalizacion(partidas),
  });
  return (
    <>
      {abierta && fotoAbierta && (
        <CuatroVistasDeLaPrenda
          partida={abierta}
          foto={fotoAbierta}
          titulo={abierta.descripcion}
          onCerrar={() => setVistasDe(null)}
        />
      )}
      <ul className="cierre-prendas space-y-4 [&>li]:stagger">
        {partidas.map((p, iP) => {
          const renglon = nota.prendas.find((x) => x.id === p.id);
          const foto = fotoDe(p.modelo);
          /* LA MUESTRA EN TELA: un retazo del color de ESTA prenda con cada
           * logotipo distinto ya bordado encima. El mismo logo en varias
           * posiciones o tallas es una sola muestra. */
          const artes = new Map<string, string>();
          for (const r of p.renglones)
            for (const bo of Object.values(r.elecciones)) {
              if (bo.modo !== "imagen" || !(bo.logo || bo.logoNombre)) continue;
              /* LA ELEGIDA (Diego, 2026-10-07): la muestra enseña la imagen
               * del circulito, tal cual (`arteAlNtDe`). */
              const src =
                arteAlNtDe(bo).png ??
                (bo.arteDelCliente && bo.logoNombre.startsWith("data:")
                  ? bo.logoNombre
                  : bo.logo.trim()
                    ? urlArteLogo(bo.logo)
                    : "");
              if (src && !artes.has(src)) artes.set(src, nombreDeLogo(bo.logo, bo.logoNombre));
            }
          return (
            <li
              key={p.id}
              className="cierre-prenda surface rounded-2xl px-5 py-5"
              data-testid="cierre-prenda"
              style={{ ["--i" as string]: String(iP) }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  {/* La foto real de la prenda: el cliente reconoce lo que
                   * pidió por la imagen, no por el modelo de 13 caracteres. */}
                  <Contenedor
                    {...(foto
                      ? {
                          type: "button" as const,
                          onClick: () => setVistasDe(p.id),
                          "aria-label": `Ver las 4 vistas de ${renglon?.titulo ?? p.descripcion} con sus logotipos`,
                          "data-testid": "abrir-cuatro-vistas",
                          className:
                            "press group relative block w-20 shrink-0 overflow-hidden rounded-xl border border-border bg-secondary transition-shadow hover:border-azure hover:shadow-md",
                        }
                      : {
                          className:
                            "block w-20 shrink-0 overflow-hidden rounded-xl border border-border bg-secondary",
                        })}
                  >
                    <span className="block aspect-[3/4]">
                      {foto ? (
                        <img
                          src={foto.mini}
                          alt=""
                          ref={(el) => {
                            if (el?.complete) el.dataset["cargada"] = "true";
                          }}
                          onLoad={(ev) => {
                            (ev.currentTarget as HTMLImageElement).dataset["cargada"] = "true";
                          }}
                          className="foto-lazy size-full object-contain"
                        />
                      ) : (
                        <span className="grid size-full place-items-center">
                          <ImageOff className="size-4 text-muted-foreground/60" />
                        </span>
                      )}
                    </span>
                    {foto && (
                      /* PREMIUM: la foto abre las 4 vistas con los logotipos. */
                      <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-navy/85 py-0.5 text-[10px] font-semibold text-white">
                        <Sparkles className="size-3" aria-hidden />4 vistas
                      </span>
                    )}
                  </Contenedor>
                  <div className="min-w-0">
                    {/* En lenguaje del cliente; la clave del modelo, en letra chica. */}
                    <p className="text-base leading-snug font-bold text-foreground">
                      {renglon?.titulo ?? p.descripcion}
                    </p>
                    <p className="nota-cobro__clave mt-0.5 text-[11px]">
                      {p.modelo}
                      {p.lista !== encabezado.lista && <> · lista {p.lista}</>}
                    </p>
                    {folio && (
                      <EstadoDelBordado
                        lleva={llevaBordado(p)}
                        definido={tieneBordadoDefinido(p)}
                      />
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  {renglon && (
                    <p className="text-right">
                      <span className="block font-display text-xl font-bold tabular-nums text-foreground">
                        {formatoMXN(renglon.importe)}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        prendas y bordados
                      </span>
                    </p>
                  )}
                  {!folio && <QuitarPrenda partida={p} onQuitar={() => eliminarPartida(p.id)} />}
                </div>
              </div>

              {/* LAS OPCIONES DE LA PRENDA, DESPLEGADAS: lo mismo que el carrito. */}
              {!folio && (
                <div className="cierre-prenda__editar" data-testid="cierre-prenda-editar">
                  <EditorDePartida partida={p} />
                  {seRecortaLaManga(p.modelo) && <CortarManga partida={p} />}
                  <InterruptorBordado
                    partida={p}
                    onPersonalizar={onIrBordado ? (id: string) => onIrBordado(id) : undefined}
                  />
                  <LogotiposPorPrenda partida={p} />
                  {/* «Datos del logotipo nuevo» ya no va aquí (Diego, 2026-10-14:
                   * «se ve muy amontonado»). Descripción y tela se capturan en el
                   * paso 3, en «Telas de muestra» al final y en «Falta capturar»
                   * de «Simular envío»; ningún dato se pierde. */}
                </div>
              )}

              {artes.size > 0 && (
                <div className="mt-3 flex flex-wrap gap-3" data-testid="muestras-en-tela">
                  {[...artes].map(([src, nombre]) => (
                    <MuestraEnTela
                      key={src}
                      arte={src}
                      /* La elegida ya es lo que se ve: sin puntada encima. */
                      pintarPuntada={false}
                      nombreLogo={nombre}
                      colorPrenda={p.color}
                      fotoPrenda={foto?.mini ?? null}
                    />
                  ))}
                </div>
              )}

              {/* LA NOTA DE COBRO DE ESTA PRENDA: tallas y piezas, y sangrados
               * debajo sus bordados con «c/u × piezas» y sus cargos. Los montos
               * vienen de `presentacionDeCobro`, que cuadra con el servidor. */}
              {renglon && <RenglonesDePrenda prenda={renglon} />}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/* Con folio el pedido ya no se edita: sólo se dice si lleva bordado. */
function EstadoDelBordado({
  lleva,
  definido,
  onDefinir,
}: {
  lleva: boolean;
  definido: boolean;
  onDefinir?: (() => void) | undefined;
}) {
  if (!lleva) return <p className="mt-1 text-[11px] text-muted-foreground">Sin bordado</p>;
  return (
    <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] leading-snug">
      <span className={definido ? "text-primary" : "text-warning-foreground"}>
        {definido ? "Bordado definido" : "Falta definir el bordado"}
      </span>
      {!definido && onDefinir && (
        <button
          type="button"
          onClick={onDefinir}
          className="touch press inline-flex items-center rounded-lg border border-primary/40 bg-card px-3 font-bold text-primary"
        >
          Personalizar bordado
        </button>
      )}
    </p>
  );
}

/* QUITAR LA PRENDA. Si ya lleva bordados, el primer toque pide confirmar en el
 * mismo lugar (sin diálogo del navegador): se pierde lo que se definió. */
function QuitarPrenda({ partida: p, onQuitar }: { partida: Partida; onQuitar: () => void }) {
  const [confirmar, setConfirmar] = useState(false);
  const bordados = p.renglones.reduce((n, r) => n + bordadosDeRenglon(r).length, 0);
  if (confirmar)
    return (
      <span className="flex flex-col items-end gap-1">
        <button
          type="button"
          onClick={onQuitar}
          className="press inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-destructive bg-card px-3 text-xs font-bold text-destructive"
        >
          <Trash2 className="size-4" aria-hidden />
          Quitar con {bordados} {bordados === 1 ? "bordado" : "bordados"}
        </button>
        <button
          type="button"
          onClick={() => setConfirmar(false)}
          className="min-h-8 text-xs font-semibold text-muted-foreground underline"
        >
          No quitar
        </button>
      </span>
    );
  return (
    <button
      type="button"
      onClick={() => (bordados > 0 ? setConfirmar(true) : onQuitar())}
      aria-label={`Quitar ${p.descripcion} del pedido`}
      className="press inline-grid size-11 place-items-center rounded-lg border border-border bg-card text-muted-foreground"
    >
      <Trash2 className="size-4" />
    </button>
  );
}

/* «CORTAR MANGA» EN EL RESUMEN · solo donde el carrito ofrece «Recortar a corta».
 *
 * Hace exactamente lo que «Recortar a corta» del carrito: escribe `manga` y
 * `recorte` del renglón (`conCorteDeManga`), y de ahí salen el cargo, el
 * carrito, el PDF, la ficha y lo que recalcula el servidor. Con varias tallas,
 * un chip por talla; el botón grande las cambia todas. El cargo es DEMO. La
 * firma la tira la huella del cobro, como cualquier cambio de dinero. */
function CortarManga({ partida: p }: { partida: Partida }) {
  const { cambiarMangaDeRenglon } = usePedido();
  const [tocada, setTocada] = useState(false);
  const rs = p.renglones.filter((r) => r.cantidad > 0);
  if (rs.length === 0) return null;
  const todas = rs.every((r) => r.recorte);
  const alguna = rs.some((r) => r.recorte);
  const cambiar = (skus: string[] | null, cortar: boolean) => {
    setTocada(true);
    cambiarMangaDeRenglon(p.id, skus, cortar);
  };
  const chip = (activo: boolean) =>
    `press inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
      activo
        ? "border-primary bg-brand-100 text-primary"
        : "border-border bg-card text-muted-foreground"
    }`;
  return (
    <div className="mt-2 border-t border-border pt-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-pressed={todas}
          onClick={() => cambiar(null, !todas)}
          className={chip(todas)}
        >
          <Scissors className="size-3.5" />
          Cortar manga{rs.length > 1 ? " · todas" : ""}
        </button>
        {rs.length > 1 &&
          rs.map((r) => (
            <button
              key={r.sku}
              type="button"
              aria-pressed={r.recorte}
              aria-label={`Cortar manga de la talla ${r.talla}`}
              onClick={() => cambiar([r.sku], !r.recorte)}
              className={chip(r.recorte)}
            >
              {r.talla}
            </button>
          ))}
        <span className="text-[11px] font-semibold text-muted-foreground">{SIN_COSTO}</span>
      </div>
      {bordaLaManga(p) && (tocada || alguna) && (
        <p
          role="status"
          className="mt-1.5 flex items-start gap-1.5 text-[11px] font-semibold text-warning-foreground"
        >
          <TriangleAlert className="mt-px size-3.5 shrink-0" />
          Lleva bordado en la manga: revisa su posición en el bordado.
        </p>
      )}
    </div>
  );
}
