import { createHash } from "node:crypto";
import { TEXTO_INICIAL } from "@/lib/bordado";
import { calcularTotales, type Eleccion, type Encabezado, type Entrega, type Partida, type RenglonTalla } from "@/lib/calculo";
import {
  claveOcupada,
  deshacerReemplazo,
  encimadosDelRenglon,
  encimadosDeLaEscena,
  encimadosEnPartidas,
  encimadosQueNacen,
  motivoClaveOcupada,
  ponerSinPisar,
  reemplazarConDeshacer,
} from "@/lib/bordados-sin-encimar";
import { bloqueosParaLevantar, revisarCierre } from "@/lib/cierre";
import type { Escena, ItemDeEscena } from "@/lib/escena-de-prenda";
import { relacionConElLogo } from "@/lib/texto-junto-al-logo";
import { posicionesOcupadasPorReno } from "@/lib/reno/cerebro";
import { EsquemaRenglon } from "@/server/pedidos/contrato";
import { posicionesRepetidas } from "../../bridge/pedido-pv";

/* C47 · UNA POSICIÓN, UN BORDADO (comentario 18, tanda 2 de sucursal, 2026-12-21).
 * «No se enciman logos.» Una clave lleva un solo bordado (logo o texto) y dos
 * bordados no se enciman a tamaño real; los textos que el ERP declara junto al
 * logotipo («ARRIBA/ABAJO DEL LOGOTIPO», `relacionConElLogo`) conviven. Polo real
 * PLCSTPCJ6316C: 0803RX y 0803CW (manga izquierda) se cruzan a 9×9 cm. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  if (!ok) fallas++;
  console.log(`${ok ? "ok   " : "FALLA"} ${que}${detalle ? ` — ${detalle}` : ""}`);
}
const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");

const SKU = "PLCSTPCJ6316C";
const logo = (n: string, cm = 8): Eleccion =>
  ({
    modo: "imagen",
    logo: n,
    logoNombre: n,
    arteDelCliente: false,
    arte: { anchoCm: cm, altoCm: cm / 2 },
    tamano: "mediano",
    tipo: "Bordado",
    texto: TEXTO_INICIAL,
    generado: false,
  }) as unknown as Eleccion;
const texto = (t: string): Eleccion =>
  ({
    modo: "texto",
    logo: "",
    logoNombre: "",
    arteDelCliente: false,
    tamano: "mediano",
    tipo: "Bordado",
    generado: false,
    texto: { ...TEXTO_INICIAL, colorHex: "#1a2b3c", texto: t },
    generado: false,
  }) as unknown as Eleccion;
const renglon = (elecciones: Record<string, Eleccion>): RenglonTalla =>
  ({
    sku: SKU,
    talla: "M",
    cantidad: 3,
    precio: 100,
    manga: "Original",
    recorte: false,
    elecciones,
  }) as RenglonTalla;
const partida = (elecciones: Record<string, Eleccion>): Partida =>
  ({
    id: "p1",
    modelo: SKU,
    descripcion: "Polo",
    renglones: [renglon(elecciones)],
  }) as unknown as Partida;

/* 1 · Clave ocupada: el segundo NO se apila (estudio/setEleccion vía función pura). */
{
  const actual = { "0803A0": logo("ACME") };
  const r = ponerSinPisar(actual, { "0803A0": logo("OTRO") });
  comprobar(
    "1 · el segundo logo en una clave ocupada no pisa al primero",
    r.elecciones["0803A0"]!.logo === "ACME" && r.conflictos.length === 1,
    motivoClaveOcupada(r.conflictos[0]!),
  );
  const t = ponerSinPisar(actual, { "0803A0": texto("JUAN") });
  comprobar("1b · un TEXTO ocupa igual que un logo: tampoco pisa", t.conflictos.length === 1);
  const libre = ponerSinPisar(actual, { "0803CW": logo("OTRO") });
  comprobar(
    "1c · en una clave libre sí entra",
    libre.conflictos.length === 0 && libre.elecciones["0803CW"]!.logo === "OTRO",
  );
  comprobar(
    "1d · volver a poner el MISMO bordado no es conflicto",
    ponerSinPisar(actual, { "0803A0": logo("ACME") }).conflictos.length === 0,
  );
  comprobar("1e · claveOcupada: un texto vacío no ocupa", !claveOcupada({ x: texto("  ") }, "x"));
}

/* 2 · RENO no escribe sobre una clave ocupada. */
{
  const ps = [partida({ "0803A0": logo("ACME") })];
  const a = {
    tipo: "aplicar" as const,
    logo: { clave: "OTRO", nombre: "OTRO", arte: 1 as const },
    posiciones: ["0803A0"],
    tamano: "chico" as const,
    tipoLogo: "Bordado",
  };
  comprobar("2 · RENO: la posición ocupada se detecta antes de escribir", posicionesOcupadasPorReno(ps, a).length === 1);
  comprobar(
    "2b · RENO: en una posición libre no hay conflicto",
    posicionesOcupadasPorReno(ps, { ...a, posiciones: ["0803CW"] }).length === 0,
  );
}

/* 3 · Reemplazar + Deshacer → hash exacto. */
{
  const antes = { "0803A0": logo("ACME"), "0808D6": texto("JUAN") };
  const h0 = hash(antes);
  const r = reemplazarConDeshacer(antes, "0803A0", logo("NUEVO"));
  comprobar("3 · «Reemplazar logo» pone el nuevo", r.elecciones["0803A0"]!.logo === "NUEVO");
  comprobar("3b · Deshacer deja el juego EXACTO (hash)", hash(deshacerReemplazo(r.elecciones, r.deshacer)) === h0);
  const vacio = reemplazarConDeshacer({}, "0803A0", logo("NUEVO"));
  comprobar("3c · deshacer sobre clave vacía la vacía", hash(deshacerReemplazo(vacio.elecciones, vacio.deshacer)) === hash({}));
}

/* 4 · Dos posiciones vecinas que se cruzan a tamaño real → detectado (escena real). */
{
  const e = encimadosDelRenglon(renglon({ "0803RX": logo("A", 9), "0803CW": logo("B", 9) }));
  comprobar("4 · 0803RX y 0803CW a 9 cm se enciman", e.length === 1, JSON.stringify(e));
  const lejos = encimadosDelRenglon(renglon({ "0803A0": logo("A"), "0803RX": logo("B") }));
  comprobar("4b · pecho y manga no se enciman", lejos.length === 0, JSON.stringify(lejos));
}

/* 5 · Texto arriba/abajo del logo → permitido, con cita del ERP. */
{
  const e = encimadosDelRenglon(renglon({ "0803A0": logo("A"), "0808D6": texto("JUAN") }));
  comprobar("5 · logo + su texto del mismo pecho no es encimado", e.length === 0, JSON.stringify(e));
  comprobar(
    "5b · cita: «TEXTO LADO IZQUIERDO ARRIBA DEL LOGOTIPO» es relación con el logo",
    relacionConElLogo("TEXTO LADO IZQUIERDO ARRIBA DEL LOGOTIPO").lado === "arriba",
  );
  const item = (clave: string, tipo: "logo" | "texto", choques: string[], a: string | null): ItemDeEscena =>
    ({ clave, tipo, choques, anclaje: a ? { a } : null }) as unknown as ItemDeEscena;
  const esc = {
    vista: "Frente",
    items: [item("L", "logo", ["T"], null), item("T", "texto", ["L"], "L")],
  } as unknown as Escena;
  comprobar("5c · el par texto↔logo anclado por el ERP no cuenta", encimadosDeLaEscena([esc]).length === 0);
  const sinAncla = {
    vista: "Frente",
    items: [item("L", "logo", ["T"], null), item("T", "texto", ["L"], null)],
  } as unknown as Escena;
  comprobar("5d · un texto encimado SIN anclaje sí cuenta (logo-texto)", encimadosDeLaEscena([sinAncla]).length === 1);
}

/* 6 · Contrato con posición duplicada → rechazado; bridge, espejo. */
{
  const b = (posicion: string, logo: string) => ({
    posicion,
    modo: "imagen" as const,
    logo,
    logoNombre: logo,
    arteDelCliente: false,
    tamano: "chico" as const,
    tipo: "Bordado",
    generado: false,
    texto: {
      texto: "",
      fuente: "Normal",
      colorHex: "#000000",
      altoLetraCm: 0,
      hiloClave: null,
      tipoLetra: null,
    },
  });
  const r = { sku: SKU, talla: "M", cantidad: 1, manga: "Original", recorte: false };
  const dup = EsquemaRenglon.safeParse({ ...r, bordados: [b("0803A0", "A"), b("0803A0", "B")] });
  comprobar(
    "6 · contrato: dos bordados en la misma posición → rechazado",
    !dup.success && dup.error.issues.some((i) => /un solo bordado/.test(i.message)),
    dup.success ? "" : dup.error.issues.map((i) => i.message).join(" | "),
  );
  const ok = EsquemaRenglon.safeParse({ ...r, bordados: [b("0803A0", "A"), b("0803CW", "B")] });
  comprobar("6b · contrato: posiciones distintas pasan", ok.success, ok.success ? "" : ok.error.message);
  const k = (num_part: string, posic: string, logo: string) =>
    ({ num_part, cve_linea: "08", cve_sublinea: "03", cve_posic: posic, ref_logo: null, logo, cve_logotipo: "LG001A" }) as never;
  comprobar(
    "6c · bridge: misma posición y num_part con logos distintos → repetida",
    posicionesRepetidas({ Pedlogos: [k("001", "A0", "LN1"), k("001", "A0", "LN2")] }).length === 1,
  );
  comprobar(
    "6d · bridge: misma posición en partidas distintas → no",
    posicionesRepetidas({ Pedlogos: [k("001", "A0", "LN1"), k("002", "A0", "LN2")] }).length === 0,
  );
}

/* 7 · Cierre con encimado → candado; entradas que lo crean lo dicen. */
{
  const ps = [partida({ "0803RX": logo("A", 9), "0803CW": logo("B", 9) })];
  comprobar("7 · encimadosEnPartidas lo ve", encimadosEnPartidas(ps).length === 1);
  const ENC = {
    cliente: "DIEGO", clienteClave: "", rfc: "", correo: "", telefono: "", ordenCompra: "",
    agente: "", sucursal: "EJERCITO", lista: "MENUDEO", condicionPago: "CONTADO",
    tipoDocumento: "PEDIDO", montoApartado: 0, registrado: false, regimenFiscal: "",
    usoCfdi: "", tipoPersona: "",
  } as unknown as Encabezado;
  const ENT = {
    tipo: "TIENDA", calle: "", numExt: "", numInt: "", colonia: "", codigoPostal: "",
    municipio: "", estado: "", atencionA: "", telefono: "", paqueteria: "TIENDA",
    fechaEntrega: "", fechaAceptada: false,
  } as unknown as Entrega;
  const OPC = { surtirParcial: false, prendasDanadas: false, todoMC: false, ivaDesglosado: true, incluirLogo: true, incluirCinta: true };
  const tot = calcularTotales(ps, OPC, "EJERCITO");
  const puntos = revisarCierre(ENC, ps, tot, ENT, null, true);
  const p = puntos.find((x) => x.id.startsWith("encimado-"));
  comprobar("7b · el cierre lo pone como CANDADO", p?.estado === "bloquea", p?.detalle ?? "sin punto");
  const motivos = bloqueosParaLevantar({
    encabezado: ENC, partidas: ps, totales: tot, entrega: ENT, firma: null,
    incluirLogo: true, pagos: [], aCobrar: 0,
  });
  comprobar("7c · el servidor (bloqueosParaLevantar) no deja levantar", motivos.some((m) => /se encima con/.test(m)), motivos.join(" | "));
  const antes = [partida({ "0803RX": logo("A", 9) })];
  comprobar("7d · copiar/personalizar: el encimado que nace se devuelve", encimadosQueNacen(antes, ps).length === 1);
}

console.log(fallas ? `\n${fallas} falla(s)` : "\nUna posición, un bordado: todo en orden.");
process.exit(fallas ? 1 : 0);
