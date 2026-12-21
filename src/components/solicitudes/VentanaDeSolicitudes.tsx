import { ACCEPT_DE_ARCHIVO } from "@/lib/formato-para-el-erp";
import { medidaConRotulos } from "@/lib/medida-del-logotipo-cm";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Camera,
  Check,
  Plus,
  QrCode,
  RotateCw,
  Send,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { MarcaEnPiezas } from "@/components/sesion/MarcaEnPiezas";
import { LlegaDelCelular } from "@/components/erp/bordado/LlegaDelCelular";
import { ANombreDeQuien } from "@/components/flujo/ANombreDeQuien";
import { LogoSinPrenda } from "@/components/flujo/DigitalizacionDelCatalogo";
import { DatosDelAltaNt } from "@/components/flujo/paso3/DatosDelAltaNt";
import { imagenParaElNT } from "@/lib/alta-nt/imagen";
import { guardarLote, leerLote } from "@/lib/almacen-de-solicitudes";
import { ELECCION_INICIAL, type Eleccion } from "@/lib/calculo";
import { TECNICAS_CON_DIGITALIZACION } from "@/lib/digitalizacion";
import { URL_DEL_BRIDGE } from "@/lib/erp/bridge-cliente";
import { agenteDeLaSesion, sucursalDelEnvio, usuarioDeLaSesion } from "@/lib/erp/identidad";
import { CLAVE_ARTE_DEL_CLIENTE, esArteIncrustado } from "@/lib/logos-norte-url";
import {
  enviarLote,
  faltasDelRenglon,
  MAXIMO_DE_RENGLONES,
  nombreAcotado,
  planDelLote,
  renglonNuevo,
  repartirImagenes,
  resumenDelLote,
  solicitudInstalada,
  textoDeEnviar,
  type ComunesDelLote,
  type RenglonDeVentana,
} from "@/lib/lote-de-solicitudes";
import { usePedido } from "@/lib/pedido-erp";
import {
  anotarSolicitudDeHoy,
  COBRO_PENDIENTE,
  LLAVE_SOLICITUDES_DE_HOY,
  NOMBRE_MAXIMO,
  type SolicitudDeHoy,
} from "@/lib/solicitud-sin-pedido";
import { tecnicaDelCompilador } from "@/lib/tecnica-del-compilador";
import "@/components/flujo/cierre/pantalla-de-envio.css";
import "./ventana-de-solicitudes.css";

/* LA VENTANA ÚNICA DE SOLICITUDES DE LOGOTIPO (comentarios 12 y 7 de sucursal,
 * 2026-12-21). Una digitalización sola ya no es un pedido: es la solicitud de
 * logotipo del NT y regresa el CÓDIGO del logotipo. Una sola ventana para una o
 * varias: un renglón por logotipo (nombre primero, imagen, técnica y «Ajustar»
 * para recorte, hilos y medida); el cliente y su contacto van UNA vez, abajo.
 *
 * Aquí sólo se pregunta y se enseña: qué se manda, las llaves y el envío viven
 * en `lib/lote-de-solicitudes.ts`. Nunca se simula un código ni se manda como
 * pedido; lo que no pudo salir se queda en la tablet (`almacen-de-solicitudes`)
 * y se reintenta con su misma llave. Es LA MISMA desde el catálogo y desde el
 * resumen (`origen`). */

const TECNICA_POR_OMISION = TECNICAS_CON_DIGITALIZACION[0] ?? "Bordado";

type Vista = { que: "lista" } | { que: "ajustar"; llave: string } | { que: "qr"; llave: string | null } | { que: "cliente" };

/* LA MISMA PUERTA QUE TODAS LAS DEMÁS (`reglas-entrada-de-imagen`): HEIC del
 * iPhone, PDF, SVG, TIFF y el tope de tamaño se resuelven en
 * `normalizarImagen`, cargada con import() como en las otras pantallas. Nunca
 * un FileReader suelto: el archivo crudo no entra al pedido. */
const aDataUrl = async (f: File): Promise<string> => {
  const { normalizarImagen } = await import("@/lib/entrada-de-imagen");
  return (await normalizarImagen(f, f.name)).dataUrl;
};

/** La imagen que se enseña y de la que sale el JPG: el arte ya trabajado en el
 *  estudio si lo hay; si no, la imagen como llegó. */
function imagenDeRenglon(r: RenglonDeVentana): string | null {
  const e = r.eleccion;
  if (e && esArteIncrustado(e.logoNombre)) return e.logoNombre;
  if (e && esArteIncrustado(e.logo)) return e.logo;
  return r.imagen;
}

export type PropsDeLaVentanaDeSolicitudes = {
  abierta: boolean;
  onCerrar: () => void;
  /** Desde dónde se abrió: sólo cambia el texto de regreso. */
  origen?: "catalogo" | "resumen" | undefined;
};

export function VentanaDeSolicitudes({ abierta, onCerrar, origen = "catalogo" }: PropsDeLaVentanaDeSolicitudes) {
  if (!abierta || typeof document === "undefined") return null;
  return createPortal(<Ventana onCerrar={onCerrar} origen={origen} />, document.body);
}

function Ventana({ onCerrar, origen }: { onCerrar: () => void; origen: "catalogo" | "resumen" }) {
  const { encabezado: e } = usePedido();
  const [renglones, setRenglones] = useState<RenglonDeVentana[]>([]);
  const [cargado, setCargado] = useState(false);
  const [vista, setVista] = useState<Vista>({ que: "lista" });
  const [instalada, setInstalada] = useState<boolean | undefined>(undefined);
  const [enviando, setEnviando] = useState(false);
  const [confirmacion, setConfirmacion] = useState(false);
  const [intento, setIntento] = useState(false);
  const [aviso, setAviso] = useState("");
  const vivos = useRef(renglones);
  vivos.current = renglones;

  /* Lo que quedó de la vez pasada (a medias o pendiente de enviar) vuelve. */
  useEffect(() => {
    let vivo = true;
    void leerLote().then((previos) => {
      if (!vivo) return;
      setRenglones(previos.length ? previos : [renglonNuevo(TECNICA_POR_OMISION)]);
      setCargado(true);
    });
    return () => {
      vivo = false;
    };
  }, []);
  useEffect(() => {
    if (!cargado) return;
    /* Un renglón vacío no es nada que guardar. */
    void guardarLote(renglones.filter((r) => r.nombre.trim() || r.imagen || r.eleccion));
  }, [renglones, cargado]);

  /* ¿El punto de venta ya tiene instalada la solicitud? */
  useEffect(() => {
    if (!URL_DEL_BRIDGE) return;
    let vivo = true;
    fetch(`${URL_DEL_BRIDGE.replace(/\/+$/, "")}/erp/capacidades`, { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => vivo && setInstalada(solicitudInstalada(c)))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, []);

  /* El JPG del NT de cada renglón con imagen, en cuanto la hay o cambia. */
  useEffect(() => {
    for (const r of renglones) {
      const src = imagenDeRenglon(r);
      if (!src || r.jpg !== undefined) continue;
      const llave = r.llave;
      void imagenParaElNT(src)
        .then((jpg) => jpg)
        .catch(() => null)
        .then((jpg) =>
          setRenglones((rs) =>
            rs.map((x) => (x.llave === llave && x.jpg === undefined && imagenDeRenglon(x) === src ? { ...x, jpg } : x)),
          ),
        );
    }
  }, [renglones]);

  const comunes: ComunesDelLote = useMemo(() => {
    const clave = e.clienteClave.trim();
    return {
      cliente: { clave, nombre: e.cliente.trim(), esMostrador: !clave || !e.cliente.trim() },
      celular: e.telefono ?? "",
      correo: e.correo ?? "",
      sucursal: sucursalDelEnvio(),
      agente: agenteDeLaSesion(),
      usuario: usuarioDeLaSesion(),
    };
  }, [e.clienteClave, e.cliente, e.telefono, e.correo]);

  const plan = useMemo(() => planDelLote(renglones, comunes), [renglones, comunes]);
  const resumen = useMemo(() => resumenDelLote(renglones), [renglones]);
  /* Los completos, aunque falte lo del cliente: el botón dice cuántos irían. */
  const completos = renglones.filter(
    (r) => r.envio.estado !== "enviada" && r.envio.estado !== "enviando" && faltasDelRenglon(r, comunes).length === 0,
  ).length;

  const parchar = (llave: string, p: Partial<RenglonDeVentana>) =>
    setRenglones((rs) => rs.map((r) => (r.llave === llave ? { ...r, ...p } : r)));

  const parcharEleccion = (llave: string, p: Partial<Eleccion>) =>
    setRenglones((rs) =>
      rs.map((r) => {
        if (r.llave !== llave) return r;
        const base: Eleccion = r.eleccion ?? { ...ELECCION_INICIAL, modo: "imagen", tipo: r.tecnica };
        const eleccion = { ...base, ...p };
        const antes = imagenDeRenglon(r);
        const sig: RenglonDeVentana = {
          ...r,
          eleccion,
          ...(typeof p.descripcion === "string" ? { nombre: nombreAcotado(p.descripcion) } : {}),
          ...(typeof p.tipo === "string" && p.tipo ? { tecnica: p.tipo } : {}),
        };
        if (!sig.imagen && esArteIncrustado(eleccion.logoNombre)) sig.imagen = eleccion.logoNombre;
        return imagenDeRenglon(sig) !== antes ? { ...sig, jpg: undefined } : sig;
      }),
    );

  /** Una o varias imágenes: la primera a ESTE renglón si está vacío; las demás a
   *  renglones vacíos o nuevos. */
  const llegan = (imagenes: string[], llave: string | null) => {
    if (!imagenes.length) return;
    setRenglones((rs) => {
      const cola = [...imagenes];
      let base = rs;
      const este = llave ? rs.find((r) => r.llave === llave) : undefined;
      if (este && este.envio.estado !== "enviada") {
        const img = cola.shift()!;
        base = rs.map((r) => (r.llave === llave ? { ...r, imagen: img, eleccion: undefined, jpg: undefined } : r));
      }
      const rep = repartirImagenes(base, cola, TECNICA_POR_OMISION);
      if (rep.sobran) setAviso(`Caben ${MAXIMO_DE_RENGLONES} solicitudes por ventana: ${rep.sobran} imagen(es) no entraron.`);
      return rep.renglones;
    });
  };
  const deArchivos = async (fs: FileList | null, llave: string) => {
    const lista = [...(fs ?? [])].filter((f) => f.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name)).slice(0, 8);
    if (!lista.length) return;
    try {
      llegan(await Promise.all(lista.map(aDataUrl)), llave);
    } catch {
      setAviso("No se pudo abrir la imagen. Prueba con otra.");
    }
  };

  const enviar = async (soloLlave?: string) => {
    setIntento(true);
    if (enviando) return;
    const p = planDelLote(vivos.current, comunes);
    if (p.delCliente.length || !p.seMandan.length) return;
    setEnviando(true);
    try {
      const fin = await enviarLote(vivos.current, comunes, {
        instalada,
        ...(soloLlave ? { soloLlave } : {}),
        alCambiar: (llave, envio) => parchar(llave, { envio }),
      });
      /* «Solicitudes de hoy»: sólo código, nombre del logotipo, sucursal y hora. */
      try {
        let hoy = JSON.parse(localStorage.getItem(LLAVE_SOLICITUDES_DE_HOY) ?? "[]") as SolicitudDeHoy[];
        for (const r of fin)
          if (r.envio.estado === "enviada" && p.seMandan.includes(r.llave))
            hoy = anotarSolicitudDeHoy(hoy, {
              al: new Date().toISOString(),
              codigo: r.envio.codigo,
              nombre: r.nombre.trim(),
              sucursal: comunes.sucursal,
            });
        localStorage.setItem(LLAVE_SOLICITUDES_DE_HOY, JSON.stringify(hoy));
      } catch {
        /* La bitácora local es cortesía: sin ella la solicitud ya entró igual. */
      }
      if (fin.some((r) => r.envio.estado === "enviada" && p.seMandan.includes(r.llave))) setConfirmacion(true);
    } finally {
      setEnviando(false);
    }
  };

  /** Las que ya tienen código salen de la lista; lo demás se queda. */
  const soltarEnviadas = () => {
    setConfirmacion(false);
    setIntento(false);
    setRenglones((rs) => {
      const quedan = rs.filter((r) => r.envio.estado !== "enviada");
      return quedan.length ? quedan : [renglonNuevo(TECNICA_POR_OMISION)];
    });
  };

  const enAjuste = vista.que === "ajustar" ? renglones.find((r) => r.llave === vista.llave) : undefined;

  if (confirmacion && resumen.hayCodigos) {
    const una = resumen.enviadas.length === 1 ? resumen.enviadas[0] : undefined;
    const sinSalir = renglones.length - resumen.enviadas.length;
    return (
      <div className="telon telon--envio" data-estado="listo" data-testid="solicitudes-confirmacion">
        <span className="telon__luz" aria-hidden="true" />
        <div className="telon__centro">
          <div aria-hidden="true" className="envio__marca">
            <MarcaEnPiezas />
          </div>
          <span className="telon__hilo" aria-hidden="true" />
          <div role="status" className="envio__bloque">
            <p className="envio__titulo">{una ? "Solicitud enviada" : `${resumen.enviadas.length} solicitudes enviadas`}</p>
            {una ? (
              <>
                <p className="envio__mensaje">Código del logotipo «{una.nombre}»</p>
                <p className="envio__folio font-mono" data-testid="solicitud-codigo-grande">
                  {una.codigo}
                </p>
              </>
            ) : (
              <ul className="solicitudes__codigos" data-testid="solicitudes-codigos">
                {resumen.enviadas.map((s) => (
                  <li key={s.llave}>
                    <span className="solicitudes__codigo font-mono" data-testid="solicitud-codigo-grande">
                      {s.codigo}
                    </span>
                    <span className="solicitudes__codigo-nombre">{s.nombre}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="envio__mensaje">
              {COBRO_PENDIENTE}
              {sinSalir > 0 ? ` Quedan ${sinSalir} sin enviar en esta ventana.` : ""}
            </p>
          </div>
          <div className="envio__acciones">
            <button type="button" className="envio__boton touch" data-testid="solicitudes-otra" onClick={soltarEnviadas}>
              <Plus className="size-5" aria-hidden="true" />
              {sinSalir > 0 ? "Ver las que faltan" : "Otra solicitud"}
            </button>
            <button
              type="button"
              className="envio__boton envio__boton--suave touch"
              data-testid="solicitudes-listo"
              onClick={() => {
                soltarEnviadas();
                onCerrar();
              }}
            >
              {origen === "resumen" ? "Volver al resumen" : "Volver al catálogo"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="solicitudes" data-testid="ventana-de-solicitudes" data-origen={origen} data-vista={vista.que} role="dialog" aria-modal="true" aria-label="Solicitud de logotipo">
      <div className="solicitudes__hoja">
        <header className="solicitudes__cabeza">
          <button
            type="button"
            className="tela-boton-hilo"
            data-variante="suave"
            data-testid="solicitudes-cerrar"
            onClick={() => (vista.que === "lista" ? onCerrar() : setVista({ que: "lista" }))}
          >
            {vista.que === "lista" ? <X className="size-5" aria-hidden /> : <ArrowLeft className="size-5" aria-hidden />}
            {vista.que === "lista" ? "Cerrar" : "Volver a la lista"}
          </button>
          <div className="min-w-0">
            <h2 className="solicitudes__titulo">SOLICITUD DE LOGOTIPO</h2>
            <p className="solicitudes__sub">
              No es un pedido: se manda a Diseño y regresa el código del logotipo.
            </p>
          </div>
        </header>

        {vista.que === "cliente" && (
          <ANombreDeQuien onListo={() => setVista({ que: "lista" })} onAtras={() => setVista({ que: "lista" })} />
        )}

        {vista.que === "qr" && (
          <LlegaDelCelular
            enLinea
            onCerrar={() => setVista({ que: "lista" })}
            onRecibido={(dataUrl) => {
              /* La primera cae en el renglón que la pidió; las siguientes del
               * mismo código, en renglones vacíos o nuevos. */
              const llave = vista.llave;
              llegan([dataUrl], llave && !vivos.current.find((r) => r.llave === llave)?.imagen ? llave : null);
            }}
          />
        )}

        {vista.que === "ajustar" && enAjuste && (
          <LogoSinPrenda
            el={
              enAjuste.eleccion ?? {
                ...ELECCION_INICIAL,
                modo: "imagen",
                tipo: enAjuste.tecnica,
                ...(enAjuste.imagen
                  ? { logo: CLAVE_ARTE_DEL_CLIENTE, logoNombre: enAjuste.imagen, arteDelCliente: true }
                  : {}),
              }
            }
            lugar="Sin prenda (solicitud de logotipo)"
            parchar={(p) => parcharEleccion(enAjuste.llave, p)}
            onListo={() => setVista({ que: "lista" })}
            onSinLogotipo={() => setVista({ que: "lista" })}
          />
        )}

        {vista.que === "lista" && (
          <>
            {instalada === false && (
              <p className="solicitudes__aviso" data-testid="solicitudes-sin-instalar" role="status">
                Falta instalar la solicitud de logotipo en el punto de venta. Lo que captures se queda
                guardado en esta tablet y se envía con «Reintentar» cuando esté instalada.
              </p>
            )}
            {aviso && (
              <p className="solicitudes__aviso" role="status">
                {aviso}
              </p>
            )}
            <ol className="solicitudes__lista">
              {renglones.map((r, i) => (
                <Renglon
                  key={r.llave}
                  r={r}
                  n={i + 1}
                  comunes={comunes}
                  marcar={intento}
                  ocupado={enviando}
                  unico={renglones.length === 1}
                  onNombre={(nombre) =>
                    setRenglones((rs) =>
                      rs.map((x) =>
                        x.llave === r.llave
                          ? { ...x, nombre, ...(x.eleccion ? { eleccion: { ...x.eleccion, descripcion: nombre } } : {}) }
                          : x,
                      ),
                    )
                  }
                  onTecnica={(tecnica) =>
                    parchar(r.llave, { tecnica, ...(r.eleccion ? { eleccion: { ...r.eleccion, tipo: tecnica } } : {}) })
                  }
                  onArchivos={(fs) => void deArchivos(fs, r.llave)}
                  onQr={() => setVista({ que: "qr", llave: r.llave })}
                  onAjustar={() => setVista({ que: "ajustar", llave: r.llave })}
                  onEleccion={(p) => parcharEleccion(r.llave, p)}
                  onQuitar={() =>
                    setRenglones((rs) => {
                      const quedan = rs.filter((x) => x.llave !== r.llave);
                      return quedan.length ? quedan : [renglonNuevo(TECNICA_POR_OMISION)];
                    })
                  }
                  onReintentar={() => void enviar(r.llave)}
                />
              ))}
            </ol>
            <button
              type="button"
              className="solicitudes__agregar"
              data-testid="solicitudes-agregar"
              disabled={renglones.length >= MAXIMO_DE_RENGLONES || enviando}
              onClick={() => setRenglones((rs) => [...rs, renglonNuevo(TECNICA_POR_OMISION)])}
            >
              <Plus className="size-5" aria-hidden /> Agregar otra
            </button>

            <section className="solicitudes__comunes" data-testid="solicitudes-comunes" aria-label="Para todas las solicitudes">
              <h3 className="solicitudes__etiqueta">Para {renglones.length > 1 ? "todas" : "la solicitud"}</h3>
              <dl className="solicitudes__datos">
                <div>
                  <dt>A nombre de</dt>
                  <dd data-testid="solicitudes-cliente">{comunes.cliente.esMostrador ? "Sin capturar" : comunes.cliente.nombre}</dd>
                </div>
                <div>
                  <dt>Autoriza el diseño por</dt>
                  <dd className="font-mono">{comunes.celular || comunes.correo || "Sin capturar"}</dd>
                </div>
                <div>
                  <dt>Sucursal · agente</dt>
                  <dd className="font-mono">
                    {comunes.sucursal} · {comunes.agente}
                  </dd>
                </div>
                <div>
                  <dt>Cobro</dt>
                  <dd data-testid="solicitudes-cobro">
                    {COBRO_PENDIENTE} <span className="solicitudes__marca">Por confirmar</span>
                  </dd>
                </div>
              </dl>
              {plan.delCliente.length > 0 && (
                <div className="solicitudes__falta-cliente" data-testid="solicitudes-falta-cliente">
                  {plan.delCliente.map((f) => (
                    <p key={f}>{f}</p>
                  ))}
                  <button type="button" className="tela-boton-hilo" data-testid="solicitudes-capturar-cliente" onClick={() => setVista({ que: "cliente" })}>
                    Capturar a nombre de quién
                  </button>
                </div>
              )}
            </section>

            <footer className="solicitudes__pie">
              <p className="solicitudes__cuenta" role="status">
                {plan.seQuedan.length > 0 && completos > 0
                  ? `${plan.seQuedan.length} incompleta(s) no se envían; se quedan aquí.`
                  : resumen.pendientes > 0
                    ? `${resumen.pendientes} pendiente(s) de enviar, guardadas en esta tablet.`
                    : ""}
              </p>
              <button
                type="button"
                className="tela-boton-hilo solicitudes__enviar"
                data-testid="solicitudes-enviar"
                data-avanza="si"
                disabled={enviando || completos === 0}
                onClick={() => void enviar()}
              >
                <Send className="size-5" aria-hidden />
                {enviando ? "Enviando…" : textoDeEnviar(Math.max(1, completos))}
              </button>
            </footer>
          </>
        )}
      </div>
    </div>
  );
}

function Renglon({
  r,
  n,
  comunes,
  marcar,
  ocupado,
  unico,
  onNombre,
  onTecnica,
  onArchivos,
  onQr,
  onAjustar,
  onEleccion,
  onQuitar,
  onReintentar,
}: {
  r: RenglonDeVentana;
  n: number;
  comunes: ComunesDelLote;
  marcar: boolean;
  ocupado: boolean;
  unico: boolean;
  onNombre: (s: string) => void;
  onTecnica: (t: string) => void;
  onArchivos: (fs: FileList | null) => void;
  onQr: () => void;
  onAjustar: () => void;
  onEleccion: (p: Partial<Eleccion>) => void;
  onQuitar: () => void;
  onReintentar: () => void;
}) {
  const subir = useRef<HTMLInputElement>(null);
  const foto = useRef<HTMLInputElement>(null);
  const faltas = faltasDelRenglon(r, comunes);
  const img = imagenDeRenglon(r);
  const fijo = r.envio.estado === "enviada" || r.envio.estado === "enviando";
  const tocado = Boolean(r.nombre.trim() || r.imagen);
  const a = r.eleccion?.arte;
  return (
    <li className="solicitudes__renglon" data-testid="solicitud-renglon" data-estado={r.envio.estado} data-completo={faltas.length === 0 ? "si" : "no"}>
      <span className="solicitudes__numero font-mono" aria-hidden>
        {String(n).padStart(2, "0")}
      </span>
      <div className="solicitudes__cuerpo">
        <label className="solicitudes__campo">
          <span className="solicitudes__etiqueta">Nombre del logotipo</span>
          <input
            type="text"
            data-testid="solicitud-nombre"
            className="solicitudes__nombre"
            value={r.nombre}
            maxLength={NOMBRE_MAXIMO}
            disabled={fijo}
            autoComplete="off"
            placeholder="Como lo va a buscar el cliente"
            onChange={(ev) => onNombre(nombreAcotado(ev.target.value.toUpperCase()))}
          />
          <small className="solicitudes__conteo font-mono">
            {r.nombre.length}/{NOMBRE_MAXIMO}
          </small>
        </label>

        <div className="solicitudes__fila">
          <div className="solicitudes__imagen" data-testid="solicitud-imagen" data-hay={img ? "si" : "no"}>
            {img ? <img src={img} alt={`Logotipo ${r.nombre || n}`} /> : <span>Sin imagen</span>}
          </div>
          {!fijo && (
            <div className="solicitudes__acciones">
              <input
                ref={subir}
                type="file"
                accept={ACCEPT_DE_ARCHIVO}
                multiple
                hidden
                data-testid="solicitud-archivo"
                onChange={(ev) => {
                  onArchivos(ev.target.files);
                  ev.target.value = "";
                }}
              />
              <input
                ref={foto}
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                data-testid="solicitud-foto-archivo"
                onChange={(ev) => {
                  onArchivos(ev.target.files);
                  ev.target.value = "";
                }}
              />
              <button type="button" className="tela-boton-hilo" data-variante="suave" data-testid="solicitud-subir" onClick={() => subir.current?.click()}>
                <Upload className="size-5" aria-hidden /> Subir
              </button>
              <button type="button" className="tela-boton-hilo" data-variante="suave" data-testid="solicitud-foto" onClick={() => foto.current?.click()}>
                <Camera className="size-5" aria-hidden /> Foto
              </button>
              <button type="button" className="tela-boton-hilo" data-variante="suave" data-testid="solicitud-qr" onClick={onQr}>
                <QrCode className="size-5" aria-hidden /> Del celular
              </button>
              <button type="button" className="tela-boton-hilo" data-variante={img ? undefined : "suave"} data-testid="solicitud-ajustar" onClick={onAjustar}>
                <SlidersHorizontal className="size-5" aria-hidden /> Ajustar
              </button>
            </div>
          )}
        </div>

        {!fijo && (
          <fieldset className="solicitudes__tecnicas">
            <legend className="solicitudes__etiqueta">Técnica</legend>
            {TECNICAS_CON_DIGITALIZACION.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={r.tecnica === t}
                data-testid="solicitud-tecnica"
                className="tela-boton-hilo"
                data-variante={r.tecnica === t ? undefined : "suave"}
                onClick={() => onTecnica(t)}
              >
                {r.tecnica === t && <Check className="size-4" aria-hidden />}
                {t}
              </button>
            ))}
          </fieldset>
        )}

        {a?.anchoCm && a.altoCm ? (
          <p className="solicitudes__medida font-mono" data-testid="solicitud-medida">
            {medidaConRotulos({ ancho: a.anchoCm, largo: a.altoCm })}
          </p>
        ) : null}

        {/* La tela de muestra que el NT exige: sugerida, se confirma aquí. */}
        {!fijo && r.eleccion && img && (
          <DatosDelAltaNt
            eleccion={{ ...r.eleccion, descripcion: r.nombre }}
            tipoLogo={tecnicaDelCompilador(r.tecnica)}
            prenda={{ sku: "" }}
            nombreSugerido={r.nombre}
            onCambio={onEleccion}
          />
        )}

        {r.envio.estado === "borrador" && faltas.length > 0 && (tocado || marcar) && (
          <ul className="solicitudes__faltas" data-testid="solicitud-faltas">
            {faltas.map((f) => (
              <li key={f.que} data-paso={f.paso} data-testid="solicitud-falta">
                {f.que}
              </li>
            ))}
          </ul>
        )}

        {r.envio.estado === "enviando" && (
          <p className="solicitudes__estado" role="status" data-testid="solicitud-enviando">
            Enviando…
          </p>
        )}
        {r.envio.estado === "enviada" && (
          <p className="solicitudes__entro" role="status">
            <span className="solicitudes__etiqueta">Código del logotipo</span>
            <span className="solicitudes__codigo font-mono" data-testid="solicitud-codigo">
              {r.envio.codigo}
            </span>
          </p>
        )}
        {(r.envio.estado === "pendiente" || r.envio.estado === "rechazada") && (
          <div className="solicitudes__pendiente" role="alert" data-testid={`solicitud-${r.envio.estado}`}>
            <p>{r.envio.motivo}</p>
            {r.envio.estado === "rechazada" && r.envio.detalles.map((d) => <p key={d}>{d}</p>)}
            <button type="button" className="tela-boton-hilo" data-testid="solicitud-reintentar" disabled={ocupado || faltas.length > 0} onClick={onReintentar}>
              <RotateCw className="size-5" aria-hidden /> Reintentar
            </button>
          </div>
        )}
      </div>
      {!fijo && !(unico && !tocado) && (
        <button type="button" className="solicitudes__quitar" data-testid="solicitud-quitar" aria-label={`Quitar la solicitud ${n}`} onClick={onQuitar}>
          <Trash2 className="size-5" aria-hidden />
        </button>
      )}
    </li>
  );
}
