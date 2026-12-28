import { ImageOff } from "lucide-react";
import { fotoDe } from "@/lib/fotos";
import { rangoPrenda, type Lista, type Prenda } from "@/lib/catalogo-oficial";
import { formatoMXN } from "@/lib/precios";
import { chipsDeRestriccion } from "@/lib/erp/restricciones-catalogo";
import { nombreDeFamilia } from "@/lib/descripcion-breve";
import { colorYTelaDe } from "@/lib/catalogo/color-y-tela";
import { recordarFotoDeLaTarjeta } from "./vuelo-al-carrito";
import { MarcaFotoReferencia } from "./MarcaFotoReferencia";

/* LA TARJETA DE LA PRENDA DEL CATÁLOGO · una sola, la de la rejilla y la de
 * «Lo que suele comprar» (v44, 2026-11-30): mismo componente, mismas medidas,
 * mismo precio vigente (`rangoPrenda` de la lista del pedido). Lo único que
 * agrega la habitual es `marca` (insignia sobre la foto) y `razon` (una línea
 * corta sobre la foto).
 *
 * VITRINA (Diego, 2026-11-30: «tipo tienda online… super clean»): la foto
 * manda, arriba; abajo el nombre y una línea con el precio. Las reglas del
 * ERP («Sin corte de manga») van como insignia chica sobre la foto para que
 * todas las tarjetas tengan el mismo alto de texto. Estilos en
 * `catalogo-alta-costura.css` (§1). */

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
  /** Una línea de por qué está aquí («4 pedidos · 0M a XL»). */
  razon?: string | undefined;
  testId?: string;
}) {
  const foto = fotoDe(m.foto);
  const rango = rangoPrenda(m.sku, lista);
  const chips = chipsDeRestriccion(m);
  /* Color y tela EXACTOS del ERP, a la vista sin abrir la prenda (Diego,
   * 2026-12-09). Sin dato del ERP no se pinta nada (`color-y-tela.ts`). */
  const { color: colorErp, tela: telaErp } = colorYTelaDe(m);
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
                className="mx-auto size-6 text-[var(--tela-texto-2)] opacity-50"
                strokeWidth={1.3}
              />
              <span className="mt-1 block text-[11px] leading-tight text-[var(--tela-texto-2)]">
                Foto pendiente
              </span>
            </span>
          </span>
        )}
        {foto && <MarcaFotoReferencia modelo={m.foto} chica />}
        {agotada && m.cotizable ? (
          <span className="prendas-tarjeta__marca" data-tono="aviso">
            Agotado en tienda y almacén
          </span>
        ) : (
          marca && (
            <span className="prendas-tarjeta__marca" data-testid="marca-lo-compra">
              {marca}
            </span>
          )
        )}
        {(chips.length > 0 || razon) && (
          <span className="prendas-tarjeta__chips">
            {/* La razón de la habitual, sintetizada («3 pedidos · 0M a XL»). */}
            {razon && (
              <span title={razon} data-testid="razon-habitual">
                {razon}
              </span>
            )}
            {chips.length > 0 && (
              <span className="contents" data-testid="chips-restriccion">
                {chips.map((c) => (
                  <span key={c.texto} data-tono={c.tono === "aviso" ? "aviso" : undefined}>
                    {c.texto}
                  </span>
                ))}
              </span>
            )}
          </span>
        )}
      </span>
      <span className="prendas-tarjeta__info">
        {/* EL NOMBRE MANDA, EL PRECIO EN CHICO (Diego, 2026-11-25: «pon en
         * grande su nombre y en chiquito sus precios»). */}
        <span className="prendas-tarjeta__nombre" title={m.descripcion}>
          {nombre ?? m.descripcion}
        </span>
        {(colorErp || telaErp) && (
          <span
            className="prendas-tarjeta__color-tela"
            data-testid="color-y-tela"
            title={[colorErp, telaErp].filter(Boolean).join(" · ")}
          >
            {colorErp && <b data-testid="color-exacto">{colorErp}</b>}
            {telaErp && <span data-testid="tela-exacta">{telaErp}</span>}
          </span>
        )}
        <span className="prendas-tarjeta__pie">
          <span className="prendas-tarjeta__precio">
            {!m.cotizable ? null : rango ? (
              <>
                {rango.max > rango.min && <small>desde </small>}
                <b>{formatoMXN(rango.min)}</b>
                <small> + IVA</small>
              </>
            ) : (
              "sin precio en esta lista"
            )}
          </span>
          <span className="prendas-familia" data-testid="familia-prenda">
            {/* La familia solo cuando el filtro es «Todas»: con una familia
             * elegida arriba, repetirla aquí sobra. Sin color no se dice
             * nada (Diego, 2026-10-16). */}
            {/* El color ya va arriba, exacto, en su renglón: aquí no se repite. */}
            {[colorErp ? "" : m.color, clase === "Todas" ? nombreDeFamilia(m.clase) : ""]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
      </span>
    </button>
  );
}
