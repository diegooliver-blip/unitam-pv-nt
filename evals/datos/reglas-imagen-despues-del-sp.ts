import {
  asignarClaves,
  avisoSinImagen,
  subirImagenes,
  type LogoConImagen,
} from "@/lib/alta-nt/imagen-al-servicio";
import { altasDeLasPartidas, planDelEnvio } from "@/lib/erp/plan-json";
import type { Partida } from "@/lib/calculo";
import { imagenesDespuesDelSp, subidorPorElBridge } from "@/server/erp/imagen-logotipo.server";
import { encabezado, entradaDelPlan, nuevo, partidas } from "./fixture-plan-al-nt";

/* Usp_InsPedidoPv → cve_logo → imagen al servicio PHP (Diego 2026-10-08).
 * Sin red: el transporte es falso. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const A: LogoConImagen = { ref_logo: "NAAAA", nombre: "LOGO A", jpg: "/9j/AAA" };
const B: LogoConImagen = { ref_logo: "NBBBB", nombre: "LOGO B", jpg: "/9j/BBB" };

/* ── asignarClaves ── */
{
  const r = asignarClaves([A], { claves: ["PB370"] });
  comprobar(
    "1 logo + 1 clave suelta → se asigna",
    r.asignadas[0]?.cve_logo === "PB370" && !r.pendientes.length,
  );
  const m = asignarClaves([A, B], { porRef: { NAAAA: "PB370", NBBBB: "PB371" } });
  comprobar(
    "2 logos con mapa completo → cada ref con su clave",
    m.asignadas.map((x) => `${x.ref_logo}=${x.cve_logo}`).join() === "NAAAA=PB370,NBBBB=PB371" &&
      !m.pendientes.length,
  );
  const s = asignarClaves([A, B], { claves: ["PB370", "PB371"] });
  comprobar(
    "2 logos sin mapa → nada asignado, pendiente «sistemas»",
    s.asignadas.length === 0 && s.pendientes.length === 1 && s.pendientes[0]?.tipo === "sistemas",
    s.pendientes[0]?.motivo,
  );
  const i = asignarClaves([A, B], { porRef: { NAAAA: "PB370" }, claves: ["PB370", "PB371"] });
  comprobar(
    "2 logos con mapa incompleto → no se adivina",
    i.asignadas.length === 0 && i.pendientes[0]?.tipo === "sistemas",
  );
  const z = asignarClaves([A], { claves: [] });
  comprobar(
    "1 logo sin clave → pendiente, no se inventa",
    z.asignadas.length === 0 && z.pendientes.length === 1,
  );
}

/* ── subirImagenes: reintento y aviso ── */
{
  let llamadas = 0;
  const unaFalla = async () => {
    llamadas += 1;
    if (llamadas === 1) throw new Error("red");
  };
  const r = await subirImagenes([{ ...A, cve_logo: "PB370" }], "PRUEBAS", unaFalla);
  comprobar(
    "falla una vez → reintenta y entra",
    r.subidas.join() === "PB370" && !r.avisos.length && llamadas === 2,
  );

  const siempre = async () => {
    throw new Error("caído");
  };
  const f = await subirImagenes([{ ...A, cve_logo: "PB370" }], "PRUEBAS", siempre);
  comprobar(
    "falla siempre → aviso en palabras de mostrador",
    f.avisos[0] === "El logotipo PB370 quedó dado de alta sin imagen; vuelve a mandarla." &&
      !f.subidas.length,
    f.avisos[0],
  );
  const sin = await subirImagenes(
    [{ ...A, jpg: null, cve_logo: "PB371" }],
    "PRUEBAS",
    async () => {},
  );
  comprobar("sin JPG → aviso, nunca en silencio", sin.avisos[0] === avisoSinImagen("PB371"));
}

/* ── La secuencia completa, con el bridge falso ── */
{
  const vistos: { url: string; auth: string | null; cuerpo: Record<string, unknown> }[] = [];
  const fetchFalso: typeof fetch = async (url, init) => {
    const h = new Headers(init?.headers);
    vistos.push({
      url: String(url),
      auth: h.get("authorization"),
      cuerpo: JSON.parse(String(init?.body)),
    });
    return new Response(
      JSON.stringify({
        datos: {
          simulado: true,
          archivo: "PB370.jpg",
          rutaEnElErp: "PRUEBAS\\PB370.jpg",
          bytes: 3,
          status: null,
        },
        origen: "simulado",
        al: new Date().toISOString(),
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  const subir = subidorPorElBridge({
    fetch: fetchFalso,
    env: { ERP_API_URL: "http://127.0.0.1:8787", ERP_API_KEY: "unt_test_llave" },
    registrar: () => {},
  });
  const r = await imagenesDespuesDelSp([A], { claves: ["PB370"] }, "PRUEBAS", subir);
  comprobar(
    "SP→imagen: sube PB370",
    r.subidas.join() === "PB370" && !r.avisos.length && !r.pendientes.length,
  );
  comprobar(
    "va al bridge: POST /api/v1/logotipos/imagen con llave",
    vistos[0]?.url === "http://127.0.0.1:8787/api/v1/logotipos/imagen" &&
      vistos[0]?.auth === "Bearer unt_test_llave",
  );
  comprobar(
    "cuerpo {cve_sucursal, cve_logo, jpg}",
    JSON.stringify(vistos[0]?.cuerpo) ===
      JSON.stringify({ cve_sucursal: "PRUEBAS", cve_logo: "PB370", jpg: "/9j/AAA" }),
  );

  const caido = subidorPorElBridge({
    fetch: async () => new Response("{}", { status: 503 }),
    env: { ERP_API_URL: "http://127.0.0.1:8787", ERP_API_KEY: "k" },
    registrar: () => {},
  });
  const c = await imagenesDespuesDelSp([A], { claves: ["PB370"] }, "PRUEBAS", caido);
  comprobar("bridge caído → aviso visible", c.avisos[0] === avisoSinImagen("PB370"));
  const d = await imagenesDespuesDelSp([A, B], { claves: ["PB370", "PB371"] }, "PRUEBAS", subir);
  comprobar(
    "2 logos sin mapa → no sube nada, pendiente sistemas",
    d.subidas.length === 0 && d.pendientes[0]?.tipo === "sistemas",
  );
}

/* ── «Simular envío»: el paso de la imagen en el plan ── */
{
  const plan = planDelEnvio(entradaDelPlan());
  const im = plan.envio.imagenes;
  comprobar("plan con 1 logo nuevo: un paso de imagen", im.length === 1);
  comprobar(
    "el paso dice archivo, servicio y nombre",
    !!im[0] &&
      im[0].archivo.startsWith("<cve_logo que devuelva Usp_InsPedidoPv>.jpg") &&
      im[0].servicio.includes("SolicitudLogotiposweb.php") &&
      im[0].campos.NombreLogo === "<cve_logo que devuelva Usp_InsPedidoPv>" &&
      im[0].campos.Sucursal === "PRUEBAS" &&
      im[0].ref_logo === plan.envio.json.logotipos[0]?.ref_logo,
  );
  comprobar(
    "1 logo: sin pendiente de mapa",
    !plan.envio.porTipo.sistemas.some((p) => p.includes("cve_logo le tocó")),
  );

  const segundo = structuredClone(partidas[1]) as Partida;
  (segundo.renglones[0] as unknown as { elecciones: Record<string, unknown> }).elecciones = {
    "0101PI": {
      ...nuevo,
      logo: "arte-cliente-2",
      logoNombre: "Otro logo nuevo",
      descripcion: "OTRO LOGO",
    },
  };
  const dos = [partidas[0] as Partida, segundo];
  const base = entradaDelPlan();
  const plan2 = planDelEnvio({
    ...base,
    estado: { ...base.estado, partidas: dos },
    altas: altasDeLasPartidas(encabezado, dos, () => 1),
  });
  comprobar(
    "plan con 2 logos nuevos: dos pasos de imagen",
    plan2.envio.imagenes.length === 2,
    String(plan2.envio.imagenes.length),
  );
  comprobar(
    "2 logos: sin pendiente de mapa (el SP devuelve ref_logo→cve_logotipo y el bridge lo usa)",
    !plan2.envio.porTipo.sistemas.some((p) => p.includes("cve_logo le tocó a cada ref_logo")),
  );
}

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden");
process.exit(fallas ? 1 : 0);
