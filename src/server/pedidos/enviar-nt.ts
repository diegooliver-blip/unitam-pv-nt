import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import type { AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";
import { EntradaDeAlta } from "@/lib/alta-nt/entrada";
import type { ResultadoAlta } from "@/lib/alta-nt/puerto";
import type { ResultadoPedidoNT } from "@/lib/erp/pedido-nt/puerto";
import { validarCon } from "@/server/plataforma/errores";

/* EL PEDIDO LEVANTADO, AL NT · la función de servidor.
 *
 * Corre DESPUÉS de `levantarPedido`, con la misma llave de idempotencia, y
 * hace lo que el ERP exige en su orden (`contrato-pedido-nt.md` §1):
 *
 *   1. leer el pedido GUARDADO (`porLlave`), no lo que diga la tablet: los
 *      montos, las partidas y los bordados son los del servidor
 *   2. dar de alta cada logotipo nuevo (`Spu_SolLogInsertaNvoLog` vía el
 *      puerto de altas) y juntar las `cveLogotipo` que devuelva el NT
 *   3. armar el pedido con esas claves y mandarlo (`spu_Pedidos_Ins_Upd` vía
 *      el puerto de pedidos)
 *
 * DOS MODOS.
 *   revisar  lo que la pantalla pide sola a cada cambio. Corre TODO con los
 *            puertos simulados: valida, arma y devuelve lo que se mandaría.
 *            No sale nada, aunque el NT esté conectado.
 *   mandar   el envío real. Solo sale si el NT está conectado (las dos
 *            parejas NT_ALTA_* y NT_PEDIDO_*) Y el pedido entero está listo:
 *            cada alta sin errores ni pendientes y el pedido sin pendientes
 *            más que las claves que van a dar esas altas. Si algo falta, no
 *            se da de alta ningún logotipo: un logotipo dado de alta para un
 *            pedido que no puede salir queda huérfano en el catálogo del NT.
 *
 * NO DOS VECES. Las claves que ya dio el NT se recuerdan por llave del pedido
 * y un reintento no vuelve a dar de alta ese logotipo; dos llamadas «mandar»
 * simultáneas del mismo pedido comparten la misma promesa. Ese recuerdo vive
 * en la memoria de ESTA instancia (como los pedidos sin Supabase): la
 * idempotencia que no depende de él es la `Idempotency-Key` que viaja con cada
 * alta y con el pedido.
 *
 * De la tablet solo entra el ALTA de cada logotipo —el JPG y su contorno se
 * arman en el navegador con canvas— y a qué bordados del pedido corresponde
 * (`llaveDeLogo`: arte + tamaño + técnica). Una llave que no está en el pedido
 * guardado se ignora. Nunca un folio ni una clave inventados. */

/** Tope de lo que viaja en base64: la función de Vercel no recibe más de
 *  4.5 MB. Un JPG de 350 px pesa 30-80 KB. */
const TOPE_BASE64 = 3_500_000;

export const SolicitudEnviarAlNT = z
  .strictObject({
    llaveIdempotencia: z.uuid(),
    modo: z.enum(["revisar", "mandar"]),
    logos: z
      .array(
        z.strictObject({
          /** `llaveDeLogo(bordado)` de cada bordado que usa esta alta. */
          referencias: z.array(z.string().min(1).max(200)).min(1).max(50),
          alta: EntradaDeAlta.shape.alta,
        }),
      )
      .max(20),
  })
  .refine(
    (s) =>
      s.logos.reduce(
        (n, l) =>
          n + (l.alta.imagen && "valor" in l.alta.imagen ? l.alta.imagen.valor.base64.length : 0),
        0,
      ) <= TOPE_BASE64,
    { message: "Las imágenes del pedido pesan más de lo que el servidor recibe.", path: ["logos"] },
  );

export type LogoEnviado = { referencias: string[]; resultado: ResultadoAlta };

export type RespuestaEnviarAlNT =
  | {
      ok: true;
      /** El servidor tiene las dos parejas de variables del NT. */
      conectado: boolean;
      /** Todo el pedido puede salir tal cual. */
      listo: boolean;
      /** Esta llamada mandó algo al NT de verdad. */
      mandado: boolean;
      logos: LogoEnviado[];
      pedido: ResultadoPedidoNT;
    }
  | { ok: false; codigo: "PEDIDO_NO_ENCONTRADO"; mensaje: string };

type ContextoLeido = { usuario?: { id: string } | null };

type Entrada = z.output<typeof SolicitudEnviarAlNT>;

const validarEntrada = validarCon(SolicitudEnviarAlNT);

/** Claves que ya dio el NT, por llave del pedido y llave de logo. */
const clavesDadas = new Map<string, Map<string, string>>();
/** Un «mandar» en vuelo por pedido. */
const enVuelo = new Map<string, Promise<RespuestaEnviarAlNT>>();

export const enviarPedidoAlNT = createServerFn({ method: "POST" })
  /* Quien llama ve el tipo del contrato (como en `alta-nt/enviar.ts`); al
   * handler llega la salida de zod. */
  .inputValidator(
    (d: {
      llaveIdempotencia: string;
      modo: "revisar" | "mandar";
      logos: { referencias: string[]; alta: AltaDeLogotipoNT }[];
    }) => validarEntrada(d as unknown as Parameters<typeof validarEntrada>[0]),
  )
  .handler(async ({ data, context }): Promise<RespuestaEnviarAlNT> => {
    const usuarioId = ((context ?? {}) as ContextoLeido).usuario?.id ?? null;
    if (data.modo === "revisar") return atender(data, usuarioId);
    const previo = enVuelo.get(data.llaveIdempotencia);
    if (previo) return previo;
    const p = atender(data, usuarioId).finally(() => enVuelo.delete(data.llaveIdempotencia));
    enVuelo.set(data.llaveIdempotencia, p);
    return p;
  });

async function atender(data: Entrada, usuarioId: string | null): Promise<RespuestaEnviarAlNT> {
  /* Todo lo que alcanza credenciales se importa DENTRO, como en `levantar.ts`:
   * así no llega al paquete del navegador. */
  const [
    { abrirRepositorios },
    { altaDelServidor },
    { PuertoHttp, PuertoSimulado },
    { armarPedidoNT, llaveDeLogo },
    { validarPedidoNT },
    { mandarPedidoAlNT, puertoDePedido, PuertoPedidoSimulado },
    { entornoServidor },
  ] = await Promise.all([
    import("./repositorio"),
    import("@/lib/alta-nt/entrada"),
    import("@/lib/alta-nt/puerto"),
    import("@/lib/erp/pedido-nt/armar"),
    import("@/lib/erp/pedido-nt/contrato"),
    import("@/lib/erp/pedido-nt/puerto"),
    import("@/lib/entorno-servidor"),
  ]);
  const repos = await abrirRepositorios();
  const registro = await repos.pedidos.porLlave(data.llaveIdempotencia);
  if (!registro) {
    return {
      ok: false,
      codigo: "PEDIDO_NO_ENCONTRADO",
      mensaje: repos.pedidos.almacen.durable
        ? "El servidor no tiene un pedido levantado con esta llave."
        : "Este servidor de prueba ya no tiene el pedido (no lo conserva entre instancias). Vuelve a levantarlo.",
    };
  }

  const enElPedido = new Set(
    registro.solicitud.partidas.flatMap((p) =>
      p.renglones.flatMap((r) => r.bordados.map((b) => llaveDeLogo(b))),
    ),
  );
  const altas = data.logos
    .map((l) => ({
      referencias: l.referencias.filter((r) => enElPedido.has(r)),
      alta: altaDelServidor({ alta: l.alta }, { usuarioId }),
    }))
    .filter((l) => l.referencias.length > 0);

  /* 1 · Siempre, primero: la revisión con los puertos simulados. */
  const simulado = new PuertoSimulado();
  const revisados: LogoEnviado[] = [];
  for (const l of altas)
    revisados.push({ referencias: l.referencias, resultado: await simulado.alta(l.alta) });
  const altasListas = revisados.every(
    (l) => l.resultado.estado === "no-conectado" && l.resultado.validacion.lista,
  );
  /* El pedido como quedaría con una clave en cada alta: si así tampoco está
   * listo, no tiene caso dar de alta ningún logotipo. */
  const provisional: Record<string, string> = {};
  for (const l of altas) for (const r of l.referencias) provisional[r] = "PENDIENTE-ALTA";
  const pedidoListo = validarPedidoNT(armarPedidoNT(registro, provisional)).lista;

  const entorno = entornoServidor();
  const conectado = Boolean(entorno.nt && entorno.ntPedido);
  const listo = altasListas && pedidoListo;

  if (data.modo === "revisar" || !conectado || !listo) {
    return {
      ok: true,
      conectado,
      listo,
      mandado: false,
      logos: revisados,
      pedido: await new PuertoPedidoSimulado().alta(armarPedidoNT(registro, {})),
    };
  }

  /* 2 · El envío real: altas una por una (la fachada confirma cada una con su
   * imagen), reusando las claves que ya dio el NT para este pedido. */
  const nt = entorno.nt!;
  const puertoAlta = new PuertoHttp({ url: nt.url, token: nt.token, esquema: nt.esquema });
  const dadas = clavesDadas.get(registro.llaveIdempotencia) ?? new Map<string, string>();
  clavesDadas.set(registro.llaveIdempotencia, dadas);
  const logos: LogoEnviado[] = [];
  for (const l of altas) {
    const ya = l.referencias.map((r) => dadas.get(r)).find(Boolean);
    const resultado: ResultadoAlta = ya
      ? { estado: "dado-de-alta", cveLogotipo: ya, imagenGuardada: true }
      : await puertoAlta.alta(l.alta);
    if (resultado.estado === "dado-de-alta")
      for (const r of l.referencias) dadas.set(r, resultado.cveLogotipo);
    logos.push({ referencias: l.referencias, resultado });
  }

  /* 3 · El pedido, con las claves que sí dio el NT. Si falta alguna, el
   * puerto real no lo manda (`validarPedidoNT`: primero el alta). */
  const pedido = await mandarPedidoAlNT(
    registro,
    Object.fromEntries(dadas),
    puertoDePedido(entorno.ntPedido),
  );
  return { ok: true, conectado, listo, mandado: true, logos, pedido };
}
