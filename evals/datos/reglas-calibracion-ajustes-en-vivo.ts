/* AJUSTES DE CALIBRACIÓN EN VIVO · «Recalibrar» por prenda (Diego, 2026-12-16).
 * Regla: src/lib/calibracion/ajustes-en-vivo.ts, enganchada en `dibujarEnSuFamilia`
 * (src/lib/calibracion-de-dibujo.ts).
 *
 *  A1  sin ajuste, el punto es IDÉNTICO al de fábrica (mismo objeto en la parte pura; mismas
 *      coordenadas en `posicionesParaDibujar`).
 *  A2  el ajuste se aplica sólo a su modelo × vista × clave: otra clave, otra vista y otro
 *      modelo no se mueven.
 *  A3  restablecer lo quita y el punto vuelve al de fábrica.
 *  A4  datos corruptos en el almacén no truenan: se ignoran y lo válido se conserva.
 *  A5  el borrador no se guarda hasta «Listo»; «Cancelar» no deja nada.
 *  A6  sólo se mueve el dibujo: clave, medida máxima y ancho no cambian.
 *  A7  la exportación es JSON estable con todo lo guardado. */
import { FOTOS } from "@/lib/fotos";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { modeloDeLaFoto } from "@/lib/calibracion-por-modelo";
import { vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import {
  ALMACEN_VACIO,
  LLAVE_AJUSTES,
  ajusteDe,
  almacenVivo,
  aplicarAjuste,
  conAjuste,
  descartarBorrador,
  exportarAjustesVivos,
  exportarJson,
  guardarBorrador,
  leerAlmacen,
  modeloAjustado,
  moverEnBorrador,
  restablecerModelo,
  sinAjustes,
  usarAlmacenamiento,
  type AjusteDeCalibracion,
} from "@/lib/calibracion/ajustes-en-vivo";

let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas++;
}

/* ── Parte pura ─────────────────────────────────────────────────────────── */
const fabrica = { xPct: 67, yPct: 31, otro: "se conserva" };
const ajuste: AjusteDeCalibracion = {
  modelo: "MODELOA000001",
  vista: "Frente",
  clave: "0803A1",
  xPct: 60.5,
  yPct: 35.2,
  deFabrica: { xPct: 67, yPct: 31 },
  fecha: "2026-12-16T12:00:00.000Z",
  usuario: "PRUEBA",
};
const uno = conAjuste(ALMACEN_VACIO, ajuste);

comprobar(
  "A1 sin ajuste: el mismo objeto de fábrica",
  aplicarAjuste(fabrica, ALMACEN_VACIO, "MODELOA000001", "Frente", "0803A1") === fabrica,
);
const movido = aplicarAjuste(fabrica, uno, "MODELOA000001", "Frente", "0803A1");
comprobar(
  "A2 con ajuste: su modelo × vista × clave va al punto corregido",
  movido.xPct === 60.5 && movido.yPct === 35.2 && movido.otro === "se conserva",
);
comprobar(
  "A2 otra clave no se mueve",
  aplicarAjuste(fabrica, uno, "MODELOA000001", "Frente", "0803A2") === fabrica,
);
comprobar(
  "A2 otra vista no se mueve",
  aplicarAjuste(fabrica, uno, "MODELOA000001", "Espalda", "0803A1") === fabrica,
);
comprobar(
  "A2 otro modelo no se mueve",
  aplicarAjuste(fabrica, uno, "MODELOB000001", "Frente", "0803A1") === fabrica,
);
comprobar(
  "A2 sin modelo (prenda sin foto) no se mueve",
  aplicarAjuste(fabrica, uno, null, "Frente", "0803A1") === fabrica,
);
comprobar(
  "A3 restablecer el modelo lo quita",
  aplicarAjuste(fabrica, sinAjustes(uno, "MODELOA000001"), "MODELOA000001", "Frente", "0803A1") ===
    fabrica,
);
comprobar(
  "A3 restablecer OTRO modelo no lo quita",
  ajusteDe(sinAjustes(uno, "MODELOB000001"), "MODELOA000001", "Frente", "0803A1") !== null,
);
comprobar(
  "el punto no sale de la foto",
  (() => {
    const a = ajusteDe(
      conAjuste(ALMACEN_VACIO, { ...ajuste, xPct: 140, yPct: -20 }),
      ajuste.modelo,
      ajuste.vista,
      ajuste.clave,
    );
    return a !== null && a.xPct <= 98 && a.yPct >= 2;
  })(),
);

for (const [que, texto] of [
  ["texto que no es JSON", "{{{ no es json"],
  ["null", "null"],
  ["un número", "42"],
  ["una lista", "[1,2,3]"],
  ["ajustes que no es objeto", '{"version":1,"ajustes":"hola"}'],
  ["vacío", ""],
] as const) {
  let ok = false;
  try {
    ok = Object.keys(leerAlmacen(texto).ajustes).length === 0;
  } catch {
    ok = false;
  }
  comprobar(`A4 almacén corrupto (${que}): no truena y queda vacío`, ok);
}
{
  const mixto = JSON.stringify({
    version: 1,
    ajustes: {
      bueno: ajuste,
      sinModelo: { ...ajuste, modelo: "" },
      sinPunto: { ...ajuste, clave: "0803ZZ", xPct: "sesenta" },
      fuera: { ...ajuste, clave: "0803ZY", yPct: 900 },
      nulo: null,
    },
  });
  const leido = leerAlmacen(mixto);
  comprobar(
    "A4 renglones mal formados se ignoran; el válido se conserva",
    Object.keys(leido.ajustes).length === 1 &&
      ajusteDe(leido, ajuste.modelo, ajuste.vista, ajuste.clave)?.xPct === 60.5,
  );
}
{
  const json = exportarJson(uno);
  const vuelta = JSON.parse(json) as { llave: string; ajustes: AjusteDeCalibracion[] };
  comprobar(
    "A7 exportar: JSON con la llave y el ajuste completo (fecha, usuario, de fábrica)",
    vuelta.llave === LLAVE_AJUSTES &&
      vuelta.ajustes.length === 1 &&
      vuelta.ajustes[0]!.usuario === "PRUEBA" &&
      vuelta.ajustes[0]!.deFabrica.xPct === 67,
  );
  comprobar("A7 lo exportado se vuelve a leer igual", exportarJson(leerAlmacen(json)) === json);
}

/* ── Enganche real: `posicionesParaDibujar` sobre modelos con foto ───────── */
const memoria = new Map<string, string>();
const almacenamiento = {
  getItem: (k: string) => memoria.get(k) ?? null,
  setItem: (k: string, v: string) => void memoria.set(k, v),
  removeItem: (k: string) => void memoria.delete(k),
};

/** Un SKU con foto y dos claves que se dibujan en la misma vista. */
function caso(excluir?: string) {
  for (const prenda of PRENDAS) {
    const modelo = modeloDeLaFoto(prenda.sku);
    if (!modelo || modelo === excluir || !FOTOS[modelo]) continue;
    const claves = [
      ...new Set(
        posicionesDeLaPrenda(prenda.sku).posiciones.map((p) => `${p.linea}${p.sublinea}${p.clave}`),
      ),
    ];
    const dib = posicionesParaDibujar(
      Object.fromEntries(claves.map((c) => [c, true])),
      prenda.sku,
    ).filter((p) => vistaDeLaPosicion(p) === "Frente");
    const a = dib[0];
    const b = dib.find((p) => a && p.clave !== a.clave);
    if (a && b) return { sku: prenda.sku, modelo, a: a.clave, b: b.clave };
  }
  return null;
}
const c1 = caso();
const c2 = c1 ? caso(c1.modelo) : null;
comprobar("hay dos modelos con foto y dos claves dibujadas para probar", !!c1 && !!c2);

if (c1 && c2) {
  const punto = (sku: string, clave: string) => {
    const p = posicionesParaDibujar({ [clave]: true }, sku)[0]!;
    return { x: p.xPct, y: p.yPct, ancho: p.anchoMaxPct, maxCm: p.maxCm, clave: p.clave, p };
  };
  usarAlmacenamiento(almacenamiento);
  const fabA = punto(c1.sku, c1.a);
  const fabB = punto(c1.sku, c1.b);
  const fabOtro = punto(c2.sku, c2.a);
  const destino = { xPct: Math.round(fabA.x) === 40 ? 44 : 40, yPct: 55 };

  moverEnBorrador({
    modelo: c1.modelo,
    vista: "Frente",
    clave: c1.a,
    ...destino,
    deFabrica: { xPct: fabA.x, yPct: fabA.y },
  });
  comprobar(
    "A5 el borrador ya se ve en el dibujo",
    punto(c1.sku, c1.a).x === destino.xPct && punto(c1.sku, c1.a).y === destino.yPct,
  );
  comprobar("A5 el borrador no se guarda solo", !memoria.has(LLAVE_AJUSTES));
  descartarBorrador();
  comprobar(
    "A5 «Cancelar»: el punto vuelve al de fábrica y no queda nada guardado",
    punto(c1.sku, c1.a).x === fabA.x &&
      punto(c1.sku, c1.a).y === fabA.y &&
      !memoria.has(LLAVE_AJUSTES),
  );

  moverEnBorrador({
    modelo: c1.modelo,
    vista: "Frente",
    clave: c1.a,
    ...destino,
    deFabrica: { xPct: fabA.x, yPct: fabA.y },
  });
  guardarBorrador({ fecha: "2026-12-16T12:00:00.000Z", usuario: "PRUEBA" });
  const ya = punto(c1.sku, c1.a);
  comprobar(
    `A2 «Listo»: ${c1.modelo} ${c1.a} se dibuja en el punto corregido`,
    ya.x === destino.xPct && ya.y === destino.yPct,
  );
  comprobar(
    "A6 sólo se movió el dibujo: misma clave, mismo máximo en cm, mismo ancho",
    ya.clave === fabA.clave && ya.maxCm === fabA.maxCm && ya.ancho === fabA.ancho,
  );
  comprobar(
    "A2 otra clave del mismo modelo no se movió",
    punto(c1.sku, c1.b).x === fabB.x && punto(c1.sku, c1.b).y === fabB.y,
  );
  comprobar(
    `A2 otro modelo (${c2.modelo}) no se movió`,
    punto(c2.sku, c2.a).x === fabOtro.x && punto(c2.sku, c2.a).y === fabOtro.y,
  );
  comprobar(
    "queda guardado con fecha y usuario, y el modelo se marca como ajustado",
    ajusteDe(almacenVivo(), c1.modelo, "Frente", c1.a)?.usuario === "PRUEBA" &&
      modeloAjustado(c1.modelo) &&
      !modeloAjustado(c2.modelo) &&
      exportarAjustesVivos().includes(c1.modelo),
  );
  /* Sobrevive a recargar: otro arranque lee lo mismo del almacén. */
  usarAlmacenamiento(almacenamiento);
  comprobar("sobrevive a recargar la página", punto(c1.sku, c1.a).x === destino.xPct);

  restablecerModelo(c1.modelo);
  comprobar(
    "A3 «Restablecer»: vuelve al punto de fábrica y el almacén queda limpio",
    punto(c1.sku, c1.a).x === fabA.x &&
      punto(c1.sku, c1.a).y === fabA.y &&
      !memoria.has(LLAVE_AJUSTES) &&
      !modeloAjustado(c1.modelo),
  );

  memoria.set(LLAVE_AJUSTES, "<<< basura >>>");
  usarAlmacenamiento(almacenamiento);
  let ok = false;
  try {
    ok = punto(c1.sku, c1.a).x === fabA.x && punto(c1.sku, c1.a).y === fabA.y;
  } catch {
    ok = false;
  }
  comprobar("A4 almacén con basura: el dibujo no truena y queda de fábrica", ok);

  usarAlmacenamiento({
    getItem: () => {
      throw new Error("almacén vetado");
    },
    setItem: () => {
      throw new Error("almacén lleno");
    },
    removeItem: () => {
      throw new Error("almacén vetado");
    },
  });
  ok = false;
  try {
    ok = punto(c1.sku, c1.a).x === fabA.x;
    moverEnBorrador({
      modelo: c1.modelo,
      vista: "Frente",
      clave: c1.a,
      ...destino,
      deFabrica: { xPct: fabA.x, yPct: fabA.y },
    });
    guardarBorrador({ fecha: "2026-12-16T12:00:00.000Z" });
    ok = ok && punto(c1.sku, c1.a).x === destino.xPct;
  } catch {
    ok = false;
  }
  comprobar("A4 almacén que truena al leer o escribir: no truena la pantalla", ok);

  usarAlmacenamiento(null);
  comprobar(
    "A1 sin almacén (Node, servidor): idéntico a fábrica",
    punto(c1.sku, c1.a).x === fabA.x && punto(c1.sku, c1.a).y === fabA.y,
  );
  comprobar(
    "A1 sin ajuste el dibujo no lleva la marca de ajustado",
    !(punto(c1.sku, c1.a).p as { ajusteEnVivo?: true }).ajusteEnVivo,
  );
}

if (fallas) {
  console.log(`\n${fallas} FALLA(S)`);
  process.exit(1);
}
console.log("\nTodo en orden.");
