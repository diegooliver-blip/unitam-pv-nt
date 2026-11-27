import { esDeRedInterna, origenDelSitio } from "@/lib/csrf-detras-de-proxy";

/* CSRF detrás de IIS (2026-11-25) · `src/lib/csrf-detras-de-proxy.ts`. */
let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas += 1;
}
const pet = (url: string, h: Record<string, string> = {}) => ({
  url,
  headers: { get: (n: string) => h[n.toLowerCase()] ?? null },
});

comprobar("172.16.0.17 es red interna", esDeRedInterna("172.16.0.17"));
comprobar("8.8.8.8 no es red interna", !esDeRedInterna("8.8.8.8"));
comprobar("172.32.0.1 no es red interna", !esDeRedInterna("172.32.0.1"));
comprobar("servidor-unitam (nombre sin punto) es red interna", esDeRedInterna("servidor-unitam"));
comprobar("pv.unitam.local es red interna", esDeRedInterna("pv.unitam.local"));
comprobar("evil.com no es red interna", !esDeRedInterna("evil.com"));
comprobar("unitam-pv-nt.vercel.app no es red interna", !esDeRedInterna("unitam-pv-nt.vercel.app"));
comprobar(
  "mismo origen pasa (Vercel / directo)",
  origenDelSitio(
    "https://unitam-pv-nt.vercel.app",
    pet("https://unitam-pv-nt.vercel.app/_serverFn/x"),
  ),
);
comprobar(
  "IIS: navegador en 172.16.0.17:50797, Node en 127.0.0.1:3000 → pasa",
  origenDelSitio("http://172.16.0.17:50797", pet("http://127.0.0.1:3000/_serverFn/x")),
);
comprobar(
  "IIS: una página de internet → NO pasa",
  !origenDelSitio("https://sitio-malo.com", pet("http://127.0.0.1:3000/_serverFn/x")),
);
comprobar(
  "Vercel: otro origen de la red interna → NO pasa (no viene del proxy local)",
  !origenDelSitio("http://192.168.1.5", pet("https://unitam-pv-nt.vercel.app/_serverFn/x")),
);
comprobar(
  "proxy con X-Forwarded-Host → pasa ese host",
  origenDelSitio(
    "https://pvnt.unitam.mx",
    pet("http://127.0.0.1:3000/_serverFn/x", { "x-forwarded-host": "pvnt.unitam.mx" }),
  ),
);
comprobar("origen ilegible → NO pasa", !origenDelSitio("nada", pet("http://127.0.0.1:3000/")));

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
