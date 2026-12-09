import { useMemo, useRef, useState } from "react";
import {
  AVISO_REABIERTA,
  estadoDeSolicitud,
  huellaDeSolicitud,
  resumenDeSolicitud,
} from "@/lib/solicitud-de-logotipo";
import type { Eleccion, Partida } from "@/lib/calculo";
import { usePedido } from "@/lib/pedido-erp";
import { juegosDe } from "@/lib/personalizacion/grupos-de-piezas";
import { tecnicaDelCompilador } from "@/lib/tecnica-del-compilador";
import {
  esLogoNuevo,
  llaveDelLogoNuevo,
  logosNuevosDelPedido,
  type LogoNuevoDelPedido,
} from "@/lib/erp/plan-json";
import { DatosDelAltaNt } from "../paso3/DatosDelAltaNt";
import { TarjetaDeTela } from "./TelasDeMuestra";

/* LO QUE EL NT PIDE DE UN LOGOTIPO NUEVO, CAPTURABLE EN EL CIERRE (Diego,
 * 2026-10-08: no encontraba los campos, que sólo se veían en el sub-paso
 * «Logotipo» del paso 3). Es el MISMO `DatosDelAltaNt` del paso 3 y guarda con
 * el MISMO `setEleccion`, en TODAS las tallas y prendas que llevan ese logo
 * (la llave del alta: arte × tamaño × técnica). No toca ninguno de los 6
 * toques: descripción y tela no entran a la huella de lo que el cliente vio. */

export type FaltaDelAlta = "descripcion" | "tela";

const CAMPO_DEL_ALTA = /^logotipos\[(\d+)\]\.(descripcion|cve_tipotela|ITEMNMBR) — /;

/** Separa, de los pendientes de captura del plan, los del alta de un logo
 *  nuevo (por índice de `pvcatlogotipos`) del resto. */
export function faltasDelAlta(captura: readonly string[]): {
  porLogo: Map<number, FaltaDelAlta[]>;
  resto: string[];
} {
  const porLogo = new Map<number, FaltaDelAlta[]>();
  const resto: string[] = [];
  for (const p of captura) {
    const m = CAMPO_DEL_ALTA.exec(p);
    if (!m) {
      resto.push(p);
      continue;
    }
    const i = Number(m[1]);
    const f: FaltaDelAlta = m[2] === "descripcion" ? "descripcion" : "tela";
    const l = porLogo.get(i) ?? [];
    if (!l.includes(f)) l.push(f);
    porLogo.set(i, l);
  }
  return { porLogo, resto };
}

const TEXTO_DE_LA_FALTA: Record<FaltaDelAlta, string> = {
  descripcion: "falta la descripción",
  tela: "falta elegir la tela de muestra",
};

/** Lo que falta de un logo nuevo, leído del pedido (sin armar el plan). */
function faltasDe(e: Eleccion): FaltaDelAlta[] {
  const f: FaltaDelAlta[] = [];
  if (!(e.descripcion ?? "").trim()) f.push("descripcion");
  if (!e.arte?.telaMuestra) f.push("tela");
  return f;
}

/** Un logo nuevo: miniatura, lo que le falta en palabras de mostrador y los
 *  campos para capturarlo aquí mismo. */
export function DatosDelAltaEnElCierre({
  numero,
  logo,
  faltas,
  tela = "tarjeta",
}: {
  numero: number;
  logo: LogoNuevoDelPedido;
  faltas: readonly FaltaDelAlta[];
  /** «tarjeta»: la tela se elige aquí mismo (hoja de «Simular envío»).
   *  «aviso»: dentro de la prenda sólo se dice que va al final, en
   *  «Telas de muestra» (2026-10-13). */
  tela?: "tarjeta" | "aviso";
}) {
  const { encabezado, parcharLogotipo } = usePedido();
  const { partida, eleccion: e, llave } = logo;
  const src = e.logoNombre.startsWith("data:") ? e.logoNombre : "";
  /* Los datos del alta son del LOGOTIPO: van a todos sus usos, también en los
   * grupos de piezas apartados (`parcharLogotipo`, 2026-12-09). */
  const guardar = (parche: Partial<Eleccion>) =>
    parcharLogotipo(
      (x) => esLogoNuevo(x) && llaveDelLogoNuevo(x) === llave,
      () => parche,
    );
  return (
    <li
      className="rounded-lg border border-border bg-card p-2"
      data-testid="alta-por-capturar"
      data-logo={numero}
    >
      <div className="flex items-center gap-2">
        {src ? (
          <img
            src={src}
            alt=""
            className="size-10 shrink-0 rounded-lg border border-border bg-white object-contain p-0.5"
          />
        ) : null}
        <div className="min-w-0 flex-1 text-[12px] text-foreground">
          <p className="font-bold">Logotipo {numero}</p>
          {faltas.length > 0 ? (
            faltas.map((f) => (
              <p key={f} data-testid="falta-del-alta">
                Logotipo {numero}: {TEXTO_DE_LA_FALTA[f]}
              </p>
            ))
          ) : (
            <p className="text-muted-foreground">Listo para el alta.</p>
          )}
        </div>
      </div>
      {e.arte && (
        <DatosDelAltaNt
          eleccion={e}
          tipoLogo={tecnicaDelCompilador(e.tipo)}
          prenda={{ sku: partida.modelo || partida.renglones[0]?.sku || "", color: partida.color }}
          nombreSugerido={encabezado.cliente}
          onCambio={guardar}
          conTela={false}
        />
      )}
      {e.arte && tela === "tarjeta" && faltas.includes("tela") && (
        <ul className="mt-2">
          <TarjetaDeTela logo={logo} numero={numero} />
        </ul>
      )}
    </li>
  );
}

/** En la revisión del cierre, ANTES de simular: los logos nuevos de esta
 *  prenda a los que les falta descripción o tela. Una vez mostrados se quedan
 *  hasta salir (para no desaparecer a media captura) con «Listo». */
export function DatosDelAltaDeLaPartida({ partida }: { partida: Partida }) {
  const { partidasDelArte: partidas } = usePedido();
  const logos = useMemo(() => logosNuevosDelPedido(partidas), [partidas]);
  const mostrados = useRef(new Set<string>());
  const deEsta = logos
    .map((l, i) => ({ l, numero: i + 1, faltas: faltasDe(l.eleccion) }))
    .filter(({ l, faltas }) => {
      /* En cualquier grupo de piezas de la prenda, no sólo en el activo. */
      const lleva = partida.renglones.some((r) =>
        juegosDe(r).some((j) =>
          Object.values(j.elecciones).some(
            (x) => esLogoNuevo(x) && llaveDelLogoNuevo(x) === l.llave,
          ),
        ),
      );
      if (!lleva) return false;
      if (faltas.length > 0) mostrados.current.add(l.llave);
      return mostrados.current.has(l.llave);
    });
  if (deEsta.length === 0) return null;
  return (
    <section
      className="mt-3 rounded-xl border border-border bg-secondary p-3"
      data-testid="altas-por-capturar-en-la-prenda"
    >
      <h4 className="text-[13px] font-bold text-foreground">Datos del logotipo nuevo</h4>
      <p className="text-[12px] text-muted-foreground">
        Lo pide el NT para dar de alta el logotipo.
      </p>
      <ul className="mt-2 space-y-2">
        {deEsta.map(({ l, numero, faltas }) => (
          <DatosDelAltaEnElCierre
            key={l.llave}
            numero={numero}
            logo={{ ...l, partida }}
            faltas={faltas}
            tela="aviso"
          />
        ))}
      </ul>
    </section>
  );
}

/* ── LA SOLICITUD DE LOGOTIPO, PASO OBLIGATORIO ANTES DE LEVANTAR ─────────
 * (Diego, 2026-10-23). Como en el NT (`Spu_SolLogInsertaNvoLog`): el logo
 * nuevo se cierra con su propio botón y su resumen. Mientras no esté cerrada,
 * «Levantar el pedido» se bloquea (`solicitudesSinCerrar`, en Paso4Cerrar).
 * La captura del alta (descripción, tela) sigue siendo la de arriba; aquí
 * sólo el resumen y el botón. Lógica en `lib/solicitud-de-logotipo.ts`. */
export function SolicitudesDeLogotipo() {
  const { partidasDelArte: partidas, parcharLogotipo } = usePedido();
  const logos = useMemo(() => logosNuevosDelPedido(partidas), [partidas]);
  const [porReabrir, setPorReabrir] = useState<string | null>(null);
  if (logos.length === 0) return null;
  /* La solicitud se cierra para el LOGOTIPO: en todos sus usos y grupos. */
  const marcar = (llave: string, valor: string | undefined) =>
    parcharLogotipo(
      (x) => esLogoNuevo(x) && llaveDelLogoNuevo(x) === llave,
      () => ({ solicitudCerrada: valor }),
    );
  return (
    <section
      className="mt-4 rounded-xl border border-border bg-secondary p-3"
      data-testid="solicitudes-de-logotipo"
    >
      <h4 className="text-[13px] font-bold text-foreground">Solicitud de logotipo</h4>
      <p className="text-[12px] text-muted-foreground">
        Revisa y cierra la solicitud de cada logotipo nuevo antes de levantar el pedido.
      </p>
      <ul className="mt-2 space-y-2">
        {logos.map((l, i) => {
          const r = resumenDeSolicitud(partidas, l.llave);
          if (!r) return null;
          const estado = estadoDeSolicitud(partidas, l.llave);
          const faltas = faltasDe(l.eleccion);
          return (
            <li
              key={l.llave}
              className="rounded-lg border border-border bg-card p-2 text-[12px] text-foreground"
              data-testid="solicitud-de-logotipo"
              data-estado={estado}
            >
              <div className="flex gap-2">
                {r.imagen ? (
                  <img
                    src={r.imagen}
                    alt=""
                    className="size-14 shrink-0 rounded-lg border border-border bg-white object-contain p-0.5"
                  />
                ) : null}
                <dl className="grid min-w-0 flex-1 grid-cols-[auto_1fr] gap-x-2">
                  <dt className="font-bold">Logotipo {i + 1}</dt>
                  <dd>{l.eleccion.descripcion?.trim() || "Sin descripción"}</dd>
                  <dt className="text-muted-foreground">Medidas</dt>
                  <dd>{r.medida}</dd>
                  <dt className="text-muted-foreground">Posiciones</dt>
                  <dd>{r.posiciones.join("; ")}</dd>
                  <dt className="text-muted-foreground">Hilos</dt>
                  <dd>{r.hilos.length ? r.hilos.join(", ") : "Sin hilos elegidos"}</dd>
                  <dt className="text-muted-foreground">Observaciones</dt>
                  <dd>{r.observaciones || "Sin observaciones"}</dd>
                </dl>
              </div>
              {estado === "reabierta" && (
                <p role="alert" className="mt-1 font-bold text-destructive">
                  {AVISO_REABIERTA}
                </p>
              )}
              {faltas.length > 0 && estado !== "cerrada" && (
                <p className="mt-1 text-muted-foreground">
                  Antes de cerrarla: {faltas.map((f) => TEXTO_DE_LA_FALTA[f]).join(" y ")}.
                </p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {estado === "cerrada" ? (
                  porReabrir === l.llave ? (
                    <>
                      <span>¿Reabrir? Tendrás que cerrarla otra vez para levantar.</span>
                      <button
                        type="button"
                        className="tela-boton-hilo"
                        data-variante="suave"
                        onClick={() => {
                          marcar(l.llave, undefined);
                          setPorReabrir(null);
                        }}
                      >
                        Sí, reabrir
                      </button>
                      <button
                        type="button"
                        className="tela-boton-hilo"
                        data-variante="suave"
                        onClick={() => setPorReabrir(null)}
                      >
                        No
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="font-bold" data-testid="solicitud-cerrada">
                        Solicitud cerrada
                      </span>
                      <button
                        type="button"
                        className="tela-boton-hilo"
                        data-variante="suave"
                        onClick={() => setPorReabrir(l.llave)}
                      >
                        Reabrir
                      </button>
                    </>
                  )
                ) : (
                  <button
                    type="button"
                    className="tela-boton-hilo"
                    data-testid="cerrar-solicitud"
                    disabled={faltas.length > 0}
                    onClick={() => marcar(l.llave, huellaDeSolicitud(r))}
                  >
                    Cerrar solicitud de logotipo
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
