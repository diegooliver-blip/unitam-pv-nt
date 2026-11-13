import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
const [, , html, salida, casosJson, medir] = process.argv;
const TODOS = "pique jersey oxford gabardina mezclilla popelina lino nylon malla foamy".split(" ");
const casos = casosJson.startsWith("todos:")
  ? casosJson
      .slice(6)
      .split(";")
      .flatMap((g) => {
        const [c, z, x, y] = g.split(",");
        return TODOS.map((t) => [t, c, +z, +x, +y]);
      })
  : JSON.parse(casosJson);
const b = await chromium.launch({
  args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"],
});
const pg = await b.newPage({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: Number(process.env.DSF ?? 1),
});
pg.on("console", (m) => console.log("consola:", m.text().slice(0, 3000)));
pg.on("pageerror", (e) => console.log("error:", e.message));
await pg.goto(pathToFileURL(html).href);
console.log("soportado", await pg.evaluate(() => window.listo));
if (process.env.LOGO) {
  const { readFileSync } = await import("node:fs");
  const url = "data:image/png;base64," + readFileSync(process.env.LOGO).toString("base64");
  console.log("mapas", await pg.evaluate(([u]) => window.cargarLogo(u, 9), [url]));
}
const pref = process.env.PREF ?? "";
for (const [t, col, z, cx, cy] of casos) {
  await pg.evaluate(
    ([t, col, z, cx, cy]) => window.pintar(t, col, z, cx ?? 0.5, cy ?? 0.5),
    [t, col, z, cx, cy],
  );
  await pg.screenshot({ path: `${salida}/${pref}${t}-${col.slice(1)}-z${z}.png` });
}
if (medir) console.log("ms/cuadro (swiftshader, 2x ss)", await pg.evaluate(() => window.fps(3)));
await b.close();
