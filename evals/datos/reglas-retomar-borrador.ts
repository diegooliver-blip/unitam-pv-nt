import { readFileSync } from "node:fs";
import {
  borraElBorrador,
  borradorSigueVigente,
  decidirAlAbrir,
  haceCuantoCorto,
  HORAS_DE_VIDA_DEL_BORRADOR,
  textoDelIndicador,
  tituloDelOfrecimiento,
  type EventoDelPedido,
} from "@/lib/retomar-borrador";

/* El pedido a medias no se pierde (Diego, 2026-12-28, comentario 9: «Si se llega
 * a ir el internet, se apaga la computadora o algo pasa, el pedido NO SE GUARDA»).
 * Regla espejo de `src/lib/retomar-borrador.ts` y de los enganches que corrigen
 * la causa raíz en `sesion.ts`, `borrador.ts` y `pedido-erp.tsx`. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const H = 3_600_000;
const T0 = Date.UTC(2026, 11, 28, 18, 0, 0);

console.log("\nQué borra el borrador");
const noBorran: EventoDelPedido[] = [
  "cerrar-sesion",
  "sesion-vencida",
  "sesion-rechazada",
  "sin-internet",
  "recarga",
  "levantado-sin-copia",
];
for (const e of noBorran) comprobar(`«${e}» NO borra el borrador`, !borraElBorrador(e));
for (const e of ["levantado-con-copia", "descartado", "siguiente-cliente", "caducado"] as const)
  comprobar(`«${e}» sí lo borra`, borraElBorrador(e));

console.log("\nCaducidad: sobrevive a una noche con la computadora apagada");
comprobar("vida = 72 h", HORAS_DE_VIDA_DEL_BORRADOR === 72);
comprobar("a las 15 h (de 6 pm a 9 am) sigue", borradorSigueVigente(T0, T0 + 15 * H));
comprobar("a las 72 h justas sigue", borradorSigueVigente(T0, T0 + 72 * H));
comprobar("a las 72 h y un segundo ya no", !borradorSigueVigente(T0, T0 + 72 * H + 1000));

console.log("\nAl abrir la plataforma");
const b = { en: T0, cliente: "CLIENTE DE PRUEBA", partidas: 3 };
comprobar("sin borrador: nada", decidirAlAbrir(null, T0, false).accion === "nada");
const ofrece = decidirAlAbrir(b, T0 + 7 * 60_000, false);
comprobar(
  "pestaña nueva (tras apagar): se OFRECE con cliente y minutos",
  ofrece.accion === "ofrecer" &&
    ofrece.titulo === "Tienes un pedido sin terminar de CLIENTE DE PRUEBA, hace 7 min",
  JSON.stringify(ofrece),
);
comprobar(
  "la misma pestaña que recargó: se retoma sola",
  decidirAlAbrir(b, T0 + 60_000, true).accion === "retomar-solo",
);
comprobar(
  "al día siguiente (14 h) se sigue ofreciendo",
  decidirAlAbrir(b, T0 + 14 * H, false).accion === "ofrecer",
);
comprobar("caducado: se dice", decidirAlAbrir(b, T0 + 73 * H, false).accion === "caducado");
comprobar(
  "sin cliente capturado el título no inventa uno",
  tituloDelOfrecimiento({ en: T0, cliente: "  " }, T0) ===
    "Tienes un pedido sin terminar, hace un momento",
);
comprobar("hace 3 h", haceCuantoCorto(T0, T0 + 3 * H) === "hace 3 h");
comprobar("hace 2 días", haceCuantoCorto(T0, T0 + 48 * H) === "hace 2 días");

console.log("\nEl indicador de guardado");
const base = { guardadoEn: T0, enLinea: true, ahora: T0 + 12_000 };
comprobar(
  "guardado con conexión: «Guardado ✓ hace 12 s»",
  textoDelIndicador({ ...base, estado: "guardado" }).texto === "Guardado ✓ hace 12 s",
);
comprobar(
  "sin conexión: «Sin conexión: se guarda en este equipo»",
  textoDelIndicador({ ...base, estado: "guardado", enLinea: false }).texto ===
    "Sin conexión: se guarda en este equipo",
);
comprobar(
  "el fallo se dice aunque no haya conexión",
  textoDelIndicador({ ...base, estado: "fallo", enLinea: false }).tono === "falla",
);
comprobar(
  "guardando",
  textoDelIndicador({ ...base, estado: "guardando" }).texto === "Guardando…",
);

console.log("\nLos enganches de la causa raíz siguen puestos");
const sesion = readFileSync("src/lib/sesion.ts", "utf8");
comprobar(
  "sesion.ts: cerrar/vencer la sesión ya no borra el borrador a secas",
  !/try \{\s*olvidarBorrador\(\);/.test(sesion) &&
    /if \(borraElBorrador\("cerrar-sesion"\)\) olvidarBorrador\(\);/.test(sesion),
);
const borrador = readFileSync("src/lib/borrador.ts", "utf8");
comprobar(
  "borrador.ts: si localStorage está lleno, suelta copias del ERP antes de rendirse",
  /function escribirLiberando/.test(borrador) &&
    /escribirLiberando\(JSON\.stringify\(disco\)\)/.test(borrador) &&
    !/localStorage\.setItem\(LLAVE, JSON\.stringify\(disco\)\)/.test(borrador),
);
comprobar(
  "borrador.ts: la caducidad sale de la regla (72 h), no de un 8 suelto",
  /borradorSigueVigente\(b\.en, ahora\)/.test(borrador) && !/HORAS_DE_VIDA = 8/.test(borrador),
);
const pedido = readFileSync("src/lib/pedido-erp.tsx", "utf8");
comprobar(
  "pedido-erp.tsx: sin copia del pedido levantado, el borrador vuelve al disco (EV y PB)",
  (pedido.match(/levantado-sin-copia"\)\)\s*volverAGuardarElBorrador\(\);/g) ?? []).length === 2,
);
comprobar(
  "pedido-erp.tsx: al perder internet se escribe lo pendiente",
  /addEventListener\("offline", alSalir\)/.test(pedido) &&
    /addEventListener\("pagehide", alSalir\)/.test(pedido),
);
const indice = readFileSync("src/routes/index.tsx", "utf8");
comprobar(
  "index.tsx: el indicador de guardado está en el pie",
  /<IndicadorDeGuardado \/>/.test(indice),
);

console.log(
  fallas === 0 ? "\nRetomar el borrador: todas pasan.\n" : `\n${fallas} fallas.\n`,
);
if (fallas > 0) process.exitCode = 1;
