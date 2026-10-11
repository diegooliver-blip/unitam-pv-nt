import { useMemo, useState } from "react";
import {
  agregarHilo,
  areasHuerfanas,
  asignarHilo,
  hilosParaElNt,
  mapaVacio,
  quitarHilo,
  type Confianza,
  type MapaDeHilos,
} from "@/lib/hilos-mapa";
import * as catalogo from "@/lib/catalogo-hilos";
import { CATALOGO_PARA_BUSCAR, type HiloDelCatalogo } from "@/lib/catalogo-hilos";
import {
  MAX_HILOS_ERP,
  puedeAgregarHilo,
  validarPaleta,
  type ContextoDeHilos,
} from "@/lib/erp/reglas-hilos";
import { Gotero, type Toque } from "./Gotero";
import { BuscadorDeHilos, Miniatura } from "./BuscadorDeHilos";
import "../automatico/automatico.css";
import "../automatico/eleccion.css";
import "./hilos.css";
import { EstadoVacio } from "@/components/estados/EstadoVacio";

/* LA SECCIÓN DE HILOS (Diego, 2026-10-07).
 *
 * Llega DESPUÉS de elegir la imagen. El sistema ya leyó los hilos
 * (`leerHilosDelLogotipo` → `inicial`) y los proyecta como PROPUESTA: nada se
 * da por bueno por haber sido calculado. La persona activa un hilo y toca la
 * zona de la imagen donde va; puede quitar, agregar desde el catálogo o
 * reasignar. Las reglas del ERP (`reglas-hilos.ts`) se evalúan en vivo y
 * «Continuar» no avanza con un bloqueo. */

type Props = {
  srcVista: string;
  srcLimpio: string;
  inicial: MapaDeHilos | null;
  contexto: ContextoDeHilos;
  onMapa(m: MapaDeHilos): void;
  onContinuar(): void;
  onVolver(): void;
  /** Texto del botón de avanzar. En el paso 3 dice adónde lleva («Siguiente:
   *  tamaño en la prenda», Diego 2026-10-07): es el único botón de avanzar. */
  etiquetaContinuar?: string;
};

/* Color estimado por nombre (Diego, 2026-10-07): se pinta como cualquier otro
 * y la pantalla lo dice en una línea discreta. Se lee opcional mientras el
 * campo llega al catálogo. */
const AVISO_ESTIMADO: string =
  (catalogo as { AVISO_COLOR_ESTIMADO?: string }).AVISO_COLOR_ESTIMADO ??
  "Algunos colores pueden variar un poco: se confirman en el NT.";
const esEstimado = (h: HiloDelCatalogo | undefined): boolean =>
  (h as { colorEstimado?: boolean } | undefined)?.colorEstimado === true;

const POR_CLAVE = new Map(CATALOGO_PARA_BUSCAR.map((h) => [h.clave, h]));

const CONFIANZA: Record<Confianza, string> = {
  alta: "Seguro",
  media: "Revisar",
  baja: "Dudoso",
};

type HiloActivo = { clave: string; nombre: string; rgb: string };

export function SeccionDeHilos({
  srcVista,
  srcLimpio,
  inicial,
  contexto,
  onMapa,
  onContinuar,
  onVolver,
  etiquetaContinuar = "Continuar",
}: Props) {
  const [mapa, setMapa] = useState<MapaDeHilos>(() => inicial ?? mapaVacio());
  const [activo, setActivo] = useState<HiloActivo | null>(null);
  const [anuncio, setAnuncio] = useState("");
  const [recien, setRecien] = useState<string | null>(null);
  const [motivo, setMotivo] = useState<string | null>(null);

  const cambiar = (m: MapaDeHilos) => {
    setMapa(m);
    onMapa(m);
  };

  const hilos = useMemo(() => hilosParaElNt(mapa), [mapa]);
  const claves = useMemo(() => hilos.map((h) => h.clave), [hilos]);
  const enElMapa = useMemo(() => new Set(claves), [claves]);
  const reglas = useMemo(() => validarPaleta(mapa, contexto), [mapa, contexto]);
  const huerfanas = areasHuerfanas(mapa).filter((a) => a.poblacion > 0);

  /** null si se puede; si no, el motivo con su cita corta. */
  const motivoDe = (h: HiloDelCatalogo): string | null => {
    if (enElMapa.has(h.clave)) return null;
    const d = puedeAgregarHilo(claves, h, contexto);
    return d.ok ? null : `${d.motivo} (${d.cita})`;
  };

  const anunciar = (t: string) => setAnuncio(t);

  const agregar = (h: HiloDelCatalogo) => {
    const m = motivoDe(h);
    if (m) {
      setMotivo(m);
      anunciar(`No se puede agregar ${h.clave}: ${m}`);
      return;
    }
    const d = puedeAgregarHilo(claves, h, contexto);
    setMotivo(null);
    cambiar(agregarHilo(mapa, h));
    setActivo({ clave: h.clave, nombre: h.nombre, rgb: h.rgb });
    setRecien(h.clave);
    anunciar(
      `${h.clave} ${h.nombre} agregado y activo: toca la imagen para ponerlo.` +
        (d.ok && d.avisos.length ? ` Ojo: ${d.avisos.join(" ")}` : ""),
    );
  };

  const elegir = (h: HiloActivo) => {
    setActivo(h);
    setMotivo(null);
    anunciar(`Hilo activo: ${h.clave} ${h.nombre}. Toca la zona donde va.`);
  };

  const quitar = (clave: string) => {
    cambiar(quitarHilo(mapa, clave));
    if (activo?.clave === clave) setActivo(null);
    anunciar(`${clave} quitado. Sus zonas quedan sin hilo.`);
  };

  const tocar = ({ area }: Toque) => {
    if (!area) {
      anunciar("Eso es el fondo: no lleva hilo.");
      return;
    }
    if (!activo) {
      anunciar("Primero elige un hilo de la lista o del catálogo.");
      return;
    }
    if (!enElMapa.has(activo.clave)) {
      const h = POR_CLAVE.get(activo.clave);
      const m = h ? motivoDe(h) : null;
      if (m) {
        setMotivo(m);
        anunciar(`No se puede usar ${activo.clave}: ${m}`);
        return;
      }
    }
    cambiar(asignarHilo(mapa, area.id, activo));
    setRecien(activo.clave);
    anunciar(`Zona puesta con ${activo.clave} ${activo.nombre}.`);
  };

  const zonasDe = (clave: string) =>
    mapa.areas.filter((a) => a.hiloClave === clave && a.poblacion > 0);

  const bloqueada = reglas.bloqueos.length > 0;

  return (
    <section className="hl-seccion" aria-labelledby="hl-titulo" data-testid="seccion-hilos">
      <header className="hl-cabeza">
        <div>
          <h2 id="hl-titulo" className="hl-h2">
            Los hilos
          </h2>
          <p className="hl-nota">
            Elige un hilo y toca la parte del logotipo donde va. Lo que propuso el sistema está
            abajo; nada queda puesto hasta que continúes.
          </p>
        </div>
        <span
          className="hl-contador tabular-nums"
          data-lleno={claves.length >= MAX_HILOS_ERP ? "si" : "no"}
          data-testid="hilos-contador"
          aria-label={`${claves.length} de ${MAX_HILOS_ERP} hilos`}
        >
          {claves.length}/{MAX_HILOS_ERP}
        </span>
      </header>

      {mapa.catalogoDemo && (
        <p className="hl-aviso" data-testid="hilos-aviso-demo">
          Las claves propuestas salen de un catálogo de prueba: confírmalas en la carta IRIS.
        </p>
      )}

      <div className="hl-cuerpo">
        <div className="hl-izq">
          <Gotero
            srcVista={srcVista}
            srcLimpio={srcLimpio}
            mapa={mapa}
            activo={activo}
            onTocar={tocar}
          />
          <p className="hl-activo" data-testid="hilos-activo">
            {activo ? (
              <>
                <Miniatura rgb={activo.rgb} />
                Pintando con <b className="tabular-nums">{activo.clave}</b> {activo.nombre}
              </>
            ) : (
              "Ningún hilo activo: elige uno para empezar."
            )}
          </p>
        </div>

        <div className="hl-der">
          <section aria-labelledby="hl-ident" className="hl-panel">
            <h3 id="hl-ident" className="hl-h3">
              Hilos identificados
            </h3>
            {hilos.length === 0 ? (
              <EstadoVacio
                compacto
                titulo="El sistema no identificó hilos. Agrégalos desde el catálogo."
              />
            ) : (
              <ul className="hl-lista" role="listbox" aria-label="Hilos del logotipo">
                {hilos.map((h) => {
                  const zonas = zonasDe(h.clave);
                  const conf = zonas.find((a) => a.origen === "sugerido")?.confianza ?? null;
                  const cat = POR_CLAVE.get(h.clave);
                  const esActivo = activo?.clave === h.clave;
                  return (
                    <li
                      key={`${h.clave}-${recien === h.clave ? "n" : "v"}`}
                      role="option"
                      aria-selected={esActivo}
                      className="hl-chip"
                      data-activo={esActivo ? "si" : "no"}
                      data-testid={`hilo-${h.clave}`}
                    >
                      <button
                        type="button"
                        className="hl-chip__usar"
                        onClick={() => elegir({ clave: h.clave, nombre: h.nombre, rgb: h.rgb })}
                        aria-label={`Activar ${h.clave} ${h.nombre} para ponerlo en la imagen`}
                      >
                        <Miniatura rgb={h.rgb} grande />
                        <span className="hl-chip__txt">
                          <span className="hl-chip__clave tabular-nums">{h.clave}</span>
                          <span className="hl-chip__nombre">{cat?.erp?.nombre ?? h.nombre}</span>
                          <span className="hl-chip__meta tabular-nums">
                            {zonas.length === 0
                              ? "Sin zona"
                              : `${zonas.length} ${zonas.length === 1 ? "zona" : "zonas"}`}
                            {conf && <> · {CONFIANZA[conf]}</>}
                            {zonas.some((a) => a.origen === "manual") && <> · a mano</>}
                            {h.cveColor == null && <> · sin clave del ERP</>}
                          </span>
                          {cat?.rgbSospechoso && (
                            <span className="hl-sello">Color por confirmar</span>
                          )}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="hl-chip__quitar"
                        onClick={() => quitar(h.clave)}
                        aria-label={`Quitar ${h.clave}`}
                        data-testid={`quitar-${h.clave}`}
                      >
                        ×
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {huerfanas.length > 0 && (
              <p className="hl-aviso" data-testid="hilos-huerfanas">
                <span className="tabular-nums">{huerfanas.length}</span>{" "}
                {huerfanas.length === 1 ? "zona sin hilo" : "zonas sin hilo"}:{" "}
                {huerfanas.map((a) => (
                  <span
                    key={a.id}
                    className="hl-punto"
                    /* El color leído del arte es dato: se pinta tal cual. */
                    style={{ background: `rgb(${a.color.r}, ${a.color.g}, ${a.color.b})` }}
                  />
                ))}
              </p>
            )}
          </section>

          <BuscadorDeHilos
            activo={activo?.clave ?? null}
            enElMapa={enElMapa}
            onElegir={(h) => elegir({ clave: h.clave, nombre: h.nombre, rgb: h.rgb })}
            onAgregar={agregar}
            motivoDe={motivoDe}
          />

          {(reglas.bloqueos.length > 0 || reglas.avisos.length > 0 || motivo) && (
            <ul className="hl-reglas" data-testid="hilos-reglas">
              {motivo && <li className="hl-regla hl-regla--bloqueo">{motivo}</li>}
              {reglas.bloqueos.map((b) => (
                <li key={b.id} className="hl-regla hl-regla--bloqueo">
                  {b.que} <span className="hl-cita">{b.cita}</span>
                </li>
              ))}
              {reglas.avisos.map((a) => (
                <li key={a.id} className="hl-regla hl-regla--aviso">
                  {a.que}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <p className="hl-sr" aria-live="polite" data-testid="hilos-anuncio">
        {anuncio}
      </p>

      {hilos.some((h) => esEstimado(POR_CLAVE.get(h.clave))) && (
        <p className="hl-nota" data-testid="hilos-aviso-estimado">
          {AVISO_ESTIMADO}
        </p>
      )}

      <footer className="hl-pie">
        <button type="button" className="hl-boton" onClick={onVolver} data-testid="hilos-volver">
          Volver
        </button>
        <div className="hl-pie__der">
          {bloqueada && (
            <span className="hl-motivo" data-testid="hilos-por-que-no">
              {reglas.bloqueos[0]!.que}
            </span>
          )}
          <button
            type="button"
            className="hl-boton hl-boton--primario"
            disabled={bloqueada}
            onClick={onContinuar}
            data-testid="hilos-continuar"
          >
            {etiquetaContinuar}
          </button>
        </div>
      </footer>
    </section>
  );
}
