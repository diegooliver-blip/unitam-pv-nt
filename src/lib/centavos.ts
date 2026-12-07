/* DINERO A CENTAVOS · un solo lugar para redondear y para leer importes.
 *
 * POR QUÉ EXISTE. El total del pedido se sumaba en coma flotante y nunca se
 * redondeaba: `subtotal * 0.16` dejaba el IVA con doce decimales, el total
 * heredaba el residuo y el anticipo (`total * 50 / 100`) también. La pantalla
 * lo tapaba al formatear, pero la comparación contra lo que el cliente firmó y
 * la que hace el servidor no ven la pantalla: ven el número.
 *
 * CÓMO REDONDEA EL ERP, y por qué aquí es «al par». `decimal.Round(x, 2)` de
 * .NET redondea al par en el punto medio (MidpointRounding.ToEven, el
 * predeterminado). Es el que usa el mínimo del apartado:
 *   `UscPedidosEdit.cs:1483` — decimal total = decimal.Round(this.bo.Total / 2, 2);
 * Con un total de $3,001.01 la mitad es 1500.505: al par da $1,500.50, «hacia
 * arriba» daría $1,500.51 y la tablet pediría un centavo más que el ERP.
 *
 * Lo que el ERP NO hace igual y se declara: el IVA lo redondea por renglón a
 * cuatro decimales (`PedidoItem.cs:182`, decimal.Round(Importe * PctIVA, 4)) y
 * suma. Aquí el IVA se calcula sobre el subtotal y se redondea a centavos una
 * vez, que es como se timbra un CFDI. Entre las dos cuentas cabe, como mucho,
 * un centavo por pedido; la tolerancia contra lo firmado (0.005) no la absorbe
 * a propósito: el cliente firma el número de ESTE motor, y el servidor corre el
 * mismo motor.
 */

/** Pesos → centavos enteros. Quita el ruido de coma flotante antes de decidir
 *  (1.005 * 100 = 100.49999999999999 en IEEE-754) y redondea al par. */
export function aCentavos(pesos: number): number {
  if (!Number.isFinite(pesos)) return 0;
  const escalado = Number((pesos * 100).toFixed(6));
  const piso = Math.floor(escalado);
  const resto = escalado - piso;
  if (Math.abs(resto - 0.5) < 1e-6) return piso % 2 === 0 ? piso : piso + 1;
  return Math.round(escalado);
}

/** Centavos enteros → pesos. */
export const aPesos = (centavos: number): number => centavos / 100;

/** Redondeo a centavos, al par en el punto medio (como `decimal.Round(x, 2)`). */
export const redondear = (pesos: number): number => aPesos(aCentavos(pesos));

/** Pesos a CUATRO decimales, al par en el punto medio: `decimal.Round(x, 4)`
 *  de .NET, como el ERP redondea el IVA (`PedidoItem.cs:182`). Lo usa el IVA
 *  que viaja al NT en `pvpedidos.iva` (Diego, 2026-10-08:
 *  `redondear4(subtotal × tasa de la sucursal)`); la pantalla y el PDF siguen a centavos. */
export function redondear4(pesos: number): number {
  if (!Number.isFinite(pesos)) return 0;
  const escalado = Number((pesos * 10000).toFixed(6));
  const piso = Math.floor(escalado);
  const resto = escalado - piso;
  const n =
    Math.abs(resto - 0.5) < 1e-6 ? (piso % 2 === 0 ? piso : piso + 1) : Math.round(escalado);
  return n / 10000;
}

/** Suma exacta a centavos: cada sumando se lleva a centavos antes de sumar. */
export function sumar(...montos: readonly number[]): number {
  return aPesos(montos.reduce((a, m) => a + aCentavos(m), 0));
}

/** ¿Dos montos son el mismo a centavos, con la tolerancia dada? */
export function mismoMonto(a: number, b: number, tolerancia = 0.005): boolean {
  return Math.abs(redondear(a) - redondear(b)) <= tolerancia;
}

/* ── LEER LO QUE SE TECLEÓ ──────────────────────────────────────────────────
 *
 * El campo de importe hacía `Number(texto.replace(/[^\d.]/g, ""))`: con
 * «1.500,50» —como se escribe en media América Latina y como lo teclea quien
 * viene de una terminal bancaria— quedaba «1.50050» = $1.50. Un pago de mil
 * quinientos pesos se registraba por uno cincuenta.
 *
 * La regla, en el orden en que se aplica:
 *  1. Si trae punto Y coma, el separador que va AL FINAL es el decimal y el
 *     otro es de miles: «1.500,50» y «1,500.50» son 1500.50 los dos.
 *  2. Si trae solo uno y se repite, es de miles: «1,500,000» / «1.500.000».
 *  3. Si trae solo uno, una vez: la COMA seguida de exactamente tres dígitos es
 *     de miles («1,500» = 1500, como se escribe en México); cualquier otro caso
 *     es decimal («1500,5» = 1500.50, «1.5» = 1.50, «1.500» = 1.50).
 *  4. Los miles tienen que venir agrupados de tres en tres; si no, el texto no
 *     es un importe y se devuelve `null` (quien llama lo dice, no adivina).
 * Se aceptan el signo de pesos y los espacios; no se aceptan negativos. */
export function leerImporte(texto: string): number | null {
  const limpio = texto.replace(/[\s$]/g, "").replace(/MXN$/i, "");
  if (limpio === "") return null;
  if (!/^[\d.,]+$/.test(limpio)) return null;

  const ultimoPunto = limpio.lastIndexOf(".");
  const ultimaComa = limpio.lastIndexOf(",");
  let decimal: "." | "," | null = null;
  let miles: "." | "," | null = null;

  if (ultimoPunto >= 0 && ultimaComa >= 0) {
    decimal = ultimoPunto > ultimaComa ? "." : ",";
    miles = decimal === "." ? "," : ".";
  } else if (ultimoPunto >= 0 || ultimaComa >= 0) {
    const sep = ultimoPunto >= 0 ? "." : ",";
    const veces = limpio.split(sep).length - 1;
    const tras = limpio.length - limpio.lastIndexOf(sep) - 1;
    if (veces > 1) miles = sep;
    else if (sep === "," && tras === 3) miles = ",";
    else decimal = sep;
  }

  let entero = limpio;
  let fraccion = "";
  if (decimal) {
    const i = limpio.lastIndexOf(decimal);
    entero = limpio.slice(0, i);
    fraccion = limpio.slice(i + 1);
    if (fraccion.includes(".") || fraccion.includes(",")) return null;
  }
  if (miles) {
    const grupos = entero.split(miles);
    if (grupos.some((g, i) => (i === 0 ? g.length < 1 || g.length > 3 : g.length !== 3)))
      return null;
    entero = grupos.join("");
  }
  if (!/^\d*$/.test(entero) || !/^\d*$/.test(fraccion)) return null;
  if (entero === "" && fraccion === "") return null;
  const n = Number(`${entero || "0"}.${fraccion || "0"}`);
  return Number.isFinite(n) ? redondear(n) : null;
}
