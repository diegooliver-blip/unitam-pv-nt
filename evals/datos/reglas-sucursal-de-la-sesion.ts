import { readFileSync } from "node:fs";
import {
  fijarIdentidad,
  serieDelEnvio,
  sucursalDeConsulta,
  sucursalDelEnvio,
} from "@/lib/erp/identidad";
import { entradaDeEntrega } from "@/lib/entrega/useEntregaEnVivo";
import { MOTIVO_LOGOTIPO_SIN_SUCURSAL } from "@/lib/erp/pedido-pv/partidas";
import { plazoPorOmisionDeSucursal, plazosDeSucursal } from "@/lib/erp/plazos-de-entrega";
import { cargosDeRecodificacion } from "@/lib/erp/recodificacion";
import { solicitudSinFirma } from "@/lib/pedido-solicitud";
import { armarPedidoPv } from "@/lib/erp/pedido-pv/armar";
import { recodificacionAlArmar } from "@/lib/erp/recodificacion";
import { consultaDeLaSucursal, sucursalEnForma } from "@/lib/erp/sucursal-de-consulta";
import { crearServicioDeEntrega } from "@/server/entrega/servicio";
import { MODELO, registroDe } from "./fixture-pedido-pv";

/* LA SUCURSAL ES LA DE QUIEN INICIÓ SESIÓN (2026-12-09 · `Usp_InsPedidoPv`
 * v4.8: el pedido queda en la sucursal REAL de la cuenta). Hasta ese día todo
 * caía en PRUEBAS consultando NORTE, y quedaron restos de ese mundo del lado
 * web. Esta batería fija los cuatro que deciden lo que se escribe:
 *
 *   1 · `cant_tienda` sale de la existencia de la sucursal del pedido, no de
 *       NORTE (`server/pedidos/existencia-almpt.ts`, `pedido-pv/armar.ts`).
 *   2 · `fechaent`: la existencia «aquí» y los plazos son los de la sesión
 *       (`server/entrega/revisar-entrega.ts`).
 *   4 · recodificar se DERIVA al armar, de la sucursal del logotipo contra la
 *       del pedido de hoy (`recodificacion.ts`, `pedido-pv/partidas.ts`).
 *   9 · la forma de una sucursal y la consulta que le corresponde
 *       (`sucursal-de-consulta.ts`).
 *
 * Los otros hallazgos del mismo día tienen su espejo en
 * `reglas-pedido-levantado-recarga.ts` (3), `reglas-buzon-pedido-pv.ts`
 * (5, 6, 8) y `reglas-levantar-pedido.ts` (7). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const leer = (ruta: string) => readFileSync(ruta, "utf8");

console.log("\n— 9. La forma de una sucursal y dónde se consulta —");
comprobar("REYNOSA tiene forma", sucursalEnForma(" reynosa ") === "REYNOSA");
comprobar(
  "2MEXICALI y N-1 tienen forma",
  !!sucursalEnForma("2MEXICALI") && !!sucursalEnForma("N-1"),
);
for (const mala of ["", "   ", "NORTE'; --", "SUCURSALDEMASIADOLARGA", null, undefined, 7])
  comprobar(`sin forma: ${JSON.stringify(mala)}`, sucursalEnForma(mala) === null);
comprobar(
  "un pedido de REYNOSA consulta en REYNOSA",
  consultaDeLaSucursal("REYNOSA") === "REYNOSA",
);
comprobar(
  "un pedido de PRUEBAS consulta en NORTE (PRUEBAS no tiene existencias)",
  consultaDeLaSucursal("PRUEBAS") === "NORTE",
);
fijarIdentidad({ usuario: "MLOPEZ", sucursal: "REYNOSA", envioReal: true });
comprobar(
  "la misma regla que identidad.ts para una cuenta real",
  consultaDeLaSucursal(sucursalDelEnvio()) === sucursalDeConsulta(),
);
fijarIdentidad({ usuario: "JBARRIOS", sucursal: "PRUEBAS", envioReal: true });
comprobar(
  "y para una cuenta en PRUEBAS",
  consultaDeLaSucursal(sucursalDelEnvio()) === sucursalDeConsulta() &&
    sucursalDeConsulta() === "NORTE",
);
fijarIdentidad(null);

console.log("\n— 1. cant_tienda: la existencia de tienda es la de la sucursal del pedido —");
{
  const fuente = leer("src/server/pedidos/existencia-almpt.ts");
  comprobar(
    "el servidor ya no consulta la existencia con la sucursal fija",
    !fuente.includes("consultaConSucursal") && fuente.includes("query: { sucursal }"),
  );
  comprobar(
    "valida la forma y, sin sucursal válida, contesta porSku null con motivo (no supone NORTE)",
    fuente.includes("sucursalEnForma(data.sucursal)") &&
      fuente.includes("return { porSku: null, motivo: MOTIVO_SIN_SUCURSAL_DE_CONSULTA }") &&
      !fuente.includes("@/lib/erp/hardcodes"),
  );
  const plan = leer("src/components/flujo/cierre/PlanAlPuntoDeVenta.tsx");
  comprobar(
    "la tablet manda la sucursal de consulta de la sesión y anota dónde se consultó",
    plan.includes("existenciasAlmPt({ data: { modelos, sucursal: sucursalConsulta } })") &&
      plan.includes("const sucursalConsulta = sucursalDeConsulta();") &&
      plan.includes("sucursalDeLasExistencias: r.sucursal") &&
      plan.includes("[llaveModelos, sucursalConsulta]"),
  );

  /* El armado: sin logotipo, para que la tienda sí pueda surtir. */
  const reg = structuredClone(await registroDe(false));
  reg.solicitud.opciones.incluirLogo = false;
  const existencias = Object.fromEntries(
    ["40", "44", "46"].map((t) => [`${MODELO}${t}`, { tienda: 100, almacen: 100 }]),
  );
  const tienda = (r: ReturnType<typeof armarPedidoPv>) =>
    r.json.PedidoPartidas.reduce((a, x) => a + (x.cant_tienda ?? 0), 0);
  const piezas = (r: ReturnType<typeof armarPedidoPv>) =>
    r.json.PedidoPartidas.reduce((a, x) => a + (x.cant_almpt ?? 0) + (x.cant_tienda ?? 0), 0);

  fijarIdentidad({ usuario: "MLOPEZ", sucursal: "REYNOSA", envioReal: true });
  const propia = armarPedidoPv(
    { registro: reg },
    { existencias, sucursalDeLasExistencias: "REYNOSA" },
  );
  comprobar(
    "pedido de REYNOSA con existencia de REYNOSA: sale de tienda",
    tienda(propia) > 0,
    String(tienda(propia)),
  );
  const ajena = armarPedidoPv(
    { registro: reg },
    { existencias, sucursalDeLasExistencias: "NORTE" },
  );
  comprobar(
    "pedido de REYNOSA con existencia leída en NORTE: cant_tienda = 0, todo a ALM PT",
    tienda(ajena) === 0 && piezas(ajena) === piezas(propia) && piezas(ajena) > 0,
    `${tienda(ajena)} de tienda, ${piezas(ajena)} piezas`,
  );
  comprobar(
    "y lo dice en los pendientes (tipo erp, no detiene el envío)",
    ajena.pendientes.some(
      (p) =>
        p.campo.endsWith("cant_tienda") &&
        p.tipo === "erp" &&
        p.motivo.includes("NORTE") &&
        p.motivo.includes("REYNOSA"),
    ),
  );
  comprobar(
    "con la existencia propia no hay ese pendiente",
    !propia.pendientes.some((p) => p.motivo.includes("se consultó en")),
  );
  const sinDato = armarPedidoPv(
    { registro: reg },
    { motivoSinExistencias: "no se sabe en qué sucursal consultar" },
  );
  comprobar("sin existencias: cant_tienda = 0 (todo a ALM PT)", tienda(sinDato) === 0);

  /* Una cuenta en PRUEBAS consulta en NORTE: ésa SÍ es la suya. */
  fijarIdentidad({ usuario: "JBARRIOS", sucursal: "PRUEBAS", envioReal: true });
  const pruebas = armarPedidoPv(
    { registro: reg },
    { existencias, sucursalDeLasExistencias: "NORTE" },
  );
  comprobar("pedido de PRUEBAS con existencia de NORTE: se respeta", tienda(pruebas) > 0);
  fijarIdentidad(null);
}

console.log("\n— 2. fechaent: la existencia «aquí» y los plazos son los de la sesión —");
{
  const fuente = leer("src/server/entrega/revisar-entrega.ts");
  comprobar(
    "el servidor ya no fija NORTE ni PRUEBAS",
    !fuente.includes("hardcodes") && !fuente.includes("consultaConSucursal"),
  );
  comprobar(
    "la tablet agrega la sucursal de consulta y la del pedido de la sesión",
    fuente.includes("sucursal: sucursalDeConsulta(), sucursalDelPedido: sucursalDelEnvio()"),
  );
  comprobar(
    "sin sucursales válidas no supone ninguna: falla con su motivo",
    fuente.includes("if (!suc) throw new Error(MOTIVO_SIN_SUCURSALES_DE_ENTREGA)"),
  );
  comprobar(
    "un servicio (y su caché) por par de sucursales",
    fuente.includes("`${sucursalExistencia}|${sucursalPlazos}`"),
  );
  const { sucursalesDeLaEntrega } = await import("@/server/entrega/revisar-entrega");
  comprobar(
    "las dos sucursales se validan en forma",
    JSON.stringify(sucursalesDeLaEntrega({ sucursal: "reynosa", sucursalDelPedido: "REYNOSA" })) ===
      JSON.stringify({ existencia: "REYNOSA", plazos: "REYNOSA" }) &&
      sucursalesDeLaEntrega({ sucursal: "REYNOSA" }) === null &&
      sucursalesDeLaEntrega({ sucursal: "X'; --", sucursalDelPedido: "REYNOSA" }) === null,
  );

  /* El servicio contesta con la sucursal que se le dio y pide con ella. */
  const pedidos: string[] = [];
  const servicio = crearServicioDeEntrega({
    ahora: () => new Date("2026-12-09T18:00:00Z"),
    pedir: async (r) => {
      pedidos.push(r.ruta);
      return [];
    },
    sucursalExistencia: "REYNOSA",
    sucursalPlazos: "REYNOSA",
  });
  const r = await servicio({
    modalidad: "normal",
    cveEntrega: null,
    partidas: [
      {
        sku13: MODELO,
        descripcion: "PRENDA REAL",
        color: "",
        tallas: [{ sku: `${MODELO}40`, talla: "40", cantidad: 2 }],
        piezasConBordado: 0,
      } as never,
    ],
  });
  comprobar(
    "la revisión no dice que la existencia «aquí» es de NORTE",
    !JSON.stringify(r).includes("NORTE"),
  );
  comprobar("y sí consultó el ERP", pedidos.includes("/existencias"));
}

console.log("\n— 4. Recodificar se decide al armar, con la sucursal del pedido de hoy —");
{
  const rec = { deSucursal: "NORTE", cveLogo: "LN04512" };
  comprobar(
    "logotipo de NORTE en un pedido de NORTE: sin recodificar, con su clave",
    JSON.stringify(recodificacionAlArmar(rec, "NORTE")) ===
      JSON.stringify({ recodificar: false, clave: "LN04512", deSucursal: "" }),
  );
  comprobar(
    "logotipo de NORTE en un pedido de REYNOSA: se recodifica desde NORTE",
    JSON.stringify(recodificacionAlArmar(rec, "REYNOSA")) ===
      JSON.stringify({ recodificar: true, clave: "LN04512", deSucursal: "NORTE" }),
  );
  comprobar(
    "con copia en la sucursal del pedido: se usa la copia",
    recodificacionAlArmar(
      { ...rec, claveExistente: "RY0007", claveExistenteEn: "REYNOSA" },
      "REYNOSA",
    ).clave === "RY0007",
  );
  const dePruebas = recodificacionAlArmar(
    { ...rec, claveExistente: "PB408", claveExistenteEn: "PRUEBAS" },
    "REYNOSA",
  );
  comprobar(
    "la copia «aquí» era de PRUEBAS y el pedido es de REYNOSA: NO se usa, se recodifica",
    dePruebas.recodificar && dePruebas.clave === "LN04512" && dePruebas.deSucursal === "NORTE",
  );
  const sinSaber = recodificacionAlArmar({ ...rec, claveExistente: "PB408" }, "REYNOSA");
  comprobar(
    "una copia sin sucursal anotada (borrador viejo): no se usa",
    sinSaber.recodificar && sinSaber.clave === "LN04512",
  );
  comprobar(
    "logotipo de NORTE con copia de PRUEBAS, pedido de NORTE: su clave original, sin recodificar",
    JSON.stringify(
      recodificacionAlArmar(
        { ...rec, claveExistente: "PB408", claveExistenteEn: "PRUEBAS" },
        "NORTE",
      ),
    ) === JSON.stringify({ recodificar: false, clave: "LN04512", deSucursal: "" }),
  );

  /* En el JSON: la misma marca guardada, tres sucursales del pedido. */
  const reg = structuredClone(await registroDe(false));
  for (const ren of reg.solicitud.partidas[0]!.renglones)
    for (const b of ren.bordados)
      if (b.modo === "imagen") {
        b.logo = "PB408";
        b.recodificar = { deSucursal: "NORTE", cveLogo: "LN04512", claveExistente: "PB408" };
      }
  const kit = (suc: string, real = true) => {
    fijarIdentidad({ usuario: "MLOPEZ", sucursal: suc, envioReal: real });
    const j = armarPedidoPv({ registro: reg }).json;
    fijarIdentidad(null);
    return j.Pedlogos.find(
      (k) => k.recodificar === 1 || k.logo === "LN04512" || k.logo === "PB408",
    );
  };
  const enReynosa = kit("REYNOSA");
  comprobar(
    "borrador elegido en PRUEBAS, pedido en REYNOSA: recodificar 1 desde NORTE, no la copia PB408",
    enReynosa?.recodificar === 1 &&
      enReynosa.logo === "LN04512" &&
      enReynosa.sucursal_logo === "NORTE",
    JSON.stringify(enReynosa),
  );
  const enNorte = kit("NORTE");
  comprobar(
    "el mismo borrador, pedido en NORTE: el logotipo es suyo, sin recodificar",
    enNorte?.recodificar === 0 && enNorte.logo === "LN04512" && enNorte.sucursal_logo === "",
    JSON.stringify(enNorte),
  );
  for (const ren of reg.solicitud.partidas[0]!.renglones)
    for (const b of ren.bordados)
      if (b.recodificar) b.recodificar = { ...b.recodificar, claveExistenteEn: "REYNOSA" };
  const conCopia = kit("REYNOSA");
  comprobar(
    "con la copia anotada en REYNOSA y el pedido en REYNOSA: se usa la copia, sin recodificar",
    conCopia?.recodificar === 0 && conCopia.logo === "PB408",
    JSON.stringify(conCopia),
  );
  const cambiada = kit("TIJUANA");
  comprobar(
    "se cambia de sucursal a TIJUANA: la copia de REYNOSA ya no se usa",
    cambiada?.recodificar === 1 && cambiada.logo === "LN04512",
    JSON.stringify(cambiada),
  );
}

console.log("\n— 10. La serie de pedidos de la sucursal viaja con la solicitud —");
{
  fijarIdentidad({ usuario: "MLOPEZ", sucursal: "GRANITE", serie: "gr", envioReal: true });
  comprobar(
    "la serie de la sucursal de la sesión, en mayúsculas",
    serieDelEnvio("GRANITE") === "GR",
  );
  comprobar("de otra sucursal no se manda la serie de ésta", serieDelEnvio("REYNOSA") === null);
  const reg = await registroDe(false);
  const estado = {
    encabezado: { ...reg.solicitud, sucursal: "GRANITE" },
    opciones: reg.solicitud.opciones,
    partidas: [],
    entrega: reg.solicitud.entrega,
    observaciones: "",
    pagos: [],
  } as unknown as Parameters<typeof solicitudSinFirma>[0];
  let sol: { serieDeLaSucursal?: string } = {};
  try {
    sol = solicitudSinFirma(estado, "llave");
  } catch {
    /* el encabezado del fixture no es el de la tablet: basta la fuente */
  }
  const fuente = leer("src/lib/pedido-solicitud.ts");
  comprobar(
    "armarSolicitud manda serieDeLaSucursal con la serie de la sesión",
    fuente.includes("const serie = serieDelEnvio(e.sucursal);") &&
      fuente.includes("...(serie ? { serieDeLaSucursal: serie } : {})") &&
      (sol.serieDeLaSucursal === undefined || sol.serieDeLaSucursal === "GR"),
  );
  fijarIdentidad({ usuario: "MLOPEZ", sucursal: "GRANITE", serie: "GR", envioReal: false });
  comprobar("mientras el pedido cae en PRUEBAS no se manda", serieDelEnvio("PRUEBAS") === null);
  fijarIdentidad({ usuario: "MLOPEZ", sucursal: "GRANITE", serie: "serie larga", envioReal: true });
  comprobar("una serie sin forma de serie no viaja", serieDelEnvio("GRANITE") === null);
  fijarIdentidad(null);
  comprobar("sin sesión no hay serie", serieDelEnvio("PRUEBAS") === null);
  comprobar(
    "la sesión le pasa la serie a la identidad",
    leer("src/lib/sesion.ts").includes("serie: s.sucursal.serie,"),
  );
  comprobar(
    "el servidor la usa sólo para el folio, después de su lista",
    leer("src/server/pedidos/servicio.ts").includes("?.serie ?? sol.serieDeLaSucursal ?? null"),
  );
}

console.log("\n— 11. Entrega: sin plazo elegido, el de la sucursal del pedido —");
{
  const conPlazos = (s: string) => plazosDeSucursal(s).length > 0;
  comprobar(
    "el plazo por omisión es uno de los de ESA sucursal (o ninguno)",
    ["PRUEBAS", "NORTE", "REYNOSA", "GRANITE", "NO-EXISTE"].every((s) => {
      const p = plazoPorOmisionDeSucursal(s);
      return p === null ? !conPlazos(s) : plazosDeSucursal(s).some((x) => x.clave === p);
    }),
  );
  comprobar(
    "una sucursal sin plazos: sin plazo, no el de PRUEBAS",
    plazoPorOmisionDeSucursal("NO-EXISTE") === null,
  );
  const tablet = leer("src/lib/entrega/useEntregaEnVivo.ts");
  comprobar(
    "la tablet ya no manda el plazo de PRUEBAS por omisión",
    !tablet.includes("CVE_ENTREGA_DE_PRUEBAS") &&
      tablet.includes("cveEntrega ?? plazoPorOmisionDeSucursal(sucursalDelEnvio())"),
  );
  const servicio = leer("src/server/entrega/servicio.ts");
  comprobar(
    "ni el servicio de entrega",
    !servicio.includes("CVE_ENTREGA_DE_PRUEBAS") &&
      servicio.includes("entrada.cveEntrega || plazoPorOmisionDeSucursal(dep.sucursalPlazos)"),
  );
  comprobar("sin prendas no hay entrada", entradaDeEntrega([], null) === null);
}

console.log("\n— 12. La copia de la recodificación dice en qué sucursal existe —");
{
  const aviso = leer("src/components/erp/bordado/AvisoDeRecodificacion.tsx");
  comprobar(
    "al aceptar «ya recodificado aquí» se guarda claveExistenteEn con la sucursal que pide",
    aviso.includes(
      'e.tipo === "ya-recodificado-aqui" ? sucursalQuePide.trim().toUpperCase() : null',
    ) && aviso.includes("recodificarDe(e, clave, dueña, obs.trim(), sucursalQuePide)"),
  );
  const marca = { deSucursal: "NORTE", cveLogo: "LN04512", claveExistente: "RY0007" };
  const cargos = (rec: object, suc: string) =>
    cargosDeRecodificacion([{ recodificar: rec } as never], suc).length;
  comprobar(
    "cargos: la copia de REYNOSA en un pedido de REYNOSA no se pide otra vez",
    cargos({ ...marca, claveExistenteEn: "REYNOSA" }, "REYNOSA") === 0,
  );
  comprobar(
    "cargos: la misma copia en un pedido de TIJUANA sí se recodifica (lo que viaja)",
    cargos({ ...marca, claveExistenteEn: "REYNOSA" }, "TIJUANA") === 1,
  );
  comprobar("cargos: copia sin sucursal anotada, se recodifica", cargos(marca, "REYNOSA") === 1);
  comprobar("cargos: el logotipo es de la sucursal del pedido, nada", cargos(marca, "NORTE") === 0);
  comprobar(
    "cargos: la de «por cambio» sigue leyendo su claveExistente",
    cargos({ ...marca, porCambio: { escala: true, hilos: false } }, "REYNOSA") === 0,
  );
}

console.log("\n— 13. Logotipo del catálogo «de esta sucursal»: se anota cuál —");
{
  const reg = structuredClone(await registroDe(false));
  const poner = (b: Record<string, unknown>, extra: Record<string, unknown>) => {
    b.logo = "LN04512";
    b.arteDelCliente = false;
    delete b.recodificar;
    delete b.logoDeSucursal;
    Object.assign(b, extra);
  };
  const armar = (suc: string, extra: Record<string, unknown>) => {
    for (const ren of reg.solicitud.partidas[0]!.renglones)
      for (const b of ren.bordados)
        if (b.modo === "imagen") poner(b as unknown as Record<string, unknown>, extra);
    fijarIdentidad({ usuario: "MLOPEZ", sucursal: suc, envioReal: true });
    const r = armarPedidoPv({ registro: reg });
    fijarIdentidad(null);
    return {
      kit: r.json.Pedlogos.find((k) => k.logo === "LN04512"),
      pendiente: r.pendientes.some(
        (p) => p.motivo === MOTIVO_LOGOTIPO_SIN_SUCURSAL("LN04512", suc),
      ),
      listo: r.listoParaEnviar,
    };
  };
  const deNorte = { logoDeSucursal: { clave: "LN04512", sucursal: "NORTE" } };
  const a = armar("NORTE", deNorte);
  comprobar(
    "anotado de NORTE, pedido en NORTE: su clave, sin recodificar y sin pendiente",
    a.kit?.recodificar === 0 && a.kit.sucursal_logo === "" && !a.pendiente,
    JSON.stringify(a.kit),
  );
  const b = armar("REYNOSA", deNorte);
  comprobar(
    "anotado de NORTE, pedido en REYNOSA: se recodifica desde NORTE",
    b.kit?.recodificar === 1 && b.kit.sucursal_logo === "NORTE" && !b.pendiente,
    JSON.stringify(b.kit),
  );
  /* Sin el dato NO se frena en la tablet (no todos los caminos anotan): viaja
   * su clave tal cual y el candado es del bridge, que pregunta al ERP antes de
   * cobrar (`reglas-bridge-sucursal-real`). */
  const c = armar("REYNOSA", {});
  comprobar(
    "sin anotar, pedido en REYNOSA: viaja su clave sin recodificar y no frena aqui",
    c.kit?.recodificar === 0 && !c.pendiente,
    JSON.stringify(c.kit),
  );
  const d = armar("REYNOSA", { logoDeSucursal: { clave: "LN99999", sucursal: "NORTE" } });
  comprobar(
    "la anotacion de OTRA clave no vale para este logotipo: no recodifica por ella",
    d.kit?.recodificar === 0 && !d.pendiente,
    JSON.stringify(d.kit),
  );
  const compra = {
    recodificar: { deSucursal: "NORTE", cveLogo: "LN04512", deCompra: { serie: "N", folio: 7 } },
  };
  const e = armar("NORTE", compra);
  comprobar(
    "Comprar otra vez, compra de NORTE, pedido en NORTE: el mismo LN…, sin recodificar",
    e.kit?.recodificar === 0 && !e.pendiente,
    JSON.stringify(e.kit),
  );
  const f = armar("REYNOSA", compra);
  comprobar(
    "Comprar otra vez, compra de NORTE, pedido en REYNOSA: se recodifica desde NORTE",
    f.kit?.recodificar === 1 && f.kit.sucursal_logo === "NORTE" && !f.pendiente,
    JSON.stringify(f.kit),
  );
  comprobar(
    "al elegir del catálogo se guarda la sucursal (paso 3 y cierre) y viaja en la solicitud",
    leer("src/components/flujo/paso3/Editor.tsx").includes(
      "? { clave: logo, sucursal: delOriginal.deSucursal }",
    ) &&
      leer("src/components/flujo/cierre/LogotiposPorPrenda.tsx").includes(
        "? { clave: elegido.clave, sucursal: ev.deSucursal.trim().toUpperCase() }",
      ) &&
      leer("src/lib/pedido-solicitud.ts").includes(
        "...(e.logoDeSucursal ? { logoDeSucursal: { ...e.logoDeSucursal } } : {})",
      ),
  );
}

console.log("\n— 14. El bridge exige serie de pedidos NO vacía, como el SP v4.8 —");
{
  const bridge = leer("bridge/pedido-pv.ts");
  const sp = leer("docs/erp/Usp_InsPedidoPv.v4.8.sql");
  comprobar(
    "la misma condición que el SP (tipo_docto 'P' y serie no vacía)",
    /tipo_docto = 'P'\s+AND NULLIF\(LTRIM\(RTRIM\(serie\)\), ''\) IS NOT NULL\) AS sucursal_con_serie,/.test(
      bridge,
    ) && /tipo_docto = 'P'\s+AND NULLIF\(LTRIM\(RTRIM\(serie\)\), ''\) IS NOT NULL\)/.test(sp),
  );
}

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
