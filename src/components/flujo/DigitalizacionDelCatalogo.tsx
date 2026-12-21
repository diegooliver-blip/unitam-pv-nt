import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, FileClock, Pencil, ScanLine, Trash2, Upload } from "lucide-react";
import type { SalidaDelPortal } from "@/components/erp/bordado/portal/PortalDelLogotipo";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { DatosDelAltaNt } from "./paso3/DatosDelAltaNt";
import { tecnicaDelCompilador } from "@/lib/tecnica-del-compilador";

/* EL ESTUDIO DEL LOGOTIPO SE BAJA APARTE (rendimiento, 2026-11-13): esta hoja
 * vive en el catálogo y el carrito, que se abren sin bordado; el estudio sólo
 * se baja al subir un logotipo suelto. */
const Logo = lazy(() => import("./paso3/Logo").then((m) => ({ default: m.Logo })));
/* La ventana de solicitudes usa `LogoSinPrenda` de este archivo: se baja aparte
 * y así no hay ciclo al cargar. */
const VentanaDeSolicitudes = lazy(() =>
  import("@/components/solicitudes/VentanaDeSolicitudes").then((m) => ({
    default: m.VentanaDeSolicitudes,
  })),
);
import { ELECCION_INICIAL, type Eleccion } from "@/lib/calculo";
import type { TamanoBordado } from "@/lib/bordado";
import { cargosDeDigitalizacion, TECNICAS_CON_DIGITALIZACION } from "@/lib/digitalizacion";
import {
  faltasDeSuelta,
  tamanoDeSuelta,
  type DigitalizacionSuelta,
  type ModoDigitalizacionSuelta,
} from "@/lib/digitalizacion-suelta";
import { POSICIONES, clavePosicion, estaDadaDeBaja } from "@/lib/ajuste-logo";
import { CLAVE_ARTE_DEL_CLIENTE, esArteIncrustado, urlArteLogo } from "@/lib/logos-norte-url";
import { formatoMXN, listaValida, type Lista } from "@/lib/precios";
import { tasaIvaDeSucursal } from "@/lib/erp/sucursales-del-erp";
import { usePedido } from "@/lib/pedido-erp";

/* LA DIGITALIZACIÓN COMO PRODUCTO DEL CATÁLOGO — LAS PANTALLAS (Diego,
 * 2026-11-04). El modelo, el cobro y el envío viven en
 * `lib/digitalizacion-suelta.ts`; aquí sólo se pregunta y se enseña.
 *
 *   · La tarjeta del catálogo (`TarjetaDigitalizacion`): el mismo papel de las
 *     fichas de prenda, con un ícono en lugar de foto —no hay prenda que
 *     fotografiar y una foto de relleno mentiría—. El precio sale del motor.
 *   · La hoja (`HojaDigitalizacion`): «¿digitalizar un logotipo o sólo pagar y
 *     dejarlo pendiente?». El camino del logotipo es el de siempre —QR del
 *     celular, base de UNITAM o laptop (`DeDondeSale`), y el mismo arreglo del
 *     arte (`ArregloDelLogotipo`)— pero NO se aplica a ninguna prenda. Al final
 *     se declaran técnica, tamaño y posición PLANEADOS (sólo contexto).
 *   · La ficha del resumen (`FichasDeDigitalizacion`): el logotipo, o la placa
 *     «LOGOTIPO PENDIENTE», con lo planeado; editable y quitable. */

const TAMANOS: readonly { id: TamanoBordado; nombre: string }[] = [
  { id: "chico", nombre: "Chico" },
  { id: "mediano", nombre: "Mediano" },
  { id: "grande", nombre: "Grande" },
];

const TECNICA_POR_OMISION = TECNICAS_CON_DIGITALIZACION[0] ?? "Bordado";

/** Las posiciones del ERP, vigentes y una por nombre: la posición planeada es
 *  contexto para Diseño, no un lugar de una prenda. */
const POSICIONES_PLANEABLES: readonly { clave: string; descripcion: string }[] = (() => {
  const vistas = new Map<string, { clave: string; descripcion: string }>();
  for (const p of POSICIONES) {
    if (estaDadaDeBaja(p)) continue;
    const d = p.descripcion.trim();
    if (!d || vistas.has(d.toUpperCase())) continue;
    vistas.set(d.toUpperCase(), { clave: clavePosicion(p), descripcion: d });
  }
  return [...vistas.values()].sort((a, b) => a.descripcion.localeCompare(b.descripcion, "es"));
})();

/** El cargo de UNA suelta, del motor (`cargosDeDigitalizacion`), sin IVA. */
function montoDeSuelta(s: Omit<DigitalizacionSuelta, "id"> & { id?: string }): number | null {
  const c = cargosDeDigitalizacion([], s.lista, [{ ...s, id: s.id ?? "muestra" }]);
  return c[0]?.monto ?? null;
}

/** El precio de la digitalización en esta lista, del motor: lo que enseña la
 *  tarjeta del catálogo. `null` si la lista no lo trae. */
export function precioDeLaDigitalizacion(lista: Lista): number | null {
  return montoDeSuelta({
    modo: "pendiente",
    tecnica: TECNICA_POR_OMISION,
    tamanoPlaneado: "chico",
    lista,
  });
}

function Precio({ monto }: { monto: number | null }) {
  /* La tasa del ERP de la sucursal DEL PEDIDO (Diego, 2026-12-07). */
  const { encabezado } = usePedido();
  const tasaIva = tasaIvaDeSucursal(encabezado.sucursal).tasa;
  if (monto == null) return <>Por cotizar en esta lista</>;
  return (
    <>
      {formatoMXN(monto)} + IVA
      <span className="block text-[11px] font-normal tabular-nums text-[var(--tela-texto-2)]">
        {formatoMXN(monto * (1 + tasaIva))} con IVA
      </span>
    </>
  );
}

/* ── La tarjeta del catálogo ─────────────────────────────────────────────── */

export function TarjetaDigitalizacion({ lista, onAbrir }: { lista: Lista; onAbrir: () => void }) {
  const monto = precioDeLaDigitalizacion(lista);
  return (
    <button
      type="button"
      data-testid="tarjeta-digitalizacion"
      onClick={onAbrir}
      className="prendas-tarjeta"
    >
      <span className="prendas-tarjeta__foto">
        <span className="grid size-full place-items-center bg-[var(--tela-navy-suave)]">
          <ScanLine className="size-12 text-[var(--tela-navy)]" strokeWidth={1.3} aria-hidden />
        </span>
      </span>
      <span className="prendas-tarjeta__info">
        {/* Dos renglones partidos por sílaba («DIGITALI-/ZACIÓN») a la letra de
         * las demás tarjetas: ajustada al ancho quedaba en ~9 px (cierre
         * 2026-11-14). El guion suave no se ve si la palabra cabe entera. */}
        <span className="prendas-tarjeta__nombre prendas-tarjeta__nombre--palabra">
          {"DIGITALI­ZACIÓN"}
        </span>
        <span className="prendas-familia prendas-familia--entera">Servicio · sin prenda</span>
        <span className="prendas-tarjeta__precio" data-testid="precio-digitalizacion">
          <Precio monto={monto} />
        </span>
      </span>
    </button>
  );
}

/* ── La imagen de la ficha: el logotipo o la placa ───────────────────────── */

function imagenDeSuelta(s: Pick<DigitalizacionSuelta, "modo" | "eleccion">): string | null {
  const e = s.modo === "logo" ? s.eleccion : undefined;
  if (!e) return null;
  if (esArteIncrustado(e.logoNombre)) return e.logoNombre;
  if (esArteIncrustado(e.logo)) return e.logo;
  const clave = e.logo.trim();
  if (!clave || clave === CLAVE_ARTE_DEL_CLIENTE) return null;
  return urlArteLogo(clave);
}

function ImagenDeSuelta({ s }: { s: Pick<DigitalizacionSuelta, "modo" | "eleccion"> }) {
  const src = imagenDeSuelta(s);
  if (src)
    return (
      <span className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-xl border border-[var(--tela-borde)] bg-[var(--tela-fondo)]">
        <img
          src={src}
          alt="Logotipo a digitalizar"
          className="max-h-full max-w-full object-contain"
          data-testid="digitalizacion-imagen"
        />
      </span>
    );
  return (
    <span
      className="grid size-24 shrink-0 place-items-center rounded-xl border-2 border-dashed border-[var(--tela-borde)] bg-[var(--tela-navy-suave)] px-2 text-center"
      data-testid="placa-logotipo-pendiente"
    >
      <span>
        <FileClock
          className="mx-auto size-6 text-[var(--tela-navy)]"
          strokeWidth={1.5}
          aria-hidden
        />
        <span className="mt-1 block text-[11px] font-bold leading-tight text-[var(--tela-navy)]">
          LOGOTIPO PENDIENTE
        </span>
      </span>
    </span>
  );
}

const nombreDeTamano = (t: TamanoBordado) => TAMANOS.find((x) => x.id === t)?.nombre ?? t;

function lineaPlaneada(s: DigitalizacionSuelta): string {
  const medida =
    s.eleccion?.arte?.anchoCm && s.eleccion.arte.altoCm
      ? ` (${s.eleccion.arte.anchoCm} × ${s.eleccion.arte.altoCm} cm)`
      : "";
  return [
    s.tecnica,
    `Tamaño ${nombreDeTamano(tamanoDeSuelta(s))}${medida}`,
    s.posicionPlaneada
      ? `Posición planeada: ${s.posicionPlaneada.descripcion}`
      : "Posición sin decidir",
  ].join(" · ");
}

/* ── Las fichas del resumen (carrito y cierre) ───────────────────────────── */

export function FichasDeDigitalizacion({ editable = true }: { editable?: boolean }) {
  const { digitalizaciones, quitarDigitalizacion, folio } = usePedido();
  const [editando, setEditando] = useState<DigitalizacionSuelta | null>(null);
  const [quitando, setQuitando] = useState<string | null>(null);
  if (digitalizaciones.length === 0) return null;
  const puede = editable && !folio;
  return (
    <section className="mt-3 space-y-2" data-testid="fichas-digitalizacion">
      {digitalizaciones.map((s) => {
        const faltas = faltasDeSuelta(s);
        return (
          <article
            key={s.id}
            className="tela-tarjeta flex items-start gap-3"
            data-testid="ficha-digitalizacion"
            data-modo={s.modo}
          >
            <ImagenDeSuelta s={s} />
            <div className="min-w-0 flex-1">
              <h3 className="text-[15px] font-bold text-foreground">DIGITALIZACIÓN</h3>
              <p className="text-[13px] text-muted-foreground">
                {s.modo === "pendiente"
                  ? "Se paga hoy; el logotipo se sube después."
                  : "Logotipo nuevo, sin prenda."}
              </p>
              <p className="mt-1 text-[13px] text-foreground" data-testid="digitalizacion-planeado">
                {lineaPlaneada(s)}
              </p>
              {faltas.map((f) => (
                <p key={f} className="mt-1 text-xs text-destructive">
                  {f}
                </p>
              ))}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2">
              <span
                className="text-right text-[15px] font-semibold tabular-nums"
                data-testid="digitalizacion-precio"
              >
                <Precio monto={montoDeSuelta(s)} />
              </span>
              {puede && (
                <span className="flex gap-2">
                  <button
                    type="button"
                    className="tela-boton-hilo"
                    data-variante="suave"
                    data-testid="digitalizacion-editar"
                    onClick={() => setEditando(s)}
                  >
                    <Pencil className="size-4" aria-hidden /> Editar
                  </button>
                  <button
                    type="button"
                    className="tela-boton-hilo"
                    data-variante="suave"
                    data-testid="digitalizacion-quitar"
                    onClick={() => setQuitando(s.id)}
                  >
                    <Trash2 className="size-4" aria-hidden /> Quitar
                  </button>
                </span>
              )}
            </div>
          </article>
        );
      })}
      {editando && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[var(--tela-fondo)] p-4">
          <HojaDigitalizacion
            existente={editando}
            onCerrar={() => setEditando(null)}
            onListo={() => setEditando(null)}
          />
        </div>
      )}
      {quitando && (
        <ConfirmarAccion
          titulo="¿Quitar esta digitalización del pedido?"
          detalle="Se deja de cobrar y no viaja al punto de venta."
          destruir="Quitar digitalización"
          onCancelar={() => setQuitando(null)}
          onConfirmar={() => {
            quitarDigitalizacion(quitando);
            setQuitando(null);
          }}
        />
      )}
    </section>
  );
}

/* ── La hoja: la pregunta, el logotipo y lo planeado ─────────────────────── */

type Paso = "pregunta" | "logo" | "planeado";

/** El mismo `Logo` del paso 3 —DeDondeSale, QR, camino automático (quitado de
 *  fondo, recorte, medida con trazo), «Usar la imagen del cliente», los fondos
 *  del estudio de hilos y la recodificación de la base de UNITAM—, pero SIN PRENDA: sin SKU, sin
 *  talla y sin lugar al cual mudarse. Lo que escribe cae en la `eleccion` de la
 *  suelta, con el mismo `arte` que tendría en una prenda (Diego, 2026-11-05). */
export function LogoSinPrenda({
  el,
  lugar,
  parchar,
  onListo,
  onSinLogotipo,
}: {
  el: Eleccion;
  lugar: string;
  parchar: (p: Partial<Eleccion>) => void;
  onListo: () => void;
  onSinLogotipo: () => void;
}) {
  const { encabezado } = usePedido();
  const saludados = useRef(new Set<string>());
  const [, setSalida] = useState<SalidaDelPortal | null>(null);
  return (
    <Suspense fallback={null}>
      <Logo
        el={el}
        sku=""
        talla=""
        cliente={encabezado.cliente}
        cmDestino={null}
        saludados={saludados}
        mapaLeido={el.mapaHilos ?? null}
        setMapaLeido={(m) => parchar({ mapaHilos: m })}
        fondoDelArte={el.fondo ?? null}
        setFondoDelArte={(f) => parchar({ fondo: f })}
        setArteVectorial={() => {}}
        setSalidaDelPortal={(s) => setSalida(s ?? null)}
        setEleccionDelArte={() => {}}
        onAjusteDelBordado={parchar}
        onSinLogotipo={onSinLogotipo}
        lugarElegido={lugar}
        onRetener={() => {}}
        onEstado={() => {}}
        onAlTamano={onListo}
        onElegir={(logo, logoNombre, arteDelCliente, arte, recodificar, delOriginal) => {
          parchar({
            logo,
            logoNombre,
            arteDelCliente,
            ...(delOriginal?.tipo ? { tipo: delOriginal.tipo } : {}),
            ...(delOriginal?.tamano ? { tamano: delOriginal.tamano } : {}),
            recodificar: recodificar ?? null,
            ...(arte ? { arte } : {}),
          });
          /* De la base de UNITAM no hay arreglo que hacer: como en la prenda, se
           * elige y se sigue. El arte del cliente se queda en el estudio hasta
           * su «Guardar» / «Salir» (`onAlTamano`). */
          if (!arteDelCliente) onListo();
        }}
      />
    </Suspense>
  );
}

export function HojaDigitalizacion({
  existente,
  onCerrar,
  onListo,
}: {
  /** Editar una que ya está en el pedido. Sin ella, se agrega una nueva. */
  existente?: DigitalizacionSuelta | undefined;
  onCerrar: () => void;
  onListo: () => void;
}) {
  const { encabezado, agregarDigitalizacion, actualizarDigitalizacion } = usePedido();
  const lista = listaValida(encabezado.lista);
  const [paso, setPaso] = useState<Paso>(existente ? "planeado" : "pregunta");
  const [modo, setModo] = useState<ModoDigitalizacionSuelta>(existente?.modo ?? "pendiente");
  const [eleccion, setEleccion] = useState<Eleccion | undefined>(existente?.eleccion);
  const [tecnica, setTecnica] = useState(existente?.tecnica ?? TECNICA_POR_OMISION);
  const [tamano, setTamano] = useState<TamanoBordado>(existente?.tamanoPlaneado ?? "chico");
  const [posicion, setPosicion] = useState<DigitalizacionSuelta["posicionPlaneada"]>(
    existente?.posicionPlaneada,
  );
  const [nota, setNota] = useState(existente?.nota ?? "");

  const borrador: Omit<DigitalizacionSuelta, "id"> = useMemo(
    () => ({
      modo,
      ...(modo === "logo" && eleccion ? { eleccion } : {}),
      tecnica,
      tamanoPlaneado:
        modo === "logo" && eleccion
          ? tamanoDeSuelta({ modo, eleccion, tecnica, tamanoPlaneado: tamano })
          : tamano,
      ...(posicion ? { posicionPlaneada: posicion } : {}),
      ...(nota.trim() ? { nota: nota.trim() } : {}),
      lista: existente?.lista ?? lista,
    }),
    [modo, eleccion, tecnica, tamano, posicion, nota, existente?.lista, lista],
  );
  /* La descripción la exige el alta del NT (PB p34, 2026-11-05): sin prenda no hay
   * estudio donde se escriba, así que se pide aquí antes de agregar. */
  const faltas = [
    ...faltasDeSuelta({ ...borrador, id: existente?.id ?? "nueva" }),
    ...(modo === "logo" && eleccion && !(eleccion.descripcion ?? "").trim()
      ? ["Falta la descripción del logotipo (como la quiere el cliente)."]
      : []),
  ];

  const guardar = () => {
    if (faltas.length > 0) return;
    if (existente) {
      actualizarDigitalizacion(existente.id, {
        ...borrador,
        eleccion: modo === "logo" ? eleccion : undefined,
        posicionPlaneada: posicion,
        nota: nota.trim() || undefined,
      });
    } else agregarDigitalizacion(borrador);
    onListo();
  };

  /* Lo que escribe el estudio, sobre lo que la suelta ya tiene. */
  const parchar = (p: Partial<Eleccion>) =>
    setEleccion((e) => ({ ...(e ?? { ...ELECCION_INICIAL, modo: "imagen" }), ...p }));

  const atras = () => {
    if (paso === "pregunta") return onCerrar();
    if (paso === "logo") return existente ? setPaso("planeado") : setPaso("pregunta");
    if (existente) return onCerrar();
    return setPaso(modo === "logo" ? "logo" : "pregunta");
  };

  return (
    <section
      className="prendas-hoja mx-auto flex w-full max-w-5xl flex-col gap-4 rounded-[28px] p-5"
      data-testid="hoja-digitalizacion"
      data-paso={paso}
      aria-label="Digitalización"
    >
      <header className="flex items-center gap-3">
        <button type="button" onClick={atras} className="tela-boton-hilo" data-variante="suave">
          <ArrowLeft className="size-5" /> Atrás
        </button>
        <h2 className="prendas-hoja__titulo text-xl">DIGITALIZACIÓN</h2>
        <span className="ml-auto text-right text-[15px] font-semibold tabular-nums">
          <Precio monto={montoDeSuelta(borrador)} />
        </span>
      </header>

      {paso === "pregunta" && (
        <>
          <h3 className="prendas-pregunta">
            ¿Quieres digitalizar un logotipo o sólo pagar la digitalización y dejar pendiente el
            logotipo?
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              data-testid="digitalizacion-con-logo"
              className="tela-tarjeta press flex min-h-28 flex-col items-start gap-1 text-left"
              onClick={() => {
                setModo("logo");
                setPaso("logo");
              }}
            >
              <Upload className="size-6 text-[var(--tela-navy)]" aria-hidden />
              <span className="text-[17px] font-bold text-foreground">Digitalizar un logotipo</span>
              <span className="text-[13px] text-muted-foreground">
                Del celular, de la base de UNITAM o de la laptop. No se pone en ninguna prenda.
              </span>
            </button>
            <button
              type="button"
              data-testid="digitalizacion-pendiente"
              className="tela-tarjeta press flex min-h-28 flex-col items-start gap-1 text-left"
              onClick={() => {
                setModo("pendiente");
                setEleccion(undefined);
                setPaso("planeado");
              }}
            >
              <FileClock className="size-6 text-[var(--tela-navy)]" aria-hidden />
              <span className="text-[17px] font-bold text-foreground">
                Sólo pagar y dejar pendiente el logotipo
              </span>
              <span className="text-[13px] text-muted-foreground">
                Se cobra hoy; el pedido dice «{"PENDIENTE DE SUBIR LOGOTIPO"}».
              </span>
            </button>
          </div>
        </>
      )}

      {paso === "logo" && (
        <LogoSinPrenda
          el={eleccion ?? { ...ELECCION_INICIAL, modo: "imagen" }}
          lugar={posicion?.descripcion ?? "Sin prenda (sólo digitalización)"}
          parchar={parchar}
          onListo={() => {
            setModo("logo");
            setPaso("planeado");
          }}
          onSinLogotipo={() => setPaso(existente ? "planeado" : "pregunta")}
        />
      )}

      {paso === "planeado" && (
        <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex flex-col items-center gap-2">
            <ImagenDeSuelta s={{ modo, eleccion }} />
            {modo === "logo" ? (
              <button
                type="button"
                className="tela-boton-hilo"
                data-variante="suave"
                onClick={() => setPaso("logo")}
              >
                Cambiar logotipo
              </button>
            ) : (
              <button
                type="button"
                className="tela-boton-hilo"
                data-variante="suave"
                data-testid="digitalizacion-subir-ahora"
                onClick={() => {
                  setModo("logo");
                  setPaso("logo");
                }}
              >
                Subir el logotipo ahora
              </button>
            )}
          </div>
          <div className="flex flex-col gap-4">
            <p className="text-[13px] text-muted-foreground">
              Lo planeado es contexto para Diseño: no se aplica a ninguna prenda.
            </p>
            {/* Lo que el NT exige para dar de alta el logotipo (descripción y tela
             * de muestra): en una prenda se escribe en el estudio; aquí no hay. */}
            {modo === "logo" && eleccion && (
              <DatosDelAltaNt
                eleccion={eleccion}
                tipoLogo={tecnicaDelCompilador(tecnica)}
                prenda={{ sku: "" }}
                nombreSugerido={eleccion.logoNombre}
                onCambio={(parche) => setEleccion((x) => (x ? { ...x, ...parche } : x))}
              />
            )}
            <fieldset>
              <legend className="mb-1 text-[13px] font-semibold text-foreground">Técnica</legend>
              <div className="flex flex-wrap gap-2">
                {TECNICAS_CON_DIGITALIZACION.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={tecnica === t}
                    data-testid="digitalizacion-tecnica"
                    className="tela-boton-hilo"
                    data-variante={tecnica === t ? undefined : "suave"}
                    onClick={() => setTecnica(t)}
                  >
                    {tecnica === t && <Check className="size-4" aria-hidden />}
                    {t}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-1 text-[13px] font-semibold text-foreground">Tamaño</legend>
              <div className="flex flex-wrap gap-2">
                {TAMANOS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={tamano === t.id}
                    data-testid="digitalizacion-tamano"
                    className="tela-boton-hilo"
                    data-variante={tamano === t.id ? undefined : "suave"}
                    onClick={() => setTamano(t.id)}
                  >
                    {tamano === t.id && <Check className="size-4" aria-hidden />}
                    {t.nombre}
                  </button>
                ))}
              </div>
              {eleccion?.arte?.anchoCm && eleccion.arte.altoCm && modo === "logo" ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Medida del arreglo: {eleccion.arte.anchoCm} × {eleccion.arte.altoCm} cm (manda el
                  escalón que se cobra).
                </p>
              ) : null}
            </fieldset>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-semibold text-foreground">Posición planeada</span>
              <select
                data-testid="digitalizacion-posicion"
                className="min-h-12 rounded-xl border-2 border-border bg-card px-3 text-[15px]"
                value={posicion?.clave ?? ""}
                onChange={(ev) => {
                  const p = POSICIONES_PLANEABLES.find((x) => x.clave === ev.target.value);
                  setPosicion(p ? { clave: p.clave, descripcion: p.descripcion } : undefined);
                }}
              >
                <option value="">Sin decidir todavía</option>
                {POSICIONES_PLANEABLES.map((p) => (
                  <option key={p.clave} value={p.clave}>
                    {p.descripcion}
                  </option>
                ))}
              </select>
            </label>
            {/* La misma caja del estudio de bordado (MenuDeTamano «¿Algo más
             * específico?»): con logotipo viaja a pvlogoobserv; pendiente, a
             * las observaciones del pedido (Diego, 2026-11-06). */}
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-semibold text-foreground">
                ¿Algo más específico?
              </span>
              <textarea
                data-testid="digitalizacion-nota"
                className="rounded-xl border-2 border-border bg-card px-3 py-2 text-[15px]"
                value={nota}
                onChange={(ev) => setNota(ev.target.value)}
                rows={2}
                maxLength={240}
                placeholder="Ej: respetar el azul del logotipo; las letras de abajo más gruesas."
              />
              <small className="text-xs text-muted-foreground">
                {modo === "logo"
                  ? "Viaja con el logotipo a Diseño (observaciones del logotipo)."
                  : "Viaja en las observaciones del pedido."}{" "}
                {nota.length}/240
              </small>
            </label>
            {faltas.map((f) => (
              <p key={f} className="text-xs text-destructive">
                {f}
              </p>
            ))}
            <button
              type="button"
              data-testid="digitalizacion-agregar"
              disabled={faltas.length > 0}
              className="tela-boton-hilo self-end"
              onClick={guardar}
            >
              <Check className="size-5" aria-hidden />
              {existente ? "Guardar cambios" : "Agregar al pedido"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ── La tarjeta del catálogo abre esto (comentarios 12 y 7, 2026-12-21) ──── */

/** Una digitalización sola es una SOLICITUD de logotipo, no un pedido. Sin
 *  prendas en el carrito va directo a la ventana de solicitudes; con prendas se
 *  pregunta una sola vez si va sola (solicitud) o con las prendas de este pedido
 *  (el servicio dentro del pedido, como siempre). */
export function DigitalizacionDesdeElCatalogo({
  onCerrar,
  onListo,
}: {
  onCerrar: () => void;
  onListo: () => void;
}) {
  const { partidas } = usePedido();
  const [camino, setCamino] = useState<"pregunta" | "solicitud" | "pedido">(
    partidas.length === 0 ? "solicitud" : "pregunta",
  );
  if (camino === "solicitud")
    return (
      <Suspense fallback={null}>
        <VentanaDeSolicitudes abierta onCerrar={onCerrar} origen="catalogo" />
      </Suspense>
    );
  if (camino === "pedido") return <HojaDigitalizacion onCerrar={onCerrar} onListo={onListo} />;
  return (
    <section
      className="prendas-hoja mx-auto flex w-full max-w-5xl flex-col gap-4 rounded-[28px] p-5"
      data-testid="digitalizacion-camino"
      aria-label="Digitalización"
    >
      <header className="flex items-center gap-3">
        <button type="button" onClick={onCerrar} className="tela-boton-hilo" data-variante="suave">
          <ArrowLeft className="size-5" /> Atrás
        </button>
        <h2 className="prendas-hoja__titulo text-xl">DIGITALIZACIÓN</h2>
      </header>
      <h3 className="prendas-pregunta">
        ¿Solo el logotipo (solicitud), o va con las prendas de este pedido?
      </h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          data-testid="digitalizacion-solo-logotipo"
          className="tela-tarjeta press flex min-h-28 flex-col items-start gap-1 text-left"
          onClick={() => setCamino("solicitud")}
        >
          <ScanLine className="size-6 text-[var(--tela-navy)]" aria-hidden />
          <span className="text-[17px] font-bold text-foreground">Solo el logotipo</span>
          <span className="text-[13px] text-muted-foreground">
            Solicitud de logotipo: no entra al pedido y regresa el código del logotipo.
          </span>
        </button>
        <button
          type="button"
          data-testid="digitalizacion-con-las-prendas"
          className="tela-tarjeta press flex min-h-28 flex-col items-start gap-1 text-left"
          onClick={() => setCamino("pedido")}
        >
          <Upload className="size-6 text-[var(--tela-navy)]" aria-hidden />
          <span className="text-[17px] font-bold text-foreground">Va con las prendas</span>
          <span className="text-[13px] text-muted-foreground">
            La digitalización se cobra dentro de este pedido, junto con las prendas.
          </span>
        </button>
      </div>
    </section>
  );
}
