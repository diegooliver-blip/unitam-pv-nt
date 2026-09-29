import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, CloudOff, LoaderCircle, RotateCw, Send } from "lucide-react";
import { validarAlta, type AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";
import type { ResultadoAlta } from "@/lib/alta-nt/puerto";
import { llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import type { ResultadoPedidoNT } from "@/lib/erp/pedido-nt/puerto";
import { nombreParaElServidor } from "@/lib/pedido-solicitud";
import { enviarPedidoAlNT, type RespuestaEnviarAlNT } from "@/server/pedidos/enviar-nt";
import type { fichasConArte } from "@/components/flujo/ficha-del-pedido";

/* EL PEDIDO, AL NT · revisado solo, mandado cuando está completo.
 *
 * REVISAR es automático y no manda nada: a cada cambio (por ejemplo teclear
 * el nombre del logotipo) esta pieza pide a `enviarPedidoAlNT` en modo
 * «revisar» lo que se mandaría, y lo enseña con sus pendientes.
 *
 * MANDAR sale una sola vez:
 *   · solo, si al llegar al comprobante el pedido YA estaba completo (nada
 *     que teclear) y el NT está conectado. Es el caso de un pedido sin
 *     logotipo nuevo: no hay otro toque.
 *   · con «Mandar al NT», si hubo que completar algo aquí. Un nombre a medio
 *     teclear nunca se da de alta: el envío real no va atado al teclado.
 * Un «mandar» en vuelo bloquea el siguiente, y el servidor recuerda las
 * claves ya dadas: reintentar no duplica logotipos (`enviar-nt.ts`).
 *
 * Los 6 taps del bordado no cambian: todo esto pasa después del sexto
 * (confirmar), y el pedido ya tiene su folio. */

type Estado =
  | { fase: "esperando"; motivo: string }
  | { fase: "revisando" }
  | { fase: "mandando" }
  | { fase: "listo"; r: RespuestaEnviarAlNT }
  | { fase: "fallo"; mensaje: string };

type BordadoDeLaTablet = Parameters<typeof llaveDeLogo>[0];

/* La misma llave que calcula el servidor sobre el pedido guardado: el arte
 * como viaja en la solicitud (`nombreParaElServidor`), su tamaño y su técnica. */
const llaveDe = (e: BordadoDeLaTablet) =>
  llaveDeLogo({ ...e, logoNombre: nombreParaElServidor(e.logoNombre) });

/** El NT ya aceptó todo: no hay nada más que mandar. */
const terminado = (r: RespuestaEnviarAlNT): boolean =>
  r.ok &&
  r.mandado &&
  r.pedido.estado === "levantado-en-nt" &&
  r.logos.every((l) => l.resultado.estado === "dado-de-alta");

export function EnvioAlNT({
  llave,
  conArte,
  altasNT,
}: {
  llave: string | null;
  conArte: ReturnType<typeof fichasConArte>;
  altasNT: (AltaDeLogotipoNT | null | "catalogo")[];
}) {
  const [estado, setEstado] = useState<Estado>({ fase: "esperando", motivo: "Preparando…" });
  const [hecho, setHecho] = useState(false);
  const enVuelo = useRef(false);
  /* ¿Hubo que completar algo aquí? Entonces el envío real espera el toque. */
  const huboQueCompletar = useRef(false);
  const autoIntentado = useRef(false);

  /* Lo que viaja: cada alta nueva con los bordados del pedido que la usan. */
  const logos = useMemo(
    () =>
      altasNT.flatMap((alta, i) =>
        alta && alta !== "catalogo"
          ? [
              {
                referencias: [
                  ...new Set((conArte[i]?.logotipo.usos ?? []).map((u) => llaveDe(u.eleccion))),
                ],
                alta,
              },
            ]
          : [],
      ),
    [altasNT, conArte],
  );

  const bloqueo = useMemo((): string | null => {
    if (!llave) return "El pedido no tiene llave del servidor.";
    if (altasNT.some((a) => a === null)) return "Preparando el JPG de los logotipos…";
    for (const { alta } of logos) {
      const err = validarAlta(alta).errores[0];
      if (err) return `Antes de mandarlo: ${err.que}`;
    }
    return null;
  }, [llave, altasNT, logos]);

  const llamar = useCallback(
    (modo: "revisar" | "mandar"): void => {
      if (!llave || enVuelo.current) return;
      enVuelo.current = true;
      setEstado({ fase: modo === "mandar" ? "mandando" : "revisando" });
      enviarPedidoAlNT({ data: { llaveIdempotencia: llave, modo, logos } }).then(
        (r) => {
          enVuelo.current = false;
          if (terminado(r)) setHecho(true);
          setEstado({ fase: "listo", r });
          /* Llegó completo y conectado: sale solo, una vez. */
          if (
            modo === "revisar" &&
            r.ok &&
            r.conectado &&
            r.listo &&
            !huboQueCompletar.current &&
            !autoIntentado.current
          ) {
            autoIntentado.current = true;
            llamar("mandar");
          }
        },
        (e: unknown) => {
          enVuelo.current = false;
          setEstado({
            fase: "fallo",
            mensaje: e instanceof Error ? e.message : "No se pudo hablar con el servidor.",
          });
        },
      );
    },
    [llave, logos],
  );

  /* Revisar a cada cambio, con una espera corta para no llamar por letra. */
  useEffect(() => {
    if (hecho) return;
    if (bloqueo) {
      /* Esperar el JPG no es completar nada; que falte el nombre, sí. */
      if (bloqueo.startsWith("Antes de mandarlo")) huboQueCompletar.current = true;
      setEstado({ fase: "esperando", motivo: bloqueo });
      return;
    }
    const t = setTimeout(() => llamar("revisar"), 900);
    return () => clearTimeout(t);
  }, [bloqueo, llamar, hecho]);

  const r = estado.fase === "listo" ? estado.r : null;
  const puedeMandar = !hecho && r?.ok === true && r.conectado && r.listo;

  return (
    <section
      className="entra-escena mt-5 rounded-2xl border border-border bg-card p-4 text-left shadow-sm"
      style={{ ["--i" as string]: "2" }}
      data-testid="envio-al-nt"
      data-estado={r ? (r.ok ? r.pedido.estado : "no-encontrado") : estado.fase}
      aria-live="polite"
    >
      <h3 className="text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
        Envío al sistema interno (NT)
      </h3>
      <Cuerpo estado={estado} />
      {puedeMandar && (
        <button
          type="button"
          onClick={() => llamar("mandar")}
          className="touch press cta-primario mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold text-primary-foreground"
        >
          <Send className="size-4" aria-hidden />
          {r.mandado ? "Volver a mandar al NT" : "Mandar al NT"}
        </button>
      )}
      {estado.fase === "fallo" && (
        <button
          type="button"
          onClick={() => llamar("revisar")}
          className="touch press mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-3 text-sm font-bold text-foreground"
        >
          <RotateCw className="size-4" aria-hidden />
          Volver a intentar
        </button>
      )}
    </section>
  );
}

function Cuerpo({ estado }: { estado: Estado }) {
  if (estado.fase === "esperando") return <Linea icono="espera" texto={estado.motivo} />;
  if (estado.fase === "revisando")
    return <Linea icono="espera" texto="Revisando lo que se manda al NT…" />;
  if (estado.fase === "mandando") return <Linea icono="espera" texto="Mandando al NT…" />;
  if (estado.fase === "fallo") return <Linea icono="alerta" texto={estado.mensaje} />;
  const r = estado.r;
  if (!r.ok) return <Linea icono="alerta" texto={r.mensaje} />;
  return (
    <>
      <ul className="mt-2 space-y-1.5">
        {r.logos.map((l, i) => (
          <li key={i}>
            <Linea {...deLogo(l.resultado, i + 1, r.conectado)} />
          </li>
        ))}
        <li>
          <Linea {...dePedido(r.pedido, r.conectado)} />
        </li>
      </ul>
      <details className="mt-3 rounded-xl bg-muted/50 px-3 py-2 text-[11px]">
        <summary className="cursor-pointer font-bold text-foreground">
          Ver lo que se manda al NT
        </summary>
        <pre className="mt-2 max-h-72 overflow-auto text-[10px] leading-snug whitespace-pre-wrap text-muted-foreground">
          {JSON.stringify(
            {
              logos: r.logos.map((l) =>
                l.resultado.estado === "no-conectado" ? l.resultado.payload : l.resultado,
              ),
              pedido: r.pedido.estado === "no-conectado" ? r.pedido.cuerpo : r.pedido,
            },
            null,
            2,
          )}
        </pre>
      </details>
    </>
  );
}

type Icono = "ok" | "espera" | "alerta" | "desconectado";

/* `no-conectado` es lo que contesta el puerto simulado: con el NT conectado
 * quiere decir «revisado, todavía no mandado». */
const sinMandar = (conectado: boolean) =>
  conectado ? "revisado, todavía no se manda" : "sin endpoint conectado";

function deLogo(r: ResultadoAlta, n: number, conectado: boolean): { icono: Icono; texto: string } {
  switch (r.estado) {
    case "dado-de-alta":
      return { icono: "ok", texto: `Logotipo ${n}: dado de alta, clave ${r.cveLogotipo}.` };
    case "no-conectado":
      return {
        icono: "desconectado",
        texto: `Logotipo ${n}: armado para el NT, ${sinMandar(conectado)}${
          r.validacion.pendientes.length
            ? ` · ${r.validacion.pendientes.length} campos pendientes de catálogo`
            : ""
        }.`,
      };
    case "rechazado":
      return {
        icono: "alerta",
        texto: `Logotipo ${n}: ${r.validacion.errores[0]?.que ?? "rechazado."}`,
      };
    case "error":
      return { icono: "alerta", texto: `Logotipo ${n}: ${r.error.mensaje}` };
  }
}

function dePedido(r: ResultadoPedidoNT, conectado: boolean): { icono: Icono; texto: string } {
  switch (r.estado) {
    case "levantado-en-nt":
      return { icono: "ok", texto: `Pedido levantado en el NT: ${r.serie}-${r.folio}.` };
    case "no-conectado": {
      const total = Object.keys(r.cuerpo.parametros).length;
      const pendientes = r.validacion.pendientes.length;
      return {
        icono: "desconectado",
        texto: `Pedido armado para el NT, ${sinMandar(conectado)}: ${total - pendientes} de ${total} campos llenos solos, ${pendientes} pendientes.`,
      };
    }
    case "rechazado":
      return {
        icono: "alerta",
        texto: `Pedido: ${r.validacion.errores[0]?.que ?? "rechazado por la validación."}`,
      };
    case "error":
      return { icono: "alerta", texto: `Pedido: ${r.error.mensaje}` };
  }
}

function Linea({ icono, texto }: { icono: Icono; texto: string }) {
  const I =
    icono === "ok"
      ? Check
      : icono === "espera"
        ? LoaderCircle
        : icono === "desconectado"
          ? CloudOff
          : AlertTriangle;
  const color =
    icono === "ok"
      ? "text-success"
      : icono === "alerta"
        ? "text-warning-foreground"
        : "text-muted-foreground";
  return (
    <p className={`mt-2 flex gap-2 text-[12px] leading-snug ${color}`}>
      <I
        className={`mt-0.5 size-4 shrink-0 ${icono === "espera" ? "animate-spin" : ""}`}
        aria-hidden
      />
      <span>{texto}</span>
    </p>
  );
}
