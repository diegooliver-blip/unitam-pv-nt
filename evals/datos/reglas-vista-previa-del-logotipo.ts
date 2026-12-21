import { readFileSync } from "node:fs";
import {
  buscarLogotiposEnSucursales,
  configurarConsultorLogotipos,
  consultaDeBusqueda,
  hilosDelLogotipo,
  legadoDeLogotipos,
  MAX_PALABRAS_DE_BUSQUEDA,
  palabrasDeBusqueda,
  SQL_BUSCAR_LOGOS_SUCURSAL,
  SQL_BUSCAR_LOGOS_TODAS,
  SQL_HILOS_DEL_LOGOTIPO,
} from "../../bridge/consultas-logotipos";
import type { ConsultaSql, FilaSql } from "../../bridge/consultar-catalogo";
import {
  AVISO_SIN_PEDIDO,
  DATOS_INTERNOS,
  datosDeLaVistaPrevia,
  ETIQUETA_SIN_PEDIDO,
  ETIQUETA_UTILIZAR,
  hayAnterior,
  haySiguiente,
  hilosALaVista,
  pasoDelGesto,
  terminoParaElBridge,
  vecinoEnLaLista,
  type LogoEnVistaPrevia,
} from "@/lib/erp/vista-previa-del-logotipo";

/* VISTA PREVIA DEL LOGOTIPO Y BÚSQUEDA DE VARIAS PALABRAS (comentarios 4, 5 y 11
 * de la retroalimentación de sucursal, 2026-12-21). Lógica pura y fuentes. */

let fallas = 0;
let total = 0;
const regla = (nombre: string, ok: boolean, detalle = "") => {
  total++;
  if (!ok) fallas++;
  console.log(`${ok ? "  ok " : "FALLA"} ${nombre}${ok || !detalle ? "" : ` · ${detalle}`}`);
};
const lanza = (f: () => unknown) => {
  try {
    f();
    return false;
  } catch {
    return true;
  }
};

async function main() {
  /* ── 1. Qué se enseña ─────────────────────────────────────────────────── */
  const logo: LogoEnVistaPrevia = {
    clave: "pb326",
    nombre: "IMSS BIENESTAR",
    dueña: "NORTE",
    tipoLogo: "Bordado",
    tipoAlta: "N",
    estatus: "Autorizado",
    fechaAlta: "2026-03-02",
  };
  const completa = datosDeLaVistaPrevia(logo, {
    cveSucursal: "NORTE",
    estatus: "Autorizado",
    tipoLogo: "Bordado",
    tipoAlta: "R",
    fechaOriginal: "2025-01-10",
    logoRecod: "LN100",
    anchoCm: 8,
    altoCm: 4.5,
    origenDeLaMedida: "observ2-xy",
    tamano: "Chico",
    cveTamano: "lg001a",
  });
  const ids = completa.map((d) => d.id).join(",");
  regla(
    "con todo el dato del ERP salen los nueve, en orden",
    ids === "clave,nombre,tecnica,tamano,medida,estatus,fecha,sucursal,recodificado",
    ids,
  );
  regla("la clave va en mayúsculas", completa[0]?.valor === "PB326");
  const medida = completa.find((d) => d.id === "medida");
  regla(
    "la medida dice centímetros y su origen",
    medida?.valor === "8.0 × 4.5 cm" && !!medida.nota,
  );
  regla(
    "el tamaño trae texto y clave del ERP",
    completa.find((d) => d.id === "tamano")?.valor === "Chico · LG001A",
  );
  regla(
    "recodificado dice de cuál",
    completa.find((d) => d.id === "recodificado")?.valor === "Sí, del logotipo LN100",
  );

  const pelon = datosDeLaVistaPrevia({ clave: "LN7", nombre: "" }, null);
  regla(
    "sin ficha ni renglón sólo sale la clave (nada vacío ni inventado)",
    pelon.length === 1 && pelon[0]?.id === "clave",
    pelon.map((d) => d.id).join(","),
  );
  const sinMedida = datosDeLaVistaPrevia(logo, {
    anchoCm: null,
    altoCm: null,
    tamano: "",
    cveTamano: "",
  });
  regla(
    "sin medida ni tamaño en el ERP no salen",
    !sinMedida.some((d) => d.id === "medida" || d.id === "tamano"),
  );
  regla(
    "ningún dato sale con valor vacío",
    completa.concat(pelon, sinMedida).every((d) => d.valor.trim() !== ""),
  );
  regla(
    "estatus sólo con las palabras del ERP",
    !datosDeLaVistaPrevia({ ...logo, estatus: "Aprobado" }, null).some((d) => d.id === "estatus") &&
      datosDeLaVistaPrevia({ ...logo, estatus: "Solicitado" }, null).some(
        (d) => d.valor === "Solicitado",
      ),
  );
  regla(
    "técnica «.» del ERP no se enseña",
    !datosDeLaVistaPrevia({ ...logo, tipoLogo: "." }, null).some((d) => d.id === "tecnica"),
  );

  /* ── 2. Enseñar al cliente ────────────────────────────────────────────── */
  const cliente = datosDeLaVistaPrevia(
    logo,
    { cveSucursal: "NORTE", estatus: "Autorizado" },
    { paraElCliente: true },
  );
  regla(
    "«Enseñar al cliente» sólo lleva el nombre",
    cliente.length === 1 && cliente[0]?.id === "nombre",
  );
  regla(
    "ningún dato interno viaja al cliente",
    !cliente.some((d) => DATOS_INTERNOS.includes(d.id)),
  );
  regla(
    "la clave, el estatus y la sucursal son internos",
    ["clave", "estatus", "sucursal"].every((i) => DATOS_INTERNOS.includes(i as never)),
  );
  regla(
    "sin nombre, al cliente no se le enseña ningún dato",
    datosDeLaVistaPrevia({ clave: "LN7", nombre: " " }, null, { paraElCliente: true }).length === 0,
  );

  /* ── 3. Anterior y siguiente ──────────────────────────────────────────── */
  regla("en el primero «anterior» se queda", vecinoEnLaLista(0, 5, -1) === 0 && !hayAnterior(0));
  regla("en el último «siguiente» se queda", vecinoEnLaLista(4, 5, 1) === 4 && !haySiguiente(4, 5));
  regla(
    "en medio avanza y regresa",
    vecinoEnLaLista(2, 5, 1) === 3 && vecinoEnLaLista(2, 5, -1) === 1,
  );
  regla("lista vacía no truena", vecinoEnLaLista(0, 0, 1) === 0);
  regla(
    "deslizar a la izquierda = siguiente; a la derecha = anterior",
    pasoDelGesto(-90, 5, 1) === 1 && pasoDelGesto(90, 5, 1) === -1,
  );
  regla(
    "con zoom, deslizar mueve la imagen y no cambia de logotipo",
    pasoDelGesto(-200, 0, 2) === 0,
  );
  regla(
    "un gesto corto o vertical no cambia de logotipo",
    pasoDelGesto(-20, 0, 1) === 0 && pasoDelGesto(-80, 120, 1) === 0,
  );

  /* ── 4. Hilos ─────────────────────────────────────────────────────────── */
  const hilos = hilosALaVista([
    { num: 2, cveColor: "ZZ-NO-EXISTE" },
    { num: 1, cveColor: "76" },
    { num: 3, cveColor: "76" },
  ]);
  regla("los hilos van por número y sin repetir", hilos.length === 2 && hilos[0]?.num === 1);
  regla(
    "un cve_color sin cruce se enseña con su clave del ERP y sin color inventado",
    hilos[1]?.clave === "ZZ-NO-EXISTE" && hilos[1]?.rgb === null && hilos[1]?.nombre === null,
  );
  regla("sin hilos no hay lista", hilosALaVista(null).length === 0);

  /* ── 5. Búsqueda de varias palabras en el bridge ──────────────────────── */
  regla(
    "las palabras salen en mayúsculas y sin repetir",
    palabrasDeBusqueda("  imss  bienestar imss ").join("|") === "IMSS|BIENESTAR",
  );
  regla(
    `más de ${MAX_PALABRAS_DE_BUSQUEDA} palabras se rechaza`,
    lanza(() => palabrasDeBusqueda("a1 b2 c3 d4 e5 f6")),
  );
  regla(
    "una palabra de más de 15 letras se rechaza",
    lanza(() => palabrasDeBusqueda("ABCDEFGHIJKLMNOP")),
  );
  regla(
    "los comodines se rechazan",
    ["a%b", "a_b", "a[b]"].every((t) => lanza(() => palabrasDeBusqueda(t))),
  );
  regla(
    "ya no hay tope de 15 por consulta: tres palabras largas pasan",
    palabrasDeBusqueda("SECRETARIA EDUCACION TAMAULIPAS").length === 3,
  );

  const una = consultaDeBusqueda("imss", "norte", "sucursal");
  regla(
    "con una palabra el SQL es el de siempre",
    una.texto === SQL_BUSCAR_LOGOS_SUCURSAL &&
      consultaDeBusqueda("imss", "norte").texto === SQL_BUSCAR_LOGOS_TODAS,
  );
  const inyeccion = "TAMPICO'; DROP";
  const tres = consultaDeBusqueda(`imss bienestar ${inyeccion.split(" ")[0]}`, "norte", "todas");
  const patrones = tres.parametros.filter((p) => p.nombre.startsWith("patron"));
  regla(
    "tres palabras = tres parámetros",
    patrones.length === 3 &&
      patrones.map((p) => p.valor).join("|") === "%IMSS%|%BIENESTAR%|%TAMPICO';%",
  );
  regla("lo escrito nunca entra al texto del SQL", !/IMSS|BIENESTAR|TAMPICO/.test(tres.texto));
  regla(
    "cada palabra es un AND sobre clave o descripción",
    ["@patron", "@patron2", "@patron3"].every((n) =>
      tres.texto.includes(`lo.cve_logo LIKE ${n} OR lo.descripcion LIKE ${n})`),
    ) && !tres.texto.includes("@patron4"),
  );
  regla(
    "«todas» conserva TOP 200 propias + 100 ajenas, esta sucursal primero",
    tres.texto.indexOf("TOP 200") >= 0 &&
      tres.texto.indexOf("TOP 200") < tres.texto.indexOf("TOP 100") &&
      tres.texto.includes("UNION ALL"),
  );
  const suc = consultaDeBusqueda("imss bienestar", "norte", "sucursal");
  regla(
    "«sucursal» conserva TOP 300 sólo de la sucursal",
    suc.texto.includes("TOP 300") && !suc.texto.includes("<> @sucursal"),
  );
  regla(
    "sin palabras = las más recientes (un patrón %%)",
    consultaDeBusqueda("", "NORTE").parametros[0]?.valor === "%%",
  );
  regla(
    "sin sucursal se rechaza",
    lanza(() => consultaDeBusqueda("imss", " ")),
  );

  const vistas: ConsultaSql[] = [];
  configurarConsultorLogotipos(async (c: ConsultaSql): Promise<FilaSql[]> => {
    vistas.push(c);
    return c.nombre === "logotipo_hilos"
      ? [
          { num: 2, cve_color: " 76 ", cve_sucursal: "norte" },
          { num: 1, cve_color: "", cve_sucursal: "norte" },
        ]
      : [
          {
            cve_logo: "PB1",
            descripcion: "IMSS BIENESTAR",
            cve_sucursal: "norte",
            tipo: "N",
            tipo_Logo: "Bordado",
            estatus: "Autorizado",
            enListaNegra: 0,
            fechagen: "2026-01-02",
          },
        ];
  });
  const filas = await buscarLogotiposEnSucursales("bienestar imss", "NORTE", "todas");
  regla(
    "la búsqueda de dos palabras llega al consultor con dos patrones",
    filas.length === 1 && vistas[0]?.parametros.length === 3,
  );
  const h = await hilosDelLogotipo("pb1");
  regla(
    "los hilos se leen de pvcatlogohil por clave, sólo lectura",
    /FROM pvcatlogohil/.test(SQL_HILOS_DEL_LOGOTIPO) &&
      /^SELECT TOP/.test(SQL_HILOS_DEL_LOGOTIPO) &&
      h.length === 1 &&
      h[0]?.cveColor === "76",
  );
  regla(
    "clave inválida en hilos = 400",
    await hilosDelLogotipo("x';--").then(
      () => false,
      () => true,
    ),
  );
  const legado = await legadoDeLogotipos("/erp/logotipos/PB1/hilos", new URLSearchParams());
  regla(
    "la ruta /erp/logotipos/:clave/hilos responde con la envoltura de /erp",
    legado?.status === 200,
  );
  const malo = await legadoDeLogotipos(
    "/erp/logotipos/buscar",
    new URLSearchParams({ q: "a b c d e f", sucursal: "NORTE" }),
  );
  regla("seis palabras por la ruta = 400", malo?.status === 400);
  configurarConsultorLogotipos(null);

  regla(
    "lo que manda la pantalla siempre pasa la validación del bridge",
    !lanza(() =>
      palabrasDeBusqueda(
        terminoParaElBridge("uno dos tres cuatro cinco seis 100% ABCDEFGHIJKLMNOPQRS"),
      ),
    ),
  );

  /* ── 6. Fuentes: la pantalla ──────────────────────────────────────────── */
  const lee = (r: string) => readFileSync(r, "utf8");
  const vista = lee("src/components/erp/bordado/VistaPreviaDelLogotipo.tsx");
  const buscador = lee("src/components/erp/bordado/BuscadorDeLogotipos.tsx");
  const deDonde = lee("src/components/erp/bordado/DeDondeSale.tsx");
  const boton = lee("src/components/flujo/BotonBuscadorDeLogotipos.tsx");
  const css = lee("src/components/erp/bordado/vista-previa-del-logotipo.css");
  regla(
    "el botón principal es «Utilizar este logotipo» con su testid",
    ETIQUETA_UTILIZAR === "Utilizar este logotipo" &&
      vista.includes('data-testid="utilizar-este-logotipo"'),
  );
  regla(
    "la vista para el cliente no pinta la lista de datos internos",
    /paraElCliente \? \(\s*<div className="vpl-cliente"/.test(vista),
  );
  regla(
    "tocar un renglón abre la vista previa, no elige",
    /onElegir=\{abrir\}/.test(buscador) && !/onElegir=\{[^}]*onUtilizar/.test(buscador),
  );
  regla(
    "el buscador es el único (modo servidor) y conserva el testid del renglón",
    buscador.includes("<BuscadorDeLista<Renglon>") &&
      buscador.includes("consultar={consultar}") &&
      buscador.includes('data-testid="logotipo-en-vivo"'),
  );
  regla(
    "el interruptor de sucursal nace con la constante de siempre",
    buscador.includes("useState(TODAS_LAS_SUCURSALES_POR_OMISION)"),
  );
  regla(
    "la salida de 0 resultados es «Subir logotipo nuevo»",
    buscador.includes('"Subir logotipo nuevo"'),
  );
  regla(
    "«Utilizar» llama al mismo elegirDelCatalogo (sigue el aviso de recodificación)",
    deDonde.includes("onUtilizar={elegirDelCatalogo}") &&
      deDonde.includes("<AvisoDeRecodificacion"),
  );
  regla(
    "en DeDondeSale ya ningún toque de lista elige directo",
    !/onClick=\{\(\) => elegirDelCatalogo/.test(deDonde),
  );
  regla(
    "sin pedido el botón dice «Editar / Recodificar» y sólo avisa",
    ETIQUETA_SIN_PEDIDO === "Editar / Recodificar" &&
      boton.includes("AVISO_SIN_PEDIDO") &&
      /pendiente de que Sistemas instale/.test(AVISO_SIN_PEDIDO) &&
      !/fetch\(|bridge\./.test(boton),
  );
  regla(
    "animación sólo con transform y opacity, y respeta reduced-motion",
    css.includes("prefers-reduced-motion") && !/transition:[^;]*(width|height|top|left)/.test(css),
  );
  regla(
    "el zoom es con gestos propios (touch-action: none), sin librerías",
    css.includes("touch-action: none") && vista.includes("onPointerDown"),
  );

  console.log(`\n${total - fallas}/${total} reglas de la vista previa del logotipo`);
  if (fallas > 0) process.exit(1);
}
void main();
