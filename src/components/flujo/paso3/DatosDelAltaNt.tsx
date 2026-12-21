import { useEffect, useMemo } from "react";
import { BuscadorDeLista } from "@/components/BuscadorDeLista";
import type { Eleccion } from "@/lib/calculo";
import { telasDelTipo } from "@/lib/erp/telas-de-muestra";
import {
  camposDeTela,
  descripcionSugerida,
  LARGO_DESCRIPCION_LOGO,
  llaveDeTela,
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
  const valor = elegida
    ? `${elegida.cve_tipotela}|${elegida.art}`
    : sugerencia
      ? `${sugerencia.tela.clave}|${sugerencia.tela.art}`
      : "";
  /* La elegida (o la sugerida) va primero; las demás, en el orden del ERP. */
  const actual = useMemo(() => telas.find((t) => llaveDeTela(t) === valor) ?? null, [telas, valor]);
  const opciones = useMemo(
    () => (actual ? [actual, ...telas.filter((t) => t !== actual)] : telas),
    [actual, telas],
  );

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
          <div className="mt-1 flex gap-2">
            <p
              data-testid="tela-de-muestra"
              data-valor={valor}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-card px-3 text-[13px] text-foreground"
            >
              {actual ? (
                <>
                  <span className="min-w-0 flex-1 truncate font-semibold">
                    {nombreDeTelaDeMuestra(actual)}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                    {actual.art}
                  </span>
                </>
              ) : (
                <span className="text-muted-foreground">Elige la tela de muestra</span>
              )}
            </p>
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
          {/* El buscador único (2026-12-21) sustituye al campo + lista nativa:
           * el campo queda a la vista y la lista se filtra al escribir. */}
          <BuscadorDeLista
            className="mt-1"
            claseDeLista="max-h-52"
            items={opciones}
            campos={camposDeTela}
            llave={llaveDeTela}
            elegida={elegida ? valor : null}
            onElegir={(t) => elegir(llaveDeTela(t))}
            etiqueta="Buscar tela de muestra"
            placeholder={`Buscar entre ${telas.length} telas`}
            testids={{ campo: "buscar-tela-de-muestra", opcion: "opcion-de-tela" }}
          />
        </div>
      )}
    </div>
  );
}
