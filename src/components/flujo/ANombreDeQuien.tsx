import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, UserCheck } from "lucide-react";
import { BloqueCliente } from "@/components/momentos/BloqueCliente";
import { usePedido } from "@/lib/pedido-erp";
import { bridge, useClientesDelErp } from "@/lib/erp/bridge-cliente";
import type { ClienteDelErp } from "@/lib/erp/contrato-bridge";
import { listasDelCliente as FormaListasDelCliente } from "@/lib/erp/api-v1/clientes";
import { encabezadoSinCliente } from "@/lib/erp/ficha-del-cliente";
import { listaInicialDelCliente, listasDelCliente } from "@/lib/erp/listas-del-cliente";
import { leerContacto } from "@/lib/contacto-de-cliente";
import { listaValida } from "@/lib/precios";
import { claveBaseDelNombre } from "@/lib/clave-cliente";
import { RFC_MOSTRADOR } from "@/lib/sat";
import {
  faltaDelClienteNuevo,
  posiblesDuplicados,
  TITULO_A_NOMBRE_DE_QUIEN,
} from "@/lib/cliente-nuevo-al-final";

/* «¿A NOMBRE DE QUIÉN?» · comentario 14 de sucursal (2026-12-21).
 *
 * El cliente nuevo ya no da sus datos al inicio: arranca directo al catálogo y
 * aquí, justo antes del resumen, se le pide TODO en una sola pantalla: nombre
 * primero, WhatsApp de diez dígitos (o correo) para autorizar el logotipo y
 * código postal (opcional: sin él va el de la sucursal). Venta de mostrador
 * por omisión; con factura se abren los turnos del SAT de `BloqueCliente`, los
 * mismos de siempre. La clave no se enseña: la resuelve el ERP al dar de alta.
 *
 * Mientras se escribe se buscan duplicados en vivo en el ERP; si es alguien ya
 * registrado, «Usar a …» pasa el pedido a ese cliente sin perder lo capturado. */
export function ANombreDeQuien({ onListo, onAtras }: { onListo: () => void; onAtras: () => void }) {
  const { encabezado: e, setEncabezado, entrega, setEntrega } = usePedido();
  const [fiscal, setFiscal] = useState(false);
  const [intento, setIntento] = useState(false);

  /* Venta de mostrador por omisión: el RFC genérico del SAT, como en el alta. */
  useEffect(() => {
    if (e.registrado || e.factura != null || e.rfc) return;
    setEncabezado({
      factura: false,
      rfc: RFC_MOSTRADOR,
      tipoPersona: "Venta mostrador",
      regimenFiscal: "616 · Sin obligaciones fiscales",
      usoCfdi: "",
    });
    // Sólo al entrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* La BASE de la clave sale del nombre; el sufijo libre lo pone el ERP. */
  const base = claveBaseDelNombre(e.cliente);
  useEffect(() => {
    if (!e.registrado && base !== e.clienteClave) setEncabezado({ clienteClave: base });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, e.registrado]);

  const delErp = useClientesDelErp(e.registrado ? "" : e.cliente);
  const duplicados = posiblesDuplicados<ClienteDelErp>(
    e.cliente,
    e.telefono,
    delErp.r?.datos ?? [],
  );

  function usar(c: ClienteDelErp) {
    const habilitadas = listasDelCliente(c.prioridad);
    const contacto = leerContacto(c.nombre);
    setEncabezado({
      ...encabezadoSinCliente(),
      cliente: c.nombre,
      clienteClave: c.clave,
      rfc: c.rfc ?? "",
      registrado: true,
      buscandoCliente: false,
      factura: null,
      /* La lista con que se armó el pedido se queda si este cliente la tiene. */
      lista: listaInicialDelCliente(
        habilitadas.some((l) => l === e.lista) ? e.lista : c.listaPreferida,
        habilitadas,
      ),
      listasHabilitadas: habilitadas,
      prioridad: c.prioridad,
      /* El contacto capturado no se pierde si el ERP no trae uno. */
      telefono: contacto.telefono || e.telefono,
      correo: contacto.correo || e.correo,
    });
    /* Sus listas reales del ERP, si el bridge contesta (como en el paso 1). */
    void bridge
      .listasDelCliente(c.clave)
      .then((r) => {
        const v = FormaListasDelCliente.safeParse(r?.datos);
        if (!v.success) return;
        const reales = [...new Set(v.data.habilitadas.map((l) => listaValida(l)))];
        if (reales.length > 0)
          setEncabezado({ listasHabilitadas: reales, prioridad: v.data.prioridad });
      })
      .catch(() => undefined);
    onListo();
  }

  if (fiscal)
    return (
      <div className="flex flex-col gap-4">
        <BloqueCliente abrirEn="rfc" onListo={() => setFiscal(false)} />
        <div className="flex justify-center">
          <button
            type="button"
            className="tela-boton-hilo"
            data-variante="suave"
            onClick={() => setFiscal(false)}
          >
            <ArrowLeft className="size-5" aria-hidden />
            Volver a «{TITULO_A_NOMBRE_DE_QUIEN}»
          </button>
        </div>
      </div>
    );

  const faltas = faltaDelClienteNuevo(e, entrega.codigoPostal ?? "");
  const conFactura = e.factura === true;
  const digitos = e.telefono.replace(/\D/g, "");

  return (
    <form
      data-testid="a-nombre-de-quien"
      className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (faltas.length > 0) return setIntento(true);
        onListo();
      }}
    >
      <header className="text-center">
        <h2 className="text-2xl font-bold text-[var(--tela-tinta)]">{TITULO_A_NOMBRE_DE_QUIEN}</h2>
        <p className="mt-1 text-sm text-[var(--tela-texto-2)]">
          Es lo último antes del resumen: con esto el cliente queda dado de alta.
        </p>
      </header>

      <label className="flex flex-col gap-1.5 text-sm font-semibold text-[var(--tela-tinta)]">
        Nombre del cliente
        <input
          type="text"
          autoFocus
          autoComplete="off"
          autoCapitalize="words"
          data-testid="anq-nombre"
          placeholder="Nombre, empresa o escuela"
          value={e.cliente}
          onChange={(ev) => setEncabezado({ cliente: ev.target.value })}
          className="tela-campo"
        />
      </label>

      {duplicados.length > 0 && (
        <div
          data-testid="anq-duplicados"
          className="flex flex-col gap-2 rounded-xl border border-[var(--tela-borde)] bg-[var(--tela-fondo)] p-3"
        >
          <p className="text-sm text-[var(--tela-texto-2)]">
            Ya hay un cliente registrado que se parece. Si es el mismo, úsalo y no se da de alta
            otra vez:
          </p>
          {duplicados.map((c) => (
            <button
              key={c.clave}
              type="button"
              data-testid="anq-usar-registrado"
              onClick={() => usar(c)}
              className="press inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--tela-borde)] px-4 text-left text-sm font-semibold text-[var(--tela-navy)]"
            >
              <UserCheck className="size-4 shrink-0" aria-hidden />
              Usar a {c.nombre} · {c.clave}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-[var(--tela-tinta)]">
          WhatsApp (10 dígitos)
          <input
            type="tel"
            inputMode="numeric"
            autoComplete="off"
            data-testid="anq-telefono"
            placeholder="8331234567"
            value={e.telefono}
            onChange={(ev) =>
              setEncabezado({ telefono: ev.target.value.replace(/\D/g, "").slice(0, 10) })
            }
            className="tela-campo tabular-nums"
          />
          <span className="text-xs font-normal text-[var(--tela-texto-2)]">
            Para mandarle el logotipo a autorizar.{" "}
            {digitos.length > 0 ? `${digitos.length}/10` : ""}
          </span>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-[var(--tela-tinta)]">
          Correo (si no tiene WhatsApp)
          <input
            type="email"
            inputMode="email"
            autoComplete="off"
            data-testid="anq-correo"
            placeholder="correo@delcliente.com"
            value={e.correo}
            onChange={(ev) => setEncabezado({ correo: ev.target.value })}
            className="tela-campo"
          />
        </label>
      </div>

      <label className="flex flex-col gap-1.5 text-sm font-semibold text-[var(--tela-tinta)]">
        Código postal {conFactura ? "(el de su constancia)" : "(opcional)"}
        <input
          inputMode="numeric"
          autoComplete="off"
          data-testid="anq-cp"
          placeholder="89000"
          value={entrega.codigoPostal ?? ""}
          onChange={(ev) =>
            setEntrega({ codigoPostal: ev.target.value.replace(/\D/g, "").slice(0, 5) })
          }
          className="tela-campo max-w-[12rem] tabular-nums"
        />
        {!conFactura && (
          <span className="text-xs font-normal text-[var(--tela-texto-2)]">
            Si lo dejas vacío, va el código postal de la sucursal.
          </span>
        )}
      </label>

      <div
        data-testid="anq-comprobante"
        className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--tela-borde)] p-3"
      >
        <span className="text-sm font-semibold text-[var(--tela-tinta)]">
          {conFactura
            ? `Con factura${e.rfc && e.rfc !== RFC_MOSTRADOR ? ` · ${e.rfc}` : ""}`
            : "Venta de mostrador · sin factura"}
        </span>
        <button
          type="button"
          data-testid="anq-con-factura"
          onClick={() => {
            if (!conFactura) setEncabezado({ factura: true, rfc: "", regimenFiscal: "" });
            setFiscal(true);
          }}
          className="press ml-auto min-h-11 rounded-full border border-[var(--tela-borde)] px-4 text-sm font-semibold text-[var(--tela-navy)]"
        >
          {conFactura ? "Cambiar datos fiscales" : "Lleva factura"}
        </button>
        {conFactura && (
          <button
            type="button"
            data-testid="anq-sin-factura"
            onClick={() =>
              setEncabezado({
                factura: false,
                rfc: RFC_MOSTRADOR,
                tipoPersona: "Venta mostrador",
                regimenFiscal: "616 · Sin obligaciones fiscales",
                usoCfdi: "",
              })
            }
            className="press min-h-11 rounded-full border border-[var(--tela-borde)] px-4 text-sm font-semibold text-[var(--tela-navy)]"
          >
            Sin factura
          </button>
        )}
      </div>

      {intento && faltas.length > 0 && (
        <ul data-testid="anq-faltas" role="alert" className="text-sm text-destructive">
          {faltas.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={onAtras} className="tela-boton-hilo" data-variante="suave">
          <ArrowLeft className="size-5" aria-hidden />
          Volver a las prendas
        </button>
        <button type="submit" data-testid="anq-seguir" className="tela-boton-hilo min-w-[16rem]">
          Ver el resumen
          <ArrowRight className="size-5" strokeWidth={2.5} aria-hidden />
        </button>
      </div>
    </form>
  );
}
