import { fileURLToPath } from "node:url";
import path from "node:path";
import { readdirSync } from "node:fs";
import type { Plugin } from "esbuild";

/* `import x from "…/vtracer_wasm_bg.wasm?url"` es convención de Vite; esbuild
 * no la conoce. Los bancos de los specs del portal la resuelven al MISMO asset
 * que sirve el sitio construido (`.output/public/assets`), para que el trazo de
 * prueba use el vtracer real y no el motor de respaldo.
 *
 * Se busca con su EXTENSIÓN: en `assets/` también vive `vtracer_wasm_bg-*.js`,
 * que empieza igual que el `.wasm`. Tomar el primero que empezara con la base
 * (como hacían los specs antes) podía devolver el `.js`; el wasm no cargaba y el
 * trazo caía al respaldo sin decirlo. Si el asset no está, se truena con su
 * motivo en vez de devolver "" y trazar con el respaldo en silencio. */
const ASSETS = path.join(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
  ".output/public/assets",
);

export const urlDeVite: Plugin = {
  name: "url-de-vite",
  setup(b) {
    b.onResolve({ filter: /\?url$/ }, (a) => ({ path: a.path, namespace: "url-de-vite" }));
    b.onLoad({ filter: /.*/, namespace: "url-de-vite" }, (a) => {
      const archivo = path.basename(a.path.replace(/\?url$/, ""));
      const ext = path.extname(archivo);
      const base = archivo.slice(0, -ext.length);
      let hallado = "";
      try {
        hallado =
          readdirSync(ASSETS).find((f) => f.startsWith(`${base}-`) && f.endsWith(ext)) ?? "";
      } catch {
        hallado = "";
      }
      if (!hallado) {
        throw new Error(
          `url-de-vite: no hay ${base}-*${ext} en ${ASSETS}; corre «npm run build» antes del e2e`,
        );
      }
      return { contents: `export default ${JSON.stringify(`/assets/${hallado}`)};`, loader: "js" };
    });
  },
};
