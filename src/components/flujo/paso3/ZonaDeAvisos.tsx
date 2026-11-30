import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Check, ChevronRight } from "lucide-react";
import {
  avisosDeLaPrenda,
  caracteristicasDeObstaculos,
  type AvisoDePrenda,
  type Caracteristica,
  type EscalaCmAVista,
} from "@/lib/avisos-prenda/motor";
import { armarCola, deAvisosDePrenda, type AvisoEnCola } from "@/lib/avisos-prenda/cola";
import { caracteristicasVigentes } from "@/lib/avisos-prenda/vigentes";
import { medidasDeLaVista } from "@/lib/calibracion-por-modelo";
import type { VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import { alarmaDeAvisoEnCola } from "@/lib/alarmas/adaptadores";
import { resaltarControl } from "@/lib/alarmas/ir";

/* LA ZONA ÚNICA DE AVISOS DEL ESTUDIO (v44 · P7, 30-nov-2026).
 *
 * Junta en UNA cola (`armarCola`: impide > costo > importante > informativo)
 * los avisos de la prenda —el motor `avisosDeLaPrenda` con lo publicado en el
 * panel (`caracteristicasVigentes`) más los obstáculos de la calibración por
 * foto (`caracteristicasDeObstaculos`, PROPUESTO)— y los que llegan por
 * adaptador (digitalización, medida máxima, costos de recodificación). Enseña
 * UN aviso a la vez, el más importante, con «N avisos más».
 *
 *  - Importante y REAL: «Ya se lo dije al cliente» guarda la confirmación
 *    (quién y cuándo) en el pedido; viaja a las observaciones y al PDF.
 *  - Impide y REAL: no deja colocar ahí (`onImpide`: el estudio apaga
 *    «Generar» para esa posición) y ofrece las alternativas.
 *  - PROPUESTO: aviso ligero «sin validar», sin bloqueo ni confirmación.
 * Recalcula 100 ms después del último cambio. La zona del detalle se resalta
 * sobre la prenda (polígono) en la vista que se ve. */

const AVISAR_OBSTACULOS_DE_LA_CALIBRACION = false;

export type PosicionParaAvisos = {
  clave: string;
  nombre: string;
  vista: VistaDeLaPrenda;
  /** Centro, 0–1 de la foto de la vista. */
  u: number;
  v: number;
  maxCm: number | null;
  logo: { anchoCm: number; altoCm: number };
  escala: EscalaCmAVista | null;
};

export const ESPERA_DE_AVISOS_MS = 100;
const A_LA_VISTA: ReadonlySet<string> = new Set(["digitalizacion", "recodificacion"]);

/** Lo publicado para este SKU (semilla + panel), cargado una vez por SKU. */
function useCaracteristicas(sku: string): readonly Caracteristica[] {
  const [r, setR] = useState<{ sku: string; c: readonly Caracteristica[] }>({ sku: "", c: [] });
  useEffect(() => {
    let vivo = true;
    void caracteristicasVigentes(sku)
      .then((v) => vivo && setR({ sku, c: v.caracteristicas }))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [sku]);
  return r.sku === sku ? r.c : [];
}

export function ZonaDeAvisos({
  partidaId = "",
  sku,
  modelo,
  talla,
  posiciones,
  otras,
  adaptados,
  confirmados,
  capa,
  vistaMostrada,
  onConfirmar,
  onAlternativa,
  onReducir,
  onImpide,
}: {
  /** La prenda del estudio: la alarma (v45) lleva a su control. */
  partidaId?: string;
  sku: string;
  modelo: string;
  talla: string | null;
  posiciones: readonly PosicionParaAvisos[];
  /** Las posiciones principales de la prenda (libres o no), para sugerir. */
  otras: readonly Omit<PosicionParaAvisos, "logo" | "escala">[];
  /** Lo que ya calculan otros módulos, por su adaptador de `cola.ts`. */
  adaptados: readonly AvisoEnCola[];
  confirmados: ReadonlySet<string>;
  /** La caja de coordenadas de la foto, para resaltar la zona. */
  capa: HTMLElement | null;
  vistaMostrada: string;
  onConfirmar: (a: AvisoEnCola) => void;
  onAlternativa: (deClave: string, aClave: string) => void;
  onReducir: (clave: string, medida: { anchoCm: number; altoCm: number }) => void;
  /** Las posiciones que un aviso REAL de «impide» no deja usar, con su texto. */
  onImpide: (impiden: readonly { clave: string; mensaje: string }[]) => void;
}) {
  const vigentes = useCaracteristicas(sku);
  const firma = JSON.stringify([
    sku,
    talla,
    posiciones,
    otras.length,
    vigentes.length,
    adaptados.map((a) => a.id),
  ]);
  const [cola, setCola] = useState<AvisoEnCola[]>([]);
  useEffect(() => {
    const t = window.setTimeout(() => {
      const prenda: AvisoDePrenda[] = [];
      for (const p of posiciones) {
        /* SIN LAS CAJAS DE OBSTÁCULOS (Diego, 30-nov noche: «no debería de mostrar
         * ese recuadro rojo… no es real»). Eran medidas a ojo de la calibración;
         * sólo avisan las características capturadas en el panel. */
        const obst = AVISAR_OBSTACULOS_DE_LA_CALIBRACION
          ? caracteristicasDeObstaculos(modelo, p.vista, medidasDeLaVista(sku, p.vista)?.obstaculos)
          : [];
        const r = avisosDeLaPrenda({
          sku,
          talla,
          posicion: {
            clave: p.clave,
            nombre: p.nombre,
            vista: p.vista,
            u: p.u,
            v: p.v,
            maxCm: p.maxCm,
          },
          logo: p.logo,
          escala: p.escala,
          caracteristicas: [...vigentes, ...obst],
          /* Las alternativas salen de TODAS las posiciones de la prenda. */
          otrasPosiciones: otras.filter(
            (o) => o.clave !== p.clave && !posiciones.some((x) => x.clave === o.clave),
          ),
        });
        prenda.push(...r.avisos);
      }
      setCola(armarCola(deAvisosDePrenda(prenda, modelo), adaptados));
    }, ESPERA_DE_AVISOS_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `firma` resume las entradas
  }, [firma]);

  /* Lo que impide (REAL) se avisa al estudio para apagar esa posición. */
  const impiden = useMemo(
    () =>
      cola
        /* Sólo los avisos del motor de la prenda traen `origen.posicion`; la
         * medida, la digitalización o la existencia traen otro `origen` (o
         * ninguno) y leerles `.posicion.clave` tumbaba el estudio entero. */
        .filter((a) => a.bloquea && a.fuente === "prenda")
        .map((a) => ({
          clave: (a.origen as AvisoDePrenda | undefined)?.posicion?.clave ?? "",
          mensaje: a.mensaje,
        }))
        .filter((x) => x.clave),
    [cola],
  );
  const firmaImpide = JSON.stringify(impiden);
  useEffect(() => onImpide(impiden), [firmaImpide]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Los de COSTO (digitalización, recodificación) ya están a la vista junto
   * al tamaño y nunca se pliegan (regla del estudio limpio): entran a la cola
   * para el orden, pero la tarjeta no los repite. */
  const pendientes = cola.filter((a) => !confirmados.has(a.id) && !A_LA_VISTA.has(a.fuente));
  const [i, setI] = useState(0);
  const a = pendientes.length ? pendientes[i % pendientes.length]! : null;
  if (!a) return null;
  const deP = a.fuente === "prenda" ? (a.origen as AvisoDePrenda) : null;
  const propuesto = deP ? !deP.validado : false;
  const zona = deP?.zona ?? null;
  const resaltar = zona && zona.vista === vistaMostrada && (zona.poligono || zona.logo);
  const alternativas = deP?.alternativas.posiciones.slice(0, 3) ?? [];
  const medida = deP?.alternativas.medidaMaxima ?? null;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const alarma = alarmaDeAvisoEnCola(a, partidaId);
  return (
    <section
      className="zona-avisos"
      data-testid="zona-de-avisos"
      data-severidad={a.severidad}
      data-fuente={a.fuente}
      data-propuesto={propuesto ? "si" : undefined}
      data-bloquea={a.bloquea ? "si" : undefined}
      role={a.bloquea ? "alert" : "status"}
    >
      <p className="zona-avisos__titulo">
        <AlertTriangle className="size-4" aria-hidden />
        <b>AVISO</b>
        {propuesto && <span className="zona-avisos__sello">sin validar</span>}
        {pendientes.length > 1 && (
          <button
            type="button"
            className="zona-avisos__mas press"
            data-testid="avisos-mas"
            onClick={() => setI((x) => x + 1)}
          >
            {pendientes.length - 1} aviso{pendientes.length > 2 ? "s" : ""} más
            <ChevronRight className="size-3.5" aria-hidden />
          </button>
        )}
      </p>
      <p className="zona-avisos__mensaje" data-testid="aviso-mensaje">
        {a.mensaje}
      </p>
      {/* v45 · EL TIP: qué hacer, y el toque que lleva al control que lo resuelve. */}
      {!propuesto && (
        <p className="zona-avisos__mensaje" data-testid="alarma-tip">
          {alarma.tip}{" "}
          <button
            type="button"
            className="alarma-tarjeta__ir press"
            data-testid="ir-a-arreglarlo"
            onClick={() => resaltarControl(alarma.destino)}
          >
            Ir a arreglarlo
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </p>
      )}
      {(alternativas.length > 0 || medida) && !propuesto && deP && (
        <div className="zona-avisos__alternativas" data-testid="aviso-alternativas">
          {alternativas.map((p) => (
            <button
              key={p.clave}
              type="button"
              className="press"
              data-testid="aviso-alternativa-posicion"
              data-clave={p.clave}
              onClick={() => onAlternativa(deP.posicion.clave, p.clave)}
            >
              Mover a {p.nombre}
            </button>
          ))}
          {medida && (
            <button
              type="button"
              className="press"
              data-testid="aviso-reducir-medida"
              onClick={() => onReducir(deP.posicion.clave, medida)}
            >
              Reducir a {r1(medida.anchoCm)} × {r1(medida.altoCm)} cm
            </button>
          )}
        </div>
      )}
      {a.requiereConfirmacion && !a.bloquea && !propuesto && (
        <button
          type="button"
          className="zona-avisos__confirmar press"
          data-testid="aviso-ya-se-lo-dije"
          onClick={() => onConfirmar(a)}
        >
          <Check className="size-4" aria-hidden /> Ya se lo dije al cliente
        </button>
      )}
      {resaltar &&
        capa &&
        createPortal(
          <svg
            className="zona-avisos__resalte"
            data-testid="aviso-zona-resaltada"
            viewBox="0 0 1 1"
            preserveAspectRatio="none"
            aria-hidden
          >
            {zona.poligono && (
              <polygon
                className="zona-avisos__poligono"
                points={zona.poligono.map(([x, y]) => `${x},${y}`).join(" ")}
              />
            )}
            {zona.logo && (
              <polygon
                className="zona-avisos__logo"
                points={zona.logo.map(([x, y]) => `${x},${y}`).join(" ")}
              />
            )}
          </svg>,
          capa,
        )}
    </section>
  );
}
