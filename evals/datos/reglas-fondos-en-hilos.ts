import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/* 2026-11-13 · LOS FONDOS VIVEN EN EL ESTUDIO DE LOS HILOS (Diego: «quita el
 * EDITOR EN VIVO y las opciones de transparente, claro y oscuro, ponlas en la
 * sección del estudio de los hilos. En el estudio de los hilos, haz más grande
 * la parte de la imagen»).
 *
 * Fija, leyendo el código, que:
 *  - «¿Así está bien?» (ResultadoDelLogotipo) y el arreglo (ArregloDelLogotipo)
 *    no montan el editor en vivo ni ofrecen los tres fondos;
 *  - el estudio de los hilos los ofrece y, en el pedido (Logo.tsx), su elección
 *    es el arte que continúa (`onFondoFinal` → `elegirFondoFinal`);
 *  - el arreglo abre el estudio de los hilos («Hilos y fondo»);
 *  - la imagen del estudio en el pedido es más grande que los 23vh de antes. */
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const leer = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");
let fallas = 0;
const ok = (q: string, b: boolean, d = "") => {
  console.log(`${b ? "  ok  " : " FALLA"}  ${q}${d ? " — " + d : ""}`);
  if (!b) fallas++;
};

const resultado = leer("src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx");
const arreglo = leer("src/components/flujo/paso3/ArregloDelLogotipo.tsx");
const hilos = leer("src/components/erp/bordado/portal/hilos/SeccionDeHilos.tsx");
const logo = leer("src/components/flujo/paso3/Logo.tsx");
const css = leer("src/components/erp/bordado/portal/hilos/hilos.css");

ok("«¿Así está bien?» no monta el editor en vivo", !/<EditorEnVivo\b/.test(resultado));
ok("«¿Así está bien?» no ofrece los fondos", !/data-testid=\{`fondo-\$\{/.test(resultado));
ok("el arreglo no monta el editor en vivo", !/<EditorEnVivo\b/.test(arreglo));
ok("el arreglo no ofrece los fondos", !/arreglo-fondo-/.test(arreglo));
ok("el arreglo abre los hilos («Hilos y fondo»)", /arreglo-hilos-y-fondo/.test(arreglo));
ok(
  "Logo.tsx: «Hilos y fondo» del arreglo abre la sección de hilos",
  /* Se lee el cuerpo entero del manejador (hasta su «}}» de cierre), no una
   * ventana de N caracteres: así no se rompe al sumarle otra instrucción. */
  /setSeccionHilos\(true\)/.test(/onHilosYFondo=\{\(\) => \{([^}]*)\}\}/.exec(logo)?.[1] ?? ""),
);
ok(
  "los hilos ofrecen Transparente · Claro · Oscuro",
  /que: "Transparente"/.test(hilos) && /que: "Claro"/.test(hilos) && /que: "Oscuro"/.test(hilos),
);
ok("los hilos aceptan onFondoFinal", /onFondoFinal\?: \(f: FondoFinal\) => void/.test(hilos));
ok(
  "en el pedido, el fondo de los hilos es el arte que continúa",
  /<SeccionDeHilos[\s\S]{0,1200}onFondoFinal=\{\(f\) => void elegirFondoFinal\(f\)\}/.test(logo),
);
ok(
  "Logo.tsx ya no pasa el editor ni los fondos a «¿Así está bien?»",
  !/editor: \{\s*base:/.test(logo) && !/onFondoFinal: \(f/.test(logo),
);

/* La vía HD es el nuevo arte sin fondo: con Claro/Oscuro elegidos, el estudio
 * no debe leer el `fondoBase` de la versión rápida. */
ok(
  "la llegada de la HD actualiza fondoBase y reaplica el fondo elegido",
  /fondoBase: base \}/.test(logo) && /componerSobreFondo\(base, fondo\)/.test(logo),
);

/* La imagen del estudio en el pedido: la última regla de `.hl-img` gana. */
const reglasImg = [
  ...css.matchAll(/\[data-testid="seccion-de-hilos-paso3"\] \.hl-img \{\s*max-height: ([^;]+);/g),
].map((m) => m[1]!.trim());
const ultima = reglasImg.at(-1) ?? "";
const vh = Number(ultima.match(/(\d+(?:\.\d+)?)vh/)?.[1] ?? 0);
ok("la imagen del estudio en el pedido pasa de 23vh", vh > 23, ultima);

console.log(fallas ? `\n${fallas} fallas` : "\ntodo ok");
process.exit(fallas ? 1 : 0);
