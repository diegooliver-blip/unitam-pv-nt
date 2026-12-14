/* Espejo del inicio de sesión (2026-12-07): `bridge/sesion.ts` (la validación
 * contra el ERP, con un ERP de mentira), `src/lib/sesion.ts` (lo que la tablet
 * guarda) y `src/lib/erp/identidad.ts` (quién firma lo que se manda). Sin red. */
import {
  adaptarSucursalesDeUsuario,
  iniciarSesion,
  mismaContrasena,
  firmarSesion,
  sucursalSugerida,
  usuarioDeSesionFirmada,
  type AccesoDeSesion,
} from "../../bridge/sesion";
import { revisarConsulta, type ConsultaSql } from "../../bridge/consultar-catalogo";
import { caminoDelPuentePermitido } from "@/lib/erp/puente-remoto";
import {
  agenteDeLaSesion,
  envioEnLaSucursalDeLaCuenta,
  fijarIdentidad,
  firmaDeLaSesion,
  sucursalDeConsulta,
  sucursalDelEnvio,
  usuarioDeLaSesion,
} from "@/lib/erp/identidad";
import { registroDe } from "./fixture-pedido-pv";
import { armarPedidoPv } from "@/lib/erp/pedido-pv/armar";
import { crearEnvioPedidoPv, type IdentidadEnElErp } from "../../bridge/pedido-pv";
import { AGENTE_FIJO, USUARIO_DEL_ERP } from "@/lib/erp/hardcodes";
import {
  abrirSesion,
  cerrarSesion,
  DURACION_MS,
  interpretarSesion,
  leerSesion,
  nombreParaMostrar,
} from "@/lib/sesion";
import { seccionEncabezado } from "@/lib/erp/pedido-pv/encabezado";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { crearServicio } from "../../bridge/servicio";
import { crearServidor } from "../../bridge/servidor";
import { FallosDeSesion } from "../../bridge/resiliencia";
import type { Ejecutor } from "../../bridge/sql";

let fallas = 0;
const ok = (cond: unknown, que: string) => {
  if (!cond) {
    fallas++;
    console.error(`  FALLA ${que}`);
  } else console.log(`  ok  ${que}`);
};

/* ── Un ERP de mentira: dos usuarios y sus sucursales ── */
const USUARIOS: Record<string, Record<string, unknown>> = {
  ANA: {
    cve_usuario: "ANA  ",
    nombre: "PEREZ LOPEZ ANA",
    secreto: "Abc12345",
    status: "S",
    agente: "S",
    cve_puesto: "05",
    nombre_puesto: "VENDEDORA TIENDA",
    id_perfil: 4,
    perfil: "CEDIS",
  },
  BAJA: { cve_usuario: "BAJA", nombre: "X", secreto: "1234", status: "N", agente: "N" },
  SOLA: { cve_usuario: "SOLA", nombre: "Y", secreto: "zz", status: "S", agente: "S" },
};
const SUCURSALES: Record<string, Record<string, unknown>[]> = {
  ANA: [
    { cve_sucursal: "NORTE", sucursal: "NORTE", serie: "N-", almacen: "NORTE" },
    { cve_sucursal: "PRUEBAS", sucursal: "PRUEBAS", serie: "PB", almacen: "C-PRUEBA" },
    { cve_sucursal: "NORTE", sucursal: "NORTE", serie: "N-", almacen: "NORTE" },
  ],
  SOLA: [],
};
/** Dónde capturó cada quien su último pedido (pvpedidos.qgenera). */
const ULTIMA: Record<string, string> = { ANA: "NORTE" };
const consultas: ConsultaSql[] = [];
const acceso: AccesoDeSesion = {
  consultar: async (c) => {
    revisarConsulta(c);
    consultas.push(c);
    const u = String(c.parametros[0]?.valor ?? "");
    if (c.nombre === "sesion_usuario") {
      const fila = USUARIOS[u];
      if (!fila) return [];
      /* Como el SQL Server del ERP (CI_AS): `password = @contrasena` no
       * distingue mayúsculas ni espacios al final. La guardada no se devuelve. */
      const tecleada = String(c.parametros[1]?.valor ?? "");
      const { secreto, ...resto } = fila;
      const igual = (x: string) => x.replace(/ +$/, "").toUpperCase();
      return [{ ...resto, coincide: igual(String(secreto)) === igual(tecleada) ? 1 : 0 }];
    }
    if (c.nombre === "sesion_ultima_sucursal")
      return ULTIMA[u] ? [{ cve_sucursal: ULTIMA[u] }] : [];
    if (c.nombre === "sesion_permisos")
      return [{ codigo: "PEDIDOS" }, { codigo: "CLIENTES" }, { codigo: null }];
    return [];
  },
  sucursalesDe: async (u) => SUCURSALES[u] ?? [],
};

void (async () => {
  /* ── La contraseña: la compara la base, como el punto de venta ── */
  const conOtraCaja = await iniciarSesion(acceso, {
    usuario: "ana",
    contrasena: "abc12345",
    sucursal: "PRUEBAS",
  });
  ok(conOtraCaja.ok, "contraseña en minúsculas entra (el ERP no distingue mayúsculas)");
  const vacia = await iniciarSesion(acceso, { usuario: "ANA", contrasena: "", sucursal: "" });
  ok(!vacia.ok && vacia.motivo === "credenciales", "vacía nunca pasa");
  ok(mismaContrasena("x", "x") && !mismaContrasena("", ""), "mismaContrasena sigue siendo exacta");

  /* ── Entrar ── */
  const bien = await iniciarSesion(acceso, {
    usuario: " ana ",
    contrasena: "Abc12345",
    sucursal: "pruebas",
  });
  ok(bien.ok, "usuario, contraseña y sucursal correctos: entra");
  if (bien.ok) {
    ok(bien.usuario.clave === "ANA", "la clave vuelve como la tiene el ERP");
    ok(bien.usuario.esAgente && bien.usuario.idPerfil === 4, "trae agente y perfil");
    ok(bien.sucursal.clave === "PRUEBAS" && bien.sucursal.serie === "PB", "trae su sucursal");
    ok(bien.sucursales.length === 2, "las sucursales repetidas salen una vez");
    ok(bien.permisos.join() === "PEDIDOS,CLIENTES", "permisos sin vacíos");
  }
  ok(!JSON.stringify(bien).includes("Abc12345"), "la contraseña NO viaja en la respuesta");
  ok(!("secreto" in ((bien as { usuario?: object }).usuario ?? {})), "ni como campo del usuario");
  ok(
    consultas.every((c) => !/AS secreto|\[password\]\s*(,|AS)/i.test(c.texto)),
    "la contraseña guardada no sale de la base: el SELECT sólo dice si coincide",
  );

  const mal = await iniciarSesion(acceso, { usuario: "ANA", contrasena: "x", sucursal: "PRUEBAS" });
  ok(!mal.ok && mal.motivo === "credenciales", "contraseña equivocada: credenciales");
  ok(!("sucursales" in mal), "sin contraseña buena NO se dicen sus sucursales");
  const nadie = await iniciarSesion(acceso, { usuario: "NADIE", contrasena: "x", sucursal: "" });
  ok(
    !nadie.ok && nadie.motivo === "credenciales",
    "usuario que no existe: el MISMO motivo (no se revela cuál falló)",
  );

  const baja = await iniciarSesion(acceso, { usuario: "BAJA", contrasena: "1234", sucursal: "X" });
  ok(!baja.ok && baja.motivo === "baja", "usuario dado de baja no entra");
  const bajaMal = await iniciarSesion(acceso, { usuario: "BAJA", contrasena: "no", sucursal: "X" });
  ok(
    !bajaMal.ok && bajaMal.motivo === "credenciales",
    "la baja sólo se dice con la contraseña buena",
  );

  const ajena = await iniciarSesion(acceso, {
    usuario: "ANA",
    contrasena: "Abc12345",
    sucursal: "CENTRO",
  });
  ok(
    !ajena.ok && ajena.motivo === "sucursal" && ajena.sucursales.length === 2,
    "sucursal que no es suya: no entra y se le dan las suyas",
  );
  const lista = await iniciarSesion(acceso, {
    usuario: "ANA",
    contrasena: "Abc12345",
    sucursal: "",
  });
  ok(!lista.ok && lista.motivo === "sucursal", "sucursal vacía = sólo la lista");
  const sola = await iniciarSesion(acceso, { usuario: "SOLA", contrasena: "zz", sucursal: "" });
  ok(!sola.ok && sola.motivo === "sin_sucursales", "sin sucursales en el ERP no entra");

  /* ── La sucursal que se pone sola ── */
  const S = (c: string) => ({ clave: c, nombre: c, serie: "", almacen: "" });
  ok(sucursalSugerida([S("CENTRO")], null) === "CENTRO", "una sola sucursal: esa");
  ok(
    sucursalSugerida([S("MATRIZ"), S("NORTE"), S("PRUEBAS")], "NORTE") === "NORTE",
    "varias: donde capturó su último pedido",
  );
  ok(
    sucursalSugerida([S("CENTRO"), S("MATRIZ"), S("PRUEBAS")], null) === "MATRIZ",
    "varias y sin pedidos (corporativo): MATRIZ, no PRUEBAS",
  );
  ok(
    sucursalSugerida([S("MATRIZ"), S("NORTE")], "TIJUANA") === "MATRIZ",
    "un último pedido en una sucursal que ya no es suya no cuenta",
  );
  ok(
    sucursalSugerida([S("CENTRO"), S("NORTE")], null) === "CENTRO",
    "sin pedidos ni MATRIZ: la primera de su lista",
  );
  ok(sucursalSugerida([], null) === "", "sin sucursales no se propone nada");
  ok(
    !lista.ok && lista.motivo === "sucursal" && lista.sugerida === "NORTE",
    "al consultar, el bridge dice cuál le toca (ANA capturó su último pedido en NORTE)",
  );
  ok(!mal.ok && !("sugerida" in mal), "sin la contraseña buena tampoco se dice cuál le toca");

  /* ── Las consultas: sólo lectura, con parámetros ── */
  ok(consultas.length > 0 && consultas.every((c) => /^\s*SELECT/i.test(c.texto)), "sólo SELECT");
  ok(
    consultas.every((c) => !/spu_Login_Sel|IngresoSistema/i.test(c.texto)),
    "no llama a spu_Login_Sel (ese SP escribe en IngresoSistema)",
  );
  ok(
    consultas.every((c) => !/abc12345/i.test(c.texto) && !c.texto.includes("ANA")),
    "ni usuario ni contraseña se concatenan al SQL",
  );
  ok(
    adaptarSucursalesDeUsuario([{ cve_sucursal: " " }]).length === 0,
    "sucursal vacía se descarta",
  );

  /* ── El puente ── */
  ok(caminoDelPuentePermitido("POST", "/erp/iniciar-sesion"), "POST iniciar-sesion pasa el puente");
  ok(
    !caminoDelPuentePermitido("GET", "/erp/iniciar-sesion"),
    "por GET no (la contraseña en la URL)",
  );

  /* ── Lo que la tablet guarda ── */
  const ahora = 1_800_000_000_000;
  const guardada = JSON.stringify({
    v: 2,
    firma: "firma-de-prueba",
    envioReal: false,
    vendedores: [],
    vendedor: "",
    usuario: {
      clave: "ANA",
      nombre: "PEREZ LOPEZ ANA",
      puesto: "05",
      nombrePuesto: "VENDEDORA TIENDA",
      idPerfil: 4,
      perfil: "CEDIS",
      esAgente: true,
    },
    sucursal: { clave: "PRUEBAS", nombre: "PRUEBAS", serie: "PB", almacen: "C-PRUEBA" },
    sucursales: [{ clave: "PRUEBAS", nombre: "PRUEBAS", serie: "PB", almacen: "C-PRUEBA" }],
    permisos: ["PEDIDOS"],
    desde: ahora,
    vence: ahora + DURACION_MS,
  });
  ok(interpretarSesion(guardada, ahora + 1)?.usuario.clave === "ANA", "sesión vigente se lee");
  ok(interpretarSesion(guardada, ahora + DURACION_MS) === null, "a las 12 horas vence");
  ok(interpretarSesion("{", ahora) === null, "guardado torcido = sin sesión");
  ok(interpretarSesion(null, ahora) === null, "sin guardado = sin sesión");
  ok(!/contrase|password|secreto/i.test(guardada), "la tablet no guarda contraseña");
  ok(nombreParaMostrar("PEREZ LOPEZ ANA") === "Perez Lopez Ana", "el nombre se saluda sin gritar");
  ok(
    nombreParaMostrar("SISTEMAS-MERCADOTECNIA") === "Sistemas-Mercadotecnia",
    "también con guiones",
  );

  /* ── Sin almacenamiento (lleno o bloqueado) se entra igual: en memoria ── */
  const datos = JSON.parse(guardada) as Parameters<typeof abrirSesion>[0];
  abrirSesion(datos);
  ok(
    leerSesion()?.usuario.clave === "ANA",
    "si el navegador no deja guardar, la sesión vive en memoria y se entra",
  );
  ok(agenteDeLaSesion() === "ANA", "y quien firma es quien entró");
  cerrarSesion();
  ok(leerSesion() === null, "cerrar sesión también la quita de la memoria");

  /* ── Quién firma lo que se manda ── */
  fijarIdentidad(null);
  ok(
    agenteDeLaSesion() === AGENTE_FIJO && usuarioDeLaSesion() === USUARIO_DEL_ERP,
    "sin sesión (bridge, servidor, batería) siguen los fijos del piloto",
  );
  fijarIdentidad(" ana ");
  ok(agenteDeLaSesion() === "ANA" && usuarioDeLaSesion() === "ANA", "con sesión, es quien entró");
  fijarIdentidad("UNUSUARIODEMASIADOLARGO");
  ok(usuarioDeLaSesion().length === 15, "nunca más de 15 (cve_usuario / qgenera)");
  fijarIdentidad("ANA");
  const fuente = seccionEncabezado.toString();
  ok(
    /agenteDeLaSesion\(\)/.test(fuente) && /usuarioDeLaSesion\(\)/.test(fuente),
    "el encabezado del pedido toma agente y qgenera de la sesión",
  );
  fijarIdentidad(null);

  /* ── La sesión firmada ── */
  const SECRETO = "s".repeat(40);
  const t0 = 1_800_000_000_000;
  const firma = firmarSesion("ana", SECRETO, t0);
  ok(usuarioDeSesionFirmada(firma, SECRETO, t0 + 1) === "ANA", "la firma dice quién es");
  ok(usuarioDeSesionFirmada(firma, "x".repeat(40), t0 + 1) === null, "con otro secreto no vale");
  ok(
    usuarioDeSesionFirmada(firma, SECRETO, t0 + 13 * 3600_000) === null,
    "a las 12 horas la firma vence",
  );
  const [cuerpoFirmado, sello] = firma.split(".");
  const falsa = `${Buffer.from(JSON.stringify({ u: "OTRO", e: t0 * 2 })).toString("base64url")}.${sello}`;
  ok(usuarioDeSesionFirmada(falsa, SECRETO, t0 + 1) === null, "cambiar el usuario rompe la firma");
  ok(usuarioDeSesionFirmada(`${cuerpoFirmado}.`, SECRETO, t0 + 1) === null, "sin sello no vale");
  ok(usuarioDeSesionFirmada(undefined, SECRETO) === null, "sin firma no vale");

  /* ── Quién puede escribir un pedido, y dónde (`bridge/pedido-pv.ts`) ── */
  const vigente = firmarSesion("ANA", SECRETO);
  const todoBien: IdentidadEnElErp = {
    usuarioActivo: true,
    sucursalConSerie: true,
    usuarioEnSucursal: true,
    agenteActivo: true,
    agenteEnSucursal: true,
    spConSucursalReal: true,
  };
  const pedidoDe = async (usuario: string, sucursal: string, envioReal: boolean) => {
    fijarIdentidad({ usuario, esAgente: true, sucursal, envioReal, firma: vigente });
    const reg = await registroDe(false);
    const json = armarPedidoPv({ registro: reg, claves: {} }).json;
    fijarIdentidad(null);
    return json;
  };
  const juzgar = async (json: unknown, sesion: string | undefined, id: IdentidadEnElErp) => {
    const envio = crearEnvioPedidoPv({
      acceso: {
        precios: async () => new Map(),
        identidad: async () => id,
        ejecutar: async () => {
          throw new Error("la revisión no debe escribir");
        },
      },
      imagen: () => ({ simular: true }) as never,
      registro: null,
      sesiones: { secreto: SECRETO },
    });
    const r = await envio.revisar({ json, sesion });
    const c = r.cuerpo as { ok: boolean; error?: { tipo: string; mensaje: string } };
    return { status: r.status, tipo: c.error?.tipo ?? "", mensaje: c.error?.mensaje ?? "" };
  };
  const deIdentidad = (t: string) => t === "sesion" || t === "sucursal";
  const enAcapulco = await pedidoDe("ANA", "ACAPULCO", true);
  ok(
    enAcapulco.general.cve_sucursal === "ACAPULCO" && enAcapulco.general.qgenera === "ANA",
    "con el ERP listo, el pedido sale a la sucursal de la cuenta y a su nombre",
  );
  const a1 = await juzgar(enAcapulco, vigente, todoBien);
  ok(!deIdentidad(a1.tipo), "su sucursal, su firma y su vendedor: la identidad pasa");
  const a2 = await juzgar(enAcapulco, undefined, todoBien);
  ok(a2.status === 401 && a2.tipo === "sesion", "sin sesión firmada el pedido NO se escribe");
  const a3 = await juzgar(enAcapulco, firmarSesion("OTRO", SECRETO), todoBien);
  ok(
    a3.status === 403 && a3.tipo === "sesion",
    "con la firma de otra persona NO se escribe a nombre de ANA",
  );
  const a4 = await juzgar(enAcapulco, vigente, { ...todoBien, usuarioEnSucursal: false });
  ok(
    a4.status === 403 && a4.tipo === "sucursal",
    "una sucursal que el ERP no le tiene asignada: rechazado",
  );
  const a5 = await juzgar(enAcapulco, vigente, { ...todoBien, usuarioActivo: false });
  ok(a5.status === 403 && a5.tipo === "sesion", "dado de baja a media jornada: rechazado");
  const a6 = await juzgar(enAcapulco, vigente, { ...todoBien, agenteEnSucursal: false });
  ok(
    a6.status === 403 && /vendedor/i.test(a6.mensaje),
    "el vendedor tiene que serlo de esa sucursal",
  );
  const a7 = await juzgar(enAcapulco, vigente, { ...todoBien, spConSucursalReal: false });
  ok(
    a7.status === 409 && a7.tipo === "sucursal" && /v4\.8/.test(a7.mensaje),
    "sin el procedimiento v4.8, un pedido fuera de PRUEBAS no se manda (y se dice por qué)",
  );
  const enTransicion = await pedidoDe("ANA", "ACAPULCO", false);
  ok(
    enTransicion.general.cve_sucursal === "PRUEBAS",
    "mientras el ERP no esté listo, la tablet manda a PRUEBAS (donde el ERP lo dejaría)",
  );
  const a8 = await juzgar(enTransicion, vigente, {
    ...todoBien,
    spConSucursalReal: false,
    usuarioEnSucursal: false,
    agenteEnSucursal: false,
  });
  ok(
    !deIdentidad(a8.tipo),
    "en la transición PRUEBAS se acepta aunque no la tenga asignada: es el destino de todos",
  );

  /* ── De dónde sale cada sucursal ── */
  fijarIdentidad({ usuario: "ANA", esAgente: true, sucursal: "acapulco", envioReal: false });
  ok(sucursalDeConsulta() === "ACAPULCO", "existencias y precios: la sucursal de la cuenta");
  ok(
    sucursalDelEnvio() === "PRUEBAS" && !envioEnLaSucursalDeLaCuenta(),
    "sin v4.8 el pedido cae en PRUEBAS y la pantalla lo sabe",
  );
  fijarIdentidad({
    usuario: "ANA",
    esAgente: true,
    sucursal: "ACAPULCO",
    envioReal: true,
    firma: "f",
  });
  ok(
    sucursalDelEnvio() === "ACAPULCO" && envioEnLaSucursalDeLaCuenta() && firmaDeLaSesion() === "f",
    "con v4.8 el pedido queda en la sucursal de la cuenta",
  );
  fijarIdentidad({ usuario: "JBARRIOS", esAgente: true, sucursal: "PRUEBAS", envioReal: false });
  ok(
    sucursalDeConsulta() === "NORTE" &&
      sucursalDelEnvio() === "PRUEBAS" &&
      envioEnLaSucursalDeLaCuenta(),
    "una cuenta en PRUEBAS consulta en NORTE (PRUEBAS no tiene inventario) y escribe en PRUEBAS",
  );
  fijarIdentidad({ usuario: "GERENTE", esAgente: false, sucursal: "MATRIZ" });
  ok(
    agenteDeLaSesion() === "" && usuarioDeLaSesion() === "GERENTE",
    "quien no es vendedor captura, pero el vendedor falta hasta que lo elija",
  );
  fijarIdentidad({ usuario: "GERENTE", esAgente: false, vendedor: "lupita", sucursal: "MATRIZ" });
  ok(
    agenteDeLaSesion() === "LUPITA" && usuarioDeLaSesion() === "GERENTE",
    "elegido el vendedor: agente = el vendedor, captura = quien inició sesión",
  );
  fijarIdentidad(null);
  ok(
    sucursalDeConsulta() === "NORTE" && sucursalDelEnvio() === "PRUEBAS",
    "sin sesión (bridge, servidor, batería) siguen los valores del piloto",
  );

  /* ── La ruta HTTP del bridge, de punta a punta ── */
  const ejecutor: Ejecutor = {
    version: async () => "prueba",
    ejecutar: async (sp, valores) =>
      sp === "spu_pvCatSucursal_Usuario_Lkp"
        ? [(SUCURSALES[String(valores["pCve_Usuario"])] ?? []) as never]
        : [],
  };
  const servicio = crearServicio({
    ejecutor,
    simulado: false,
    consultor: acceso.consultar,
    dirSnapshot: mkdtempSync(join(tmpdir(), "bridge-sesion-")),
  });
  const servidor = crearServidor(servicio, { origenes: [], sql: null }, undefined, {
    bitacora: null,
    legadoSinLlave: true,
    fallosDeSesion: new FallosDeSesion({
      porIpInterno: 3,
      porUsuarioInterno: 100,
      ventanaMs: 60_000,
    }),
    /* El retardo creciente existe (reglas-bridge-con-sesion.ts); aquí no se espera. */
    esperar: async () => {},
  });
  await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/erp/iniciar-sesion`;
  const dicho: string[] = [];
  const consola = { log: console.log, warn: console.warn, error: console.error };
  console.log = console.warn = console.error = (...x: unknown[]) => void dicho.push(x.join(" "));
  const post = async (cuerpo: unknown) => {
    const r = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(cuerpo),
    });
    return { status: r.status, cuerpo: (await r.json()) as Record<string, unknown> };
  };
  let http: Awaited<ReturnType<typeof post>>[] = [];
  let porGet = 0;
  try {
    http = [
      await post({ usuario: "ana", contrasena: "Abc12345", sucursal: "PRUEBAS" }),
      await post({ usuario: "ANA", contrasena: "" }),
      await post({ usuario: "ANA", contrasena: "mala1", sucursal: "PRUEBAS" }),
      await post({ usuario: "ANA", contrasena: "mala2", sucursal: "PRUEBAS" }),
      await post({ usuario: "ANA", contrasena: "mala3", sucursal: "PRUEBAS" }),
      await post({ usuario: "ANA", contrasena: "Abc12345", sucursal: "PRUEBAS" }),
    ];
    porGet = (await fetch(url)).status;
  } finally {
    Object.assign(console, consola);
    servidor.close();
  }
  ok(http[0]?.status === 200 && http[0].cuerpo["ok"] === true, "HTTP: entra con todo correcto");
  ok(http[1]?.status === 400, "HTTP: sin contraseña, 400");
  ok(
    http[2]?.status === 200 && http[2].cuerpo["motivo"] === "credenciales",
    "HTTP: contraseña equivocada contesta 200 con motivo",
  );
  ok(
    http[5]?.status === 429,
    "HTTP: tras 3 fallos, 429 aunque la contraseña ya sea la buena (no se pregunta al ERP)",
  );
  ok(porGet !== 200, "HTTP: por GET no hay inicio de sesión");
  const todo = dicho.join("\n") + JSON.stringify(http);
  ok(!/Abc12345|mala1|mala2|mala3/.test(todo), "HTTP: ninguna contraseña en logs ni respuestas");
  ok(!/\bANA\b/i.test(dicho.join("\n")), "HTTP: el usuario tampoco va al log");

  if (fallas) {
    console.error(`\n${fallas} FALLA(S)`);
    process.exit(1);
  }
  console.log("\nTodo en orden.");
})();
