import { copiarAlPortapapeles } from "@/lib/copiar-al-portapapeles";
import { useEffect, useState } from "react";
import { Copy, Phone, RefreshCw, X, Zap } from "lucide-react";

import { usePedido } from "@/lib/pedido-erp";
import {
  textoDelTraspaso,
  type EntregaEnVivo,
  type TiendaConExistencia,
} from "@/lib/entrega/en-vivo";
import { fechaEnPalabras } from "@/lib/entrega/temporada";
import { useEntregaEnVivo } from "@/lib/entrega/useEntregaEnVivo";

/* «REVISAR ENTREGA» (v44 · P8B). Diego, 30-nov-2026: «vincular un botón en
 * nuestra plataforma para que se haga la revisión en vivo y que me diga en
 * cuánto tiempo, tomando en cuenta la temporada, y si no hay disponibilidad,
 * que me diga las tiendas que la tienen para llamar y solicitar un traspaso».
 *
 * La fecha sale del servicio único (`src/server/entrega/`): la misma que el
 * comprobante y `fechaent`. Aquí no se calcula nada. Los datos del traspaso
 * que se copian llevan artículo, color, talla y cantidad: NUNCA del cliente. */

const AVISO_CORTE_MIN = 30;

function minutosHasta(iso: string, ahora: number) {
  return Math.max(0, Math.round((new Date(iso).getTime() - ahora) / 60_000));
}

export function RevisarEntrega() {
  const { partidas } = usePedido();
  const [abierto, setAbierto] = useState(false);
  const r = useEntregaEnVivo(partidas, undefined);
  if (!r.hayPrendas) return null;
  const abrir = () => {
    setAbierto(true);
    r.revisar();
  };
  return (
    <>
      <button
        type="button"
        data-testid="revisar-entrega"
        onClick={abrir}
        aria-expanded={abierto}
        className="tela-boton-hilo"
        data-variante="suave"
      >
        <Zap className="size-4" aria-hidden="true" />
        Revisar entrega
      </button>
      {abierto && (
        <PanelDeEntrega
          r={r.respuesta}
          cargando={r.cargando}
          error={r.error}
          capturada={r.capturada}
          onCerrar={() => setAbierto(false)}
          onRevisar={r.revisar}
          onCapturar={r.capturarRayito}
        />
      )}
    </>
  );
}

function PanelDeEntrega({
  r,
  cargando,
  error,
  capturada,
  onCerrar,
  onRevisar,
  onCapturar,
}: {
  r: EntregaEnVivo | null;
  cargando: boolean;
  error: string | null;
  capturada: string | null;
  onCerrar: () => void;
  onRevisar: () => void;
  onCapturar: (fecha: string | null) => void;
}) {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setAhora(Date.now()), 15_000);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    const alTeclear = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [onCerrar]);

  const corteEnMin =
    r && r.modalidad === "super-fast" && !r.corte.paso ? minutosHasta(r.vigenteHasta, ahora) : null;

  return (
    <section
      data-testid="panel-entrega"
      data-estado={r?.estado ?? (cargando ? "cargando" : "sin-respuesta")}
      aria-label="Revisión de entrega"
      className="w-full basis-full rounded-lg border border-border bg-card p-4 text-sm text-foreground"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold text-muted-foreground">
          {r ? (r.modalidad === "super-fast" ? "Entrega Super Fast" : "Entrega normal") : "Entrega"}
          {r && ` · revisado a las ${r.revisadoA}`}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onRevisar}
            disabled={cargando}
            className="tela-boton-hilo"
            data-variante="suave"
            data-testid="panel-entrega-revisar"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            {cargando ? "Revisando…" : "Revisar de nuevo"}
          </button>
          <button
            type="button"
            onClick={onCerrar}
            className="tela-boton-hilo"
            data-variante="suave"
            aria-label="Cerrar la revisión de entrega"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {error && (
        <p role="status" className="mt-2 text-destructive">
          {error}
        </p>
      )}
      {!r && cargando && <p className="mt-2 text-muted-foreground">Revisando con el ERP…</p>}

      {r && (
        <>
          {r.fechaFinal ? (
            <p
              data-testid="panel-entrega-fecha"
              className="mt-2 font-display text-3xl font-black tracking-tight text-foreground"
            >
              {r.fechaMinima ? "Desde el " : ""}
              {fechaEnPalabras(r.fechaFinal)}
            </p>
          ) : (
            <p
              data-testid="panel-entrega-por-confirmar"
              className="mt-2 text-2xl font-black text-foreground"
            >
              Fecha por confirmar
            </p>
          )}
          {r.estado === "capturada-a-mano" && (
            <p className="font-semibold text-foreground">
              Capturada a mano desde el rayito del NT.
            </p>
          )}

          {r.fechaBase && (
            <ul
              data-testid="panel-entrega-desglose"
              className="mt-2 space-y-0.5 text-muted-foreground"
            >
              <li>
                {r.procedimiento} Base: {fechaEnPalabras(r.fechaBase)}.
              </li>
              {r.ajustes.map((a) => (
                <li key={a.id} className="font-semibold text-foreground">
                  {a.texto} ({a.porque})
                </li>
              ))}
            </ul>
          )}

          {r.porConfirmar && (
            <p role="status" className="cierre-tela__aviso mt-2">
              {r.porConfirmar}
            </p>
          )}
          {(r.estado === "por-confirmar" || r.estado === "capturada-a-mano") && (
            <CapturaDelRayito capturada={capturada} onCapturar={onCapturar} />
          )}

          {r.modalidad === "super-fast" && (
            <p data-testid="panel-entrega-corte" className="mt-2 text-muted-foreground">
              {r.corte.paso
                ? `Ya pasó el corte de las ${r.corte.hora}: lo de hoy ya no entra.`
                : corteEnMin !== null && corteEnMin < AVISO_CORTE_MIN
                  ? `Faltan ${corteEnMin} min para el corte de las ${r.corte.hora}.`
                  : `Vale hasta el corte de las ${r.corte.hora}.`}
            </p>
          )}

          {r.avisos.map((a) => (
            <p key={a} className="mt-1 text-muted-foreground">
              {a}
            </p>
          ))}

          <Existencia r={r} />
        </>
      )}
    </section>
  );
}

function CapturaDelRayito({
  capturada,
  onCapturar,
}: {
  capturada: string | null;
  onCapturar: (fecha: string | null) => void;
}) {
  const [valor, setValor] = useState(capturada ?? "");
  return (
    <form
      className="mt-2 flex flex-wrap items-end gap-2"
      onSubmit={(ev) => {
        ev.preventDefault();
        onCapturar(/^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor : null);
      }}
    >
      <label className="flex flex-col text-muted-foreground">
        Fecha que da el rayito del NT
        <input
          type="date"
          value={valor}
          onChange={(ev) => setValor(ev.target.value)}
          data-testid="panel-entrega-rayito"
          className="rounded-md border border-border bg-background px-2 py-1 text-foreground"
        />
      </label>
      <button type="submit" className="tela-boton-hilo" disabled={!valor}>
        Sumar temporada
      </button>
    </form>
  );
}

function Existencia({ r }: { r: EntregaEnVivo }) {
  const ex = r.existencia;
  if (ex.estado === "sin-dato")
    return <p className="mt-3 text-muted-foreground">Existencia sin revisar: {ex.motivo}.</p>;
  if (ex.estado === "hay-aqui")
    return (
      <p
        data-testid="panel-entrega-existencia"
        data-existencia="hay-aqui"
        className="mt-3 font-semibold"
      >
        Hay en esta sucursal ({ex.sucursal}).
      </p>
    );
  const falta = ex.faltantes
    .map((f) => `${f.descripcion || f.sku13} talla ${f.talla}: faltan ${f.faltan}`)
    .join(" · ");
  if (ex.estado === "ninguna")
    return (
      <div data-testid="panel-entrega-existencia" data-existencia="ninguna" className="mt-3">
        <p className="font-semibold">Ninguna tienda la tiene. {falta}.</p>
        <p className="text-muted-foreground">
          Ofrece otra talla o color, déjalo como cotización, o pide a Almacén la fecha de producción
          antes de prometer.
        </p>
      </div>
    );
  return (
    <div data-testid="panel-entrega-existencia" data-existencia="falta-aqui" className="mt-3">
      <p className="font-semibold">
        No hay aquí: {ex.tiendas.length}{" "}
        {ex.tiendas.length === 1 ? "tienda la tiene" : "tiendas la tienen"}.
      </p>
      <p className="text-muted-foreground">{falta}.</p>
      <ul className="mt-2 space-y-2">
        {ex.tiendas.map((t) => (
          <Tienda key={t.clave} t={t} destino={ex.sucursal} />
        ))}
      </ul>
    </div>
  );
}

function Tienda({ t, destino }: { t: TiendaConExistencia; destino: string }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    const ok = await copiarAlPortapapeles(textoDelTraspaso(destino, t));
    setCopiado(ok);
    if (ok) window.setTimeout(() => setCopiado(false), 2_000);
  };
  return (
    <li data-testid="panel-entrega-tienda" className="rounded-md border border-border px-3 py-2">
      <p className="font-semibold">
        {t.nombre}
        {t.cubreTodo ? " · tiene todo" : ` · ${t.piezas} pza de lo que falta`}
      </p>
      <p className="text-muted-foreground">
        {t.porTalla.map((x) => `talla ${x.talla}: ${x.disponible}`).join(" · ")}
      </p>
      <div className="mt-1 flex flex-wrap gap-2">
        {t.telefonos.length === 0 && (
          <span className="text-muted-foreground">Sin teléfono en el ERP</span>
        )}
        {t.telefonos.map((tel) => (
          <a
            key={tel}
            href={`tel:${tel.replace(/[^\d+]/g, "")}`}
            className="tela-boton-hilo"
            data-variante="suave"
          >
            <Phone className="size-4" aria-hidden="true" />
            Llamar {tel}
          </a>
        ))}
        <button type="button" onClick={copiar} className="tela-boton-hilo" data-variante="suave">
          <Copy className="size-4" aria-hidden="true" />
          {copiado ? "Copiado" : "Copiar datos del traspaso"}
        </button>
      </div>
    </li>
  );
}
