import { claveDelEncabezado } from "@/lib/clave-cliente";
import { eleccionDeSuelta, type DigitalizacionSuelta } from "@/lib/digitalizacion-suelta";
import { aLlavesDelSp } from "@/lib/erp/pedido-pv/llaves-del-sp";
import {
  conExplicacionPorNodo,
  EXPLICACION_DEL_ENVIO,
  EXPLICACION_DEL_PLAN,
  explicacionDeTransaccion,
  explicacionDelJson,
  LLAVE_EXPLICACION,
} from "@/lib/erp/explicacion-del-plan";
import type { AltaDeLogotipoNT, Campo } from "@/lib/alta-nt/contrato";
import {
  armarAltaDelLogotipo,
  entradaDesdeEleccion,
  type EntradaDelAlta,
} from "@/lib/alta-nt/armar";
import {
  armarPedidoPv,
  pendienteEnClaro,
  type EntregaDelPedido,
  type ExtrasPedidoPv,
} from "@/lib/erp/pedido-pv/armar";
import { altaDelClienteNuevo, type AltaClienteNt } from "@/lib/erp/pedido-pv/alta-cliente";
import type { EntregaEnVivo } from "@/lib/entrega/en-vivo";
import type { JsonPedidoPv, TipoDePendiente } from "@/lib/erp/pedido-pv/tipos";
import { bordadosDeRenglon, type Eleccion, type Encabezado, type Partida } from "@/lib/calculo";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import { esLogoNuevo, llaveDelLogoNuevo } from "@/lib/personalizacion/escribir-en-el-logotipo";
import {
  combinacionDe,
  llaveDelLogotipo,
  type CombinacionesDelPedido,
} from "@/lib/personalizacion/combinaciones-de-hilo";
import type { TipoLogotipo } from "@/lib/logo-compilador";
import { arteAlNtDe } from "@/lib/imagen-al-nt";
import { arteParaElNt } from "@/lib/erp/aro-del-pedido";
import { pasoDeImagen, type PasoDeImagen } from "@/lib/alta-nt/imagen-al-servicio";
import { esMostrador } from "@/lib/sat";
import { armarPedidoNT, llaveDeLogo, type ClavesDeLogo } from "@/lib/erp/pedido-nt/armar";
import type { PedidoNT } from "@/lib/erp/pedido-nt/contrato";
import {
  cargosDeRecodificacion,
  solicitudDeRecodificacion,
  SP_RECODIFICACION,
} from "@/lib/erp/recodificacion";
import {
  nombreParaElServidor,
  solicitudSinFirma,
  type EstadoParaLevantar,
} from "@/lib/pedido-solicitud";
import { calculadoDelRegistro, calcularPedido } from "@/server/pedidos/calcular";
import type { TablaDePreciosVivos } from "@/server/pedidos/precio-vivo";
import type { RegistroDePedido } from "@/server/pedidos/repositorio";
import { sucursalDelEnvio } from "@/lib/erp/identidad";

/* EL PLAN AL NT, EN JSON · UN SOLO PLAN (Diego, 2026-10-06).
 *
 * «Simular envío al punto de venta» pinta y copia esto. Antes había dos
 * caminos: el envío real (`alta-nt/armar.ts` + `pedido-nt/armar.ts`) y un plan
 * aparte (`transacciones-del-pedido.ts`) que decía otra cosa. Ahora el JSON se
 * construye CON LOS MISMOS ARMADORES del envío:
 *
 *   altas    `armarAltaDelLogotipo` (las arma quien llama, igual que el cierre)
 *   pedido   `solicitudSinFirma` → `calcularPedido` (la cuenta pura del
 *            servidor) → `armarPedidoNT`
 *
 * Cada parámetro sale tal cual: un valor es su valor; un PENDIENTE es el texto
 * «PENDIENTE: <motivo>», o `{ PENDIENTE, candidato }` cuando hay un candidato
 * que NO se manda (placeholder honesto). `cve_logotipo` no aparece: es OUTPUT
 * del SP, no entrada. Lo interno (contexto, idempotencia) no viaja. */

export const PREFIJO_PENDIENTE = "PENDIENTE: ";

export type ValorJson = string | number | null | { PENDIENTE: string; candidato: string };

export type TransaccionJson = {
  orden: number;
  transaccion: 1 | 2;
  sp: string;
  paso: "solicitud" | "hilos" | "recodificacion" | "pedido";
  logotipo?: string;
  parametros: Record<string, ValorJson>;
};

/** EL ENVÍO OFICIAL (Diego, 2026-10-08): todo el pedido en UN JSON a
 *  `Usp_InsPedidoPv` (`pedido-pv/armar.ts`). Con un pendiente no se envía. */
export type EnvioPedidoPv = {
  sp: "Usp_InsPedidoPv";
  listoParaEnviar: boolean;
  /** «campo — motivo», en el orden en que se detectaron. */
  pendientes: string[];
  /** Los mismos, agrupados por de quién dependen (`TipoDePendiente`). */
  porTipo: Record<TipoDePendiente, string[]>;
  json: JsonPedidoPv;
  /** La fecha de entrega con su desglose (plazo + temporada, v44 · 8A). */
  entrega: EntregaDelPedido | null;
  /** Cliente nuevo: los parámetros de `spu_GuardaCliente` que el bridge
   *  ejecuta ANTES del pedido (`alta-cliente.ts`, `bridge/alta-cliente.ts`). */
  clienteNuevo?: AltaClienteNt;
  /** Cliente NO registrado y sin alta armada: este JSON no se manda nunca
   *  (comentario 14, 2026-12-21; `EnvioAlPuntoDeVenta`, espejo en el bridge). */
  clienteSinAlta: boolean;
  /** Después del SP: la imagen de cada logotipo nuevo al servicio PHP del ERP
   *  (Diego 2026-10-08, `alta-nt/imagen-al-servicio.ts`). */
  imagenes: PasoDeImagen[];
};

export const NOTA_ANTERIOR =
  "ANTERIOR · sólo referencia: el armado de mostrador (Spu_SolLogInsertaNvoLog + spu_Pedidos_Ins_Upd). El envío oficial es Usp_InsPedidoPv (Diego, 2026-10-08).";

export type PlanJson = {
  simulacion: true;
  sucursal: string;
  /** El envío oficial. */
  envio: EnvioPedidoPv;
  /** Lo de abajo es el armado ANTERIOR, que queda como referencia. */
  anterior: typeof NOTA_ANTERIOR;
  transacciones: TransaccionJson[];
  pendientes: string[];
};

export type AltaDelPlan = {
  logotipo: string;
  alta: AltaDeLogotipoNT;
  /** La entrada del alta (la que lee `pedido-pv/logotipos.ts`). */
  entrada?: EntradaDelAlta;
  /** CUÁL IMAGEN VIAJA AL NT (Diego, 2026-10-07), la del circulito: el JPG
   *  del cierre sale de ella (`arteAlNtDe`). En palabras de la pantalla. */
  imagenAlNt?: "Así lo dejamos" | "Así se va a bordar";
};

export type EntradaDelPlan = {
  estado: Omit<EstadoParaLevantar, "firma" | "evidencia" | "consentimiento">;
  /** Las altas de los logotipos nuevos, armadas con `armarAltaDelLogotipo`. */
  altas: readonly AltaDelPlan[];
  /** Claves del NT que ya dieron las altas (en simulación, ninguna). */
  claves?: ClavesDeLogo;
  /** Existencia de tienda y ALM PT (servidor, `existencia-almpt.ts`) para cant_tienda / cant_almpt. */
  existencias?: ExtrasPedidoPv;
  /** El plazo de entrega (cve_entrega) que se eligió en el cierre. */
  cveEntrega?: string | null;
  /** «Hoy» para la fecha de entrega que el NT pone sola (hoy + días hábiles
   *  del plazo). Sin él, ahora: el registro del plan no tiene `levantadoEn` y
   *  sin fecha capturada el pedido se quedaba sin `fechaent` (2026-10-25). */
  hoy?: Date;
  /** EL PRECIO CON QUE COBRÓ EL SERVIDOR (auditoría 2026-11-12). Sin él, el
   *  plan cotizaba con la copia y el bridge, que compara contra IV00108 vivo,
   *  rechazaba el pedido ya firmado («los montos no cuadran»). */
  precios?: TablaDePreciosVivos | null;
  /** La respuesta del servicio de entrega (v44 · P8B): con fecha, es la de
   *  `fechaent` y la del comprobante. */
  entregaEnVivo?: EntregaEnVivo | null;
};

/** Las altas de los logotipos nuevos del pedido, con el MISMO armador del
 *  cierre (`armarAltaDelLogotipo(entradaDesdeEleccion(…))`): un alta por arte.
 *  El JPG de 350 px se arma con canvas al mandar; aquí va pendiente con motivo.
 *  `tecnica` es `tecnicaDelCompilador` (vive en un componente). */
/** La llave con la que el plan junta un logotipo nuevo: el MISMO arte, tamaño
 *  y técnica en varias tallas o prendas es UNA sola alta. */
export { esLogoNuevo, llaveDelLogoNuevo };

export type LogoNuevoDelPedido = { llave: string; partida: Partida; eleccion: Eleccion };

/** Los logotipos nuevos del pedido, en el ORDEN de las altas: el índice de
 *  esta lista es el `i` de `logotipos[i]`. */
export function logosNuevosDelPedido(partidas: readonly Partida[]): LogoNuevoDelPedido[] {
  const out: LogoNuevoDelPedido[] = [];
  const porLlave = new Map<string, LogoNuevoDelPedido>();
  /* Con grupos de piezas, también los logotipos nuevos de los grupos apartados
   * (`partida` sigue siendo la del pedido, no la abierta). */
  for (const partida of partidas)
    for (const r of renglonesPorGrupo(partida.renglones))
      for (const eleccion of bordadosDeRenglon(r)) {
        if (!esLogoNuevo(eleccion)) continue;
        const llave = llaveDelLogoNuevo(eleccion);
        const ya = porLlave.get(llave);
        if (!ya) {
          const nuevo = { llave, partida, eleccion };
          porLlave.set(llave, nuevo);
          out.push(nuevo);
          continue;
        }
        /* LOS HILOS Y EL FONDO SE DECIDEN EN UN SOLO USO del arte —donde se
         * abrió el portal—, no en todos. Tomar sólo el primer uso mandaba
         * `hilos: []` al NT aunque la colaboradora sí los tuviera (PB408,
         * 2026-10-12). Se toma el primero que los tenga, como la ficha
         * (`ficha-del-pedido.ts`). */
        if (!ya.eleccion.mapaHilos && eleccion.mapaHilos)
          ya.eleccion = { ...ya.eleccion, mapaHilos: eleccion.mapaHilos };
        if (!ya.eleccion.fondo && eleccion.fondo)
          ya.eleccion = { ...ya.eleccion, fondo: eleccion.fondo };
      }
  return out;
}

/** La descripción del alta con el NOMBRE de su combinación de hilos al final
 *  («LOGO ACME · Marino»), dentro de los 60 de `pvcatlogotipos.descripcion`.
 *  Sin combinación (la base) o sin descripción capturada, la de siempre. */
export function descripcionConCombinacion(
  e: Eleccion,
  combinaciones: CombinacionesDelPedido = {},
): string {
  const d = (e.descripcion ?? "").trim();
  if (!d || !e.combinacionId) return d;
  const nombre = (
    combinacionDe(combinaciones, llaveDelLogotipo(e), e.combinacionId)?.nombre ?? e.combinacionId
  ).trim();
  const cola = ` · ${nombre}`.slice(0, 30);
  return `${d.slice(0, 60 - cola.length).trimEnd()}${cola}`;
}

export function altasDeLasPartidas(
  enc: Encabezado,
  partidas: readonly Partida[],
  tecnica: (nombre: string) => TipoLogotipo,
  /** La digitalización como producto (2026-11-04): las sueltas en modo logo
   *  con arte nuevo también se dan de alta, con técnica, tamaño y medida
   *  PLANEADOS. Una suelta con el mismo arte/tamaño/técnica que una prenda no
   *  abre otra alta. */
  sueltas: readonly DigitalizacionSuelta[] = [],
  /** Comentario 8 (2026-12-21): la tabla de combinaciones de hilo, para que
   *  el nombre de cada una entre en la descripción de SU alta. */
  combinaciones: CombinacionesDelPedido = {},
): AltaDelPlan[] {
  const out: AltaDelPlan[] = [];
  const nuevos = logosNuevosDelPedido(partidas);
  const planeado = new Map<string, string>();
  const llaves = new Set(nuevos.map((n) => n.llave));
  for (const s of sueltas) {
    const e = eleccionDeSuelta(s);
    if (!e || !esLogoNuevo(e)) continue;
    const llave = llaveDelLogoNuevo(e);
    if (llaves.has(llave)) continue;
    llaves.add(llave);
    /* Sin prenda: el alta no lleva modelo (`modeloDeLaPrenda` vacío). */
    nuevos.push({ llave, partida: { modelo: "" } as Partida, eleccion: e });
    /* Lo PLANEADO viaja en pvlogoobserv: sin prenda, el SP no tiene SKU con
     * qué resolver la posición en pvuPosicionesLogotipos (vivo.sql:181-216). */
    planeado.set(
      llave,
      [
        /* La especificación de quien atiende va primero: es lo que Diseño lee. */
        (s.nota ?? "").trim(),
        "Digitalización sin prenda",
        `planeado: ${s.tecnica}, ${s.tamanoPlaneado}`,
        s.posicionPlaneada?.descripcion.trim()
          ? `posición ${s.posicionPlaneada.descripcion.trim()} (${s.posicionPlaneada.clave})`
          : "",
      ]
        .filter((x) => x !== "")
        .join(" · "),
    );
  }
  for (const { partida: p, eleccion: cruda, llave: llaveNueva } of nuevos) {
    /* EL CONTORNO VIAJA A LA ESCALA DEL ARO DE LA POSICIÓN (2026-12-14, reporte
     * del Ing. Matías): tipo de prenda × clave × talla, el más chico entre
     * todos los usos del logotipo en el pedido, y `aro` y `segmentos` cambian
     * juntos (`erp/aro-del-pedido.ts`). Es el último punto antes del JSON: lo
     * que cambie después de medir (talla, posición, prenda) queda corregido. */
    const paraElNt = arteParaElNt(partidas, cruda).arte;
    const e: Eleccion = paraElNt ? { ...cruda, arte: paraElNt } : cruda;
    const alNt = arteAlNtDe(e);
    const base = entradaDesdeEleccion(e, {
      cliente: {
        clave: claveDelEncabezado(enc),
        esMostrador: esMostrador(enc.rfc) || enc.tipoPersona === "mostrador",
      },
      sucursal: enc.sucursal,
      usuario: enc.agente,
      tipo: tecnica(e.tipo),
      imagen: null,
      motivoSinImagen: `El JPG de 350 px se arma en el cierre al mandar (canvas), desde «${
        alNt.imagen === "bordar" ? "Así se va a bordar" : "Así lo dejamos"
      }».${alNt.motivo ? ` ${alNt.motivo}` : ""}`,
      descripcion: descripcionConCombinacion(e, combinaciones),
      celular: enc.telefono,
      correo: enc.correo,
      modeloDeLaPrenda: p.modelo,
    });
    /* La MISMA llave que calcula `partidas.ts` sobre el pedido guardado
     * (el arte como viaja en la solicitud, `nombreParaElServidor`): así el
     * alta y sus renglones de pvPedKitLog/pvpeddigit comparten `ref_logo`. */
    const obsPlaneada = planeado.get(llaveNueva);
    const entrada: EntradaDelAlta = {
      ...base,
      llaveDeLogo: llaveDeLogo({ ...e, logoNombre: nombreParaElServidor(e.logoNombre) }),
      ...(obsPlaneada
        ? {
            observacion: [base.observacion?.trim() ?? "", obsPlaneada]
              .filter((x) => x !== "")
              .join(" · "),
          }
        : {}),
    };
    out.push({
      logotipo: (e.descripcion ?? "").trim() || `logotipo nuevo ${out.length + 1}`,
      imagenAlNt: alNt.imagen === "bordar" ? "Así se va a bordar" : "Así lo dejamos",
      entrada,
      alta: armarAltaDelLogotipo(entrada),
    });
  }
  return out;
}

const LLAVE_SIMULADA = "00000000-0000-4000-8000-000000000000";

function valorJson(c: Campo<unknown>): ValorJson {
  if (c.pendiente === true)
    return c.candidato !== undefined && c.candidato !== ""
      ? { PENDIENTE: c.motivo, candidato: c.candidato }
      : `${PREFIJO_PENDIENTE}${c.motivo}`;
  const v = c.valor;
  return typeof v === "string" || typeof v === "number" || v === null ? v : String(v);
}

/** El registro como lo guardaría el servidor, desde el estado de la tablet. */
function registroDelPlan(e: EntradaDelPlan): RegistroDePedido {
  const sol = solicitudSinFirma(e.estado, LLAVE_SIMULADA);
  const calc = calcularPedido(sol, e.precios ?? undefined);
  const registro: RegistroDePedido = {
    folio: "SIMULACION",
    serie: "",
    llaveIdempotencia: LLAVE_SIMULADA,
    huellaSolicitud: "",
    levantadoEn: "",
    requestId: null,
    usuarioId: null,
    solicitud: sol,
    calculado: calculadoDelRegistro(calc),
    avisos: calc.avisos,
  };
  return registro;
}

/** El pedido como lo arma el envío ANTERIOR (mostrador), desde la tablet. */
export function pedidoDelPlan(e: EntradaDelPlan): PedidoNT {
  return armarPedidoNT(registroDelPlan(e), e.claves ?? {});
}

/** El envío oficial: el JSON de `Usp_InsPedidoPv` y sus pendientes. */
export function envioPedidoPvDelPlan(e: EntradaDelPlan): EnvioPedidoPv {
  const registro = registroDelPlan(e);
  const r = armarPedidoPv(
    {
      registro,
      claves: e.claves ?? {},
      altas: e.altas.flatMap((a) => (a.entrada ? [a.entrada] : [])),
    },
    {
      /* pvpedidos.EquipoGen (SP v4.7): el navegador de la tablet no conoce el
       * nombre de su equipo; viaja el servidor que la atiende. Fuera del
       * navegador (simulación, espejos) va vacío. */
      equipoGen: typeof window === "undefined" ? "" : window.location.hostname,
      ...(e.existencias ?? {
        motivoSinExistencias:
          "simulación sin consulta al ERP: no se conoce la existencia de tienda y ALM PT (cant_tienda / cant_almpt)",
      }),
      ...(e.cveEntrega !== undefined ? { cveEntrega: e.cveEntrega } : {}),
      hoy: e.hoy ?? new Date(),
      ...(e.entregaEnVivo ? { entregaEnVivo: e.entregaEnVivo } : {}),
    },
  );
  /* El SP devuelve el mapa ref_logo→cve_logotipo (segundo resultset) y el
   * bridge nombra cada JPG con él: ya no hay pendiente por 2+ logos nuevos. */
  const alta = altaDelClienteNuevo(
    registro.solicitud.cliente,
    registro.solicitud.entrega.codigoPostal ?? "",
  );
  const pendientesTodos = [...alta.pendientes, ...r.pendientes];
  const imagenes = r.json.logotipos.map((l, i) =>
    pasoDeImagen(
      {
        logotipo: e.altas[i]?.logotipo ?? `logotipo nuevo ${i + 1}`,
        ref_logo: l.ref_logo,
        imagen: e.altas[i]?.imagenAlNt ?? "Así lo dejamos",
      },
      sucursalDelEnvio(),
    ),
  );
  return {
    sp: "Usp_InsPedidoPv",
    listoParaEnviar: r.listoParaEnviar && alta.pendientes.length === 0,
    imagenes,
    pendientes: pendientesTodos.map(pendienteEnClaro),
    porTipo: {
      captura: pendientesTodos.filter((p) => p.tipo === "captura").map(pendienteEnClaro),
      plataforma: pendientesTodos.filter((p) => p.tipo === "plataforma").map(pendienteEnClaro),
      sistemas: pendientesTodos.filter((p) => p.tipo === "sistemas").map(pendienteEnClaro),
      erp: pendientesTodos.filter((p) => p.tipo === "erp").map(pendienteEnClaro),
    },
    json: r.json,
    entrega: r.entrega,
    ...(alta.datos ? { clienteNuevo: alta.datos } : {}),
    clienteSinAlta: !registro.solicitud.cliente.registrado && !alta.datos,
  };
}

export function planDelEnvio(e: EntradaDelPlan): PlanJson {
  const transacciones: TransaccionJson[] = [];
  const pendientes: string[] = [];
  const agregar = (
    t: Omit<TransaccionJson, "orden" | "parametros">,
    campos: Record<string, Campo<unknown>>,
  ) => {
    const parametros: Record<string, ValorJson> = {};
    for (const [k, c] of Object.entries(campos)) {
      parametros[k] = valorJson(c);
      if (c.pendiente === true) pendientes.push(`${t.sp}.${k} — ${c.motivo}`);
    }
    transacciones.push({ orden: transacciones.length + 1, ...t, parametros });
  };

  /* TRAN 1 · por logotipo nuevo: el alta y sus hilos. */
  for (const { logotipo, alta } of e.altas) {
    const { cve_logotipo: _salida, ...entrada } = alta.parametros;
    agregar(
      { transaccion: 1, sp: "Spu_SolLogInsertaNvoLog", paso: "solicitud", logotipo },
      entrada as Record<string, Campo<unknown>>,
    );
    agregar(
      { transaccion: 1, sp: "Spu_SolLogInsertaHilos", paso: "hilos", logotipo },
      {
        cve_sucursal: alta.parametros.cve_sucursal,
        xmlHilos: alta.hilos.xml,
        imagen:
          alta.imagen.pendiente === true
            ? alta.imagen
            : { valor: `JPG ${alta.imagen.valor.anchoPx}×${alta.imagen.valor.altoPx} (base64)` },
      },
    );
  }

  /* TRAN 1 · por logotipo de otra sucursal: la solicitud de recodificación
   * (recodificacion.ts). Su clave de salida es la que lleva el pedido. */
  const elecciones = e.estado.partidas.flatMap((p) =>
    renglonesPorGrupo(p.renglones).flatMap((r) =>
      Object.values(r.elecciones).filter((x) => !x.sinPosicion),
    ),
  );
  /* Una por logotipo; la que ya existe en la sucursal (`claveExistente`) no se
   * pide otra vez ni se cobra (cargosDeRecodificacion la omite). Cargo:
   * digitalización LG012A/LG013A (Diego, 2026-10-16). Sin escritura al NT:
   * la solicitud viaja sólo en este JSON, declarada en `escritura`. */
  for (const c of cargosDeRecodificacion(elecciones)) {
    const r = elecciones.find(
      (x) => x.recodificar?.cveLogo.trim().toUpperCase() === c.cveLogo.toUpperCase(),
    )?.recodificar;
    agregar(
      { transaccion: 1, sp: SP_RECODIFICACION, paso: "recodificacion", logotipo: c.cveLogo },
      solicitudDeRecodificacion(r ?? { cveLogo: c.cveLogo, deSucursal: c.deSucursal }),
    );
  }

  /* TRAN 2 · el pedido. */
  const pedido = pedidoDelPlan(e);
  agregar(
    { transaccion: 2, sp: "spu_Pedidos_Ins_Upd", paso: "pedido" },
    pedido.parametros as Record<string, Campo<unknown>>,
  );

  return {
    simulacion: true,
    sucursal: sucursalDelEnvio(),
    envio: envioPedidoPvDelPlan(e),
    anterior: NOTA_ANTERIOR,
    transacciones,
    pendientes,
  };
}

/** El texto exacto que se muestra y se copia: JSON válido, sangría de 2. */
export function textoJsonDelPlan(plan: PlanJson): string {
  /* El `json` que se copia va con las llaves que lee el SP vivo (camelCase,
   * Sistemas 2026-10-13): se pega tal cual en `EXEC Usp_InsPedidoPv`.
   * Cada proceso lleva su `_explicacion` como primera llave (Diego,
   * 2026-10-22, `explicacion-del-plan.ts`); al enviar se quita. */
  const json = aLlavesDelSp(plan.envio.json);
  return JSON.stringify(
    {
      [LLAVE_EXPLICACION]: EXPLICACION_DEL_PLAN,
      ...plan,
      envio: {
        [LLAVE_EXPLICACION]: EXPLICACION_DEL_ENVIO,
        ...plan.envio,
        json: { [LLAVE_EXPLICACION]: explicacionDelJson(json), ...conExplicacionPorNodo(json) },
      },
      transacciones: plan.transacciones.map((t) => ({
        [LLAVE_EXPLICACION]: explicacionDeTransaccion(t),
        ...t,
      })),
    },
    null,
    2,
  );
}
