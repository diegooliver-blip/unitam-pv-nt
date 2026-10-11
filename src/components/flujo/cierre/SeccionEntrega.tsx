import { useEffect, useMemo, useState } from "react";
import { Lock, Store, Truck } from "lucide-react";
import { usePedido } from "@/lib/pedido-erp";
import {
  consultaDesdeCatalogo,
  consultarCp,
  ESTADOS_DEL_ERP,
  faltasDeEnvio,
  hayCatalogoCp,
  ID_PAQUETERIA_ENTREGA_LOCAL,
  LARGOS,
  registrarCatalogoCp,
  type CampoDomicilio,
  type InfoCp,
} from "@/lib/erp/entrega-domicilio";
import { CargandoEnLinea } from "../../estados/Cargando";

/* ENTREGA · TIENDA o DOMICILIO (Diego, 2026-10-06), en «Cobro y levantar».
 *
 * SIN FECHA: desde bf2b9a5 (2026-09-30) la fecha la acuerda el NT; aquí sólo
 * se decide DÓNDE se entrega. Con domicilio se capturan las columnas verdes de
 * pvpedobserv con las reglas del ERP (src/lib/erp/entrega-domicilio.ts); lo
 * que falte aparece también en la lista del botón final (cierre.ts). */

const NOMBRE_PAQUETERIA = "Entrega Local";

/** El catálogo de CP (pvuCodigosPostales, 3.4 MB) se baja sólo si se elige
 *  domicilio, y una sola vez por sesión. */
let cargando: Promise<void> | null = null;
function cargarCatalogoCp(): Promise<void> {
  cargando ??= import("@/../datos-reales/derivados/codigos-postales-erp.json")
    .then((m) => registrarCatalogoCp(consultaDesdeCatalogo((m.default ?? m) as never)))
    .catch(() => {
      cargando = null;
    });
  return cargando;
}

const CAMPOS: readonly [CampoDomicilio, string, boolean][] = [
  ["calle", "Calle", true],
  ["numExt", "Núm. Ext.", false],
  ["numInt", "Núm. Int.", false],
  ["calle2", "Entre calles / referencia (2ª línea)", true],
  ["codigoPostal", "C.P.", false],
  ["colonia", "Colonia", false],
  ["municipio", "Municipio o ciudad", false],
  ["estado", "Estado", false],
  ["atencionA", "Atención a", true],
  ["telefono", "Teléfono", false],
  ["celular", "Celular", false],
];

export function SeccionEntrega() {
  const { entrega, setEntrega } = usePedido();
  const domicilio = entrega.tipo === "DOMICILIO";
  const [catalogoListo, setCatalogoListo] = useState(hayCatalogoCp());

  useEffect(() => {
    if (domicilio && !catalogoListo)
      void cargarCatalogoCp().then(() => setCatalogoListo(hayCatalogoCp()));
  }, [domicilio, catalogoListo]);

  /* catalogoListo entra en las dependencias para revalidar el CP al cargar. */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const faltas = useMemo(() => faltasDeEnvio(entrega), [entrega, catalogoListo]);
  const conFalta = (k: CampoDomicilio) =>
    faltas.some((f) => f.campo === k || (k === "estado" && f.campo === "estadoCp"));

  /* El CP llena estado y municipio si están vacíos, y ofrece sus colonias. */
  const [infoCp, setInfoCp] = useState<InfoCp | null>(null);
  useEffect(() => {
    let vivo = true;
    const cp = entrega.codigoPostal.trim();
    if (!domicilio || !/^\d{5}$/.test(cp)) {
      setInfoCp(null);
      return;
    }
    void cargarCatalogoCp().then(() => {
      if (!vivo) return;
      const info = consultarCp(cp);
      setInfoCp(info);
      if (info) {
        const p: Partial<typeof entrega> = {};
        if (!entrega.estado.trim()) p.estado = info.estado;
        if (!entrega.municipio.trim()) p.municipio = info.municipio || info.ciudad;
        if (Object.keys(p).length > 0) setEntrega(p);
      }
    });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entrega.codigoPostal, domicilio]);

  const elegir = (tipo: "TIENDA" | "DOMICILIO") =>
    setEntrega({ tipo, paqueteria: tipo === "DOMICILIO" ? NOMBRE_PAQUETERIA : "TIENDA" });

  return (
    <section className="mt-5" aria-label="Entrega">
      <h3 className="mb-2 text-sm font-bold text-foreground">¿Dónde se entrega?</h3>

      <div className="flex gap-2">
        {(
          [
            ["TIENDA", "Recoge en tienda", Store],
            ["DOMICILIO", "Envío a domicilio", Truck],
          ] as const
        ).map(([tipo, etiqueta, Icono]) => (
          <button
            key={tipo}
            type="button"
            onClick={() => elegir(tipo)}
            aria-pressed={entrega.tipo === tipo}
            data-variante={entrega.tipo === tipo ? undefined : "suave"}
            className="tela-boton-hilo flex-1 px-4 text-base"
          >
            <Icono className="size-4" />
            {etiqueta}
          </button>
        ))}
      </div>

      {/* Cerrado no asoma nada (auditoría B26): `inert` y el contenido un nivel adentro. */}
      <div className="disclose" data-abierto={domicilio}>
        <div inert={!domicilio}>
          <div className="mt-3 grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
            <p className="text-[11px] leading-snug text-muted-foreground sm:col-span-2">
              Precargado con el domicilio del cliente; corrígelo si se entrega en otro lado.
            </p>
            {CAMPOS.map(([k, etiqueta, ancho]) => {
              const valor = String((entrega as Record<string, unknown>)[k] ?? "");
              const mal = conFalta(k);
              return (
                <label key={k} className={ancho ? "sm:col-span-2" : undefined}>
                  <span className="mb-1 flex justify-between text-[12px] font-semibold text-muted-foreground">
                    {etiqueta}
                    <span className="font-normal">
                      {valor.length}/{LARGOS[k]}
                    </span>
                  </span>
                  <input
                    value={valor}
                    inputMode={
                      k === "codigoPostal" || k === "telefono" || k === "celular"
                        ? "numeric"
                        : undefined
                    }
                    list={
                      k === "colonia"
                        ? "colonias-del-cp"
                        : k === "estado"
                          ? "estados-del-erp"
                          : undefined
                    }
                    aria-invalid={mal}
                    onChange={(ev) =>
                      setEntrega({
                        [k]: k === "estado" ? ev.target.value.toUpperCase() : ev.target.value,
                      })
                    }
                    className={`w-full rounded-lg border bg-background px-2.5 py-2 text-sm outline-none focus:border-primary ${
                      mal ? "border-warning" : "border-input"
                    }`}
                  />
                </label>
              );
            })}
            <datalist id="colonias-del-cp">
              {(infoCp?.colonias ?? []).map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <datalist id="estados-del-erp">
              {ESTADOS_DEL_ERP.map((e) => (
                <option key={e} value={e} />
              ))}
            </datalist>

            {faltas.length > 0 && (
              <ul
                role="alert"
                className="sm:col-span-2 list-disc rounded-lg border border-warning bg-warning/10 py-2 pl-6 pr-2.5 text-[11px] font-semibold leading-snug text-warning-foreground"
              >
                {faltas.map((f) => (
                  <li key={f.campo + f.que}>Falta {f.que}.</li>
                ))}
              </ul>
            )}
            {!catalogoListo && (
              <CargandoEnLinea
                className="sm:col-span-2 !text-[11px]"
                texto="Cargando el catálogo de códigos postales del ERP…"
              />
            )}

            <div className="rounded-lg border border-dashed border-border bg-secondary/60 px-3 py-2 sm:col-span-2">
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-muted-foreground">
                <Lock className="size-3" />
                Paquetería y flete
              </p>
              <p className="text-sm font-semibold text-foreground">
                {NOMBRE_PAQUETERIA} (paquetería {ID_PAQUETERIA_ENTREGA_LOCAL} del ERP) · flete $0
              </p>
              <p className="text-[11px] leading-snug text-muted-foreground">
                Con Entrega Local el ERP no cobra flete. La paquetería la fija el sistema.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
