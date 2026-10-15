import { useState } from "react";
import {
  bridge,
  useLogotiposDelCliente,
  usePedidosDelCliente,
  useUsoDeLogotiposDelCliente,
} from "@/lib/erp/bridge-cliente";
import { ordenarPorUltimoUso, textoDeUso } from "@/lib/erp/historial-de-logotipos";
import { comprarOtraVez, modelosFueraDelCatalogo, type AvisoDeCopia } from "@/lib/comprar-otra-vez";
import type { ArticuloDelErp } from "@/lib/erp/contrato-bridge";
import { usePedido } from "@/lib/pedido-erp";
import { fotoDe } from "@/lib/fotos";
import { formatoMXN } from "@/lib/precios";
import { CargandoEnLinea } from "../estados/Cargando";

/* HISTORIAL DE COMPRAS + «COMPRAR OTRA VEZ» (Diego, 2026-10-06).
 *
 * Sólo con cliente registrado y bridge activo. Las compras salen del ERP
 * (Spu_Pedidos_Lkp + spu_Pedidos_Sel); el botón copia la compra completa al
 * carrito actual con precios de hoy (`comprar-otra-vez.ts`) y dice qué no se
 * pudo copiar. Los bordados entran SIN generar: el cliente vuelve a generar y
 * a firmar (los 6 toques intocables). Sin ERP el bloque no aparece. */

const fecha = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
};

/* LOGOTIPOS QUE HA USADO (Diego, 2026-10-15): como el historial de compras,
 * del logotipo que usó por última vez al más viejo, con su fecha y cuántos
 * pedidos. Fecha = pvpedidos.fechagen de los pedidos donde viajó en
 * pvPedKitLog.logo (`historial-de-logotipos.ts`). Los suyos que nunca
 * viajaron en un pedido dicen «Sin uso registrado». */
const MAX_LOGOS = 8;
function LogotiposQueHaUsado({ clave }: { clave: string }) {
  const usos = useUsoDeLogotiposDelCliente(clave).r?.datos ?? null;
  const catalogo = useLogotiposDelCliente(clave).r?.datos ?? null;
  if (!usos && !catalogo) return null;
  const base = (catalogo ?? []).map((l) => ({
    clave: l.clave.trim(),
    descripcion: l.descripcion.trim(),
  }));
  const vistas = new Set(base.map((b) => b.clave.toUpperCase()));
  for (const u of usos ?? [])
    if (!vistas.has(u.clave.toUpperCase())) base.push({ clave: u.clave, descripcion: "" });
  const lista = ordenarPorUltimoUso(base, usos);
  if (lista.length === 0) return null;
  return (
    <div className="mt-3" data-testid="logotipos-que-ha-usado">
      <h4 className="text-sm font-semibold text-muted-foreground">Logotipos que ha usado</h4>
      <ul className="mt-1.5 grid gap-1">
        {lista.slice(0, MAX_LOGOS).map((l) => (
          <li
            key={l.clave}
            data-testid="logotipo-usado"
            data-clave={l.clave}
            className="flex flex-wrap items-baseline gap-x-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs"
          >
            <span className="font-mono font-bold tabular-nums text-primary">{l.clave}</span>
            <span className="min-w-0 flex-1 truncate font-semibold text-foreground">
              {l.descripcion || "sin descripción"}
            </span>
            {l.esElMasReciente && (
              <span className="font-semibold text-success">Último que usó</span>
            )}
            <span className="text-muted-foreground">{textoDeUso(l)}</span>
          </li>
        ))}
      </ul>
      {lista.length > MAX_LOGOS && (
        <p className="mt-1 text-xs text-muted-foreground">
          y {lista.length - MAX_LOGOS} más (en «De los que ya existen» al bordar).
        </p>
      )}
    </div>
  );
}

export function ComprasAnteriores() {
  const { encabezado, agregarPartidas, deshacer, respaldo } = usePedido();
  const clave = encabezado.registrado ? encabezado.clienteClave.trim() : "";
  const { r, cargando } = usePedidosDelCliente(clave || null, 5);
  const [copiando, setCopiando] = useState<string | null>(null);
  const [resultado, setResultado] = useState<{
    folio: string;
    agregadas: number;
    avisos: AvisoDeCopia[];
    error?: string;
  } | null>(null);

  if (!clave || !bridge.activo) return null;
  if (cargando) return <CargandoEnLinea className="mt-3" texto="Buscando compras anteriores…" />;
  if (!r)
    return (
      <p className="mt-3 text-sm text-muted-foreground">
        Compras anteriores: sin conexión con el ERP.
      </p>
    );
  if (r.origen === "simulado" && r.datos.length === 0) return null;
  if (r.datos.length === 0) return null;

  const copiar = async (serie: string, folio: string) => {
    const id = `${serie}${folio}`;
    setCopiando(id);
    setResultado(null);
    try {
      const d = await bridge.pedido(serie, folio);
      if (!d) {
        setResultado({
          folio: id,
          agregadas: 0,
          avisos: [],
          error: "No se pudo leer la compra del ERP.",
        });
        return;
      }
      /* Modelos fuera del catálogo de la plataforma: el ERP dice si siguen
       * vigentes y cuánta existencia hay (fresco: el tope de un descontinuado
       * no se toma de una copia vieja). */
      const articulos = new Map<string, ArticuloDelErp | null>(
        await Promise.all(
          modelosFueraDelCatalogo(d.datos).map(
            async (m) =>
              [m, (await bridge.articulo(m, true).catch(() => null))?.datos ?? null] as const,
          ),
        ),
      );
      const { partidas, avisos } = comprarOtraVez(d.datos, encabezado.lista, articulos);
      agregarPartidas(partidas, `Comprar otra vez ${id}`);
      setResultado({ folio: id, agregadas: partidas.length, avisos });
    } finally {
      setCopiando(null);
    }
  };

  return (
    <section className="mt-4" aria-label="Compras anteriores" data-testid="compras-anteriores">
      <h3 className="text-sm font-semibold text-muted-foreground">Compras anteriores</h3>
      {r.origen === "simulado" && (
        <p className="text-xs text-muted-foreground">Datos de ejemplo (ERP simulado).</p>
      )}
      <ul className="mt-2 flex gap-3 overflow-x-auto pb-1">
        {r.datos.map((c) => {
          const id = `${c.serie}${c.folio}`;
          return (
            <li
              key={id}
              className="flex min-w-56 flex-col gap-2 rounded-xl border border-border bg-card p-3"
              data-testid="compra-anterior"
            >
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold">{fecha(c.fecha)}</span>
                <span className="text-xs text-muted-foreground">
                  {c.serie}
                  {String(Number(c.folio) || c.folio)}
                </span>
              </div>
              <div className="flex gap-1">
                {c.modelos.slice(0, 4).map((m) => {
                  const foto = fotoDe(m);
                  return foto ? (
                    <img
                      key={m}
                      src={foto.mini}
                      alt=""
                      className="h-10 w-10 rounded-md bg-muted object-contain"
                    />
                  ) : (
                    <span
                      key={m}
                      className="flex h-10 w-10 items-center justify-center rounded-md bg-muted text-[10px] text-muted-foreground"
                    >
                      sin foto
                    </span>
                  );
                })}
              </div>
              <div className="flex items-baseline justify-between text-sm">
                <span>
                  {c.piezas} {c.piezas === 1 ? "pieza" : "piezas"}
                </span>
                <span className="font-semibold">{formatoMXN(c.total)}</span>
              </div>
              <button
                type="button"
                className="press min-h-11 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                disabled={copiando !== null}
                aria-busy={copiando === id}
                onClick={() => void copiar(c.serie, c.folio)}
                data-testid="comprar-otra-vez"
              >
                {copiando === id ? "Copiando…" : "Comprar otra vez"}
              </button>
            </li>
          );
        })}
      </ul>
      <LogotiposQueHaUsado clave={clave} />
      {resultado && (
        <div className="mt-2 rounded-xl border border-border bg-card p-3 text-sm" role="status">
          {resultado.error ? (
            <p>{resultado.error}</p>
          ) : (
            <p>
              Se agregaron {resultado.agregadas} {resultado.agregadas === 1 ? "prenda" : "prendas"}{" "}
              de {resultado.folio} con precios de hoy. Los bordados hay que volver a generarlos y
              firmarlos.
              {respaldo && (
                <button
                  type="button"
                  className="ml-2 underline"
                  onClick={() => {
                    deshacer();
                    setResultado(null);
                  }}
                >
                  Deshacer
                </button>
              )}
            </p>
          )}
          {(
            [
              ["Para revisar:", resultado.avisos.filter((a) => a.nivel === "info")],
              ["No se pudo copiar:", resultado.avisos.filter((a) => a.nivel !== "info")],
            ] as const
          ).map(([titulo, lista]) =>
            lista.length > 0 ? (
              <div key={titulo}>
                <p className="mt-2 font-semibold">{titulo}</p>
                <ul className="list-disc pl-5">
                  {lista.map((a, i) => (
                    <li key={i}>
                      {a.renglon}: {a.motivo}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
        </div>
      )}
    </section>
  );
}
