/**
 * Avisos de existencia por talla (estado-de-talla.ts R12 · Diego 2026-10-06,
 * docs/DEFINIDO-POR-DIEGO.md «Tallas limpias y avisos de existencia»).
 * Los cuatro casos de su pedido, con las cifras de su ejemplo (sintéticas).
 */
import type { TallaDelErp } from "@/lib/erp/contrato-bridge";
import {
  AVISO_MAYOREO,
  AVISO_SOLO_COTIZACION,
  CANTIDAD_MAYOREO,
  avisosDeTalla,
  estadoDeCapturaDeTalla,
  topar,
  UMBRAL_POCAS_PIEZAS,
} from "@/lib/erp/estado-de-talla";

let fallas = 0;
function ok(cond: unknown, msg: string) {
  if (!cond) fallas++;
  console.log(`${cond ? "ok  " : "FALLA"} ${msg}`);
}

const base = {
  sku: "CACSMC0A2203C32",
  talla: "32",
  tienda: 0,
  almacen: 0,
  tipo: 1,
  descontinuada: false,
  precios: { MENUDEO: 335.34 },
  traspasos: 0,
  validaExistencia: true,
} as unknown as TallaDelErp;
const talla = (t: Partial<TallaDelErp>) =>
  estadoDeCapturaDeTalla(String(t.talla ?? "32"), { ...base, ...t } as TallaDelErp, "MENUDEO");

/* 1 · Talla 32: 1 en tienda + 151 en almacén = 152. Pedir 153 → alarma, sin bloquear. */
const t32 = talla({ talla: "32", tienda: 1, almacen: 151 });
ok(t32.existencia === 152 && t32.tope === null, "32: existencia 152, sin tope (no bloquea)");
ok(avisosDeTalla(t32, 152).excede === null, "32: 152 piezas = lo que hay → sin alarma");
ok(
  avisosDeTalla(t32, 153).excede ===
    "Sólo hay 152 en existencia; lo demás se trabaja sobre pedido.",
  "32: 153 piezas → «Sólo hay 152 en existencia…»",
);
ok(topar(153, t32.tope) === 153, "32: el campo deja escribir 153");
ok(avisosDeTalla(t32, 1).pocas === null, "32: 152 en existencia → sin «Quedan»");

/* 2 · Mayoreo: el ERP no tiene regla de cantidad (hueco declarado). */
ok(CANTIDAD_MAYOREO === null, "mayoreo: PENDIENTE (el ERP decide por monto, fncClasifCli)");
ok(avisosDeTalla(t32, 150).mayoreo === null, "mayoreo PENDIENTE → no se avisa nada");
ok(
  avisosDeTalla(t32, 24, 24).mayoreo === AVISO_MAYOREO,
  "con un umbral definido el aviso sale al llegar a él",
);

/* 3 · Talla 48 con 10 → «Quedan 10 en stock» (umbral de Diego = 10). */
ok(UMBRAL_POCAS_PIEZAS === 10, "umbral de pocas piezas = 10");
const t48 = talla({ talla: "48", tienda: 4, almacen: 6 });
ok(avisosDeTalla(t48, 0).pocas === "Quedan 10 en stock", "48: «Quedan 10 en stock»");
ok(avisosDeTalla(talla({ tienda: 11 }), 0).pocas === null, "11 en existencia → sin leyenda");
ok(
  avisosDeTalla(talla({ traspasos: 3 }), 0).pocas === "Quedan 3 en stock",
  "la existencia cuenta traspasos",
);

/* 4 · Talla 56 sin tienda ni almacén → visible, seleccionable, sólo cotización. */
const t56 = talla({ talla: "56" });
ok(t56.habilitada && t56.soloCotizacion, "56: habilitada y marcada sólo cotización");
ok(avisosDeTalla(t56, 0).cotizacion === null, "56 sin piezas: todavía sin aviso");
ok(
  avisosDeTalla(t56, 2).cotizacion === AVISO_SOLO_COTIZACION,
  "56 elegida → aviso de sólo cotización",
);
ok(avisosDeTalla(t56, 2).excede === null, "56: no duplica el aviso de exceso");
/* 4b · R13 (bitácora 4-dic-2026, REV-2): la misma talla de una clase que el ERP
 * NO valida contra existencia se levanta y se surte de producción. */
const t56libre = talla({ talla: "56", validaExistencia: false });
ok(
  t56libre.habilitada && !t56libre.soloCotizacion && t56libre.motivo === "sobre-pedido",
  "56 de clase sin validación: se pide y se levanta (no es sólo cotización)",
);
ok(
  avisosDeTalla(t56libre, 2).cotizacion === null &&
    avisosDeTalla(t56libre, 2).excede ===
      "Sin existencia en tienda ni en almacén: se surte de producción.",
  "56 de clase sin validación elegida → «se surte de producción», sin frenar",
);

/* Reglas del ERP que se mantienen: descontinuada. */
const desc = talla({ tipo: 2, descontinuada: true, tienda: 2, almacen: 1 });
ok(
  desc.tope === 3 && topar(10, desc.tope) === 3,
  "descontinuada: topada a 3 (UscSelectorProducto.cs:379-392)",
);
ok(
  !talla({ tipo: 2, descontinuada: true }).habilitada,
  "descontinuada sin existencia: no se captura (ProductosPedido.cs:177)",
);

/* Sin ERP: nada se muestra, nada se bloquea. */
const sin = estadoDeCapturaDeTalla("32", null, "MENUDEO");
const av = avisosDeTalla(sin, 500);
ok(
  sin.habilitada && !av.pocas && !av.excede && !av.cotizacion && !av.mayoreo,
  "sin ERP: sin avisos y habilitada",
);
ok(avisosDeTalla(null, 500).excede === null, "sin artículo (null): sin avisos");

console.log(fallas ? `\n${fallas} fallas` : "\ntodo ok");
process.exit(fallas ? 1 : 0);
