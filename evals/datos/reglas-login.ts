/* Login propio de la colaboradora (2026-10-07): hash scrypt, cookie firmada
 * (válida, vencida, alterada), bloqueo tras 5 fallos por usuario e IP, y la
 * puerta del contexto: AUTH_MODO=obligatorio sin sesión → 401.
 *   npm run datos:probar:login */
import {
  BLOQUEO_MS,
  bloqueoVigente,
  cabeceraParaEntrar,
  cabeceraParaSalir,
  clavesDeIntento,
  cookieDe,
  firmarSesion,
  hashDeSecreto,
  HASH_SEÑUELO,
  IntentosEnMemoria,
  leerSesion,
  nuevaSesion,
  registrarAcierto,
  registrarFallo,
  secretoAceptable,
  verificarSecreto,
  VIDA_DEL_TURNO_MS,
  type RegistroDeUsuario,
} from "../../src/server/plataforma/sesion";
import { decidirAcceso, SIN_CUENTA, usuarioDeCookie } from "../../src/server/plataforma/contexto";
import { ESTADO_HTTP } from "../../src/server/plataforma/errores";
import { destinoAlPerderSesion } from "../../src/lib/sesion-cliente";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const SECRETO = "secreto-de-prueba-para-firmar-la-sesion-0123";

async function main() {
  /* ── Hash ── */
  const h = await hashDeSecreto("482913");
  comprobar(
    "hash: formato scrypt$N$r$p$sal$hash",
    /^scrypt\$16384\$8\$1\$[\w-]{22}\$[\w-]{43}$/.test(h),
    h.slice(0, 24),
  );
  comprobar("hash: no contiene el PIN", !h.includes("482913"));
  comprobar("hash: dos hashes del mismo PIN difieren (sal)", h !== (await hashDeSecreto("482913")));
  comprobar("hash: PIN correcto verifica", await verificarSecreto("482913", h));
  comprobar("hash: PIN incorrecto no verifica", !(await verificarSecreto("482914", h)));
  comprobar("hash: hash mal formado no verifica", !(await verificarSecreto("482913", "scrypt$x")));
  comprobar("hash: el señuelo no verifica", !(await verificarSecreto("000000", HASH_SEÑUELO)));
  comprobar("secreto: PIN de 6 dígitos", secretoAceptable("123456"));
  comprobar("secreto: 5 dígitos no", !secretoAceptable("12345"));
  comprobar("secreto: 10 dígitos no (PIN largo disfrazado)", !secretoAceptable("1234567890"));
  comprobar("secreto: contraseña de 10+", secretoAceptable("bordado-2026"));

  /* ── Sesión ── */
  const reg: RegistroDeUsuario = {
    usuario: "maria.lopez",
    sucursal: "PRUEBAS",
    rol: "colaboradora",
    hash: h,
    activo: true,
    creado: "2026-10-07T00:00:00Z",
  };
  const t0 = Date.UTC(2026, 9, 7, 8);
  const carga = nuevaSesion(reg, t0);
  const cookie = firmarSesion(carga, SECRETO);
  const valida = leerSesion(cookie, SECRETO, t0 + 60_000);
  comprobar(
    "sesión válida",
    valida.ok && valida.sesion.u === "maria.lopez" && valida.sesion.suc === "PRUEBAS",
  );
  comprobar("sesión: vida = 12 h", carga.exp - carga.iat === 12 * 3600_000);
  const vencida = leerSesion(cookie, SECRETO, t0 + VIDA_DEL_TURNO_MS + 1);
  comprobar("sesión vencida tras el turno", !vencida.ok && vencida.motivo === "vencida");
  const [datos, firma] = cookie.split(".") as [string, string];
  const otraCarga = Buffer.from(JSON.stringify({ ...carga, suc: "NORTE", rol: "admin" })).toString(
    "base64url",
  );
  const alterada = leerSesion(`${otraCarga}.${firma}`, SECRETO, t0 + 1000);
  comprobar(
    "sesión alterada (sucursal/rol cambiados)",
    !alterada.ok && alterada.motivo === "alterada",
  );
  const tocada = leerSesion(`${datos}.${firma.slice(0, -2)}AA`, SECRETO, t0 + 1000);
  comprobar("sesión con firma tocada", !tocada.ok);
  const otroSecreto = leerSesion(cookie, "x".repeat(40), t0 + 1000);
  comprobar(
    "sesión firmada con otro SESION_SECRETO",
    !otroSecreto.ok && otroSecreto.motivo === "alterada",
  );
  const larga = firmarSesion({ ...carga, exp: carga.iat + 30 * 24 * 3600_000 }, SECRETO);
  const lr = leerSesion(larga, SECRETO, t0 + 1000);
  comprobar("sesión de más de un turno se rechaza", !lr.ok && lr.motivo === "vencida");
  comprobar("sesión ausente", !leerSesion(null, SECRETO).ok);
  const ck = cabeceraParaEntrar(cookie);
  comprobar(
    "cookie: HttpOnly; Secure; SameSite=Lax; Max-Age=43200",
    ["HttpOnly", "Secure", "SameSite=Lax", "Max-Age=43200"].every((x) => ck.includes(x)),
  );
  comprobar("salir: Max-Age=0", cabeceraParaSalir().includes("Max-Age=0"));
  comprobar(
    "cookieDe la cabecera Cookie",
    cookieDe(`a=1; unitam_sesion=${cookie}; b=2`) === cookie,
  );

  /* ── Bloqueo ── */
  const alm = new IntentosEnMemoria();
  const claves = clavesDeIntento("Maria.Lopez", "10.0.0.5");
  for (let i = 0; i < 4; i++) await registrarFallo(alm, claves, t0);
  comprobar("bloqueo: 4 fallos aún no bloquean", (await bloqueoVigente(alm, claves, t0)) === 0);
  await registrarFallo(alm, claves, t0);
  comprobar(
    "bloqueo: el 5.º fallo bloquea 15 min",
    (await bloqueoVigente(alm, claves, t0)) === BLOQUEO_MS,
  );
  comprobar(
    "bloqueo: la misma IP con OTRO usuario sigue bloqueada",
    (await bloqueoVigente(alm, clavesDeIntento("otra", "10.0.0.5"), t0 + 1000)) > 0,
  );
  comprobar(
    "bloqueo: el mismo usuario desde OTRA IP sigue bloqueado",
    (await bloqueoVigente(alm, clavesDeIntento("maria.lopez", "10.0.0.9"), t0 + 1000)) > 0,
  );
  comprobar(
    "bloqueo: vence a los 15 min",
    (await bloqueoVigente(alm, claves, t0 + BLOQUEO_MS)) === 0,
  );
  await registrarFallo(alm, claves, t0 + BLOQUEO_MS + 1);
  comprobar(
    "bloqueo: tras vencer, la cuenta reinicia",
    (await bloqueoVigente(alm, claves, t0 + BLOQUEO_MS + 2)) === 0 &&
      (await alm.leer(claves[0]!))?.fallidos === 1,
  );
  await registrarAcierto(alm, claves);
  comprobar("bloqueo: un acierto limpia el contador", (await alm.leer(claves[0]!)) === null);

  /* ── La puerta del contexto ── */
  comprobar("NO_AUTENTICADO es 401", ESTADO_HTTP.NO_AUTENTICADO === 401);
  comprobar(
    "obligatorio + sin sesión → 401",
    decidirAcceso(null, "buscarClientes", "obligatorio") === "NO_AUTENTICADO",
  );
  comprobar(
    "registrar + sin sesión → pasa",
    decidirAcceso(null, "buscarClientes", "registrar") === "pasa",
  );
  comprobar(
    "obligatorio + el login (exento) → pasa",
    decidirAcceso(null, "entrarAPlataforma", "obligatorio") === "pasa",
  );
  comprobar(
    "el login está en SIN_CUENTA",
    SIN_CUENTA.has("entrarAPlataforma") && SIN_CUENTA.has("quienSoy"),
  );
  process.env["SESION_SECRETO"] = SECRETO;
  const vivo = firmarSesion(nuevaSesion(reg), SECRETO);
  const deCookie = await usuarioDeCookie(new Headers({ cookie: `unitam_sesion=${vivo}` }));
  const u = deCookie && "usuario" in deCookie ? deCookie.usuario : null;
  comprobar(
    "contexto: la cookie da usuario y SUCURSAL",
    u?.id === "maria.lopez" && u.sucursal === "PRUEBAS",
  );
  comprobar(
    "obligatorio + sesión válida → pasa",
    decidirAcceso(u, "buscarClientes", "obligatorio") === "pasa",
  );
  const mala = await usuarioDeCookie(
    new Headers({ cookie: `unitam_sesion=${otraCarga}.${firma}` }),
  );
  comprobar("contexto: cookie alterada → inválida", !!mala && "invalido" in mala);
  comprobar("contexto: sin cookie → null", (await usuarioDeCookie(new Headers())) === null);
  delete process.env["SESION_SECRETO"];
  const sinSecreto = await usuarioDeCookie(new Headers({ cookie: `unitam_sesion=${vivo}` }));
  comprobar("contexto: sin SESION_SECRETO nada verifica", !!sinSecreto && "invalido" in sinSecreto);

  /* ── Redirección del navegador ── */
  comprobar(
    "401 → /entrar?volver=…",
    destinoAlPerderSesion("/logotipo", "?x=1") === "/entrar?volver=%2Flogotipo%3Fx%3D1",
  );
  comprobar("en /entrar no redirige", destinoAlPerderSesion("/entrar", "") === null);
  comprobar("el celular (/subir) no redirige", destinoAlPerderSesion("/subir/abc", "") === null);

  console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden.");
  process.exit(fallas ? 1 : 0);
}

void main();
