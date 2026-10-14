import { useEffect, useRef, useState } from "react";
import { usePedido } from "@/lib/pedido-erp";
import { SUCURSALES } from "@/lib/datos-reales";
import { QUIEN_ATIENDE, SUCURSALES_DEL_PILOTO } from "@/lib/erp/hardcodes";
import { listaInicialDelCliente, listasDelCliente } from "@/lib/erp/listas-del-cliente";

/* QUIÉN ATIENDE Y EN QUÉ SUCURSAL · tocables desde cualquier pantalla.
 *
 * POR QUÉ EXISTE (auditoría UX 2026-10-05, puntos 1 y 2). El agente solo se
 * capturaba dentro de «Más opciones» del cliente registrado; en el alta nueva
 * no había dónde. El ERP rechaza el pedido sin vendedor
 * (`UscVentaMostrador.cs:699`) y el aviso llegaba hasta el cobro. Ahora vive en
 * el pie del armazón —en todas las pantallas, los dos caminos— y, si falta, en
 * la bienvenida antes de empezar.
 *
 * Las opciones son las del piloto (`hardcodes.ts`): discretas en gris cuando ya
 * están puestas, en ámbar solo cuando falta algo. El campo libre de agente
 * sigue en `Paso1Cliente`; aquí basta un toque. */

const SUCURSALES_OFRECIDAS = SUCURSALES.filter((s) => SUCURSALES_DEL_PILOTO.includes(s.clave));

/** Los usuarios del piloto como chips: un toque y queda puesto. */
export function OpcionesQuienAtiende({ onElegido }: { onElegido?: () => void }) {
  const { encabezado: e, setEncabezado } = usePedido();
  return (
    <span role="group" aria-label="Quién atiende" className="flex flex-wrap gap-1.5">
      {QUIEN_ATIENDE.map((u) => (
        <button
          key={u}
          type="button"
          onClick={() => {
            setEncabezado({ agente: u });
            onElegido?.();
          }}
          aria-pressed={e.agente === u}
          className="tela-chip text-sm"
        >
          {u}
        </button>
      ))}
    </span>
  );
}

function OpcionesSucursal({ onElegido }: { onElegido?: () => void }) {
  const { encabezado: e, setEncabezado } = usePedido();
  /* Cambiar de sucursal cambia lo que el ERP permite (PLATINO): mismo
   * recálculo que `Paso1Cliente.cambiarSucursal`. */
  function cambiar(sucursal: string) {
    if (!e.listasHabilitadas) setEncabezado({ sucursal });
    else {
      /* Las listas ya no dependen de la sucursal del pedido (2026-10-14). */
      const habilitadas = listasDelCliente(e.prioridad ?? null);
      setEncabezado({
        sucursal,
        listasHabilitadas: habilitadas,
        lista: listaInicialDelCliente(e.lista, habilitadas),
      });
    }
    onElegido?.();
  }
  return (
    <span role="group" aria-label="Sucursal de esta tablet" className="flex flex-wrap gap-1.5">
      {SUCURSALES_OFRECIDAS.map((s) => (
        <button
          key={s.clave}
          type="button"
          onClick={() => cambiar(s.clave)}
          aria-pressed={e.sucursal === s.clave}
          className="tela-chip text-sm"
        >
          {s.clave} · serie {s.serie}
        </button>
      ))}
    </span>
  );
}

/** Un chip del pie que abre su selector hacia arriba. */
function ChipDelPie({
  texto,
  falta,
  titulo,
  testid,
  children,
}: {
  texto: string;
  falta: boolean;
  titulo: string;
  testid: string;
  children: (cerrar: () => void) => React.ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (ev: PointerEvent) => {
      if (caja.current && !caja.current.contains(ev.target as Node)) setAbierto(false);
    };
    const esc = (ev: KeyboardEvent) => ev.key === "Escape" && setAbierto(false);
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", esc);
    };
  }, [abierto]);
  return (
    <span ref={caja} className="armazon__pie-atencion">
      <button
        type="button"
        data-testid={testid}
        aria-expanded={abierto}
        aria-haspopup="dialog"
        onClick={() => setAbierto((a) => !a)}
        className={falta ? "armazon__pie-aviso armazon__pie-toque" : "armazon__pie-toque"}
      >
        {texto}
      </button>
      {abierto && (
        <span role="dialog" aria-label={titulo} className="armazon__pie-selector">
          <span className="armazon__pie-selector-titulo">{titulo}</span>
          {children(() => setAbierto(false))}
        </span>
      )}
    </span>
  );
}

/** mm:ss, o h:mm:ss pasada la hora. */
export function formatoDeReloj(segundos: number): string {
  const t = Math.max(0, Math.floor(segundos));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = String(t % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${String(m).padStart(2, "0")}:${s}`;
}

/** CRONÓMETRO DEL PEDIDO · control interno previo al lanzamiento (Diego,
 *  2026-10-06; DEFINIDO-POR-DIEGO). Cuánto lleva capturándose el pedido;
 *  se detiene al levantar. El criterio de arranque vive en `pedido-erp.tsx`. */
function RelojDelPedido() {
  const { cronometro } = usePedido();
  const [ahora, setAhora] = useState(() => Date.now());
  const corriendo = cronometro.inicio !== null && cronometro.fin === null;
  useEffect(() => {
    if (!corriendo) return;
    setAhora(Date.now());
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [corriendo]);
  const seg =
    cronometro.inicio === null ? 0 : ((cronometro.fin ?? ahora) - cronometro.inicio) / 1000;
  return (
    <span
      data-testid="pie-cronometro"
      data-corriendo={corriendo ? "si" : "no"}
      className="armazon__pie-reloj"
      title="Tiempo editando este pedido (control interno)"
      aria-label={`Tiempo del pedido ${formatoDeReloj(seg)}`}
    >
      <svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12">
        <circle cx="8" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 6v3l2 1.5M6.5 1.5h3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      {formatoDeReloj(seg)}
    </span>
  );
}

/** Sucursal y quién atiende, en el pie. Tocar abre su selector. */
export function AtencionEnElPie() {
  const { encabezado: e } = usePedido();
  const agente = e.agente.trim();
  const enPruebas = e.sucursal === "PRUEBAS";
  return (
    <span className="armazon__pie-atenciones">
      <ChipDelPie
        testid="pie-sucursal"
        titulo="Sucursal de esta tablet"
        falta={enPruebas}
        texto={enPruebas ? "Sucursal PRUEBAS · sin confirmar" : `Sucursal ${e.sucursal}`}
      >
        {(cerrar) => <OpcionesSucursal onElegido={cerrar} />}
      </ChipDelPie>
      <ChipDelPie
        testid="pie-quien-atiende"
        titulo="¿Quién atiende?"
        falta={!agente}
        texto={agente ? `Atiende ${agente}` : "Quién atiende · sin capturar"}
      >
        {(cerrar) => <OpcionesQuienAtiende onElegido={cerrar} />}
      </ChipDelPie>
      <RelojDelPedido />
    </span>
  );
}
