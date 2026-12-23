/* EL LOGOTIPO POR OMISIÓN NO PISA NADA (Diego, 2026-11-30: «quiero que si escojo overol,
 * restaurante y hotel y 9 camisas, a todo se le ponga el logotipo exactamente en donde debe de
 * ir, no sobre una bolsa de camisa, no sobre un cuello, no empalmado con nada»).
 *
 * Por cada modelo con foto, las posiciones PRINCIPALES de su tipo (pecho izq/der, espalda,
 * mangas; D2 2026-11-18) con el logotipo al tamaño por omisión (el más grande que existe en la
 * posición, DEFINIDO 2026-11-25), dibujado por la misma escena que el estudio, la hoja y el PDF
 * (`escenaDeLasVistas`). Lo audita `scripts/calibrar-modelos/auditar-choques.ts`.
 *
 *  C1 · Un logotipo horizontal típico (2:1) no toca ninguna caja medida de su foto (bolsa,
 *       botones, cierre, cinta, costura, etiqueta), ni el cuello, ni se sale de la prenda.
 *       Las espaldas «CENTRADO EN LA BATA DE LA BLUSA» entran por omisión del alto de SU canesú
 *       (hasta ~9 cm, orden de Diego del 2026-11-30), no al máximo del ERP de 25–28 cm: su
 *       trinquete quedó en 0.
 *  C2 · Un logotipo cuadrado (el peor caso) tampoco, salvo el trinquete declarado.
 *  C3 · Los pechos izquierdo y derecho principales de una foto, a la misma altura (±2.5 %).
 *  C4 · Lo que reportó Diego: el pecho izquierdo de las camisas con bolsa queda ARRIBA de la
 *       bolsa (camisa CACSMC0A2203C: el centro caía a la altura de la boca de la bolsa).
 *  C5 · Trinquete de los casos sin dato: posiciones principales en fotos sin cajas de obstáculos
 *       medidas (no se puede afirmar que no choquen).
 *  C6 · Unidades: `despejarDeObstaculos`, `vaEncimaDe`. */
import {
  auditar,
  paresDesalineados,
  nombreFamilia,
  type Caso,
} from "../../scripts/calibrar-modelos/auditar-choques";
import { centroLibre, despejarDeObstaculos, vaEncimaDe } from "@/lib/obstaculos-de-la-prenda";
import { medidasDeLaVista } from "@/lib/calibracion-por-modelo";

let fallas = 0;
const falla = (q: string) => {
  console.log(` FALLA  ${q}`);
  fallas += 1;
};
const ok = (q: string) => console.log(`  ok    ${q}`);

/** Espaldas de canesú de blusa: sólo cabe un logotipo muy horizontal al máximo del ERP. */
const CANESU_DE_BLUSA = /CENTRADO EN LA BATA DE LA BLUSA/;
/* Trinquetes (2026-11-30). Sólo pueden bajar. */
/* Canesú de blusa 82 → 0 (Diego, 2026-11-30): por omisión el logotipo entra del alto del
 * canesú (hasta ~9 cm, `ladoPorOmisionCm`), no al máximo del ERP. Cuadrado 100 → 85. */
const TRINQUETE_HORIZONTAL_CANESU = 0;
/* 2026-12-14 (orden de Diego: «subir topes con motivo»), con los 57 modelos del 11-dic:
 * cuadrado 85 → 86 (PLCSPCPD0910C-espalda 0803B5 «a 4 cm del cuello»: el cuello leído en esa
 * foto queda 2.4 % más arriba que en sus hermanas y el cuadrado al máximo lo roza); sin cajas
 * 695 → 759 (los de antes bajan a 693; +66 son las mangas principales en las fotos LATERALES
 * de los 33 modelos nuevos con laterales, que nunca llevan cajas de obstáculos). */
/* 2026-12-23 (subir topes con motivo), tanda «4 lados» de 16 Fort Lauder + fotos nuevas de las
 * polos PLCSCFLS6401C/6410C: cuadrado 86 → 89, por emblemas de fábrica donde el ERP pone la
 * posición: CACSMCID0301C-frente 08013R «1 CM ARRIBA DE LA ETIQUETA» (el cuadrado al máximo roza
 * la banderita 0.9 %) y CACSMLID0310C/CACSMLID03U1C-espalda 0801VC «SELLANDO LA SOLAPA» (el
 * emblema redondo está cosido justo sobre la orilla de la capa, y≈43–48.5). Sin cajas 759 → 793
 * (+34: las mangas principales de las fotos LATERALES de 15 modelos de la tanda y de las 2 polos,
 * que nunca llevan cajas). Ese mismo día, 89 → 91: CACSMLID0301C y CACSMLID0316C-espalda
 * estaban en el grupo King Ranch (capa en y≈31); llevan medida propia con su capa real (y≈48.5–50)
 * y el emblema redondo, y su 0801VC «SELLANDO LA SOLAPA» lo toca como en sus hermanas. */
/* 2026-12-23 (tarde), decididas contra IV00101: CACSMCID0311C (la «-A» azul rey) y las polos dama
 * PLCSDFLS6401D/6410D con render de 4 lados. Cuadrado 91 → 92 (el emblema de fábrica de la 0311C bajo
 * 08013R, igual que su hermana 0301C); sin cajas 793 → 799 (las mangas de sus laterales). */
const TRINQUETE_CUADRADO = 92;
const TRINQUETE_SIN_CAJAS = 799;

const linea = (c: Caso) =>
  `${c.foto} ${c.clave} (${c.caja.cx.toFixed(1)},${c.caja.cy.toFixed(1)}) ${c.choques
    .map((x) => `${x.tipo}:${x.cuanto}`)
    .join(" ")} · ${c.descripcion.slice(0, 50)}`;

async function main() {
  /* C6 primero: barato. */
  {
    const bolsa = { caja: [57, 30, 75, 51] as const };
    const d = despejarDeObstaculos({ x: 64, y: 31 }, 13, 1, [bolsa]);
    if (!d || d.y + (13 / 2) * 0.75 > 30)
      falla(`C6 el pecho sobre la boca de la bolsa no sube: ${JSON.stringify(d)}`);
    else ok("C6 el pecho que cae en la boca de la bolsa sube arriba de ella");
    const sinLugar = centroLibre(
      50,
      14,
      14,
      5,
      [
        [18, 17, 82, 20],
        [38, 0, 62, 11.5],
      ],
      6,
      7,
    );
    if (sinLugar)
      falla(
        `C6 un logotipo que no cabe en el canesú no debe cruzar su costura: ${JSON.stringify(sinLugar)}`,
      );
    else ok("C6 un logotipo no cruza la costura del canesú para caber");
    const casos: [Parameters<typeof vaEncimaDe>, boolean][] = [
      [["bolsa", "LOGOTIPO EN BOLSA IZQUIERDA", "Bolsa izquierda"], true],
      [["bolsa", "BORDAR LOGOTIPO FRENTE IZQUIERDO ARRIBA DE LA BOLSA", "Pecho izquierdo"], false],
      [["bolsa", "LOGOTIPO LADO IZQUIERDO", "Pecho izquierdo"], false],
      [
        ["costura", "BORDAR LOGOTIPO CENTRADO EN LA COSTURA ENTRE LA BATA Y LA ESPALDA", "Espalda"],
        true,
      ],
      [["costura", "BORDAR LOGOTIPO ESPALDA CENTRADO A 2CM DE LA COSTURA", "Espalda"], false],
      [["cuello", "BORDAR LOGOTIPO ESPALDA CENTRADO A 6 CM DEL CUELLO.", "Espalda"], false],
    ];
    for (const [a, esperado] of casos)
      if (vaEncimaDe(...a) !== esperado) falla(`C6 vaEncimaDe(${a.join(" · ")}) ≠ ${esperado}`);
    ok("C6 qué obstáculo lleva encima cada posición sale de su nombre del ERP");
  }

  const horizontales = await auditar({ proporcion: 0.5 });
  const cuadrados = await auditar({ proporcion: 1 });

  /* C1 */
  const malosH = horizontales.filter((c) => c.choques.length);
  const fueraDelTrinquete = malosH.filter((c) => !CANESU_DE_BLUSA.test(c.descripcion));
  for (const c of fueraDelTrinquete) falla(`C1 ${linea(c)}`);
  const canesu = malosH.length - fueraDelTrinquete.length;
  if (canesu > TRINQUETE_HORIZONTAL_CANESU)
    falla(`C1 canesús de blusa que no caben: ${canesu} > trinquete ${TRINQUETE_HORIZONTAL_CANESU}`);
  if (!fueraDelTrinquete.length && canesu <= TRINQUETE_HORIZONTAL_CANESU)
    ok(
      `C1 ${horizontales.length} posiciones principales con logotipo 2:1: ninguna pisa nada (trinquete canesú de blusa ${canesu}/${TRINQUETE_HORIZONTAL_CANESU})`,
    );
  if (canesu < TRINQUETE_HORIZONTAL_CANESU)
    console.log(`  nota  baja TRINQUETE_HORIZONTAL_CANESU a ${canesu}`);

  /* C2 */
  const malosC = cuadrados.filter((c) => c.choques.length);
  if (malosC.length > TRINQUETE_CUADRADO) {
    falla(`C2 cuadrado: ${malosC.length} chocan > trinquete ${TRINQUETE_CUADRADO}`);
    for (const c of malosC.filter((c) => !CANESU_DE_BLUSA.test(c.descripcion)).slice(0, 15))
      console.log(`        ${linea(c)}`);
  } else ok(`C2 cuadrado al máximo: ${malosC.length} chocan (trinquete ${TRINQUETE_CUADRADO})`);
  if (malosC.length < TRINQUETE_CUADRADO)
    console.log(`  nota  baja TRINQUETE_CUADRADO a ${malosC.length}`);

  /* C3 */
  /* Trinquete declarado: la filipina FICSMCVE0808U trae del dibujo del NT el pecho izquierdo
   * (0801FV «ARRIBA DE LA BOLSA») 2.7 % más arriba que el derecho; ninguno pisa nada. */
  const PARES_DECLARADOS = new Set(["FICSMCVE0808U-frente"]);
  const pares = paresDesalineados(horizontales).filter(
    (p) => !PARES_DECLARADOS.has(p.split(":")[0]!),
  );
  for (const p of pares) falla(`C3 ${p}`);
  if (!pares.length)
    ok(
      `C3 pechos izquierdo y derecho principales a la misma altura (declarados: ${[...PARES_DECLARADOS].join(", ")})`,
    );

  /* C4 */
  for (const modelo of ["CACSMC0A2203C", "CACSML0A2203C", "CAEJSMLJ68E9C", "OVISMLSB1740C"]) {
    const c = cuadrados.find((x) => x.modelo === modelo && x.zona === "pecho-izquierdo");
    const bolsa = medidasDeLaVista(c?.sku, "Frente")?.obstaculos?.find(
      (o) => o.tipo === "bolsa" && c && o.x0 < c.caja.cx && o.x1 > c.caja.cx,
    );
    if (!c || !bolsa) {
      falla(`C4 ${modelo}: sin pecho izquierdo o sin bolsa medida`);
      continue;
    }
    const abajo = c.caja.cy + c.caja.alto / 2;
    if (abajo > bolsa.y0)
      falla(
        `C4 ${modelo} ${c.clave}: el logotipo baja a ${abajo.toFixed(1)} y la bolsa empieza en ${bolsa.y0}`,
      );
    else
      ok(
        `C4 ${modelo} ${c.clave}: el logotipo termina en ${abajo.toFixed(1)}, arriba de la bolsa (${bolsa.y0})`,
      );
  }

  /* C5 */
  const sinCajas = horizontales.filter((c) => !c.obstaculosMedidos);
  if (sinCajas.length > TRINQUETE_SIN_CAJAS)
    falla(
      `C5 posiciones principales en fotos sin cajas de obstáculos: ${sinCajas.length} > ${TRINQUETE_SIN_CAJAS}`,
    );
  else {
    const porFam = new Map<string, number>();
    for (const c of sinCajas)
      porFam.set(nombreFamilia(c.modelo), (porFam.get(nombreFamilia(c.modelo)) ?? 0) + 1);
    ok(
      `C5 sin cajas medidas: ${sinCajas.length} (trinquete ${TRINQUETE_SIN_CAJAS}) · ${[...porFam].map(([f, n]) => `${f} ${n}`).join(", ")}`,
    );
  }

  console.log(fallas ? ` FALLA  ${fallas}` : "  ok    sin choques");
  process.exitCode = fallas ? 1 : 0;
}
void main();
