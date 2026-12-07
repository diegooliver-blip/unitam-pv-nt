/* EL PIPELINE EN WORKER DA LO MISMO QUE EN EL HILO PRINCIPAL, Y NO CONGELA.
 *
 * Corre `prepararLogotipoEnHiloPrincipal` y `prepararEnWorker` sobre las
 * mismas fotos y compara el sha256 de las salidas principales (recorte, PNG
 * final, SVG, vista con puntada). Mide además la tarea larga máxima del hilo
 * principal (`longtask`) con cada ruta. Necesita el servidor de desarrollo de
 * Vite (importa módulos por `/src/...`): con el build se salta.
 *
 *   npx playwright test e2e/pipeline-en-worker.spec.ts -c playwright.dev.local.config.ts */
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cruzarElMarcado, logotipoListo, sembrarSesion } from "./entrar";

const RAIZ = process.cwd();
const FOTOS = [
  "e2e/fixtures/formatos/logo.png",
  /* El PDF se mide en la pantalla (prueba de abajo): pdf.js no abre en el
   * servidor de desarrollo de este repo. */
  "e2e/fixtures/formatos/logo.webp",
  "evals/logos-de-prueba/fotos-malas/salida/limpia-0-foto.png",
  "evals/logos-de-prueba/fotos-malas/salida/borrosa-0-foto.png",
  "evals/logos-de-prueba/fotos-malas/salida/hoja-girada-pared-0-foto.png",
  "evals/logos-de-prueba/fotos-malas/salida/jpeg-malo-0-foto.png",
];

test.describe.configure({ mode: "serial" });

test("worker y hilo principal: misma salida byte a byte, sin congelar", async ({ page }) => {
  test.setTimeout(600_000);
  await sembrarSesion(page);
  await page.goto("/");
  const hayFuentes = await page.evaluate(async () => {
    const r = await fetch("/src/lib/vector/pipeline-en-worker.ts");
    return r.ok && !(r.headers.get("content-type") ?? "").includes("html");
  });
  test.skip(!hayFuentes, "Hace falta el servidor de desarrollo de Vite.");

  for (const ruta of FOTOS) {
    const b64 = readFileSync(join(RAIZ, ruta)).toString("base64");
    const tipo = ruta.endsWith(".webp") ? "image/webp" : "image/png";
    const r = await page.evaluate(
      async ({ b64, tipo, nombre }) => {
        const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const ent = await import(/* @vite-ignore */ "/src/lib/entrada-de-imagen.ts");
        const src: string = (await ent.normalizarImagen(new File([bin], nombre, { type: tipo })))
          .dataUrl;
        const prep = await import(/* @vite-ignore */ "/src/lib/vector/preparar-logotipo.ts");
        const wk = await import(/* @vite-ignore */ "/src/lib/vector/pipeline-en-worker.ts");
        const sha = async (s: string | null) => {
          if (!s) return "null";
          const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
          return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
        };
        const correr = async (f: () => Promise<Record<string, unknown>>) => {
          const largas: number[] = [];
          const obs = new PerformanceObserver((l) =>
            l.getEntries().forEach((e) => largas.push(e.duration)),
          );
          obs.observe({ type: "longtask", buffered: false });
          const t0 = performance.now();
          const etapas: string[] = [];
          const x = (await f()) as {
            imagenes: Record<string, string | null>;
            svgUrl: string | null;
            fidelidad: { veredicto: string } | null;
          };
          const ms = performance.now() - t0;
          await new Promise((l) => setTimeout(l, 50));
          obs.disconnect();
          return {
            ms: Math.round(ms),
            maxLarga: Math.round(Math.max(0, ...largas)),
            etapas: etapas.length,
            sha: {
              recorte: await sha(x.imagenes.recorte ?? null),
              final: await sha(x.imagenes.final ?? null),
              conPuntada: await sha(x.imagenes.conPuntada ?? null),
              svg: await sha(x.svgUrl),
              fidelidad: x.fidelidad?.veredicto ?? "null",
            },
          };
        };
        let avisos = 0;
        const principal = await correr(() =>
          prep.prepararLogotipoEnHiloPrincipal(src, { posicion: "pecho-izquierdo" }),
        );
        const worker = await correr(() =>
          wk.prepararEnWorker(src, { posicion: "pecho-izquierdo", onEtapa: () => avisos++ }),
        );
        return { principal, worker, avisos, lado: src.length };
      },
      { b64, tipo, nombre: ruta.split("/").pop()! },
    );
    console.log(`[pipeline-en-worker] ${ruta} ${JSON.stringify(r)}`);
    expect(r.worker.sha, ruta).toEqual(r.principal.sha);
    expect(r.avisos, "los avisos por etapa llegan desde el worker").toBeGreaterThan(5);
    expect(r.worker.maxLarga, "ninguna tarea larga del hilo principal pasa de 200 ms").toBeLessThan(
      200,
    );
  }
});

/* La pantalla real, con el PDF: tarea larga máxima del hilo principal con el
 * worker y con el respaldo (`?pipeline=principal`). Corre con el build. */
for (const ruta of ["", "?pipeline=principal"]) {
  test(`/logotipo${ruta} · logo.pdf: tarea larga máxima del hilo principal`, async ({ page }) => {
    test.setTimeout(300_000);
    /* «Marca tu logotipo» (2026-10-07) espera antes del escáner: se cruza con
     * «Usar toda la imagen» (imagen intacta), igual que los demás specs. */
    await cruzarElMarcado(page);
    await page.addInitScript(() => {
      const w = window as unknown as { __largas: number[] };
      w.__largas = [];
      new PerformanceObserver((l) =>
        l.getEntries().forEach((e) => w.__largas.push(e.duration)),
      ).observe({ type: "longtask", buffered: true });
    });
    await page.goto(`/logotipo${ruta}`);
    await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();
    await page.evaluate(() => {
      (window as unknown as { __largas: number[] }).__largas = [];
    });
    const t0 = Date.now();
    await page.setInputFiles('input[type="file"]', join(RAIZ, "e2e/fixtures/formatos/logo.pdf"));
    await expect(logotipoListo(page)).toBeVisible({ timeout: 120_000 });
    const ms = Date.now() - t0;
    const largas = await page.evaluate(
      () => (window as unknown as { __largas: number[] }).__largas,
    );
    const max = Math.round(Math.max(0, ...largas));
    console.log(
      `[pipeline-en-worker] /logotipo${ruta} logo.pdf total ${ms} ms, tarea larga máx ${max} ms, ${largas.length} tareas largas`,
    );
    if (!ruta) expect(max, "ninguna tarea larga pasa de 200 ms con el worker").toBeLessThan(200);
  });
}
