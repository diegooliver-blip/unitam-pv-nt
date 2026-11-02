// Corre los evals de vector de a 3 y apunta el código de salida de cada uno.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const evals = process.argv.slice(3);
const salida = process.argv[2];
const res = {};
let i = 0;
async function uno() {
  while (i < evals.length) {
    const e = evals[i++];
    const t = Date.now();
    const code = await new Promise((ok) => {
      let out = "";
      const p = spawn("npx", ["tsx", `evals/datos/${e}`], { shell: true });
      p.stdout.on("data", (d) => (out += d));
      p.stderr.on("data", (d) => (out += d));
      const k = setTimeout(() => p.kill(), 480000);
      p.on("close", (c) => { clearTimeout(k); res[e] = { code: c, s: Math.round((Date.now() - t) / 1000), cola: out.split("\n").filter((l) => /FALLA|falla|Error/.test(l)).slice(0, 4) }; ok(c); });
    });
    console.log(e, code);
  }
}
await Promise.all([uno(), uno(), uno()]);
writeFileSync(salida, JSON.stringify(res, null, 1));
