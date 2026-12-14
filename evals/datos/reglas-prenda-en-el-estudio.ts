/* La prenda del estudio y su personalización (orden de Diego, 2026-12-14:
 * «una lista desplegable para seleccionar alguna prenda y poder ir
 * personalizando específicamente esa, con la personalización 1 o 2 o 3 o 4…
 * para que al final no tengan que estar personalizando hasta la hoja del
 * pedido»). `src/lib/personalizacion/prenda-en-el-estudio.ts`.
 *   npx tsx evals/datos/reglas-prenda-en-el-estudio.ts
 * Prendas REALES del catálogo; logotipos de nombre sintético. */
import { readFileSync } from "node:fs";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { ELECCION_INICIAL, type Eleccion, type Partida } from "@/lib/calculo";
import { POSICION_DEFAULT } from "@/lib/bordado";
import { bordadosDe } from "@/lib/pedido-erp";
import { llevaBordado } from "@/lib/bordado-para-todas";
import {
  aplicarPersonalizacionEn,
  esHeredada,
  personalizacionDe,
  personalizacionesDelPedido,
  personalizadaAMano,
} from "@/lib/personalizaciones-del-pedido";
import {
  claveDelLogotipoPuesto,
  empezarPersonalizacionPropia,
  igualarPersonalizacion,
  opcionesDePersonalizacion,
  prendasDelEstudio,
  siguienteNumero,
  sustituyeLoPropio,
} from "@/lib/personalizacion/prenda-en-el-estudio";
import { pedirEnElEstudio, tomarIntencionDelEstudio } from "@/lib/intencion-del-estudio";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const playeras = PRENDAS.filter((p) => p.clase === "PT_PLAYERA" && /corta/i.test(p.manga));
const gorra = PRENDAS.find((p) => p.clase === "PT_GORRA")!;
let n = 0;
function partida(p: (typeof PRENDAS)[number], con?: Record<string, Eleccion>): Partida {
  const talla = p.tallas[0] ?? "0M";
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
const pecho = POSICION_DEFAULT.clave;
const logo = (nombre: string): Eleccion => ({
  ...ELECCION_INICIAL,
  logo: nombre,
  logoNombre: nombre,
  generado: true,
});
const logosDe = (p: Partida) =>
  bordadosDe(p)
    .map((e) => e.logo)
    .sort()
    .join(",");
const de = (ps: readonly Partida[], id: string) => ps.find((p) => p.id === id)!;
const estado = (ps: readonly Partida[], id: string) => {
  const e = prendasDelEstudio(ps).find((x) => x.id === id)!.estado;
  return e.tipo === "sin" ? "sin" : `${e.tipo}-${e.numero}`;
};

console.log("\n— La lista de prendas —");
const a = partida(playeras[0]!, { [pecho]: logo("ALFA") });
const b = partida(playeras[1]!);
const c = partida(playeras[2]!);
const cero = { ...partida(playeras[3]!), id: "cero" };
cero.renglones = cero.renglones.map((r) => ({ ...r, cantidad: 0 }));
{
  const lista = prendasDelEstudio([a, b, c, cero], a.id);
  comprobar("1 · ofrece las prendas con piezas, no la que quedó en cero", lista.length === 3);
  comprobar(
    "2 · la que se ve sale aunque esté en cero",
    prendasDelEstudio([a, cero], "cero").length === 2,
  );
  comprobar(
    "3 · cada una dice piezas y qué personalización lleva",
    lista[0]!.piezas === 3 &&
      lista[0]!.etiqueta === "Personalización 1" &&
      lista[1]!.etiqueta === "Sin personalización",
    JSON.stringify(lista.map((x) => x.etiqueta)),
  );
  comprobar(
    "4 · el título es «descripción · color»",
    lista[0]!.titulo === `${a.descripcion} · ${a.color}`,
  );
}

console.log("\n— «Igual que la Personalización N» —");
const pedido1 = igualarPersonalizacion([a, b, c], b.id, a.id);
{
  comprobar("5 · la prenda recibe el logotipo de la 1", logosDe(de(pedido1, b.id)) === "ALFA");
  comprobar(
    "6 · queda heredada («igual que»), no a mano",
    esHeredada(de(pedido1, b.id)) && estado(pedido1, b.id) === "igual-1",
    estado(pedido1, b.id),
  );
  comprobar(
    "7 · es exactamente lo que hace el interruptor de la hoja (mismo modelo)",
    JSON.stringify(pedido1) === JSON.stringify(aplicarPersonalizacionEn([a, b, c], b.id, a.id)),
  );
  comprobar("8 · ninguna otra prenda se toca", de(pedido1, a.id) === a && de(pedido1, c.id) === c);
  comprobar(
    "9 · igualarse a sí misma, a una prenda sin bordado o a una que no existe no cambia nada",
    JSON.stringify(igualarPersonalizacion([a, b, c], a.id, a.id)) === JSON.stringify([a, b, c]) &&
      JSON.stringify(igualarPersonalizacion([a, b, c], b.id, c.id)) === JSON.stringify([a, b, c]) &&
      JSON.stringify(igualarPersonalizacion([a, b, c], b.id, "x")) === JSON.stringify([a, b, c]),
  );
  const g = partida(gorra);
  comprobar(
    "10 · una gorra no recibe «igual que» (DEFINIDO 2026-10-23) y sólo se le ofrece la suya",
    JSON.stringify(igualarPersonalizacion([a, g], g.id, a.id)) === JSON.stringify([a, g]) &&
      opcionesDePersonalizacion([a, g], g.id).every((o) => o.tipo === "propia"),
  );
}

console.log("\n— «Su propia personalización»: crear la 2, la 3, la 4 —");
{
  const propia = empezarPersonalizacionPropia(pedido1, b.id);
  const pb = de(propia, b.id);
  comprobar(
    "11 · la heredada suelta lo heredado y queda marcada para bordar, vacía",
    bordadosDe(pb).length === 0 && !pb.aplicada && llevaBordado(pb),
  );
  comprobar("12 · el origen conserva su Personalización 1", de(propia, a.id) === a);
  comprobar(
    "13 · mientras no tenga bordado dice «Sin personalización» y la próxima es la 2",
    estado(propia, b.id) === "sin" && siguienteNumero(propia) === 2,
  );
  /* El estudio le pone OTRO logotipo (lo escribe `setEleccion`). */
  const poner = (ps: readonly Partida[], id: string, nombre: string) =>
    ps.map((p) =>
      p.id === id
        ? {
            ...p,
            renglones: p.renglones.map((r) => ({ ...r, elecciones: { [pecho]: logo(nombre) } })),
          }
        : p,
    );
  const con2 = poner(propia, b.id, "BETA");
  comprobar(
    "14 · con un logotipo distinto ya es la Personalización 2",
    estado(con2, b.id) === "propia-2" && estado(con2, a.id) === "propia-1",
    `${estado(con2, a.id)} / ${estado(con2, b.id)}`,
  );
  const con3 = poner(empezarPersonalizacionPropia(con2, c.id), c.id, "GAMA");
  const d = partida(playeras[3]!);
  const con4 = poner(empezarPersonalizacionPropia([...con3, d], d.id), d.id, "DELTA");
  comprobar(
    "15 · una tercera y una cuarta prenda crean la 3 y la 4",
    [a.id, b.id, c.id, d.id].map((id) => estado(con4, id)).join() ===
      "propia-1,propia-2,propia-3,propia-4",
    [a.id, b.id, c.id, d.id].map((id) => estado(con4, id)).join(),
  );
  comprobar(
    "16 · una prenda que ya lleva la suya no se vacía al volver a elegir «la suya»",
    JSON.stringify(empezarPersonalizacionPropia(con4, b.id)) === JSON.stringify(con4),
  );

  console.log("\n— Las opciones de cada prenda —");
  const ops = opcionesDePersonalizacion(con4, d.id);
  comprobar(
    "17 · a la 4 se le ofrece igualarse a la 1, 2 y 3 y la suya sale elegida",
    ops.map((o) => `${o.tipo}-${o.numero}${o.actual ? "*" : ""}`).join() ===
      "igual-1,igual-2,igual-3,propia-4*",
    ops.map((o) => `${o.tipo}-${o.numero}${o.actual ? "*" : ""}`).join(),
  );
  const opsB = opcionesDePersonalizacion(pedido1, b.id);
  comprobar(
    "18 · a la heredada: «igual que la 1» elegida y «su propia (nueva: 2)»",
    opsB.map((o) => `${o.tipo}-${o.numero}${o.actual ? "*" : ""}`).join() === "igual-1*,propia-2",
    opsB.map((o) => `${o.tipo}-${o.numero}${o.actual ? "*" : ""}`).join(),
  );

  console.log("\n— Elegir otra personalización para una prenda que llevaba la suya —");
  comprobar(
    "19 · se avisa antes sólo si su juego no vive en ninguna otra prenda",
    sustituyeLoPropio(con4, d.id) && !sustituyeLoPropio(pedido1, b.id),
  );
  const d2 = igualarPersonalizacion(con4, d.id, b.id);
  comprobar(
    "20 · la 4 pasa a «igual que la 2» y el pedido queda con 3 personalizaciones",
    estado(d2, d.id) === "igual-2" &&
      logosDe(de(d2, d.id)) === "BETA" &&
      personalizacionesDelPedido(d2).length === 3,
    estado(d2, d.id),
  );
  /* Otras heredaban de la prenda que cambia de bando: no pierden lo suyo. */
  const e = partida(playeras[4] ?? playeras[0]!);
  const conHeredera = igualarPersonalizacion([...con4, e], e.id, d.id);
  comprobar("21 · (preparación) e hereda la 4", estado(conHeredera, e.id) === "igual-4");
  const relevo = igualarPersonalizacion(conHeredera, d.id, a.id);
  comprobar(
    "22 · si el origen de una personalización cambia de bando, su heredera la conserva",
    logosDe(de(relevo, e.id)) === "DELTA" &&
      personalizadaAMano(de(relevo, e.id)) &&
      personalizacionDe(de(relevo, e.id), personalizacionesDelPedido(relevo)) !== null &&
      estado(relevo, d.id) === "igual-1",
    `${estado(relevo, d.id)} / ${estado(relevo, e.id)}`,
  );
}

console.log("\n— Cambiar de prenda no pierde nada —");
{
  /* Cambiar de prenda es sólo elegir cuál se ve: ninguna función de este
   * módulo se llama, y las de consulta no escriben. */
  const antes = JSON.stringify(pedido1);
  prendasDelEstudio(pedido1, b.id);
  opcionesDePersonalizacion(pedido1, a.id);
  opcionesDePersonalizacion(pedido1, b.id);
  sustituyeLoPropio(pedido1, a.id);
  comprobar(
    "23 · consultar la lista y las opciones no cambia el pedido",
    antes === JSON.stringify(pedido1),
  );
  const fuente = readFileSync("src/components/flujo/Paso3Bordado.tsx", "utf8");
  comprobar(
    "24 · la lista del estudio cambia de prenda CONSERVANDO lo asignado",
    /onPrenda=\{\(p\) => irAPrenda\(p, false\)\}/.test(fuente),
  );
  comprobar(
    "25 · decidir la personalización tira la firma (lo firmado ya no es lo que se borda)",
    /function escribirPersonalizacion[\s\S]{0,900}setFirma\(null\)/.test(fuente),
  );
  comprobar(
    "26 · la lista vive sólo dentro del estudio, no en «1 Logotipo» (DEFINIDO 2026-10-28)",
    /\{enEstudio && !arteEnCurso && !enHilos && \(\s*<div className="mb-1">\s*<PrendaDelEstudio/.test(
      fuente,
    ),
  );
}

console.log("\n— La intención del carrito («Tamaño e hilos») —");
{
  tomarIntencionDelEstudio();
  pedirEnElEstudio({ partidaId: "p-x", que: "tamano" });
  comprobar("27 · no se entrega a otra prenda", tomarIntencionDelEstudio("p-y") === null);
  const i = tomarIntencionDelEstudio("p-x", 1000);
  comprobar("28 · se entrega a la suya", i?.que === "tamano" && i.partidaId === "p-x");
  comprobar(
    "29 · el montaje doble inmediato de ESA prenda la vuelve a recibir; otra prenda o más tarde, no",
    tomarIntencionDelEstudio("p-x", 1500)?.que === "tamano" &&
      tomarIntencionDelEstudio("p-y", 1500) === null &&
      tomarIntencionDelEstudio(undefined, 1500) === null &&
      tomarIntencionDelEstudio("p-x", 3001) === null,
  );
  pedirEnElEstudio({ partidaId: "p-x", que: "tamano" });
  pedirEnElEstudio({ partidaId: "p-z", que: "hilos" });
  comprobar(
    "30 · un recado nuevo sustituye al anterior",
    tomarIntencionDelEstudio()?.que === "hilos",
  );
  comprobar(
    "31 · abre en el logotipo YA PUESTO: ni el que espera posición ni un texto",
    claveDelLogotipoPuesto({
      t: { ...ELECCION_INICIAL, modo: "texto" },
      s: { ...logo("ALFA"), sinPosicion: true },
      k: logo("BETA"),
    }) === "k" && claveDelLogotipoPuesto({ s: { ...logo("ALFA"), sinPosicion: true } }) === null,
  );
  const editor = readFileSync("src/components/flujo/paso3/Editor.tsx", "utf8");
  comprobar(
    "32 · el estudio toma el recado de SU prenda al montarse y abre tamaño o hilos",
    /tomarIntencionDelEstudio\(partida\.id\)/.test(editor) &&
      /intencion\?\.que === "tamano"/.test(editor) &&
      /abrirEnHilos=\{hilosPorAbrir && enfocada === intencion\?\.clave\}/.test(editor),
  );
}

console.log(fallas === 0 ? "\nTodo en regla." : `\n${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
