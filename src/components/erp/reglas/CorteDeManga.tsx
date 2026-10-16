/* CORTE DE MANGA · los tres casos, y el bordado que se lleva por delante
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `PermiteMC` no es una columna: es un `CASE` que se calcula al vuelo
 * (`spu_Productos_Pedidos_Grd.sql:24-30`), y encima hay un segundo filtro por
 * clase (`PedidoItem.cs:618-624`). De ahí salen los tres casos de esta
 * pantalla, y cada uno se ve distinto:
 *
 *   1. PERMITIDO      — un toque y queda.
 *   2. LÍNEA DE ORO   — el `CASE` contesta 2. El ERP abre un diálogo de
 *                       consentimiento (`EditorPedido.cs:1500-1512`) y aquí ese
 *                       consentimiento tiene SU PROPIO TOQUE, con el texto
 *                       literal de `TEXTO_LINEA_DE_ORO`. No se resume, no se
 *                       parafrasea y no se fusiona con el de activar: son dos
 *                       cosas distintas —entender el riesgo y aceptarlo— y la
 *                       evidencia de que alguien lo leyó es que lo tocó aparte.
 *   3. NO ELEGIBLE    — con su «¿por qué no?», porque «no se puede» sin motivo
 *                       es lo que hace que alguien vuelva a preguntar mañana.
 *
 * ── SE REVISA ANTES, NO DESPUÉS ────────────────────────────────────────────
 *
 * El ERP deja bordar una manga que después se va a cortar y no dice nada
 * (`EditorPedido.cs:2112-2130` sólo agrega un renglón de nombre; el filtro de
 * posiciones ni recibe el parámetro). El resultado es un logotipo que se va a
 * la basura. Aquí `revisarAntesDeCortar` corre ANTES de activar: si hay
 * bordados en la zona, se enseñan con su aviso y con a dónde moverlos, y
 * activar de todos modos es un toque aparte y consciente.
 *
 * ── NO HAY CARGO ───────────────────────────────────────────────────────────
 *
 * No existe en el ERP. Es un arreglo interno de producción —`MC`, «BASTILLA DE
 * MANGA»— con costo de taller que no viaja al pedido. Esta pantalla lo dice en
 * voz alta para que a nadie se le ocurra inventarlo.
 */

import { useMemo, useState } from "react";
import { ArrowRightLeft, Check, HelpCircle, Scissors, Trash2, Undo2 } from "lucide-react";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import {
  ARREGLO_INTERNO,
  puedeCortarLaManga,
  revisarAntesDeCortar,
  TEXTO_LINEA_DE_ORO,
  type BordadoColocado,
  type PrendaParaCortar,
} from "@/lib/erp/corte-de-manga";
import { Boton, Hueco, Renglon, Rotulo, Sku, Titulo } from "./piezas";

export function CorteDeManga({
  prenda,
  bordados,
  cortado,
  alActivar,
  alQuitarCorte,
  alMoverBordado,
  alQuitarBordado,
}: {
  prenda: PrendaParaCortar;
  /** Los bordados ya colocados en esta prenda, en el orden en que se pasaron:
   *  el `indice` con el que se devuelve una acción es esa posición. */
  bordados: readonly BordadoColocado[];
  cortado: boolean;
  alActivar: () => void;
  alQuitarCorte?: (() => void) | undefined;
  /** Reciben el ÍNDICE del bordado dentro de `bordados`. Nunca la descripción:
   *  dos logotipos pueden compartir posición y casar por texto movería el que
   *  no era. */
  alMoverBordado?: ((indice: number) => void) | undefined;
  alQuitarBordado?: ((indice: number) => void) | undefined;
}) {
  const [taps, setTaps] = useState(0);
  /* El consentimiento de línea de oro vive aquí y se pierde al salir. No se
   * memoriza «para la sesión» como hace el ERP: si se vuelve a marcar el
   * corte, se vuelve a leer. */
  const [aceptoLineaDeOro, setAcepto] = useState(false);

  const v = useMemo(() => puedeCortarLaManga(prenda), [prenda]);
  /* SE REVISA SIEMPRE, esté o no marcado el corte: eso es lo que convierte la
   * revisión en prevención. Con el corte ya puesto también sirve, porque
   * alguien pudo agregar un bordado después. */
  const revision = useMemo(() => revisarAntesDeCortar(bordados), [bordados]);

  const caso = !v.sePuedeCortar ? "no-elegible" : v.pideConfirmacion ? "linea-de-oro" : "permitido";
  const faltaFirmar = caso === "linea-de-oro" && !aceptoLineaDeOro;

  const toque = (hacer: () => void) => {
    setTaps((n) => n + 1);
    hacer();
  };
  /* QUITAR UN BORDADO PREGUNTA (Diego, 2026-10-16): se pierde su logotipo y
   * su posición. «Moverlo» y «Dejar la manga larga» no pierden nada. */
  const [porQuitar, setPorQuitar] = useState<{ indice: number; etiqueta: string } | null>(null);

  return (
    <section
      data-testid="corte-de-manga"
      data-caso={caso}
      data-permite={String(v.permite)}
      data-cortado={cortado ? "si" : "no"}
      data-conflictos={String(revision.conflictos.length)}
      data-incierto={v.incierto ? "si" : "no"}
      data-firmado={aceptoLineaDeOro ? "si" : "no"}
      data-taps={String(taps)}
      className="space-y-3 rounded-3xl border border-border bg-card p-4"
    >
      <header className="space-y-1">
        <Rotulo>Corte de manga</Rotulo>
        <Titulo>
          {caso === "no-elegible"
            ? "A esta prenda no se le corta la manga"
            : cortado
              ? "Esta prenda va con la manga cortada"
              : "¿Se le corta la manga?"}
        </Titulo>
        <p className="text-[12px] leading-snug text-muted-foreground">
          {prenda.descripcion} <Sku>{prenda.sku}</Sku>
        </p>
      </header>

      {/* ── CASO 3 · NO ELEGIBLE, con su «¿por qué no?» ─────────────────── */}
      {caso === "no-elegible" && <PorQueNo motivo={v.motivo} clase={prenda.clase} />}

      {/* ── CASO 2 · LÍNEA DE ORO, con su propio toque ──────────────────── */}
      {caso === "linea-de-oro" && !cortado && (
        <div
          data-testid="aviso-linea-de-oro"
          data-aceptado={aceptoLineaDeOro ? "si" : "no"}
          className="rounded-2xl border-2 border-warning/70 bg-card p-3"
        >
          <p className="text-[11px] font-bold tracking-[0.14em] text-warning-foreground uppercase">
            Línea de oro · hay que leerlo con el cliente
          </p>
          {/* El texto literal del ERP, palabra por palabra. Es un
              consentimiento, no una etiqueta. */}
          <p
            data-testid="texto-linea-de-oro"
            className="mt-2 text-[14px] leading-snug text-foreground"
          >
            {TEXTO_LINEA_DE_ORO}
          </p>
          <div className="mt-3">
            {aceptoLineaDeOro ? (
              <p
                data-testid="linea-de-oro-aceptada"
                className="flex items-center gap-2 text-[13px] font-bold text-success"
              >
                <Check className="size-4 shrink-0" aria-hidden />
                El cliente lo escuchó y está de acuerdo.
              </p>
            ) : (
              <Boton
                testid="aceptar-linea-de-oro"
                tono="segundo"
                onClick={() => toque(() => setAcepto(true))}
              >
                <Check className="size-4 shrink-0" aria-hidden />
                El cliente está de acuerdo
              </Boton>
            )}
          </div>
        </div>
      )}

      {/* ── LA REVISIÓN, ANTES DE ACTIVAR ───────────────────────────────── */}
      {caso !== "no-elegible" && revision.hayConflicto && (
        <div data-testid="conflictos-del-corte" className="space-y-2">
          <Rotulo>Antes de cortar: los bordados que están en esa zona</Rotulo>
          {revision.conflictos.map((c) => (
            <Renglon key={c.indice} testid={`conflicto-${c.indice}`}>
              <p className="text-[13px] leading-snug text-foreground">{c.aviso}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {alMoverBordado && (
                  <Boton
                    testid={`mover-bordado-${c.indice}`}
                    onClick={() => toque(() => alMoverBordado(c.indice))}
                  >
                    <ArrowRightLeft className="size-4 shrink-0" aria-hidden />
                    Moverlo de posición
                  </Boton>
                )}
                {alQuitarBordado && (
                  <Boton
                    testid={`quitar-bordado-${c.indice}`}
                    tono="peligro"
                    onClick={() => setPorQuitar({ indice: c.indice, etiqueta: c.etiqueta })}
                  >
                    <Trash2 className="size-4 shrink-0" aria-hidden />
                    Quitar el bordado
                  </Boton>
                )}
              </div>
            </Renglon>
          ))}
          {porQuitar && alQuitarBordado && (
            <ConfirmarAccion
              titulo={`¿Quitar el bordado «${porQuitar.etiqueta}»? Se pierde su logotipo y su posición.`}
              detalle="Para recuperarlo habrá que volver a ponerlo en el estudio."
              seguro="Conservar el bordado"
              destruir="Quitar el bordado"
              onCancelar={() => setPorQuitar(null)}
              onConfirmar={() => {
                const { indice } = porQuitar;
                setPorQuitar(null);
                toque(() => alQuitarBordado(indice));
              }}
            />
          )}
          {revision.aSalvo.length > 0 && (
            <p data-testid="bordados-a-salvo" className="text-[12px] leading-snug text-foreground">
              A salvo del corte: {revision.aSalvo.map((b) => `«${b.etiqueta}»`).join(", ")}. Ahí sí
              se puede mover.
            </p>
          )}
        </div>
      )}

      {/* ── EL HUECO DECLARADO ──────────────────────────────────────────── */}
      {v.incierto && (
        <Hueco testid="hueco-tipo-de-prenda" titulo="Falta confirmar el tipo de prenda">
          <p>
            El <span className="font-mono">Id_TipoPrenda</span> de{" "}
            <span className="font-mono">pvuTiposPrendaDetalle</span> no está exportado del NT. Los
            tipos 98 y 99 no admiten corte; mientras no lo tengamos, esto se contesta por lo que sí
            se sabe.
          </p>
        </Hueco>
      )}

      {/* ── LA ACCIÓN ───────────────────────────────────────────────────── */}
      {caso !== "no-elegible" && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {!cortado ? (
              <Boton
                testid="activar-corte"
                tono="principal"
                disabled={faltaFirmar}
                onClick={() => toque(alActivar)}
              >
                <Scissors className="size-4 shrink-0" aria-hidden />
                {revision.hayConflicto ? "Cortar de todos modos" : "Cortar la manga"}
              </Boton>
            ) : (
              alQuitarCorte && (
                <Boton testid="quitar-corte" onClick={() => toque(alQuitarCorte)}>
                  <Undo2 className="size-4 shrink-0" aria-hidden />
                  Dejar la manga larga
                </Boton>
              )
            )}
          </div>
          {faltaFirmar && (
            <p
              data-testid="falta-firmar"
              className="text-[12px] leading-snug text-muted-foreground"
            >
              Primero hay que leerle el aviso al cliente.
            </p>
          )}
          {/* NO HAY CARGO. Dicho en la pantalla, no sólo en el código. */}
          <p data-testid="sin-cargo" className="text-[12px] leading-snug text-muted-foreground">
            No se le cobra al cliente: es un arreglo interno de producción ({ARREGLO_INTERNO.clave}{" "}
            · {ARREGLO_INTERNO.nombre}).
          </p>
        </div>
      )}
    </section>
  );
}

/** El «¿por qué no?». Cerrado por omisión —quien ya lo sabe no tiene por qué
 *  leerlo— y de un toque, con el motivo que escribió el módulo y la regla del
 *  NT de la que salió. */
function PorQueNo({ motivo, clase }: { motivo: string; clase: string }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="space-y-2">
      {!abierto ? (
        <Boton testid="por-que-no" onClick={() => setAbierto(true)}>
          <HelpCircle className="size-4 shrink-0" aria-hidden />
          ¿Por qué no?
        </Boton>
      ) : (
        <div
          data-testid="explicacion-por-que-no"
          className="rounded-2xl border border-border bg-muted/40 p-3"
        >
          <p className="text-[13px] leading-snug font-bold text-foreground">{motivo}</p>
          <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
            Lo decide el modelo y su clase (<span className="font-mono">{clase}</span>), no la
            talla. El NT lo calcula en{" "}
            <span className="font-mono">spu_Productos_Pedidos_Grd.sql</span> y lo vuelve a filtrar
            en <span className="font-mono">PedidoItem.cs</span>.
          </p>
        </div>
      )}
    </div>
  );
}
