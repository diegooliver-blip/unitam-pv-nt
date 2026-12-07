import { useEffect, useMemo, useState } from "react";
import { Check, CopyCheck, Layers, Pencil, Search, TriangleAlert } from "lucide-react";
import type { Eleccion, Partida } from "@/lib/calculo";
import { agenteDeLaSesion } from "@/lib/erp/identidad";
import {
  contextoDe,
  estadoDeConfirmacion,
  huellaDeTelas,
  logosQuePidenTela,
  prendasDelLogo,
  telasQueNoValen,
  type Tela,
} from "@/lib/erp/confirmacion-de-telas";
import { usePedido } from "@/lib/pedido-erp";
import { tecnicaDelCompilador } from "@/lib/tecnica-del-compilador";
import { EstadoVacio } from "@/components/estados/EstadoVacio";
import { esLogoNuevo, llaveDelLogoNuevo, type LogoNuevoDelPedido } from "@/lib/erp/plan-json";
import {
  telasPermitidas,
  validarTelaDeMuestra,
  type TelaDeMuestra,
} from "@/lib/erp/telas-de-muestra";
import { nombreDeTelaDeMuestra, sugerirTelaDeMuestra } from "@/lib/erp/sugerir-tela-de-muestra";

/* TELAS DE MUESTRA, AL FINAL DEL RESUMEN (Diego, 2026-10-13: «resúmelo, ponle un
 * formato más bonito, un botón azul para confirmar la tela de cada una o usar la
 * misma para todas; y si se quiere otra, que se pueda»).
 *
 * Una tarjeta por logotipo nuevo que pide tela. La tela vive en
 * `arte.telaMuestra` de TODOS los usos del logotipo (misma llave del alta). La
 * sugerida NO viaja hasta que alguien la confirma: «Confirmar tela» la guarda.
 * Qué tela vale para qué tipo de bordado lo decide el contrato de
 * `src/lib/erp/telas-de-muestra.ts` (`validarTelaDeMuestra`, `telasPermitidas`);
 * esta pantalla sólo lo enseña. */

const mismaTela = (a: Tela | null | undefined, b: Tela | null | undefined) =>
  Boolean(a && b && a.cve_tipotela === b.cve_tipotela && a.art === b.art);

/** Guarda la tela en TODOS los usos de un logotipo nuevo (cada uso con su arte). */
function useGuardarTela() {
  const { partidasDelArte: partidas, setEleccion } = usePedido();
  return (llave: string, tela: Tela) => {
    for (const p of partidas)
      for (const r of p.renglones)
        for (const [clave, x] of Object.entries(r.elecciones))
          if (esLogoNuevo(x) && llaveDelLogoNuevo(x) === llave && x.arte)
            setEleccion(
              p.id,
              r.sku,
              clave,
              { arte: { ...x.arte, telaMuestra: { ...tela } } },
              true,
            );
  };
}

type Estado =
  | { tipo: "confirmada"; tela: TelaDeMuestra | null; elegida: Tela }
  | { tipo: "sugerida"; tela: TelaDeMuestra; motivo: string }
  | { tipo: "falta" }
  | { tipo: "no-vale"; elegida: Tela; motivo: string };

function estadoDe(e: Eleccion, idTipoLogo: number, partida: Partida): Estado {
  const ctx = contextoDe(partida, e);
  const elegida = e.arte?.telaMuestra ?? null;
  const permitidas = telasPermitidas(idTipoLogo, ctx);
  if (elegida) {
    const v = validarTelaDeMuestra(idTipoLogo, elegida, ctx);
    if (!v.ok) return { tipo: "no-vale", elegida, motivo: v.motivo };
    return {
      tipo: "confirmada",
      elegida,
      tela:
        permitidas.find((t) => t.clave === elegida.cve_tipotela && t.art === elegida.art) ?? null,
    };
  }
  const s = sugerirTelaDeMuestra(
    idTipoLogo,
    { sku: partida.modelo, color: partida.color },
    ctx.hilos,
  );
  if (
    s &&
    validarTelaDeMuestra(idTipoLogo, { cve_tipotela: s.tela.clave, art: s.tela.art }, ctx).ok
  )
    return { tipo: "sugerida", tela: s.tela, motivo: s.motivo };
  /* SIEMPRE HAY UNA ELEGIDA (Diego, 2026-10-28): sin sugerida válida, la
   * primera tela permitida para esa técnica y prenda. Sólo si el contrato no
   * permite ninguna se dice que falta. */
  const primera = permitidas[0];
  if (primera)
    return { tipo: "sugerida", tela: primera, motivo: "Primera tela permitida para esta técnica." };
  return { tipo: "falta" };
}

/** La tela que la tarjeta propone llevar a las demás (elegida o sugerida). */
const telaDeLaTarjeta = (s: Estado): Tela | null =>
  s.tipo === "confirmada"
    ? s.elegida
    : s.tipo === "sugerida"
      ? { cve_tipotela: s.tela.clave, art: s.tela.art }
      : null;

/** UNA tarjeta: la tela de un logotipo nuevo. La usa la sección del resumen y
 *  la hoja de «Simular envío» (lo que falta capturar). */
export function TarjetaDeTela({
  logo,
  numero,
  alUsarEnTodas,
  resultadoEnTodas,
  enLista = false,
}: {
  logo: LogoNuevoDelPedido;
  numero: number;
  alUsarEnTodas?: ((tela: Tela) => void) | undefined;
  resultadoEnTodas?: string | null | undefined;
  /** En «Telas de muestra» (2026-10-14): renglón de sólo lectura, sin botón
   *  propio de confirmar; el único es «CONFIRMAR TELA DE MUESTRA» abajo. */
  enLista?: boolean;
}) {
  const { partidasDelArte: partidas } = usePedido();
  const guardar = useGuardarTela();
  const [cambiando, setCambiando] = useState(false);
  const [busca, setBusca] = useState("");
  const { eleccion: e, llave } = logo;
  const idTipoLogo = tecnicaDelCompilador(e.tipo);
  const donde = prendasDelLogo(partidas, llave);
  const base = donde[0] ?? logo.partida;
  const estado = estadoDe(e, idTipoLogo, base);
  const permitidas = useMemo(
    () => telasPermitidas(idTipoLogo, contextoDe(base, e)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idTipoLogo, base.modelo, e.mapaHilos],
  );
  const filtradas = useMemo(() => {
    const q = busca.trim().toUpperCase();
    const l = q
      ? permitidas.filter((t) =>
          `${nombreDeTelaDeMuestra(t)} ${t.descripcion} ${t.clave} ${t.art}`
            .toUpperCase()
            .includes(q),
        )
      : permitidas;
    return l.slice(0, 80);
  }, [busca, permitidas]);
  const src = e.logoNombre.startsWith("data:") ? e.logoNombre : "";
  const propuesta = telaDeLaTarjeta(estado);
  const nombre =
    estado.tipo === "sugerida"
      ? nombreDeTelaDeMuestra(estado.tela)
      : estado.tipo === "confirmada" && estado.tela
        ? nombreDeTelaDeMuestra(estado.tela)
        : null;
  const articulo =
    estado.tipo === "sugerida"
      ? estado.tela.art
      : estado.tipo === "confirmada" || estado.tipo === "no-vale"
        ? estado.elegida.art
        : null;

  return (
    <li
      className="tela-tarjeta rounded-xl border border-border bg-card p-3"
      data-testid="tela-de-muestra-tarjeta"
      data-estado={estado.tipo}
      data-logo={numero}
    >
      <div className="flex items-start gap-3">
        {src ? (
          <img
            src={src}
            alt=""
            className="size-12 shrink-0 rounded-lg border border-border bg-white object-contain p-0.5"
          />
        ) : (
          <span className="grid size-12 shrink-0 place-items-center rounded-lg border border-border bg-secondary">
            <Layers className="size-5 text-muted-foreground" aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-bold text-foreground">
            Logotipo {numero}
            {e.descripcion?.trim() ? (
              <span className="font-normal text-muted-foreground"> · {e.descripcion.trim()}</span>
            ) : null}
          </p>
          <p className="truncate text-[12px] text-muted-foreground">
            Va en {donde.map((p) => p.modelo).join(", ") || base.modelo}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[13px] font-semibold text-foreground">
              {nombre ?? (estado.tipo === "no-vale" ? estado.elegida.cve_tipotela : "Sin tela")}
            </span>
            {articulo && (
              <span className="font-mono text-[11px] text-muted-foreground">{articulo}</span>
            )}
            <EstadoChip estado={estado} enLista={enLista} />
          </div>
          {estado.tipo === "no-vale" && (
            <p className="mt-1 text-[12px] text-destructive" role="alert">
              {estado.motivo}
            </p>
          )}
          {resultadoEnTodas && (
            <p className="mt-1 text-[12px] text-muted-foreground" role="status">
              {resultadoEnTodas}
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {!enLista && estado.tipo === "sugerida" && (
          <button
            type="button"
            data-testid="confirmar-tela"
            onClick={() =>
              guardar(llave, { cve_tipotela: estado.tela.clave, art: estado.tela.art })
            }
            className="touch press inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-azure px-4 text-[13px] font-bold text-white shadow-sm hover:brightness-110"
          >
            <Check className="size-4" aria-hidden />
            Confirmar tela
          </button>
        )}
        {!enLista && alUsarEnTodas && propuesta && (
          <button
            type="button"
            data-testid="usar-tela-en-todas"
            onClick={() => alUsarEnTodas(propuesta)}
            className="touch press inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-azure px-3 text-[13px] font-semibold text-azure hover:bg-azure-soft"
          >
            <CopyCheck className="size-4" aria-hidden />
            Usar esta tela para todas
          </button>
        )}
        <button
          type="button"
          data-testid="cambiar-tela"
          aria-expanded={cambiando}
          onClick={() => setCambiando((v) => !v)}
          className="touch press inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-[13px] font-semibold text-foreground hover:bg-secondary"
        >
          <Pencil className="size-4" aria-hidden />
          {estado.tipo === "falta" ? "Elegir tela" : "Cambiar tela"}
        </button>
      </div>

      {cambiando && (
        <div
          className="mt-3 rounded-xl border border-border bg-secondary p-2"
          data-testid="selector-de-tela"
        >
          <label className="relative block">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              data-testid="buscar-tela-de-muestra"
              value={busca}
              onChange={(ev) => setBusca(ev.target.value)}
              placeholder={`Buscar entre ${permitidas.length} telas: gabardina, oxford, artículo…`}
              aria-label="Buscar tela de muestra"
              className="min-h-11 w-full rounded-xl border border-border bg-card pr-3 pl-9 text-[13px] text-foreground"
            />
          </label>
          {filtradas.length === 0 ? (
            <EstadoVacio
              compacto
              titulo="Ninguna tela con eso"
              detalle="Prueba con otra palabra o con el artículo de la prenda."
            />
          ) : (
            <ul
              className="mt-2 max-h-72 space-y-1 overflow-y-auto"
              role="listbox"
              aria-label="Telas de muestra"
            >
              {filtradas.map((t) => {
                const activa = mismaTela(propuesta, { cve_tipotela: t.clave, art: t.art });
                return (
                  <li key={`${t.clave}|${t.art}`}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={activa}
                      data-testid="opcion-de-tela"
                      onClick={() => {
                        guardar(llave, { cve_tipotela: t.clave, art: t.art });
                        setCambiando(false);
                        setBusca("");
                      }}
                      className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-[13px] ${
                        activa
                          ? "bg-azure-soft font-semibold text-foreground ring-1 ring-azure"
                          : "bg-card text-foreground hover:bg-azure-soft"
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">
                          {nombreDeTelaDeMuestra(t)}
                        </span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {t.descripcion}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {t.art}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

function EstadoChip({ estado, enLista = false }: { estado: Estado; enLista?: boolean }) {
  const base = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold";
  /* En la lista la tela guardada sólo dice que está elegida: confirmar es del
   * botón único de abajo. */
  if (enLista && (estado.tipo === "confirmada" || estado.tipo === "sugerida"))
    return (
      <span className={`${base} bg-azure-soft text-azure`} data-testid="tela-lista">
        <Check className="size-3" aria-hidden />
        {estado.tipo === "sugerida" ? "Sugerida" : "Elegida"}
      </span>
    );
  if (estado.tipo === "confirmada")
    return (
      <span className={`${base} bg-success/15 text-success`} data-testid="tela-confirmada">
        <Check className="size-3" aria-hidden />
        Confirmada
      </span>
    );
  if (estado.tipo === "sugerida")
    return (
      <span
        className={`${base} bg-azure-soft text-azure`}
        data-testid="tela-sugerida"
        title={estado.motivo}
      >
        Sugerida · por confirmar
      </span>
    );
  if (estado.tipo === "no-vale")
    return (
      <span className={`${base} bg-destructive/10 text-destructive`}>
        <TriangleAlert className="size-3" aria-hidden />
        No vale
      </span>
    );
  return <span className={`${base} bg-warning/20 text-warning-foreground`}>Falta elegir</span>;
}

/** LA SECCIÓN DEL RESUMEN: todas las telas de muestra del pedido, en una lista
 *  de sólo lectura, y UN botón «CONFIRMAR TELA DE MUESTRA» (Diego, 2026-10-14). */
export function TelasDeMuestra() {
  const { partidasDelArte: partidas, encabezado, setEncabezado } = usePedido();
  const guardar = useGuardarTela();
  const logos = useMemo(() => logosQuePidenTela(partidas), [partidas]);

  const estado = estadoDeConfirmacion(partidas, encabezado.confirmacionTelas);
  /* Lo que el botón guardaría: la tela elegida o, si no hay, la sugerida válida. */
  const propuestas: Record<string, Tela> = {};
  const sinTela: number[] = [];
  for (const { l, numero } of logos) {
    const base = prendasDelLogo(partidas, l.llave)[0] ?? l.partida;
    const s = estadoDe(l.eleccion, tecnicaDelCompilador(l.eleccion.tipo), base);
    const t = telaDeLaTarjeta(s);
    if (s.tipo === "sugerida" && t) propuestas[l.llave] = t;
    if (!t || s.tipo === "no-vale") sinTela.push(numero);
  }
  /* Las guardadas que no valen y que el botón no va a sustituir. */
  const conPropuesta = new Set(
    logos.filter(({ l }) => propuestas[l.llave]).map(({ numero }) => numero),
  );
  const faltan = [
    ...new Set([
      ...sinTela,
      ...telasQueNoValen(partidas)
        .map((f) => f.numero)
        .filter((n) => !conPropuesta.has(n)),
    ]),
  ].sort((x, y) => x - y);
  const puede = faltan.length === 0;

  /* SIN RESTRICCIÓN (Diego, 2026-10-28: «por default ya selecciona siempre
   * una tela… muéstralo escondido»). La tela propuesta se guarda y se confirma
   * sola; quien quiera otra abre la sección y la cambia, y se vuelve a
   * confirmar sola. Sólo una tela que no vale sigue frenando. */
  const pendiente = estado.tipo === "por-confirmar" && puede;
  useEffect(() => {
    if (!pendiente) return;
    for (const [llave, t] of Object.entries(propuestas)) guardar(llave, t);
    setEncabezado({
      confirmacionTelas: {
        quien: agenteDeLaSesion(),
        en: new Date().toISOString(),
        huella: huellaDeTelas(partidas, propuestas),
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendiente, partidas]);

  if (logos.length === 0) return null;

  const cuando =
    estado.tipo === "confirmada"
      ? new Date(estado.en).toLocaleString("es-MX", {
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;

  return (
    <section
      id="telas-de-muestra"
      className="mt-4"
      data-testid="telas-de-muestra"
      data-confirmacion={estado.tipo}
    >
      <details className="surface rounded-2xl px-5 py-3">
        <summary
          id="titulo-telas-de-muestra"
          className="cursor-pointer text-[13px] font-semibold text-foreground"
        >
          Telas de muestra
          <span className="font-normal text-muted-foreground">
            {" "}
            · {logos.length} {logos.length === 1 ? "logotipo" : "logotipos"} ·{" "}
            {estado.tipo === "confirmada"
              ? `elegida${logos.length === 1 ? "" : "s"}`
              : "eligiendo…"}
            {cuando ? ` · ${cuando}` : ""}
          </span>
        </summary>
        <p className="mt-2 text-[12px] text-muted-foreground">
          Sobre esta tela se borda la muestra de cada logotipo nuevo. Ya va elegida; para usar otra,
          toca «Cambiar tela».
        </p>
        <ul className="mt-3 space-y-2">
          {logos.map(({ l, numero }) => (
            <TarjetaDeTela key={l.llave} logo={l} numero={numero} enLista />
          ))}
        </ul>
      </details>
      {!puede && (
        <p className="mt-2 text-[12px] text-destructive" role="alert" data-testid="telas-faltan">
          Falta una tela válida en {faltan.map((n) => `logotipo ${n}`).join(", ")}: abre «Telas de
          muestra» y elígela con «Cambiar tela».
        </p>
      )}
    </section>
  );
}
