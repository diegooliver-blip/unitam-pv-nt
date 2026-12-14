import { useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";
import {
  BadgeCheck,
  ChevronDown,
  History,
  ImageOff,
  Library,
  Loader2,
  QrCode,
  Search,
  Upload,
} from "lucide-react";
import { guardarReciente, leerRecientes } from "@/lib/bordado";
import { hayNombreParaBuscar, nombreDeLogo, urlArteLogo } from "@/lib/logos-norte-url";
import {
  buscarLogotipos,
  logotiposDelCliente,
  type LogotipoDelIndice,
} from "@/server/logotipos/catalogo";
import { precargarDetector } from "@/lib/vector/detector-logotipo-navegador";
import { ACCEPT_DE_ARCHIVO } from "@/lib/formato-para-el-erp";
import { ClaveDeLogo } from "@/components/flujo/paso3/ClaveDeLogo";
import "./portal/logotipo-tela.css";
import "@/components/flujo/paso3/logotipo-guiado.css";
import { EstadoVacio } from "@/components/estados/EstadoVacio";
import { usePedido } from "@/lib/pedido-erp";
import { useNivelAtras } from "@/lib/atras";
import {
  useLogotiposDelCliente,
  useLogotiposEnSucursales,
  useUsoDeLogotiposDelCliente,
} from "@/lib/erp/bridge-cliente";
import { ordenarPorUltimoUso, textoDeUso, ultimoALaVista } from "@/lib/erp/historial-de-logotipos";
import {
  SUCURSAL_DEL_INDICE,
  type EleccionDelOriginal,
  type Recodificar,
} from "@/lib/erp/recodificacion";
import {
  alcanceDeConsulta,
  avisoSinLogotiposDe,
  estadoEnLaSucursal,
  ETIQUETA_TODAS_LAS_SUCURSALES,
  logotiposALaVista,
  LogotipoEnSucursal,
  TODAS_LAS_SUCURSALES_POR_OMISION,
} from "@/lib/erp/logotipos-por-sucursal";
import { z } from "zod";
import { AvisoDeRecodificacion } from "./AvisoDeRecodificacion";
import { DigitalizacionesPorSucursal } from "./DigitalizacionesPorSucursal";
import { MiniaturaDeLogo } from "./MiniaturaDeLogo";
import { urlImagenDelNt } from "@/lib/erp/imagen-del-nt";

/* Con bridge, todo logotipo puede tener imagen en el NT aunque el índice diga
 * «sin arte» en el blob (2026-10-19, `imagen-del-nt.ts`). */
const hayImagenesDelNt = urlImagenDelNt("LN1") !== null;

const norm = (s: string) => s.trim().toUpperCase();

/* ═══════════════════════════════════════════════════════════════════════════
 * ¿DE DÓNDE SALE EL LOGOTIPO? · la primera decisión del bordado
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * QUÉ ERA. Un campo de búsqueda con el placeholder «IMSS, PEMEX, TELCEL,
 * clave…», una fila de chips de recientes, y abajo dos botones de 11 px con
 * borde punteado: «Desde el celular» y «Desde esta tablet». Cuatro cosas mal, y
 * ninguna es de gusto:
 *
 *   1. EL ORDEN ESTABA AL REVÉS. Lo primero de la pantalla era el buscador del
 *      índice completo —28 000 logotipos— que es el camino MENOS frecuente en
 *      mostrador, y lo último eran las dos maneras reales en que llega un
 *      logotipo nuevo. Se empezaba por el caso raro.
 *
 *   2. LOS LOGOTIPOS QUE EL CLIENTE YA TIENE ESTABAN EN UNA CAJITA VERDE con
 *      un rótulo de 11 px, encima del buscador, como si fueran un aviso. Son
 *      el camino más rápido que existe —cero escritura, un toque, ya
 *      digitalizado, sin cargo— y se leían como una nota al margen.
 *
 *   3. LOS DOS CAMINOS NUEVOS PESABAN LO MISMO Y NO ES CIERTO. Casi todo arte
 *      nuevo llega del celular del cliente, porque el cliente trae su logo en
 *      el teléfono, no en una USB. El QR es la ruta principal y estaba
 *      empatada con el explorador de archivos de la tablet.
 *
 *   4. EL CARGO DE DIGITALIZACIÓN ESTABA DESPUÉS DE LOS BOTONES, en gris de
 *      11 px. Es un cargo real —$160.00 con IVA en región de 16 %— y se
 *      enteraba después de haber elegido.
 *
 * QUÉ ES AHORA. El mismo orden que la conversación real del mostrador:
 * «¿ya nos habías traído tu logo?» → «¿lo traes en el celular?» → y al final,
 * chiquito, el índice de la casa para quien ya sabe la clave.
 */

export function DeDondeSale({
  cliente,
  sucursal,
  onDelCatalogo,
  onDelCelular,
  onDeLaTablet,
  onVariosDeLaTablet,
  noSePudoLeer = null,
  leyendoArchivo = false,
  qrEscuchando = false,
}: {
  /** El código del QR sigue abierto detrás (se vino por «Otra forma de
   *  subirlo», 2026-11-25): la burbuja lo dice y lo reabre igual. */
  qrEscuchando?: boolean;
  /** El nombre con el que se buscan los logotipos que ya son suyos. */
  cliente: string;
  /** Decide la tasa de IVA, y la tasa decide el cargo que se enseña. */
  sucursal: string;
  onDelCatalogo: (
    clave: string,
    nombre: string,
    recodificar?: Recodificar | null,
    original?: EleccionDelOriginal,
  ) => void;
  onDelCelular: () => void;
  /** El archivo tal como lo entrega el explorador. Quien recibe lo lee. */
  onDeLaTablet: (f: File | undefined) => void;
  /** v46 · lote: se eligieron 2 o más archivos a la vez (hasta 8). */
  onVariosDeLaTablet?: ((fs: File[]) => void) | undefined;
  /** Por qué no se pudo abrir el último archivo elegido, si no se pudo. */
  noSePudoLeer?: string | null;
  /** El archivo elegido se está abriendo (un HEIC o un PDF tardan). */
  leyendoArchivo?: boolean;
}) {
  /* EL DETECTOR SE PRECARGA AL ABRIR «DE DÓNDE SALE»: el modelo y el wasm
   * tardan en llegar, y cuando la foto entre ya tienen que estar cargando.
   * Idempotente y nunca lanza. */
  useEffect(() => {
    precargarDetector();
    /* Y EL WORKER DEL PIPELINE, que es donde de verdad corre (2026-10-21). */
    void import("@/lib/vector/pipeline-en-worker").then((m) => m.precalentarWorker());
  }, []);
  const [q, setQ] = useState("");
  const [filas, setFilas] = useState<LogotipoDelIndice[]>([]);
  const [suyos, setSuyos] = useState<LogotipoDelIndice[] | null>(null);
  const [cargando, setCargando] = useState(false);
  /* El índice vive en el servidor: si no contesta, se dice que no se pudo
   * consultar, no «sin resultados» —serían dos cosas distintas—. */
  const [sinIndice, setSinIndice] = useState(false);
  const [recientes, setRecientes] = useState<string[]>([]);
  /* El índice de la casa arranca cerrado. Son 28 000 logotipos y en mostrador
   * se abre cuando alguien ya sabe qué clave busca; tenerlo abierto ponía un
   * campo de texto vacío como primera cosa de la pantalla. */
  const [verIndice, setVerIndice] = useState(false);
  const archivo = useRef<HTMLInputElement | null>(null);
  /* GUIADO (Diego, 2026-12-02): al elegir «De los que ya existen» las otras dos
   * maneras y el último logotipo se pliegan; el buscador entra y toma el foco.
   * «Atrás» (flecha o navegador) cierra el buscador y regresan las tres. */
  const buscador = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (!verIndice) return;
    const id = window.setTimeout(() => buscador.current?.focus({ preventScroll: true }), 180);
    return () => window.clearTimeout(id);
  }, [verIndice]);
  useNivelAtras({ profundidad: 5, puede: () => verIndice, volver: () => setVerIndice(false) });

  useEffect(() => setRecientes(leerRecientes()), []);

  /* Los logotipos que ya existen a nombre de este cliente. Lo único que se
   * pregunta es si hay un nombre que buscar: que el cliente venga o no de la
   * base del ERP no cambia el resultado —el emparejamiento es por nombre
   * exacto— y durante mucho tiempo sí cambió la pantalla. */
  useEffect(() => {
    if (!hayNombreParaBuscar(cliente)) {
      setSuyos(null);
      return;
    }
    let vivo = true;
    logotiposDelCliente({ data: { cliente: cliente.slice(0, 200) } })
      .then((r) => vivo && setSuyos(r.filas))
      /* Sin servidor no se sabe si tiene: no se afirma que no tiene. */
      .catch(() => vivo && setSuyos(null));
    return () => {
      vivo = false;
    };
  }, [cliente]);

  useEffect(() => {
    if (q.trim().length < 2) {
      setFilas([]);
      setSinIndice(false);
      return;
    }
    let vivo = true;
    setCargando(true);
    const id = window.setTimeout(() => {
      const propio = hayNombreParaBuscar(cliente) ? cliente.slice(0, 200) : undefined;
      buscarLogotipos({ data: { q: q.slice(0, 80), cliente: propio, limite: 30 } })
        .then((r) => {
          if (!vivo) return;
          setFilas(r.filas);
          setSinIndice(false);
        })
        .catch(() => {
          if (!vivo) return;
          setFilas([]);
          setSinIndice(true);
        })
        .finally(() => vivo && setCargando(false));
    }, 170);
    return () => {
      vivo = false;
      window.clearTimeout(id);
    };
  }, [q, cliente]);

  /* RECODIFICACIÓN (Diego, 2026-10-16): antes de aceptar un logotipo del
   * índice se revisa de qué sucursal es; si es de otra, se avisa y se cobra la
   * digitalización (`AvisoDeRecodificacion`). Los de esta sucursal pasan solos. */
  const [porConfirmar, setPorConfirmar] = useState<{
    clave: string;
    nombre: string;
    dueña: string | null;
  } | null>(null);
  /* `dueña`: la sucursal que el renglón del ERP ya trae (2026-12-14). Con ella
   * un logotipo de la propia sucursal entra normal aunque la ficha no llegue. */
  const elegirDelCatalogo = (clave: string, nombre: string, dueña: string | null = null) => {
    setRecientes(guardarReciente(clave));
    setPorConfirmar({ clave, nombre, dueña });
  };
  const otraSucursal = norm(SUCURSAL_DEL_INDICE) !== norm(sucursal);

  /* DE QUÉ SUCURSAL ES CADA LOGOTIPO (Diego, 2026-10-18). Con el bridge, el
   * buscador es el del NT (`Spu_solLogObtieneLogos` acción 3: 200 de esta
   * sucursal + 100 de las demás) y cada renglón dice su dueña y qué pasa si se
   * usa (`estadoEnLaSucursal`). Elegir una sucursal en «Ver las sucursales»
   * enseña sus digitalizaciones. Sin bridge, el índice de NORTE de siempre. */
  /* POR OMISIÓN SÓLO LA SUCURSAL PROPIA (Diego, 2026-12-14): el interruptor
   * «Todas las sucursales» nace apagado cada vez que se abre esta hoja y no se
   * guarda. Apagado, el bridge filtra por sucursal (`alcance=sucursal`) y se
   * enseñan sus digitalizaciones aun sin escribir nada; encendido, la rama
   * general del NT (propias + ajenas), cada una con su dueña. */
  const [todas, setTodas] = useState(TODAS_LAS_SUCURSALES_POR_OMISION);
  const [sucursalVista, setSucursalVista] = useState<string | null>(null);
  const termino = q.trim().slice(0, 15);
  const enVivo = useLogotiposEnSucursales(
    verIndice && (termino.length >= 2 || sucursalVista || !todas) ? termino : null,
    sucursalVista ?? sucursal,
    sucursalVista ? "sucursal" : alcanceDeConsulta(todas),
  );
  const vivos = useMemo(() => {
    const v = z.array(LogotipoEnSucursal).safeParse(enVivo.r?.datos);
    return v.success ? v.data : null;
  }, [enVivo.r]);
  const vivosVisibles = useMemo(
    () => (vivos ? logotiposALaVista(vivos, todas || Boolean(sucursalVista), sucursal) : []),
    [vivos, todas, sucursal, sucursalVista],
  );
  /* Sin ERP el índice es el de NORTE: apagado, sólo se enseña si ésa es la
   * sucursal del pedido. */
  const filasALaVista = todas || !otraSucursal ? filas : [];
  const sinPropios =
    !todas &&
    !sucursalVista &&
    !cargando &&
    !enVivo.cargando &&
    (vivos !== null
      ? vivosVisibles.length === 0
      : otraSucursal && !sinIndice && q.trim().length >= 2);

  /* HISTORIAL DE USO (Diego, 2026-10-15): con cliente registrado, sus
   * logotipos van del que usó más recientemente al más viejo, cada uno con su
   * último uso y cuántos pedidos (pvPedKitLog ⋈ pvpedidos.fechagen,
   * `historial-de-logotipos.ts`). Sin ERP o sin uso: «Sin uso registrado».
   * SÓLO EL ÚLTIMO (Diego, 2026-10-16): «deja que se vea solamente el último
   * logotipo que usó, no muestres todo el registro». Se enseña el primero de
   * `ordenarPorUltimoUso`; si ninguno tiene uso, el primero de su lista. Los
   * demás siguen en los datos y se encuentran en «De los que ya existen». */
  const { encabezado } = usePedido();
  const claveCliente = encabezado.registrado ? encabezado.clienteClave.trim() : "";
  const usos = useUsoDeLogotiposDelCliente(claveCliente || null).r?.datos ?? null;
  const suyosPorUso = useMemo(() => (suyos ? ordenarPorUltimoUso(suyos, usos) : []), [suyos, usos]);
  /* LOGOTIPOS QUE HA USADO (Diego, 2026-10-19: «no lo muestres en el
   * catálogo, muéstralo en la sección de logotipos»). Vivía en
   * `ComprasAnteriores` (2026-10-15). Aquí respeta el «solamente el último»
   * del 2026-10-16: el último sigue siendo lo único a la vista, y la lista
   * completa va en un desplegable cerrado. Sus logotipos del ERP
   * (`useLogotiposDelCliente`) más los que viajaron en sus pedidos sin estar
   * a su nombre, del último uso al más viejo. Tocar uno lo elige. */
  const logosDelErp = useLogotiposDelCliente(claveCliente || null).r?.datos ?? null;
  const [verUsados, setVerUsados] = useState(false);
  const usados = useMemo(() => {
    if (!usos && !logosDelErp) return [];
    const base = (logosDelErp ?? []).map((l) => ({
      clave: l.clave.trim(),
      descripcion: l.descripcion.trim(),
    }));
    const vistas = new Set(base.map((b) => b.clave.toUpperCase()));
    for (const u of usos ?? [])
      if (!vistas.has(u.clave.toUpperCase())) base.push({ clave: u.clave, descripcion: "" });
    return ordenarPorUltimoUso(base, usos);
  }, [usos, logosDelErp]);

  /* Uno solo a la vista: el último de los suyos o, si el índice por nombre no
   * trae ninguno, el último que ha usado. «Todavía no tiene» sólo cuando
   * ninguna de las dos fuentes trajo uno (`ultimoALaVista`). */
  const aLaVista = ultimoALaVista(suyosPorUso, usados);
  const ultimoSuyo = aLaVista ? [aLaVista.logo] : [];
  const yaTiene = aLaVista !== null;
  const pregunta = "¿Cómo nos pasa su logotipo?";

  return (
    <div data-testid="de-donde-sale">
      {/* SUBTÍTULO, NO SEGUNDA PREGUNTA: la pregunta en Playfair es la del
       * paso («¿Qué va en …?»); esta es cómo se contesta. */}
      {/* ESTUDIO LIMPIO (v44 · P6): la pregunta ya la hace el título del paso;
       * aquí queda como nombre accesible del grupo. */}
      <h3 className="sr-only">{pregunta}</h3>

      {/* ═══ CAMINO 2 · LAS TRES BURBUJAS ═══════════════════════════════════
       * «El pedido se cose»: una sola pregunta y tres burbujas que flotan, en
       * el ORDEN DE DIEGO (2026-10-15): 1) con QR desde el celular, 2) de los
       * logotipos que ya existen en la base, 3) desde esta computadora o
       * tablet. El celular va primero porque por ahí llega casi todo;
       * «Del catálogo» abre el índice de la casa (plegado abajo) y «Subir
       * archivo» abre el explorador de la tablet. Los testids de siempre
       * (`abrir-qr`, `ver-indice`, `abrir-archivo`) viven en las burbujas. */}
      <section className="mt-3.5 lg-caminos" data-camino={verIndice ? "indice" : "ninguno"}>
        <div
          className="tela-burbujas lt-burbujas lg-caminos__fila"
          role="group"
          aria-label={pregunta}
        >
          <TarjetaCamino
            data-testid="abrir-qr"
            icono={QrCode}
            etiqueta="1 · Con QR desde su celular"
            subtitulo={
              qrEscuchando
                ? "El QR sigue escuchando · toque para verlo"
                : "El cliente lo manda desde su celular"
            }
            data-escuchando={qrEscuchando ? "si" : "no"}
            className="lg-camino"
            data-plegado={verIndice ? "si" : "no"}
            tabIndex={verIndice ? -1 : undefined}
            onElegir={onDelCelular}
          />
          <TarjetaCamino
            data-testid="ver-indice"
            icono={Library}
            etiqueta="2 · De los que ya existen"
            subtitulo={
              recientes.length > 0
                ? `Busca en el catálogo · ${recientes.length} reciente${recientes.length > 1 ? "s" : ""}`
                : "Busca en el catálogo de logotipos"
            }
            aria-expanded={verIndice}
            className="lg-camino"
            data-elegido={verIndice ? "si" : "no"}
            onElegir={() => setVerIndice((v) => !v)}
          />
          <TarjetaCamino
            data-testid="abrir-archivo"
            icono={Upload}
            etiqueta="3 · Desde esta tablet"
            subtitulo={
              leyendoArchivo ? "Abriendo el archivo…" : "Sube un archivo de esta tablet/computadora"
            }
            disabled={leyendoArchivo}
            aria-busy={leyendoArchivo}
            className="lg-camino"
            data-plegado={verIndice ? "si" : "no"}
            tabIndex={verIndice ? -1 : undefined}
            onElegir={() => archivo.current?.click()}
          />
        </div>

        <input
          ref={archivo}
          type="file"
          accept={ACCEPT_DE_ARCHIVO}
          multiple={Boolean(onVariosDeLaTablet)}
          hidden
          onChange={(e) => {
            const fs = Array.from(e.target.files ?? []);
            if (fs.length > 1 && onVariosDeLaTablet) onVariosDeLaTablet(fs.slice(0, 8));
            else onDeLaTablet(fs[0]);
            /* Para que se pueda volver a elegir el mismo archivo. */
            e.target.value = "";
          }}
        />
        {/* Lo que no se pudo abrir se dice AQUÍ, donde se eligió: todavía no
         * hay arte en pantalla que pueda llevar el aviso. */}
        {noSePudoLeer && (
          <p
            role="alert"
            data-testid="no-se-pudo-leer"
            className="mt-2.5 rounded-xl border border-destructive/40 bg-destructive/8 px-3.5 py-2.5 text-[13px] leading-relaxed font-semibold text-destructive"
          >
            {noSePudoLeer}
          </p>
        )}
      </section>

      {/* ═══ CAMINO 1 · LOS QUE YA SON SUYOS ═══════════════════════════════
       * Es parte del origen 2 (los que ya existen en la base): un toque, ya
       * digitalizado, sin cargo nuevo y con la puntada idéntica a la del
       * pedido anterior. Desde el 2026-10-15 va debajo de las tres burbujas,
       * que siguen el orden de Diego. */}
      {!verIndice && (suyos !== null || yaTiene) && (
        <section className="mt-5">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold">
            <BadgeCheck
              className={`size-3.5 ${yaTiene ? "text-success" : "text-muted-foreground"}`}
              aria-hidden
            />
            <span className={yaTiene ? "text-success" : "text-muted-foreground"}>
              {yaTiene
                ? ultimoSuyo[0]?.esElMasReciente
                  ? `El último logotipo que usó ${cliente}`
                  : `Logotipo de ${cliente}`
                : "Este cliente todavía no tiene logotipos"}
            </span>
          </p>

          {yaTiene ? (
            <>
              <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
                Ya está digitalizado: un toque y queda igualito al pedido anterior,{" "}
                <b className="text-foreground">sin volver a cobrar la digitalización</b>.
                {aLaVista &&
                  aLaVista.cuantos > 1 &&
                  " ¿Otro suyo? Búsquelo en «De los que ya existen»."}
              </p>
              <ul className="mt-2.5 grid w-40 grid-cols-1 gap-2.5" data-testid="ultimo-logotipo">
                {ultimoSuyo.map((f, i) => (
                  <li
                    key={f.clave}
                    style={{ ["--i" as string]: String(Math.min(i, 9)) }}
                    className="brota"
                  >
                    <button
                      type="button"
                      onClick={() => elegirDelCatalogo(f.clave, f.descripcion)}
                      title={`${f.clave} · ${f.descripcion}`}
                      className="tarjeta-invita press w-full overflow-hidden rounded-2xl border-2 border-border bg-card p-1.5 text-left active:border-azure"
                    >
                      {("arte" in f && f.arte) || hayImagenesDelNt ? (
                        <img
                          src={urlArteLogo(f.clave)}
                          alt={f.descripcion}
                          loading="lazy"
                          onError={(ev) => {
                            (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                          }}
                          className="aspect-square w-full rounded-xl bg-white object-contain p-1"
                        />
                      ) : (
                        <span className="grid aspect-square w-full place-items-center rounded-xl bg-secondary">
                          <ImageOff className="size-4 text-muted-foreground" aria-hidden />
                        </span>
                      )}
                      <ClaveDeLogo clave={f.clave} className="mt-1 block truncate" />
                      <span className="block truncate px-0.5 pb-0.5 text-[11px] leading-tight text-muted-foreground">
                        {nombreDeLogo(f.clave, f.descripcion, "sin descripción")}
                      </span>
                      {claveCliente && (
                        <span
                          data-testid="uso-del-logotipo"
                          className="block px-0.5 pb-0.5 text-[10.5px] leading-tight text-muted-foreground"
                        >
                          {f.esElMasReciente && (
                            <b className="block font-semibold text-success">Último que usó</b>
                          )}
                          {textoDeUso(f)}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      )}

      {/* Todos los que ha usado, plegados (Diego, 2026-10-19). */}
      {!verIndice && claveCliente && usados.length > 0 && (
        <section className="mt-3" data-testid="logotipos-que-ha-usado">
          <button
            type="button"
            aria-expanded={verUsados}
            onClick={() => setVerUsados((v) => !v)}
            className="press inline-flex min-h-10 items-center gap-1.5 text-[13px] font-semibold text-primary"
            data-testid="ver-logotipos-usados"
          >
            <ChevronDown
              className={`size-4 transition-transform ${verUsados ? "rotate-180" : ""}`}
              aria-hidden
            />
            {usados.length === 1
              ? "Ver el logotipo que ha usado"
              : `Ver los ${usados.length} logotipos que ha usado`}
          </button>
          <div className="disclose" data-abierto={verUsados}>
            <div>
              <ul className="mt-1.5 grid gap-1">
                {usados.map((l) => (
                  <li key={l.clave}>
                    <button
                      type="button"
                      data-testid="logotipo-usado"
                      data-clave={l.clave}
                      tabIndex={verUsados ? 0 : -1}
                      onClick={() => elegirDelCatalogo(l.clave, l.descripcion)}
                      className="press flex min-h-10 w-full flex-wrap items-baseline gap-x-2 rounded-lg border border-border bg-card px-3 py-1.5 text-left text-xs active:border-azure"
                    >
                      <span className="font-mono font-bold tabular-nums text-primary">
                        {l.clave}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-semibold text-foreground">
                        {l.descripcion || "sin descripción"}
                      </span>
                      {l.esElMasReciente && (
                        <span className="font-semibold text-success">Último que usó</span>
                      )}
                      <span className="text-muted-foreground">{textoDeUso(l)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* ═══ CAMINO 3 · EL ÍNDICE DE LA CASA (lo abre «Del catálogo») ═══════
       * Cerrado. Es el camino de quien ya sabe la clave, no el de quien está
       * empezando: tenerlo abierto ponía un campo de texto vacío como primera
       * cosa de la pantalla. */}
      <section className="mt-5">
        <div className="disclose mt-2" data-abierto={verIndice}>
          <div>
            <label className="lg-buscador relative block" data-entra={verIndice ? "si" : "no"}>
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <span className="sr-only">Buscar un logotipo en el índice de UNITAM</span>
              <input
                ref={buscador}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="IMSS, PEMEX, TELCEL, o la clave…"
                className="w-full rounded-xl border-2 border-input bg-card py-2.5 pr-3.5 pl-10 text-sm outline-none focus:border-azure focus:ring-4 focus:ring-ring/20"
              />
            </label>

            <DigitalizacionesPorSucursal
              sucursalQuePide={sucursal}
              elegida={sucursalVista}
              onElegir={setSucursalVista}
            />

            {!sucursalVista && (
              <div
                className="mt-2.5 flex flex-wrap items-center gap-2"
                role="group"
                aria-label="De qué sucursal"
                data-testid="alcance-de-busqueda"
              >
                <span className="text-[13px] text-muted-foreground" data-testid="alcance-actual">
                  {todas ? (
                    "Logotipos de todas las sucursales"
                  ) : (
                    <>
                      Sólo los logotipos de <b className="text-foreground">{sucursal}</b>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={todas}
                  data-testid="todas-las-sucursales"
                  onClick={() => setTodas((v) => !v)}
                  className={`press min-h-11 rounded-xl border px-3 text-[13px] font-semibold ${
                    todas
                      ? "border-azure bg-azure-soft text-foreground"
                      : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  {ETIQUETA_TODAS_LAS_SUCURSALES}
                </button>
              </div>
            )}

            {sinPropios && (
              <p
                role="status"
                className="mt-2.5 text-[13px] text-muted-foreground"
                data-testid="sin-logotipos-de-la-sucursal"
              >
                {vivos !== null
                  ? avisoSinLogotiposDe(sucursal, termino)
                  : `No se pudieron consultar en el ERP los logotipos de ${sucursal}; el índice guardado es de ${SUCURSAL_DEL_INDICE}.`}{" "}
                <button
                  type="button"
                  onClick={() => setTodas(true)}
                  className="press min-h-11 font-semibold text-azure"
                >
                  Buscar en todas las sucursales
                </button>
              </p>
            )}

            {sucursalVista && (
              <p className="mt-2.5 text-[13px] text-muted-foreground" data-testid="viendo-sucursal">
                Digitalizaciones de <b className="text-foreground">{sucursalVista}</b>
                {termino.length >= 2 ? ` con «${termino}»` : ", las más recientes"}.{" "}
                <button
                  type="button"
                  onClick={() => setSucursalVista(null)}
                  className="press min-h-11 font-semibold text-azure"
                >
                  Buscar en todas
                </button>
              </p>
            )}

            {vivos !== null && !sinPropios && (
              <ul
                className="mt-2.5 grid max-h-[min(56vh,36rem)] content-start gap-2 overflow-y-auto rounded-xl border border-border p-2 xl:grid-cols-2"
                data-testid="logotipos-en-vivo"
              >
                {vivosVisibles.map((f, i) => {
                  const est = estadoEnLaSucursal(f, sucursal);
                  return (
                    <li
                      key={f.cveLogo}
                      className="brota"
                      style={{ ["--i" as string]: String(Math.min(i, 8)) }}
                    >
                      <button
                        type="button"
                        data-testid="logotipo-en-vivo"
                        data-estado={est.tipo}
                        onClick={() => elegirDelCatalogo(f.cveLogo, f.descripcion, f.cveSucursal)}
                        className="press flex w-full items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-left active:bg-azure-soft"
                      >
                        {/* Miniatura si la imagen está publicada; si no, lo dice
                         * (imágenes del NT: URL pendiente de Sistemas). */}
                        <MiniaturaDeLogo clave={f.cveLogo} />
                        <span className="min-w-0 flex-1">
                          <ClaveDeLogo clave={f.cveLogo} />
                          <span
                            data-testid="estado-en-sucursal"
                            className={`ml-1.5 rounded border px-1 text-[10.5px] font-semibold ${
                              est.tipo === "propio"
                                ? "border-success/50 text-success"
                                : est.tipo === "recodificacion"
                                  ? "border-warning/60 text-warning-foreground"
                                  : "border-destructive/40 text-destructive"
                            }`}
                          >
                            {est.etiqueta}
                            {est.tipo === "recodificacion" && " · recodificación"}
                          </span>
                          {f.tipoAlta === "R" && (
                            <span className="ml-1 text-[10.5px] text-muted-foreground">
                              (ya es recodificación)
                            </span>
                          )}
                          <span className="line-clamp-1 block text-[13px] font-semibold text-foreground">
                            {f.descripcion || "sin descripción"}
                          </span>
                          <span className="line-clamp-1 block text-[11px] text-muted-foreground">
                            {f.tipoLogo || "Tipo sin dato"} · {f.estatus}
                            {f.fechaAlta ? ` · alta ${f.fechaAlta}` : ""}
                            {est.tipo === "bloqueado" ? ` · ${est.motivo}` : ""}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
                {vivosVisibles.length === 0 && (
                  <li className="px-3 py-2.5 text-[13px] text-muted-foreground">
                    Sin logotipos con ese nombre o clave en esta selección.
                  </li>
                )}
              </ul>
            )}

            {recientes.length > 0 && q.trim().length < 2 && (
              <div className="mt-2.5">
                <p className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">
                  <History className="size-3" aria-hidden />
                  Recientes en esta tablet
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {recientes.map((c, i) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => elegirDelCatalogo(c, "")}
                      style={{ ["--i" as string]: String(Math.min(i, 8)) }}
                      className="brota press min-h-11 rounded-xl border border-border bg-card px-3 font-mono text-[13px] font-bold text-foreground"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(cargando || (enVivo.cargando && vivos === null)) && (
              <p
                role="status"
                aria-live="polite"
                className="mt-2.5 flex items-center gap-2 text-[13px] text-muted-foreground"
              >
                <svg viewBox="0 0 60 12" className="w-14 text-azure" aria-hidden>
                  <path
                    d="M2 6 H 58"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    className="puntada-corre"
                    style={{ ["--largo" as string]: "60" }}
                  />
                </svg>
                Buscando…
              </p>
            )}

            {vivos === null && filasALaVista.length > 0 && (
              <ul className="mt-2.5 grid max-h-[min(56vh,36rem)] content-start gap-2 overflow-y-auto rounded-xl border border-border p-2 xl:grid-cols-2">
                {filasALaVista.map((f, i) => (
                  <li
                    key={f.clave}
                    className="brota"
                    style={{ ["--i" as string]: String(Math.min(i, 8)) }}
                  >
                    <button
                      type="button"
                      onClick={() => elegirDelCatalogo(f.clave, f.descripcion)}
                      className="press flex w-full items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-left active:bg-azure-soft"
                    >
                      {f.arte || hayImagenesDelNt ? (
                        <MiniaturaDeLogo clave={f.clave} />
                      ) : (
                        <span
                          title="Este logotipo aún no tiene arte publicado"
                          className="grid h-20 w-28 shrink-0 place-items-center rounded-lg border border-dashed border-border bg-secondary"
                        >
                          <ImageOff className="size-3.5 text-muted-foreground" aria-hidden />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        {/* LA CLAVE, EN EL MISMO CHIP QUE EN TODO EL ESTUDIO (v40, 6-D).
                         * El buscador ya encuentra por clave (`buscarLogos`). */}
                        <ClaveDeLogo clave={f.clave} />
                        {otraSucursal && (
                          <span
                            data-testid="etiqueta-otra-sucursal"
                            title={`Del índice de ${SUCURSAL_DEL_INDICE}: se recodifica al usarlo`}
                            className="ml-1.5 rounded border border-border px-1 text-[10px] font-semibold text-muted-foreground"
                          >
                            Otra sucursal
                          </span>
                        )}
                        <span className="line-clamp-1 block text-[13px] font-semibold text-foreground">
                          {f.descripcion || "sin descripción"}
                        </span>
                        {/* El dueño solo se enseña cuando es el cliente que se está
                         * atendiendo: el servidor no manda nombres de terceros. */}
                        {f.delCliente && (
                          <span className="line-clamp-1 block text-[11px] text-muted-foreground">
                            {cliente}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {vivos === null && sinIndice && !cargando && (
              <p role="alert" className="mt-2.5 text-[13px] text-muted-foreground">
                No se pudo consultar el índice ahora. Vuelve a intentarlo, o sube el arte con el
                código de arriba.
              </p>
            )}

            {vivos === null &&
              !enVivo.cargando &&
              q.trim().length >= 2 &&
              !cargando &&
              !sinIndice &&
              !sinPropios &&
              filas.length === 0 && (
                <EstadoVacio
                  compacto
                  className="mt-2.5"
                  titulo="Sin resultados en el índice."
                  detalle="Si el cliente trae su arte, súbelo con el código de arriba."
                />
              )}
          </div>
        </div>
      </section>
      {porConfirmar && (
        <AvisoDeRecodificacion
          clave={porConfirmar.clave}
          sucursalQuePide={sucursal}
          lista={encabezado.lista}
          dueñaConocida={porConfirmar.dueña}
          onCancelar={() => setPorConfirmar(null)}
          onUsar={(recodificar, original) => {
            const p = porConfirmar;
            setPorConfirmar(null);
            onDelCatalogo(recodificar?.claveExistente || p.clave, p.nombre, recodificar, original);
          }}
        />
      )}
    </div>
  );
}

/* v53 · TARJETA DE CAMINO (Diego, 2026-12-03: «figuras amorfas, se ven
 * horribles»). Ya no es burbuja que flota: es una tarjeta sobria, del mismo
 * lenguaje que Logotipo · Texto (radio y sombra de la tela), con el ícono en
 * una placa teñida, título y una línea de pista. Elige al instante. */
function TarjetaCamino({
  etiqueta,
  subtitulo,
  icono: Icono,
  onElegir,
  className,
  ...resto
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "children"> & {
  etiqueta: string;
  subtitulo: string;
  icono: LucideIcon;
  onElegir: () => void;
}) {
  const ocupada = resto["aria-busy"] === true;
  return (
    <button
      type="button"
      {...resto}
      className={`lg-tarjeta ${className ?? ""}`}
      onClick={() => {
        if (!resto.disabled) onElegir();
      }}
    >
      <span className="lg-tarjeta__icono" aria-hidden="true">
        {ocupada ? (
          <Loader2 className="animate-spin" size={24} strokeWidth={1.8} />
        ) : (
          <Icono size={24} strokeWidth={1.8} />
        )}
      </span>
      <span className="lg-tarjeta__textos">
        <span className="lg-tarjeta__titulo">{etiqueta}</span>
        <span className="lg-tarjeta__pista">{subtitulo}</span>
      </span>
    </button>
  );
}
