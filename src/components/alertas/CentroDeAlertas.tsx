import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Bell, X } from "lucide-react";
import { usePedido } from "@/lib/pedido-erp";
import { useEstadoDelBridge } from "@/lib/erp/bridge-cliente";
import {
  evaluarPedido,
  type Alerta,
  type NivelDeAlerta,
  type PasoDeAlerta,
} from "@/lib/reglas/catalogo";
import {
  DURACION_DE_LA_RESTRICCION_MS,
  ROTULO_DE_RESTRICCION,
  marcarLeidas,
  useNotificaciones,
  type Notificacion,
} from "@/lib/notificaciones";

/* EL CENTRO DE ALERTAS (punto 9, Diego 2026-10-14).
 *
 * Una campana con contador en la barra de arriba. Al tocarla abre un panel con
 * todas las alertas del pedido agrupadas por paso; tocar una lleva a ese paso.
 * Las alertas salen del catálogo único (`src/lib/reglas/catalogo.ts`), así que
 * dicen lo mismo que el cierre y el contador de cada etiqueta. Las «info» se
 * enseñan además como un aviso discreto que se va solo, una vez cada una. */

const TITULO_DEL_PASO: Record<PasoDeAlerta, string> = {
  cliente: "Cliente",
  prendas: "Prendas",
  bordado: "Bordado",
  cerrar: "Cerrar",
};
/** Lo que dura un aviso emergente (Diego: «unos 3 o máximo 5 segundos»). */
export const DURACION_DEL_AVISO_MS = 4000;

const ORDEN: PasoDeAlerta[] = ["cliente", "prendas", "bordado", "cerrar"];

/** Las alertas del pedido vivo, con el estado real de la conexión al ERP. */
export function useAlertasDelPedido(): Alerta[] {
  const p = usePedido();
  const erp = useEstadoDelBridge();
  const erpConectado =
    erp.modo === "sin-erp" || erp.modo === "sin-consultar"
      ? null
      : erp.modo === "vivo" || erp.modo === "copia";
  return useMemo(
    () =>
      evaluarPedido({
        encabezado: p.encabezado,
        partidas: p.partidas,
        sueltas: p.digitalizaciones.length,
        totales: p.totales,
        entrega: p.entrega,
        firma: p.firma,
        opciones: p.opciones,
        pagos: p.pagos,
        erpConectado,
      }),
    [
      p.encabezado,
      p.partidas,
      p.digitalizaciones.length,
      p.totales,
      p.entrega,
      p.firma,
      p.opciones,
      p.pagos,
      erpConectado,
    ],
  );
}

/** Abrir el panel desde fuera (p. ej. «Pagar ahora» frenado). */
export const ABRIR_ALERTAS = "unitam:abrir-alertas";
export const abrirAlertas = () => window.dispatchEvent(new CustomEvent(ABRIR_ALERTAS));

const ESTILO: Record<NivelDeAlerta, string> = {
  bloquea: "border-destructive/40 bg-destructive/8",
  aviso: "border-warning bg-warning/10",
  info: "border-border bg-card",
};
const ROTULO: Record<NivelDeAlerta, string> = {
  bloquea: "No deja avanzar",
  aviso: "Aviso",
  info: "Para saber",
};

/* Tocar una alerta lleva AL PASO EXACTO por `resolver-alarma.ts` (la ruta
 * decide con `destinoDeAlerta`) y regresa a donde se estaba (2026-10-15 noche). */
export function CentroDeAlertas({ onIr }: { onIr?: ((alerta: Alerta) => void) | undefined }) {
  const alertas = useAlertasDelPedido();
  const [abierto, setAbierto] = useState(false);
  const [toast, setToast] = useState<Alerta | null>(null);
  const vistas = useRef(new Set<string>());
  /* LAS RESTRICCIONES QUE EL SISTEMA APLICÓ SOLO (`lib/notificaciones.ts`,
   * Diego 2026-10-23): aviso breve de 1.8 s y quedan en la lista. */
  const notificaciones = useNotificaciones();
  const sinLeer = notificaciones.filter((n) => !n.leida).length;
  const [restriccion, setRestriccion] = useState<Notificacion | null>(null);
  const ultimaVista = useRef(0);
  useEffect(() => {
    const nueva = notificaciones[0];
    if (!nueva || nueva.id <= ultimaVista.current) return;
    ultimaVista.current = nueva.id;
    setRestriccion(nueva);
  }, [notificaciones]);
  useEffect(() => {
    if (!restriccion) return;
    const t = window.setTimeout(() => setRestriccion(null), DURACION_DE_LA_RESTRICCION_MS);
    return () => window.clearTimeout(t);
  }, [restriccion]);
  useEffect(() => {
    if (abierto) marcarLeidas();
  }, [abierto, notificaciones]);

  useEffect(() => {
    const abrir = () => setAbierto(true);
    window.addEventListener(ABRIR_ALERTAS, abrir);
    return () => window.removeEventListener(ABRIR_ALERTAS, abrir);
  }, []);

  /* «Info»: un aviso discreto, una vez por alerta, que se va solo. */
  useEffect(() => {
    const nueva = alertas.find((a) => a.nivel === "info" && !vistas.current.has(a.id));
    if (!nueva) return;
    vistas.current.add(nueva.id);
    setToast(nueva);
  }, [alertas]);

  /* EL AVISO SIEMPRE SE VA (Diego, 2026-10-15 noche: «se queda ahí estancada
   * tapándome el carrito»). El temporizador vivía en el efecto de arriba, que
   * se re-ejecuta con cada cambio de `alertas`: su limpieza borraba el
   * temporizador y la segunda pasada, sin alerta nueva, ya no ponía otro, así
   * que el aviso se quedaba para siempre. Ahora el reloj es del aviso mismo:
   * 4 s, en pausa mientras el dedo o el cursor está encima, y con cierre a mano.
   * La alerta no se pierde: sigue en la campana con su contador. */
  const [enPausa, setEnPausa] = useState(false);
  useEffect(() => {
    if (!toast || enPausa) return;
    const t = window.setTimeout(() => setToast(null), DURACION_DEL_AVISO_MS);
    return () => window.clearTimeout(t);
  }, [toast, enPausa]);

  const graves = alertas.filter((a) => a.nivel !== "info").length + sinLeer;
  const bloquean = alertas.some((a) => a.nivel === "bloquea");

  /* El aviso cuelga 8 px bajo la caja del CARRITO (y de la campana, si
   * quedara más abajo). Sin el botón en pantalla, 104 px: debajo del encabezado. */
  const [topDelAviso, setTopDelAviso] = useState(104);
  useLayoutEffect(() => {
    if (!toast && !restriccion) return;
    const cajas = [
      document.querySelector('[title="Ver lo que llevas en el carrito"]'),
      document.querySelector('[data-testid="campana-de-alertas"]'),
    ]
      .filter((e): e is Element => !!e)
      .map((e) => e.getBoundingClientRect().bottom);
    /* NI LA PREGUNTA DEL PASO NI UN TÍTULO (cierre 2026-11-14): un APROMOCION
     * colgado tapaba «¿Qué prendas lleva …?» y «¿A nombre de quién?». Si la
     * pregunta o un título caen en la franja del aviso, el aviso baja a 8 px
     * debajo de ellos. Alto estimado del aviso: 96 px. */
    const ancho = Math.min(360, window.innerWidth - 32);
    const izquierda = window.innerWidth - 16 - ancho;
    for (const p of document.querySelectorAll(".prendas-pregunta--catalogo, #pregunta-quien")) {
      const r = p.getBoundingClientRect();
      if (r.height > 0 && r.right > izquierda) cajas.push(r.bottom);
    }
    let top = cajas.length ? Math.round(Math.max(...cajas) + 8) : 104;
    const titulos = Array.from(document.querySelectorAll("main h1, main h2, h1, h2, h3"))
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .sort((a, b) => a.top - b.top);
    for (const r of titulos) {
      if (r.right > izquierda && r.bottom > top && r.top < top + 96) top = Math.round(r.bottom + 8);
    }
    setTopDelAviso(top);
  }, [toast, restriccion]);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        data-testid="campana-de-alertas"
        data-cuantas={graves}
        title="Lo que falta o hay que saber de este pedido"
        className="armazon-boton relative"
      >
        <Bell className="size-5" aria-hidden />
        {graves > 0 && (
          <span
            className={`absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full px-1 text-[11px] font-bold text-white ${
              bloquean ? "bg-destructive" : "bg-warning"
            }`}
          >
            {graves}
          </span>
        )}
        <span className="sr-only">
          {graves === 0 ? "Sin alertas" : `${graves} ${graves === 1 ? "alerta" : "alertas"}`}
        </span>
      </button>

      {abierto && (
        <div
          role="dialog"
          aria-label="Alertas del pedido"
          data-testid="panel-de-alertas"
          className="fixed top-20 right-4 z-[70] max-h-[70vh] w-[min(420px,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-border bg-card p-4 text-left shadow-xl vidrio-menu vidrio-menu--desplaza"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-foreground">Alertas del pedido</h2>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="press grid size-11 place-items-center rounded-full"
              aria-label="Cerrar alertas"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
          {notificaciones.length > 0 && (
            <section className="mt-3" data-testid="restricciones-de-la-campana">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Restricciones identificadas
              </h3>
              <ul className="mt-1.5 space-y-1.5">
                {notificaciones.map((n) => (
                  <li
                    key={n.id}
                    data-testid="restriccion"
                    className="rounded-xl border border-border bg-card px-3 py-2 text-[12px] leading-snug text-foreground"
                  >
                    {n.texto}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {alertas.length === 0 ? (
            notificaciones.length > 0 ? null : (
              <p className="mt-2 text-sm text-muted-foreground">Nada pendiente: todo en orden.</p>
            )
          ) : (
            ORDEN.filter((paso) => alertas.some((a) => a.paso === paso)).map((paso) => (
              <section key={paso} className="mt-3" data-paso={paso}>
                <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {TITULO_DEL_PASO[paso]}
                </h3>
                <ul className="mt-1.5 space-y-1.5">
                  {alertas
                    .filter((a) => a.paso === paso)
                    .map((a) => (
                      <li key={a.id}>
                        <button
                          type="button"
                          data-testid="alerta"
                          data-nivel={a.nivel}
                          onClick={() => {
                            setAbierto(false);
                            onIr?.(a);
                          }}
                          className={`press block w-full rounded-xl border px-3 py-2 text-left ${ESTILO[a.nivel]}`}
                        >
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="text-[13px] font-bold text-foreground">{a.que}</span>
                            <span className="shrink-0 text-[11px] font-semibold text-muted-foreground">
                              {ROTULO[a.nivel]}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-[12px] leading-snug text-foreground">
                            {a.porque}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-muted-foreground">
                            {a.como}
                          </span>
                        </button>
                      </li>
                    ))}
                </ul>
              </section>
            ))
          )}
        </div>
      )}

      {restriccion && (
        <div
          role="status"
          data-testid="aviso-restriccion"
          style={{ top: topDelAviso + (toast ? 88 : 0) }}
          className="pop-in fixed right-4 z-[71] w-[min(360px,calc(100vw-2rem))] rounded-xl border border-warning bg-card px-4 py-2.5 text-left shadow-lg"
        >
          <p className="text-[12px] font-bold text-foreground">{ROTULO_DE_RESTRICCION}</p>
          <p className="text-[12px] leading-snug text-muted-foreground">{restriccion.texto}</p>
        </div>
      )}

      {toast && (
        <div
          role="status"
          data-testid="aviso-info"
          /* Arriba a la derecha, DEBAJO del CARRITO (2026-10-15, segunda
           * vuelta): abajo a la izquierda tapaba «Atrás» de la barra inferior.
           * La altura se mide de la caja real del botón del carrito, así no lo
           * cubre en 1920 ni en iPad; v43 mide CARRITO, campana, «Atrás» y el
           * botón principal de la barra. */
          style={{ top: topDelAviso }}
          onPointerEnter={() => setEnPausa(true)}
          onPointerLeave={() => setEnPausa(false)}
          className="pop-in fixed right-4 z-[70] flex w-[min(360px,calc(100vw-2rem))] items-start gap-2 rounded-xl border border-border bg-card py-3 pr-1 pl-4 text-left shadow-lg"
        >
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-bold text-foreground">{toast.que}</p>
            <p className="text-[12px] leading-snug text-muted-foreground">{toast.porque}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setToast(null);
              setEnPausa(false);
            }}
            className="press grid size-11 shrink-0 place-items-center rounded-full"
            aria-label="Cerrar aviso"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </>
  );
}
