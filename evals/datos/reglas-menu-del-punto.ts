import { posicionesDelMapa, posicionDeClave } from "@/lib/mapa-de-posiciones";
import { usosDePosicionEnLaPrenda } from "@/lib/erp/uso-reciente";
import { regionDeLaClave, renglonesDelMenuDelPunto, textoDelRenglon } from "@/lib/menu-del-punto";

/* EL MENÚ DEL CLIC DERECHO SOBRE UN PUNTO VERDE (Diego, 2026-10-26).
 * Como el punto de venta (`UscImagenPrendaPosicion.cs:281-371`): las
 * subposiciones de la región, cada una con su descripción del ERP, su clave
 * (línea · sublínea · posición) y las coordenadas de su región; aquí, de la
 * más usada a la menos. Correr: `tsx evals/datos/reglas-menu-del-punto.ts`. */

let fallas = 0;
const comprobar = (nombre: string, ok: boolean, detalle = "") => {
  console.log(`${ok ? "ok " : "FALLA"}  ${nombre}${detalle ? ` · ${detalle}` : ""}`);
  if (!ok) fallas++;
};

const CAMISA = "CACSML0B5501C";
const mapa = posicionesDelMapa(CAMISA);
const pecho = mapa.find((f) => f.nombre === "Pecho izquierdo");
comprobar("la camisa tiene «Pecho izquierdo»", Boolean(pecho));
const subs = (pecho?.grupos?.flatMap((g) => g.especificas) ?? pecho?.especificas ?? []).map(
  (x) => ({ clave: x.clave, descripcion: x.descripcion, nota: x.nota }),
);
const { usos } = usosDePosicionEnLaPrenda(CAMISA);
const menu = renglonesDelMenuDelPunto(subs, usos, CAMISA);

comprobar("el menú trae renglones", menu.length > 0, `${menu.length}`);
comprobar(
  "todas, sin repetir",
  new Set(menu.map((r) => r.clave)).size === menu.length &&
    menu.length === new Set(subs.map((x) => x.clave)).size,
);
comprobar(
  "de la más usada a la menos",
  menu.every((r, i) => i === 0 || (menu[i - 1]!.usos ?? -1) >= (r.usos ?? -1)),
  menu
    .slice(0, 4)
    .map((r) => `${r.clave}:${r.usos ?? "—"}`)
    .join(" "),
);
comprobar(
  "cada renglón lleva la descripción del ERP y su clave partida",
  menu.every(
    (r) =>
      textoDelRenglon(r).nombre.length > 0 && `${r.linea}${r.sublinea}${r.posicion}` === r.clave,
  ),
);
comprobar(
  "las de la camisa traen región con coordenadas del ERP",
  menu.some((r) => r.region && Number.isFinite(r.region.left) && Number.isFinite(r.region.top)),
);
const t = menu[0] ? textoDelRenglon(menu[0]) : null;
comprobar(
  "el texto dice clave y coordenadas",
  Boolean(t && /^Clave \w+-\w+-\w+/.test(t.ficha) && /\(X \d+, Y \d+\)/.test(t.ficha)),
  t ? `${t.nombre} | ${t.ficha}` : "",
);

/* Sólo posiciones de la camisa: ninguna de bata ni de otro tipo de prenda. */
comprobar(
  "ninguna subposición es de bata",
  menu.every((r) => !/\bBATA\b/i.test(r.descripcion)),
);

/* Con región (el punto de espalda o de puño) sólo salen las de ESA región. */
const unaClave = menu.find((r) => r.region)?.clave;
const region = unaClave ? regionDeLaClave(unaClave, CAMISA) : null;
const deUna = renglonesDelMenuDelPunto(subs, usos, CAMISA, region);
comprobar(
  "con región, sólo las de esa región",
  deUna.length > 0 && deUna.every((r) => r.region?.id === region),
  `${deUna.length} de ${menu.length}`,
);

/* Al escoger, el punto se mueve: la posición exacta resuelve a su fila con
 * la descripción del ERP (`conLaEspecifica`). */
const otra = menu.find((r) => r.clave !== pecho?.clave);
const p = otra ? posicionDeClave(otra.clave, CAMISA) : null;
comprobar(
  "escoger una subposición la resuelve en su fila",
  Boolean(p && p.clave === otra!.clave && p.descripcion.trim() === otra!.descripcion),
  p ? `${p.nombre} ${p.xPct},${p.yPct}` : "",
);

console.log(fallas === 0 ? "\nTodo bien." : `\n${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
