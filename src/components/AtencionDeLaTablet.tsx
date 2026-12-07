import { useEffect, useRef, useState } from "react";
import { usePedido } from "@/lib/pedido-erp";
import { SUCURSALES } from "@/lib/datos-reales";
import { SUCURSALES_DEL_PILOTO } from "@/lib/erp/hardcodes";
import {
  cambiarSucursalDeSesion,
  cerrarSesion,
  elegirVendedor,
  nombreParaMostrar,
  useSesion,
} from "@/lib/sesion";
import { bridge, olvidarConsultas } from "@/lib/erp/bridge-cliente";
import { envioEnLaSucursalDeLaCuenta, sucursalDelEnvio } from "@/lib/erp/identidad";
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

/** QUIÉN ATIENDE = QUIEN INICIÓ SESIÓN (2026-12-07). Ya no se elige de una
 *  lista: es la persona que el ERP validó. Aquí se ve quién es, con su puesto
 *  y su perfil, y se cierra la sesión para que entre otra persona. El pedido a
 *  medias no se pierde: queda guardado en la tablet. */
export function TarjetaDeQuienAtiende({ onElegido }: { onElegido?: () => void }) {
  const { encabezado: e, setEncabezado } = usePedido();
  const sesion = useSesion();
  if (!sesion) return <span className="text-sm">{e.agente || "Sin sesión"}</span>;
  const u = sesion.usuario;
  return (
    <span className="grid gap-2" data-testid="tarjeta-quien-atiende">
      <span className="grid gap-0.5 text-sm">
        <strong>{nombreParaMostrar(u.nombre)}</strong>
        <span>
          Usuario {u.clave}
          {u.nombrePuesto ? ` · ${nombreParaMostrar(u.nombrePuesto)}` : ""}
        </span>
        {u.perfil && <span>Perfil {nombreParaMostrar(u.perfil)}</span>}
      </span>
      {/* QUIEN NO ES VENDEDOR ELIGE UNO (Diego, 2026-12-07), como en el NT:
       * la lista es la de vendedores de SU sucursal en el ERP. Quien inició
       * sesión queda como quien capturó. */}
      {!u.esAgente && (
        <label className="grid gap-1 text-sm">
          <span className="font-semibold">Vendedor del pedido</span>
          <select
            data-testid="elegir-vendedor"
            className="tela-chip text-sm"
            value={sesion.vendedor}
            onChange={(ev) => {
              if (elegirVendedor(ev.target.value)) setEncabezado({});
            }}
          >
            <option value="">
              {sesion.vendedores.length
                ? "Elige al vendedor"
                : `Sin vendedores en ${sesion.sucursal.clave}`}
            </option>
            {sesion.vendedores.map((v) => (
              <option key={v.clave} value={v.clave}>
                {nombreParaMostrar(v.nombre)} · {v.clave}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        type="button"
        data-testid="cerrar-sesion"
        onClick={() => {
          onElegido?.();
          olvidarConsultas();
          cerrarSesion();
        }}
        className="tela-chip text-sm"
      >
        Cerrar sesión
      </button>
    </span>
  );
}

function OpcionesSucursal({ onElegido }: { onElegido?: () => void }) {
  const { encabezado: e, setEncabezado } = usePedido();
  const sesion = useSesion();
  /* Las sucursales son las del usuario en el ERP
   * (`spu_pvCatSucursal_Usuario_Lkp`); sin sesión, las del piloto. */
  const ofrecidas: { clave: string; serie: string }[] = sesion
    ? sesion.sucursales
    : SUCURSALES_OFRECIDAS.map((s) => ({ clave: s.clave, serie: s.serie }));
  /* Cambiar de sucursal cambia lo que el ERP permite (PLATINO): mismo
   * recálculo que `Paso1Cliente.cambiarSucursal`. */
  async function cambiar(elegida: string) {
    let sucursal = elegida;
    if (sesion) {
      /* Quien no es vendedor vuelve a elegir, de los vendedores de la nueva. */
      const vendedores = sesion.usuario.esAgente ? [] : ((await bridge.vendedores(elegida)) ?? []);
      if (!cambiarSucursalDeSesion(elegida, vendedores)) return;
      /* Existencias, precios y clientes son de la sucursal: se piden de nuevo. */
      olvidarConsultas();
      /* La del PEDIDO es donde va a quedar escrito (PRUEBAS mientras el ERP
       * no tenga el procedimiento v4.8). */
      sucursal = sucursalDelEnvio();
    }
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
  /* Quien entra a decenas de sucursales (supervisión, sistemas) no cabe en
   * chips: lista desplegable. */
  if (ofrecidas.length > 6)
    return (
      <select
        aria-label="Sucursal de esta tablet"
        value={sesion?.sucursal.clave ?? e.sucursal}
        onChange={(ev) => void cambiar(ev.target.value)}
        className="tela-chip text-sm"
      >
        {ofrecidas.map((s) => (
          <option key={s.clave} value={s.clave}>
            {s.clave} · serie {s.serie}
          </option>
        ))}
      </select>
    );
  return (
    <span role="group" aria-label="Sucursal de esta tablet" className="flex flex-wrap gap-1.5">
      {ofrecidas.map((s) => (
        <button
          key={s.clave}
          type="button"
          onClick={() => void cambiar(s.clave)}
          aria-pressed={(sesion?.sucursal.clave ?? e.sucursal) === s.clave}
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
  const sesion = useSesion();
  const agente = e.agente.trim();
  /* La sucursal de la CUENTA; si el pedido todavía no puede quedar en ella
   * (falta el procedimiento v4.8 en el ERP), se dice aquí mismo dónde cae. */
  const deLaCuenta = sesion?.sucursal.clave ?? e.sucursal;
  const textoSucursal =
    sesion && !envioEnLaSucursalDeLaCuenta()
      ? `Sucursal ${deLaCuenta} · el pedido se guarda en ${sucursalDelEnvio()}`
      : `Sucursal ${deLaCuenta}`;
  return (
    <span className="armazon__pie-atenciones">
      <ChipDelPie
        testid="pie-sucursal"
        titulo="Sucursal de esta tablet"
        falta={false}
        texto={textoSucursal}
      >
        {(cerrar) => <OpcionesSucursal onElegido={cerrar} />}
      </ChipDelPie>
      <ChipDelPie
        testid="pie-quien-atiende"
        titulo="¿Quién atiende?"
        falta={!agente}
        texto={agente ? `Atiende ${agente}` : "Quién atiende · sin capturar"}
      >
        {(cerrar) => <TarjetaDeQuienAtiende onElegido={cerrar} />}
      </ChipDelPie>
      <RelojDelPedido />
    </span>
  );
}
