import {
  destinoDeSubida,
  ESPERA_MAX_DEL_SONDEO_MS,
  conTopeDelSondeo,
  esperaDelSondeo,
  nuevaSesion,
  PATRON_SESION,
  sesionValida,
} from "@/lib/destino-de-subida";

/* A dónde manda el código QR del logotipo · `destino-de-subida.ts`.
 *
 * Esta es la primera puerta del camino del arte: si el código no lleva al
 * celular del cliente a la pantalla de subida, no hay logotipo que ajustar y
 * no hay nada que bordar. El defecto que se prueba aquí llegó de mostrador
 * como «el código no me manda a ningún lado», y no daba error en ninguna
 * pantalla: la tablet se quedaba esperando y el celular abría una página en
 * blanco.
 *
 * Lo que se comprueba no es que la dirección sea bonita, sino que el sistema
 * SEPA hasta dónde llega y lo DIGA. Una dirección que no puede funcionar no se
 * pinta como si pudiera. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const SESION = "abc123def456";

console.log("\nLa direccion de la tablet NO sale de la tablet: es el defecto reportado");
for (const origen of [
  "http://localhost:8080",
  "http://127.0.0.1:8080",
  "http://[::1]:8080",
  "http://tablet.localhost",
]) {
  const d = destinoDeSubida(SESION, origen);
  comprobar(`${origen} no sale de la tablet`, d.alcance === "no-sale-de-la-tablet", d.alcance);
}
const enLocalhost = destinoDeSubida(SESION, "http://localhost:8080");
comprobar("y se avisa, no se calla", enLocalhost.aviso !== null);
comprobar(
  "el aviso dice que el celular se va a ver a si mismo",
  enLocalhost.aviso!.includes("él mismo") && enLocalhost.aviso!.includes("página en blanco"),
  String(enLocalhost.aviso),
);
comprobar(
  "y dice como arreglarlo",
  enLocalhost.aviso!.includes("VITE_URL_PUBLICA"),
  String(enLocalhost.aviso),
);

console.log("\nUna direccion de la red de la sucursal llega, pero solo por la misma Wi-Fi");
for (const origen of [
  "http://192.168.1.50:8080",
  "http://10.0.0.5",
  "http://172.16.0.1",
  "http://172.31.255.254",
  "http://169.254.3.4",
  "http://tablet.local",
]) {
  const d = destinoDeSubida(SESION, origen);
  comprobar(`${origen} es de red local`, d.alcance === "red-local", d.alcance);
}
const enRed = destinoDeSubida(SESION, "http://192.168.1.50:8080");
comprobar(
  "y el aviso nombra el caso real: el cliente con datos moviles",
  enRed.aviso !== null && enRed.aviso.includes("datos") && enRed.aviso.includes("Wi-Fi"),
  String(enRed.aviso),
);

console.log("\nLos bordes del rango privado 172.16-31 no se pasan de largo");
comprobar(
  "172.15.0.1 ya NO es privada",
  destinoDeSubida(SESION, "http://172.15.0.1").alcance === "publica",
);
comprobar("172.32.0.1 tampoco", destinoDeSubida(SESION, "http://172.32.0.1").alcance === "publica");
comprobar(
  "pero 172.16.0.0 y 172.31.255.255 si",
  destinoDeSubida(SESION, "http://172.16.0.0").alcance === "red-local" &&
    destinoDeSubida(SESION, "http://172.31.255.255").alcance === "red-local",
);

console.log("\nUna direccion publica llega a cualquier celular, y no arrastra aviso");
const publica = destinoDeSubida(SESION, "https://unitam-pv-nt.vercel.app");
comprobar("es publica", publica.alcance === "publica");
comprobar("y no hay nada que advertir", publica.aviso === null, String(publica.aviso));

console.log("\nSin direccion NO se promete alcance: el hueco se declara");
/* Pasa cuando la pagina se arma en el servidor —no hay `window` del cual sacar
 * la barra— o cuando lo que llego no es una direccion. Antes esto salia como
 * «publica» con `aviso: null`: la pantalla juraba que el codigo funcionaba con
 * datos moviles sobre una ruta relativa que no lleva a ningun lado. */
for (const origen of ["", "no-es-una-url", "   "]) {
  const d = destinoDeSubida(SESION, origen);
  comprobar(`«${origen}» se declara sin direccion`, d.alcance === "sin-direccion", d.alcance);
  comprobar(`  y avisa en lugar de prometer`, d.aviso !== null);
}
comprobar(
  "el aviso dice que todavia no se sabe la direccion",
  destinoDeSubida(SESION, "").aviso!.includes("no se sabe"),
);

console.log("\nLa direccion siempre termina en la pantalla de subida de ESA sesion");
for (const origen of ["https://unitam-pv-nt.vercel.app", "http://192.168.1.50:8080", ""]) {
  comprobar(
    `${origen || "(vacia)"} termina en /subir/${SESION}`,
    destinoDeSubida(SESION, origen).url.endsWith(`/subir/${SESION}`),
  );
}
comprobar(
  "y cada sesion tiene la suya",
  destinoDeSubida("aaa111", "https://x.mx").url !== destinoDeSubida("bbb222", "https://x.mx").url,
);

console.log("\nEl id de sesion que se genera es el que el servidor acepta");
/* El patron vive junto al generador a proposito. Cuando viven separados, un
 * cambio en el generador se vuelve un rechazo silencioso: el celular sube la
 * imagen, el servidor la descarta por «Sesion invalida», y la tablet espera
 * para siempre. */
const sesiones = Array.from({ length: 500 }, () => nuevaSesion());
comprobar("las 500 pasan el validador del servidor", sesiones.every(sesionValida));
comprobar(
  "miden 20 caracteres",
  sesiones.every((s) => s.length === 20),
);
comprobar(
  "y nunca menos de 16: por debajo de eso se adivina",
  sesiones.every((s) => s.length >= 16),
);
comprobar(
  "y son todas distintas: el aislamiento depende de eso",
  new Set(sesiones).size === 500,
  String(new Set(sesiones).size),
);

console.log("\nEl validador rechaza lo que no tiene la forma");
comprobar("vacia no pasa", !sesionValida(""));
comprobar("cinco caracteres no pasan", !sesionValida("abc12"));
comprobar("seis ya no pasan: se adivinan", !sesionValida("abc123"));
comprobar("quince no pasan", !sesionValida("a".repeat(15)));
comprobar("dieciseis si", sesionValida("a".repeat(16)));
comprobar("33 no pasan", !sesionValida("a".repeat(33)));
comprobar("32 si", sesionValida("a".repeat(32)));
comprobar("mayusculas no pasan", !sesionValida("ABC123DEF456GHI789"));
comprobar("con guion no pasa", !sesionValida("abc-123def456ghi78"));
comprobar(
  "con barra no pasa: es lo que evita salirse de la ruta",
  !sesionValida("abc/123def456ghi78"),
);
comprobar("el patron es el mismo objeto que se exporta", PATRON_SESION.test("abc123def456ghi7"));

console.log("\nEl sondeo de la tablet se espacia sólo después de avisar");
comprobar("sin fallos, ritmo de siempre", esperaDelSondeo(800, 0, 8) === 800);
comprobar("antes del umbral, ritmo de siempre", esperaDelSondeo(800, 7, 8) === 800);
comprobar("en el umbral, el doble", esperaDelSondeo(800, 8, 8) === 1600);
comprobar(
  "con muchos fallos, nunca pasa del tope",
  esperaDelSondeo(800, 500, 8) === ESPERA_MAX_DEL_SONDEO_MS,
);
comprobar("un intervalo mayor que el tope no se acorta", esperaDelSondeo(9000, 50, 3) === 9000);

/* Una pregunta colgada no apaga el QR (2026-11-13). */
await (async () => {
  const colgada = new Promise<string>(() => {});
  const r = await conTopeDelSondeo(colgada, 30).then(
    () => "contestó",
    (e: unknown) => (e instanceof Error ? e.message : "otro"),
  );
  comprobar("una pregunta colgada se suelta al tope", r === "El sistema tardó en contestar.");
  const buena = await conTopeDelSondeo(Promise.resolve("ok"), 30);
  comprobar("una respuesta a tiempo pasa igual", buena === "ok");
})();

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
