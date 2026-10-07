/* DEL PIPELINE A LA PANTALLA DEL CAMINO AUTOMÁTICO · la traducción, una vez.
 *
 * `prepararLogotipo` avisa cada etapa con `onEtapa` y al final entrega el
 * `LogotipoPreparado`; la estación y el resultado reciben tipos de
 * presentación (`tipos.ts`). Esta traducción la necesitan todas las pantallas
 * donde el cliente sube su foto —el paso 3 del pedido, /logotipo, la foto que
 * llega por QR—, y si cada una la escribiera por su cuenta dirían cosas
 * distintas del mismo logotipo.
 *
 * NO INVENTA NADA. Lo que el pipeline no midió se queda fuera (la pantalla lo
 * enseña pendiente) y los hilos de un catálogo de prueba llevan su aviso. */

import type { AvisoDeEtapa, LogotipoPreparado } from "@/lib/vector/preparar-logotipo";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import type { HiloDelResultado, PropsResultadoDelLogotipo } from "./ResultadoDelLogotipo";
import { ORDEN_DE_ETAPAS, type EtapaAutomatica } from "./tipos";
import { corridaDelLogotipo } from "../asi-lo-hice";

/** Las siete etapas antes de que llegue nada: la primera ya empezó. */
export const etapasIniciales = (): EtapaAutomatica[] =>
  ORDEN_DE_ETAPAS.map((id, i) => ({ id, estado: i === 0 ? "empieza" : "pendiente", que: "" }));

/** Un aviso reemplaza su etapa por id. Si trae imagen o caja se quedan; si
 *  no, se conserva lo que la etapa ya tenía (un «hecha» sin imagen no borra
 *  la del aviso anterior). */
export function conAviso(etapas: EtapaAutomatica[], a: AvisoDeEtapa): EtapaAutomatica[] {
  return etapas.map((e) =>
    e.id !== a.id
      ? e
      : {
          ...e,
          estado: a.estado,
          que: a.que,
          ...(a.imagen ? { imagen: a.imagen } : {}),
          ...(a.caja ? { caja: a.caja } : {}),
          ...(a.desde ? { desde: a.desde } : {}),
        },
  );
}

/** Al terminar (o al tronar) el pipeline, lo que siga «empezando» no va a
 *  llegar: se cierra en falla para que la estación no se quede esperando. */
export const cerrarPendientes = (etapas: EtapaAutomatica[]): EtapaAutomatica[] =>
  etapas.map((e) => (e.estado === "empieza" ? { ...e, estado: "fallo" } : e));

const hex2 = (n: number) => Math.round(n).toString(16).padStart(2, "0");

/** Los hilos del mapa, como chips. Un área sin hilo sale con su color leído y
 *  «Sin clave»: el hueco se ve, no se rellena. */
export function hilosDelMapa(m: MapaDeHilos | null): {
  hilos?: HiloDelResultado[];
  avisoHilos?: string;
} {
  if (!m || m.areas.length === 0) return {};
  const hilos = m.areas.map((a) => {
    const leido = `#${hex2(a.color.r)}${hex2(a.color.g)}${hex2(a.color.b)}`.toUpperCase();
    return {
      nombre: a.hiloNombre ?? `Color leído ${leido}`,
      clave: a.hiloClave ?? "Sin clave",
      hex: a.hiloRgb ?? leido,
    };
  });
  return m.catalogoDemo
    ? { hilos, avisoHilos: "Hilos de un catálogo de prueba: verifícalos en la carta IRIS" }
    : { hilos };
}

/** POR QUÉ HAY QUE TOMAR OTRA FOTO, no sólo cómo tomarla. Los problemas que
 *  frenan la foto (severidad «alto») ya están en palabras de mostrador
 *  (`DEL_PROBLEMA` de `pre-analisis.ts`), y la compuerta «¿hay logo?»
 *  reescribe el suyo con el motivo real («No encontré un logotipo en esta
 *  foto: …», `compuertaHayLogo`). Antes la pantalla sólo enseñaba el consejo
 *  (`volverATomar`) y el motivo se quedaba en la bitácora: C20 de
 *  `conocimiento/logotipo/10-logica-de-tratamiento-de-fotos.md` pide lo
 *  contrario. Si el pre-análisis pasó y lo que faltó vino después (sin tinta
 *  al quitar el fondo), se dice ese motivo. Vacío si la foto sí alcanzó. */
export function porQueNoAlcanzo(logotipo: LogotipoPreparado): string[] {
  if (logotipo.estado !== "volver-a-tomar") return [];
  const altos = logotipo.preAnalisis.problemas
    .filter((x) => x.severidad === "alto")
    .map((x) => x.que);
  const lista = altos.length ? altos : logotipo.motivoSinVector ? [logotipo.motivoSinVector] : [];
  return [...new Set(lista)];
}

/** Todo lo que `ResultadoDelLogotipo` enseña, salvo los manejadores. */
export function resultadoDesdeElPipeline(
  logotipo: LogotipoPreparado,
  etapas: EtapaAutomatica[],
  extra: { medidaCm?: { ancho: number; alto: number } | null; mapa?: MapaDeHilos | null } = {},
): Omit<PropsResultadoDelLogotipo, "onCorregir" | "onOtraFoto"> {
  const medida =
    extra.medidaCm ??
    (logotipo.anchoMm && logotipo.altoMm
      ? { ancho: logotipo.anchoMm / 10, alto: logotipo.altoMm / 10 }
      : null);
  const pa = logotipo.preAnalisis;
  return {
    recibida: logotipo.imagenes.original,
    recortada: logotipo.imagenes.final,
    /* El resultado es el recorte CON fondo: quitarlo puede comerse blancos. */
    recorte: logotipo.imagenes.recorte,
    conPuntada: logotipo.imagenes.conPuntada,
    vectorUrl: logotipo.imagenes.vector,
    /* El borrador vectorial sólo se enseña si la compuerta dijo «fiel». */
    veredictoDelVector: logotipo.fidelidad?.veredicto ?? null,
    etapas,
    ...(medida ? { medidaCm: medida } : {}),
    /* Los hilos no se pintan en el resultado: viven en SeccionDeHilos.
     * `hilosDelMapa` sigue exportada para quien la use. */
    confianza: { porcentaje: pa.confianza * 100, veredicto: pa.veredicto },
    estado:
      logotipo.estado === "volver-a-tomar"
        ? "volver-a-tomar"
        : logotipo.vectorOfrecible
          ? "listo"
          : "sin-vector",
    volverATomar: logotipo.volverATomar,
    porQue: porQueNoAlcanzo(logotipo),
    /* «Así lo hice»: la corrida real, paso por paso. */
    ...(logotipo.estado !== "volver-a-tomar"
      ? { corrida: corridaDelLogotipo(logotipo, etapas) }
      : {}),
  };
}

/** Cuando el pipeline truena (un HEIC, un PDF, un archivo roto) no hay
 *  logotipo: se pide otra foto y se dice por qué. */
export function resultadoDeUnFallo(
  foto: string,
  etapas: EtapaAutomatica[],
  motivo: string,
): Omit<PropsResultadoDelLogotipo, "onCorregir" | "onOtraFoto"> {
  return {
    recibida: foto,
    recortada: null,
    conPuntada: null,
    vectorUrl: null,
    etapas,
    estado: "volver-a-tomar",
    volverATomar: [motivo],
  };
}
