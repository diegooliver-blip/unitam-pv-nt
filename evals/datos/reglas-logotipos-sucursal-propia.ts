import { readFileSync } from "node:fs";
import {
  buscarLogotiposEnSucursales,
  configurarConsultorLogotipos,
  legadoDeLogotipos,
  SQL_BUSCAR_LOGOS_SUCURSAL,
} from "../../bridge/consultas-logotipos";
import type { ConsultaSql, FilaSql } from "../../bridge/consultar-catalogo";
import {
  alcanceDeConsulta,
  avisoSinLogotiposDe,
  esDeLaSucursal,
  estadoEnLaSucursal,
  ETIQUETA_TODAS_LAS_SUCURSALES,
  logotiposALaVista,
  TODAS_LAS_SUCURSALES_POR_OMISION,
} from "@/lib/erp/logotipos-por-sucursal";
import {
  cargosDeRecodificacion,
  evaluarRecodificacion,
  recodificacionAlArmar,
  requiereRecodificacion,
  type FichaDelLogotipo,
} from "@/lib/erp/recodificacion";

/* LOGOTIPOS DEL CATÁLOGO: POR OMISIÓN SÓLO LOS DE LA SUCURSAL PROPIA, Y EL
 * PROPIO NO ES RECODIFICACIÓN (orden de Diego, 2026-12-14):
 * «primero quiero que muestres SÓLO los de esa sucursal y ya si le pican al
 * botón de TODAS las sucursales, ahí sí que puedan verlas… si el logotipo es de
 * la propia sucursal, NO se maneja como copia o como RECODIFICACIÓN, ya es de
 * la propia sucursal y sólo se debe seleccionar normalmente.»
 * Sin ERP: consultor falso. La dueña en la base viva es `varchar(15)` y llega
 * con relleno de espacios («PRUEBAS        », «WEBVTALINEA    », SELECT del
 * 2026-12-14): toda comparación recorta y sube a mayúsculas. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}

console.log("— 1. Por omisión, sólo la sucursal propia —");
comprobar("el interruptor nace apagado", TODAS_LAS_SUCURSALES_POR_OMISION === false);
comprobar(
  "el botón dice «Todas las sucursales»",
  ETIQUETA_TODAS_LAS_SUCURSALES === "Todas las sucursales",
);
comprobar(
  "apagado se le pide al bridge sólo la sucursal; encendido, todas",
  alcanceDeConsulta(false) === "sucursal" && alcanceDeConsulta(true) === "todas",
);
const filas = [
  { cveLogo: "RY1", cveSucursal: "REYNOSA" },
  { cveLogo: "RY2", cveSucursal: "reynosa        " },
  { cveLogo: "LN1", cveSucursal: "NORTE" },
  { cveLogo: "X0", cveSucursal: "" },
];
const propias = logotiposALaVista(filas, false, " Reynosa ");
comprobar(
  "apagado: sólo los de la sucursal (sin importar espacios ni mayúsculas)",
  propias.map((f) => f.cveLogo).join() === "RY1,RY2",
  propias.map((f) => f.cveLogo).join(),
);
const todas = logotiposALaVista(filas, true, "REYNOSA");
comprobar(
  "encendido: todos, y cada uno conserva su sucursal",
  todas.length === 4 && todas[2]!.cveSucursal === "NORTE",
);
comprobar(
  "sin ninguno se dice de qué sucursal no hay (nunca lista muda)",
  logotiposALaVista(filas, false, "TIJUANA").length === 0 &&
    avisoSinLogotiposDe(" tijuana ") === "No hay logotipos de TIJUANA." &&
    avisoSinLogotiposDe("TIJUANA", "imss") === "No hay logotipos de TIJUANA con «imss».",
);
comprobar(
  "una dueña vacía no se toma por propia",
  !esDeLaSucursal("", "REYNOSA") && !esDeLaSucursal(null, "") && esDeLaSucursal("norte ", "NORTE"),
);

console.log("— 2. El filtro vive en el bridge, con parámetro —");
{
  const vistas: ConsultaSql[] = [];
  configurarConsultorLogotipos(async (c): Promise<FilaSql[]> => {
    vistas.push(c);
    return [
      { cve_logo: "RY1", descripcion: "X", cve_sucursal: "REYNOSA        ", estatus: "Autorizado" },
    ];
  });
  const r = await buscarLogotiposEnSucursales("", "reynosa", "sucursal");
  const c = vistas[0]!;
  comprobar(
    "alcance «sucursal»: consulta sólo de la sucursal, con @sucursal y sin la rama de ajenas",
    c.nombre === "logotipos_de_sucursal" &&
      c.texto === SQL_BUSCAR_LOGOS_SUCURSAL &&
      !/<>\s*@sucursal/.test(c.texto) &&
      /cve_sucursal = @sucursal/.test(c.texto) &&
      c.parametros.some((p) => p.nombre === "sucursal" && p.valor === "REYNOSA"),
  );
  comprobar("la dueña llega recortada", r[0]?.cveSucursal === "REYNOSA");
  await legadoDeLogotipos("/erp/logotipos/buscar", new URLSearchParams("q=IMSS&sucursal=NORTE"));
  comprobar(
    "la ruta vieja (sin alcance) sigue trayendo propias + ajenas",
    vistas[1]?.nombre === "logotipos_buscar",
  );
  await legadoDeLogotipos(
    "/erp/logotipos/buscar",
    new URLSearchParams("q=&sucursal=REYNOSA&alcance=sucursal&de=REYNOSA"),
  );
  comprobar(
    "la ruta con alcance=sucursal filtra allá",
    vistas[2]?.nombre === "logotipos_de_sucursal" &&
      vistas[2].parametros.some((p) => p.nombre === "sucursal" && p.valor === "REYNOSA"),
  );
  configurarConsultorLogotipos(null);
}

console.log("— 3. Logotipo propio ⇒ sin recodificación —");
const ficha = (cveSucursal: string): FichaDelLogotipo =>
  ({
    cveLogo: "RY100",
    cveSucursal,
    estatus: "Autorizado",
    impreso: false,
    fechaOriginal: "2020-01-01",
    tieneImagen: true,
    enListaNegra: false,
    recodificadoAqui: null,
  }) as FichaDelLogotipo;
for (const [dueña, pide] of [
  ["REYNOSA", "REYNOSA"],
  ["REYNOSA        ", "reynosa"],
  [" pruebas", "PRUEBAS"],
] as const) {
  const e = evaluarRecodificacion(ficha(dueña), pide, () => 999);
  comprobar(
    `«${dueña}» pedido desde «${pide}»: se elige normal, sin aviso ni cargo`,
    e.tipo === "misma-sucursal" && e.cargo === null && e.claveAUsar === "RY100",
    e.tipo,
  );
  comprobar(
    `«${dueña}» / «${pide}»: el renglón dice «De esta sucursal»`,
    estadoEnLaSucursal({ cveSucursal: dueña, estatus: "Autorizado", enListaNegra: false }, pide)
      .tipo === "propio",
  );
  comprobar(
    `«${dueña}» / «${pide}»: no requiere recodificar y al armar viaja su clave`,
    requiereRecodificacion({ cveLogo: "RY100", cveSucursal: dueña }, pide).requiere === false &&
      recodificacionAlArmar({ deSucursal: dueña, cveLogo: "RY100" }, pide).recodificar === false &&
      recodificacionAlArmar({ deSucursal: dueña, cveLogo: "RY100" }, pide).clave === "RY100",
  );
}
comprobar(
  "una elección sin marca de recodificar no genera cargo ni partida de recodificación",
  cargosDeRecodificacion([{ recodificar: null }, {}], "REYNOSA").length === 0,
);
comprobar(
  "ni una marca vieja cuya dueña ES la sucursal del pedido (borrador de cuando caía en PRUEBAS)",
  cargosDeRecodificacion(
    [{ recodificar: { deSucursal: "REYNOSA   ", cveLogo: "RY100" } }],
    "reynosa",
  ).length === 0,
);

console.log("— 4. Logotipo de otra sucursal ⇒ recodificación, como hoy —");
{
  const e = evaluarRecodificacion(ficha("NORTE"), "REYNOSA", () => 999);
  comprobar(
    "NORTE pedido desde REYNOSA: recodificación con su sucursal de origen",
    e.tipo === "recodificacion" && e.deSucursal === "NORTE" && e.cargo?.articulo === "LG012A",
    e.tipo,
  );
  const est = estadoEnLaSucursal(
    { cveSucursal: "NORTE", estatus: "Autorizado", enListaNegra: false },
    "REYNOSA",
  );
  comprobar(
    "el renglón sigue marcado con su sucursal",
    est.tipo === "recodificacion" && est.etiqueta === "De NORTE",
  );
  const a = recodificacionAlArmar({ deSucursal: "NORTE", cveLogo: "LN1" }, "REYNOSA");
  comprobar(
    "al armar se recodifica desde NORTE",
    a.recodificar === true && a.deSucursal === "NORTE",
  );
  comprobar(
    "y genera su cargo de recodificación",
    cargosDeRecodificacion([{ recodificar: { deSucursal: "NORTE", cveLogo: "LN1" } }], "REYNOSA")
      .length === 1,
  );
}

console.log("— 5. Las pantallas lo cumplen —");
{
  const lee = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
  const aviso = lee("src/components/erp/bordado/AvisoDeRecodificacion.tsx");
  comprobar(
    "sin ficha del ERP manda la dueña del renglón, no la del índice (NORTE)",
    /cveSucursal: dueñaConocida\?\.trim\(\)\.toUpperCase\(\) \|\| SUCURSAL_DEL_INDICE/.test(
      aviso,
    ) && /fichaDelIndice\(clave, dueñaConocida\)/.test(aviso),
  );
  for (const p of [
    "src/components/erp/bordado/DeDondeSale.tsx",
    "src/components/flujo/cierre/LogotiposPorPrenda.tsx",
  ]) {
    /* 2026-12-21 · el buscador de `DeDondeSale` salió a `BuscadorDeLogotipos`:
     * el interruptor vive ahí; la dueña sigue viajando desde `DeDondeSale`. */
    const t = p.endsWith("DeDondeSale.tsx")
      ? lee(p) + lee("src/components/erp/bordado/BuscadorDeLogotipos.tsx")
      : lee(p);
    comprobar(
      `${p.split("/").pop()}: interruptor apagado por omisión, sin guardarse, pide al bridge por alcance y avisa si no hay`,
      /useState\(TODAS_LAS_SUCURSALES_POR_OMISION\)/.test(t) &&
        /alcanceDeConsulta\(todas\)/.test(t) &&
        /data-testid="todas-las-sucursales"/.test(t) &&
        /avisoSinLogotiposDe\(/.test(t) &&
        !/(localStorage|sessionStorage)[^\n]*todas/i.test(t),
    );
    comprobar(
      `${p.split("/").pop()}: la dueña del renglón viaja a la evaluación`,
      /dueñaConocida=\{porConfirmar\.dueña\}|elegido\?\.dueña \?\? null/.test(t),
    );
  }
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo bien.");
process.exit(fallas ? 1 : 0);
