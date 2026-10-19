import { PlanAlPuntoDeVenta } from "./PlanAlPuntoDeVenta";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronUp } from "lucide-react";
import { formatoMXN } from "@/lib/datos-reales";
import { costoRecorteDe } from "@/lib/calculo";
import type { Digitalizacion } from "@/lib/digitalizacion";
import { partidaDeDigitalizaciones } from "@/lib/pdf/partida-digitalizaciones";
import { sumar } from "@/lib/centavos";
import { presentacionDeCobro } from "@/lib/presentacion-de-cobro";
import { usePedido } from "@/lib/pedido-erp";

/* EL RESUMEN DE COSTOS DEL CIERRE (v41 · 7-I).
 *
 * Un solo panel que responde «¿cuánto es?» sin que la vista tenga que buscar:
 * el TOTAL grande arriba, el desglose chico debajo y los contadores al pie.
 *
 * Ningún monto se calcula aquí. Todos salen de `calcularTotales` (vía
 * `usePedido().totales`), de la partida de digitalizaciones del motor
 * (`partidaDeDigitalizaciones`, la misma que imprime el PDF) y del costo de
 * recorte por partida (`costoRecorteDe`, $0 siempre: el recorte es gratis,
 * Diego 2026-10-08). «Otros cargos» es lo que queda del renglón «Cargos» de
 * `calcularTotales` (pedido Fast, cintas) para que el desglose
 * siempre sume el subtotal que el cliente firma.
 *
 * Desde el 2026-10-19 es una CINTA al pie (sticky abajo) a todo lo ancho,
 * en cualquier pantalla: la hoja del pedido se queda con el ancho. «Desglose»
 * abre el detalle hacia arriba (aria-expanded, Escape lo cierra). */
export function ResumenCostos({ cargosDigi }: { cargosDigi: readonly Digitalizacion[] }) {
  const { partidas, totales: t, encabezado, opciones } = usePedido();
  const [abierta, setAbierta] = useState(false);
  const idHoja = useId();

  const nota = presentacionDeCobro({
    partidas,
    opciones,
    totales: t,
    digitalizaciones: cargosDigi,
    anticipo: encabezado.montoApartado,
  });
  const digi = partidaDeDigitalizaciones(cargosDigi, partidas, t.tasaIva).subtotalSinIva;
  const cortes = sumar(...partidas.map(costoRecorteDe));
  const otros = Math.max(0, sumar(t.cargos, t.subtotalCintas) - sumar(digi, cortes));

  useEffect(() => {
    if (!abierta) return;
    const alTeclear = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setAbierta(false);
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierta]);

  /* Los tramos del total: de qué está hecho (barra de composición y leyenda). */
  const partes: { k: string; v: number; testid: string; tono: string }[] = [
    { k: "Prendas", v: t.subtotalPrendas, testid: "resumen-prendas", tono: "prendas" },
    { k: "Bordados", v: t.subtotalBordados, testid: "resumen-bordado", tono: "bordados" },
    { k: "Digitalización", v: digi, testid: "resumen-digitalizaciones", tono: "digitalizacion" },
    ...(otros > 0.004
      ? [{ k: "Otros cargos", v: otros, testid: "resumen-otros", tono: "otros" }]
      : []),
    {
      k: `IVA ${(t.tasaIva * 100).toFixed(0)} %`,
      v: t.iva,
      testid: "resumen-iva",
      tono: "iva",
    },
  ];
  /* El desglose completo (se abre hacia arriba): subtotal, anticipo y saldo
   * además de los tramos. El saldo sale de la nota (`presentacionDeCobro`). */
  const renglones: { k: string; v: number; testid?: string; fuerte?: boolean }[] = [
    ...partes.filter((p) => p.tono !== "iva").map((p) => ({ k: p.k, v: p.v })),
    { k: "Subtotal", v: t.subtotal, testid: "resumen-subtotal", fuerte: true },
    { k: partes.at(-1)!.k, v: t.iva },
    { k: "Total", v: t.total, fuerte: true },
    ...(nota.anticipo
      ? [
          { k: "Anticipo", v: nota.anticipo.monto, testid: "resumen-anticipo" },
          { k: "Saldo", v: nota.anticipo.saldo, testid: "resumen-saldo", fuerte: true },
        ]
      : []),
  ];
  const base = t.total > 0 ? t.total : 1;

  return (
    <aside
      className="resumen-costos"
      data-testid="resumen-costos"
      data-abierta={abierta ? "" : undefined}
      aria-label="Resumen de costos"
    >
      {/* LA CINTA DE COBRO (Diego, 2026-10-19): fija al pie, a todo lo ancho
       * bajo la hoja del pedido. A la izquierda de qué está hecho el total
       * (barra de composición + leyenda), al centro el TOTAL y a la derecha el
       * desglose completo y el envío simulado. La hoja se queda con el ancho. */}
      <div className="cinta-cobro">
        <div className="cinta-cobro__composicion">
          <div className="cinta-cobro__arriba">
            <span className="resumen-costos__rotulo" data-testid="resumen-lista">
              Lista {encabezado.lista}
            </span>
            <ul className="resumen-costos__contadores" aria-label="Contadores del pedido">
              <Contador n={t.prendas} uno="pieza" varios="piezas" testid="contador-piezas" />
              <Contador
                n={t.totalLogotipos}
                uno="logotipo"
                varios="logotipos"
                testid="contador-logotipos"
              />
              <Contador
                n={cargosDigi.length}
                uno="digitalización"
                varios="digitalizaciones"
                testid="contador-digitalizaciones"
              />
            </ul>
          </div>
          <div
            className="cinta-cobro__barra"
            role="img"
            aria-label={`De qué está hecho el total: ${partes
              .map((p) => `${p.k} ${formatoMXN(p.v)}`)
              .join(", ")}`}
          >
            {partes.map((p, i) => (
              <span
                key={p.tono}
                className="cinta-cobro__tramo"
                data-tono={p.tono}
                title={`${p.k} · ${formatoMXN(p.v)} · ${Math.round((p.v / base) * 100)} %`}
                style={{ flexGrow: Math.max(0, p.v), animationDelay: `${i * 90}ms` }}
              />
            ))}
          </div>
          <dl className="cinta-cobro__leyenda">
            {partes.map((p) => (
              <div key={p.tono} data-testid={p.testid} data-tono={p.tono}>
                <dt>{p.k}</dt>
                <dd>
                  <Cifra valor={p.v} />
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="cinta-cobro__total" data-testid="total-del-cierre">
          <span className="resumen-costos__rotulo">Total</span>
          <Cifra valor={t.total} className="resumen-costos__total-cifra" />
          {nota.anticipo && (
            <span className="cinta-cobro__saldo">
              Saldo <Cifra valor={nota.anticipo.saldo} />
            </span>
          )}
        </div>

        <div className="cinta-cobro__acciones">
          <button
            type="button"
            className="cinta-cobro__desglose press"
            aria-expanded={abierta}
            aria-controls={idHoja}
            onClick={() => setAbierta((v) => !v)}
            data-testid="resumen-costos-barra"
          >
            Desglose
            <ChevronUp className="resumen-costos__chevron size-4" aria-hidden="true" />
          </button>
          <PlanAlPuntoDeVenta />
        </div>
      </div>

      <div id={idHoja} className="resumen-costos__hoja" aria-label="Desglose del total">
        <p className="resumen-costos__rotulo">Desglose del total · lista {encabezado.lista}</p>
        <dl className="resumen-costos__desglose">
          {renglones.map((r) => (
            <div key={r.k} data-testid={r.testid} data-fuerte={r.fuerte ? "" : undefined}>
              <dt>{r.k}</dt>
              <dd>
                <Cifra valor={r.v} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </aside>
  );
}

function Contador({
  n,
  uno,
  varios,
  testid,
}: {
  n: number;
  uno: string;
  varios: string;
  testid: string;
}) {
  return (
    <li data-testid={testid}>
      <Cifra valor={n} entero />
      <span>{n === 1 ? uno : varios}</span>
    </li>
  );
}

/* UNA CIFRA QUE AVISA CUANDO CAMBIA. Al cambiar el valor, el número nuevo
 * entra desde abajo con opacidad (solo transform/opacity, `cifra-entra` en
 * cierre-tela.css). El ancho no salta: mono + tabular-nums y un mínimo
 * reservado. En el primer pintado no se anima, y con reduced motion tampoco. */
function Cifra({
  valor,
  entero = false,
  className,
}: {
  valor: number;
  entero?: boolean;
  className?: string;
}) {
  const previo = useRef(valor);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    if (previo.current !== valor) {
      previo.current = valor;
      setVuelta((v) => v + 1);
    }
  }, [valor]);
  const texto = entero ? String(valor) : formatoMXN(valor);
  return (
    <span className={`resumen-cifra ${className ?? ""}`} data-entero={entero ? "" : undefined}>
      <span key={vuelta} className="resumen-cifra__valor" data-cambio={vuelta > 0 ? "" : undefined}>
        {texto}
      </span>
    </span>
  );
}
