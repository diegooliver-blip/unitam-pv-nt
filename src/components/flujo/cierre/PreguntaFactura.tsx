import { ReceiptText, Store } from "lucide-react";
import { usePedido } from "@/lib/pedido-erp";
import {
  RFC_MOSTRADOR,
  USO_CFDI_DEFAULT,
  USOS_CFDI,
  esMostrador,
  etiqueta,
  facturaDe,
  nombrePersona,
  personaDeRfc,
  regimenesPara,
  rfcValido,
} from "@/lib/sat";

/* ¿VA A FACTURAR? SE PREGUNTA EN «¿CUÁNTO DEJA HOY?» (Diego, 2026-10-25).
 *
 * REPORTADO: con un cliente registrado el cierre decía «Para facturar, el
 * cliente necesita Régimen Fiscal capturado» y no dejaba levantar, «y en ningún
 * momento me preguntó si iba a facturar». El RFC que trae del ERP se leía como
 * un «sí». Ahora se pregunta aquí: «No» levanta sin más; «Sí» pide sólo lo que
 * falta —RFC si no tiene uno válido, régimen y uso de CFDI—. Al cliente nuevo
 * ya se le preguntó en su alta: aquí aparece contestado y se puede cambiar. */
export function PreguntaFactura() {
  const { encabezado: e, setEncabezado } = usePedido();
  const factura = facturaDe(e);
  const rfcOk = rfcValido(e.rfc) && !esMostrador(e.rfc);
  const regimenes = regimenesPara(rfcOk ? e.rfc : "");

  function responder(quiere: boolean) {
    if (!quiere) {
      /* Un registrado conserva su RFC del ERP; sólo queda dicho que no factura. */
      setEncabezado({ factura: false });
      return;
    }
    /* El ERP puede traer sólo la clave («601»): se lee como su etiqueta. El
     * 616 que pone «venta de mostrador» no es el de su constancia: se pide. */
    const delErp = regimenes.find(
      (r) => etiqueta(r) === e.regimenFiscal || r.clave === e.regimenFiscal.trim().slice(0, 3),
    );
    setEncabezado({
      factura: true,
      ...(e.usoCfdi && !/^S01/.test(e.usoCfdi) ? {} : { usoCfdi: USO_CFDI_DEFAULT }),
      regimenFiscal: delErp && delErp.clave !== "616" ? etiqueta(delErp) : "",
      ...(esMostrador(e.rfc) ? { rfc: "" } : {}),
    });
  }

  function cambiarRfc(v: string) {
    const rfc = v.toUpperCase().replace(/\s/g, "").slice(0, 13);
    const sigue = regimenesPara(rfc).some((r) => etiqueta(r) === e.regimenFiscal);
    setEncabezado({
      rfc,
      tipoPersona: nombrePersona(personaDeRfc(rfc)),
      ...(sigue ? {} : { regimenFiscal: "" }),
    });
  }

  const chip = (activo: boolean) =>
    `touch press inline-flex items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-bold ${
      activo
        ? "border-primary bg-brand-50 text-primary"
        : "border-border bg-card text-muted-foreground"
    }`;

  return (
    <div className="mt-2 rounded-xl bg-muted/40 px-3 py-2" data-testid="pregunta-factura">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <p className="text-[13px] font-semibold text-primary">¿Va a facturar?</p>
        <div role="group" aria-label="¿Va a facturar?" className="flex flex-wrap gap-1.5">
          <button
            type="button"
            data-testid="factura-no"
            aria-pressed={factura === false}
            onClick={() => responder(false)}
            className={chip(factura === false)}
          >
            <Store className="size-3.5" aria-hidden />
            No, sin factura
          </button>
          <button
            type="button"
            data-testid="factura-si"
            aria-pressed={factura === true}
            onClick={() => responder(true)}
            className={chip(factura === true)}
          >
            <ReceiptText className="size-3.5" aria-hidden />
            Sí, con factura
          </button>
        </div>
      </div>

      {factura === true && (
        <div className="mt-2 grid gap-2 sm:grid-cols-3" data-testid="datos-para-factura">
          <label className="grid gap-0.5 text-[11px] font-semibold text-muted-foreground">
            RFC
            <input
              type="text"
              autoComplete="off"
              aria-label="RFC para la factura"
              placeholder={RFC_MOSTRADOR}
              value={e.rfc}
              onChange={(ev) => cambiarRfc(ev.target.value)}
              className="tela-campo h-10 font-mono text-sm tracking-wide uppercase"
            />
            {!rfcOk && (
              <span className="font-normal text-foreground">
                12 caracteres para empresa, 13 para persona.
              </span>
            )}
          </label>
          <label className="grid gap-0.5 text-[11px] font-semibold text-muted-foreground">
            Régimen fiscal
            <select
              aria-label="Régimen fiscal"
              data-testid="factura-regimen"
              value={e.regimenFiscal}
              onChange={(ev) => setEncabezado({ regimenFiscal: ev.target.value })}
              className="tela-campo h-10 text-sm"
            >
              <option value="">Elige el de su constancia…</option>
              {regimenes.map((r) => (
                <option key={r.clave} value={etiqueta(r)}>
                  {etiqueta(r)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-0.5 text-[11px] font-semibold text-muted-foreground">
            Uso de CFDI
            <select
              aria-label="Uso de CFDI"
              value={e.usoCfdi || USO_CFDI_DEFAULT}
              onChange={(ev) => setEncabezado({ usoCfdi: ev.target.value })}
              className="tela-campo h-10 text-sm"
            >
              {USOS_CFDI.map((u) => (
                <option key={u.clave} value={etiqueta(u)}>
                  {etiqueta(u)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}
