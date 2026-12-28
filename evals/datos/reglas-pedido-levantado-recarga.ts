import type { Partida } from "@/lib/calculo";
import {
  avisoDeCaducado,
  caducidadDelPendiente,
  guardarPorEnviar,
  leerCaducado,
  LLAVE_CADUCADO,
  olvidarCaducado,
  olvidarSiYaSeEnvio,
  leerPorEnviar,
  marcarEnviado,
  olvidarPorEnviar,
  queHacerAlRetomar,
  esDeEstaCuenta,
  LLAVE_POR_ENVIAR,
  type Almacen,
  type PedidoPorEnviar,
} from "@/lib/pedido-levantado";
import { borradorVigente } from "@/lib/borrador";
import { fijarIdentidad } from "@/lib/erp/identidad";
import { readFileSync } from "node:fs";
import {
  debeRecargar,
  esFallaDeChunk,
  VENTANA_SIN_SEGUNDA_RECARGA_MS,
} from "@/lib/recarga-por-chunk";

/* El pedido levantado sobrevive a la recarga (bitácora 27-oct: PB 10606 se
 * rehízo porque se perdió al recargar). Se retoma con su llave; con folio PB
 * no se reenvía; sin él se reenvía con LA MISMA llave. Y un chunk viejo tras
 * un deploy recarga una sola vez. Módulos: `pedido-levantado.ts`,
 * `recarga-por-chunk.ts`. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

function almacenEnMemoria(): Almacen & { datos: Map<string, string> } {
  const datos = new Map<string, string>();
  return {
    datos,
    getItem: (k) => datos.get(k) ?? null,
    setItem: (k, v) => void datos.set(k, v),
    removeItem: (k) => void datos.delete(k),
  };
}

const PNG = `data:image/png;base64,${"A".repeat(200)}`;
const partida = {
  id: "p1",
  renglones: [
    { elecciones: { pecho: { arte: { png: PNG, proceso: { foto: PNG } } } } },
    { elecciones: { espalda: { arte: { png: PNG } } } },
  ],
} as unknown as Partida;

const base: Omit<PedidoPorEnviar, "v" | "en"> = {
  llave: "llave-123",
  folio: "EV000000000000001",
  levantado: null,
  pedido: {
    encabezado: { cliente: "CLIENTE DE PRUEBA" } as never,
    opciones: {} as never,
    partidas: [partida],
    entrega: {} as never,
    observaciones: "",
    pagos: [],
    firma: "data:image/png;base64,FIRMA",
  },
  envio: { estado: "pendiente" },
};

console.log("\nRetomar tras recarga");
const a = almacenEnMemoria();
comprobar("se guarda al levantar", guardarPorEnviar(base, a, 1_000));
const r = leerPorEnviar(a, 2_000);
comprobar("se lee de vuelta", r !== null);
comprobar("con la misma llave", r?.llave === "llave-123", r?.llave);
comprobar("con el mismo folio", r?.folio === base.folio);
comprobar("con la firma con que se confirmó", r?.pedido.firma === base.pedido.firma);
const disco = a.datos.get(LLAVE_POR_ENVIAR) ?? "";
comprobar(
  "el arte va UNA vez en la tabla artes",
  disco.split(PNG).length - 1 === 1,
  `${disco.split(PNG).length - 1} veces`,
);
comprobar("sin arte.proceso en el disco", !disco.includes('"proceso"'));
const p0 = r?.pedido.partidas[0] as unknown as {
  renglones: { elecciones: Record<string, { arte: { png: string } }> }[];
};
comprobar(
  "el arte vuelve exacto",
  p0?.renglones[0]?.elecciones.pecho?.arte.png === PNG &&
    p0?.renglones[1]?.elecciones.espalda?.arte.png === PNG,
);

console.log("\nSin folio PB: se reenvía con la MISMA llave");
const q1 = r ? queHacerAlRetomar(r) : null;
comprobar(
  "acción reenviar con llave-123",
  q1?.accion === "reenviar" && q1.llave === "llave-123",
  JSON.stringify(q1),
);
/* CADUCIDAD DURA DEL PENDIENTE (2026-12-14 · seguridad): antes no caducaba
 * nunca y la firma del cliente se quedaba en la tablet compartida. */
{
  const H = 3_600_000;
  const en = r!.en;
  comprobar("pendiente sigue a las 71 h", leerPorEnviar(a, en + 71 * H) !== null);
  comprobar(
    "sin aviso mientras falte más de un día",
    caducidadDelPendiente(r!, en + 40 * H).aviso === null,
  );
  const cerca = caducidadDelPendiente(r!, en + 60 * H);
  comprobar(
    "desde 24 h antes la pantalla lo dice, con las horas que faltan",
    cerca.aviso != null && /En 12 horas se borra de esta tablet/.test(cerca.aviso),
    String(cerca.aviso),
  );
  comprobar(
    "ya enviado no avisa de caducidad",
    caducidadDelPendiente({ en, envio: { estado: "enviado", serie: "PB", folio: 1 } }, en + 70 * H)
      .aviso === null,
  );
  /* Sobre una copia, para no tirar el pendiente que usan las reglas de abajo. */
  const copia = new Map<string, string>();
  const b: Almacen = {
    getItem: (k) => copia.get(k) ?? null,
    setItem: (k, v) => void copia.set(k, v),
    removeItem: (k) => void copia.delete(k),
  };
  copia.set(LLAVE_POR_ENVIAR, a.getItem(LLAVE_POR_ENVIAR)!);
  comprobar(
    "a las 73 h el pendiente se retira",
    leerPorEnviar(b, en + 73 * H) === null && b.getItem(LLAVE_POR_ENVIAR) === null,
  );
  const c = leerCaducado(b);
  const constancia = b.getItem(LLAVE_CADUCADO) ?? "";
  comprobar(
    "nunca callado: queda una constancia con el folio, quién y cuándo",
    c != null &&
      c.folio === r!.folio &&
      c.en === en &&
      /se borró de esta tablet/.test(avisoDeCaducado(c)),
    constancia,
  );
  comprobar(
    "la constancia no lleva firma, partidas ni datos del cliente",
    !/firma|partidas|encabezado|data:image/.test(constancia) && constancia.length < 400,
    constancia,
  );
  olvidarCaducado(b);
  comprobar("la constancia se retira al darla por vista", leerCaducado(b) === null);
  /* Si la constancia no se puede escribir, el pedido NO se borra. */
  copia.set(LLAVE_POR_ENVIAR, a.getItem(LLAVE_POR_ENVIAR)!);
  const sinCupo: Almacen = {
    ...b,
    setItem: () => {
      throw new Error("QuotaExceededError");
    },
  };
  comprobar(
    "sin poder dejar constancia, el pendiente no se borra",
    leerPorEnviar(sinCupo, en + 73 * H) !== null,
  );
  /* Lo de arriba se guardó con un reloj de prueba (1970). Lo que sigue usa el
   * reloj real (`marcarEnviado`), así que el pendiente se vuelve de hoy. */
  a.datos.set(
    LLAVE_POR_ENVIAR,
    JSON.stringify({ ...JSON.parse(a.datos.get(LLAVE_POR_ENVIAR)!), en: Date.now() }),
  );
}

console.log("\nConfirmado por el ERP: la firma sale del disco; al salir, lo enviado se va");
{
  const copia = new Map<string, string>();
  const b: Almacen = {
    getItem: (k) => copia.get(k) ?? null,
    setItem: (k, v) => void copia.set(k, v),
    removeItem: (k) => void copia.delete(k),
  };
  /* Recién levantado (el de arriba se guardó con un reloj de prueba). */
  copia.set(
    LLAVE_POR_ENVIAR,
    JSON.stringify({ ...JSON.parse(a.getItem(LLAVE_POR_ENVIAR)!), en: Date.now() }),
  );
  const antes = leerPorEnviar(b);
  olvidarSiYaSeEnvio(b);
  comprobar("al salir, un PENDIENTE se queda (no se pierde un pedido)", leerPorEnviar(b) !== null);
  marcarEnviado(antes!.llave, { estado: "enviado", serie: "PB", folio: 7 }, b);
  const ya = leerPorEnviar(b);
  comprobar(
    "al confirmar el ERP, la firma del cliente ya no está en el disco",
    antes?.pedido.firma != null && ya?.envio.estado === "enviado" && ya.pedido.firma === null,
    `antes ${antes?.pedido.firma ? "con" : "sin"} firma · después ${JSON.stringify(ya?.pedido.firma)?.slice(0, 30)}`,
  );
  olvidarSiYaSeEnvio(b);
  comprobar("al salir, el ya ENVIADO se va de la tablet", b.getItem(LLAVE_POR_ENVIAR) === null);
  const sesion = readFileSync("src/lib/sesion.ts", "utf8");
  comprobar(
    /* 2026-12-28 (comentario 9): el BORRADOR ya no se va con la sesión; lo
     * enviado sí. `reglas-retomar-borrador.ts` cuida lo del borrador. */
    "«Cerrar sesión» y la sesión vencida limpian lo enviado (el borrador se queda)",
    /escribir\(null\);\s*if \(!opciones\.porRechazo\) limpiarLoDelCliente\(\);/.test(sesion) &&
      /alRechazarLaSesion\(\(\) => cerrarSesion\(\{ porRechazo: true \}\)\)/.test(sesion) &&
      /if \(sesionVencida\(crudo, Date\.now\(\)\)\) \{\s*retirarVencida\(\);/.test(sesion) &&
      /if \(borraElBorrador\("cerrar-sesion"\)\) olvidarBorrador\(\);\s*olvidarSiYaSeEnvio\(\);/.test(
        sesion,
      ),
  );
}

console.log("\nCon folio PB: NO se reenvía");
marcarEnviado("otra-llave", { estado: "enviado", serie: "PB", folio: 1 }, a);
comprobar(
  "la respuesta de otra llave no marca este pedido",
  leerPorEnviar(a)?.envio.estado === "pendiente",
);
marcarEnviado("llave-123", { estado: "enviado", serie: "PB", folio: "0010630" }, a);
const r2 = leerPorEnviar(a);
const q2 = r2 ? queHacerAlRetomar(r2) : null;
comprobar(
  "acción mostrar-folio PB 10630",
  q2?.accion === "mostrar-folio" && q2.folioPv === "PB 10630",
  JSON.stringify(q2),
);

/* ── EL PENDIENTE ES DE QUIEN LO LEVANTÓ (2026-12-09) ─────────────────────
 * Con `Usp_InsPedidoPv` v4.8 el pedido queda en la sucursal de la cuenta y el
 * JSON se arma con la sesión abierta: un pendiente no se manda solo con la
 * cuenta de quien entre después. */
console.log("\nPendiente de otra cuenta: no se manda solo");
{
  const b = almacenEnMemoria();
  fijarIdentidad({ usuario: "MLOPEZ", esAgente: true, sucursal: "REYNOSA", envioReal: true });
  guardarPorEnviar({ ...base, llave: "llave-reynosa" }, b);
  const g = leerPorEnviar(b)!;
  comprobar(
    "al guardar queda quién lo levantó y en qué sucursal",
    g.de?.usuario === "MLOPEZ" && g.de.agente === "MLOPEZ" && g.de.sucursal === "REYNOSA",
    JSON.stringify(g.de),
  );
  comprobar("la misma cuenta: se reenvía", queHacerAlRetomar(g).accion === "reenviar");
  comprobar("esDeEstaCuenta con la misma sesión", esDeEstaCuenta(g));

  fijarIdentidad({ usuario: "JPEREZ", esAgente: true, sucursal: "NORTE", envioReal: true });
  const q = queHacerAlRetomar(leerPorEnviar(b)!);
  comprobar("otra cuenta: NO se reenvía", q.accion === "esperar-a-su-cuenta", JSON.stringify(q));
  comprobar(
    "dice de quién es, en qué sucursal y que esa persona inicie sesión",
    q.accion === "esperar-a-su-cuenta" &&
      q.aviso.includes("MLOPEZ") &&
      q.aviso.includes("REYNOSA") &&
      /debe iniciar sesión/.test(q.aviso) &&
      !/carrito/i.test(q.aviso),
    q.accion === "esperar-a-su-cuenta" ? q.aviso : "",
  );

  fijarIdentidad({ usuario: "MLOPEZ", esAgente: true, sucursal: "NORTE", envioReal: true });
  comprobar(
    "la misma persona en OTRA sucursal: tampoco se manda solo",
    queHacerAlRetomar(leerPorEnviar(b)!).accion === "esperar-a-su-cuenta",
  );
  fijarIdentidad({ usuario: "MLOPEZ", esAgente: true, sucursal: "REYNOSA", envioReal: false });
  comprobar(
    "levantado para REYNOSA y la sesión ahora escribiría en PRUEBAS: no se manda solo",
    queHacerAlRetomar(leerPorEnviar(b)!).accion === "esperar-a-su-cuenta",
  );

  /* Marcar enviado conserva al dueño aunque lo anote otra sesión. */
  fijarIdentidad({ usuario: "JPEREZ", esAgente: true, sucursal: "NORTE", envioReal: true });
  marcarEnviado("llave-reynosa", { estado: "enviado", serie: "RY", folio: 7 }, b);
  comprobar("marcar enviado no cambia de dueño", leerPorEnviar(b)?.de?.usuario === "MLOPEZ");

  /* Un pendiente viejo (sin `de`) no coincide con nadie. */
  const c = almacenEnMemoria();
  guardarPorEnviar({ ...base, llave: "llave-vieja", de: null }, c);
  const viejo = JSON.parse(c.datos.get(LLAVE_POR_ENVIAR)!) as Record<string, unknown>;
  delete viejo.de;
  c.datos.set(LLAVE_POR_ENVIAR, JSON.stringify(viejo));
  const qv = queHacerAlRetomar(leerPorEnviar(c)!);
  comprobar(
    "pendiente viejo sin dueño: no coincide, no se manda solo y dice avisar a Sistemas",
    qv.accion === "esperar-a-su-cuenta" && /Sistemas/.test(qv.aviso),
    JSON.stringify(qv),
  );
  marcarEnviado("llave-vieja", { estado: "enviado", serie: "PB", folio: 9 }, c);
  comprobar("a un pendiente viejo no se le inventa dueño", leerPorEnviar(c)?.de == null);
  fijarIdentidad(null);

  const caja = readFileSync("src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx", "utf8");
  comprobar(
    "la caja del envío pregunta queHacerAlRetomar y bloquea el envío de otra cuenta",
    caja.includes("queHacerAlRetomar") &&
      caja.includes("envio-pv-de-otra-cuenta") &&
      caja.includes("reintentarSirve && !deOtraCuenta"),
  );
  const prov = readFileSync("src/lib/pedido-erp.tsx", "utf8");
  comprobar(
    "al retomar, el vendedor es el de quien lo levantó",
    prov.includes("agente: r.de?.agente || agenteDeLaSesion()"),
  );
}
comprobar("ya enviado caduca a las 8 h", leerPorEnviar(a, Date.now() + 9 * 3_600_000) === null);

console.log("\nLo que no se entiende no se retoma");
const b = almacenEnMemoria();
b.setItem(LLAVE_POR_ENVIAR, "{no es json");
comprobar("JSON roto → nada", leerPorEnviar(b) === null);
b.setItem(LLAVE_POR_ENVIAR, JSON.stringify({ v: 99, llave: "x" }));
comprobar("versión ajena → nada, y se borra", leerPorEnviar(b) === null && b.datos.size === 0);
guardarPorEnviar(base, b);
olvidarPorEnviar(b);
comprobar("«Siguiente cliente» lo olvida", leerPorEnviar(b) === null);
comprobar(
  "sin almacenamiento no truena",
  leerPorEnviar(null) === null && !guardarPorEnviar(base, null),
);

console.log("\nChunk viejo tras deploy: recarga UNA vez");
comprobar(
  "Chrome",
  esFallaDeChunk(new TypeError("Failed to fetch dynamically imported module: /assets/x.js")),
);
comprobar("Firefox", esFallaDeChunk(new Error("error loading dynamically imported module")));
comprobar("Safari", esFallaDeChunk(new TypeError("Importing a module script failed.")));
comprobar("otro error no es de chunk", !esFallaDeChunk(new Error("Cannot read properties")));
comprobar("primera vez recarga", debeRecargar(null, 10_000));
comprobar("otra falla al momento NO recarga (sin bucle)", !debeRecargar(10_000, 20_000));
comprobar(
  "pasado el minuto, otro deploy sí recarga",
  debeRecargar(10_000, 10_000 + VENTANA_SIN_SEGUNDA_RECARGA_MS + 1),
);

console.log("\n«Así se va a bordar» sobrevive a la recarga (auditoría 2026-11)");
{
  const PUNTADA = `data:image/png;base64,${"P".repeat(200)}`;
  const FOTO = `data:image/png;base64,${"F".repeat(200)}`;
  const conBordar = {
    id: "p2",
    renglones: [
      {
        elecciones: {
          pecho: {
            arte: {
              png: PNG,
              imagenAlNt: "bordar",
              proceso: { recibida: FOTO, recortada: PNG, conPuntada: PUNTADA },
            },
          },
          espalda: {
            arte: { png: PNG, proceso: { recibida: FOTO, recortada: PNG, conPuntada: PUNTADA } },
          },
        },
      },
    ],
  } as unknown as Partida;
  const pedido = { ...base, pedido: { ...base.pedido, partidas: [conBordar] } };
  const m = almacenEnMemoria();
  comprobar("se guarda", guardarPorEnviar(pedido, m, 1_000));
  const leido = leerPorEnviar(m, 2_000);
  const el = leido?.pedido.partidas[0]?.renglones[0]?.elecciones as unknown as Record<
    string,
    { arte?: { proceso?: { conPuntada?: string } } }
  >;
  comprobar(
    "el logotipo «bordar» conserva su vista con puntada (la imagen que se firmó)",
    el?.pecho?.arte?.proceso?.conPuntada === PUNTADA,
  );
  comprobar("el que no eligió «bordar» sigue sin proceso", !el?.espalda?.arte?.proceso);

  /* Sin cuota para la copia con puntada: se guarda sin ella, no se pierde. */
  let intentos = 0;
  const chica: Almacen = {
    getItem: (k) => m.getItem(k),
    removeItem: (k) => m.removeItem(k),
    setItem: (k, v) => {
      intentos += 1;
      if (v.includes(PUNTADA)) throw new Error("QuotaExceededError");
      m.setItem(k, v);
    },
  };
  comprobar(
    "sin cuota para la puntada, se guarda sin ella",
    guardarPorEnviar(pedido, chica, 1_000),
  );
  comprobar("fueron dos intentos", intentos === 2, String(intentos));
  const sinCupo: Almacen = {
    ...chica,
    setItem: () => {
      throw new Error("QuotaExceededError");
    },
  };
  comprobar(
    "sin cuota en absoluto, devuelve false (el comprobante avisa)",
    !guardarPorEnviar(pedido, sinCupo, 1_000),
  );
}

console.log("\nEl borrador ofrecido caduca aunque esté en memoria (auditoría 2026-11)");
/* 2026-12-28 (comentario 9): de 8 h a 72 h; tras apagar en la noche sigue. */
comprobar("a las 16 h sigue vigente", borradorVigente({ en: 0 }, 16 * 3_600_000));
comprobar("a las 72 h y un segundo ya no", !borradorVigente({ en: 0 }, 72 * 3_600_000 + 1_000));

console.log(
  fallas === 0 ? "\nPedido levantado tras recarga: todas pasan.\n" : `\n${fallas} fallas.\n`,
);
process.exit(fallas === 0 ? 0 : 1);
