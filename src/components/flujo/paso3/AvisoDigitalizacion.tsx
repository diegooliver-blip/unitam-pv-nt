import { useEffect, useId, useRef, useState } from "react";
import { Info } from "lucide-react";
import { formatoMXN } from "@/lib/precios";
import { logoDelCargo, type Digitalizacion } from "@/lib/digitalizacion";
import { conIva, cuantoDelCargo, useDigitalizaciones } from "./digitalizaciones-del-pedido";
import { nombreDePosicion } from "@/lib/mapa-de-posiciones";
import { ClaveDeLogo } from "./ClaveDeLogo";

/* LAS DIGITALIZACIONES MIENTRAS SE ARMA (v40, 6-B).
 *
 * El motor (`@/lib/digitalizacion`) ya sabe QUÉ se cobra y POR QUÉ. Lo que
 * faltaba era decirlo en el momento en que pasa: cambiar la técnica de un
 * logotipo del catálogo genera una digitalización, y hasta hoy la colaboradora
 * se enteraba en el cierre, con el cliente ya esperando el total.
 *
 * Tres piezas, una sola fuente:
 *   · `AvisoDigitalizacion` · en línea, junto a técnica y tamaño. Avisa, no
 *     bloquea: el cargo es legítimo, solo no debe ser sorpresa.
 *   · `PastillaDigitalizaciones` · cuántas van en el pedido y cuánto suman,
 *     siempre a la vista; al tocarla, el desglose.
 *   · `PuntoDeCargo` · la marca discreta en la posición que lo genera.
 *
 * Los montos se enseñan CON IVA (la tasa de la sucursal, `totales.tasaIva`):
 * es lo que la colaboradora le dice al cliente. Los «por confirmar» y «por
 * cotizar» se enseñan con su motivo y NO se suman: no hay monto que inventar. */

/* ── EL AVISO EN LÍNEA ─────────────────────────────────────────────────── */

/** El aviso de UNA posición. Al revertirse el motivo, el cargo desaparece del
 *  motor y el aviso se retira con opacidad y desplazamiento, SIN soltar su
 *  espacio: el renglón se queda reservado mientras la sección siga abierta,
 *  así nada de abajo salta bajo el dedo. */
export function AvisoDigitalizacion({
  cargo,
  tasaIva,
  compacto = false,
}: {
  cargo: Digitalizacion | undefined;
  tasaIva: number;
  /** Un renglón corto, para verse sin abrir «Más opciones». */
  compacto?: boolean;
}) {
  /* El último cargo visto: es lo que se desvanece al retirarse. */
  const [ultimo, setUltimo] = useState<Digitalizacion | undefined>(cargo);
  useEffect(() => {
    if (cargo) setUltimo(cargo);
  }, [cargo]);
  const c = cargo ?? ultimo;
  if (!c) return null;
  const visible = Boolean(cargo);
  const { clave } = logoDelCargo(c);
  const cuanto = cuantoDelCargo(c, tasaIva);

  return (
    <div
      role={visible ? "status" : undefined}
      aria-hidden={visible ? undefined : true}
      data-testid={visible ? "aviso-digitalizacion" : "aviso-digitalizacion-retirado"}
      data-regla={c.regla}
      data-estado={c.estado}
      data-visible={visible ? "si" : "no"}
      data-compacto={compacto ? "si" : undefined}
      className="aviso-digitalizacion"
    >
      <Info className="aviso-digitalizacion__icono" aria-hidden />
      {compacto ? (
        <p className="aviso-digitalizacion__texto">
          <b>Digitalización</b> · {c.motivo} · <span className="tabular-nums">{cuanto}</span>
        </p>
      ) : (
        <div className="aviso-digitalizacion__texto">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <b>Se cobra una digitalización</b>
            <ClaveDeLogo clave={clave} arteDelCliente={c.arteDelCliente} />
            <span className="ml-auto font-bold tabular-nums">{cuanto}</span>
          </p>
          <p className="mt-0.5">
            {c.motivo}. {c.tecnica}, {c.tamano}
            {c.monto != null ? " · con IVA" : " · no se suma al total"}
          </p>
        </div>
      )}
    </div>
  );
}

/* ── EL PUNTO EN LA POSICIÓN ───────────────────────────────────────────── */

export function PuntoDeCargo({ cargo }: { cargo: Digitalizacion | undefined }) {
  if (!cargo) return null;
  return (
    <span
      className="punto-de-cargo"
      data-testid="punto-de-cargo"
      data-estado={cargo.estado}
      title={`Digitalización · ${cargo.motivo}`}
      aria-label="Genera una digitalización"
      role="img"
    />
  );
}

/* ── LA PASTILLA Y SU DESGLOSE ─────────────────────────────────────────── */

export function PastillaDigitalizaciones() {
  const { cargos, tasaIva, partidas } = useDigitalizaciones();
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const idDesglose = useId();

  const cobran = cargos.filter((c) => c.estado === "cobro");
  const pendientes = cargos.length - cobran.length;
  const suma = cobran.reduce((a, c) => a + conIva(c.monto ?? 0, tasaIva), 0);

  /* Escape y un toque fuera cierran; el foco vuelve a la pastilla. */
  useEffect(() => {
    if (!abierto) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAbierto(false);
        boton.current?.focus();
      }
    };
    const fuera = (e: PointerEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("keydown", tecla);
    document.addEventListener("pointerdown", fuera);
    return () => {
      document.removeEventListener("keydown", tecla);
      document.removeEventListener("pointerdown", fuera);
    };
  }, [abierto]);

  const skuDe = (partida: string) =>
    partidas.find((p) => p.id === partida)?.renglones.find((r) => r.cantidad > 0)?.sku;

  /* Auditoría UX #9: en cero no dice nada. Aparece con la primera
   * digitalización (cobrada o por confirmar). */
  if (cargos.length === 0) return null;
  return (
    <div ref={caja} className="pastilla-digitalizaciones">
      <button
        ref={boton}
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        aria-controls={idDesglose}
        data-testid="pastilla-digitalizaciones"
        data-cuantas={cobran.length}
        className="tela-chip pastilla-digitalizaciones__boton"
      >
        <span className="text-xs font-bold text-foreground">
          Digitalizaciones: {cobran.length} ·{" "}
          <span className="tabular-nums">{formatoMXN(suma)}</span>
        </span>
        {pendientes > 0 && (
          <span className="text-[11px] font-semibold text-warning-foreground">
            +{pendientes} por confirmar
          </span>
        )}
      </button>
      {abierto && (
        <div
          id={idDesglose}
          role="dialog"
          aria-label="Desglose de digitalizaciones"
          data-testid="desglose-digitalizaciones"
          className="desglose-digitalizaciones"
        >
          {cargos.length === 0 ? (
            <p className="text-[12px] text-muted-foreground">
              Este pedido todavía no genera digitalizaciones.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {cargos.map((c) => {
                const { clave } = logoDelCargo(c);
                return (
                  <li
                    key={c.id}
                    data-estado={c.estado}
                    className="desglose-digitalizaciones__linea"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <ClaveDeLogo clave={clave} arteDelCliente={c.arteDelCliente} />
                      <span className="text-[12px] font-semibold text-foreground">
                        {c.tecnica} · {c.tamano}
                      </span>
                      <span
                        className={`ml-auto text-[12px] font-bold tabular-nums ${
                          c.monto != null ? "text-foreground" : "text-warning-foreground"
                        }`}
                      >
                        {cuantoDelCargo(c, tasaIva)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-muted-foreground">
                      {c.motivo}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                      Aplica en:{" "}
                      {c.donde
                        .map(
                          (d) =>
                            `${d.descripcion} · ${nombreDePosicion(d.posicion, skuDe(d.partida))}`,
                        )
                        .join("; ")}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          {pendientes > 0 && (
            <p className="mt-2.5 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
              Lo que dice «por confirmar» o «por cotizar» no se suma: no hay monto que inventar.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
