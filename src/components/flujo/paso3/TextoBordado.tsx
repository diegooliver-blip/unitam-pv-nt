import { useMemo, useState } from "react";
import { ElegirDeLista } from "@/components/ElegirDeLista";
import { familiaCssDe } from "@/lib/fuentes-de-bordado";
import { anchoParaTextoCm, textoCabe } from "@/lib/restricciones-logotipo";
import { Maximize2, Search, X } from "lucide-react";
import { formatoMXN, type Lista } from "@/lib/precios";
import {
  FUENTES_TEXTO,
  AVISA_PASANDO_CARACTERES,
  enMostrador,
  renglonEfectivo,
  type RenglonDeTexto,
} from "@/lib/bordado";
import { type Eleccion } from "@/lib/pedido-erp";
import type { PosicionPrevia } from "@/lib/bordado";
import { HILOS_DISPONIBLES, AVISO_BUSQUEDA } from "@/lib/catalogo-hilos";
import {
  altoQueEntra,
  FUENTE_POR_OMISION,
  fuenteDeTexto,
  articuloDeTexto,
  cuantosTextosDe,
  MAX_RENGLONES_TEXTO,
  MOTIVO_SIN_ALTO_MINIMO,
  precioTexto,
  renglonesDeTexto,
  revisarTexto,
} from "@/lib/texto-bordado";
import { cveColorDelErp, nombreDelHilo } from "@/lib/catalogo-hilos";
import {
  LARGO_MAX_TEXTO,
  LETRAS_PARA_TEXTO,
  longitudDeLetra,
  revisarRenglon,
  type NumeroDeRenglon,
} from "@/lib/erp/textos-bordados";

const NOMBRE_DEL_RENGLON = ["Nombre", "Departamento", "Texto 3"] as const;
/* Sólo los hilos que se pueden mandar al NT: los que tienen cve_color en pvcatcolor. */
const HILOS_CON_CLAVE_DEL_ERP = HILOS_DISPONIBLES.filter((h) => cveColorDelErp(h.clave) != null);

/* Por dónde se encuentran en el buscador único (C4, 2026-12-21): sólo lo que
 * se lee en el renglón, clave y nombre, como el SP del ERP. */
type HiloDeLaLista = (typeof HILOS_CON_CLAVE_DEL_ERP)[number];
type LetraDeLaLista = (typeof LETRAS_PARA_TEXTO)[number];
/* El nombre que ve la sucursal (`nombreDelHilo`, el español del ERP) y, además,
 * el `cve_color`: lo mismo que mira `buscarHiloDeTexto`. */
const camposDeHilo = (h: HiloDeLaLista) => ({
  nombre: nombreDelHilo(h),
  clave: h.clave,
  extras: h.erp?.cveColor ? [h.erp.cveColor] : [],
});
const llaveDeHilo = (h: HiloDeLaLista) => h.clave;
const camposDeLetra = (l: LetraDeLaLista) => ({ nombre: l.nombre, clave: l.cve });
const llaveDeLetra = (l: LetraDeLaLista) => l.cve;

/* LA HERRAMIENTA DE TEXTO · el bordado que no es un logotipo.
 *
 * QUÉ ERA. Un campo de 24 caracteres, dos botones de fuente y una rueda de
 * color. Nada de eso tocaba al ERP: el texto se superponía sobre la foto con
 * un tamaño fijo, no se medía, no se validaba contra la posición, y —lo más
 * caro— se cobraba como si fuera un logotipo de imagen, porque el precio
 * pasaba por la matriz técnica × tamaño y el texto no vive ahí.
 *
 * QUÉ ES AHORA, con las reglas reales (ver `src/lib/texto-bordado.ts` para las
 * citas de cada una):
 *
 *   1. SE MIDE. El alto de letra en centímetros es el parámetro que maneja la
 *      máquina y el único que se elige; el ancho SIEMPRE se deriva del texto.
 *   2. SE VALIDA CONTRA LA POSICIÓN. El ancho resultante se compara con la
 *      medida máxima real de esa posición, y si no cabe se dice y se ofrece
 *      el ajuste —que REDUCE, nunca amplía, como manda el ERP—.
 *   3. SON HASTA TRES RENGLONES, porque el ERP imprime tres y no hay dónde
 *      poner un cuarto.
 *   4. EL HILO SALE DEL CATÁLOGO REAL IRIS, con su clave —que es la misma con
 *      la que se pide—, no de una rueda de color que no corresponde a ningún
 *      hilo que exista.
 *   5. EL PRECIO ES EL DEL ARTÍCULO DE TEXTO, LG006A o LG007A según la
 *      posición, y se enseña con su SKU para que se pueda rastrear.
 *
 * LO QUE SIGUE SIENDO ESTIMADO VA MARCADO. El ancho por carácter lo tabula el
 * ERP en `CatLetrasTamanios` y ese vaciado no ha llegado; mientras tanto la
 * medida sale de la tipografía de la vista previa y lo dice en pantalla. No se
 * afirma que un texto cabe: se afirma que no se encontró impedimento.
 */
export function Texto({
  el,
  pos,
  lista,
  onCambiar,
  medidaDelErp,
}: {
  el: Eleccion;
  pos: PosicionPrevia;
  lista: Lista;
  onCambiar: (t: Eleccion["texto"]) => void;
  /** Ancho/diámetro de la posición en la talla, del ERP. `undefined` = sin
   *  ERP (no se compara); `{null, null}` = el ERP no la tiene y el SP usa 13 cm. */
  medidaDelErp?: { ancho: number | null; diametro: number | null } | undefined;
}) {
  const t = el.texto;
  const [buscaHilo, setBuscaHilo] = useState("");

  const renglones = renglonesDeTexto(t.texto);
  const revision = revisarTexto({
    texto: t.texto,
    altoLetraCm: t.altoLetraCm,
    tipoLetra: t.tipoLetra ?? "",
    anchoDisponibleCm: pos.maxCm,
  });
  const cabe = altoQueEntra(renglones, t.altoLetraCm, pos.maxCm ?? 0, t.tipoLetra ?? "");
  const noCabe = pos.maxCm != null && cabe < t.altoLetraCm;
  /* LA REGLA VIVA DEL ERP (Usp_ObtieneCaracteresTextosPrendas): no cuenta
   * caracteres, compara el largo contra el ancho de la posición. Los espacios
   * imaginarios ya van estimados dentro de `medirTexto`, por eso el 0. */
  const cabeEnElErp =
    medidaDelErp === undefined || renglones.length === 0
      ? true
      : textoCabe(revision.medida.anchoCm * 10, 0, medidaDelErp);

  const cuantos = cuantosTextosDe(pos.descripcion);
  const articulo = articuloDeTexto(cuantos);
  const precio = precioTexto(cuantos, lista);

  const hilo = t.hiloClave ? HILOS_DISPONIBLES.find((h) => h.clave === t.hiloClave) : undefined;
  const sugeridos = useMemo(() => {
    const q = buscaHilo.trim().toLowerCase();
    if (q === "") return [];
    return HILOS_DISPONIBLES.filter(
      (h) =>
        h.clave.toLowerCase().includes(q) ||
        h.nombre.toLowerCase().includes(q) ||
        h.alias.some((a) => a.includes(q)),
    ).slice(0, 6);
  }, [buscaHilo]);

  const largoDelMasLargo = Math.max(0, ...renglones.map((r) => r.length));

  return (
    <div>
      {/* EL CAMPO ES UN TEXTAREA Y NO UN INPUT porque el bordado de un uniforme
       * casi nunca es una sola línea: es el nombre y debajo el puesto. Con un
       * input, el segundo renglón no existía y la vendedora lo metía con un
       * guion en la misma línea, que es lo que después sale mal bordado. */}
      <textarea
        value={t.texto}
        rows={2}
        onChange={(e) => onCambiar({ ...t, texto: e.target.value })}
        placeholder={"Nombre\nPuesto"}
        aria-label="Texto que va bordado"
        className="w-full resize-none rounded-xl border border-input bg-card px-3 py-2.5 text-base leading-snug font-semibold outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
      />
      <p className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>
          Enter para otro renglón · hasta {MAX_RENGLONES_TEXTO}
          {renglones.length > 0 &&
            ` · ${renglones.length} ${renglones.length === 1 ? "renglón" : "renglones"}`}
        </span>
        {/* Los 24 caracteres dejan de ser un candado y pasan a ser lo que
         * siempre fueron: el punto donde conviene avisar. El tope de verdad lo
         * decide la posición y la talla, y lo decide el ERP al guardar. */}
        {/* El tope duro SÍ existe: pvpednombre guarda cada renglón en
         * varchar(50) (2026-10-08). Pasado de 50 no se recorta: se avisa y el
         * pedido no sale hasta que se corrija (textos-entrega.ts). */}
        {largoDelMasLargo > LARGO_MAX_TEXTO ? (
          <span
            className="font-semibold tabular-nums text-destructive"
            data-testid="texto-pasa-de-50"
          >
            Un renglón lleva {largoDelMasLargo} letras; caben {LARGO_MAX_TEXTO}
          </span>
        ) : (
          largoDelMasLargo > AVISA_PASANDO_CARACTERES && (
            <span className="font-semibold tabular-nums text-warning-foreground">
              {largoDelMasLargo} caracteres en un renglón
            </span>
          )
        )}
      </p>

      {/* ── Letra y color del ERP, por renglón (2026-10-06) ──────────────────
       * Renglón 1 = nombre, 2 = depto, 3 = texto3 de pvpednombre. La letra sale
       * del catálogo del ERP (pvcatletras activas con caracteres) y el color se
       * hereda del hilo de abajo salvo que se elija otro. Reglas y citas en
       * src/lib/erp/textos-bordados.ts. */}
      {renglones.length > 0 && (
        <div className="mt-2 space-y-2" data-testid="texto-por-renglon">
          {renglones.map((linea, i) => {
            const ef = renglonEfectivo(t, i);
            const propio = t.porRenglon?.[i];
            const rev = revisarRenglon({
              renglon: (i + 1) as NumeroDeRenglon,
              texto: linea,
              cveLetra: ef.tipoLetra,
              hiloIris: ef.hiloClave,
              anchoDisponibleCm: medidaDelErp ? anchoParaTextoCm(medidaDelErp) : null,
            });
            const tope = longitudDeLetra(ef.tipoLetra);
            const cambiarRenglon = (cambio: Partial<RenglonDeTexto>) => {
              const lista: RenglonDeTexto[] = Array.from(
                { length: MAX_RENGLONES_TEXTO },
                (_, k) => t.porRenglon?.[k] ?? { hiloClave: null, tipoLetra: null },
              );
              const previo = lista[i] ?? { hiloClave: null, tipoLetra: null };
              lista[i] = {
                hiloClave: cambio.hiloClave === undefined ? previo.hiloClave : cambio.hiloClave,
                tipoLetra: cambio.tipoLetra === undefined ? previo.tipoLetra : cambio.tipoLetra,
              };
              onCambiar({ ...t, porRenglon: lista });
            };
            const letraElegida = LETRAS_PARA_TEXTO.find((l) => l.cve === ef.tipoLetra) ?? null;
            const hiloElegido =
              HILOS_CON_CLAVE_DEL_ERP.find((h) => h.clave === propio?.hiloClave) ?? null;
            return (
              <div key={i} className="rounded-xl border border-border bg-card px-2.5 py-2">
                <p className="flex items-baseline justify-between gap-2 text-[11px]">
                  <span className="min-w-0 truncate font-semibold text-foreground">
                    {i + 1} · {NOMBRE_DEL_RENGLON[i]} · {linea}
                  </span>
                  <span
                    className={`shrink-0 font-semibold tabular-nums ${
                      rev.largo > LARGO_MAX_TEXTO || (tope != null && rev.largo > tope)
                        ? "text-warning-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    {/* NV-11: sin «/50»; sólo la longitud de la letra (pvcatletras). */}
                    {tope != null ? `${rev.largo}/${tope}` : rev.largo}
                  </span>
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <ElegirDeLista
                    etiquetaDelCampo={`Tipo de letra del renglón ${i + 1}`}
                    valor={
                      letraElegida ? (
                        <span className="min-w-0 truncate">
                          {letraElegida.cve} · {letraElegida.nombre}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Tipo de letra…</span>
                      )
                    }
                    items={LETRAS_PARA_TEXTO}
                    campos={camposDeLetra}
                    llave={llaveDeLetra}
                    elegida={ef.tipoLetra ?? null}
                    onElegir={(l) => cambiarRenglon({ tipoLetra: l.cve })}
                    quitar={{
                      etiqueta: "Sin tipo de letra",
                      onClick: () => cambiarRenglon({ tipoLetra: null }),
                    }}
                    etiqueta={`Buscar tipo de letra del renglón ${i + 1}`}
                    placeholder="Buscar letra: cursiva, 14…"
                    testids={{ opcion: "opcion-de-letra" }}
                  />
                  {/* Hilos: SIN error de dedo, como el SP del ERP («rojo» no trae
                   * NARANJA). */}
                  <ElegirDeLista
                    etiquetaDelCampo={`Color del renglón ${i + 1}`}
                    valor={
                      hiloElegido ? (
                        <span className="min-w-0 truncate">
                          {hiloElegido.clave} · {nombreDelHilo(hiloElegido)}
                        </span>
                      ) : (
                        <span className="min-w-0 truncate text-muted-foreground">
                          {t.hiloClave ? `Igual que el hilo (${t.hiloClave})` : "Color…"}
                        </span>
                      )
                    }
                    items={HILOS_CON_CLAVE_DEL_ERP}
                    campos={camposDeHilo}
                    llave={llaveDeHilo}
                    elegida={propio?.hiloClave ?? null}
                    onElegir={(h) => cambiarRenglon({ hiloClave: h.clave })}
                    quitar={{
                      etiqueta: t.hiloClave ? `Igual que el hilo (${t.hiloClave})` : "Sin color",
                      onClick: () => cambiarRenglon({ hiloClave: null }),
                    }}
                    tolerancia={false}
                    etiqueta={`Buscar color del renglón ${i + 1}`}
                    placeholder="Buscar hilo: rojo, 1018…"
                    testids={{ opcion: "opcion-de-hilo" }}
                  />
                </div>
                {[...rev.bloqueos, ...rev.avisos].length > 0 && (
                  <ul className="mt-1.5 space-y-0.5">
                    {rev.bloqueos.map((m) => (
                      <li
                        key={m}
                        role="alert"
                        className="text-[11px] leading-snug font-semibold text-destructive"
                      >
                        {m}
                      </li>
                    ))}
                    {rev.avisos.map((m) => (
                      <li key={m} className="text-[11px] leading-snug text-warning-foreground">
                        {m}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── El alto de letra: sale de la fuente del ERP (Diego, 2026-10-16) ──
       * Se quitó el alto libre 0.4-10 cm. PENDIENTE PARA EL AGENTE DE UI: el
       * selector de las 16 fuentes (FUENTES_PARA_PRENDA) y la revisión
       * completa (revisarTextoBordado) de `@/lib/texto-bordado`. */}
      <p className="mt-3 mb-1.5 text-[13px] font-semibold text-muted-foreground">
        Alto de letra: {fuenteDeTexto(t.tipoLetra ?? FUENTE_POR_OMISION)?.altoMm ?? "—"} mm (lo fija
        la letra)
      </p>

      {/* LA MEDIDA, EN VIVO. Es el dato que el flujo nunca dio: cuánto va a
       * medir el bordado y cuánto cabe ahí. */}
      {renglones.length > 0 && (
        <p className="mt-2 text-[11px] leading-snug text-foreground">
          <span className="font-bold tabular-nums">
            {revision.medida.anchoCm.toFixed(1)} × {revision.medida.altoCm.toFixed(1)} cm
          </span>
          {pos.maxCm != null && (
            <span className="text-muted-foreground">
              {" "}
              · en {enMostrador(pos.nombre).toLowerCase()} caben {pos.maxCm} cm
            </span>
          )}
        </p>
      )}

      {!cabeEnElErp && medidaDelErp && (
        <p
          role="status"
          data-testid="texto-no-cabe-erp"
          className="mt-1.5 text-[11px] leading-snug font-semibold text-warning-foreground"
        >
          No cabe: mide {revision.medida.anchoCm.toFixed(1)} cm y el ERP admite{" "}
          {anchoParaTextoCm(medidaDelErp)} cm de ancho aquí.
        </p>
      )}

      {/* EL AJUSTE QUE SOLO REDUCE. Regla del ERP: un arte que se pasa se baja;
       * nunca se amplía para que llene bonito. */}
      {noCabe && (
        <button
          type="button"
          onClick={() => onCambiar({ ...t, altoLetraCm: cabe })}
          className="press mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-primary bg-brand-50 px-3 text-xs font-bold text-primary"
        >
          <Maximize2 className="size-3.5" />
          Bajar la letra a {cabe.toFixed(2)} cm para que quepa
        </button>
      )}

      {/* ── El hilo ──────────────────────────────────────────────────────── */}
      <p className="mt-3 mb-1.5 text-[13px] font-semibold text-muted-foreground">Hilo</p>
      {hilo ? (
        <div className="flex items-center gap-2 rounded-xl border border-primary bg-brand-50 px-3 py-2">
          <span className="font-mono text-[11px] font-bold tabular-nums text-primary">
            {hilo.clave}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
            {hilo.nombre}
          </span>
          <button
            type="button"
            onClick={() => onCambiar({ ...t, hiloClave: null })}
            aria-label="Cambiar el hilo"
            className="press grid size-9 shrink-0 place-items-center rounded-xl text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={buscaHilo}
              onChange={(e) => setBuscaHilo(e.target.value)}
              placeholder="Busca por clave o color: 1018, rojo, navy…"
              aria-label="Buscar el hilo en el catálogo"
              className="h-11 w-full rounded-xl border border-input bg-card pr-3 pl-8 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
            />
          </div>
          {sugeridos.length > 0 && (
            <ul className="mt-1.5 divide-y divide-border overflow-hidden rounded-xl border border-border">
              {sugeridos.map((h) => (
                <li key={h.clave}>
                  <button
                    type="button"
                    onClick={() => {
                      onCambiar({ ...t, hiloClave: h.clave });
                      setBuscaHilo("");
                    }}
                    className="press flex min-h-11 w-full items-center gap-2 bg-card px-3 text-left"
                  >
                    <span className="font-mono text-[11px] font-bold tabular-nums text-primary">
                      {h.clave}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                      {h.nombre}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{AVISO_BUSQUEDA}</p>
      {/* EL HILO ELEGIDO NO PINTA LA PREVIA, Y SE DICE. La carta IRIS trae la
       * clave y el Pantone de cada hilo, no su valor de color, y del Pantone no
       * se deriva el RGB (`datos-reales/negocio/colores-hilo.json`). Así que el
       * texto se sigue dibujando en el color de marca: la clave que viaja al
       * taller es la real, el color de la pantalla es solo para leerlo. */}
      {hilo && !hilo.rgb && (
        <p className="mt-1 text-[11px] leading-snug text-warning-foreground">
          La carta IRIS no trae el valor de color de {hilo.clave}, así que la vista previa no puede
          pintarlo: el texto se dibuja en el color de marca. Lo que se pide al taller es la clave.
        </p>
      )}

      {/* ── Cómo se ve en la previa ──────────────────────────────────────── */}
      <p className="mt-3 mb-1.5 text-[13px] font-semibold text-muted-foreground">
        Letra de la vista previa
      </p>
      <div className="flex gap-1.5">
        {FUENTES_TEXTO.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => onCambiar({ ...t, fuente: f })}
            className={`press min-h-11 flex-1 rounded-xl border text-xs font-bold ${
              t.fuente === f
                ? "border-primary bg-brand-50 text-primary"
                : "border-border bg-card text-muted-foreground"
            }`}
            style={f === "Cursiva" ? { fontFamily: familiaCssDe("cursiva") } : undefined}
          >
            {f}
          </button>
        ))}
      </div>

      {/* ── El precio, con su artículo ───────────────────────────────────── */}
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-t border-border pt-2.5 text-xs">
        <span className="font-bold tabular-nums text-foreground">
          {precio != null ? formatoMXN(precio) : "sin precio en esta lista"}
        </span>
        <span className="font-mono text-[11px] text-muted-foreground">{articulo.sku}</span>
        <span className="text-[11px] text-muted-foreground">{articulo.descripcion}</span>
      </p>
      {precio == null && (
        <p className="mt-1 text-[11px] leading-snug text-warning-foreground">
          El artículo de texto no cotiza en la lista {lista}. No se cobra en cero: hay que
          confirmarlo con tu asesor antes de cerrar.
        </p>
      )}

      {/* ── Lo que hay que corregir y lo que no se puede afirmar ─────────── */}
      {revision.problemas.length > 0 && (
        <ul className="mt-2 space-y-1 rounded-xl border border-warning bg-warning/10 px-2.5 py-2">
          {revision.problemas.map((m) => (
            <li key={m} className="text-[11px] leading-snug text-warning-foreground">
              {m}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
        {revision.medida.porQueEstimada} {MOTIVO_SIN_ALTO_MINIMO}
      </p>
      <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
        Las dos letras de arriba son sólo de la vista previa. Con lo que se borda es el tipo de
        letra del ERP elegido en cada renglón.
      </p>
    </div>
  );
}
