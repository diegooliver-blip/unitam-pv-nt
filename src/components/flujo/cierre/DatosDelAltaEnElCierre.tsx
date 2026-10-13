import { useMemo, useRef } from "react";
import type { Eleccion, Partida } from "@/lib/calculo";
import { usePedido } from "@/lib/pedido-erp";
import { tecnicaDelCompilador } from "@/components/erp/AjustarLogotipo";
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
  const { encabezado, partidas, setEleccion } = usePedido();
  const { partida, eleccion: e, llave } = logo;
  const src = e.logoNombre.startsWith("data:") ? e.logoNombre : "";
  const guardar = (parche: Partial<Eleccion>) => {
    for (const p of partidas)
      for (const r of p.renglones)
        for (const [clave, x] of Object.entries(r.elecciones))
          if (esLogoNuevo(x) && llaveDelLogoNuevo(x) === llave)
            setEleccion(p.id, r.sku, clave, parche, true);
  };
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
          <p className="font-bold">Logo {numero}</p>
          {faltas.length > 0 ? (
            faltas.map((f) => (
              <p key={f} data-testid="falta-del-alta">
                Logo {numero}: {TEXTO_DE_LA_FALTA[f]}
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
  const { partidas } = usePedido();
  const logos = useMemo(() => logosNuevosDelPedido(partidas), [partidas]);
  const mostrados = useRef(new Set<string>());
  const deEsta = logos
    .map((l, i) => ({ l, numero: i + 1, faltas: faltasDe(l.eleccion) }))
    .filter(({ l, faltas }) => {
      const lleva = partida.renglones.some((r) =>
        Object.values(r.elecciones).some((x) => esLogoNuevo(x) && llaveDelLogoNuevo(x) === l.llave),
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
