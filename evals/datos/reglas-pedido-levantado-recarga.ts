import type { Partida } from "@/lib/calculo";
import {
  guardarPorEnviar,
  leerPorEnviar,
  marcarEnviado,
  olvidarPorEnviar,
  queHacerAlRetomar,
  LLAVE_POR_ENVIAR,
  type Almacen,
  type PedidoPorEnviar,
} from "@/lib/pedido-levantado";
import { borradorVigente } from "@/lib/borrador";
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
comprobar(
  "pendiente no caduca (una semana después sigue)",
  leerPorEnviar(a, 7 * 86_400_000) !== null,
);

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
comprobar("a las 7 h sigue vigente", borradorVigente({ en: 0 }, 7 * 3_600_000));
comprobar("a las 8 h y un segundo ya no", !borradorVigente({ en: 0 }, 8 * 3_600_000 + 1_000));

console.log(
  fallas === 0 ? "\nPedido levantado tras recarga: todas pasan.\n" : `\n${fallas} fallas.\n`,
);
process.exit(fallas === 0 ? 0 : 1);
