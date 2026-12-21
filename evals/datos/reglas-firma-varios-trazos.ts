import { readFileSync } from "node:fs";
import { TRAZO_MINIMO } from "@/lib/evidencia-preview";
import { bloqueosConPaso } from "@/lib/cierre";
import {
  FIRMA_INICIAL,
  aLienzo,
  aNormalizado,
  borrarCuaderno,
  cancelarTrazo,
  cuadernoEsFirma,
  cuadernoVacio,
  decisionAlConfirmar,
  deshacerEnCuaderno,
  deshacerUltimoTrazo,
  empezarTrazo,
  encajeDe,
  esFirmaDeVariosTrazos,
  firmaSinEvidencia,
  medidaDeTrazos,
  pasoDeFirma,
  seguirTrazo,
  soltarTrazo,
  type Cuaderno,
  type EstadoDeFirma,
  type EventoDeFirma,
} from "@/lib/firma-trazos";

/* 2026-12-21 · COMENTARIO 10 DE SUCURSAL · LA FIRMA ES DE VARIOS TRAZOS.
 * Levantar el dedo no termina la firma; «Listo» sí. Deshacer y borrar cuantas
 * veces sea. Un solo dedo traza. Y firmar → borrar → firmar nunca deja firma
 * sin evidencia (el bloqueo «Falta la evidencia de la firma…» para siempre). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const LIENZO = { ancho: 600, alto: 224 };
const dedo = { pointerId: 7, isPrimary: true, pointerType: "touch", button: 0 };

/** Un trazo completo de `n` movimientos, en horizontal desde (x0, y). */
function trazar(c: Cuaderno, x0: number, y: number, n = 8, paso = 10, id = dedo.pointerId) {
  if (!empezarTrazo(c, { ...dedo, pointerId: id }, { x: x0, y }, LIENZO)) return false;
  for (let i = 1; i <= n; i += 1) seguirTrazo(c, id, { x: x0 + i * paso, y }, LIENZO);
  return soltarTrazo(c, id);
}

/* ── 1 · Varios trazos son UNA firma ─────────────────────────────────────── */
{
  const c = cuadernoVacio();
  for (let i = 0; i < 5; i += 1) trazar(c, 40 + i * 100, 60 + i * 20);
  comprobar("5 trazos con el dedo levantado entre cada uno quedan los 5", c.trazos.length === 5);
  comprobar("levantar el dedo deja el cuaderno libre para el siguiente trazo", c.activo === null);
  const m = medidaDeTrazos(c.trazos, c.base!);
  comprobar(
    "la medida es la del TOTAL: 40 movimientos y 400 px",
    m.puntos === 40 && Math.abs(m.recorridoPx - 400) < 0.001,
    `${m.puntos} / ${m.recorridoPx}`,
  );
  comprobar("los 5 trazos juntos son firma", cuadernoEsFirma(c));
}

/* ── 2 · Qué no es firma ─────────────────────────────────────────────────── */
{
  const c = cuadernoVacio();
  comprobar("recuadro vacío: no es firma", !cuadernoEsFirma(c));
  empezarTrazo(c, dedo, { x: 100, y: 100 }, LIENZO);
  soltarTrazo(c, dedo.pointerId);
  comprobar("un toque sin moverse (el punto de una i) queda guardado", c.trazos.length === 1);
  comprobar("…pero solo no es firma", !cuadernoEsFirma(c));
  for (let i = 0; i < 6; i += 1) {
    empezarTrazo(c, dedo, { x: 100 + i * 30, y: 50 }, LIENZO);
    soltarTrazo(c, dedo.pointerId);
  }
  comprobar("siete toques sueltos tampoco son firma", !cuadernoEsFirma(c));
  /* Cada trazo por debajo del mínimo; el total sí lo pasa. */
  const d = cuadernoVacio();
  trazar(d, 50, 50, 2, 6);
  comprobar(
    `un trazo de 2 movimientos y 12 px no llega (mínimo ${TRAZO_MINIMO.puntos} y ${TRAZO_MINIMO.recorridoPx} px)`,
    !cuadernoEsFirma(d),
  );
  trazar(d, 50, 90, 2, 6);
  comprobar("dos trazos así suman 4 movimientos y 24 px: ya es firma", cuadernoEsFirma(d));
}

/* ── 3 · Deshacer el último trazo ────────────────────────────────────────── */
{
  const c = cuadernoVacio();
  trazar(c, 40, 60);
  trazar(c, 40, 120);
  trazar(c, 40, 180);
  const primero = c.trazos[0]!;
  const copia = c.trazos;
  comprobar(
    "deshacerUltimoTrazo no toca el arreglo que recibe",
    deshacerUltimoTrazo(copia).length === 2 && copia.length === 3,
  );
  deshacerEnCuaderno(c);
  comprobar("deshacer quita SÓLO el último", c.trazos.length === 2 && c.trazos[0] === primero);
  deshacerEnCuaderno(c);
  deshacerEnCuaderno(c);
  comprobar(
    "deshacer hasta vaciar: sin trazos y sin recuadro base",
    c.trazos.length === 0 && c.base === null,
  );
  deshacerEnCuaderno(c);
  comprobar(
    "deshacer de más no truena ni deja basura",
    c.trazos.length === 0 && !cuadernoEsFirma(c),
  );
  trazar(c, 40, 60);
  comprobar("después de vaciar se vuelve a firmar", cuadernoEsFirma(c));
}

/* ── 4 · Borrar, cuantas veces sea ───────────────────────────────────────── */
{
  const c = cuadernoVacio();
  let trabado = false;
  for (let i = 0; i < 30; i += 1) {
    if (i % 2 === 0) trazar(c, 40, 60);
    else empezarTrazo(c, dedo, { x: 10, y: 10 }, LIENZO); // borrar con el dedo abajo
    borrarCuaderno(c);
    if (c.trazos.length || c.enCurso || c.activo !== null || c.base) trabado = true;
    if (cuadernoEsFirma(c)) trabado = true;
  }
  comprobar("30 borrados seguidos (con y sin trazo en curso) dejan todo en cero", !trabado);
  comprobar("y después del borrado 30 se puede firmar", trazar(c, 40, 60) && cuadernoEsFirma(c));
}

/* ── 5 · Un solo dedo traza ──────────────────────────────────────────────── */
{
  const c = cuadernoVacio();
  comprobar(
    "un puntero NO primario (la palma) no empieza trazo",
    !empezarTrazo(c, { ...dedo, pointerId: 9, isPrimary: false }, { x: 300, y: 100 }, LIENZO),
  );
  comprobar("…y no deja nada en el cuaderno", c.activo === null && c.enCurso === null && !c.base);
  empezarTrazo(c, dedo, { x: 40, y: 60 }, LIENZO);
  comprobar(
    "con un dedo abajo, otro puntero (aunque diga ser primario) no empieza trazo",
    !empezarTrazo(c, { ...dedo, pointerId: 8 }, { x: 300, y: 100 }, LIENZO),
  );
  comprobar(
    "los movimientos de otro puntero no entran al trazo",
    seguirTrazo(c, 8, { x: 500, y: 200 }, LIENZO) === null && c.enCurso!.length === 1,
  );
  comprobar("levantar el OTRO dedo no cierra el trazo", !soltarTrazo(c, 8) && c.activo === 7);
  comprobar("cancelar el OTRO dedo no descarta el trazo", !cancelarTrazo(c, 8) && c.activo === 7);
  for (let i = 1; i <= 8; i += 1) seguirTrazo(c, 7, { x: 40 + i * 10, y: 60 }, LIENZO);
  soltarTrazo(c, 7);
  comprobar(
    "el dedo que firmaba termina su trazo intacto",
    c.trazos.length === 1 && c.trazos[0]!.length === 9,
  );
  comprobar(
    "botón derecho del ratón no traza",
    !empezarTrazo(
      cuadernoVacio(),
      { pointerId: 1, isPrimary: true, pointerType: "mouse", button: 2 },
      { x: 5, y: 5 },
      LIENZO,
    ),
  );
}

/* ── 6 · pointercancel descarta el trazo en curso ────────────────────────── */
{
  const c = cuadernoVacio();
  empezarTrazo(c, dedo, { x: 40, y: 60 }, LIENZO);
  for (let i = 1; i <= 20; i += 1) seguirTrazo(c, 7, { x: 40 + i * 10, y: 60 }, LIENZO);
  cancelarTrazo(c, 7);
  comprobar("un trazo largo cancelado por el sistema no se guarda", c.trazos.length === 0);
  comprobar("…ni cuenta como firma", !cuadernoEsFirma(c));
  comprobar("…y el cuaderno queda libre", c.activo === null && c.enCurso === null);
  trazar(c, 40, 60);
  empezarTrazo(c, dedo, { x: 40, y: 120 }, LIENZO);
  cancelarTrazo(c, 7);
  comprobar(
    "cancelar el segundo trazo conserva el primero",
    c.trazos.length === 1 && cuadernoEsFirma(c),
  );
}

/* ── 7 · Redibujar a otro tamaño: ni se borra ni se deforma ──────────────── */
{
  const base = { ancho: 1000, alto: 224 }; // iPad acostado
  const parado = { ancho: 720, alto: 224 }; // iPad parado
  const e = encajeDe(base, parado);
  comprobar("una sola escala para los dos ejes (no deforma)", Math.abs(e.escala - 0.72) < 1e-9);
  comprobar(
    "centrado en el eje que sobra",
    e.dx === 0 && Math.abs(e.dy - (224 - 224 * 0.72) / 2) < 1e-9,
  );
  const a = aLienzo({ x: 0.2, y: 0.5 }, base, parado);
  const b = aLienzo({ x: 0.6, y: 0.5 }, base, parado);
  const c2 = aLienzo({ x: 0.2, y: 1 }, base, parado);
  const razonAntes = (0.4 * base.ancho) / (0.5 * base.alto);
  const razonDespues = (b.x - a.x) / (c2.y - a.y);
  comprobar(
    "la proporción ancho/alto de la firma es la misma al girar",
    Math.abs(razonAntes - razonDespues) < 1e-9,
  );
  comprobar(
    "toda la firma sigue dentro del lienzo nuevo",
    [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ].every((p) => {
      const q = aLienzo(p, base, parado);
      return (
        q.x >= -1e-9 && q.x <= parado.ancho + 1e-9 && q.y >= -1e-9 && q.y <= parado.alto + 1e-9
      );
    }),
  );
  const ida = aNormalizado(aLienzo({ x: 0.37, y: 0.81 }, base, parado), base, parado);
  comprobar(
    "px → normalizado → px es ida y vuelta",
    Math.abs(ida.x - 0.37) < 1e-9 && Math.abs(ida.y - 0.81) < 1e-9,
  );
  comprobar(
    "mismo tamaño: escala 1 y sin corrimiento",
    JSON.stringify(encajeDe(base, base)) === JSON.stringify({ escala: 1, dx: 0, dy: 0 }),
  );

  const c = cuadernoVacio();
  trazar(c, 40, 60);
  const antes = medidaDeTrazos(c.trazos, c.base!);
  /* Se gira a mitad: el segundo trazo llega con el lienzo en otro tamaño. */
  empezarTrazo(c, dedo, { x: 100, y: 100 }, { ancho: 400, alto: 224 });
  for (let i = 1; i <= 8; i += 1)
    seguirTrazo(c, 7, { x: 100 + i * 10, y: 100 }, { ancho: 400, alto: 224 });
  soltarTrazo(c, 7);
  comprobar(
    "girar a mitad de la firma conserva lo ya trazado",
    c.trazos.length === 2 && c.base!.ancho === 600,
  );
  comprobar(
    "la medida del primer trazo no cambia con el tamaño del lienzo",
    Math.abs(medidaDeTrazos([c.trazos[0]!], c.base!).recorridoPx - antes.recorridoPx) < 1e-9,
  );
  comprobar("y sigue siendo firma", esFirmaDeVariosTrazos(c.trazos, c.base!));
}

/* ── 8 · Firmar → borrar → firmar: nunca firma sin evidencia ─────────────── */
{
  comprobar(
    "evidencia en el pedido y pedido igual → se firma con ella",
    decisionAlConfirmar({
      hayEvidenciaEnElPedido: true,
      hayCopiaArmada: true,
      pedidoCambio: false,
    }) === "lista",
  );
  comprobar(
    "el pedido la tiró al borrar, pedido igual → se repone la misma",
    decisionAlConfirmar({
      hayEvidenciaEnElPedido: false,
      hayCopiaArmada: true,
      pedidoCambio: false,
    }) === "restaurar",
  );
  comprobar(
    "sin evidencia ni copia → se arma antes de aceptar el trazo",
    decisionAlConfirmar({
      hayEvidenciaEnElPedido: false,
      hayCopiaArmada: false,
      pedidoCambio: false,
    }) === "rearmar",
  );
  comprobar(
    "el pedido cambió → se arma otra aunque haya una vieja a la mano",
    decisionAlConfirmar({
      hayEvidenciaEnElPedido: true,
      hayCopiaArmada: true,
      pedidoCambio: true,
    }) === "rearmar",
  );

  const armar = (p: string) => `ev(${p})`;
  const noArma = () => null;
  let s: EstadoDeFirma = FIRMA_INICIAL;
  s = pasoDeFirma(s, { tipo: "listo", png: "png", params: "A", armar });
  comprobar("«Listo» sin haber tocado «Firmar el pedido» no firma nada", s.firma === null);
  s = pasoDeFirma(s, { tipo: "firmar-el-pedido", params: "A", armar: noArma });
  comprobar("si la evidencia no se arma, el recuadro no se abre", !s.firmando);
  s = pasoDeFirma(s, { tipo: "firmar-el-pedido", params: "A", armar });
  comprobar(
    "«Firmar el pedido» arma la evidencia ANTES del trazo",
    s.firmando && s.evidencia === "ev(A)" && s.firma === null,
  );
  s = pasoDeFirma(s, { tipo: "listo", png: "png-1", params: "A", armar });
  comprobar("«Listo» firma con esa evidencia", s.firma === "png-1" && s.evidencia === "ev(A)");
  s = pasoDeFirma(s, { tipo: "borrar" });
  comprobar(
    "borrar tras «Listo» invalida: sin firma y sin evidencia en el pedido",
    s.firma === null && s.evidencia === null,
  );
  comprobar("…y el recuadro sigue abierto para volver a firmar", s.firmando);
  s = pasoDeFirma(s, { tipo: "listo", png: "png-2", params: "A", armar: noArma });
  comprobar(
    "EL DEFECTO: volver a firmar tras borrar deja firma CON evidencia (la misma, sin rearmar)",
    s.firma === "png-2" && s.evidencia === "ev(A)",
  );
  s = pasoDeFirma(s, { tipo: "borrar" });
  s = pasoDeFirma(s, { tipo: "listo", png: "png-3", params: "B", armar });
  comprobar(
    "si el pedido cambió, la evidencia nueva es la del pedido nuevo",
    s.firma === "png-3" && s.evidencia === "ev(B)",
  );
  s = pasoDeFirma(s, { tipo: "borrar" });
  s = pasoDeFirma(s, { tipo: "listo", png: "png-4", params: "C", armar: noArma });
  comprobar(
    "si hay que rearmar y no se puede, NO queda firma",
    s.firma === null && s.evidencia === null,
  );
  s = pasoDeFirma(s, { tipo: "pedido-cambio" });
  comprobar(
    "pedido cambiado con firma hecha: se cierra el recuadro y no queda copia",
    !s.firmando && s.copia === null,
  );

  /* 30 veces firmar/borrar alternando. */
  s = pasoDeFirma(FIRMA_INICIAL, { tipo: "firmar-el-pedido", params: "A", armar });
  let roto = false;
  for (let i = 0; i < 30; i += 1) {
    s = pasoDeFirma(s, { tipo: "listo", png: `png-${i}`, params: "A", armar: noArma });
    if (s.firma === null || firmaSinEvidencia(s)) roto = true;
    s = pasoDeFirma(s, { tipo: "borrar" });
    if (s.firma !== null) roto = true;
  }
  s = pasoDeFirma(s, { tipo: "listo", png: "final", params: "A", armar: noArma });
  comprobar(
    "firmar y borrar 30 veces: nunca se traba y la 31 firma con evidencia",
    !roto && s.firma === "final" && s.evidencia === "ev(A)",
  );

  /* Recorrido al azar (semilla fija): el invariante no se rompe NUNCA. */
  let semilla = 20261221;
  const azar = (n: number) => {
    semilla = (semilla * 1103515245 + 12345) & 0x7fffffff;
    return semilla % n;
  };
  let peor: string | null = null;
  for (let corrida = 0; corrida < 300 && !peor; corrida += 1) {
    let e: EstadoDeFirma = FIRMA_INICIAL;
    const camino: string[] = [];
    for (let i = 0; i < 40; i += 1) {
      const params = ["A", "B"][azar(2)]!;
      const arma = azar(4) === 0 ? noArma : armar;
      const eventos: EventoDeFirma[] = [
        { tipo: "firmar-el-pedido", params, armar: arma },
        { tipo: "listo", png: `p${i}`, params, armar: arma },
        { tipo: "borrar" },
        { tipo: "pedido-cambio" },
      ];
      const ev = eventos[azar(eventos.length)]!;
      camino.push(ev.tipo);
      e = pasoDeFirma(e, ev);
      if (firmaSinEvidencia(e)) {
        peor = camino.join(" → ");
        break;
      }
    }
  }
  comprobar(
    "300 recorridos al azar de 40 pasos: nunca firma con evidencia null",
    peor === null,
    peor ?? "",
  );
}

/* ── 9 · El lienzo y la sección están cableados así ──────────────────────── */
{
  const pad = readFileSync("src/components/FirmaCliente.tsx", "utf8");
  const seccion = readFileSync("src/components/flujo/cierre/SeccionFirma.tsx", "utf8");
  const gancho = readFileSync("src/components/flujo/cierre/useEvidenciaFirma.ts", "utf8");
  const soltar = pad.slice(pad.indexOf("const soltar ="), pad.indexOf("const cancelar ="));
  comprobar(
    "levantar el dedo NO llama a onFirma",
    soltar.length > 0 && !soltar.includes("onFirma"),
  );
  comprobar(
    "onFirma con PNG se llama en un solo sitio: «Listo»",
    (pad.match(/onFirma\(canvas\.toDataURL/g) ?? []).length === 1 &&
      pad.indexOf("onFirma(canvas.toDataURL") > pad.indexOf("const listo ="),
  );
  comprobar(
    "«Listo» valida con el cuaderno antes de entregar",
    /cuadernoEsFirma\(cuaderno\.current\)[\s\S]*onFirma\(canvas\.toDataURL/.test(pad),
  );
  comprobar(
    "el pad trae «Listo», «Deshacer último trazo» y «Borrar firma»",
    ["firma-lista", "firma-deshacer", "firma-borrar", "lienzo-firma"].every((t) =>
      pad.includes(`data-testid="${t}"`),
    ),
  );
  comprobar(
    "los tres botones miden al menos 44 px (min-h-11)",
    (pad.match(/min-h-11/g) ?? []).length >= 4,
  );
  comprobar(
    "pointercancel descarta, no firma",
    /onPointerCancel=\{\(e\) => cancelar\(e\.pointerId\)\}/.test(pad),
  );
  comprobar(
    "redibuja al cambiar de tamaño y de densidad",
    pad.includes("ResizeObserver") && pad.includes("dppx") && pad.includes("devicePixelRatio"),
  );
  comprobar(
    "usa los puntos juntados por el sistema (getCoalescedEvents)",
    pad.includes("getCoalescedEvents"),
  );
  comprobar(
    "redibujar empieza con beginPath (la tinta borrada no reaparece)",
    /clearRect[\s\S]{0,120}beginPath\(\)/.test(pad),
  );
  comprobar(
    "borrar con firma dada por buena sigue preguntando (ConfirmarAccion)",
    pad.includes("confirmada ? setBorrando(true) : borrar()"),
  );
  comprobar(
    "la sección ya no mete la firma al pedido por su cuenta",
    !seccion.includes("setFirma(") && seccion.includes("confirmarFirma(png)"),
  );
  comprobar(
    "el gancho mete la evidencia ANTES que la firma",
    gancho.indexOf("decisionAlConfirmar(") > 0 &&
      gancho.indexOf("setEvidencia(copia.evidencia)") < gancho.indexOf("setFirma(png)") &&
      gancho.indexOf("await armarEvidencia", gancho.indexOf("async function confirmarFirma")) <
        gancho.indexOf("setFirma(png)"),
  );
  comprobar(
    "setFirma(png) existe una sola vez en el gancho",
    (gancho.match(/setFirma\(png\)/g) ?? []).length === 1,
  );
}

/* ── 10 · El candado del cierre sigue donde estaba ───────────────────────── */
comprobar(
  "cierre.ts sigue frenando una firma sin evidencia",
  typeof bloqueosConPaso === "function" &&
    readFileSync("src/lib/cierre.ts", "utf8").includes("c.firma && c.evidencia === null"),
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nFirma de varios trazos: todas pasan.");
process.exit(fallas ? 1 : 0);
