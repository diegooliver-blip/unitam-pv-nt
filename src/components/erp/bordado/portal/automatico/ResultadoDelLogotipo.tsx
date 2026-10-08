/* EL RESULTADO DEL LOGOTIPO · lo que queda a la vista cuando el sistema acabó.
 *
 * Tres imágenes grandes, en el orden en que pasaron: así llegó, así lo
 * dejamos, así se va a bordar. De las dos últimas el cliente ELIGE con cuál
 * sigue (un circulito en la esquina; la elegida es la que viaja al NT). Abajo,
 * qué hizo el sistema —CERRADO por omisión desde el 2026-10-07 (Diego), con la
 * tira del proceso en miniaturas (`ProcesoDelLogotipo`)— y
 * los datos que el cliente pregunta (medida, hilos, qué tan seguro está). No
 * hay nada que confirmar aquí: corregir es un enlace discreto, no un paso.
 *
 * PLACEHOLDER HONESTO. Si una imagen no existe, su lugar se queda vacío y dice
 * por qué; nunca una imagen de relleno. Lo que no se calculó se ve como
 * pendiente, y un catálogo de hilos de prueba se declara (`avisoHilos`). */

import { useState, type KeyboardEvent } from "react";
import { ArrowRight, Camera, Check, CircleAlert, Info, Minus, ZoomIn } from "lucide-react";
import { ZoomExtremo } from "../ZoomExtremo";
import "./automatico.css";
import "../logotipo-tela.css";
import "./eleccion.css";
import { ETIQUETA_RECONSTRUIDO } from "@/lib/vector/reconstruir-logotipo";
import type { EtapaAutomatica, IdEtapaAutomatica } from "./tipos";
import { AsiLoHice } from "../AsiLoHice";
import type { PasoDeLaCorrida } from "../asi-lo-hice";
import { ProcesoDelLogotipo, type OrigenDeLaFoto } from "./ProcesoDelLogotipo";
import type { HdEnPantalla } from "@/lib/logo-hd";
import { TEXTO_DEL_AVISO, type AvisoDelRecuadro } from "@/lib/recorte-manual";
import { ETIQUETA_REVISAR } from "@/server/logotipos/hd-contrato";

/** Cuál de las dos imágenes viaja al NT: «Así lo dejamos» (el arte limpio)
 *  o «Así se va a bordar» (la vista con puntada). Ninguna es vector. */
export type ImagenParaElNT = "dejamos" | "bordar";

export type HiloDelResultado = { nombre: string; clave: string; hex: string };

export type PropsResultadoDelLogotipo = {
  /** La foto tal como llegó. */
  recibida: string;
  /** El logotipo con el fondo quitado. `null` si la foto no alcanzó. Es
   *  APOYO, no el resultado: quitar el fondo puede comerse blancos internos
   *  (Burger King pierde el contorno blanco de las letras). */
  recortada: string | null;
  /** EL RESULTADO: el recorte rectificado CON su fondo, a la resolución del
   *  original. Sin él (llamadores viejos) se cae al de fondo quitado. */
  recorte?: string | null;
  /** Vista simulada con puntada. */
  conPuntada: string | null;
  /** El SVG, SÓLO si la compuerta dijo «fiel». Nunca es el resultado: se
   *  enseña aparte, plegado, como «Borrador vectorial (opcional)». */
  vectorUrl: string | null;
  /** El veredicto de la compuerta de fidelidad sobre ESE vector. El borrador
   *  sólo se enseña con «fiel»; «revisar», «descartado» o sin dato, no. */
  veredictoDelVector?: string | null;
  etapas: EtapaAutomatica[];
  medidaCm?: { ancho: number; alto: number };
  /** Sin `medidaCm`: POR QUÉ no hay medida (p. ej. la talla no tiene medida
   *  capturada en el ERP para esa posición). Se enseña en vez de un «sin
   *  calcular» mudo. */
  motivoSinMedida?: string;
  hilos?: HiloDelResultado[];
  /** Si los hilos no salen del catálogo real, por qué. Se enseña junto a ellos. */
  avisoHilos?: string;
  confianza?: { porcentaje: number; veredicto: string };
  estado: "listo" | "sin-vector" | "volver-a-tomar";
  volverATomar?: string[];
  /** POR QUÉ no alcanzó la foto, en palabras de mostrador (`porQueNoAlcanzo`).
   *  Va antes del consejo: «toma otra» sin decir por qué no se puede creer. */
  porQue?: string[];
  onCorregir?: () => void;
  onOtraFoto?: () => void;
  /** Quitar este arte para subir otro (también cuando salió bien). */
  onQuitar?: () => void;
  /** «Volver a marcar»: reabre «Marca tu logotipo» con la caja guardada. */
  onVolverAMarcar?: () => void;
  /** El recuadro marcado contra la caja que encontró el pipeline
   *  (`avisoDelRecuadro`): discreto, no bloquea. */
  avisoDelRecuadro?: AvisoDelRecuadro | null;
  /** «Listo»: seguir con el pedido. Sin esta prop no hay botón; el resultado
   *  no pide confirmar nada, sólo deja seguir. */
  onSeguir?: () => void;
  /** LA FOTO NO ALCANZÓ Y UN MODELO RECONSTRUYÓ EL LOGOTIPO: antes de todo lo
   *  demás, la foto contra la reconstrucción, y el cliente decide. Mientras
   *  esté, la pantalla es SÓLO esa pregunta: nada se usa sin «Usar este». */
  reconstruccion?: {
    original: string;
    reconstruida: string;
    onUsar: () => void;
    onOtraFoto: () => void;
  };
  /** En «Necesitamos otra foto»: se intentó reconstruir y no salió igual. */
  notaReconstruccion?: string;
  /** El arte que se enseña lo reconstruyó un modelo (ya aceptado): se dice. */
  reconstruidoPorIA?: boolean;
  /** «Así lo hice»: la corrida real de esta foto, paso por paso. */
  corrida?: PasoDeLaCorrida[];
  /** De dónde llegó la foto: el celular por QR o un archivo de la tablet. */
  origen?: OrigenDeLaFoto | null;
  /** La clave de tamaño del ERP (LG001A/C/B…) si ya se resolvió. */
  claveTamano?: string | null;
  /** El PNG exacto que viaja al alta del NT (arte del pedido); sin él, el sin fondo. */
  alNt?: string | null;
  /** «Qué hizo el sistema» va CERRADO por omisión (Diego, 2026-10-07; antes,
   *  desde el 2026-10-05, abría desplegado). */
  abierto?: boolean;
  /** LA IMAGEN QUE VIAJA AL NT, elegida aquí. Sin `onElegirImagen` no hay
   *  circulitos: el llamador todavía no lleva la elección hasta el envío, y
   *  un selector que no manda nada mentiría. */
  imagenElegida?: ImagenParaElNT;
  onElegirImagen?: (e: ImagenParaElNT) => void;
  /** LA VÍA HD (Diego, 2026-10-07, `src/lib/logo-hd.ts`): si pasó la
   *  compuerta, su PNG ES «Así lo dejamos»; si no, se ofrece aparte. */
  hd?: HdEnPantalla | null;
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
  /* La lupa no es un paso: se abre y se cierra sin tocar el pedido. */
  const [deCerca, setDeCerca] = useState(false);
  if (p.reconstruccion) {
    const r = p.reconstruccion;
    return (
      <section
        className="br-resultado"
        data-testid="comparacion-reconstruida"
        data-estado="reconstruido-por-confirmar"
      >
        <header>
          <h2 className="br-titulo">¿Es tu logotipo?</h2>
          <p className="br-sub">
            Tu foto no alcanzó para sacarlo bien, así que lo reconstruimos a partir de ella. Míralo
            con calma: sólo se usa si tú dices que sí.
          </p>
        </header>
        <div className="br-dos">
          <figure className="br-panel">
            <div className="br-marco">
              <img src={r.original} alt="La foto que subiste" />
            </div>
            <figcaption className="br-pie-panel">Tu foto</figcaption>
          </figure>
          <span className="br-flecha" aria-hidden="true">
            <ArrowRight size={28} />
          </span>
          <figure className="br-panel">
            <div className="br-marco br-damero">
              <img src={r.reconstruida} alt="El logotipo reconstruido a partir de tu foto" />
            </div>
            <figcaption className="br-pie-panel">
              Reconstruido
              <span className="br-nota-panel">a partir de tu foto</span>
            </figcaption>
          </figure>
        </div>
        <p className="br-aviso br-aviso-ia" data-testid="etiqueta-reconstruido">
          <Aguja />
          <span>
            <b>{ETIQUETA_RECONSTRUIDO}</b>. Fíjate en las letras, los colores y la forma. Si algo no
            es igual, toma otra foto.
          </span>
        </p>
        <div className="br-botones">
          <button
            type="button"
            className="br-otra"
            data-testid="reconstruccion-usar"
            onClick={r.onUsar}
          >
            <Check aria-hidden="true" size={22} strokeWidth={3} />
            Usar este
          </button>
          <button
            type="button"
            className="br-otra br-otra-secundaria"
            data-testid="reconstruccion-otra-foto"
            onClick={r.onOtraFoto}
          >
            <Camera aria-hidden="true" size={22} />
            Tomar otra foto
          </button>
        </div>
      </section>
    );
  }

  if (p.estado === "volver-a-tomar") {
    const lista = p.volverATomar?.length
      ? p.volverATomar
      : ["Toma la foto de frente, con buena luz y que el logotipo se vea completo."];
    return (
      <section className="br-resultado" data-testid="resultado-del-logotipo" data-estado={p.estado}>
        <div className="br-otra-foto">
          <h2 className="br-titulo">Necesitamos otra foto</h2>
          {p.notaReconstruccion && (
            <p className="br-sub" data-testid="nota-reconstruccion">
              {p.notaReconstruccion}
            </p>
          )}
          {p.porQue && p.porQue.length > 0 ? (
            <div data-testid="por-que-otra-foto">
              {p.porQue.map((x) => (
                <p key={x} className="br-sub">
                  <b>{x}</b>
                </p>
              ))}
            </div>
          ) : (
            <p className="br-sub">Con esta no alcanzamos a sacar bien tu logotipo.</p>
          )}
          <p className="br-sub">Para la próxima:</p>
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
          {p.onVolverAMarcar && (
            <button
              type="button"
              className="br-otra br-otra-secundaria"
              data-testid="resultado-volver-a-marcar"
              onClick={p.onVolverAMarcar}
            >
              Volver a marcar el logotipo
            </button>
          )}
        </div>
      </section>
    );
  }

  const sinVector = p.estado === "sin-vector";
  /* EL PRODUCTO ES EL ARTE LIMPIO EN RASTER, no el vector: el trazo
   * automático de una foto sale con escalones y letras rotas (Burger King:
   * 1 069 nodos, fidelidad 0.867 «revisar») y Diseño lo traza mejor en Wilcom.
   * Sobre la tela va la puntada (que sale del recorte) o el recorte mismo. */
  const hdElegida = p.hd?.aceptada && p.hd.png ? p.hd.png : null;
  const arte = hdElegida ?? p.recorte ?? p.recortada;
  const bordado = p.conPuntada ?? arte;
  const borrador = p.veredictoDelVector === "fiel" ? p.vectorUrl : null;
  const hechas = p.etapas.filter((e) => e.estado !== "pendiente");
  /* LA ELECCIÓN. «Así se va a bordar» sólo se puede elegir si de verdad hay
   * vista con puntada: sin ella el panel enseña el mismo arte, y elegirlo no
   * cambiaría nada de lo que viaja. */
  const elegible = p.onElegirImagen != null && arte != null;
  const motivoSinBordar = p.conPuntada
    ? null
    : "No se pudo dibujar la puntada: se manda «Así lo dejamos».";
  const elegida: ImagenParaElNT =
    p.imagenElegida === "bordar" && !motivoSinBordar ? "bordar" : "dejamos";
  const elegir = (e: ImagenParaElNT) => {
    if (e === "bordar" && motivoSinBordar) return;
    if (e !== elegida) p.onElegirImagen?.(e);
  };
  /* Teclado de radio: las flechas pasan a la otra opción y la eligen. */
  const conTeclas = (e: KeyboardEvent, esta: ImagenParaElNT) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      elegir(esta);
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const otra: ImagenParaElNT = esta === "dejamos" ? "bordar" : "dejamos";
    if (otra === "bordar" && motivoSinBordar) return;
    elegir(otra);
    const grupo = (e.currentTarget as HTMLElement).closest("[role=radiogroup]");
    grupo?.querySelector<HTMLElement>(`[data-imagen="${otra}"]`)?.focus();
  };
  const comoRadio = (esta: ImagenParaElNT) => {
    if (!elegible) return {};
    const deshabilitada = esta === "bordar" && motivoSinBordar != null;
    const marcada = elegida === esta;
    return {
      role: "radio",
      "aria-checked": marcada,
      "aria-disabled": deshabilitada || undefined,
      tabIndex: marcada ? 0 : -1,
      "data-imagen": esta,
      "data-elegida": marcada ? "si" : "no",
      "data-testid": `elegir-imagen-${esta}`,
      className: `br-panel el-opcion${marcada ? " el-opcion--elegida" : " el-opcion--otra"}${
        deshabilitada ? " el-opcion--deshabilitada" : ""
      }`,
      onClick: () => elegir(esta),
      onKeyDown: (e: KeyboardEvent) => conTeclas(e, esta),
    } as const;
  };
  const circulito = elegible ? (
    <span className="el-circulo" aria-hidden="true">
      <Check className="el-circulo__check" size={20} strokeWidth={3.5} />
    </span>
  ) : null;

  return (
    <section className="br-resultado" data-testid="resultado-del-logotipo" data-estado={p.estado}>
      <header>
        <h2 className="br-titulo">¿Así está bien?</h2>
        <p className="br-sub">
          Tu logotipo quedó listo: lo encontramos en tu foto y lo recortamos derecho. Con este arte
          Diseño hace el trazo para la máquina.
        </p>
      </header>

      {p.avisoDelRecuadro && (
        <p
          className="br-aviso"
          role="status"
          data-testid="aviso-del-recuadro"
          data-aviso={p.avisoDelRecuadro}
        >
          <Info aria-hidden="true" size={20} />
          <span>{TEXTO_DEL_AVISO[p.avisoDelRecuadro]}</span>
          {p.avisoDelRecuadro === "otro-lugar" && p.onVolverAMarcar && (
            <button
              type="button"
              className="br-corregir"
              data-testid="aviso-del-recuadro-volver"
              onClick={p.onVolverAMarcar}
            >
              Volver a marcar
            </button>
          )}
        </p>
      )}

      <div
        className={`br-tres${elegible ? " el-grupo" : ""}`}
        {...(elegible
          ? {
              role: "radiogroup",
              "aria-label": "Con cuál imagen seguimos: es la que se manda al sistema",
              "data-testid": "eleccion-de-imagen",
              "data-elegida": elegida,
            }
          : {})}
      >
        <figure className="br-panel">
          <div className="br-marco">
            <img src={p.recibida} alt="La foto que subiste" />
          </div>
          <figcaption className="br-pie-panel">Así llegó</figcaption>
        </figure>
        <span className="br-flecha" aria-hidden="true">
          <ArrowRight size={28} />
        </span>
        <figure className="br-panel" {...comoRadio("dejamos")}>
          {circulito}
          {arte ? (
            <div className="br-marco br-damero">
              <img src={arte} alt="Tu logotipo recortado" />
              {hdElegida && p.hd?.sello && (
                <span className="br-sello-hd" data-testid="sello-hd">
                  {p.hd.sello}
                </span>
              )}
            </div>
          ) : (
            <div className="br-marco br-vacio">No quedó un recorte que enseñar.</div>
          )}
          <figcaption className="br-pie-panel">
            Así lo dejamos
            <span className="br-nota-panel">
              {p.recorte ? "recortado y derecho" : "sin fondo, revisar los blancos"}
            </span>
          </figcaption>
        </figure>
        <span className="br-flecha" aria-hidden="true">
          <ArrowRight size={28} />
        </span>
        <figure className="br-panel" {...comoRadio("bordar")}>
          {circulito}
          {bordado ? (
            /* Sobre una muestra de tela: así se ve en la prenda, no en papel. */
            <div className="br-marco lt-muestra-tela">
              <img
                src={bordado}
                alt={p.conPuntada ? "Así se verá bordado" : "Tu logotipo sobre la tela"}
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
                ? "vista aproximada"
                : arte
                  ? "sin puntada todavía"
                  : "pendiente de Diseño"}
            </span>
            {elegible && motivoSinBordar && (
              <span className="br-nota-panel" data-testid="motivo-sin-bordar">
                {motivoSinBordar}
              </span>
            )}
          </figcaption>
        </figure>
      </div>
      {p.hd?.aviso && (
        <p className="br-aviso-hd" aria-live="polite" data-testid="aviso-hd">
          {p.hd.aviso}
          {p.hd.paso && <span className="br-nota-panel"> {p.hd.paso}</span>}
        </p>
      )}
      {p.hd?.png && !hdElegida && (
        <figure className="br-panel br-hd-revisar" data-testid="version-hd-revisar">
          <div className="br-marco br-damero">
            <img src={p.hd.png} alt="Versión HD para revisar" />
          </div>
          <figcaption className="br-pie-panel">
            {ETIQUETA_REVISAR}
            {p.hd.motivo && <span className="br-nota-panel">{p.hd.motivo}</span>}
          </figcaption>
        </figure>
      )}
      {elegible && (
        <p className="el-aviso" aria-live="polite" data-testid="imagen-que-se-envia">
          Se manda al sistema:{" "}
          <b>{elegida === "bordar" ? "Así se va a bordar" : "Así lo dejamos"}</b>. Toca la otra
          imagen para cambiarla.
        </p>
      )}

      {arte && (
        <button
          type="button"
          className="zx-abrir"
          data-testid="abrir-zoom-extremo"
          onClick={() => setDeCerca(true)}
        >
          <ZoomIn aria-hidden="true" size={20} />
          Ver de cerca (hasta 2500 %)
        </button>
      )}
      {deCerca && (
        <ZoomExtremo vectorUrl={borrador} raster={arte} onCerrar={() => setDeCerca(false)} />
      )}

      {p.reconstruidoPorIA && (
        <p className="br-aviso br-aviso-ia" data-testid="marca-reconstruido">
          <Aguja />
          <span>
            <b>{ETIQUETA_RECONSTRUIDO}</b>. Lo aceptaste tú; Diseño lo compara con tu foto antes de
            bordarlo.
          </span>
        </p>
      )}

      {sinVector && (
        <p className="br-aviso" data-testid="aviso-sin-vector">
          <Info aria-hidden="true" size={20} />
          <span>
            No tienes que hacer nada más. Este logotipo se manda a Diseño marcado como{" "}
            <b>«sin vectorizar»</b>, con el arte limpio para que lo tracen en su programa.
          </span>
        </p>
      )}

      {/* El vector, sólo «fiel» y plegado: un borrador que Diseño puede
       *  ignorar, nunca lo que se enseña como resultado. */}
      {borrador && (
        <details className="br-caja lt-plegado" data-testid="borrador-vectorial">
          <summary className="br-h3 lt-plegado__rotulo">Borrador vectorial (opcional)</summary>
          <p className="br-sub">
            Un trazo automático que salió fiel al arte. Es sólo un borrador: Diseño traza a partir
            del arte limpio.
          </p>
          <div className="br-marco br-damero">
            <img src={borrador} alt="Borrador vectorial del logotipo" />
          </div>
        </details>
      )}

      <div className="br-abajo">
        {/* Lo técnico, plegado: la pregunta es «¿así está bien?», no el registro. */}
        <details
          className="br-caja lt-plegado pl-que-hizo"
          data-testid="que-hizo-el-sistema"
          open={p.abierto ?? false}
        >
          <summary className="br-h3 lt-plegado__rotulo">Qué hizo el sistema</summary>
          {/* La tira: cómo llegó, qué se le hizo, cómo queda y cómo viaja al NT. */}
          <ProcesoDelLogotipo
            recibida={p.recibida}
            origen={p.origen ?? null}
            etapas={p.etapas}
            recorte={p.recorte ?? null}
            sinFondo={p.recortada}
            conPuntada={p.conPuntada}
            {...(p.hilos ? { hilos: p.hilos } : {})}
            {...(p.medidaCm ? { medidaCm: p.medidaCm } : {})}
            claveTamano={p.claveTamano ?? null}
            alNt={p.alNt ?? null}
          />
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
        </details>

        <div className="br-caja">
          <div className="br-grupo">
            <h3 className="br-h3">Medida</h3>
            <div className="br-chips">
              {p.medidaCm ? (
                <span className="br-chip" data-testid="chip-medida">
                  {cm(p.medidaCm.ancho)} × {cm(p.medidaCm.alto)} cm
                </span>
              ) : p.motivoSinMedida ? (
                <span className="br-chip br-chip-pendiente" data-testid="chip-sin-medida">
                  Sin medida: {p.motivoSinMedida}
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
          {/* Los hilos ya no se enseñan aquí: tienen su sección propia (SeccionDeHilos, Diego 2026-10-07). */}
        </div>
      </div>

      <div className="lt-acciones">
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
        {p.onVolverAMarcar && (
          <button
            type="button"
            className="br-corregir"
            data-testid="resultado-volver-a-marcar"
            onClick={p.onVolverAMarcar}
          >
            Volver a marcar
          </button>
        )}
        {/* Quitar este arte y subir otro, también cuando salió bien. */}
        {p.onQuitar && (
          <button
            type="button"
            className="br-corregir"
            data-testid="resultado-quitar-arte"
            onClick={p.onQuitar}
          >
            Quitar este arte
          </button>
        )}
      </div>

      {p.corrida && p.corrida.length > 0 && <AsiLoHice pasos={p.corrida} />}
    </section>
  );
}

/** La aguja con su hilo: el icono de lo que se rehízo (en lugar de destellos). */
function Aguja() {
  return (
    <svg viewBox="0 0 24 24" width={20} height={20} fill="none" aria-hidden="true">
      <path d="M19 3 6 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <ellipse
        cx="17.6"
        cy="4.4"
        rx="0.9"
        ry="1.8"
        transform="rotate(45 17.6 4.4)"
        fill="currentColor"
      />
      <path
        d="M17 6c-6 2-12 4-13 9s5 5 7 2"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeDasharray="2 2"
      />
    </svg>
  );
}
