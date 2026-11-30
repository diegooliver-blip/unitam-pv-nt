import { TablaDelContornoNt } from "@/components/erp/bordado/ContornoDelNt";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  Check,
  Home,
  ImageUp,
  RefreshCw,
  TriangleAlert,
  Upload,
} from "lucide-react";
/* Cada pieza desde su archivo: el índice de tela arrastra el store del pedido. */
import { Escena } from "@/components/tela/Escena";
import { Pregunta } from "@/components/tela/Pregunta";
import { TelaViva } from "@/components/tela/TelaViva";
import { useDireccion } from "@/components/tela/useDireccion";
import "@/components/erp/bordado/portal/logotipo-tela.css";
import QRCode from "qrcode";
import { AjustarLogotipo } from "@/components/erp/AjustarLogotipo";
import { precargarDetector } from "@/lib/vector/detector-logotipo-navegador";
import { destinoDeSubida, nuevaSesion } from "@/lib/relay-logo";
import { useRelevo, type ImagenDelRelevo } from "@/lib/use-relevo";
import {
  AVISO_DE_TOPE,
  MAX_IMAGENES,
  SIN_TRABAJOS,
  avisoDelTrabajo,
  cuantasCaben,
  reducirTrabajos,
  siguienteEnFila,
  siguienteHD,
  porMarcar,
  trabajoActivo,
  type EntradaDeTrabajo,
  type TrabajoDeLogo,
} from "@/lib/trabajos-de-logo";
import { MarcaTuLogotipo } from "@/components/erp/bordado/portal/recorte/MarcaTuLogotipo";
import { ajustarYLeer, conElAjuste, correrTrabajo } from "@/lib/correr-trabajo";
import {
  FilaDeEstaciones,
  PestanasDeLogos,
} from "@/components/erp/bordado/portal/varias/FilaDeEstaciones";
import { EnvioAlSistema } from "@/components/erp/EnvioAlSistema";
import { SeccionDeHilos } from "@/components/erp/bordado/portal/hilos/SeccionDeHilos";
import { CorteEnElAro } from "@/components/erp/CorteEnElAro";
import { BordadoEnLaPrenda } from "@/components/erp/BordadoEnLaPrenda";
import type { EncuadreConfirmado } from "@/lib/corte-en-el-aro";
import { FichaDelLogotipo } from "@/components/erp/FichaDelLogotipo";
import { AjusteDelLogotipo } from "@/components/erp/AjusteDelLogotipo";
import type { AjusteDeLogotipo } from "@/lib/ajuste-logo";
import type { MapaDeHilos as Mapa } from "@/lib/hilos-mapa";
import { POSICION_DEFAULT } from "@/lib/bordado";
import { ACCEPT_DE_ARCHIVO, motivoNoSePudoLeer } from "@/lib/formato-para-el-erp";
import { EstacionDeBordado } from "@/components/erp/bordado/portal/automatico/EstacionDeBordado";
import {
  MENSAJE_HD_IA,
  VISTA_HD_INACTIVA,
  correrHDCompleta,
  hdEnPantalla,
  prepararCapacidadHD,
  vistaHD as vistaHDDe,
  type VistaHD,
} from "@/lib/logo-hd";
import {
  ResultadoDelLogotipo,
  type ImagenParaElNT,
} from "@/components/erp/bordado/portal/automatico/ResultadoDelLogotipo";
import {
  etapasIniciales,
  resultadoDeUnFallo,
  resultadoDesdeElPipeline,
} from "@/components/erp/bordado/portal/automatico/desde-el-pipeline";
import { notaDeReconstruccion } from "@/lib/vector/reconstruir-logotipo";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { MarcaUnitam } from "@/components/MarcaUnitam";

const ETAPAS_VACIAS = etapasIniciales();

/* ═══════════════════════════════════════════════════════════════════════════
 * /logotipo · AJUSTE DEL BORDADO, de punta a punta
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ESTA ES LA PANTALLA. No la de dentro del pedido: ESTA. Es la que se abre
 * directo, la que se llama «Ajustar logotipo», y la que se usa para dejar listo
 * el arte de un cliente nuevo. El camino completo: el cliente escanea el código
 * desde su celular y sube el logotipo como lo tenga, aparece aquí solo, y quien
 * atiende lo ajusta, le pone hilos y lo manda al sistema.
 *
 * QUÉ ERA. Una columna de 768 px con DOCE bloques apilados uno debajo de otro
 * —el QR arrinconado en una esquina de 160 px, un `input file` nativo, el panel
 * del compilador, el ajuste con dos desplegables grises de 34 px, el corte en
 * el aro, la vista bordada, el mapa de hilos, la ficha, el envío al sistema— y
 * todos del mismo tamaño, del mismo color y con el mismo peso. Para llegar al
 * final había que bajar cinco pantallas, y nada decía por dónde empezar.
 *
 * QUÉ ES AHORA. Dos columnas con un reparto que no cambia:
 *
 *   · A LA IZQUIERDA, EL ARTE, y se queda ahí. Cuando no hay nada, es el código
 *     para que el cliente lo mande —grande, con las cuatro escuadras del visor
 *     de cámara, porque el gesto se provoca y no se explica en un párrafo— más
 *     los tres pasos escritos PARA EL CLIENTE, que es quien tiene que hacerlos.
 *     Cuando ya llegó, es el logotipo, grande y aterrizando.
 *   · A LA DERECHA, EL TRABAJO. Los mismos bloques, con aire entre ellos, con
 *     un título en Playfair que dice de qué va cada uno, y con lo que casi
 *     nunca se toca —la tabla comparativa, la cobertura de la matriz— cerrado
 *     hasta que se pide.
 *
 * El movimiento sale de `styles-bordado.css`, que es la capa de esta sección.
 * Ninguna tipografía ni color nuevos: Playfair dice dónde estás, Geist dice qué
 * tocar, y navy/azure/success/warning son los tokens que ya existían.
 */

export const Route = createFileRoute("/logotipo")({
  head: () => ({ meta: [{ title: "UNITAM · Ajustar logotipo" }] }),
  component: Logotipo,
});

function Logotipo() {
  /* HASTA 3 IMÁGENES, CADA UNA CON SU TRABAJO. Todo lo que era de UN logo
   * (etapas, resultado, elección al NT, hilos, ajuste, corte) vive en su
   * `TrabajoDeLogo`; aquí sólo queda qué se ve. Ver `trabajos-de-logo.ts`. */
  const [estado, despachar] = useReducer(reducirTrabajos, SIN_TRABAJOS);
  const trabajos = estado.trabajos;
  const t = trabajoActivo(estado);
  const trabajosRef = useRef(trabajos);
  trabajosRef.current = trabajos;
  const src = t?.original ?? null;
  const nombre = t?.nombre ?? "";
  const resultado = t?.resultado ?? null;
  const listo = resultado != null;
  const mapa = t?.mapa ?? null;
  const ajuste = t?.ajuste ?? null;
  const corte = t?.corte ?? null;
  const etapas = t?.etapas ?? ETAPAS_VACIAS;
  const terminado = t?.terminado ?? false;
  const preparado = t?.preparado ?? null;
  const fallo = t?.fallo ?? null;
  const mapaAuto = t?.mapaAuto ?? null;
  const imagenAlNt: ImagenParaElNT = t?.imagenAlNt ?? "dejamos";
  const propuesta = t?.propuesta ?? null;
  const procedencia = t?.procedencia ?? null;
  const notaReconstruccion = t?.notaReconstruccion ?? null;
  const archivo = useRef<HTMLInputElement>(null);
  /* «Cambiar el archivo» reemplaza la imagen del logo a la vista; «subir» en
   * la entrada agrega (hasta 3). */
  const reemplazar = useRef<string | null>(null);
  const [corregir, setCorregir] = useState(false);
  /* QUITAR EL ARTE PREGUNTA (Diego, 2026-10-16): se pierde el recorte, la
   * medida y los hilos ya trabajados. */
  const [quitando, setQuitando] = useState(false);
  const [enMesa, setEnMesa] = useState(false);
  const [enHilos, setEnHilos] = useState(false);
  const [avisoDeTope, setAvisoDeTope] = useState<string | null>(null);

  const actualizar = useCallback(
    (tid: string, cambios: Partial<TrabajoDeLogo>) =>
      despachar({ tipo: "actualizar", id: tid, cambios }),
    [],
  );
  const id = t?.id ?? null;
  const setAjuste = useCallback(
    (a: AjusteDeLogotipo | null) => {
      if (id) actualizar(id, { ajuste: a });
    },
    [id, actualizar],
  );
  const setMapa = useCallback(
    (m: Mapa | null) => {
      if (id) actualizar(id, { mapa: m });
    },
    [id, actualizar],
  );
  const setCorte = useCallback(
    (c: EncuadreConfirmado | null) => {
      if (id) actualizar(id, { corte: c });
    },
    [id, actualizar],
  );
  const setImagenAlNt = useCallback(
    (i: ImagenParaElNT) => {
      if (id) actualizar(id, { imagenAlNt: i });
    },
    [id, actualizar],
  );

  /* ── LA COLA, DE UNO EN UNO ─────────────────────────────────────────────
   * El detector y el trazador son únicos: el pipeline corre una imagen a la
   * vez (`siguienteEnFila`) y la pantalla enseña las tres. Cada corrida tiene
   * su `AbortController`: quitar o reemplazar una imagen corta lo que llegue
   * tarde de ella, sin tocar a las otras. */
  const controles = useRef(new Map<string, AbortController>());
  const cortar = useCallback((tid: string) => {
    controles.current.get(tid)?.abort();
    controles.current.delete(tid);
  }, []);
  const posicionDe = useCallback(
    (tid: string) =>
      trabajosRef.current.find((x) => x.id === tid)?.ajuste?.posicion.clave ??
      POSICION_DEFAULT.clave,
    [],
  );
  /* Capacidad de la vía HD: precarga el modelo local SÓLO con WebGPU. */
  useEffect(() => prepararCapacidadHD(), []);
  const siguiente = siguienteEnFila(trabajos);
  useEffect(() => {
    if (!siguiente) return;
    const tr = trabajosRef.current.find((x) => x.id === siguiente);
    if (!tr) return;
    cortar(tr.id);
    const c = new AbortController();
    controles.current.set(tr.id, c);
    void correrTrabajo(
      tr.original,
      { posicion: () => posicionDe(tr.id) },
      (f) => {
        if (!c.signal.aborted) despachar({ tipo: "actualizar-con", id: tr.id, f });
      },
      c.signal,
    );
  }, [siguiente, cortar, posicionDe]);
  /* LA HD DE CADA IMAGEN (no sólo la activa): en cola de una a la vez, después
   * de su pipeline. El resultado vive en el trabajo (`t.hd`); si el trabajo
   * se vuelve a marcar (`vuelta` cambia) lo viejo se descarta. */
  const siguienteHd = siguienteHD(trabajos);
  const hdArrancadas = useRef(new Set<string>());
  useEffect(() => {
    if (!siguienteHd) return;
    const tr = trabajosRef.current.find((x) => x.id === siguienteHd);
    const limpio = tr?.resultado?.lista?.png;
    if (!tr || !limpio) return;
    const { id, vuelta } = tr;
    const llave = `${id}:${vuelta}`;
    if (hdArrancadas.current.has(llave)) return;
    hdArrancadas.current.add(llave);
    const poner = (hd: VistaHD) =>
      despachar({ tipo: "actualizar-con", id, f: (x) => (x.vuelta === vuelta ? { hd } : {}) });
    poner(vistaHDDe({ fase: "corriendo", mensaje: MENSAJE_HD_IA }, null));
    void correrHDCompleta(tr.original, limpio, (e) => poner(vistaHDDe(e, null))).then(poner);
  }, [siguienteHd]);
  useEffect(() => {
    const vivos = controles.current;
    return () => {
      for (const c of vivos.values()) c.abort();
    };
  }, []);

  /** «Usar este»: el cliente dijo que la reconstrucción ES su logotipo. Recién
   *  aquí se vuelve el arte; la procedencia queda anotada para Diseño y el NT. */
  function usarLaReconstruccion() {
    if (!t?.propuesta) return;
    const p = t.propuesta;
    const tid = t.id;
    const arteDe = t.original;
    actualizar(tid, {
      propuesta: null,
      procedencia: p.procedencia,
      preparado: p.preparado,
      etapas: p.etapas,
    });
    void ajustarYLeer(p.preparado, posicionDe(tid)).then(({ resultado: r, mapa: m }) => {
      const f = conElAjuste(r, m);
      despachar({
        tipo: "actualizar-con",
        id: tid,
        f: (x) => (x.original === arteDe ? f(x) : {}),
      });
    });
  }

  /* ARTE NUEVO, TODO NUEVO: lo que se decidió sobre un arte se va con él
   * (`reiniciar` deja el trabajo en blanco y lo vuelve a formar). */
  const verLoNuevo = useCallback(() => {
    setEnMesa(false);
    setEnHilos(false);
    setCorregir(false);
  }, []);
  const reemplazarArte = useCallback(
    (tid: string, dataUrl: string, cambios: Partial<TrabajoDeLogo> = {}) => {
      cortar(tid);
      verLoNuevo();
      despachar({ tipo: "reiniciar", id: tid, original: dataUrl, etapas: etapasIniciales });
      if (Object.keys(cambios).length) actualizar(tid, cambios);
      despachar({ tipo: "activo", id: tid });
    },
    [cortar, verLoNuevo, actualizar],
  );
  const agregar = useCallback(
    (entradas: EntradaDeTrabajo[]) => {
      const { sobran } = cuantasCaben(trabajosRef.current, entradas);
      setAvisoDeTope(sobran > 0 ? AVISO_DE_TOPE : null);
      if (!trabajosRef.current.length) verLoNuevo();
      despachar({ tipo: "agregar", entradas, etapas: etapasIniciales });
    },
    [verLoNuevo],
  );

  /* LA MISMA PUERTA PARA TODO: cada archivo pasa por `normalizarImagen` —la
   * misma que usan el pedido y el celular— y lo que no se pueda abrir se dice
   * aquí, con el motivo, antes de tocar el arte que ya había. */
  const [noSeLeyo, setNoSeLeyo] = useState<string | null>(null);
  async function recibir(lista: File[]) {
    if (!lista.length) return;
    setNoSeLeyo(null);
    const { normalizarImagen } = await import("@/lib/entrada-de-imagen");
    const aReemplazar = reemplazar.current;
    reemplazar.current = null;
    const usar = aReemplazar ? lista.slice(0, 1) : lista;
    const entradas: EntradaDeTrabajo[] = [];
    for (const [i, f] of usar.entries()) {
      try {
        const n = await normalizarImagen(f);
        entradas.push({
          id: `archivo-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 7)}`,
          nombre: f.name,
          origen: "archivo",
          original: n.dataUrl,
          avisos: n.avisos,
        });
      } catch (e) {
        setNoSeLeyo(
          e instanceof Error && e.name === "ImagenQueNoEntra"
            ? e.message
            : motivoNoSePudoLeer(f.name, f.type),
        );
      }
    }
    if (!entradas.length) return;
    if (aReemplazar && trabajosRef.current.some((x) => x.id === aReemplazar)) {
      const e = entradas[0]!;
      reemplazarArte(aReemplazar, e.original, {
        nombre: e.nombre,
        origen: "archivo",
        avisos: e.avisos ?? [],
      });
      return;
    }
    agregar(entradas);
  }

  /** «Volver a marcar»: reabre la etapa con la caja guardada; el pipeline
   *  vuelve a correr sólo cuando se procese otra vez. */
  function volverAMarcar() {
    if (!t) return;
    cortar(t.id);
    verLoNuevo();
    despachar({ tipo: "volver-a-marcar", id: t.id, etapas: etapasIniciales });
    despachar({ tipo: "activo", id: t.id });
  }

  /** Otra foto PARA ESTE logo (lo reemplaza). */
  function otraFoto() {
    reemplazar.current = t?.id ?? null;
    archivo.current?.click();
  }
  /** Subir desde la entrada: agrega, hasta 3. */
  function subirNuevas() {
    reemplazar.current = null;
    archivo.current?.click();
  }

  const resultadoBase =
    !terminado || !src
      ? null
      : preparado
        ? resultadoDesdeElPipeline(preparado, etapas, {
            medidaCm:
              resultado?.anchoCm != null && resultado.altoCm != null
                ? { ancho: resultado.anchoCm, alto: resultado.altoCm }
                : null,
            mapa: mapaAuto,
          })
        : fallo
          ? resultadoDeUnFallo(src, etapas, fallo)
          : null;
  /* LA IMAGEN QUE VIAJA AL NT: UNA sola fuente, por logo. La miniatura «Así se
   * envía al NT» y el JPG del alta salen de `arteAlNt`, nunca por separado. */
  const conPuntada = preparado?.imagenes.conPuntada ?? null;
  /* LA VÍA HD (Diego, 2026-10-07, `src/lib/logo-hd.ts`): corre en paralelo
   * sobre lo que se marcó en «Marca tu logotipo». Si pasa la compuerta, su PNG
   * ES «Así lo dejamos» y es lo que viaja al NT y a Diseño. */
  const vistaHD = t?.hd ?? VISTA_HD_INACTIVA;
  const hd = hdEnPantalla(vistaHD);
  const dejamos = (hd.aceptada ? hd.png : null) ?? resultado?.lista?.png ?? null;
  const arteAlNt = imagenAlNt === "bordar" && conPuntada ? conPuntada : dejamos;
  const resultadoAuto =
    resultadoBase && src
      ? {
          ...resultadoBase,
          /* «Así llegó» es SIEMPRE la foto del cliente, aunque el arte salga
           * de la reconstrucción. */
          ...(procedencia ? { recibida: src, reconstruidoPorIA: true } : {}),
          ...(notaReconstruccion ? { notaReconstruccion } : {}),
          ...(propuesta
            ? {
                reconstruccion: {
                  original: src,
                  reconstruida: propuesta.preparado.imagenes.final ?? propuesta.reconstruida,
                  onUsar: usarLaReconstruccion,
                  onOtraFoto: otraFoto,
                },
              }
            : {}),
        }
      : null;

  /** Quitar este arte: se va su trabajo; sin ninguno, vuelve la entrada (el QR
   *  se monta de nuevo con una sesión nueva). */
  function quitarArte() {
    setNoSeLeyo(null);
    setAvisoDeTope(null);
    if (archivo.current) archivo.current.value = "";
    if (t) {
      cortar(t.id);
      despachar({ tipo: "quitar", id: t.id });
    }
    verLoNuevo();
  }

  const desdeElCelular = useCallback(
    (img: ImagenDelRelevo) => {
      setNoSeLeyo(null);
      agregar([
        {
          id: img.id,
          lote: img.lote,
          nombre: img.nombre,
          origen: "celular",
          original: img.dataUrl,
          talCual: img.tratamiento === "tal-cual",
        },
      ]);
    },
    [agregar],
  );
  /* «USARLA ASÍ, COMO LA SUBÍ» (Diego, 2026-11-06): el pipeline SÍ corre (de
   * él salen la medida y el contorno) y, al terminar él y su HD, «Así lo
   * dejamos» es la imagen del cliente, UNA vez. Sin arte limpio («volver a
   * tomar», reconstrucción propuesta, fallo) no se fuerza nada. */
  useEffect(() => {
    for (const x of trabajos) {
      if (!x.talCual || !x.terminado || x.reconstruyendo) continue;
      if (x.fallo || x.propuesta || !x.resultado?.lista?.png) {
        actualizar(x.id, { talCual: false });
        continue;
      }
      if (!x.hd || x.hd.estado.fase === "corriendo") continue;
      actualizar(x.id, {
        talCual: false,
        imagenAlNt: "dejamos",
        hd: VISTA_HD_INACTIVA,
        resultado: { ...x.resultado, lista: { ...x.resultado.lista, png: x.original } },
      });
    }
  }, [trabajos, actualizar]);
  const sobranDelCelular = useCallback(() => setAvisoDeTope(AVISO_DE_TOPE), []);

  /** «Continuar» desde el resultado o la corrección: abre los hilos si hay un
   *  arte limpio de dónde leerlos; si no, se sigue a la mesa como antes. */
  function seguirALosHilos(limpio: string | null) {
    if (limpio) setEnHilos(true);
    else setEnMesa(true);
  }
  /* LA ESTACIÓN EN VIVO: la primera imagen que todavía no se enseñó. Con una
   * sola imagen es la de siempre; con varias, pasan de una en una mientras la
   * fila de arriba enseña las tres. */
  const enVivo = trabajos.find((x) => !x.verResultado) ?? null;
  const enVivoId = enVivo?.id ?? null;
  const alTerminar = useCallback(() => {
    if (enVivoId) actualizar(enVivoId, { verResultado: true });
  }, [enVivoId, actualizar]);
  const varias = trabajos.length > 1;
  const srcLimpio = resultado?.lista?.png ?? null;
  /* «MARCA TU LOGOTIPO» (Diego, 2026-10-07): ninguna imagen entra a la cola
   * sin que quien atiende marque el logotipo. Con varias, se marcan de una en
   * una; la primera ya corre mientras se marca la siguiente. */
  const aMarcar = trabajos.find((x) => x.id === porMarcar(trabajos)) ?? null;
  const etapa: EtapaDeLaPantalla = !src
    ? "entrada"
    : aMarcar
      ? "marcar"
      : enVivo
        ? "estacion"
        : enMesa
          ? "mesa"
          : enHilos && srcLimpio
            ? "hilos"
            : corregir
              ? "corregir"
              : resultadoAuto
                ? "resultado"
                : "estacion";
  const direccion = useDireccion(ORDEN_DE_ETAPAS[etapa]);
  const estacion = enVivo ?? t;
  function verLogo(tid: string) {
    verLoNuevo();
    despachar({ tipo: "activo", id: tid });
  }

  return (
    <div className="tela-mundo armazon lt-mundo">
      <TelaViva />
      <header className="armazon-cabeza lt-cabeza">
        <div className="armazon-cabeza__marca">
          <Link to="/" title="Ir al pedido" className="armazon-boton">
            <Home className="size-5" aria-hidden />
            <span className="sr-only">Volver al inicio</span>
          </Link>
          <MarcaUnitam tamano="cabeza" />
        </div>
        <div className="armazon-cabeza__hilo lt-cabeza__titulo">
          <h1 className="lt-titulo">Logotipo del cliente</h1>
          <p className="lt-rotulo">Ajuste del bordado</p>
        </div>
        <div className="armazon-cabeza__carrete">
          {src && (
            <ElArteQueLlego
              src={src}
              nombre={nombre}
              onOtro={otraFoto}
              onQuitar={() => setQuitando(true)}
            />
          )}
        </div>
      </header>

      <main className="armazon__momento lt-momento">
        {/* EL CAMPO DE ARCHIVO, ESCONDIDO Y CON SU BOTÓN DE VERDAD.
         *
         * AQUI SE ACEPTA MAS DE LO QUE EL ERP ACEPTA, Y ES A PROPOSITO. El ERP
         * solo admite JPG en la subida (`reglas-del-erp.md`, grupo
         * SolicitudLogotipos). Aqui entra cualquier imagen, incluido PNG con
         * transparencia y WEBP, porque es lo que de verdad manda un cliente por
         * WhatsApp. Se midieron 210 logotipos REALES del blob de produccion y
         * los 210 son PNG con canal alfa: estamos produciendo la muestra ya
         * digitalizada, no el crudo de mostrador. */}
        <input
          ref={archivo}
          type="file"
          accept={ACCEPT_DE_ARCHIVO}
          aria-label="Subir el logotipo"
          /* HASTA 3 a la vez (pedido de Diego, 2026-10-07): las de más se
           * avisan con «Sólo se toman 3 imágenes». */
          multiple
          data-max={MAX_IMAGENES}
          onChange={(e) => {
            void recibir(Array.from(e.target.files ?? []));
            /* Para que «Subir otra foto» acepte también el mismo archivo. */
            e.target.value = "";
          }}
          className="sr-only"
        />
        {noSeLeyo && (
          <p role="alert" data-testid="no-se-pudo-leer" className="lt-alerta lt-alerta--error">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{noSeLeyo}</span>
          </p>
        )}
        {avisoDeTope && (
          <p role="status" data-testid="aviso-tope" className="lt-alerta lt-alerta--aviso">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{avisoDeTope}</span>
          </p>
        )}
        {src && t && t.avisos.length > 0 && (
          <ul data-testid="avisos-de-entrada" className="lt-avisos-entrada">
            {t.avisos.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        )}

        {/* VARIAS IMÁGENES: mientras se trabajan, la fila de estaciones (una
         * por imagen, todas a la vista); al terminar, las pestañas «Logo 1 · 2
         * · 3». Con una sola imagen no aparece nada de esto. */}
        {varias && (etapa === "estacion" || etapa === "marcar") && (
          <FilaDeEstaciones trabajos={trabajos} enVivo={enVivoId} />
        )}
        {varias && etapa !== "estacion" && etapa !== "marcar" && etapa !== "entrada" && (
          <PestanasDeLogos trabajos={trabajos} activo={t?.id ?? null} onElegir={verLogo} />
        )}

        {etapa !== "mesa" && (
          <Escena clave={etapa} direccion={direccion} className="armazon__escena">
            {etapa === "entrada" ? (
              <div className="lt-paso">
                <Pregunta
                  como="h2"
                  texto="¿Cómo nos pasa su logotipo?"
                  ayuda="No hace falta recortarlo ni convertirlo: el sistema lo prepara y te dice qué hizo."
                />
                <TraeElLogotipo
                  onRecibido={desdeElCelular}
                  onSobran={sobranDelCelular}
                  onSubir={subirNuevas}
                />
              </div>
            ) : etapa === "marcar" && aMarcar ? (
              <div className="lt-paso lt-paso--ancho">
                <MarcaTuLogotipo
                  key={`${aMarcar.id}:${aMarcar.vuelta}`}
                  src={aMarcar.completa}
                  nombre={varias ? aMarcar.nombre : undefined}
                  cajaGuardada={aMarcar.cajaDelUsuario}
                  onProcesar={(caja, _completa, tam) =>
                    despachar({ tipo: "marcar", id: aMarcar.id, caja, tam })
                  }
                />
              </div>
            ) : etapa === "estacion" && estacion ? (
              <div className="lt-paso">
                <EstacionDeBordado
                  key={`${estacion.id}:${estacion.vuelta}`}
                  foto={estacion.original}
                  etapas={estacion.etapas}
                  terminado={estacion.terminado}
                  reconstruyendo={estacion.reconstruyendo}
                  avisoHD={estacion.id === t?.id ? hd.aviso : null}
                  segmentosNt={estacion.id === t?.id ? (resultado?.segmentos ?? null) : null}
                  /* Saltar sólo salta la animación: con el trabajo sin
                   * terminar no hay resultado que enseñar. */
                  {...(estacion.terminado ? { onSaltar: alTerminar } : {})}
                  onListo={alTerminar}
                />
              </div>
            ) : etapa === "resultado" && resultadoAuto ? (
              <div className="lt-paso lt-paso--ancho">
                <ResultadoDelLogotipo
                  key={t?.id}
                  {...resultadoAuto}
                  origen={t?.origen ?? null}
                  alNt={arteAlNt}
                  hd={hd}
                  imagenElegida={imagenAlNt}
                  onElegirImagen={setImagenAlNt}
                  onCorregir={() => setCorregir(true)}
                  onOtraFoto={otraFoto}
                  onQuitar={() => setQuitando(true)}
                  onVolverAMarcar={volverAMarcar}
                  avisoDelRecuadro={t ? avisoDelTrabajo(t) : null}
                  onSeguir={() => seguirALosHilos(srcLimpio)}
                />
                {/* Así viaja al NT: las coordenadas tal como se mandan. */}
                {resultado && (
                  <TablaDelContornoNt segmentos={resultado.segmentos} aro={resultado.aro} />
                )}
                {/* «Necesitamos otra foto» no trae «Corregir algo»: aquí, que
                 * es la mesa de quien atiende, el compilador manual sigue
                 * siendo la salida cuando no hay otra foto que tomar. */}
                {resultadoAuto.estado === "volver-a-tomar" && !resultadoAuto.reconstruccion && (
                  <button type="button" onClick={() => setCorregir(true)} className="lt-secundario">
                    Corregir algo
                  </button>
                )}
              </div>
            ) : etapa === "corregir" && src ? (
              <div className="lt-paso lt-paso--ancho">
                <Pregunta
                  como="h2"
                  texto="¿Qué hay que corregir?"
                  ayuda="Prepáralo para bordar a mano. Al usarlo, sigue el tamaño y el color."
                />
                <div data-testid="compilador-manual" className="tela-tarjeta lt-tarjeta">
                  <AjustarLogotipo
                    key={src}
                    src={src}
                    onUsar={(r) => {
                      /* Corregido a mano: viaja ESE arte, no la puntada del
                       * pipeline, y es otro corte por confirmar. */
                      if (t)
                        actualizar(t.id, {
                          usadoAMano: true,
                          imagenAlNt: "dejamos",
                          resultado: r,
                          corte: null,
                        });
                      seguirALosHilos(r.lista?.png ?? null);
                    }}
                    /* «¿Dónde va?» se pregunta UNA vez, en «De qué tamaño
                     * queda, y dónde»; este panel sigue esa respuesta. */
                    lugarDeOtraSeccion={ajuste?.posicion.clave ?? null}
                  />
                </div>
                <div className="lt-botones">
                  {listo && (
                    <button
                      type="button"
                      data-avanza="si"
                      className="tela-boton-hilo"
                      onClick={() => seguirALosHilos(srcLimpio)}
                    >
                      Seguir al tamaño y el color
                    </button>
                  )}
                  <button
                    type="button"
                    className="lt-secundario"
                    onClick={() => setCorregir(false)}
                  >
                    <ArrowLeft className="size-4" aria-hidden />
                    Volver al resultado
                  </button>
                </div>
              </div>
            ) : etapa === "hilos" && srcLimpio ? (
              <div className="lt-paso lt-paso--ancho">
                <SeccionDeHilos
                  key={srcLimpio}
                  srcVista={arteAlNt ?? srcLimpio}
                  srcLimpio={srcLimpio}
                  inicial={mapa ?? mapaAuto}
                  /* En /logotipo no hay prenda: sin tipo de logotipo ni tela. */
                  contexto={{ tipoLogotipo: null, descripcionTela: null }}
                  onMapa={setMapa}
                  onContinuar={() => setEnMesa(true)}
                  onVolver={() => setEnHilos(false)}
                />
              </div>
            ) : null}
          </Escena>
        )}

        {/* LA MESA DE TRABAJO: tamaño, bastidor, color y registro. Se monta
         * SIEMPRE (como antes) y sólo se esconde: lo que se eligió aquí —el
         * lugar, el corte, los hilos— no se pierde al ir y venir. */}
        <div key={t?.id ?? "sin-logo"} hidden={etapa !== "mesa"} className="lt-mesa">
          <Pregunta
            como="h2"
            texto="¿Cómo queda bordado?"
            ayuda="El tamaño, el bastidor y el color. Lo que confirmes aquí es lo que queda registrado."
          />

          {listo && (
            <p className="lt-listo pop-in">
              <Check className="palomea size-5 shrink-0" strokeWidth={3} aria-hidden />
              Listo. Este logotipo ya se puede usar en el pedido.
            </p>
          )}

          <div className="lt-mesa__rejilla">
            <Seccion titulo="De qué tamaño queda, y dónde">
              <AjusteDelLogotipo
                /* LA MEDIDA CONFIRMADA EN EL BASTIDOR MANDA, en cuanto existe:
                 * es la que «sigue al bordado», y la ficha se arma de aquí. */
                anchoCm={corte?.anchoCm ?? resultado?.anchoCm ?? null}
                altoCm={corte?.altoCm ?? resultado?.altoCm ?? null}
                onAjuste={setAjuste}
                /* EL ARTE, NO SOLO LA MEDIDA: el PNG recortado (`lista.png`) y
                 * el original tal como llegó. */
                src={arteAlNt ?? resultado?.lista?.png ?? null}
                srcOriginal={resultado?.original ?? null}
                /* LA ELEGIDA, TAL CUAL (Diego, 2026-10-07): el aro enseña
                 * `arteAlNt` sin pintarle puntada encima. Antes enseñaba
                 * `lista.png` con la textura de bordado: con «Así lo dejamos»
                 * elegida se veía la puntada. */
                pintarPuntada={false}
                /* EL PIPELINE YA ELIGIÓ EL ARO: se manda tal cual para que esta
                 * pantalla no lo recalcule por su cuenta. */
                aroDecidido={resultado?.aro ?? null}
                /* Cuánto tuvo que achicar el pipeline el arte para que cupiera. */
                encaje={resultado?.encaje ?? null}
              />
            </Seccion>

            {/* EL CORTE FINAL DENTRO DEL BASTIDOR. Solo existe cuando ya hay
             * un arte recortado que encuadrar. */}
            {resultado?.lista && resultado.anchoCm != null && resultado.altoCm != null && (
              <Seccion titulo="Acomódalo en el bastidor">
                <CorteEnElAro
                  key={arteAlNt ?? resultado.lista.png}
                  arte={{
                    src: arteAlNt ?? resultado.lista.png,
                    anchoCm: resultado.anchoCm,
                    altoCm: resultado.altoCm,
                  }}
                  aroCm={resultado.aro ?? 13}
                  onConfirmar={setCorte}
                />
                {/* LA CONFIRMACION TIENE CONSECUENCIA VISIBLE: la medida
                 * confirmada es la que manda de los hilos en adelante. */}
                {corte && (
                  <p className="lt-listo lt-listo--chico pop-in" data-testid="corte-confirmado">
                    <Check className="mt-0.5 size-4 shrink-0" strokeWidth={3} aria-hidden />
                    <span>
                      Corte confirmado:{" "}
                      <b>
                        {corte.anchoCm.toFixed(1)} × {corte.altoCm.toFixed(1)} cm
                      </b>{" "}
                      dentro del bastidor de {resultado?.aro ?? 13} cm. Esta es la medida que sigue
                      al bordado.
                    </span>
                  </p>
                )}
              </Seccion>
            )}

            {/* EL ESTILO DE BORDADO, SOBRE EL CORTE YA CONFIRMADO. AQUI NO HAY
             * PRENDA, y no es un descuido: esta ruta prueba el compilador sin
             * levantar un pedido de mentiras. */}
            {corte && resultado?.lista && (
              <Seccion titulo="Así se va a ver bordado">
                <div className="cortina-sube max-w-sm">
                  <BordadoEnLaPrenda
                    /* La elegida tal cual: «dejamos» sin textura encima,
                     * «bordar» ya trae su puntada. */
                    arte={{ ...resultado.lista, png: arteAlNt ?? resultado.lista.png }}
                    sinTextura
                    anchoLogoCm={corte.anchoCm}
                    aro={resultado.aro}
                    confianza={resultado.confianza}
                    dudas={resultado.dudas}
                    foto={null}
                    fotoEsGenerica={false}
                    posicion={{ xPct: 50, yPct: 50 }}
                    anchoPrendaCm={null}
                    generando={false}
                  />
                </div>
              </Seccion>
            )}

            <Seccion titulo="Lo que queda registrado">
              {listo && resultado && (
                <div className="mb-4">
                  <EnvioAlSistema
                    {...(procedencia ? { observacion: notaDeReconstruccion(procedencia) } : {})}
                    svg={preparado?.svgUrl ?? null}
                    fidelidad={preparado?.fidelidad ?? null}
                    arte={arteAlNt}
                    /* El alta sale del mapa de la sección de hilos. */
                    mapaHilos={mapa ?? mapaAuto}
                    r={
                      corte
                        ? { ...resultado, anchoCm: corte.anchoCm, altoCm: corte.altoCm }
                        : resultado
                    }
                  />
                </div>
              )}
              <FichaDelLogotipo
                codigo={resultado?.descripcion ?? null}
                mapa={mapa ?? mapaAuto}
                ajuste={ajuste}
                reconstruccion={procedencia}
              />
            </Seccion>
          </div>

          <div className="lt-botones">
            {/* «Volver al logotipo» dice a dónde va: al resultado, no a los
             * hilos (esos se reabren con «Continuar»). */}
            <button
              type="button"
              className="lt-secundario"
              onClick={() => {
                setEnMesa(false);
                setEnHilos(false);
              }}
            >
              <ArrowLeft className="size-4" aria-hidden />
              Volver al logotipo
            </button>
          </div>
        </div>
      </main>

      {quitando && (
        <ConfirmarAccion
          titulo="¿Quitar este arte? Se pierde su recorte, su medida y sus hilos."
          detalle="Para recuperarlo habrá que subirlo y ajustarlo otra vez."
          seguro="Conservar"
          destruir="Quitar este arte"
          onCancelar={() => setQuitando(false)}
          onConfirmar={() => {
            setQuitando(false);
            quitarArte();
          }}
        />
      )}
    </div>
  );
}

type EtapaDeLaPantalla =
  "entrada" | "marcar" | "estacion" | "resultado" | "corregir" | "hilos" | "mesa";
const ORDEN_DE_ETAPAS: Record<EtapaDeLaPantalla, number> = {
  entrada: 0,
  marcar: 0.5,
  estacion: 1,
  resultado: 2,
  corregir: 3,
  hilos: 4,
  mesa: 5,
};

/** Una sección de la mesa de trabajo. Sin número: el orden lo dice la
 *  rejilla, y un número que brinca cuando una sección no aplica dice que falta
 *  algo sin decir qué. */
function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="tela-tarjeta lt-tarjeta">
      <h3 className="lt-seccion__titulo">{titulo}</h3>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function TraeElLogotipo({
  onRecibido,
  onSobran,
  onSubir,
}: {
  onRecibido: (img: ImagenDelRelevo) => void;
  onSobran: (n: number) => void;
  onSubir: () => void;
}) {
  return (
    <DesdeElCelular
      onRecibido={onRecibido}
      onSobran={onSobran}
      lado={
        <>
          {/* Y la otra manera, que existe y no se esconde. */}
          <button
            type="button"
            onClick={onSubir}
            data-testid="subir-a-mano"
            className="tela-tarjeta lt-subir"
          >
            <span aria-hidden className="lt-subir__icono">
              <Upload className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="lt-subir__titulo">O súbelo tú</span>
              <span className="lt-subir__sub">
                Si el archivo ya está en esta tablet o llegó por correo. PNG, JPG o WEBP. Hasta 3 a
                la vez.
              </span>
            </span>
          </button>

          {/* Los tres pasos, del lado del cliente. */}
          <ol className="lt-pasos" data-testid="pasos-del-cliente">
            {(
              [
                [Camera, "Apunta la cámara al código"],
                [ImageUp, "Elige el logotipo de tu galería"],
                [Check, "Aparece aquí solo"],
              ] as const
            ).map(([Icono, texto], i) => (
              <li key={texto} style={{ ["--i" as string]: String(i) }} className="brota tela-chip">
                <Icono className="size-4 shrink-0" aria-hidden />
                <span>
                  <span aria-hidden className="lt-pasos__n">
                    {i + 1}
                  </span>
                  {texto}
                </span>
              </li>
            ))}
          </ol>
        </>
      }
    />
  );
}

function ElArteQueLlego({
  src,
  nombre,
  onOtro,
  onQuitar,
}: {
  src: string;
  nombre: string;
  onOtro: () => void;
  onQuitar: () => void;
}) {
  return (
    <div className="lt-arte">
      <div className="lt-arte__marco">
        <img src={src} alt="Logotipo recibido" className="aterriza" />
      </div>
      <div className="min-w-0">
        {/* El texto exacto que la pantalla decía antes: es el acuse que buscan
         * quien atiende y las pruebas. */}
        <p className="lt-arte__acuse">
          <Check className="palomea size-4 shrink-0" strokeWidth={3} aria-hidden />
          Logotipo recibido correctamente
        </p>
        {nombre && <p className="lt-arte__nombre">{nombre}</p>}
        <div className="lt-arte__botones">
          <button type="button" onClick={onOtro} className="lt-secundario lt-secundario--chico">
            <Upload className="size-4" aria-hidden />
            Cambiar el archivo
          </button>
          <button
            type="button"
            onClick={onQuitar}
            data-testid="empezar-de-nuevo"
            className="lt-secundario lt-secundario--chico"
          >
            <RefreshCw className="size-4" aria-hidden />
            Quitar este arte
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── El QR ──────────────────────────────────────────────────────────────
 * La tablet abre una sesión, muestra el código, y el celular publica contra
 * esa misma sesión. El id es aleatorio y de un solo uso, con diez minutos de
 * vida: la imagen no puede filtrarse a la tablet de otra sucursal.
 *
 * Y ESOS DIEZ MINUTOS AHORA SE VEN. `TTL_MS` en `relay-logo.ts` los aplica de
 * verdad —el servidor barre la sesión— y esta pantalla los contaba en ningún
 * lado: el sondeo seguía preguntando para siempre por una sesión muerta. El
 * anillo se vacía, el sondeo se detiene y se ofrece otro código.
 */
const VIVE_SEGUNDOS = 10 * 60;

/** Cuántos sondeos seguidos tienen que fallar antes de decirlo en pantalla.
 *  Uno no basta —una red pierde peticiones sueltas y un aviso por cada una es
 *  ruido que se aprende a ignorar—; tres seguidos ya no son la red. */
const FALLOS_PARA_DECIRLO = 3;

function DesdeElCelular({
  onRecibido,
  onSobran,
  lado,
}: {
  onRecibido: (img: ImagenDelRelevo) => void;
  onSobran?: (n: number) => void;
  /** La columna de al lado: «O súbelo tú» y los pasos. Los avisos del código
   *  se cuelgan debajo, a la vista, sin empujar el QR fuera de la pantalla. */
  lado?: React.ReactNode;
}) {
  const [sesion, setSesion] = useState(() => nuevaSesion());
  const [png, setPng] = useState<string | null>(null);
  /** El código no se pudo dibujar. Sin esto el recuadro se quedaba con la
   *  aguja corriendo para siempre, vacío y sin decir por qué. */
  const [qrRoto, setQrRoto] = useState(false);
  const [url, setUrl] = useState("");
  /* Hasta dónde llega la dirección que lleva el código. `null` = llega a
   * cualquier celular. */
  const [aviso, setAviso] = useState<string | null>(null);
  /** El mismo aviso pero SOLO de la dirección: la mitad que habla del almacén
   *  la contesta el servidor en cada sondeo. */
  const [avisoDireccion, setAvisoDireccion] = useState<string | null>(null);
  const [restan, setRestan] = useState(VIVE_SEGUNDOS);
  const vencido = restan <= 0;

  /* EL SONDEO VIVE EN `useRelevo`: entrega CADA imagen (hasta 3), sigue
   * preguntando mientras queden en la cola, y lo que el servidor dice de su
   * almacén y del sondeo roto sale de ahí. Al vencer el código, se para. */
  const { almacen, sondeoRoto } = useRelevo(sesion, {
    activo: !vencido,
    onImagen: onRecibido,
    ...(onSobran ? { onSobran } : {}),
    fallosParaDecirlo: FALLOS_PARA_DECIRLO,
    mensajeDeFallo: (n, err) =>
      `La tablet lleva ${n} intentos sin poder preguntarle al sistema si ` +
      `el logotipo ya llegó, así que aunque el cliente lo haya subido, aquí no va a ` +
      `aparecer. No es culpa suya. ` +
      (err instanceof Error ? err.message : "El servidor no contestó."),
  });

  /* Al abrir el relevo por QR se precarga el detector (ver LlegaDelCelular). */
  useEffect(() => {
    precargarDetector();
  }, []);

  useEffect(() => {
    /* NO SE CODIFICA LA BARRA DE DIRECCIONES A CIEGAS. Ver `destinoDeSubida`
     * en `relay-logo.ts`: `localhost` en el QR manda al celular a sí mismo. */
    /* `relevo = true`: lo del almacén no se enseña en pantalla (lo anota el
     * servidor en su log); aquí sólo se dice hasta dónde llega la dirección. */
    const d = destinoDeSubida(sesion, undefined, true);
    const u = d.url;
    setUrl(u);
    setAviso(d.aviso);
    /* `relevo = true` silencia la mitad que habla del almacén: esa la contesta
     * el servidor y llega con el primer sondeo. Ver `componerAviso`. */
    setAvisoDireccion(destinoDeSubida(sesion, undefined, true).aviso);
    let vivo = true;
    /* 420 px de lienzo para el PNG, no 320: se pinta a más resolución de la
     * que se enseña para que una cámara de gama baja a medio metro no tenga
     * que adivinar los módulos. */
    QRCode.toDataURL(u, {
      width: 420,
      margin: 0,
      errorCorrectionLevel: "M",
      color: { dark: "#081d3e", light: "#ffffff" },
    })
      .then((d) => {
        if (!vivo) return;
        setPng(d);
        setQrRoto(false);
      })
      .catch(() => {
        if (!vivo) return;
        setPng(null);
        setQrRoto(true);
      });
    return () => {
      vivo = false;
    };
  }, [sesion]);

  useEffect(() => {
    if (vencido) return;
    const id = window.setInterval(() => setRestan((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(id);
  }, [vencido, sesion]);

  const vuelta = useMemo(
    () => `${Math.max(0, Math.min(100, (restan / VIVE_SEGUNDOS) * 100)).toFixed(2)}%`,
    [restan],
  );
  const minutos = Math.floor(restan / 60);
  const segundos = restan % 60;
  const apremia = restan <= 60 && restan > 0;

  /* MANDA EL SERVIDOR EN CUANTO CONTESTA: del almacén sabe él, de la dirección
   * sabe el navegador. Mientras no haya contestado se enseña lo que el build
   * puede deducir, que se equivoca avisando de más. */
  const avisoEnPantalla = almacen ? avisoDireccion : aviso;

  return (
    <div className="lt-entrada">
      <div className="lt-celular">
        <p className="lt-rotulo-qr">
          <Camera className="size-4" aria-hidden />
          Que lo mande el cliente
        </p>

        {vencido ? (
          <div
            className="lt-qr mt-2 grid aspect-square place-items-center rounded-3xl border-2 border-dashed border-warning bg-warning/8 p-6 text-center"
            data-testid="codigo-vencido"
          >
            <div>
              <p className="font-marca text-xl leading-tight font-semibold text-foreground">
                Este código ya venció
              </p>
              <p className="mx-auto mt-2 max-w-[30ch] text-[13px] leading-relaxed text-muted-foreground">
                Cada código sirve diez minutos. Saca otro y vuelve a apuntar la cámara; no se pierde
                nada de lo que ya hiciste.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSesion(nuevaSesion());
                  setPng(null);
                  setQrRoto(false);
                  setRestan(VIVE_SEGUNDOS);
                }}
                data-testid="otro-codigo"
                className="tela-boton-hilo mt-5"
              >
                <RefreshCw className="size-4" aria-hidden />
                Sacar otro código
              </button>
            </div>
          </div>
        ) : (
          <div className="lt-qr relative mt-2 aspect-square rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-lift)]">
            {/* LAS CUATRO ESCUADRAS. El visor de cámara que todo el mundo
             * reconoce: no son decoración, son la instrucción. */}
            {(
              [
                ["top-3 left-3", "border-t-[3px] border-l-[3px] rounded-tl-xl"],
                ["top-3 right-3", "border-t-[3px] border-r-[3px] rounded-tr-xl"],
                ["bottom-3 left-3", "border-b-[3px] border-l-[3px] rounded-bl-xl"],
                ["bottom-3 right-3", "border-b-[3px] border-r-[3px] rounded-br-xl"],
              ] as const
            ).map(([sitio, lados]) => (
              <span
                key={sitio}
                aria-hidden
                className={`qr-escuadra pointer-events-none absolute size-9 border-azure ${sitio} ${lados}`}
              />
            ))}

            <div className="qr-lector grid size-full place-items-center overflow-hidden rounded-xl bg-white">
              {/* SIN SERVIDOR, EL CÓDIGO NO LLEVA A NADA, y el recuadro lo dice
               * en vez de quedarse vacío. Pasa en desarrollo y en cualquier
               * instalación sin funciones de servidor: el sondeo no contesta y el
               * celular no tendría dónde dejar el logotipo. Es un hueco
               * declarado, no un fallo del cliente. */}
              {sondeoRoto || qrRoto ? (
                <div
                  data-testid="qr-sin-servidor"
                  className="grid size-full place-items-center rounded-xl border-2 border-dashed border-warning bg-warning/8 p-4 text-center"
                >
                  <div>
                    <p className="font-marca text-lg leading-tight font-semibold text-foreground">
                      {sondeoRoto ? "Sin servidor de subida" : "El código no se pudo dibujar"}
                    </p>
                    <p className="mx-auto mt-2 max-w-[28ch] text-[12px] leading-snug text-muted-foreground">
                      {sondeoRoto
                        ? "Esta instalación no tiene el servidor que recibe el logotipo del celular. Súbelo desde la tablet."
                        : "Súbelo desde la tablet mientras tanto."}
                    </p>
                  </div>
                </div>
              ) : png ? (
                <img
                  src={png}
                  alt={`Código para subir el logotipo desde el celular: ${url}`}
                  className="pop-in size-full object-contain"
                />
              ) : (
                /* Mientras se pinta: la aguja, no un spinner. Es el oficio de la
                 * casa y dura medio segundo. */
                <svg viewBox="0 0 120 60" className="w-2/3 text-azure" aria-hidden>
                  <title>Preparando el código</title>
                  <path
                    d="M4 44 C 24 8, 44 52, 60 30 S 96 8, 116 44"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    className="puntada-corre"
                    style={{ ["--largo" as string]: "160" }}
                  />
                </svg>
              )}
            </div>

            {/* El punto que orbita: hay alguien del otro lado escuchando. */}
            <span
              aria-hidden
              className="pointer-events-none absolute -right-1 -bottom-1 grid size-12 place-items-center"
            >
              <span className="orbita absolute inset-0">
                <span className="absolute top-0 left-1/2 size-2 -translate-x-1/2 rounded-full bg-azure" />
              </span>
              <span className="orbita-lenta absolute inset-1.5">
                <span className="absolute top-0 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-azure/45" />
              </span>
              <span className="size-2 rounded-full bg-navy" />
            </span>
          </div>
        )}

        {!vencido && (
          <div className="mt-3 flex items-center gap-3">
            <span
              aria-hidden
              data-apremia={apremia}
              style={{ ["--vuelta" as string]: vuelta }}
              className="anillo-de-tiempo grid size-9 shrink-0 place-items-center rounded-full"
            >
              <span className="grid size-6 place-items-center rounded-full bg-background">
                <span className={`size-2 rounded-full ${apremia ? "bg-warning" : "bg-azure"}`} />
              </span>
            </span>
            <p
              className="text-[13px] leading-snug text-muted-foreground"
              aria-live="polite"
              data-testid="vence-el-codigo"
            >
              Que lo escanee y suba su logotipo. Aparece aquí solo.{" "}
              <span className="whitespace-nowrap">
                Sirve{" "}
                <b className="text-foreground tabular-nums">
                  {minutos}:{String(segundos).padStart(2, "0")}
                </b>{" "}
                más.
              </span>
            </p>
          </div>
        )}
        {/* El código es de UNITAM: lo firma la marca, como una etiqueta de la casa. */}
        <MarcaUnitam tamano="etiqueta" className="mt-4" />
      </div>
      <div className="lt-entrada__lado">
        {lado}
        {/* ── HASTA DÓNDE LLEGA ESTE CÓDIGO ──────────────────────────────────
         * Un código que el celular no puede abrir no se enseña como si pudiera.
         * Cuando la dirección no sale de la tablet —o solo sale a la Wi-Fi de la
         * sucursal— se dice, y la dirección se deja a la vista para poder
         * teclearla o dictarla. Ver `destinoDeSubida` en `relay-logo.ts`. */}
        {avisoEnPantalla && (
          <p
            className="lt-alerta lt-alerta--aviso"
            data-testid="alcance-del-codigo"
            data-fuente={almacen ? "servidor" : "build"}
          >
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span>{avisoEnPantalla}</span>
          </p>
        )}

        {/* ── EL SONDEO DEJÓ DE CONTESTAR ────────────────────────────────────
         * Aparte del aviso de arriba y en rojo: aquél habla de hasta dónde llega
         * el código; éste, de que el sistema no está contestando. */}
        {sondeoRoto && (
          <p className="lt-alerta lt-alerta--error" data-testid="sondeo-sin-respuesta">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden />
            <span>{sondeoRoto}</span>
          </p>
        )}
        {url && (
          <p className="mt-2 text-[11px] leading-snug break-all text-muted-foreground">
            <span className="font-semibold">La dirección: </span>
            <span className="font-mono">{url}</span>
          </p>
        )}
      </div>
    </div>
  );
}
