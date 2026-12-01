/* OBSTÁCULOS DE LA PRENDA (2026-10-26) · lo que un logotipo NO tapa en la foto:
 * bolsas, botones/tapeta, cierres, cinta reflejante, costuras gruesas y
 * etiquetas. Puro (sin catálogo ni fotos): lo usan la pantalla, generar.ts
 * y la eval reglas-calibracion-sin-obstaculos.ts. Dato de PRESENTACIÓN. */

type PuntoMedido = { x: number; y: number; ancho?: number; giro?: number };
export type TipoDeObstaculo =
  "bolsa" | "botones" | "cierre" | "reflejante" | "costura" | "etiqueta" | "visera";
/** Caja de algo que no se borda encima: [x0, y0] arriba-izquierda, [x1, y1] abajo-derecha. */
export type Obstaculo = { tipo: TipoDeObstaculo; x0: number; y0: number; x1: number; y1: number };

/** La clave de una zona de la familia: minúsculas, sin acentos ni puntos, con guiones. */
export function claveDeZona(zona: string): string {
  return zona
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** La caja que ocupa el logotipo en un punto medido: el 90 % del ancho útil
 *  (el tope de `alinearAlModelo`), alto = ¾ del ancho. */
export function cajaDelLogotipo(p: PuntoMedido): [number, number, number, number] {
  const a = ((p.ancho ?? 5) * 0.9) / 2;
  const b = a * 0.75;
  return [p.x - a, p.y - b, p.x + a, p.y + b];
}

/** ¿La caja del logotipo en esa zona tapa un obstáculo? Las zonas que SON la
 *  bolsa («Bolsa izquierda», «Bolsa inferior derecha») van sobre la bolsa:
 *  ahí sólo cuentan botones, cierres, cinta y costuras. */
export function obstaculosTapados(
  clave: string,
  p: PuntoMedido,
  obstaculos: readonly Obstaculo[] | undefined,
): Obstaculo[] {
  const [x0, y0, x1, y1] = cajaDelLogotipo(p);
  const esBolsa = /^bolsa/.test(clave);
  return (obstaculos ?? []).filter(
    (o) => !(esBolsa && o.tipo === "bolsa") && x0 < o.x1 && x1 > o.x0 && y0 < o.y1 && y1 > o.y0,
  );
}

/* ── EL LOGOTIPO NO PISA NADA (Diego, 2026-11-30) ─────────────────────────
 * «Que si escojo overol, restaurante y hotel y 9 camisas, a todo se le ponga
 * el logotipo exactamente en donde debe de ir, no sobre una bolsa de camisa,
 * no sobre un cuello, no empalmado con nada.» El punto traducido del dibujo
 * del NT dejaba el CENTRO del pecho a la altura de la boca de la bolsa
 * (camisa CACSMC0A2203C: centro en y 31.2, bolsa desde y 30): el logotipo
 * caía medio encima de la bolsa. En el NT (POS/MODELOS/0803O0.jpg, 0803E0.jpg)
 * el logotipo va ARRIBA de la bolsa, centrado sobre ella.
 *
 * `despejarDeObstaculos` mueve el punto lo MENOS posible (la menor distancia
 * real, en alto o de lado) para que el logotipo al tamaño por omisión de la posición
 * (el más grande que existe ahí, DEFINIDO 2026-11-25) no toque ninguna caja
 * medida de esa foto ni el cuello, con margen. Nunca se aleja tanto que su
 * propio punto quede fuera del logotipo: sigue siendo la misma posición. */

type Caja = readonly [number, number, number, number];
type ConCuello = {
  obstaculos?: readonly Obstaculo[];
  cuelloDer?: PuntoMedido | null;
  cuelloIzq?: PuntoMedido | null;
  cuelloAtras?: PuntoMedido | null;
};

/** La zona del cuello en una foto (caja en % de la caja 3:4), o `null` si no se midió. De
 *  frente, las dos hojas del cuello hasta su punta más baja; de espaldas, el cuello de atrás. */
export function cuelloDeLaVista(m: ConCuello | null | undefined, vista: string): Caja | null {
  if (vista === "Frente") {
    const d = m?.cuelloDer;
    const i = m?.cuelloIzq;
    if (!d || !i) return null;
    return [
      Math.min(d.x, i.x) - (d.ancho ?? 3),
      0,
      Math.max(d.x, i.x) + (i.ancho ?? 3),
      Math.max(d.y, i.y) + 1,
    ];
  }
  if (vista === "Espalda") {
    const c = m?.cuelloAtras;
    if (!c) return null;
    const a = Math.max(8, (c.ancho ?? 7) * 1.6);
    return [c.x - a, 0, c.x + a, c.y + 1];
  }
  return null;
}

const mayus = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase();

/** ¿La posición va, por su nombre en el ERP, ENCIMA de ese obstáculo? La bolsa en «LOGOTIPO EN
 *  BOLSA» (no en «ARRIBA DE LA BOLSA»), la costura en «CENTRADO EN LA COSTURA» o «SELLANDO LA
 *  SOLAPA», la cinta en «SOBRE LA CINTA», el cierre en «SOBRE EL CIERRE», el cuello en «EN EL
 *  CUELLO». Lo demás no se pisa. */
export function vaEncimaDe(
  tipo: TipoDeObstaculo | "cuello",
  descripcion: string,
  zona: string,
): boolean {
  const d = mayus(descripcion);
  const z = claveDeZona(zona);
  switch (tipo) {
    case "bolsa":
    case "etiqueta":
      return (
        /^bolsa/.test(z) ||
        (/BOLSA/.test(d) &&
          !/(ARRIBA|ENCIMA|SOBRE|BAJO|DEBAJO|ABAJO) (DE )?(LA )?BOLSA|(ARRIBA|ABAJO|DEBAJO) DE LA/.test(
            d,
          ))
      );
    case "costura":
      return /(EN|SOBRE) LA COSTURA|SELLANDO|SOLAPA/.test(d) && !/CM DE LA COSTURA/.test(d);
    case "reflejante":
      return /(EN|SOBRE) LA CINTA/.test(d);
    case "cierre":
      return /(EN|SOBRE) EL CIERRE/.test(d);
    case "cuello":
      return /^cuello|^atras-del-cuello/.test(z) || /(EN|SOBRE) EL CUELLO/.test(d);
    default:
      return false;
  }
}

/** Las cajas que el logotipo de esta posición NO puede tocar en esa foto. */
export function cajasQueNoSePisan(
  medidas: ConCuello | null | undefined,
  vista: string,
  descripcion: string,
  zona: string,
  /** `false` = sólo lo que está en la foto (la auditoría); `true` = también la bolsa en espejo. */
  espejo = true,
): { tipo: TipoDeObstaculo | "cuello"; caja: Caja }[] {
  const out: { tipo: TipoDeObstaculo | "cuello"; caja: Caja }[] = [];
  const pecho = espejo && /^pecho/.test(claveDeZona(zona));
  for (const o of medidas?.obstaculos ?? []) {
    if (vaEncimaDe(o.tipo, descripcion, zona)) continue;
    out.push({ tipo: o.tipo, caja: [o.x0, o.y0, o.x1, o.y1] });
    /* Los dos pechos a la misma altura (regla de pares, ±2.5 %): cada pecho se despeja también
     * de lo que hay del otro lado, en espejo (la bolsa del izquierdo, los botones cruzados de la
     * filipina). En el NT (0803O2.jpg) el logotipo del pecho derecho va a la altura del
     * izquierdo, arriba de la línea de la bolsa. */
    if (pecho && o.tipo !== "etiqueta")
      out.push({ tipo: o.tipo, caja: [100 - o.x1, o.y0, 100 - o.x0, o.y1] });
  }
  const c = cuelloDeLaVista(medidas, vista);
  if (c && !vaEncimaDe("cuello", descripcion, zona)) {
    out.push({ tipo: "cuello", caja: c });
    /* Los hombros: de frente, arriba de la punta del cuello (−2 %) ya no hay pecho; la orilla
     * del hombro baja hacia la manga y un logotipo subido ahí se sale de la prenda. */
    if (vista === "Frente" && c[3] - 3 > 0)
      out.push({ tipo: "cuello", caja: [0, 0, 100, c[3] - 3] });
  }
  return out;
}

/** Margen entre el logotipo y lo que no pisa: 0.6 cm (a la escala de la foto). */
export const MARGEN_DEL_OBSTACULO_CM = 0.6;

/** El centro más cercano a (x, y) donde una caja de medio ancho `mx` y medio alto `my` (en % de
 *  ancho y de alto de la foto) no toca ninguna de `cajas`. Lo más cerca en distancia real, a lo
 *  más `maxDx` / `maxDy`, y SIN CRUZAR un obstáculo: lo que estaba arriba de la bolsa sigue
 *  arriba de ella, lo que estaba en el canesú no se pasa abajo de su costura (si el punto caía
 *  DENTRO de la caja, sale por el lado más corto). `null` = no hay lugar. */
export function centroLibre(
  x: number,
  y: number,
  mx: number,
  my: number,
  cajas: readonly Caja[],
  maxDx = mx,
  maxDy = my,
): { x: number; y: number } | null {
  const toca = (cx: number, cy: number) =>
    cajas.some(([x0, y0, x1, y1]) => cx - mx < x1 && cx + mx > x0 && cy - my < y1 && cy + my > y0);
  if (!toca(x, y)) return { x, y };
  const lados = cajas.map(([x0, y0, x1, y1]) => ({
    arriba: y < y0,
    abajo: y > y1,
    izq: x < x0,
    der: x > x1,
    caja: [x0, y0, x1, y1] as const,
  }));
  const delMismoLado = (cx: number, cy: number) =>
    lados.every(({ arriba, abajo, izq, der, caja: [x0, y0, x1, y1] }) => {
      if (!arriba && !abajo && !izq && !der) return true;
      return (arriba && cy < y0) || (abajo && cy > y1) || (izq && cx < x0) || (der && cx > x1);
    });
  /* El mejor lugar libre queda pegado a la orilla de alguna caja (o en la coordenada original):
   * basta probar esas x y esas y, redondeadas hacia afuera a la décima. */
  const e = 0.05;
  const ys = [
    y,
    ...cajas.flatMap(([, y0, , y1]) => [
      Math.floor((y0 - my - e) * 10) / 10,
      Math.ceil((y1 + my + e) * 10) / 10,
    ]),
  ];
  const xs = [
    x,
    ...cajas.flatMap(([x0, , x1]) => [
      Math.floor((x0 - mx - e) * 10) / 10,
      Math.ceil((x1 + mx + e) * 10) / 10,
    ]),
  ];
  let mejor: { x: number; y: number; costo: number } | null = null;
  for (const cy of ys)
    for (const cx of xs) {
      const dx = cx - x;
      const dy = cy - y;
      if (Math.abs(dx) > maxDx || Math.abs(dy) > maxDy) continue;
      const costo = Math.abs(dy) * (4 / 3) + Math.abs(dx); // distancia real: 1 % de alto = 4/3 % de ancho
      if (mejor && costo >= mejor.costo) continue;
      if (cy - my < 0 || cy + my > 100 || cx - mx < 0 || cx + mx > 100) continue;
      if (!toca(cx, cy) && delMismoLado(cx, cy)) mejor = { x: cx, y: cy, costo };
    }
  return mejor ? { x: Math.round(mejor.x * 10) / 10, y: Math.round(mejor.y * 10) / 10 } : null;
}

/** Proporciones (alto / ancho) con que se busca lugar, de la más exigente a la de un logotipo
 *  muy horizontal (4:1): un cuadrado al máximo no cabe en un canesú; uno horizontal sí. */
export const PROPORCIONES_DEL_DESPEJE = [1, 0.75, 0.5, 0.35, 0.25, 0.2] as const;
/** Lo más que se mueve el punto para despejar: 9 cm en alto, 6 cm de lado. */
export const DESPEJE_MAXIMO_CM = { alto: 9, lado: 6 } as const;

/** Despeja el punto de un logotipo de `ladoCm` (lado mayor) con `pctPorCm` (% del ANCHO de la
 *  foto por cm). Devuelve el punto nuevo y la proporción con que cupo, o `null` si ni el
 *  horizontal cabe (se queda donde está; la auditoría lo reporta). */
export function despejarDeObstaculos(
  p: { x: number; y: number },
  ladoCm: number,
  pctPorCm: number,
  cajas: readonly { caja: Caja }[],
): { x: number; y: number; proporcion: number } | null {
  if (cajas.length === 0 || !(ladoCm > 0) || !(pctPorCm > 0)) return null;
  const m = MARGEN_DEL_OBSTACULO_CM * pctPorCm;
  const conMargen = cajas.map(
    ({ caja: [x0, y0, x1, y1] }) => [x0 - m, y0 - m * 0.75, x1 + m, y1 + m * 0.75] as const,
  );
  const mx = (ladoCm * pctPorCm) / 2;
  const maxDx = DESPEJE_MAXIMO_CM.lado * pctPorCm;
  const maxDy = DESPEJE_MAXIMO_CM.alto * pctPorCm * 0.75;
  for (const prop of PROPORCIONES_DEL_DESPEJE) {
    const my = mx * prop * 0.75;
    const c = centroLibre(p.x, p.y, mx, my, conMargen, maxDx, maxDy);
    if (c) return { ...c, proporcion: prop };
  }
  return null;
}
