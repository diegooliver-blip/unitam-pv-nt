import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { readdirSync } from "node:fs";

/* EL BASTIDOR SE LEE DE UN VISTAZO (`portal/BastidorClaro.tsx`).
 *
 * Monta el componente con su banco (`portal/BancoDelBastidor.tsx`) encima del
 * sitio real —sus tokens y su CSS—, porque el enganche en el estudio de bordado
 * es de otro dominio. Comprueba que se ven el nombre y la medida del aro, el
 * área máxima en cm, las cotas del logotipo en cm y el renglón de origen, y que
 * al cambiar la posición o la talla la cota del área cambia en vivo; y que al
 * agrandar de más sale en rojo cuánto excede y a qué medida bajarlo.
 */

/* `BancoDelBastidor` arrastra el motor de trazo (`vtracer-motor.ts`), que importa
 * su `.wasm` con `?url` (convención de Vite). Esbuild no la conoce: se resuelve
 * igual que en `v36-portal-logotipo.spec.ts`, al asset del sitio construido. */
const urlDeVite = {
  name: "url-de-vite",
  setup(b: import("esbuild").PluginBuild) {
    b.onResolve({ filter: /\?url$/ }, (a) => ({ path: a.path, namespace: "url-de-vite" }));
    b.onLoad({ filter: /.*/, namespace: "url-de-vite" }, (a) => {
      // Con su extensión: `vtracer_wasm_bg-*.js` también empieza igual que el `.wasm`.
      const archivo = path.basename(a.path.replace(/\?url$/, ""));
      const ext = path.extname(archivo);
      const base = archivo.slice(0, -ext.length);
      const dir = path.join(
        path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
        ".output/public/assets",
      );
      let hallado = "";
      try {
        hallado = readdirSync(dir).find((f) => f.startsWith(`${base}-`) && f.endsWith(ext)) ?? "";
      } catch {
        hallado = "";
      }
      return {
        contents: `export default ${JSON.stringify(hallado ? `/assets/${hallado}` : "")};`,
        loader: "js",
      };
    });
  },
};

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CAPTURAS = process.env["BASTIDOR_CAPTURAS"] ?? null;

let empaquetado: string | null = null;
async function banco(): Promise<string> {
  if (empaquetado) return empaquetado;
  const r = await build({
    entryPoints: [path.join(RAIZ, "src/components/erp/bordado/portal/BancoDelBastidor.tsx")],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "BANCO_BASTIDOR",
    target: "es2022",
    platform: "browser",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    alias: { "@": path.join(RAIZ, "src") },
    loader: { ".json": "json" },
    plugins: [urlDeVite],
    logLevel: "silent",
  });
  empaquetado = r.outputFiles[0]!.text;
  return empaquetado;
}

async function abrir(page: Page) {
  await page.goto("/logotipo");
  await page.addScriptTag({ content: await banco() });
  await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 300;
    c.height = 100;
    const x = c.getContext("2d")!;
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(0, 0, 100, 100);
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(100, 0, 100, 100);
    x.fillStyle = "rgb(246,200,42)";
    x.fillRect(200, 0, 100, 100);
    (
      window as unknown as { BANCO_BASTIDOR: { montar: (o: { src: string }) => void } }
    ).BANCO_BASTIDOR.montar({ src: c.toDataURL("image/png") });
  });
  await expect(page.getByTestId("previa-del-aro")).toBeVisible();
}

async function capturar(page: Page, nombre: string) {
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` });
}

const cm = /\d+(\.\d)?\s*cm/;

test("el bastidor dice su aro, su área máxima y las cotas, y cambia en vivo", async ({ page }) => {
  await abrir(page);
  const previa = page.getByTestId("previa-del-aro");
  await expect(previa.getByTestId("nombre-del-aro")).toHaveText(/^Aro [\d.]+ cm$/);
  await expect(previa.getByTestId("area-maxima")).toContainText(cm);
  await expect(previa.getByTestId("cota-ancho")).toHaveText(cm);
  await expect(previa.getByTestId("cota-alto")).toHaveText(cm);
  await expect(previa.getByTestId("de-donde-sale-la-medida")).toContainText(/talla \S+ · .+ · aro/);
  await capturar(page, "1-pecho-izquierdo");

  const area = () => previa.getByTestId("area-maxima").innerText();
  const origen = () => previa.getByTestId("de-donde-sale-la-medida").innerText();
  const inicial = await area();

  /* LA TALLA: el renglón de origen la nombra al momento. */
  const antesOrigen = await origen();
  await page.getByTestId("tallas").locator("button[aria-pressed='false']").last().click();
  await expect.poll(origen).not.toBe(antesOrigen);

  /* LA POSICIÓN: manga (aro 11) y pecho centro (28 × 27) cambian el área. */
  await page.getByTestId("lugares").locator("button").nth(1).click();
  await expect.poll(area).not.toBe(inicial);
  await capturar(page, "2-manga");
  await page.getByTestId("lugares").locator("button").nth(2).click();
  await expect(previa.getByTestId("area-maxima")).toContainText("×");
  await capturar(page, "3-centimetros-libres");

  /* EL TAMAÑO: de vuelta a la manga y se agranda hasta pasarse. */
  await page.getByTestId("lugares").locator("button").nth(1).click();
  const cotaAntes = await previa.getByTestId("cota-ancho").innerText();
  await page.getByTestId("agrandar-logo").click();
  await expect.poll(() => previa.getByTestId("cota-ancho").innerText()).not.toBe(cotaAntes);
  await expect(previa.getByTestId("excede-en-el-aro")).toBeVisible();
  await expect(previa.getByTestId("que-hacer-en-el-aro")).toContainText(
    /Redúcelo a [\d.]+ × [\d.]+ cm/,
  );
  await capturar(page, "4-excede");

  /* Blancos de toque de 44 pt. */
  const caja = await page.getByTestId("agrandar-logo").boundingBox();
  expect(caja!.width).toBeGreaterThanOrEqual(44);
});
