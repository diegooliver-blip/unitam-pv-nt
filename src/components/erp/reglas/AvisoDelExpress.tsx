/* QUÉ TUMBÓ EL EXPRESS, Y QUÉ HABRÍA QUE QUITAR PARA QUE VUELVA A ENTRAR
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * EL ERP HACE ESTO AL REVÉS. `UscPedidosEdit.cs:2755-2771` reprecia TODAS las
 * partidas y después avisa con un modal que dice qué se cayó pero nunca cuánto
 * cuesta. La colaboradora se entera del cambio de precio cuando el cliente lo
 * ve. Aquí el veredicto se enseña ANTES, con la causa, con la pieza que la
 * provoca y con el botón para quitarla.
 *
 * ── LAS DOS LUCES VAN SEPARADAS ────────────────────────────────────────────
 *
 *   `aplica`          — nada de lo que SÍ se pudo revisar tumba el express.
 *   `sePuedePrometer` — además, no falta ningún dato.
 *
 * Fusionarlas sería la mentira cómoda de esta pantalla. Hoy `sePuedePrometer`
 * es SIEMPRE falso, y no porque algo esté mal: `TOPES_DEL_DIA` y
 * `SUCURSALES_CON_SUPER_FAST` están vacíos porque viven en la base del NT y
 * todavía no hay exportación. Eso se pinta como HUECO DECLARADO, no como un
 * «no»: «no podemos prometerlo porque nos falta el dato» y «no se puede» son
 * cosas distintas, y la segunda es una negativa que nadie tomó.
 *
 * ── QUIÉN SE PUEDE QUITAR Y QUIÉN NO ───────────────────────────────────────
 *
 * `CausaSuperFast` es una unión discriminada: una causa de alcance `"pedido"`
 * ni siquiera tiene campo `piezas`. Por eso aquí el botón «Quitar» sólo existe
 * en las causas de alcance `"piezas"`; el tope del día no se arregla quitando
 * una prenda al azar, y ofrecerlo sería enseñar a pelearse con la pantalla.
 *
 * Para actuar se manda el `indice` —la posición en el arreglo tal como se
 * pasó—, nunca la etiqueta: dos partidas del mismo pedido pueden llamarse
 * igual y casar por texto quitaría la que no era.
 *
 * ── LA HORA DE CORTE VA APARTE ─────────────────────────────────────────────
 *
 * `paso-la-hora-de-corte` no tumba el veredicto, igual que en el ERP (ver el
 * hallazgo de `LEN(@Tipo)` en `super-fast.ts`). Va en su propio bloque: «el NT
 * lo va a aceptar, pero no prometas la fecha».
 */

import { TEXTOS } from "@/lib/textos";
import { useMemo, useState } from "react";
import { Clock, FileText, Trash2 } from "lucide-react";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import {
  piezasDeLaCausa,
  veredictoSuperFast,
  type CausaSuperFast,
  type PedidoParaSuperFast,
} from "@/lib/erp/super-fast";
import { Boton, Hueco, Luz, Renglon, Rotulo, Sku, Titulo, type EstadoDeLuz } from "./piezas";

export function AvisoDelExpress({
  pedido,
  alQuitarPieza,
}: {
  pedido: PedidoParaSuperFast;
  /** Recibe el ÍNDICE de la pieza dentro de `pedido.piezas`. Sin esto, las
   *  causas se explican y ya: la pantalla no inventa una acción que nadie
   *  puede cumplir. */
  alQuitarPieza?: ((indice: number) => void) | undefined;
}) {
  /* Los toques se cuentan aquí para poder demostrarlos: ninguna acción de esta
   * pantalla ocurre sin que una persona la toque. */
  const [taps, setTaps] = useState(0);

  const v = useMemo(() => veredictoSuperFast(pedido), [pedido]);

  const tumban = v.causas.filter((c) => !c.sinDatos && c.id !== "paso-la-hora-de-corte");
  const faltan = v.causas.filter((c) => c.sinDatos);
  const laHora = v.causas.find((c) => c.id === "paso-la-hora-de-corte") ?? null;

  /* ¿QUITAR LO SEÑALADO DE VERDAD LO REGRESA AL EXPRESS? No se afirma: se
   * simula. Quitar la única prenda con bordado apto dispara `sin-bordado-apto`
   * y el pedido sigue sin entrar; prometer lo contrario sería peor que no
   * decir nada. */
  const senaladas = new Set<number>();
  for (const c of tumban) for (const p of piezasDeLaCausa(c)) senaladas.add(p.indice);

  const soloDePiezas = tumban.length > 0 && tumban.every((c) => c.alcance === "piezas");
  const vuelveAlExpress =
    soloDePiezas &&
    senaladas.size > 0 &&
    veredictoSuperFast({
      ...pedido,
      piezas: pedido.piezas.filter((_, i) => !senaladas.has(i)),
    }).aplica;

  /* QUITAR UNA PRENDA DEL PEDIDO PREGUNTA (Diego, 2026-10-16): se pierde su
   * captura. El toque cuenta al confirmar, que es cuando de verdad se quita. */
  const [porQuitar, setPorQuitar] = useState<number | null>(null);
  const piezaPorQuitar =
    porQuitar === null
      ? null
      : (tumban.flatMap((c) => piezasDeLaCausa(c)).find((p) => p.indice === porQuitar) ?? null);
  const quitar = (indice: number) => setPorQuitar(indice);
  const confirmarQuitar = () => {
    if (porQuitar === null) return;
    setTaps((n) => n + 1);
    alQuitarPieza?.(porQuitar);
    setPorQuitar(null);
  };

  const luzPrometer: EstadoDeLuz = v.sePuedePrometer ? "si" : v.incierto ? "hueco" : "no";

  return (
    <section
      data-testid="aviso-del-express"
      data-aplica={v.aplica ? "si" : "no"}
      data-prometer={luzPrometer}
      data-incierto={v.incierto ? "si" : "no"}
      data-bloquea-guardado={v.bloqueaGuardado ? "si" : "no"}
      data-causas={String(v.causas.length)}
      data-taps={String(taps)}
      className="space-y-3 rounded-3xl border border-border bg-card p-4"
    >
      <header className="space-y-1">
        <Rotulo>{TEXTOS.fast.nombre}</Rotulo>
        <Titulo>
          {v.aplica ? "Este pedido sí entra al pedido Fast" : "Este pedido no entra al pedido Fast"}
        </Titulo>
      </header>

      {/* LAS DOS LUCES, SEPARADAS. */}
      <div className="flex flex-wrap gap-3">
        <Luz
          testid="luz-aplica"
          rotulo="¿Aplica el pedido Fast?"
          estado={v.aplica ? "si" : "no"}
          texto={v.aplica ? "Sí aplica" : "No aplica"}
          detalle={
            v.aplica
              ? "Nada de lo que se pudo revisar lo tumba."
              : `${tumban.length === 1 ? "Una cosa lo tumba" : `${tumban.length} cosas lo tumban`}, y están abajo.`
          }
        />
        <Luz
          testid="luz-prometer"
          rotulo="¿Se le puede prometer al cliente?"
          estado={luzPrometer}
          texto={
            luzPrometer === "si"
              ? "Sí, se puede prometer"
              : luzPrometer === "hueco"
                ? "Todavía no: falta un dato"
                : "No, porque no aplica"
          }
          detalle={
            luzPrometer === "hueco"
              ? "No es un no. Es una pregunta que el NT todavía no contesta."
              : undefined
          }
        />
      </div>

      {v.soloDigitalizacion && (
        <p data-testid="solo-digitalizacion" className="text-[13px] leading-snug text-foreground">
          Es un pedido de pura digitalización, y ésos pasan siempre (
          <span className="font-mono text-[11px]">EditorPedido.cs:3019</span>).
        </p>
      )}

      {v.bloqueaGuardado && (
        <Renglon testid="bloquea-guardado">
          <p className="text-[13px] leading-snug font-bold text-foreground">
            Marcado como Fast, este pedido ni siquiera se puede guardar: el NT lo rechaza al grabar.
          </p>
          <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
            Quita la marca de Fast o la de prendas dañadas antes de cerrar.
          </p>
        </Renglon>
      )}

      {/* ── LO QUE LO TUMBA ─────────────────────────────────────────────── */}
      {tumban.length > 0 && (
        <div className="space-y-2">
          <Rotulo>Qué lo tumbó</Rotulo>
          {tumban.map((c) => (
            <Causa key={c.id} causa={c} alQuitar={alQuitarPieza ? quitar : undefined} />
          ))}
          <p data-testid="que-quitar" className="text-[13px] leading-snug text-foreground">
            {vuelveAlExpress
              ? `Quita ${senaladas.size === 1 ? "esa prenda" : `esas ${senaladas.size} prendas`} y el pedido vuelve a ser Fast.`
              : soloDePiezas
                ? "Quitar las prendas señaladas no alcanza: sin ellas el pedido se queda sin bordado que entre al pedido Fast."
                : "Esto no se arregla quitando una prenda: hay algo del pedido completo que lo tumba."}
          </p>
        </div>
      )}

      {/* ── LO QUE NO SE PUDO REVISAR ───────────────────────────────────── */}
      {faltan.length > 0 && (
        <div className="space-y-2">
          <Rotulo>Lo que no se pudo revisar</Rotulo>
          {faltan.map((c) => (
            <Hueco key={c.id} testid={`hueco-${c.id}`} titulo={c.que}>
              <p>
                No es un rechazo: es un dato que todavía no llega del NT. El pedido Fast se puede
                ofrecer «por confirmar», no prometer.
              </p>
            </Hueco>
          ))}
        </div>
      )}

      {/* ── LA HORA DE CORTE, APARTE ────────────────────────────────────── */}
      {laHora && (
        <div
          data-testid="aviso-hora-de-corte"
          className="flex gap-2.5 rounded-2xl border-2 border-warning/60 bg-card p-3"
        >
          <Clock className="mt-0.5 size-4 shrink-0 text-warning-foreground" aria-hidden />
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-warning-foreground">
              No prometas la fecha todavía
            </p>
            <p className="mt-1 text-[12px] leading-snug text-foreground">{laHora.que}</p>
            <p className="mt-1 text-[12px] leading-snug text-muted-foreground">
              Esto no tumba el pedido Fast: el NT tampoco lo tumba.
            </p>
          </div>
        </div>
      )}

      {/* ── LO QUE DIRÍA EL NT ──────────────────────────────────────────── */}
      {v.mensajeDelErp.trim() !== "" && (
        <p
          data-testid="mensaje-del-erp"
          className="flex gap-2 rounded-2xl border border-border bg-muted/40 p-3 text-[12px] leading-snug text-muted-foreground"
        >
          <FileText className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <span className="font-bold">Lo que diría el NT:</span>{" "}
            <span className="font-mono">
              El pedido ya no aplica para SuperFast{v.mensajeDelErp}
            </span>
          </span>
        </p>
      )}
      {porQuitar !== null && (
        <ConfirmarAccion
          titulo={`¿Quitar ${piezaPorQuitar ? `«${piezaPorQuitar.etiqueta}»` : "esta prenda"} del pedido? Se pierde lo capturado de esa prenda.`}
          detalle="Para recuperarla habrá que agregarla y capturarla otra vez."
          seguro="Conservar"
          destruir="Quitar del pedido"
          onCancelar={() => setPorQuitar(null)}
          onConfirmar={confirmarQuitar}
        />
      )}
    </section>
  );
}

/** Una causa, con sus piezas cuando las tiene.
 *
 *  El `switch` sobre `alcance` no es ceremonia: es lo que impide que aparezca
 *  un botón de pieza donde no hay pieza. El compilador ni siquiera deja leer
 *  `causa.piezas` en la rama del pedido. */
function Causa({
  causa,
  alQuitar,
}: {
  causa: CausaSuperFast;
  alQuitar?: ((indice: number) => void) | undefined;
}) {
  return (
    <Renglon testid={`causa-${causa.id}`}>
      <p className="text-[13px] leading-snug text-foreground">{causa.que}</p>
      {causa.alcance === "piezas" ? (
        <ul className="mt-2 space-y-2">
          {causa.piezas.map((p) => (
            <li
              key={`${p.indice}-${p.sku}`}
              data-testid={`pieza-senalada-${p.indice}`}
              data-sku={p.sku}
              /* El botón va JUNTO al nombre, no en la orilla derecha de la
                 tarjeta: en un iPad de 1080 px, «Quitar» a 700 px de la prenda
                 que nombra es un botón que no se sabe de quién es. */
              className="flex flex-wrap items-center gap-x-4 gap-y-2"
            >
              <span className="min-w-0">
                <span className="text-[13px] font-bold text-foreground">{p.etiqueta}</span>{" "}
                <Sku>{p.sku}</Sku>
              </span>
              {alQuitar && (
                <Boton
                  testid={`quitar-pieza-${p.indice}`}
                  tono="peligro"
                  onClick={() => alQuitar(p.indice)}
                >
                  <Trash2 className="size-4 shrink-0" aria-hidden />
                  Quitar del pedido
                </Boton>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p
          data-testid={`sin-pieza-que-quitar-${causa.id}`}
          className="mt-1 text-[12px] leading-snug text-muted-foreground"
        >
          Es del pedido completo: no hay una prenda a la que culpar.
        </p>
      )}
    </Renglon>
  );
}
