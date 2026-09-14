import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Check, CircleAlert, ImageUp, Loader2, MessageSquare, Sparkles } from "lucide-react";
import { ajustarLogotipo, type Resultado } from "@/lib/logo-imagen";
import { CONFIANZA_MINIMA, NOMBRE_ID_TAMANO, type TipoLogotipo } from "@/lib/logo-compilador";
import { AROS_CONOCIDOS } from "@/lib/medidas-aro";
import { formatoMXN } from "@/lib/datos-reales";

/* /logotipo · el compilador de logotipos, aislado.
 *
 * QUÉ REEMPLAZA. Hoy, cuando llega un logotipo nuevo, la vendedora: pide la
 * imagen por WhatsApp, toma captura, abre Paint, pega, recorta al contorno,
 * guarda respaldo, convierte a JPG, entra a Solicitud de logotipos, sube,
 * elige técnica, abre el Manual de medidas, ajusta el logo dentro del círculo,
 * marca puntos a mano siguiendo el contorno, recorta, define la medida y
 * captura la clave. Después revisa el color de hilo que el sistema propuso y
 * lo corrige a ojo.
 *
 * Aquí eso es: subir → AJUSTAR LOGOTIPO → revisar → usar.
 *
 * ESTÁ AISLADA A PROPÓSITO (Fase 3). No toca el flujo de pedido todavía: la
 * gracia es demostrar con logotipos reales que la conversión funciona, antes
 * de meterla en el camino de nadie.
 */

export const Route = createFileRoute("/logotipo")({
  head: () => ({ meta: [{ title: "UNITAM · Ajustar logotipo" }] }),
  component: Logotipo,
});

/* El catálogo de hilos llega vacío a propósito: no lo tenemos todavía y
 * inventar colores haría creer que la sugerencia sirve. Ver
 * datos-reales/negocio/colores-hilo.json y §6 de contrato-existencia.md. */
const CATALOGO_HILOS: never[] = [];

/** Lo que mas se pide, para no tener que escribirlo. */
const SUGERENCIAS = [
  "quítale el fondo",
  "recórtalo",
  "déjalo en un solo color",
  "súbele el contraste",
  "gíralo",
];

const TECNICAS: { valor: TipoLogotipo; nombre: string }[] = [
  { valor: 1, nombre: "Bordado" },
  { valor: 3, nombre: "Impreso" },
  { valor: 5, nombre: "Gorra" },
  { valor: 8, nombre: "Vinil" },
];

function Logotipo() {
  const [src, setSrc] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [tipo, setTipo] = useState<TipoLogotipo>(1);
  const [aro, setAro] = useState<number | "auto">("auto");
  const [observaciones, setObservaciones] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const [r, setR] = useState<Resultado | null>(null);
  const [usado, setUsado] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);

  function recibir(f: File | undefined) {
    if (!f) return;
    const lector = new FileReader();
    lector.onload = () => {
      setSrc(String(lector.result));
      setNombre(f.name);
      setR(null);
      setUsado(false);
    };
    lector.readAsDataURL(f);
  }

  async function ajustar() {
    if (!src) return;
    setTrabajando(true);
    try {
      setR(
        await ajustarLogotipo(src, {
          tipo,
          aro,
          catalogoHilos: CATALOGO_HILOS,
          observaciones,
          descripcion,
        }),
      );
    } finally {
      setTrabajando(false);
    }
  }

  const dudoso = r !== null && r.confianza < CONFIANZA_MINIMA;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="font-display text-2xl font-semibold text-foreground">Logotipo del cliente</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Sube el logotipo como te llegue. No hace falta recortarlo, ni convertirlo, ni saber de qué
        tamaño va.
      </p>

      {/* ── Subir ──────────────────────────────────────────────────────── */}
      <section className="mt-6 rounded-2xl border border-border bg-card p-4">
        <input
          ref={archivo}
          type="file"
          accept="image/*"
          aria-label="Subir el logotipo"
          onChange={(e) => recibir(e.target.files?.[0])}
          className="block w-full text-sm file:mr-3 file:rounded-xl file:border-0 file:bg-primary file:px-4 file:py-2.5 file:text-sm file:font-bold file:text-primary-foreground"
        />

        {src && (
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <img
              src={src}
              alt="Logotipo recibido"
              className="max-h-40 rounded-xl border border-border bg-[repeating-conic-gradient(#e5e7eb_0_25%,transparent_0_50%)] bg-[length:16px_16px] object-contain p-2"
            />
            <p className="flex items-center gap-1.5 text-sm font-semibold text-success">
              <Check className="size-4" strokeWidth={3} />
              Logo recibido correctamente
              <span className="font-normal text-muted-foreground">· {nombre}</span>
            </p>
          </div>
        )}
      </section>

      {/* ── Observaciones ──────────────────────────────────────────────
       * Lo que ve quien atiende y ninguna medicion ve: que el arte trae un
       * recuadro que el cliente no quiere, que va en un solo hilo porque asi
       * lo pidieron, que viene acostado. Hoy eso se arregla a mano en Paint y
       * se pierde. Aqui se escribe en una frase y se aplica ANTES de medir. */}
      {src && (
        <section className="mt-4 rounded-2xl border border-border bg-card p-4">
          <label htmlFor="observaciones" className="block">
            <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
              <MessageSquare className="size-3.5" />
              Observaciones
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">
              ¿Hay que hacerle algo antes? Escríbelo como se lo dirías a alguien. Puedes pedir
              varias cosas de un tirón.
            </span>
          </label>
          <textarea
            id="observaciones"
            rows={2}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            placeholder="Quítale el fondo y recórtalo, va en un solo color"
            className="mt-2 w-full resize-y rounded-xl border border-input bg-card px-3 py-2.5 text-sm leading-relaxed outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SUGERENCIAS.map((x) => (
              <button
                key={x}
                type="button"
                onClick={() => setObservaciones((v) => (v ? `${v}, ${x}` : x))}
                className="touch press rounded-lg border border-border bg-secondary px-2.5 py-1 text-[11px] font-semibold text-muted-foreground"
              >
                {x}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ── Con qué se va a hacer ──────────────────────────────────────── */}
      {src && (
        <section className="mt-4 flex flex-wrap items-end gap-4 rounded-2xl border border-border bg-card p-4">
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold text-foreground">Técnica</span>
            <div className="flex gap-1.5">
              {TECNICAS.map((t) => (
                <button
                  key={t.valor}
                  type="button"
                  onClick={() => setTipo(t.valor)}
                  className={`touch press rounded-xl border-2 px-3 text-xs font-bold ${
                    tipo === t.valor
                      ? "border-primary bg-brand-50 text-primary"
                      : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  {t.nombre}
                </button>
              ))}
            </div>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold text-foreground">
              Nombre del logotipo
            </span>
            <input
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value.toUpperCase())}
              placeholder="MANTENIMIENTO Y MONTAJE"
              aria-label="Nombre del logotipo"
              className="min-h-11 w-56 rounded-xl border border-input bg-card px-3 text-sm font-semibold outline-none focus:border-primary"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-bold text-foreground">
              Aro (bastidor, ⌀ cm)
            </span>
            <select
              value={String(aro)}
              onChange={(e) => setAro(e.target.value === "auto" ? "auto" : Number(e.target.value))}
              aria-label="Aro"
              className="min-h-11 rounded-xl border border-input bg-card px-3 text-sm"
            >
              {/* El automático es el que hace el ERP: el más chico donde quepa. */}
              <option value="auto">El que le quede</option>
              {AROS_CONOCIDOS.map((a) => (
                <option key={a} value={a}>
                  {a} cm
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={ajustar}
            disabled={trabajando}
            className="touch press cta-primario ml-auto inline-flex min-h-12 items-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground disabled:bg-muted disabled:bg-none disabled:text-muted-foreground"
          >
            {trabajando ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              <Sparkles className="size-5" />
            )}
            {trabajando ? "Procesando…" : "AJUSTAR LOGOTIPO"}
          </button>
        </section>
      )}

      {/* ── El resultado ───────────────────────────────────────────────── */}
      {r && (
        <section className="mt-4 rounded-2xl border border-border bg-card p-4">
          <h2 className="text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
            {dudoso ? "Hace falta revisarlo" : "Logotipo ajustado"}
          </h2>

          <ol className="mt-2 space-y-0.5">
            {r.bitacora.map((paso) => (
              <li key={paso} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <Check className="mt-0.5 size-3 shrink-0 text-success" strokeWidth={3} />
                {paso}
              </li>
            ))}
          </ol>

          {r.encargos && r.encargos.tareas.length > 0 && (
            <div className="mt-3 rounded-xl border border-border bg-secondary/50 p-3">
              <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                Tus observaciones
              </p>
              <ul className="mt-1.5 space-y-1.5">
                {r.encargos.tareas.map((t) => (
                  <li key={t.encargo} className="flex items-start gap-1.5 text-xs">
                    {t.estado === "atendida" ? (
                      <Check className="mt-0.5 size-3.5 shrink-0 text-success" strokeWidth={3} />
                    ) : (
                      <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-warning-foreground" />
                    )}
                    <span>
                      <span className="font-semibold text-foreground">«{t.encargo}»</span>{" "}
                      <span className="text-muted-foreground">{t.respuesta}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Antes y después, para que se valide de un vistazo. */}
          <div className="mt-4 grid grid-cols-2 gap-4">
            <figure>
              <figcaption className="mb-1 text-[11px] font-bold text-muted-foreground uppercase">
                Original
              </figcaption>
              <img
                src={r.original}
                alt="Original"
                className="max-h-48 w-full rounded-xl border border-border object-contain p-2"
              />
            </figure>
            <figure>
              <figcaption className="mb-1 text-[11px] font-bold text-muted-foreground uppercase">
                Listo para el sistema
              </figcaption>
              {r.lista ? (
                <img
                  src={r.lista.jpeg}
                  alt="Resultado"
                  className="max-h-48 w-full rounded-xl border-2 border-success object-contain p-2"
                />
              ) : (
                <p className="rounded-xl border border-destructive bg-destructive/10 p-3 text-xs font-semibold text-destructive">
                  No se pudo preparar.
                </p>
              )}
            </figure>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-4">
            <Dato
              titulo="Medida"
              valor={r.anchoCm != null ? `${r.anchoCm} × ${r.altoCm} cm` : "sin determinar"}
            />
            <Dato
              titulo="Tamaño"
              valor={r.idTamano ? NOMBRE_ID_TAMANO[r.idTamano] : "sin determinar"}
            />
            <Dato titulo="Clave del tamaño" valor={r.claveTamano?.clave ?? "hay que elegirla"} />
            <Dato titulo="Puntos del contorno" valor={String(r.vertices.length)} />
            <Dato
              titulo="Formato"
              valor={r.lista ? `JPG ${r.lista.ancho} × ${r.lista.alto}` : "—"}
            />
          </dl>

          {r.claveTamano && r.claveTamano.estado === "preguntar" && (
            <div className="mt-3 rounded-xl border border-warning bg-warning/10 p-3">
              <p className="text-[11px] font-bold tracking-wide text-warning-foreground uppercase">
                Hay más de un artículo para esta combinación
              </p>
              <p className="mt-1 text-xs text-warning-foreground">{r.claveTamano.mensaje}</p>
              <ul className="mt-1.5 space-y-0.5">
                {r.claveTamano.candidatas.map((c) => (
                  <li key={c.clave} className="text-xs text-foreground">
                    <span className="font-mono font-bold">{c.clave}</span> · {c.descripcion} ·{" "}
                    <span className="font-bold tabular-nums">{formatoMXN(c.precio)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {r.claveTamano?.avisoPrecio && (
            <p className="mt-2 text-[11px] text-muted-foreground">{r.claveTamano.avisoPrecio}</p>
          )}

          {r.reparos.filter((x) => x.bloquea).length > 0 && (
            <div className="mt-3 rounded-xl border-2 border-destructive bg-destructive/10 p-3">
              <p className="text-[11px] font-bold tracking-wide text-destructive uppercase">
                Así el sistema lo rechazaría
              </p>
              <ul className="mt-1.5 space-y-1">
                {r.reparos
                  .filter((x) => x.bloquea)
                  .map((x) => (
                    <li key={x.id} className="text-xs font-semibold text-destructive">
                      {x.que}
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {r.dudas.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {r.dudas.map((d) => (
                <li
                  key={d.id}
                  className="flex items-start gap-1.5 rounded-xl border border-warning bg-warning/10 px-3 py-2 text-[11px] font-semibold text-warning-foreground"
                >
                  <CircleAlert className="mt-px size-3.5 shrink-0" />
                  {d.que}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex flex-wrap gap-3">
            {dudoso ? (
              <button
                type="button"
                onClick={() => archivo.current?.click()}
                className="touch press inline-flex items-center gap-2 rounded-xl border-2 border-warning bg-card px-5 text-sm font-bold text-warning-foreground"
              >
                <ImageUp className="size-4" />
                Ajustar a mano
              </button>
            ) : (
              <button
                type="button"
                disabled={descripcion.trim().length < 3}
                onClick={() => setUsado(true)}
                className="touch press cta-primario inline-flex min-h-12 items-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground"
              >
                <Check className="size-5" strokeWidth={3} />
                USAR LOGOTIPO
              </button>
            )}
            {!dudoso && descripcion.trim().length < 3 && (
              <p className="self-center text-xs font-semibold text-warning-foreground">
                Ponle nombre arriba para poder usarlo: es como lo va a encontrar la que atienda la
                próxima vez.
              </p>
            )}
            {usado && (
              <p className="self-center text-sm font-bold text-success">
                Listo. Este logotipo ya se puede usar en el pedido.
              </p>
            )}
          </div>
        </section>
      )}
    </main>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {titulo}
      </dt>
      <dd className="font-semibold text-foreground">{valor}</dd>
    </div>
  );
}
