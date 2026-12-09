import { readFileSync } from "node:fs";
import {
  _reiniciarRelevoDelPedido,
  acusesEntregados,
  acusesPendientes,
  cuantasEnLaCola,
  escuchaEnPantalla,
  hayRelevoVivo,
  olvidarRelevoDelPedido,
  ponerEnLaCola,
  primeraVezQueLlega,
  sesionDelRelevo,
  sesionParaElFondo,
  VIVE_MS,
} from "@/lib/relevo-del-pedido";

/* El relevo del celular es DEL PEDIDO · `relevo-del-pedido.ts` (auditoría
 * 2026-11-12): se reusa dentro del mismo pedido, se olvida con el siguiente,
 * el oyente de fondo sólo escucha cuando el código no está en pantalla, y la
 * imagen se borra del servidor sólo cuando la tablet la acusa. */

let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas += 1;
}

_reiniciarRelevoDelPedido();
const t0 = 1_000_000;
console.log("\nDentro del mismo pedido el código se reusa (Diego, 2026-10-26)");
const a = sesionDelRelevo(t0);
const b = sesionDelRelevo(t0 + 60_000);
comprobar("la segunda apertura reusa la sesión", a.sesion === b.sesion && b.reusada);

console.log("\nPedido nuevo, relevo nuevo");
ponerEnLaCola({ dataUrl: "data:image/png;base64,AA", nombre: "a.png" });
comprobar("hay una en la cola antes de olvidar", cuantasEnLaCola() === 1);
olvidarRelevoDelPedido();
comprobar("olvidar vacía la cola", cuantasEnLaCola() === 0);
comprobar("olvidar mata el código", !hayRelevoVivo(t0 + 60_000));
const c = sesionDelRelevo(t0 + 61_000);
comprobar("el siguiente pedido estrena sesión", c.sesion !== a.sesion && !c.reusada);
comprobar(
  "pedido-erp.tsx olvida el relevo al reiniciar",
  /const reiniciar = useCallback\(\(\) => \{[\s\S]*?olvidarRelevoDelPedido\(\);[\s\S]*?\}, \[/.test(
    readFileSync("src/lib/pedido-erp.tsx", "utf8"),
  ),
);

console.log("\nEl oyente de fondo no compite con el código en pantalla");
comprobar("sin código en pantalla, escucha el fondo", sesionParaElFondo(t0 + 62_000) === c.sesion);
const soltar = escuchaEnPantalla();
comprobar("con el código en pantalla, el fondo calla", sesionParaElFondo(t0 + 62_000) === null);
soltar();
soltar();
comprobar("soltar dos veces no descuadra", sesionParaElFondo(t0 + 62_000) === c.sesion);
comprobar("sesión vencida: el fondo calla", sesionParaElFondo(t0 + 61_000 + VIVE_MS) === null);

console.log("\nEl acuse de recibo");
comprobar("la primera vez que llega se toma", primeraVezQueLlega(c.sesion, "img1"));
comprobar("la misma otra vez (acuse perdido) no", !primeraVezQueLlega(c.sesion, "img1"));
comprobar("queda pendiente de acusar", acusesPendientes(c.sesion).join() === "img1");
acusesEntregados(c.sesion, ["img1"]);
comprobar("acusada, ya no se manda", acusesPendientes(c.sesion).length === 0);
comprobar(
  "si la acusada vuelve a llegar, se vuelve a acusar",
  !primeraVezQueLlega(c.sesion, "img1"),
);
comprobar("…y queda otra vez pendiente", acusesPendientes(c.sesion).join() === "img1");
acusesEntregados(c.sesion, ["img1"]);
comprobar(
  "la tablet no corta antes de volver a acusar (no se atora la cola)",
  !/vistos\.current\.has\(r\.id\)\s*\|\|/.test(
    readFileSync("src/components/erp/bordado/LlegaDelCelular.tsx", "utf8"),
  ),
);
comprobar(
  "los acuses de otra sesión no se mezclan",
  acusesPendientes("otra-sesion-xyz").length === 0,
);

const relay = readFileSync("src/lib/relay-logo.ts", "utf8");
comprobar(
  "consultarLogo con acuse recoge sin borrar y borra lo acusado",
  /acuse: z\.array/.test(relay) &&
    /await acusar\(sesion, ids\)/.test(relay) &&
    /recoger\(sesion, conAcuse\)/.test(relay),
);
/* Desde «El QR funciona desde cualquier red» (DEFINIDO-POR-DIEGO.md, 0e24faa1)
 * el acuse vive en `consultaLocal`, que comparten la función de servidor y
 * `/api/relevo-logo`: las dos puertas deben pasar por ahí con el acuse. */
comprobar(
  "la función de servidor y /api/relevo-logo acusan por el mismo camino",
  /consultaLocal\(data\.sesion, data\.acuse\)/.test(relay) &&
    /consultaLocal\(sesion, acuse\)/.test(relay),
);
comprobar(
  "sin acuse sigue borrando al leer (/logotipo)",
  /if \(!conservar\) almacen\.delete/.test(relay),
);

console.log("\nEl celular no se queda en «Subiendo…»");
comprobar(
  "la subida tiene tope y lleva a reintentar",
  /TOPE_DE_SUBIDA_MS/.test(readFileSync("src/routes/subir.$sesion.tsx", "utf8")),
);

_reiniciarRelevoDelPedido();
console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en verde");
if (fallas) process.exit(1);
