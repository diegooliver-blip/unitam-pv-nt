import { createFileRoute, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { Check, CircleAlert, Loader2, Play } from "lucide-react";
import {
  CONDICIONES,
  imagenDe,
  medir,
  resumir,
  type Medicion,
  type Resumen,
} from "@/lib/logo-banco";
import { ACCEPT_DE_ARCHIVO } from "@/lib/formato-para-el-erp";
import { ajustarLogotipo, type Resultado } from "@/lib/logo-imagen";
import { CONFIANZA_MINIMA, NOMBRE_ID_TAMANO } from "@/lib/logo-compilador";

/* /logotipo/banco · cuántos logotipos pasan solos.
 *
 * ESTA PANTALLA EXISTE PARA UN SOLO NÚMERO: de cada cien logotipos que llegan,
 * cuántos van de la subida a listo-para-el-sistema sin que nadie los toque. Es
 * la métrica con la que se juzga esta feature, y por eso se mide aquí, en la
 * app corriendo, y no en una hoja aparte que envejece.
 *
 * Las once condiciones son dibujadas para que el banco corra en cualquier
 * máquina y en cada despliegue, sin meter logotipos de clientes al repo. El
 * número que de verdad cuenta sale de soltar aquí archivos reales: el cajón de
 * abajo los acepta y los mide con el mismo criterio.
 */

/* SÓLO EN DESARROLLO. Es una herramienta de medición, no una pantalla de
 * mostrador: en producción la ruta contesta «esta pantalla no existe». La
 * sigue usando `e2e/logotipo-banco.spec.ts`, que se salta sola cuando corre
 * contra el build de producción. */
export const Route = createFileRoute("/logotipo_/banco")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  head: () => ({ meta: [{ title: "UNITAM · Banco de logotipos" }] }),
  component: Banco,
});

/* El aro va en automático porque es lo que hace el flujo real y lo que hace el
 * ERP (`this.aro = listArosPosc.Min()`). Con un aro fijo, un logotipo grande se
 * rechazaría por no caber en un bastidor que nadie eligió. */
const ENCARGO = {
  tipo: 1 as const,
  aro: "auto" as const,
  catalogoHilos: [],
  descripcion: "LOGOTIPO DE PRUEBA",
};

function Banco() {
  const [corriendo, setCorriendo] = useState(false);
  const [mediciones, setMediciones] = useState<Medicion[]>([]);
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [reales, setReales] = useState<{ nombre: string; r: Resultado | null; ok: boolean }[]>([]);

  async function correr() {
    setCorriendo(true);
    setMediciones([]);
    setResumen(null);
    const out: Medicion[] = [];
    for (const c of CONDICIONES) {
      const m = await medir(c, ENCARGO, () => performance.now());
      out.push(m);
      setMediciones([...out]);
    }
    setResumen(resumir(out));
    setCorriendo(false);
  }

  async function medirReales(archivos: FileList | null) {
    if (!archivos) return;
    setCorriendo(true);
    const out: { nombre: string; r: Resultado | null; ok: boolean }[] = [];
    for (const f of Array.from(archivos)) {
      /* La misma puerta que el resto: un HEIC o un PDF se miden igual que un
       * PNG, y uno que no abre cuenta como «no se pudo procesar», no cuelga. */
      let r: Resultado | null = null;
      try {
        const { normalizarImagen } = await import("@/lib/entrada-de-imagen");
        const src = (await normalizarImagen(f)).dataUrl;
        r = await ajustarLogotipo(src, ENCARGO);
      } catch {
        r = null;
      }
      out.push({
        nombre: f.name,
        r,
        ok: r !== null && r.lista !== null && r.confianza >= CONFIANZA_MINIMA,
      });
      setReales([...out]);
    }
    setCorriendo(false);
  }

  const auto = reales.filter((x) => x.ok).length;

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <h1 className="font-display text-2xl font-semibold text-foreground">Banco de logotipos</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        De cada cien logotipos que llegan, cuántos pasan de la subida a listo para el sistema sin
        que nadie los toque. Once condiciones dibujadas, para que el número se pueda volver a medir
        en cada despliegue.
      </p>

      <button
        type="button"
        onClick={correr}
        disabled={corriendo}
        aria-busy={corriendo}
        className="touch press cta-primario mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground disabled:bg-muted disabled:bg-none disabled:text-muted-foreground"
      >
        {corriendo ? <Loader2 className="size-5 animate-spin" /> : <Play className="size-5" />}
        {corriendo ? "Midiendo…" : "Correr el banco"}
      </button>

      {resumen && (
        <section className="mt-5 rounded-2xl border-2 border-primary bg-brand-50 p-5">
          <p className="text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
            Automatización
          </p>
          <p className="font-display text-5xl font-semibold tabular-nums text-primary">
            {resumen.porcentaje} %
          </p>
          <p className="mt-1 text-sm text-foreground">
            {resumen.automaticos} de {resumen.total} pasaron solos ·{" "}
            {resumen.logradosDeLosEsperados} de {resumen.esperadosAutomaticos} de los que sí debían
            · {resumen.msPromedio} ms por logotipo
          </p>
          {resumen.sorpresas.length > 0 && (
            <p className="mt-2 rounded-xl border border-warning bg-warning/10 px-3 py-2 text-xs font-semibold text-warning-foreground">
              Se comportaron distinto de lo esperado:{" "}
              {resumen.sorpresas.map((s) => s.condicion.nombre).join(", ")}. Son los que hay que
              mirar.
            </p>
          )}
        </section>
      )}

      {mediciones.length > 0 && (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[42rem] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-[11px] tracking-wide text-muted-foreground uppercase">
                <th className="py-2">Cómo llega</th>
                <th className="py-2">Resultado</th>
                <th className="py-2">Medida</th>
                <th className="py-2 text-right">ms</th>
              </tr>
            </thead>
            <tbody>
              {mediciones.map((m) => (
                <tr key={m.condicion.id} className="border-b border-border/60 align-top">
                  <td className="py-2.5 pr-3">
                    <span className="font-semibold text-foreground">{m.condicion.nombre}</span>
                    <br />
                    <span className="text-xs text-muted-foreground">{m.condicion.porQue}</span>
                  </td>
                  <td className="py-2.5 pr-3">
                    {m.automatico ? (
                      <span className="inline-flex items-center gap-1 font-bold text-success">
                        <Check className="size-3.5" strokeWidth={3} /> Automático
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          m.condicion.seEsperaManual ? "text-muted-foreground" : "text-destructive"
                        }`}
                      >
                        <CircleAlert className="size-3.5" /> A mano
                        {m.condicion.seEsperaManual && (
                          <span className="font-normal"> (como debe ser)</span>
                        )}
                      </span>
                    )}
                    {m.resultado && m.resultado.dudas.length > 0 && (
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {m.resultado.dudas[0]!.que}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums">
                    {m.resultado?.anchoCm != null
                      ? `${m.resultado.anchoCm} × ${m.resultado.altoCm} cm`
                      : "—"}
                    {m.resultado?.idTamano && (
                      <span className="block text-xs text-muted-foreground">
                        {NOMBRE_ID_TAMANO[m.resultado.idTamano]}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-muted-foreground">{m.ms}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Con logotipos de verdad ────────────────────────────────────── */}
      <section className="mt-8 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
          Con logotipos de verdad
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Suelta aquí los que quieras, tal como llegaron. Se miden con el mismo criterio y no salen
          de esta máquina.
        </p>
        <input
          type="file"
          accept={ACCEPT_DE_ARCHIVO}
          multiple
          aria-label="Logotipos reales"
          onChange={(e) => medirReales(e.target.files)}
          className="mt-3 block w-full text-sm file:mr-3 file:rounded-xl file:border-0 file:bg-secondary file:px-4 file:py-2 file:text-sm file:font-bold file:text-foreground"
        />
        {reales.length > 0 && (
          <>
            <p className="mt-3 text-sm font-bold text-foreground">
              {Math.round((auto / reales.length) * 100)} % · {auto} de {reales.length} pasaron solos
            </p>
            <ul className="mt-2 space-y-1">
              {reales.map((x) => (
                <li key={x.nombre} className="flex items-center gap-2 text-xs">
                  {x.ok ? (
                    <Check className="size-3.5 shrink-0 text-success" strokeWidth={3} />
                  ) : (
                    <CircleAlert className="size-3.5 shrink-0 text-warning-foreground" />
                  )}
                  <span className="font-semibold text-foreground">{x.nombre}</span>
                  <span className="text-muted-foreground">
                    {x.r?.anchoCm != null
                      ? `${x.r.anchoCm} × ${x.r.altoCm} cm`
                      : (x.r?.dudas[0]?.que ?? "no se pudo procesar")}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}
