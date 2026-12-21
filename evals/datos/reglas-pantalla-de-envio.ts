import {
  ESPERA_LARGA_MS,
  MENSAJE_ENVIANDO,
  MENSAJE_ESPERA_LARGA,
  MINIMO_VISIBLE_MS,
  mensajeDeMostrador,
  queSePinta,
  type EntradaDePantalla,
} from "@/lib/pantalla-de-envio";

/* Qué se pinta mientras el pedido viaja al punto de venta (sucursal,
 * 21-dic-2026: «sale una pantalla de error un instante»). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const BASE: EntradaDePantalla = {
  fase: "esperando",
  pideUnaMano: false,
  autoSaldra: true,
  automatizado: false,
  saliendo: false,
  veniaAbierta: false,
  cerradaAMano: false,
  msVisible: 0,
  folio: null,
  tipoDeRechazo: null,
  reintentarSirve: true,
};
const con = (e: Partial<EntradaDePantalla>) => queSePinta({ ...BASE, ...e });

/* 1 · La causa: mientras el envío automático espera, la caja NO se ve. */
for (const fase of ["esperando", "mandando", "en-cola"] as const) {
  const p = con({ fase });
  comprobar(`${fase}: la caja técnica va en silencio`, p.caja === "silencio");
  comprobar(`${fase}: no se dice «Folio de prueba»`, p.avisoDeAlmacen === false);
  comprobar(
    `${fase}: se ve la pantalla de envío con el mensaje humano`,
    p.pantalla?.estado === "enviando" && p.pantalla.mensaje === MENSAJE_ENVIANDO,
  );
  comprobar(
    `${fase}: sin botón para ver el pedido antes de la espera larga`,
    p.pantalla?.estado === "enviando" && !p.pantalla.puedeVerElPedido,
  );
}

/* 2 · La caja sigue cuando hace falta una mano. */
{
  const p = con({ fase: "esperando", autoSaldra: false });
  comprobar("esperando sin envío automático: la caja se ve", p.caja === "visible");
  comprobar("esperando sin envío automático: sin pantalla de envío", p.pantalla === null);
  comprobar("esperando sin envío automático: el aviso del almacén vuelve", p.avisoDeAlmacen);
}
{
  const p = con({ fase: "esperando", automatizado: true });
  comprobar("navegador automatizado: la caja con su botón, como siempre", p.caja === "visible");
  comprobar("navegador automatizado: nunca hay pantalla de envío", p.pantalla === null);
  const m = con({ fase: "mandando", automatizado: true });
  comprobar("automatizado y mandando: silencio de siempre", m.caja === "silencio");
  comprobar("automatizado y mandando: sin pantalla", m.pantalla === null);
  const l = con({ fase: "listo", automatizado: true, folio: "PB 10630", veniaAbierta: true });
  comprobar("automatizado y listo: silencio y sin pantalla", l.caja === "silencio" && !l.pantalla);
}
for (const fase of ["esperando", "mandando", "en-cola", "listo", "fallo"] as const) {
  const p = con({ fase, pideUnaMano: true, veniaAbierta: true, msVisible: 5_000, folio: "PB 1" });
  comprobar(
    `pide una mano (${fase}): la caja se ve y no hay pantalla`,
    p.caja === "visible" && p.pantalla === null,
  );
}
{
  const p = con({ fase: "fallo", veniaAbierta: false });
  comprobar("fallo: la caja se ve", p.caja === "visible");
  comprobar("fallo sin pantalla previa: no se estrena", p.pantalla === null);
}
comprobar("la capa que sale no pinta pantalla", con({ saliendo: true }).pantalla === null);

/* 3 · Los tiempos: mínimo visible y espera larga. */
{
  const antes = con({ fase: "mandando", veniaAbierta: true, msVisible: ESPERA_LARGA_MS - 1 });
  comprobar(
    "antes de la espera larga: el mensaje de siempre",
    antes.pantalla?.estado === "enviando" && !antes.pantalla.largo,
  );
  const largo = con({ fase: "mandando", veniaAbierta: true, msVisible: ESPERA_LARGA_MS });
  comprobar(
    "espera larga: «Sigue en camino, no cierres esta pantalla»",
    largo.pantalla?.estado === "enviando" &&
      largo.pantalla.largo &&
      largo.pantalla.mensaje === MENSAJE_ESPERA_LARGA,
  );
  comprobar(
    "espera larga: se puede ver el pedido (no dispara otro envío)",
    largo.pantalla?.estado === "enviando" && largo.pantalla.puedeVerElPedido,
  );
  const pronto = con({
    fase: "listo",
    folio: "PB 10630",
    veniaAbierta: true,
    msVisible: MINIMO_VISIBLE_MS - 1,
  });
  comprobar(
    "folio antes del mínimo visible: sigue «enviando», no parpadea",
    pronto.pantalla?.estado === "enviando",
  );
  const falloPronto = con({ fase: "fallo", veniaAbierta: true, msVisible: 10 });
  comprobar(
    "falla antes del mínimo: tampoco parpadea",
    falloPronto.pantalla?.estado === "enviando",
  );
}

/* 4 · La confirmación con el folio REAL. */
{
  const p = con({ fase: "listo", folio: "PB 10630", veniaAbierta: true, msVisible: 1_500 });
  comprobar("listo: la pantalla felicita", p.pantalla?.estado === "listo");
  comprobar(
    "listo: el folio es el del punto de venta",
    p.pantalla?.estado === "listo" && p.pantalla.folio === "PB 10630",
  );
  comprobar(
    "listo: «¡Felicidades!» y «ya está en el punto de venta con el folio»",
    p.pantalla?.estado === "listo" &&
      p.pantalla.titulo === "¡Felicidades!" &&
      /ya está en el punto de venta con el folio/.test(p.pantalla.mensaje),
  );
  comprobar("listo: la caja sigue en silencio", p.caja === "silencio");
  const sinFolio = con({ fase: "listo", folio: null, veniaAbierta: true, msVisible: 1_500 });
  comprobar("listo sin folio: no se felicita con un folio inventado", sinFolio.pantalla === null);
  const alLlegar = con({ fase: "listo", folio: "PB 10630", veniaAbierta: false });
  comprobar("llega con folio (recarga): no estrena pantalla", alLlegar.pantalla === null);
}

/* 5 · La falla real, en palabras de mostrador. */
{
  const p = con({ fase: "fallo", veniaAbierta: true, msVisible: 2_000 });
  comprobar("fallo de red: pantalla de fallo", p.pantalla?.estado === "fallo");
  comprobar(
    "fallo de red: «Reintentar» y no «Corregir pedido»",
    p.pantalla?.estado === "fallo" && p.pantalla.reintentar && !p.pantalla.corregir,
  );
  const r = con({
    fase: "fallo",
    veniaAbierta: true,
    msVisible: 2_000,
    tipoDeRechazo: "existencia",
    reintentarSirve: false,
  });
  comprobar(
    "rechazo de datos: «Corregir pedido» y no «Reintentar»",
    r.pantalla?.estado === "fallo" && r.pantalla.corregir && !r.pantalla.reintentar,
  );
  const d = con({
    fase: "fallo",
    veniaAbierta: true,
    msVisible: 2_000,
    tipoDeRechazo: "dudoso",
    reintentarSirve: false,
  });
  comprobar(
    "dudoso: ni reintentar ni corregir, se busca en el punto de venta",
    d.pantalla?.estado === "fallo" && !d.pantalla.corregir && !d.pantalla.reintentar,
  );
  const JERGA = /sql|bridge|json|http|erp|servidor|idempot|usp_|timeout|fetch/i;
  for (const [tipo, sirve] of [
    [null, true],
    ["existencia", false],
    ["logotipo", false],
    ["dudoso", false],
    ["sql", true],
  ] as const) {
    const m = mensajeDeMostrador(tipo, sirve);
    comprobar(
      `mensaje de mostrador (${tipo ?? "red"}): sin jerga`,
      !JERGA.test(m.titulo) && !JERGA.test(m.mensaje),
      `${m.titulo} ${m.mensaje}`,
    );
  }
  const m = mensajeDeMostrador(null, true);
  comprobar(
    "fallo que se reintenta: dice que el pedido se conserva",
    /sigue guardado/.test(m.mensaje),
  );
  comprobar("fallo que se reintenta: dice que no se duplica", /no se duplica/.test(m.mensaje));
}

/* 6 · Un solo disparo: en vuelo no hay botón de envío. */
for (const fase of ["esperando", "mandando", "en-cola"] as const) {
  const p = con({ fase, veniaAbierta: true, msVisible: 30_000 });
  comprobar(
    `${fase}: en vuelo la pantalla no ofrece reintentar`,
    p.pantalla?.estado === "enviando" && !("reintentar" in p.pantalla),
  );
}
{
  const p = con({ fase: "en-cola", cerradaAMano: true, veniaAbierta: false });
  comprobar("cerrada a mano: no vuelve sola", p.pantalla === null);
  comprobar("cerrada a mano y en cola: la caja sigue en silencio", p.caja === "silencio");
}

console.log(fallas === 0 ? "\nPantalla de envío: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
