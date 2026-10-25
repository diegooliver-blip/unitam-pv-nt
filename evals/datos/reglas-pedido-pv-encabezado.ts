import { redondear, redondear4, sumar } from "@/lib/centavos";
import { seccionEncabezado } from "@/lib/erp/pedido-pv/encabezado";
import type { RegistroDePedido } from "@/server/pedidos/repositorio";

/* EL ENCABEZADO DE Usp_InsPedidoPv (`pvpedidos`) · casos reales de PRUEBAS
 * (auditoría 2026-10-08): 249.13 → 39.8608 → 288.99; 100.86 → 16.1376 →
 * 117.00; 8017.25 → 1282.76 → 9300.01. Los registros se arman a mano con la
 * forma que guarda el servidor (`calculadoDelRegistro`). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

type Op = {
  subtotal: number;
  apartado?: number;
  lista?: string;
  lista2?: string;
  todoMC?: boolean;
  recorte?: boolean;
  plazo?: string;
  registrado?: boolean;
  clave?: string;
  cargos?: number;
  ivaNt?: number;
};

function registro(o: Op): RegistroDePedido {
  const sub = o.subtotal;
  const cargos = o.cargos ?? 0;
  const iva = redondear(sub * 0.16);
  const total = sumar(sub, iva);
  const precio = redondear(sub - cargos);
  const renglon = (lista: string, precioUnitario: number) => ({
    partidaId: "par1",
    partidaOrdinal: 1,
    renglonOrdinal: 1,
    modelo: "BAISTCBA6830U",
    lista,
    sku: "BAISTCBA6830U-44",
    talla: "44",
    cantidad: 1,
    precioUnitario,
    origenDelPrecio: "vivo",
    bordados: [],
  });
  const renglones = o.lista2
    ? [renglon(o.lista ?? "MENUDEO", precio - 1), { ...renglon(o.lista2, 1), renglonOrdinal: 2 }]
    : [renglon(o.lista ?? "MENUDEO", precio)];
  return {
    solicitud: {
      cliente: { clave: o.clave ?? "C000123", registrado: o.registrado ?? true },
      condicionPago: o.plazo ?? "CONTADO",
      opciones: { todoMC: o.todoMC ?? false, incluirLogo: true },
      partidas: [
        {
          renglones: renglones.map(() => ({
            manga: "Original",
            recorte: o.recorte ?? false,
            bordados: [],
          })),
        },
      ],
    },
    calculado: {
      montos: {
        moneda: "MXN",
        subtotalPrendas: precio,
        subtotalBordados: 0,
        cargos,
        subtotal: sub,
        tasaIva: 0.16,
        iva,
        ivaNt: o.ivaNt ?? redondear4(sub * 0.16),
        total,
        anticipoMinimo: redondear(total / 2),
        apartado: o.apartado ?? redondear(total / 2),
        quedaADeber: 0,
        metodoPago: "PUE",
        origen: "servidor",
      },
      renglones,
      pagos: [],
    },
  } as unknown as RegistroDePedido;
}

const enc = (o: Op) => seccionEncabezado({ registro: registro(o) });
const tiene = (r: ReturnType<typeof enc>, campo: string) =>
  r.pendientes.some((p) => p.campo === `pvpedidos.${campo}`);

console.log("\nMontos reales de PRUEBAS");
for (const [sub, iva, total] of [
  [249.13, 39.8608, 288.99],
  [100.86, 16.1376, 117.0],
  [8017.25, 1282.76, 9300.01],
] as const) {
  const r = enc({ subtotal: sub });
  comprobar(
    `${sub} → iva ${iva} → total ${total}`,
    r.datos.subtotal === sub && r.datos.iva === iva && r.datos.total === total,
    JSON.stringify({ s: r.datos.subtotal, i: r.datos.iva, t: r.datos.total }),
  );
  comprobar(`${sub}: sin pendientes`, r.pendientes.length === 0, JSON.stringify(r.pendientes));
}

console.log("\nFijos de Diego");
const base = enc({ subtotal: 249.13 });
comprobar("cve_sucursal = PRUEBAS", base.datos.cve_sucursal === "PRUEBAS");
comprobar(
  "agente = qgenera = JBARRIOS",
  base.datos.agente === "JBARRIOS" && base.datos.qgenera === "JBARRIOS",
);
comprobar("facturado = null", base.datos.facturado === null && "facturado" in base.datos);
comprobar("cve_cte del cliente", base.datos.cve_cte === "C000123");
comprobar("plazo = condición de pago", base.datos.plazo === "CONTADO");
comprobar(
  "cve_lp = ID del ERP de la lista de prendas",
  base.datos.cve_lp === "MENUDEO",
  String(base.datos.cve_lp),
);
comprobar("mc = N sin manga corta", base.datos.mc === "N");
comprobar("mc = S con todo MC", enc({ subtotal: 249.13, todoMC: true }).datos.mc === "S");
comprobar(
  "mc = S con un corte de manga",
  enc({ subtotal: 249.13, recorte: true }).datos.mc === "S",
);
comprobar(
  "MEDIO MAYOREO viaja como su ID del ERP",
  enc({ subtotal: 249.13, lista: "MEDIO MAYOREO" }).datos.cve_lp === "MED MAYORE",
);

console.log("\nBloqueos (pendientes)");
const sobre = enc({ subtotal: 249.13, apartado: 289 });
comprobar("apartado > total bloquea", tiene(sobre, "monto_apartado"));
const cero = enc({ subtotal: 249.13, apartado: 0 });
comprobar("apartado 0 bloquea", tiene(cero, "monto_apartado"));
comprobar(
  "apartado = total pasa",
  !tiene(enc({ subtotal: 249.13, apartado: 288.99 }), "monto_apartado"),
);
const sinPlazo = enc({ subtotal: 249.13, plazo: "  " });
comprobar(
  "sin plazo → null + pendiente",
  sinPlazo.datos.plazo === null && tiene(sinPlazo, "plazo"),
);
const sinCte = enc({ subtotal: 249.13, registrado: false, clave: "" });
comprobar(
  "cliente nuevo sin clave → null + pendiente",
  sinCte.datos.cve_cte === null && tiene(sinCte, "cve_cte"),
);
/* Cliente nuevo con clave válida: el bridge lo da de alta antes del pedido
 * (spu_GuardaCliente, alta-cliente.ts) y el pedido cuelga de esa clave. */
const cteNuevo = enc({ subtotal: 249.13, registrado: false, clave: "juana-1", plazo: "" });
comprobar(
  "cliente nuevo con clave → su clave, sin pendiente, plazo CONTADO (spu_GuardaCliente.sql:113)",
  cteNuevo.datos.cve_cte === "JUANA-1" &&
    !tiene(cteNuevo, "cve_cte") &&
    cteNuevo.datos.plazo === "CONTADO",
);
const dosListas = enc({ subtotal: 249.13, lista2: "MAYOREO" });
comprobar(
  "dos listas de prenda → null + pendiente",
  dosListas.datos.cve_lp === null && tiene(dosListas, "cve_lp"),
);
comprobar(
  "los cargos ya no se avisan en bloque en el encabezado (la digitalización viaja como partida; armar.ts concilia)",
  !enc({ subtotal: 249.13, cargos: 120 }).pendientes.some((p) =>
    /express, recorte, digitalización/.test(p.motivo),
  ),
);
comprobar(
  "ivaNt del servidor distinto → pendiente",
  tiene(enc({ subtotal: 249.13, ivaNt: 39.86 }), "iva"),
);

console.log("\nredondear4 al par (decimal.Round de .NET)");
comprobar("0.00005 → 0", redondear4(0.00005) === 0);
comprobar("0.00015 → 0.0002", redondear4(0.00015) === 0.0002);
comprobar("39.8608 se queda", redondear4(249.13 * 0.16) === 39.8608);

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
if (fallas > 0) process.exit(1);
