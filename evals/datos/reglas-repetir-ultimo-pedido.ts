import { readFileSync } from "node:fs";
import {
  deshacerCopia,
  esCancelada,
  folioVisible,
  loQueSePierde,
  mensajeDeFalla,
  resumenDeCopia,
  textoDeFranja,
  textoDeLoQueEntra,
  ultimaCompraVigente,
} from "@/lib/repetir-ultimo-pedido";
import { crearClienteApi } from "@/server/erp/cliente-api.server";
import { TIMEOUT_POR_RECURSO_MS } from "@/lib/erp/bridge-cliente";
import { z } from "zod";
import type { CompraAnterior } from "@/lib/erp/contrato-bridge";

/* «REPETIR ÚLTIMO PEDIDO» (Diego, 2026-11-12) · el acceso a la copia fiel.
 * Corre: npx tsx evals/datos/reglas-repetir-ultimo-pedido.ts */

let fallas = 0;
function comprobar(nombre: string, ok: boolean) {
  console.log(`${ok ? "  ok " : "  XX "} ${nombre}`);
  if (!ok) fallas++;
}

const compra = (folio: string, fecha: string, estatus = "Surtido"): CompraAnterior => ({
  serie: "PB",
  folio,
  sucursal: "NORTE",
  fecha,
  total: 100,
  status: "S",
  estatus,
  piezas: 3,
  modelos: [],
});

/* 1 · La última vigente: la más reciente, saltando la cancelada. */
const lista = [
  compra("000120", "2026-10-01T10:00:00"),
  compra("000140", "2026-11-10T10:00:00", "Cancelado"),
  compra("000130", "2026-11-01T10:00:00"),
];
comprobar("la última vigente salta la cancelada", ultimaCompraVigente(lista)?.folio === "000130");
comprobar(
  "sin orden: elige por fecha, no por posición",
  ultimaCompraVigente([...lista].reverse())?.folio === "000130",
);
comprobar(
  "todas canceladas → null",
  ultimaCompraVigente([compra("1", "2026-01-01", "CANCELADA")]) === null,
);
comprobar("lista vacía → null", ultimaCompraVigente([]) === null);
comprobar("esCancelada no confunde «Surtido»", !esCancelada({ estatus: "Surtido" }));
comprobar("folio visible sin ceros", folioVisible(compra("000130", "")) === "PB130");

/* 2 · La confirmación dice qué entra y qué no. */
const r = resumenDeCopia(2, [
  { renglon: "Camisa 13", motivo: "descontinuado", nivel: "fuera" },
  { renglon: "Pantalón", motivo: "sin nivel" },
  { renglon: "Logo", motivo: "volver a generar", nivel: "info" },
]);
comprobar("entran 2", r.entran === 2);
comprobar("no entran: «fuera» y sin nivel", r.noEntran.length === 2);
comprobar("para revisar: sólo «info»", r.revisar.length === 1);
comprobar(
  "reemplazar cuenta prendas y piezas que se pierden",
  JSON.stringify(
    loQueSePierde([{ renglones: [{ cantidad: 2 }, { cantidad: 3 }] }, { renglones: [] }]),
  ) === JSON.stringify({ prendas: 2, piezas: 5 }),
);

/* 3 · Deshacer quita TODO lo de la copia y nada más (hallazgo 56). */
const a = { id: "a" },
  b = { id: "b" },
  c1 = { id: "c1" },
  c2 = { id: "c2" },
  d = { id: "d" };
const agregada = deshacerCopia([a, c1, c2, d], { ids: ["c1", "c2"], antes: null });
comprobar(
  "agregar → deshacer deja lo de antes y lo agregado después",
  agregada.map((p) => p.id).join() === "a,d",
);
const reemplazada = deshacerCopia([c1, c2, d], { ids: ["c1", "c2"], antes: [a, b] });
comprobar(
  "reemplazar → deshacer regresa lo de antes",
  reemplazada.map((p) => p.id).join() === "a,b,d",
);

/* 4 · Mensajes y franja (hallazgos 68 y 93). */
comprobar("404 dice que no la encontró", /no encontró/.test(mensajeDeFalla("no-existe")));
comprobar("sin respuesta ofrece Reintentar", /Reintentar/.test(mensajeDeFalla("sin-respuesta")));
comprobar(
  "franja con avisos",
  textoDeFranja("PB130", 3) === "Copiado de PB130 · 3 cosas por revisar",
);
comprobar("franja con uno", textoDeFranja("PB130", 1) === "Copiado de PB130 · 1 cosa por revisar");
/* NV-2 (bitácora 2026-12-04): «Entran 1 prenda (1 pieza)» no repite. */
comprobar("una prenda, una pieza: una sola forma", textoDeLoQueEntra(1, 1) === "Entra 1 prenda");
comprobar("tres y tres: sin paréntesis", textoDeLoQueEntra(3, 3) === "Entran 3 prendas");
comprobar("una prenda, cinco piezas", textoDeLoQueEntra(1, 5) === "Entra 1 prenda (5 piezas)");
comprobar("dos prendas, cinco piezas", textoDeLoQueEntra(2, 5) === "Entran 2 prendas (5 piezas)");

/* 5 · Código: un solo vuelo, la franja en Armar, generado nunca true. */
const ui = readFileSync("src/components/flujo/ComprasAnteriores.tsx", "utf8");
comprobar("el toque doble se corta con un ref en vuelo", /enVuelo\.current\) return/.test(ui));
comprobar("la copia nunca marca generado", !/generado:\s*true/.test(ui));
comprobar(
  "la franja se monta en Armar (sobrevive a abrir prenda y cambiar de paso)",
  /<FranjaDeCopia \/>/.test(readFileSync("src/components/momentos/Armar.tsx", "utf8")),
);
comprobar(
  "los avisos viven en el pedido",
  /copiaDeCompra/.test(readFileSync("src/lib/pedido-erp.tsx", "utf8")),
);

/* 6 · Hallazgo 41: el reintento del servidor cabe en su tope, y el navegador
 *     espera más que el servidor. */
async function topes() {
  const tope = 300;
  let llamadas = 0;
  const llamarApi = crearClienteApi({
    env: { ERP_API_URL: "http://127.0.0.1:9", ERP_API_KEY: "x" },
    registrar: () => {},
    fetch: ((_u: string, init: RequestInit) => {
      llamadas++;
      /* Primer intento: falla de red tras 250 ms; el segundo se cuelga. */
      return new Promise((_ok, mal) => {
        if (llamadas === 1) setTimeout(() => mal(new TypeError("red")), 250);
        init.signal?.addEventListener("abort", () => mal(new DOMException("x", "AbortError")));
      });
    }) as unknown as typeof fetch,
  });
  const t0 = Date.now();
  await llamarApi("/clientes/X/pedidos", { esquema: z.unknown(), timeoutMs: tope }).catch(
    () => null,
  );
  const ms = Date.now() - t0;
  comprobar(`red + reintento no pasan del tope (${ms} ms ≤ ${tope + 150})`, ms <= tope + 150);
  comprobar("pedido: navegador (9,5 s) > servidor (8 s)", TIMEOUT_POR_RECURSO_MS.pedido > 8000);
}

void topes().then(() => {
  console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
  process.exit(fallas === 0 ? 0 : 1);
});
