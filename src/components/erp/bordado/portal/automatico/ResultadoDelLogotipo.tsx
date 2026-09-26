/* EL RESULTADO DEL LOGOTIPO · lo que queda a la vista cuando el sistema acabó.
 *
 * Tres imágenes grandes, en el orden en que pasaron: así llegó, así lo
 * dejamos, así se va a bordar. Abajo, qué hizo el sistema en una lista corta y
 * los datos que el cliente pregunta (medida, hilos, qué tan seguro está). No
 * hay nada que confirmar aquí: corregir es un enlace discreto, no un paso.
 *
 * PLACEHOLDER HONESTO. Si una imagen no existe, su lugar se queda vacío y dice
 * por qué; nunca una imagen de relleno. Lo que no se calculó se ve como
 * pendiente, y un catálogo de hilos de prueba se declara (`avisoHilos`). */

import { ArrowRight, Camera, Check, CircleAlert, Info, Minus } from "lucide-react";
import "./automatico.css";
import type { EtapaAutomatica, IdEtapaAutomatica } from "./tipos";

export type HiloDelResultado = { nombre: string; clave: string; hex: string };

export type PropsResultadoDelLogotipo = {
  /** La foto tal como llegó. */
  recibida: string;
  /** El logotipo final, sin fondo. `null` si la foto no alcanzó. */
  recortada: string | null;
  /** Vista simulada con puntada. */
  conPuntada: string | null;
  /** El SVG ofrecible (ya pasó la compuerta). */
  vectorUrl: string | null;
  etapas: EtapaAutomatica[];
  medidaCm?: { ancho: number; alto: number };
  hilos?: HiloDelResultado[];
  /** Si los hilos no salen del catálogo real, por qué. Se enseña junto a ellos. */
  avisoHilos?: string;
  confianza?: { porcentaje: number; veredicto: string };
  estado: "listo" | "sin-vector" | "volver-a-tomar";
  volverATomar?: string[];
  onCorregir?: () => void;
  onOtraFoto?: () => void;
  /** «Listo»: seguir con el pedido. Sin esta prop no hay botón; el resultado
   *  no pide confirmar nada, sólo deja seguir. */
  onSeguir?: () => void;
};

const QUE_HIZO: Record<IdEtapaAutomatica, string> = {
  "pre-analisis": "Revisó la foto",
  identificar: "Encontró el logotipo",
  recortar: "Lo recortó",
  "quitar-fondo": "Le quitó el fondo",
  centrar: "Lo centró",
  vectorizar: "Dibujó el contorno",
  bordar: "Preparó la vista bordada",
};

const VEREDICTO: Record<string, string> = {
  apta: "la foto sirve",
  "con-reservas": "la foto sirve con reservas",
  fiel: "fiel al original",
  revisar: "conviene revisarlo",
  descartado: "no se parece lo suficiente",
  "no-aplica": "ya venía en vector",
};

const cm = (n: number) =>
  n.toLocaleString("es-MX", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function ResultadoDelLogotipo(p: PropsResultadoDelLogotipo) {
  if (p.estado === "volver-a-tomar") {
    const lista = p.volverATomar?.length
      ? p.volverATomar
      : ["Toma la foto de frente, con buena luz y que el logotipo se vea completo."];
    return (
      <section className="br-resultado" data-testid="resultado-del-logotipo" data-estado={p.estado}>
        <div className="br-otra-foto">
          <h2 className="br-titulo">Necesitamos otra foto</h2>
          <p className="br-sub">
            Con esta no alcanzamos a sacar bien tu logotipo. Para la próxima:
          </p>
          <ul>
            {lista.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          {p.onOtraFoto && (
            <button type="button" className="br-otra" onClick={p.onOtraFoto}>
              <Camera aria-hidden="true" size={22} />
              Subir otra foto
            </button>
          )}
        </div>
      </section>
    );
  }

  const sinVector = p.estado === "sin-vector";
  const bordado = p.conPuntada ?? p.vectorUrl;
  const hechas = p.etapas.filter((e) => e.estado !== "pendiente");

  return (
    <section className="br-resultado" data-testid="resultado-del-logotipo" data-estado={p.estado}>
      <header>
        <h2 className="br-titulo">
          {sinVector ? "Tu logotipo ya está recortado" : "Tu logotipo quedó listo"}
        </h2>
        <p className="br-sub">
          {sinVector
            ? "Va sin fondo y centrado. El trazo final para la máquina lo hace Diseño."
            : "Lo recortamos, le quitamos el fondo y lo preparamos para bordar."}
        </p>
      </header>

      <div className="br-tres">
        <figure className="br-panel">
          <div className="br-marco">
            <img src={p.recibida} alt="La foto que subiste" />
          </div>
          <figcaption className="br-pie-panel">Así llegó</figcaption>
        </figure>
        <span className="br-flecha" aria-hidden="true">
          <ArrowRight size={28} />
        </span>
        <figure className="br-panel">
          {p.recortada ? (
            <div className="br-marco br-damero">
              <img src={p.recortada} alt="Tu logotipo sin fondo" />
            </div>
          ) : (
            <div className="br-marco br-vacio">No quedó un recorte que enseñar.</div>
          )}
          <figcaption className="br-pie-panel">
            Así lo dejamos
            <span className="br-nota-panel">sin fondo, centrado</span>
          </figcaption>
        </figure>
        <span className="br-flecha" aria-hidden="true">
          <ArrowRight size={28} />
        </span>
        <figure className="br-panel">
          {bordado ? (
            <div className="br-marco">
              <img
                src={bordado}
                alt={p.conPuntada ? "Así se verá bordado" : "El contorno que va a la máquina"}
              />
            </div>
          ) : (
            <div className="br-marco br-vacio">
              Diseño prepara esta vista cuando trace el logotipo.
            </div>
          )}
          <figcaption className="br-pie-panel">
            Así se va a bordar
            <span className="br-nota-panel">
              {p.conPuntada
                ? sinVector
                  ? "vista aproximada"
                  : "vista con puntada"
                : p.vectorUrl
                  ? "el contorno, sin puntada"
                  : "pendiente de Diseño"}
            </span>
          </figcaption>
        </figure>
      </div>

      {sinVector && (
        <p className="br-aviso" data-testid="aviso-sin-vector">
          <Info aria-hidden="true" size={20} />
          <span>
            No tienes que hacer nada más. Este logotipo se manda a Diseño marcado como{" "}
            <b>«sin vectorizar»</b> y allá le hacen el trazo a mano.
          </span>
        </p>
      )}

      <div className="br-abajo">
        <div className="br-caja">
          <h3 className="br-h3">Qué hizo el sistema</h3>
          <ul className="br-lista">
            {hechas.map((e) => (
              <li key={e.id}>
                <span
                  className={`br-marca ${
                    e.estado === "fallo"
                      ? "br-marca-fallo"
                      : e.estado === "hecha"
                        ? ""
                        : "br-marca-igual"
                  }`}
                  aria-hidden="true"
                >
                  {e.estado === "fallo" ? (
                    <CircleAlert size={13} />
                  ) : e.estado === "empieza" ? (
                    <Minus size={13} />
                  ) : (
                    <Check size={13} strokeWidth={3} />
                  )}
                </span>
                <span>
                  <b>
                    {QUE_HIZO[e.id]}
                    {e.estado === "sin-cambios" ? " (no hizo falta tocarlo)" : ""}
                    {e.estado === "fallo" ? " (no salió)" : ""}
                  </b>
                  {e.que ? ` · ${e.que}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="br-caja">
          <div className="br-grupo">
            <h3 className="br-h3">Medida</h3>
            <div className="br-chips">
              {p.medidaCm ? (
                <span className="br-chip" data-testid="chip-medida">
                  {cm(p.medidaCm.ancho)} × {cm(p.medidaCm.alto)} cm
                </span>
              ) : (
                <span className="br-chip br-chip-pendiente">Medida sin calcular</span>
              )}
              {p.confianza ? (
                <span className="br-chip" data-testid="chip-confianza">
                  {Math.round(p.confianza.porcentaje)} % de seguridad
                  <span className="br-nombre">
                    · {VEREDICTO[p.confianza.veredicto] ?? p.confianza.veredicto}
                  </span>
                </span>
              ) : (
                <span className="br-chip br-chip-pendiente">Seguridad sin medir</span>
              )}
            </div>
          </div>
          <div className="br-grupo">
            <h3 className="br-h3">Hilos</h3>
            <div className="br-chips">
              {p.hilos?.length ? (
                p.hilos.map((h) => (
                  <span key={`${h.clave}-${h.hex}`} className="br-chip" title={h.nombre}>
                    <span className="br-muestra" style={{ background: h.hex }} />
                    <span className="br-clave">{h.clave}</span>
                    <span className="br-nombre">{h.nombre}</span>
                  </span>
                ))
              ) : (
                <span className="br-chip br-chip-pendiente">Hilos sin asignar</span>
              )}
              {p.avisoHilos && (
                <span className="br-chip br-chip-prueba" data-testid="aviso-hilos">
                  {p.avisoHilos}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {p.onSeguir && (
        <button
          type="button"
          className="br-otra"
          data-testid="resultado-seguir"
          onClick={p.onSeguir}
        >
          <Check aria-hidden="true" size={22} strokeWidth={3} />
          Listo, seguir
        </button>
      )}
      {p.onCorregir && (
        <button
          type="button"
          className="br-corregir"
          data-testid="resultado-corregir"
          onClick={p.onCorregir}
        >
          Corregir algo
        </button>
      )}
    </section>
  );
}
