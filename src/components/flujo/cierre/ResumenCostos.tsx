import { PlanAlPuntoDeVenta } from "./PlanAlPuntoDeVenta";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronUp } from "lucide-react";
import { MarcaDemo } from "@/components/MarcaDemo";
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
 * recorte por partida (`costoRecorteDe`). «Otros cargos» es lo que queda del
 * renglón «Cargos» de `calcularTotales` (express, cintas) para que el desglose
 * siempre sume el subtotal que el cliente firma.
 *
 * Dos formas, un mismo contenido (CSS decide, `cierre-tela.css`):
 *  - ≥ 900 px: columna derecha, sticky arriba; la lista de partidas corre a
 *    su izquierda con su propio scroll y el panel no se mueve.
 *  - angosta: barra al pie del cuerpo con el total; un toque la abre hacia
 *    arriba como hoja (botón con aria-expanded, Escape la cierra). */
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

  const renglones: { k: string; v: number; testid: string; demo?: boolean }[] = [
    { k: "Prendas", v: t.subtotalPrendas, testid: "resumen-prendas" },
    { k: "Bordados", v: t.subtotalBordados, testid: "resumen-bordado" },
    { k: "Digitalización (cargo único)", v: digi, testid: "resumen-digitalizaciones" },
    ...(cortes > 0.004
      ? [{ k: "Cortes de manga", v: cortes, testid: "resumen-cortes", demo: true }]
      : []),
    ...(otros > 0.004 ? [{ k: "Otros cargos", v: otros, testid: "resumen-otros" }] : []),
    { k: "Subtotal", v: t.subtotal, testid: "resumen-subtotal" },
    { k: `IVA ${(t.tasaIva * 100).toFixed(0)} %`, v: t.iva, testid: "resumen-iva" },
    /* Anticipo y saldo, cuando ya se capturó lo que deja el cliente. El saldo
     * sale de la nota (`presentacionDeCobro`), no de una resta aquí. */
    ...(nota.anticipo
      ? [
          { k: "Anticipo", v: nota.anticipo.monto, testid: "resumen-anticipo" },
          { k: "Saldo", v: nota.anticipo.saldo, testid: "resumen-saldo" },
        ]
      : []),
  ];

  return (
    <aside
      className="resumen-costos"
      data-testid="resumen-costos"
      data-abierta={abierta ? "" : undefined}
      aria-label="Resumen de costos"
    >
      {/* La barra de la forma angosta. En ≥ 900 px se oculta: ahí el panel
       * entero ya está a la vista. */}
      <button
        type="button"
        className="resumen-costos__barra"
        aria-expanded={abierta}
        aria-controls={idHoja}
        onClick={() => setAbierta((v) => !v)}
        data-testid="resumen-costos-barra"
      >
        <span className="resumen-costos__rotulo">Total · {t.prendas} pzas</span>
        <Cifra valor={t.total} className="resumen-costos__barra-total" />
        <ChevronUp className="resumen-costos__chevron size-4" aria-hidden="true" />
      </button>

      <div id={idHoja} className="resumen-costos__hoja">
        <div className="resumen-costos__total" data-testid="total-del-cierre">
          <span className="resumen-costos__rotulo">Total</span>
          <Cifra valor={t.total} className="resumen-costos__total-cifra" />
        </div>
        {/* La lista y el IVA se dicen UNA vez en el cierre: aquí. */}
        <p className="resumen-costos__rotulo" data-testid="resumen-lista">
          Lista {encabezado.lista}
        </p>

        <dl className="resumen-costos__desglose">
          {renglones.map((r) => (
            <div key={r.testid} data-testid={r.testid}>
              <dt>
                {r.k}
                {r.demo && <MarcaDemo que="Recorte de manga" />}
              </dt>
              <dd>
                <Cifra valor={r.v} />
              </dd>
            </div>
          ))}
        </dl>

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

        {/* «Lo que se enviará al punto de venta (simulado)» vivía aquí: es un
         * volcado de parámetros de SP, herramienta de desarrollo. Se fue a
         * /datos (auditoría UX #10). */}
        <PlanAlPuntoDeVenta />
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
