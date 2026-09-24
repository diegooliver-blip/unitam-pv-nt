import { useState } from "react";
import { FileDown, Package, TriangleAlert } from "lucide-react";
import type { ArteVectorial } from "@/lib/arte-vectorial";
import { fichaParaImprimir, type FichaLogotipo } from "@/lib/ficha-logotipo";
import { prepararPaquete, zipDelPaquete } from "@/lib/paquete-arte";
import { medidaEnMm } from "@/components/flujo/ficha-del-pedido";

/* LA ENTREGA A DISEÑO · lo que sale del mostrador hacia quien borda.
 *
 * QUÉ ES. Un pedido cerrado con logotipo deja DOS cosas: el comprobante del
 * cliente y el trabajo de Diseño. Hasta aquí sólo existía el primero: la Ficha
 * de Logotipo se armaba en la pantalla del ajuste y se perdía al cerrar, y el
 * empaquetador —que ya está escrito y probado— no lo llamaba nadie desde un
 * pedido real. Esto es el otro extremo del puente.
 *
 * LAS MEDIDAS VAN EN MILÍMETROS, siempre visibles. Es lo que Diseño pidió con
 * todas sus letras: el centímetro es la unidad del ERP y del precio, pero el
 * bastidor y el archivo de bordado se hablan en milímetros. Los dos números
 * salen de la MISMA medida de la ficha —ver `enMm`—; no hay una segunda
 * medida que pueda desfasarse.
 *
 * LO QUE FALTA SE DICE. Si el vector no llegó al pedido, el zip no se arma y
 * la pantalla explica por qué en vez de ofrecer una carpeta vacía. Una entrega
 * incompleta que parece completa es peor que no tener entrega.
 */

export function EntregaADiseno({
  fichas,
  arte = null,
  cliente,
  folio,
}: {
  fichas: readonly FichaLogotipo[];
  /** El vector del logotipo, cuando el pedido lo trae. Sin él no hay carpeta
   *  que armar: el paquete es el arte, no la ficha. */
  arte?: ArteVectorial | null;
  cliente: string;
  folio: string;
}) {
  const [armando, setArmando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [armado, setArmado] = useState<{ carpeta: string; archivos: readonly string[] } | null>(
    null,
  );

  /* Sin logotipo no hay nada que entregar, y eso NO es un error: es un pedido
   * de prendas lisas. La sección no se dibuja. */
  if (fichas.length === 0) return null;

  async function descargar(ficha: FichaLogotipo, vector: ArteVectorial) {
    setArmando(true);
    setFallo(null);
    try {
      const listo = await prepararPaquete({ ficha, arte: vector, cliente });
      const zip = await zipDelPaquete(listo);
      const url = URL.createObjectURL(new Blob([new Uint8Array(zip)], { type: "application/zip" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${listo.paquete.carpeta}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      setArmado({ carpeta: listo.paquete.carpeta, archivos: listo.paquete.archivos });
    } catch (err: unknown) {
      setFallo(
        err instanceof Error
          ? `El paquete no se pudo armar: ${err.message}`
          : "El paquete no se pudo armar y el sistema no supo nombrar el motivo.",
      );
    } finally {
      setArmando(false);
    }
  }

  return (
    <section
      className="entra-escena mt-6 border-t border-border pt-5 text-left"
      style={{ ["--i" as string]: "2" }}
      data-testid="entrega-a-diseno"
      data-fichas={fichas.length}
    >
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
          La entrega a Diseño
        </p>
        <p className="font-mono text-[10px] text-muted-foreground">{folio}</p>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {fichas.length === 1
          ? "Esto es lo que se lleva quien borda. Va con el pedido impreso y en el PDF."
          : `${fichas.length} logotipos distintos en este pedido. El PDF lleva el primero; aquí están todos.`}
      </p>

      {fichas.map((ficha, i) => {
        const impresa = fichaParaImprimir(ficha);
        return (
          <article
            key={`${ficha.codigo ?? "sin-codigo"}-${i}`}
            className="mt-4 rounded-2xl border border-border bg-card p-3.5"
            data-testid="ficha-para-diseno"
            data-codigo={ficha.codigo ?? ""}
            data-pendientes={ficha.pendientes.length}
          >
            <dl className="grid gap-1.5 text-sm">
              {impresa.encabezado.map((r) => (
                <div key={r.etiqueta} className="flex gap-2">
                  <dt className="w-32 shrink-0 text-xs text-muted-foreground">{r.etiqueta}</dt>
                  <dd className="min-w-0 flex-1 font-medium text-foreground">{r.valor}</dd>
                </div>
              ))}
              {/* EL TAMAÑO EN MILÍMETROS, al lado del mismo renglón en cm. */}
              {medidaEnMm(ficha.tamano) && (
                <div className="flex gap-2">
                  <dt className="w-32 shrink-0 text-xs text-muted-foreground">En milímetros</dt>
                  <dd
                    className="min-w-0 flex-1 font-mono font-bold text-foreground"
                    data-testid="tamano-mm"
                  >
                    {medidaEnMm(ficha.tamano)}
                  </dd>
                </div>
              )}
            </dl>

            {ficha.posiciones.length > 0 && (
              <>
                <h4 className="mt-3.5 text-[10px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                  Posiciones ({ficha.posiciones.length})
                </h4>
                <ul className="mt-1.5 grid gap-1.5 text-sm" data-testid="posiciones-para-diseno">
                  {ficha.posiciones.map((p, j) => (
                    <li key={`${p.posicion}-${p.prenda}-${p.talla ?? ""}-${j}`}>
                      <span className="block font-medium text-foreground">
                        {p.posicion} · {p.prenda}
                        {p.talla ? ` · talla ${p.talla}` : ""}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        <span
                          className="font-mono font-bold text-foreground"
                          data-testid="medida-mm"
                        >
                          {medidaEnMm(p.medidaFinal) ?? "medida PENDIENTE"}
                        </span>
                        {p.medidaFinal?.ancho != null && p.medidaFinal.alto != null
                          ? ` · ${p.medidaFinal.ancho} × ${p.medidaFinal.alto} cm`
                          : ""}
                        {p.aro != null ? ` · aro ${p.aro} cm` : ""}
                        {p.maximoAplicado ? ` · máx. ${p.maximoAplicado}` : ""}
                        {p.validada ? "" : " · NO VALIDADA"}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {impresa.hilos.length > 0 && (
              <>
                <h4 className="mt-3.5 text-[10px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                  Mapa de hilos
                </h4>
                <ul className="mt-1.5 grid gap-1 text-xs" data-testid="hilos-para-diseno">
                  {impresa.hilos.map((r) => (
                    <li key={r.etiqueta} className="flex gap-2">
                      <span className="w-20 shrink-0 font-mono text-muted-foreground">
                        {r.etiqueta}
                      </span>
                      <span className="min-w-0 flex-1 text-foreground">{r.valor}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {/* LOS PENDIENTES SE IMPRIMEN. Una ficha que calla lo que no sabe
             * es peor que no tener ficha, porque se le cree. */}
            <h4 className="mt-3.5 text-[10px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
              Pendientes ({ficha.pendientes.length})
            </h4>
            {ficha.pendientes.length === 0 ? (
              <p className="mt-1.5 text-xs text-muted-foreground">
                Nada pendiente. Esta ficha está validada.
              </p>
            ) : (
              <ul
                className="mt-1.5 grid gap-1 rounded-xl border border-warning/40 bg-warning/10 p-3 text-[11px] leading-snug text-warning-foreground"
                data-testid="pendientes-para-diseno"
              >
                {ficha.pendientes.map((p) => (
                  <li key={p.id}>• {p.que}</li>
                ))}
              </ul>
            )}

            {/* LA CARPETA. Sólo cuando hay vector: el paquete ES el arte. */}
            {arte ? (
              <button
                type="button"
                disabled={armando}
                onClick={() => void descargar(ficha, arte)}
                data-testid="descargar-paquete"
                className="touch press mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground disabled:opacity-60"
              >
                {armando ? <Package className="size-4" /> : <FileDown className="size-4" />}
                {armando ? "Armando la carpeta…" : "Descargar paquete para Diseño (.zip)"}
              </button>
            ) : (
              <p
                className="mt-3.5 flex gap-2 rounded-xl border border-warning/40 bg-warning/10 p-3 text-[11px] leading-snug text-warning-foreground"
                data-testid="sin-paquete"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  La carpeta para Wilcom no se puede armar desde este pedido: el vector del logotipo
                  se queda en el portal del ajuste y no llega al cierre. La ficha sí viaja —va
                  completa en el PDF y en el impreso—, y el arte hay que pasarlo a mano hasta que el
                  portal lo entregue con el pedido.
                </span>
              </p>
            )}
          </article>
        );
      })}

      {fallo && (
        <p className="mt-3 text-[11px] text-destructive" data-testid="fallo-paquete">
          {fallo}
        </p>
      )}
      {armado && (
        <div className="mt-3 text-[11px] text-muted-foreground" data-testid="paquete-armado">
          <p className="font-mono break-all text-foreground">{armado.carpeta}</p>
          <ul className="mt-1 grid gap-0.5 font-mono">
            {armado.archivos.map((a) => (
              <li key={a}>· {a}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
