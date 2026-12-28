import base from "../playwright.config";

/* LA CARPETA DE IIS, PROBADA COMO EN EL SERVIDOR (2026-12-28, antes de entregar la V12).
 *
 * El sitio, el bridge y el node.exe salen de la carpeta INSTALADORES Vn, detrás de
 * `instalador-iis/simulador-iis.mjs` (se porta como ARR con el web.config de la
 * carpeta). El bridge lee el ERP real y valida la sesión de verdad: la firma la da
 * `scripts/firmar-sesion-de-prueba.ts` con el secreto de ESE bridge (FIRMA_IIS).
 * Se entra por `servidor.lan` para que el navegador NO esté en contexto seguro,
 * como en http://172.16.0.17:50797. Nunca se levanta un pedido: la sesión va con
 * envioReal=false y el bridge de prueba con el alta de clientes en ensayo.
 *
 * Sirve para lo que sólo falla detrás de IIS: funciones de servidor sin
 * ERP_API_URL/ERP_API_KEY (el servidor de UNITAM no las tiene), rutas del
 * web.config, variables VITE_* del paquete. */
const url = process.env["IIS_URL"] ?? "http://servidor.lan:50897";
const puerto = new URL(url).port || "80";

export default {
  ...base,
  testDir: ".",
  testMatch: /iis-.*\.spec\.ts$/,
  webServer: undefined,
  workers: 1,
  retries: 0,
  projects: [
    {
      name: "iis-1920",
      use: {
        browserName: "chromium",
        viewport: { width: 1920, height: 1080 },
        deviceScaleFactor: 1,
        hasTouch: true,
        launchOptions: {
          args: [`--host-resolver-rules=MAP servidor.lan:${puerto} 127.0.0.1:${puerto}`],
        },
      },
    },
  ],
  use: { ...base.use, baseURL: url },
};
