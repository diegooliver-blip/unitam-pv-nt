import { useEffect, useMemo, useState } from "react";
import type { Eleccion } from "@/lib/calculo";
import { telasDelTipo } from "@/lib/erp/telas-de-muestra";
import {
  descripcionSugerida,
  LARGO_DESCRIPCION_LOGO,
  nombreDeTelaDeMuestra,
  sugerirTelaDeMuestra,
} from "@/lib/erp/sugerir-tela-de-muestra";

/* LO QUE EL NT PIDE DE UN LOGOTIPO NUEVO (Diego, 2026-10-08): su descripción
 * (pvcatlogotipos.descripcion varchar(60)) y la tela de muestra (par
 * Cve_tela + art de Spu_SolLogObtineTelaMuestra). Son campos dentro del paso
 * del logo: no agregan ni quitan ninguno de los 6 toques.
 *  · Descripción: se prellena con el nombre del cliente en mayúsculas, como
 *    las guarda el ERP, y se guarda en `Eleccion.descripcion` (lo que ya leen
 *    el cierre y el plan). Se puede editar.
 *  · Tela: la sugerencia (`sugerirTelaDeMuestra`) se marca «sugerida —
 *    confirma» y NO viaja hasta que alguien la confirma o elige otra; lo
 *    elegido queda en `arte.telaMuestra`. */
export function DatosDelAltaNt({
  eleccion,
  tipoLogo,
  prenda,
  nombreSugerido,
  onCambio,
  conTela = true,
}: {
  eleccion: Eleccion;
  tipoLogo: number;
  prenda: { sku: string; color?: string };
  nombreSugerido: string;
  onCambio: (parche: Partial<Eleccion>) => void;
  /** En el cierre la tela se elige al final, en «Telas de muestra»
   *  (`TelasDeMuestra.tsx`, 2026-10-13): aquí sólo la descripción. */
  conTela?: boolean;
}) {
  const sugeridaDesc = descripcionSugerida(nombreSugerido);
  useEffect(() => {
    if (eleccion.descripcion === undefined && sugeridaDesc) onCambio({ descripcion: sugeridaDesc });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eleccion.descripcion, sugeridaDesc]);

  const telas = useMemo(() => telasDelTipo(tipoLogo), [tipoLogo]);
  const sugerencia = useMemo(
    () => sugerirTelaDeMuestra(tipoLogo, prenda),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tipoLogo, prenda.sku, prenda.color],
  );
  const elegida = eleccion.arte?.telaMuestra ?? null;
  const [busca, setBusca] = useState("");
  const valor = elegida
    ? `${elegida.cve_tipotela}|${elegida.art}`
    : sugerencia
      ? `${sugerencia.tela.clave}|${sugerencia.tela.art}`
      : "";
  const filtradas = useMemo(() => {
    const q = busca.trim().toUpperCase();
    const l = q
      ? telas.filter((t) =>
          `${nombreDeTelaDeMuestra(t)} ${t.descripcion} ${t.clave} ${t.art}`
            .toUpperCase()
            .includes(q),
        )
      : telas;
    return l.slice(0, 200);
  }, [busca, telas]);
  const opciones = useMemo(() => {
    const extra = telas.find((t) => `${t.clave}|${t.art}` === valor);
    return extra && !filtradas.includes(extra) ? [extra, ...filtradas] : filtradas;
  }, [filtradas, telas, valor]);

  const elegir = (v: string) => {
    if (!eleccion.arte || !v) return;
    const [cve_tipotela, art] = v.split("|") as [string, string];
    onCambio({ arte: { ...eleccion.arte, telaMuestra: { cve_tipotela, art } } });
  };
  const porConfirmar = !elegida && Boolean(sugerencia);

  return (
    <div className="mt-2 w-full space-y-2" data-testid="datos-del-alta-nt">
      <label className="block text-[12px] font-bold text-foreground">
        Descripción del logotipo
        <input
          data-testid="descripcion-del-logotipo"
          value={eleccion.descripcion ?? ""}
          maxLength={LARGO_DESCRIPCION_LOGO}
          placeholder="Escríbela como la quiere el cliente"
          onChange={(ev) => onCambio({ descripcion: ev.target.value.toUpperCase() })}
          className="mt-1 min-h-11 w-full rounded-xl border border-border bg-card px-3 text-[13px] font-normal text-foreground"
        />
      </label>
      {!conTela ? (
        <p className="text-[12px] text-muted-foreground" data-testid="tela-al-final">
          La tela de muestra se elige al final, en{" "}
          <a
            href="#telas-de-muestra"
            className="font-semibold text-azure underline-offset-2 hover:underline"
          >
            Telas de muestra
          </a>
          .
        </p>
      ) : (
        <div>
          <p className="text-[12px] font-bold text-foreground">
            Tela de muestra{" "}
            {porConfirmar && (
              <span className="font-normal text-muted-foreground" data-testid="tela-sugerida">
                · sugerida — confirma ({sugerencia!.motivo})
              </span>
            )}
            {!elegida && !sugerencia && (
              <span className="font-normal text-muted-foreground">· elige una</span>
            )}
          </p>
          <input
            data-testid="buscar-tela-de-muestra"
            value={busca}
            onChange={(ev) => setBusca(ev.target.value)}
            placeholder={`Buscar entre ${telas.length} telas`}
            className="mt-1 min-h-11 w-full rounded-xl border border-border bg-card px-3 text-[13px] text-foreground"
          />
          <div className="mt-1 flex gap-2">
            <select
              data-testid="tela-de-muestra"
              value={valor}
              onChange={(ev) => elegir(ev.target.value)}
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-card px-2 text-[13px] text-foreground"
            >
              {!valor && <option value="">Elige la tela de muestra</option>}
              {opciones.map((t) => (
                <option key={`${t.clave}|${t.art}`} value={`${t.clave}|${t.art}`}>
                  {nombreDeTelaDeMuestra(t)} · {t.descripcion} ({t.art})
                </option>
              ))}
            </select>
            {porConfirmar && (
              <button
                type="button"
                data-testid="confirmar-tela"
                onClick={() => elegir(valor)}
                className="touch press min-h-11 rounded-xl border border-border bg-card px-3 text-[13px] font-bold text-foreground"
              >
                Confirmar
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
