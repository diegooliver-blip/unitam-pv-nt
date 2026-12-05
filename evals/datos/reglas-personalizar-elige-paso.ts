import type { Partida } from "@/lib/calculo";
import { sinRecibidaDelCliente } from "@/lib/borrador";
import {
  abrirEnLogotipo,
  PASOS_DE_PERSONALIZAR,
  tomarAbrirEnLogotipo,
} from "@/lib/resolver-alarma";
import { partida } from "./fixture-pedido-pv";
import { readFileSync } from "node:fs";
import { guardarPorEnviar, LLAVE_POR_ENVIAR, type Almacen } from "@/lib/pedido-levantado";
import { medidaReducida, sustitucionDelArte } from "@/lib/editar-logotipo";

/* «PERSONALIZAR ESTA PRENDA» + «EDITAR LOGOTIPO» (Diego, 2026-11-13). Desde el
 * 2026-11-14 sin menú de «¿a qué paso?» ni pestañas repetidas: el paso se
 * cambia tocando la tira del estudio (abajo se fija). Fija: los tres pasos en orden, la marca de un solo uso que abre
 * el estudio en 4.1 y que la foto original del cliente se pueda soltar del
 * borrador cuando no cabe (sin tocar nada más). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

comprobar(
  "tres pasos: Logotipo, Estudio de bordado, Revisar y confirmar",
  PASOS_DE_PERSONALIZAR.map((p) => p.titulo).join("|") ===
    "Logotipo|Estudio de bordado|Revisar y confirmar",
);

abrirEnLogotipo("p1");
comprobar("otra prenda no toma la marca", !tomarAbrirEnLogotipo("p2"));
comprobar("la prenda marcada abre en Logotipo", tomarAbrirEnLogotipo("p1"));
comprobar("la marca es de un solo uso", !tomarAbrirEnLogotipo("p1"));

const base = partida(true);
const r0 = base.renglones[0]!;
const conFoto: Partida = {
  ...base,
  renglones: [
    {
      ...r0,
      elecciones: {
        X: {
          ...(Object.values(r0.elecciones)[0] ?? ({} as never)),
          logoNombre: "data:image/png;base64,ARTE",
          arte: {
            aro: null,
            anchoCm: 8,
            altoCm: 6,
            vertices: [],
            segmentos: [],
            claveTamano: "",
            confianza: 1,
            anchoPx: 1,
            altoPx: 1,
            recibidaDelCliente: "data:image/png;base64,FOTO",
          },
        },
      },
    },
  ],
};
const sin = sinRecibidaDelCliente([conFoto])[0]!.renglones[0]!.elecciones.X!;
comprobar("sin la foto original al no caber", sin.arte?.recibidaDelCliente === undefined);
comprobar(
  "el resto del arte se queda",
  sin.logoNombre === "data:image/png;base64,ARTE" && sin.arte?.anchoCm === 8,
);
comprobar(
  "no toca el pedido vivo",
  conFoto.renglones[0]!.elecciones.X!.arte?.recibidaDelCliente === "data:image/png;base64,FOTO",
);

/* 1 · El pedido levantado NO guarda la foto original (revisor, 2026-11-13). */
const datos = new Map<string, string>();
const almacen: Almacen = {
  getItem: (k) => datos.get(k) ?? null,
  setItem: (k, v) => void datos.set(k, v),
  removeItem: (k) => void datos.delete(k),
};
const guardo = guardarPorEnviar(
  {
    llave: "llave-foto",
    folio: "EV000000000000002",
    levantado: null,
    pedido: {
      encabezado: { cliente: "CLIENTE DE PRUEBA" } as never,
      opciones: {} as never,
      partidas: [conFoto],
      entrega: {} as never,
      observaciones: "",
      pagos: [],
      firma: "data:image/png;base64,FIRMA",
    },
    envio: { estado: "pendiente" },
  },
  almacen,
);
const enDisco = datos.get(LLAVE_POR_ENVIAR) ?? "";
comprobar(
  "el pedido levantado se guarda sin la foto original",
  guardo && enDisco.length > 0 && !enDisco.includes("base64,FOTO"),
);
comprobar("…y con su arte", enDisco.includes("base64,ARTE"));

/* 1b · La original se reduce a <= 2000 px por lado, sin agrandar. */
const m = medidaReducida(4032, 3024);
comprobar("foto de 4032×3024 → 2000×1500", m.ancho === 2000 && m.alto === 1500);
const chica = medidaReducida(800, 600);
comprobar("foto chica no se agranda", chica.ancho === 800 && chica.alto === 600);

/* 2 · La edición viaja como argumento: un guardado SIN edición no apaga el
 * generado de nadie; uno CON edición sustituye en todas y lo apaga. */
const generada = { logoNombre: "VIEJO", generado: true };
const sinGenerar = { logoNombre: "VIEJO", generado: false };
const normal = sustitucionDelArte(null, "VIEJO", "NUEVO")!;
comprobar(
  "sin edición: lo generado no se toca",
  !normal.aplica(generada) && normal.aplica(sinGenerar) && normal.parche.generado === undefined,
);
const deEdicion = sustitucionDelArte({ anterior: "VIEJO" }, "VIEJO", "NUEVO")!;
comprobar(
  "con edición: todas, y el generado cae",
  deEdicion.aplica(generada) && deEdicion.parche.generado === false,
);
comprobar(
  "mismo arte: nada que sustituir",
  sustitucionDelArte({ anterior: "A" }, "A", "A") === null,
);
const logo = readFileSync("src/components/flujo/paso3/Logo.tsx", "utf8");
comprobar(
  "Logo no arma la edición en un ref (nada queda armado al cancelar o cerrar)",
  !/edicion\s*=\s*useRef|edicion\.current/.test(logo),
);

/* 4 · Un solo aviso de «ya generado», con la caja propia de la app. */
const editar = readFileSync("src/components/flujo/paso3/EditarLogotipo.tsx", "utf8");
comprobar(
  "EditarLogotipo no usa window.confirm",
  !editar.includes("window.confirm(") && editar.includes("ConfirmarAccion"),
);

/* 5 · «Revisar y confirmar»: sólo la prenda elegida, Continuar por pedirCerrar. */
const estudio = readFileSync("src/components/flujo/cierre/EstudioDeLaPrenda.tsx", "utf8");
comprobar(
  "Revisar: sólo la prenda elegida y su Continuar pasa por pedirCerrar",
  estudio.includes("soloPartida={partida.id}") && estudio.includes("onContinuar={pedirCerrar}"),
);

/* 6 · 2026-11-14 · Sin duplicados: la hoja no pregunta el paso, la ventana no
 * repite pestañas y la tira del estudio es la que se toca. */
const hoja = readFileSync("src/components/flujo/cierre/HojaDelPedido.tsx", "utf8");
const editor = readFileSync("src/components/flujo/paso3/Editor.tsx", "utf8");
comprobar(
  "la hoja abre directo la ventana (sin «¿A qué paso?»)",
  !/hoja-elegir-paso|PasosDePersonalizar/.test(hoja),
);
comprobar(
  "la ventana no repite los pasos arriba",
  !/PasosDePersonalizar|estudio-de-la-prenda-pasos/.test(estudio),
);
comprobar(
  "la tira del estudio se toca (onIr)",
  editor.includes("onIr?: (id: IdDelSubpaso) => void"),
);

/* 7 · 2026-11-14 · GENERAR ES OPCIONAL: «3 Revisar y confirmar» sin generar
 * ya no se apaga; su toque es el mismo que el botón de generar (explícito,
 * nunca solo) y abre la revisión. Lo único que lo detiene es no tener qué
 * generar, un logotipo sin posición o un texto que el NT rechazaría. */
const paso3 = readFileSync("src/components/flujo/Paso3Bordado.tsx", "utf8");
const motivo = editor.slice(
  editor.indexOf("export function motivoParaRevisar"),
  editor.indexOf("export const PISTA_REVISAR_GENERA"),
);
comprobar(
  "motivoParaRevisar ya no exige lo generado",
  motivo.length > 0 && !motivo.includes("Primero toque «Generar el bordado»"),
);
comprobar(
  "su motivo de bloqueo nombra el botón real",
  motivo.includes("«${boton}»") &&
    editor.includes('BOTON_GENERAR_FLUJO = "Generar mi bordado personalizado"') &&
    editor.includes('BOTON_GENERAR_VENTANA = "Generar el bordado"') &&
    /* Prueba 5 · BOR-03 (2026-12-04): el pie dice «diseño» si nada es bordado. */
    paso3.includes("{nombreDelBotonGenerar(partida)}") &&
    editor.includes('BOTON_GENERAR_DISENO = "Generar mi diseño personalizado"') &&
    estudio.includes("{BOTON_GENERAR_VENTANA}") &&
    estudio.includes("nombreGenerar={BOTON_GENERAR_VENTANA}"),
);
comprobar(
  "la ventana: tocar «3» sin generar pregunta las vacías y genera SÓLO esta prenda",
  /generarEstaPrenda\("revisar"\)/.test(estudio) &&
    /posicionesVacias\(partida\)[\s\S]{0,120}setPorPreguntar\(vacias\)/.test(estudio) &&
    estudio.includes("marcarGeneradoPartida(partida.id)") &&
    !/marcarGenerado\(\)/.test(estudio),
);
comprobar(
  "la ventana: «Generar el bordado» se apaga con un texto bloqueado, igual que «3»",
  /disabled=\{sinQueGenerar \|\| generarBloqueado\}/.test(estudio),
);
comprobar(
  "el aviso de que «3» genera se ve en texto (no sólo en title)",
  editor.includes('data-testid="subpaso-pista"'),
);
comprobar(
  "el paso 4: tocar «3» sin generar pasa por las posiciones vacías y generar()",
  /todoGenerado\(partida\)\) return setVista\("modelado"\);[\s\S]{0,200}setPorPreguntar\(vacias\);\s*generar\(\);/.test(
    paso3,
  ),
);
comprobar(
  "abrir directo en «Revisar» sin generar no genera solo (va al estudio)",
  estudio.includes(`pasoInicial === "revisar" && !todoGenerado(p) ? "estudio" : pasoInicial`),
);

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
if (fallas > 0) process.exit(1);
