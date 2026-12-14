import { defineConfig, devices } from "@playwright/test";

/* Pruebas de interfaz · en la pantalla real donde se va a usar.
 *
 * El viewport no es un detalle: el sistema vive en un iPad de mostrador, y
 * media docena de defectos de esta sesión —el estudio cortado, los blancos de
 * 32 px, el logotipo de la manga volando— solo se ven en ese tamaño. Por eso
 * el proyecto por defecto es un iPad en horizontal, no un escritorio.
 *
 * Levanta el servidor de producción, no el de desarrollo: lo que se prueba es
 * lo que se despliega.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  /* Un worker por archivo, no uno para todo. Cada prueba abre su propio
   * contexto de navegador —su propio localStorage, su propio borrador—, así
   * que los archivos no se pisan entre sí; lo que sí comparte estado es una
   * prueba con la siguiente DEL MISMO archivo, y eso es justo lo que
   * `fullyParallel: false` sigue conservando. La regresión completa baja de
   * minutos a poco más de uno en la máquina de trabajo (16 núcleos), que es
   * la diferencia entre verificar cada cambio y verificar al final. */
  fullyParallel: false,
  /* SEIS WORKERS ERAN DEMASIADOS PARA UN SOLO SERVIDOR, y lo pagaba la
   * confianza en la suite.
   *
   * Con seis, dos corridas seguidas del mismo commit daban fallos DISTINTOS:
   * una tumbaba cuatro de `recepcion-logo` y dos de `umbral` (spec que ya no
   * existe: se retiró con la pantalla en reposo, commit 9363a76); la siguiente,
   * esas pasaban y caían tres de `deteccion-de-hilos`, `cobro`, `ficha` y
   * `flujo`. Solo una coincidía. Las mismas veintiuna, con dos workers, pasan
   * todas.
   *
   * Un fallo que cambia de sitio entre corridas no es un defecto: es la suite
   * peleándose consigo misma. Y cuesta caro —no en minutos, en credibilidad—:
   * una prueba roja que no lo está enseña a ignorar las rojas, y el día que una
   * sea de verdad nadie la va a creer. Hoy mismo se perdió media hora
   * comprobando contra el árbol limpio siete fallos que no existían.
   *
   * Tres son suficientes: la regresión completa sigue por debajo de los diez
   * minutos y los resultados se repiten. Si alguien los vuelve a subir, que sea
   * midiendo esto primero. */
  workers: process.env["CI"] ? 1 : 3,
  retries: process.env["CI"] ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "es-MX",
    /* EL MUNDO NUEVO FLOTA (rediseño 2026-09-30): las burbujas y el hilo se
     * mueven sin parar y Playwright no puede tocar algo que nunca queda quieto.
     * Las pruebas corren con «movimiento reducido», la misma preferencia real de
     * accesibilidad: la interfaz pinta su estado final y quieto. */
    reducedMotion: "reduce",
    /* SIN BROTLI. El servidor de `vite preview` (nitro) comprime CADA archivo
     * al vuelo con brotli calidad máxima cuando el navegador lo acepta: el
     * modelo (8.9 MB) y el wasm de onnxruntime (14 MB) tardaban 15–30 s en
     * Chromium (curl sin compresión: 0.02 s). Desde la lógica v2 el
     * pre-análisis ESPERA al detector, así que esa espera —que en producción
     * no existe así— se comía el presupuesto de cada prueba del logotipo.
     * Con gzip baja a ~1 s. */
    extraHTTPHeaders: { "accept-encoding": "gzip, deflate" },
  },
  projects: [
    {
      name: "ipad",
      /* Viewport, densidad y gestos de iPad, pero motor Chromium: es el que
       * está instalado en la máquina de trabajo y lo que se comprueba aquí
       * —medidas de los blancos, flujo, borrador— no depende del motor. */
      use: { ...devices["iPad (gen 7) landscape"], browserName: "chromium" },
    },
    {
      /* LA PANTALLA OBJETIVO DESDE EL 2026-10-15 (orden de Diego): 1920×1080
       * horizontal, «siempre». Ver docs/FLUJO-2026-10-15.md. El iPad horizontal
       * se queda para la regresión de lo que ya existía. */
      name: "horizontal-1920x1080",
      use: {
        browserName: "chromium",
        viewport: { width: 1920, height: 1080 },
        deviceScaleFactor: 1,
        hasTouch: true,
      },
    },
  ],
  /* `reuseExistingServer` no es un detalle de CI: es el atajo del día a día.
   * Si ya hay algo escuchando en 4173, Playwright no reconstruye —y la
   * reconstruccion es la mitad del reloj de una corrida—. Por eso conviene
   * dejar `npm run e2e:servidor` levantado en otra terminal mientras se
   * itera, y reconstruir a mano (`npm run build`) solo al tocar src/. */
  webServer: {
    command: "npm run build && npx vite preview --port 4173",
    port: 4173,
    reuseExistingServer: true,
    timeout: 240_000,
    /* La reconstrucción por IA con el proveedor SIMULADO: sin red y sin costo.
     * Sólo contesta para fotos con fixture en esa carpeta (por medidas); para
     * cualquier otra dice «no disponible», que es lo mismo que apagado, así
     * que las demás pruebas ven el comportamiento de siempre. Ver
     * e2e/reconstruccion-ia.spec.ts. */
    env: {
      /* LA SUITE NO DEPENDE DEL .env.local DE QUIEN LA CORRE. Vite lee
       * `.env.local`, y si ahí vive `VITE_ERP_BRIDGE_URL` (la máquina de
       * trabajo, con el bridge del ERP) el build de pruebas sale en modo
       * `directo` y `v37-pedido-multifamilia` y `v41-sin-erp` fallan sólo en
       * esa máquina. Una variable del proceso gana sobre los archivos .env
       * (Vite 8, loadEnv), así que vaciarla aquí construye el modo `servidor`
       * —el de sin bridge— sólo para Playwright; el build de producción no se
       * toca. */
      VITE_ERP_BRIDGE_URL: "",
      VITE_ERP_MODO: "",
      /* La sesión sembrada de `e2e/entrar.ts` («sesion-de-prueba») sólo vale
       * si el SERVIDOR lo declara; producción nunca lo hace (2026-12-14). */
      AUTH_MODO: "pruebas",
      IMAGEN_IA_PROVEEDOR: "simulado",
      IMAGEN_IA_SIMULADO_DIR: "e2e/fixtures/reconstruccion",
    },
  },
});
