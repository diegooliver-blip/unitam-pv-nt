import { ImageOff } from "lucide-react";
import { fotoDe } from "@/lib/fotos";
import { rangoPrenda, type Lista, type Prenda } from "@/lib/catalogo-oficial";
import { formatoMXN } from "@/lib/precios";
import { chipsDeRestriccion } from "@/lib/erp/restricciones-catalogo";
import { nombreDeFamilia } from "@/lib/descripcion-breve";
import { recordarFotoDeLaTarjeta } from "./vuelo-al-carrito";

/* LA TARJETA DE LA PRENDA DEL CATÁLOGO · una sola, la de la rejilla y la de
 * «Lo que suele comprar» (v44, 2026-11-30): mismo componente, mismas medidas,
 * mismo precio vigente (`rangoPrenda` de la lista del pedido). Lo único que
 * agrega la sección es `marca` (insignia sobre la foto) y `razon` (una línea). */

export function TarjetaPrenda({
  prenda: m,
  indice: i,
  nombre,
  clase,
  lista,
  agotada,
  onAbrir,
  marca,
  razon,
  testId = "tarjeta-prenda",
}: {
  prenda: Prenda;
  /** Posición en su rejilla: carga ansiosa de las primeras fotos. */
  indice: number;
  /** El nombre corto que la distingue de sus vecinas (`nombresParaTarjetas`). */
  nombre?: string | undefined;
  /** El filtro de familia vigente: con «Todas» la tarjeta dice su familia. */
  clase: string;
  lista: Lista;
  agotada: boolean;
  onAbrir: () => void;
  /** Insignia sobre la foto («Lo compra», «Lo compra seguido»). */
  marca?: string | undefined;
  /** Una línea de por qué está aquí («4 pedidos · último hace 3 meses…»). */
  razon?: string | undefined;
  testId?: string;
}) {
  const foto = fotoDe(m.foto);
  const rango = rangoPrenda(m.sku, lista);
  const chips = chipsDeRestriccion(m);
  return (
    <button
      type="button"
      data-testid={testId}
      data-sku={m.sku}
      onClick={(ev) => {
        recordarFotoDeLaTarjeta(ev.currentTarget);
        onAbrir();
      }}
      disabled={agotada}
      aria-disabled={agotada}
      className={`prendas-tarjeta ${agotada ? "opacity-60" : ""}`}
    >
      {/* La prenda es lo que se compra: la foto manda. Sin foto
       * el campo queda vacío y lo dice (placeholder honesto). */}
      <span className="prendas-tarjeta__foto">
        {foto ? (
          <img
            src={foto.mini}
            alt={m.descripcion}
            loading={i < 12 ? "eager" : "lazy"}
            decoding="async"
            ref={(el) => {
              if (el?.complete) el.dataset["cargada"] = "true";
            }}
            onLoad={(ev) => {
              (ev.currentTarget as HTMLImageElement).dataset["cargada"] = "true";
            }}
            className="foto-lazy"
          />
        ) : (
          <span className="prendas-tarjeta__pendiente">
            <span>
              <ImageOff
                className="mx-auto size-7 text-[var(--tela-texto-2)] opacity-50"
                strokeWidth={1.3}
              />
              <span className="mt-1.5 block text-[11px] leading-tight text-[var(--tela-texto-2)]">
                Foto pendiente
              </span>
            </span>
          </span>
        )}
        {agotada && m.cotizable ? (
          <span className="absolute top-2 left-2 rounded bg-warning px-2 py-1 text-[10px] font-medium text-warning-foreground">
            Agotado en tienda y almacén
          </span>
        ) : (
          marca && (
            <span
              className="absolute top-2 left-2 rounded bg-[var(--tela-navy)] px-2 py-1 text-[10px] font-semibold text-[var(--tela-fondo)]"
              data-testid="marca-lo-compra"
            >
              {marca}
            </span>
          )
        )}
      </span>
      <span className="prendas-tarjeta__info">
        {/* EL NOMBRE VUELVE, EN GRANDE (Diego, 2026-11-25: «no me salen
         * los nombres, sólo su precio; pon en grande su nombre y en
         * chiquito sus precios»). Sustituye el 2026-11-19. */}
        <span className="prendas-tarjeta__nombre" title={m.descripcion}>
          {nombre ?? m.descripcion}
        </span>
        <span className="prendas-familia" data-testid="familia-prenda">
          {/* La familia solo cuando el filtro es «Todas»: con
           * una familia elegida arriba, repetirla aquí truncaba
           * el nombre del modelo. Sin color no se dice nada (Diego, 2026-10-16). */}
          {[m.color, clase === "Todas" ? nombreDeFamilia(m.clase) : ""].filter(Boolean).join(" · ")}
        </span>
        {razon && (
          <span
            className="line-clamp-2 text-[11px] leading-tight text-[var(--tela-texto-2)]"
            title={razon}
            data-testid="razon-habitual"
          >
            {razon}
          </span>
        )}
        {chips.length > 0 && (
          <span className="flex flex-wrap gap-1" data-testid="chips-restriccion">
            {chips.map((c) => (
              <span
                key={c.texto}
                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                  c.tono === "aviso"
                    ? "bg-warning text-warning-foreground"
                    : "border border-[var(--tela-borde)] text-[var(--tela-texto-2)]"
                }`}
              >
                {c.texto}
              </span>
            ))}
          </span>
        )}
        <span className="prendas-tarjeta__precio">
          {!m.cotizable ? null : rango ? (
            <>
              {/* Etiqueta de papel: el monto manda, «desde» y
               * «+ IVA» bajan de voz (mismo texto). */}
              {rango.max > rango.min && <small>desde </small>}
              <b>{formatoMXN(rango.min)}</b>
              <small> + IVA</small>
            </>
          ) : (
            "sin precio en esta lista"
          )}
        </span>
      </span>
    </button>
  );
}
