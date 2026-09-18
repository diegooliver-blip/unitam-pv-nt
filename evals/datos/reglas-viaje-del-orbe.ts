import { viajeDelOrbe, type Caja, type Fotograma } from "@/lib/viaje-del-orbe";

/* El vuelo del orbe, de la pantalla en reposo a su hueco en la bienvenida.
 *
 * `viajeDelOrbe` (en `src/lib/viaje-del-orbe.ts`) convierte "el orbe está en
 * esta caja y tiene que quedar en esta otra" en los tres fotogramas que
 * `element.animate()` recibe. Es la mitad razonable de un FLIP: el componente
 * mide y anima, este módulo decide el recorrido.
 *
 * Lo que se prueba aquí no es que la animación se vea bonita —eso no lo dice
 * un número— sino lo que se puede romper en silencio: que el orbe aterrice
 * centrado, que no dé un salto al arrancar, que el recorrido siga siendo un
 * arco y no una recta, y que una caja sin medir no envenene la cadena de CSS.
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/** Vuelve a leer un fotograma como los tres números que lleva dentro. El
 *  patrón es estricto a propósito: si alguien cambia la FORMA de la cadena
 *  (otro orden de funciones, otra unidad, un `translate` de dos ejes que
 *  perdería la capa de composición), esta lectura falla y todas las pruebas
 *  de abajo se ponen rojas en vez de pasar leyendo ceros. */
function leer(f: Fotograma): { x: number; y: number; escala: number } {
  const m = /^translate3d\(([^,]+)px, ([^,]+)px, 0\) scale\(([^)]+)\)$/.exec(f.transform);
  if (!m) return { x: NaN, y: NaN, escala: NaN };
  return { x: parseFloat(m[1]!), y: parseFloat(m[2]!), escala: parseFloat(m[3]!) };
}

function centro(c: Caja) {
  return { x: c.left + c.width / 2, y: c.top + c.height / 2 };
}

/** El orbe en reposo, grande y centrado, y su hueco en la bienvenida: chico y
 *  arriba a la derecha. Son medidas del orden de las reales en una tablet. */
const REPOSO: Caja = { left: 120, top: 300, width: 380, height: 380 };
const HUECO: Caja = { left: 824, top: 96, width: 132, height: 132 };

console.log("\n— El aterrizaje: centro sobre centro y a la escala del destino —");
{
  /* SI ESTO SE CAE, EL ORBE SE POSA TORCIDO. Es lo único del viaje que no
   * admite aproximación: el último fotograma queda pegado con `fill:
   * forwards`, así que cualquier error de un píxel no se disimula al terminar
   * la animación — se queda ahí, fijo, mientras el cliente lee la bienvenida,
   * y la primera pantalla del producto arranca con una pieza fuera de su
   * sitio. Un fallo aquí también rompe el plano continuo entero: el sentido de
   * no desmontar el orbe era que llegara a SU hueco, no cerca de él. */
  const v = viajeDelOrbe(REPOSO, HUECO);
  const fin = leer(v[2]!);
  const desde = centro(REPOSO);
  const hasta = centro(HUECO);
  comprobar("son tres fotogramas", v.length === 3, String(v.length));
  comprobar(
    "el centro del orbe queda exactamente sobre el centro del destino",
    desde.x + fin.x === hasta.x && desde.y + fin.y === hasta.y,
    `${desde.x + fin.x},${desde.y + fin.y} vs ${hasta.x},${hasta.y}`,
  );
  comprobar(
    "y a la escala del destino: el orbe mide lo que mide su hueco",
    fin.escala * REPOSO.width === HUECO.width,
    `${fin.escala} × ${REPOSO.width} = ${fin.escala * REPOSO.width}`,
  );
}

console.log("\n— El arranque es la identidad: el viaje empieza donde el orbe ya está —");
{
  /* SI ESTO SE CAE, HAY UN SALTO EN EL PRIMER FRAME. El orbe lleva un segundo
   * flotando en el centro cuando alguien lo toca; si el fotograma 0 no es la
   * identidad, la animación lo teletransporta antes de empezar a moverlo y el
   * toque deja de leerse como "lo desperté" para leerse como un glitch. */
  const inicio = leer(viajeDelOrbe(REPOSO, HUECO)[0]!);
  comprobar("no se traslada", inicio.x === 0 && inicio.y === 0, `${inicio.x},${inicio.y}`);
  comprobar("no se escala", inicio.escala === 1, String(inicio.escala));
}

console.log("\n— Los tres offsets van en orden estricto: 0 < x < 1 —");
{
  /* SI ESTO SE CAE, LA WEB ANIMATIONS API RECHAZA LA ANIMACIÓN ENTERA. Los
   * offsets tienen que ser crecientes; con dos iguales o desordenados el
   * navegador tira un error y el orbe se queda plantado en el centro, con la
   * bienvenida apareciendo detrás de él y sin nada que explique por qué. */
  const v = viajeDelOrbe(REPOSO, HUECO);
  comprobar("el primero arranca en 0", v[0]!.offset === 0, String(v[0]!.offset));
  comprobar("el último cierra en 1", v[2]!.offset === 1, String(v[2]!.offset));
  comprobar(
    "el de en medio está estrictamente entre los dos",
    v[1]!.offset > v[0]!.offset && v[1]!.offset < v[2]!.offset,
    String(v[1]!.offset),
  );
}

console.log("\n— El punto intermedio se sale de la recta: eso es el ARCO —");
{
  /* SI ESTO SE CAE, EL VUELO SE VOLVIÓ UN TRASLADO. Es la prueba que tiene
   * que ponerse roja si alguien "simplifica" el módulo a una interpolación
   * lineal entre origen y destino: sobre la recta, el recorrido se lee
   * mecánico —el orbe parece ARRASTRADO hacia la bienvenida— aunque la curva
   * de tiempo sea suave. El arco es lo que lo hace parecer que se adelanta y
   * abre la pantalla siguiente. Se mide como distancia del punto de en medio
   * a la recta origen→destino, que es cero exactamente cuando es lineal. */
  const v = viajeDelOrbe(REPOSO, HUECO);
  const medio = leer(v[1]!);
  const fin = leer(v[2]!);
  const cruz = medio.x * fin.y - medio.y * fin.x;
  const distancia = Math.abs(cruz) / Math.hypot(fin.x, fin.y);
  comprobar(
    "el punto de en medio no cae sobre la recta origen→destino",
    distancia > 1,
    `${distancia.toFixed(1)} px fuera de la recta`,
  );
  comprobar(
    "no es la interpolación lineal en ese mismo instante",
    medio.x !== fin.x * v[1]!.offset || medio.y !== fin.y * v[1]!.offset,
    `${medio.x},${medio.y}`,
  );
}

console.log("\n— El arco sobrevive aunque origen y destino estén alineados —");
{
  /* SI ESTO SE CAE, EL ARCO ES PROPORCIONAL AL RECORRIDO Y SE APLANA. Justo
   * en el caso donde más se nota que el orbe se arrastró —un viaje en línea
   * recta horizontal— un arco calculado como fracción del trayecto vertical
   * daría cero. Los empujones fijos en píxeles existen para eso; esta prueba
   * los defiende de una "limpieza" que los volviera relativos. */
  const a: Caja = { left: 0, top: 200, width: 300, height: 300 };
  const b: Caja = { left: 700, top: 275, width: 150, height: 150 };
  const v = viajeDelOrbe(a, b);
  const medio = leer(v[1]!);
  const fin = leer(v[2]!);
  comprobar("el viaje es horizontal puro", fin.y === 0, String(fin.y));
  comprobar("y aun así el orbe sube en el camino", medio.y < 0, `${medio.y} px`);
}

console.log("\n— El orbe nunca crece cuando su destino es más chico —");
{
  /* SI ESTO SE CAE, EL ORBE SE ACERCA A LA CARA EN LUGAR DE ACOMODARSE. El
   * hueco de la bienvenida es siempre más chico que el orbe en reposo —es el
   * mismo elemento pasando de ser toda la pantalla a ser un detalle del
   * encabezado—, así que cualquier escala por encima de 1 en cualquier
   * fotograma es un rebote hacia el espectador que nadie pidió, y que además
   * desborda una tablet en vertical. */
  const v = viajeDelOrbe(REPOSO, HUECO);
  const escalas = v.map((f) => leer(f).escala);
  comprobar(
    "ningún fotograma pasa de la escala 1",
    escalas.every((e) => e <= 1),
    escalas.join(", "),
  );
  comprobar(
    "y la escala final es la del destino, más chica que el origen",
    escalas[2]! < 1 && escalas[2]! === HUECO.width / REPOSO.width,
    String(escalas[2]),
  );
}

console.log("\n— Es determinista: la misma entrada da la misma salida —");
{
  /* SI ESTO SE CAE, ALGUIEN METIÓ UN RELOJ O UN AZAR EN EL RECORRIDO. Un
   * viaje que cambia entre dos llamadas no se puede probar ni reproducir: el
   * orbe aterrizaría bien casi siempre, y el "casi" solo aparecería en el
   * mostrador, sin forma de repetirlo. */
  const primera = viajeDelOrbe(REPOSO, HUECO);
  const segunda = viajeDelOrbe(REPOSO, HUECO);
  comprobar(
    "dos corridas sobre la misma entrada dan los mismos fotogramas",
    JSON.stringify(primera) === JSON.stringify(segunda),
  );
}

console.log("\n— Cajas sin medir: ni NaN ni Infinity en ninguna cadena —");
{
  /* SI ESTO SE CAE, LA ANIMACIÓN SE DESCARTA EN SILENCIO. Un ancho 0 llega de
   * verdad: un elemento que todavía no pintó, una imagen sin cargar, la
   * bienvenida montada pero sin layout. Basta un `NaN` o un `Infinity` dentro
   * de un `translate3d` para que el navegador tire el fotograma entero sin
   * decir nada — y lo que se ve es el orbe congelado en el centro tapando la
   * bienvenida, un fallo que en la tablet parece que la app se colgó. El
   * módulo prefiere no mover el orbe antes que emitir un número que no se
   * puede dibujar. */
  const casos: Array<[string, Caja, Caja]> = [
    ["origen sin ancho", { left: 10, top: 10, width: 0, height: 0 }, HUECO],
    ["destino sin ancho", REPOSO, { left: 800, top: 90, width: 0, height: 0 }],
    [
      "las dos sin medir",
      { left: 0, top: 0, width: 0, height: 0 },
      { left: 0, top: 0, width: 0, height: 0 },
    ],
  ];
  for (const [nombre, a, b] of casos) {
    const v = viajeDelOrbe(a, b);
    const cadenas = v.map((f) => f.transform).join(" | ");
    comprobar(
      `${nombre}: ninguna cadena dice NaN ni Infinity`,
      !/NaN|Infinity/.test(cadenas),
      cadenas,
    );
    comprobar(
      `${nombre}: los tres fotogramas se pueden leer como números finitos`,
      v.every((f) => {
        const n = leer(f);
        return Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.escala);
      }),
      cadenas,
    );
  }
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} comprobacion(es) fallaron.\n`);
process.exit(fallas === 0 ? 0 : 1);
