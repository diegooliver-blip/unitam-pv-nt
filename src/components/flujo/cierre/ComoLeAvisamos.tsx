import { AtSign, Check, Phone } from "lucide-react";
import { usePedido } from "@/lib/pedido-erp";
import { correoValido, formatoTelefono, soloDigitos, telefonoCompleto } from "@/lib/sat";
import { guardarContacto } from "@/lib/contacto-de-cliente";

/** Los tres dominios que de verdad se teclean en el mostrador. No es un
 * catálogo: es el atajo que evita doce letras en un teclado de vidrio. */
const DOMINIOS = ["@gmail.com", "@hotmail.com", "@outlook.com"] as const;

/* ¿CÓMO LE AVISAMOS? — opcional, en «Cobro y levantar» (limpieza del flujo,
 * 2026-10-15: salió del paso 1). Es el MISMO dato del encabezado
 * (`telefono`, `correo`): viaja igual al pedido. El teléfono se agrupa al
 * teclear y se palomea al décimo dígito; el correo se termina con un toque en
 * el dominio. Con cliente del ERP se recuerda por tablet. */
export function ComoLeAvisamos() {
  const { encabezado: e, setEncabezado } = usePedido();
  const recordar = e.registrado && e.cliente.trim().length > 1;
  const telDigitos = soloDigitos(e.telefono);
  const telOk = telefonoCompleto(e.telefono);
  const correoOk = e.correo.trim() !== "" && correoValido(e.correo);
  const fijarCorreo = (v: string) => {
    setEncabezado({ correo: v });
    if (recordar) guardarContacto(e.cliente, { correo: v });
  };

  return (
    <fieldset className="mt-3 flex flex-col gap-2" data-testid="como-le-avisamos">
      <legend className="mb-1 text-[13px] font-semibold text-[var(--tela-tinta)]">
        ¿Cómo le avisamos cuando esté listo?
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--tela-tinta)]">
            <Phone className="size-3.5 text-[var(--tela-texto-2)]" aria-hidden />
            WhatsApp
            {telOk ? (
              <span className="pop-in inline-flex items-center gap-0.5 text-xs font-bold text-[var(--tela-azure)]">
                <Check className="size-3" strokeWidth={3.5} aria-hidden />
                listo
              </span>
            ) : (
              <span className="text-xs text-[var(--tela-texto-2)] tabular-nums">
                {telDigitos.length}/10 · opcional
              </span>
            )}
          </span>
          <input
            inputMode="numeric"
            autoComplete="tel-national"
            value={formatoTelefono(e.telefono)}
            onChange={(ev) => {
              const d = soloDigitos(ev.target.value);
              setEncabezado({ telefono: d });
              if (recordar) guardarContacto(e.cliente, { telefono: d });
            }}
            placeholder="833 123 4567"
            className="tela-campo tela-campo--compacto tabular-nums"
          />
        </label>
        <label className="block">
          <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--tela-tinta)]">
            <AtSign className="size-3.5 text-[var(--tela-texto-2)]" aria-hidden />
            Correo
            {correoOk ? (
              <span className="pop-in inline-flex items-center gap-0.5 text-xs font-bold text-[var(--tela-azure)]">
                <Check className="size-3" strokeWidth={3.5} aria-hidden />
                listo
              </span>
            ) : (
              <span className="text-xs text-[var(--tela-texto-2)]">opcional</span>
            )}
          </span>
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            value={e.correo}
            onChange={(ev) => fijarCorreo(ev.target.value)}
            placeholder="opcional"
            className="tela-campo tela-campo--compacto"
          />
          {e.correo.length > 1 && !e.correo.includes("@") && (
            <span className="flex flex-wrap gap-1.5 pt-2">
              {DOMINIOS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => fijarCorreo(e.correo + d)}
                  className="tela-chip text-sm"
                >
                  {d}
                </button>
              ))}
            </span>
          )}
        </label>
      </div>
    </fieldset>
  );
}
