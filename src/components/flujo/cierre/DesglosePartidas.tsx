import { MuestraEnTela } from "@/components/erp/bordado/portal/MuestraEnTela";
import { llevaBordado, tieneBordadoDefinido } from "@/lib/bordado-para-todas";
import { ImageOff } from "lucide-react";
import { fotoDe } from "@/lib/fotos";
import { nombreDeLogo, urlArteLogo } from "@/lib/logos-norte-url";
import { formatoMXN } from "@/lib/datos-reales";
import { usePedido } from "@/lib/pedido-erp";
import { cargosDeDigitalizacion } from "@/lib/digitalizacion";
import { presentacionDeCobro } from "@/lib/presentacion-de-cobro";
import { RenglonesDePrenda } from "./NotaDeCobro";

/* EL PEDIDO DEL CIERRE, EN SÓLO LECTURA (auditoría UX §3b y #4).
 *
 * Antes esta lista repetía el carrito entero —steppers, «Agregar talla», los
 * selects de modelo y de lista, Lleva/Sin bordado y «Cortar manga»—: la misma
 * pantalla dos veces. Ahora se lee, y lo que se cambia se cambia en UN lugar:
 * «Editar» (en Paso4Cerrar) abre la hoja del carrito. Los montos siguen saliendo
 * de la nota de cobro (`presentacionDeCobro`), que lee el motor y cuadra con
 * el servidor; aquí no se calcula nada.
 *
 * La lista del encabezado ya se dice una vez en el resumen; por partida sólo
 * se nombra cuando es OTRA lista. */
export function DesglosePartidas({
  onIrBordado,
}: {
  onIrBordado?: ((partidaId?: string) => void) | undefined;
}) {
  const { partidas, folio, encabezado, opciones, totales } = usePedido();
  const nota = presentacionDeCobro({
    partidas,
    opciones,
    totales,
    digitalizaciones: cargosDeDigitalizacion(partidas),
  });
  return (
    <ul className="mt-5 space-y-3 [&>li]:stagger">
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
            const src =
              bo.arteDelCliente && bo.logoNombre.startsWith("data:")
                ? bo.logoNombre
                : bo.logo.trim()
                  ? urlArteLogo(bo.logo)
                  : "";
            if (src && !artes.has(src)) artes.set(src, nombreDeLogo(bo.logo, bo.logoNombre));
          }
        return (
          <li
            key={p.id}
            className="surface rounded-2xl px-4 py-4"
            style={{ ["--i" as string]: String(iP) }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                {/* La foto real de la prenda: el cliente reconoce lo que
                 * pidió por la imagen, no por el modelo de 13 caracteres. */}
                <span className="block w-14 shrink-0 overflow-hidden rounded-lg border border-border bg-secondary">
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
                        className="foto-lazy size-full object-cover"
                      />
                    ) : (
                      <span className="grid size-full place-items-center">
                        <ImageOff className="size-4 text-muted-foreground/60" />
                      </span>
                    )}
                  </span>
                </span>
                <div className="min-w-0">
                  {/* En lenguaje del cliente; la clave del modelo, en letra chica. */}
                  <p className="text-sm font-bold text-foreground">
                    {renglon?.titulo ?? p.descripcion}
                  </p>
                  <p className="nota-cobro__clave text-[11px]">
                    {p.modelo}
                    {p.lista !== encabezado.lista && <> · lista {p.lista}</>}
                  </p>
                  <EstadoDelBordado
                    lleva={llevaBordado(p)}
                    definido={tieneBordadoDefinido(p)}
                    onDefinir={!folio && onIrBordado ? () => onIrBordado(p.id) : undefined}
                  />
                </div>
              </div>
              {renglon && (
                <p className="text-right">
                  <span className="block font-display text-lg font-bold tabular-nums text-foreground">
                    {formatoMXN(renglon.importe)}
                  </span>
                  <span className="block text-[11px] text-muted-foreground">
                    prendas y bordados
                  </span>
                </p>
              )}
            </div>

            {artes.size > 0 && (
              <div className="mt-3 flex flex-wrap gap-3" data-testid="muestras-en-tela">
                {[...artes].map(([src, nombre]) => (
                  <MuestraEnTela
                    key={src}
                    arte={src}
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
  );
}

/* Lleva / no lleva, dicho; se cambia en el carrito. Si lleva y falta
 * definirlo, el atajo al estudio de ESA prenda se queda: es lo que resuelve
 * el impedimento, no un control repetido del carrito. */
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
