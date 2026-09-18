import { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  CircleAlert,
  Loader2,
  MessageSquare,
  PencilRuler,
  Sparkles,
} from "lucide-react";
import { ajustarLogotipo, type Resultado } from "@/lib/logo-imagen";
import { CONFIANZA_MINIMA, NOMBRE_ID_TAMANO, type TipoLogotipo } from "@/lib/logo-compilador";
import { AROS_CONOCIDOS } from "@/lib/medidas-aro";
import { POSICIONES_PREVIA, POSICION_DEFAULT } from "@/lib/bordado";
import { describirTope, topeDeLaPosicionElegida } from "@/lib/aro-posicion";
import { formatoMXN } from "@/lib/datos-reales";
import { PASOS_GENERANDO, useContador, useTextoRotando } from "@/lib/motion";
import { porqueDe } from "@/lib/porque-del-ajuste";

/* AJUSTAR LOGOTIPO · el panel del compilador.
 *
 * Es el mismo en los dos lugares donde hace falta —la pantalla aislada y el
 * paso 3 del pedido— para que no haya dos versiones de la verdad. Recibe el
 * arte tal como llegó y devuelve el logotipo listo para el sistema.
 *
 * LO QUE REEMPLAZA, en las palabras del proceso real: captura de pantalla,
 * Paint, pegar, recortar al contorno, guardar respaldo, convertir a JPG, subir,
 * elegir técnica, abrir el Manual de medidas, ajustar dentro del círculo,
 * marcar los puntos a mano, recortar, definir la medida y capturar la clave.
 *
 * El editor manual sigue existiendo, pero como EXCEPCIÓN: solo cuando la
 * automatización no está segura de lo que hizo.
 */

/* El catálogo de hilos llega vacío a propósito: no lo tenemos y proponer un
 * color inventado haría creer que la sugerencia sirve. Ver
 * datos-reales/negocio/colores-hilo.json y §6 de contrato-existencia.md. */
const CATALOGO_HILOS: never[] = [];

/** Lo que más se pide, para no tener que escribirlo. */
const SUGERENCIAS = [
  "quítale el fondo",
  "recórtalo",
  "déjalo en un solo color",
  "súbele el contraste",
  "gíralo",
];

/** Las técnicas con su NOMBRE del catálogo: el ERP filtra por la primera letra
 *  de ese nombre, así que no es una etiqueta decorativa. */
export const TECNICAS: { valor: TipoLogotipo; nombre: string }[] = [
  { valor: 1, nombre: "Bordado" },
  { valor: 3, nombre: "Impreso" },
  { valor: 5, nombre: "Gorra" },
  { valor: 8, nombre: "Vinil" },
];

export function AjustarLogotipo({
  src,
  onUsar,
  onResultado,
  onAjustarAMano,
}: {
  /** El arte tal como llegó. Nunca se sobrescribe (R13). */
  src: string;
  /** Se llama con el resultado cuando quien atiende lo da por bueno. */
  onUsar: (r: Resultado) => void;
  /** Se llama en cuanto el ajuste termina, ANTES de que nadie lo dé por bueno.
   *  Existe para que el bastidor de al lado enseñe el arte ya preparado en el
   *  mismo momento en que se genera: mirar el resultado en la miniatura de aquí
   *  y tener que aceptarlo para verlo en el aro era pedir un acto de fe. No
   *  aplica nada — eso sigue siendo cosa de `onUsar`. */
  onResultado?: (r: Resultado) => void;
  /** El escape para cuando la automatización no alcanza. */
  onAjustarAMano?: () => void;
}) {
  const [tipo, setTipo] = useState<TipoLogotipo>(1);
  const [aro, setAro] = useState<number | "auto">("auto");
  /* DÓNDE va. Manda sobre el aro: en un pecho no se puede montar un bastidor
   * de 28 cm. Arranca en pecho izquierdo, que es el default del pedido y el
   * más restrictivo de los comunes — equivocarse hacia lo chico se corrige;
   * hacia lo grande se descubre en el área de bordado. */
  const [posicion, setPosicion] = useState<string>(POSICION_DEFAULT.clave);
  const [descripcion, setDescripcion] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const [r, setR] = useState<Resultado | null>(null);

  async function ajustar() {
    setTrabajando(true);
    try {
      const hecho = await ajustarLogotipo(src, {
        tipo,
        aro,
        catalogoHilos: CATALOGO_HILOS,
        observaciones: "",
        descripcion,
        tecnica: TECNICAS.find((t) => t.valor === tipo)?.nombre ?? "Bordado",
        posicionClave: posicion,
      });
      setR(hecho);
      onResultado?.(hecho);
    } finally {
      setTrabajando(false);
    }
  }

  const dudoso = r !== null && r.confianza < CONFIANZA_MINIMA;
  const sinNombre = descripcion.trim().length < 3;

  /* MIENTRAS TRABAJA, un texto que dice QUÉ está pasando —no un spinner
   * mudo—, igual que el resto del sistema (Paso3Bordado). */
  const textoTrabajando = useTextoRotando(trabajando, PASOS_GENERANDO);

  /* LA MEDIDA CUENTA, no aparece de golpe: es la misma señal de "esto se
   * acaba de calcular" que usa el resto del ERP para los montos. */
  const anchoAnimado = useContador(r?.anchoCm ?? 0);
  const altoAnimado = useContador(r?.altoCm ?? 0);

  /* EL CONTORNO PARA DIBUJAR ENCIMA DEL RESULTADO.
   *
   * `r.vertices` vive en las coordenadas del lienzo de trabajo del ERP (ver
   * `LADO_DEL_ERP` en logo-imagen.ts), y el JPG final es exactamente el
   * recorte a la caja que encierra esos mismos vértices, escalado sin
   * deformar. Por eso basta con normalizar los puntos a su propia caja —
   * restarles el mínimo— y usarlos como viewBox: encajan sobre la imagen
   * sin tener que rehacer ninguna cuenta de las que ya hizo el compilador. */
  const contorno = useMemo(() => {
    if (!r || r.vertices.length < 3) return null;
    const xs = r.vertices.map((p) => p.x);
    const ys = r.vertices.map((p) => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const ancho = Math.max(...xs) - minX || 1;
    const alto = Math.max(...ys) - minY || 1;
    const puntos = r.vertices
      .map((p) => `${(p.x - minX).toFixed(1)},${(p.y - minY).toFixed(1)}`)
      .join(" ");
    let largo = 0;
    for (let i = 0; i < r.vertices.length; i++) {
      const a = r.vertices[i]!;
      const b = r.vertices[(i + 1) % r.vertices.length]!;
      largo += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return { ancho, alto, puntos, largo: Math.max(1, Math.round(largo)) };
  }, [r]);

  const bloqueantes = r?.reparos.filter((x) => x.bloquea) ?? [];

  return (
    <div>
      {/* ── Con qué se va a hacer ──────────────────────────────────────── */}
      <section className="mt-3 flex flex-wrap items-end gap-4 rounded-2xl border border-border bg-card p-4">
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold text-foreground">Técnica</span>
          <div className="flex flex-wrap gap-1.5">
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
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Mantenimiento y Montaje"
            aria-label="Nombre del logotipo"
            className="min-h-11 w-56 rounded-xl border border-input bg-card px-3 text-sm font-semibold outline-none focus:border-primary"
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-bold text-foreground">¿Dónde va?</span>
          <select
            value={posicion}
            onChange={(e) => setPosicion(e.target.value)}
            aria-label="Dónde va el bordado"
            className="min-h-11 rounded-xl border border-input bg-card px-3 text-sm"
          >
            {POSICIONES_PREVIA.map((p) => (
              <option key={p.clave} value={p.clave}>
                {p.nombre}
                {p.maxCm != null ? ` · hasta ${p.maxCm} cm` : ""}
              </option>
            ))}
          </select>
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
            {/* El automático es lo que hace el ERP: el más chico donde quepa. */}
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

      {/* ── Mientras trabaja ───────────────────────────────────────────── */}
      {trabajando && (
        <section className="mt-3 rounded-2xl border border-border bg-card p-4">
          <div className="skeleton h-3.5 w-52 rounded" />
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="skeleton h-40 w-full rounded-xl" />
            <div className="skeleton h-40 w-full rounded-xl" />
          </div>
          <p role="status" className="mt-3 text-center text-xs font-bold text-primary">
            {textoTrabajando}
          </p>
        </section>
      )}

      {/* ── El resultado ───────────────────────────────────────────────── */}
      {r && !trabajando && (
        <section className="mt-3 rounded-2xl border border-border bg-card p-4">
          <h3 className="text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
            {dudoso ? "Hace falta revisarlo" : "Logotipo ajustado"}
          </h3>

          {/* Antes y después, para que se valide de un vistazo. El contorno
           * detectado se dibuja ENCIMA del resultado: es la prueba de que el
           * sistema no solo quitó el fondo, sino que sabe dónde termina el
           * arte. */}
          <div className="mt-3 grid grid-cols-2 gap-4">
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
                <div
                  className="relative max-h-48 w-full overflow-hidden rounded-xl border-2 border-success"
                  style={{ aspectRatio: `${r.lista.ancho} / ${r.lista.alto}` }}
                >
                  <img
                    src={r.lista.jpeg}
                    alt="Resultado"
                    className="absolute inset-0 h-full w-full object-fill"
                  />
                  {contorno && (
                    <svg
                      aria-hidden
                      viewBox={`0 0 ${contorno.ancho} ${contorno.alto}`}
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    >
                      <polygon
                        points={contorno.puntos}
                        fill="none"
                        stroke="var(--primary)"
                        strokeWidth={3}
                        strokeLinejoin="round"
                        className="draw-stroke-slow"
                        style={{ ["--largo" as string]: String(contorno.largo) }}
                      />
                    </svg>
                  )}
                </div>
              ) : (
                <p className="rounded-xl border border-destructive bg-destructive/10 p-3 text-xs font-semibold text-destructive">
                  No se pudo preparar.
                </p>
              )}
            </figure>
          </div>

          {/* La medida, en grande, con el aro al lado: es la respuesta que
           * mostrador necesita de un vistazo, sin leer la bitácora. */}
          <div className="mt-4 flex flex-wrap items-end gap-6 rounded-xl border border-border bg-background p-3">
            <div>
              <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                Medida
              </span>
              <p className="font-mono text-3xl font-bold tabular-nums text-foreground">
                {r.anchoCm != null && r.altoCm != null
                  ? `${anchoAnimado.toFixed(1)} × ${altoAnimado.toFixed(1)} cm`
                  : "sin determinar"}
              </p>
            </div>
            {r.aro != null && (
              <div>
                <span className="block text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                  Aro
                </span>
                <p className="font-mono text-xl font-bold tabular-nums text-foreground">
                  {r.aro} cm
                </p>
              </div>
            )}
          </div>

          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-4">
            <Dato
              titulo="Tamaño"
              valor={r.idTamano ? NOMBRE_ID_TAMANO[r.idTamano] : "sin determinar"}
            />
            <Dato titulo="Clave del tamaño" valor={r.claveTamano?.clave ?? "hay que elegirla"} />
            <Dato
              titulo="Formato"
              valor={r.lista ? `JPG ${r.lista.ancho} × ${r.lista.alto}` : "—"}
            />
            <Dato
              titulo="Dónde va"
              valor={`${POSICIONES_PREVIA.find((p) => p.clave === posicion)?.nombre ?? "—"}${
                topeDeLaPosicionElegida(posicion)
                  ? ` · ${describirTope(topeDeLaPosicionElegida(posicion)!)}`
                  : ""
              }`}
            />
          </dl>

          {r.claveTamano?.estado === "preguntar" && (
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

          {/* Lo que se pidió por escrito, y qué se hizo con cada cosa. */}
          {r.encargos && r.encargos.tareas.length > 0 && (
            <div className="mt-3 rounded-xl border border-border bg-background p-3">
              <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
                Lo que pediste por escrito
              </p>
              <ul className="mt-1.5 space-y-1">
                {r.encargos.tareas.map((t, i) => (
                  <li key={`${t.encargo}-${i}`} className="text-xs text-foreground">
                    <span className="font-semibold">“{t.encargo}”</span> — {t.respuesta}
                    {t.estado === "no-entendida" && (
                      <span className="font-semibold text-warning-foreground">
                        {" "}
                        (no se entendió)
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* LA BITÁCORA ES LA PRUEBA DEL TRABAJO: cada paso que el sistema le
           * hizo a la imagen, en el orden en que ocurrió. Antes era letra
           * chica debajo del reparo en rojo; aquí es lo primero que se lee
           * después de ver el antes y el después. Cada renglón se puede abrir
           * para ver su porqué, citado o declarado como decisión propia — ver
           * `porqueDe` en src/lib/porque-del-ajuste.ts. */}
          <h4 className="mt-4 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
            Esto es lo que le hice a tu imagen
          </h4>
          <ol className="mt-2 space-y-1.5">
            {r.bitacora.map((paso, i) => (
              <PasoDeBitacora key={`${paso}-${i}`} paso={paso} indice={i} />
            ))}
          </ol>

          {/* PLACEHOLDER HONESTO: si la confianza no alcanza o quedaron dudas,
           * se dice con todas sus letras. No se esconde por limpieza visual. */}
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

          {/* El reparo va al final, y en tono de aviso —no de rechazo—: es lo
           * último que se revisa, no lo primero que asusta. Cuando no hay
           * nada que reparar, se dice: el hueco vacío también sería
           * esconder información. */}
          {bloqueantes.length > 0 ? (
            <div className="mt-4 rounded-xl border border-warning bg-warning/10 p-3">
              <p className="text-[11px] font-bold tracking-wide text-warning-foreground uppercase">
                Así el sistema lo rechazaría
              </p>
              <ul className="mt-1.5 space-y-1">
                {bloqueantes.map((x) => (
                  <li key={x.id} className="text-xs font-semibold text-warning-foreground">
                    {x.que}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-success">
              <Check className="size-3.5 shrink-0" strokeWidth={3} />
              El logotipo pasa limpio: nada de esto lo rechazaría el sistema.
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-3">
            {dudoso ? (
              <>
                {onAjustarAMano && (
                  <button
                    type="button"
                    onClick={onAjustarAMano}
                    className="touch press inline-flex min-h-12 items-center gap-2 rounded-xl border-2 border-warning bg-card px-5 text-sm font-bold text-warning-foreground"
                  >
                    <PencilRuler className="size-4" />
                    Ajustar a mano
                  </button>
                )}
                {/* SALIDA, NO ATAJO. Cuando el recorte sale dudoso —una foto que
                 * llena el cuadro es el caso de todos los días— antes no quedaba
                 * NINGÚN botón: quien atiende llegaba a un callejón sin salida y
                 * el arte preparado no se podía usar. El resultado se puede usar
                 * igual, pero con su nombre puesto y en tono de aviso, con los
                 * reparos de arriba a la vista. Marcado, nunca en silencio. */}
                <button
                  type="button"
                  disabled={sinNombre}
                  onClick={() => onUsar(r)}
                  data-testid="usar-aunque-dudoso"
                  className="touch press inline-flex min-h-12 items-center gap-2 rounded-xl border-2 border-warning bg-card px-5 text-sm font-bold text-warning-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Check className="size-4" strokeWidth={3} />
                  Usarlo así, ya lo revisé
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={sinNombre}
                onClick={() => onUsar(r)}
                className="touch press cta-primario inline-flex min-h-12 items-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground"
              >
                <Check className="size-5" strokeWidth={3} />
                USAR LOGOTIPO
              </button>
            )}
            {!dudoso && sinNombre && (
              <p className="self-center text-xs font-semibold text-warning-foreground">
                Ponle nombre arriba para poder usarlo: es como lo va a encontrar la que atienda la
                próxima vez.
              </p>
            )}
          </div>
        </section>
      )}
    </div>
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

/** UN RENGLÓN DE LA BITÁCORA, con su porqué a un toque de distancia.
 *
 * Cerrado por omisión: la bitácora sigue leyéndose de un vistazo, como
 * siempre. Al abrirse, `porqueDe` (src/lib/porque-del-ajuste.ts) dice si el
 * paso es una regla del ERP —con su cita— o una decisión propia —con su
 * porqué y, si aplica, lo que sigue pendiente de confirmar—. Si no hay nada
 * que respaldarlo, se dice así: sin inventar una cita que no se leyó.
 *
 * LA ETIQUETA JUNTO AL TEXTO ES LA REGLA DURA: quien atiende tiene que poder
 * distinguir fidelidad al ERP de criterio propio SIN abrir nada. */
function PasoDeBitacora({ paso, indice }: { paso: string; indice: number }) {
  const [abierto, setAbierto] = useState(false);
  const respaldo = useMemo(() => porqueDe(paso), [paso]);

  return (
    <li className="stagger text-xs text-foreground" style={{ ["--i" as string]: String(indice) }}>
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        className="press flex min-h-6 w-full items-start gap-2 text-left"
      >
        <svg viewBox="0 0 24 24" className="mt-0.5 size-3.5 shrink-0" fill="none" aria-hidden>
          <path
            d="M4 12.5 9.5 18 20 6.5"
            stroke="var(--success)"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="draw-stroke"
            style={{ ["--largo" as string]: "26", animationDelay: `${indice * 55}ms` }}
          />
        </svg>
        <span className="flex-1">{paso}</span>
        {respaldo.clase === "regla-del-erp" && (
          <span className="shrink-0 rounded-full border border-primary/30 bg-brand-50 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-primary uppercase">
            Regla del ERP
          </span>
        )}
        {respaldo.clase === "decision-nuestra" && (
          <span className="shrink-0 rounded-full border border-warning bg-warning/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-warning-foreground uppercase">
            Decisión nuestra
          </span>
        )}
        <ChevronDown
          className={`mt-0.5 size-3 shrink-0 text-muted-foreground transition-transform duration-300 ${
            abierto ? "rotate-180" : ""
          }`}
        />
      </button>
      <div className="disclose" data-abierto={abierto}>
        <div className="mt-1.5 ml-5 rounded-lg border border-border bg-background px-2.5 py-2">
          {respaldo.clase === "sin-respaldo" ? (
            <p className="text-[11px] leading-snug text-muted-foreground">
              Sin respaldo: no hay una regla del ERP ni una decisión documentada para este paso.
            </p>
          ) : (
            <>
              <p className="text-[11px] leading-snug text-foreground">{respaldo.porque}</p>
              {respaldo.clase === "regla-del-erp" && (
                <p className="mt-1 font-mono text-[10px] leading-snug text-muted-foreground">
                  {respaldo.cita}
                </p>
              )}
              {respaldo.clase === "decision-nuestra" && respaldo.pendiente && (
                <p className="mt-1.5 rounded-md border border-warning bg-warning/10 px-2 py-1 text-[10px] leading-snug text-warning-foreground">
                  {respaldo.pendiente}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </li>
  );
}
