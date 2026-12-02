import { PRENDAS } from "@/lib/catalogo-oficial";
import { ELECCION_INICIAL, bordadosDe, type Eleccion, type Partida } from "@/lib/calculo";
import { marcarBordadoEn, replicarBordado } from "@/lib/bordado-para-todas";
import { POSICION_DEFAULT } from "@/lib/bordado";
import { loQueFaltaPonerAMano, ponerEnLasOtras, prendasParaPoner } from "@/lib/poner-en-las-otras";

/* «PONER EN LAS OTRAS N PRENDAS» del estudio (v46, 2026-12-01) = el interruptor
 * «Aplicar logotipo a todas las familias» de la revisión. Pedido industrial
 * real: filipina + overol + camisa. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const prenda = (sku: string) => {
  const p = PRENDAS.find((x) => x.sku === sku);
  if (!p) throw new Error(`No existe ${sku} en el catálogo`);
  return p;
};
let n = 0;
function partida(sku: string, con?: Record<string, Eleccion>): Partida {
  const p = prenda(sku);
  const talla = p.tallas.find((t) => t === "0M") ?? p.tallas[0] ?? "0M";
  return {
    id: `p${++n}`,
    grupo: `p${n}`,
    modelo: p.sku,
    descripcion: p.descripcion,
    color: p.color,
    genero: p.genero,
    material: p.material,
    mangaBase: p.manga,
    lista: "MENUDEO",
    mc: false,
    express: false,
    costoCintas: 0,
    renglones: [
      {
        sku: `${p.sku}-${talla}`,
        talla,
        cantidad: 3,
        precio: 100,
        manga: "Original",
        recorte: false,
        elecciones: con ?? {},
      },
    ],
  };
}

const FILIPINA = "FICBU00L2801U";
const OVEROL = "OVISMLCA3811C";
const CAMISA = "CACSPMLB5501C";
/* Pecho izquierdo, la posición por omisión del estudio. */
const pechoIzq = (_sku: string) => POSICION_DEFAULT.clave;
const imss: Eleccion = { ...ELECCION_INICIAL, modo: "imagen", logo: "IMSS", logoNombre: "IMSS" };
const pemex: Eleccion = { ...ELECCION_INICIAL, modo: "imagen", logo: "PEMEX", logoNombre: "PEMEX" };
const logos = (p: Partida) =>
  new Set(bordadosDe(p).flatMap((e) => (e.logo && !e.sinPosicion ? [e.logo] : []))).size;

console.log("\nPoner en las otras 2 = el interruptor de la revisión");
{
  const clave = pechoIzq(FILIPINA);
  comprobar("la filipina lleva el logotipo en Pecho izquierdo", clave !== "", clave);
  const pedido = [partida(FILIPINA, { [clave]: imss }), partida(OVEROL), partida(CAMISA)];
  const [fil, ove, cam] = pedido as [Partida, Partida, Partida];

  const destinos = prendasParaPoner(pedido, fil.id).map((p) => p.id);
  comprobar(
    "ofrece las otras 2 prendas",
    destinos.length === 2 && destinos.includes(ove.id) && destinos.includes(cam.id),
    destinos.join(","),
  );
  comprobar("sin logotipo puesto no ofrece nada", prendasParaPoner(pedido, ove.id).length === 0);

  const atajo = ponerEnLasOtras(pedido, fil.id);
  /* Lo que hace `aplicarBordadoATodas(origen, { todasLasPrendas, respetarPropias })`. */
  const interruptor = replicarBordado(
    pedido.map((p) => marcarBordadoEn(p, true)),
    fil.id,
    { soloVacias: false, respetarPropias: true },
  );
  comprobar(
    "mismo resultado que el interruptor",
    JSON.stringify(atajo.partidas) === JSON.stringify(interruptor.partidas),
  );
  const faltan = loQueFaltaPonerAMano(atajo.partidas, destinos);
  for (const p of atajo.partidas)
    comprobar(
      `${p.descripcion}: 1 logotipo`,
      logos(p) === 1,
      Object.keys(p.renglones[0]!.elecciones).join(",") ||
        faltan.find((x) => x.partidaId === p.id)?.linea,
    );
  comprobar(
    "ya aplicado, no se vuelve a ofrecer",
    prendasParaPoner(atajo.partidas, fil.id).length === 0,
  );
}

console.log("\nNo pisa una prenda con personalización propia");
{
  const clave = pechoIzq(FILIPINA);
  const claveCamisa = pechoIzq(CAMISA) || clave;
  const pedido = [
    partida(FILIPINA, { [clave]: imss }),
    partida(OVEROL),
    partida(CAMISA, { [claveCamisa]: pemex }),
  ];
  const [fil, ove, cam] = pedido as [Partida, Partida, Partida];
  const destinos = prendasParaPoner(pedido, fil.id).map((p) => p.id);
  comprobar(
    "ofrece sólo el overol (la camisa tiene lo suyo)",
    destinos.length === 1 && destinos[0] === ove.id,
    destinos.join(","),
  );
  const { partidas: despues } = ponerEnLasOtras(pedido, fil.id);
  const camDespues = despues.find((p) => p.id === cam.id)!;
  comprobar(
    "la camisa conserva PEMEX y no recibe IMSS",
    bordadosDe(camDespues).every((e) => e.logo === "PEMEX") && logos(camDespues) === 1,
  );
}

console.log("\nUna línea, sin bloquear, cuando no hay posición equivalente");
{
  const lineas = loQueFaltaPonerAMano(
    [{ ...partida(OVEROL), noAplicado: [{ posicion: "Pecho izquierdo", motivo: "x" }] }],
    [`p${n}`],
  );
  comprobar(
    "«… no tiene Pecho izquierdo: ponlo a mano»",
    lineas.length === 1 && /no tiene Pecho izquierdo: ponlo a mano$/.test(lineas[0]!.linea),
    lineas[0]?.linea,
  );
}

console.log(fallas === 0 ? "\nTodo bien." : `\n${fallas} falla(s).`);
if (fallas > 0) process.exit(1);
