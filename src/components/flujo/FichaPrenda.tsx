import { TEXTOS } from "@/lib/textos";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ImageOff, Minus, Plus, ShoppingCart, X } from "lucide-react";
import { TALLAS } from "@/lib/datos-reales";
import { fotoDe } from "@/lib/fotos";
import {
  tallaDescontinuadaEnCopia,
  tallaSeOfrece,
  type Lista,
  type Prenda,
} from "@/lib/catalogo-oficial";
import { formatoMXN } from "@/lib/precios";
import { SIN_VERIFICAR } from "@/lib/existencia";
import { useContador, useSalida } from "@/lib/motion";
import "./prendas-tela.css";
import "./catalogo-alta-costura.css";
import { abrirFotoDesdeLaTarjeta, volarConHilo } from "./vuelo-al-carrito";
import { listaErp, precioDelRenglon, tablaDeLaRespuesta } from "@/server/pedidos/precio-vivo";
import { BotonExistencias } from "./ExistenciasDeLaPrenda";
import { useArticuloDelErp, usePreciosDelModelo } from "@/lib/erp/bridge-cliente";
import { usePedido } from "@/lib/pedido-erp";
import { hayDeLaTalla, limitesDeTienda, repartir, tiendaYaTomada } from "@/lib/surtido";
import { RejillaDeSurtido } from "./SurtidoPorTalla";
import {
  avisosDeTalla,
  estadoDeCapturaDeTalla,
  marcaDeDescontinuado,
  MSG_DESCONTINUADO,
  topadaPorDescontinuado,
  topar,
} from "@/lib/erp/estado-de-talla";
import { estadoDeTalla, type EstadoDeTalla } from "@/lib/erp/contrato-bridge";
import { nombreDeFamilia } from "@/lib/descripcion-breve";
import type { Manga, RenglonTalla } from "@/lib/pedido-erp";
import { AVISO_COLORES_PUEDEN_VARIAR, leyendaDeColorYTela } from "@/lib/catalogo/color-y-tela";

/* LA FICHA DE LA PRENDA, EN SU ARCHIVO (2026-12-21, comentario 6 de sucursal).
 * Salió de `Paso2Prendas.tsx` TAL CUAL para que el resumen del pedido agregue
 * prendas con la MISMA hoja del catálogo (existencias, lista y precio vivo).
 * Lo único nuevo es `contenedor`: quién le da el alto y a quién le sube el
 * scroll. Por omisión, el del catálogo (`.armazon__momento`), que queda igual. */

/** El contenedor del catálogo: contra él se mide la hoja y a él se le sube el scroll. */
export const CONTENEDOR_DEL_CATALOGO = ".armazon__momento";

const ORDEN = new Map<string, number>(TALLAS.map((t) => [t.codigo as string, t.orden]));
const ETIQUETA = new Map<string, string>(
  TALLAS.map((t) => [t.codigo as string, t.etiqueta as string]),
);

/** La mini leyenda de existencia bajo cada talla (v41 · 7-D). Vacía = como hoy. */
const LEYENDA_TALLA: Record<EstadoDeTalla, string> = {
  disponible: "",
  "solo-almacen": "En almacén",
  agotada: "Agotado",
  "sin-verificar": "",
};

/* ── Ficha de producto ───────────────────────────────────────────────────── */

export function FichaPrenda({
  porAsignar,
  prenda,
  lista,
  colores,
  onCambiarColor,
  onCerrar,
  onAgregar,
  contenedor = CONTENEDOR_DEL_CATALOGO,
}: {
  prenda: Prenda;
  lista: Lista;
  /** v44 · Abierta desde «Lo que suele comprar»: el color habitual viene
   *  propuesto y estos son los demás colores del modelo para cambiarlo. */
  colores?: Prenda[] | null;
  onCambiarColor?: (p: Prenda) => void;
  onCerrar: () => void;
  onAgregar: (r: RenglonTalla[], irABordado: boolean) => void;
  /** Piezas tecleadas con el multiplicador, listas para la talla que se toque. */
  porAsignar: number | null;
  /** Selector del contenedor que da el alto y recibe el scroll. Por omisión, el
   *  del catálogo; el resumen pasa el de su ventana para no mover la hoja. */
  contenedor?: string;
}) {
  const modelo = prenda;
  const foto = fotoDe(prenda.foto);
  const galeria = useMemo(() => {
    if (!foto) return [] as ReadonlyArray<readonly [string, string]>;
    const vistas = foto.vistas.length > 0 ? foto.vistas : ([["Frente", foto.principal]] as const);
    /* El acercamiento de mercadotecnia va al final de la galería, no en
     * `vistas`: no es una cara de la prenda y la vuelta de 4 vistas no lo lleva. */
    return foto.acercamiento ? [...vistas, ["Acercamiento", foto.acercamiento] as const] : vistas;
  }, [foto]);
  const [vista, setVista] = useState(0);

  /* v41 · 7-D. EXISTENCIAS por talla del ERP (`/erp/articulo`). Sólo eso: su
   * precio (spu_PedidoPartida_Sel) ya no se enseña. */
  const consultaArticulo = useArticuloDelErp(prenda.sku);
  const articulo = consultaArticulo.r?.datos ?? null;
  /* EL PRECIO: `/api/v1/precios` con la lista del ERP, la MISMA ruta y la MISMA
   * cuenta (`precio-vivo.ts`) con que cobra el servidor. Si no, el pedido se
   * rechazaba por «monto distinto al firmado». Sin respuesta, copia declarada. */
  const consultaPrecios = usePreciosDelModelo(prenda.sku, listaErp(lista));
  const tablaDePrecios = useMemo(
    () => tablaDeLaRespuesta(prenda.sku, lista, consultaPrecios.r),
    [prenda.sku, lista, consultaPrecios.r],
  );

  /* Un renglón por talla, con el precio del tramo que le toca en esta lista.
   * `precio` es el de la Lista OFICIAL (el que se cobra hoy). El precio del
   * ERP ya no se enseña (Diego 2026-10-06): lo calcula el servidor. */
  /* Sólo las tallas con precio por talla en IV00108 (`tallaSeOfrece`, 21-oct):
   * la que el ERP no cotiza no se ofrece aunque la Lista OFICIAL le arme tramo. */
  const skus = useMemo(
    () =>
      prenda.tallas
        .filter((talla) => tallaSeOfrece(prenda.sku, talla))
        .map((talla) => {
          const t = articulo?.tallas.find(
            (x) => x.talla.trim().toUpperCase() === talla.toUpperCase(),
          );
          const estado: EstadoDeTalla = articulo ? estadoDeTalla(t ?? null) : "sin-verificar";
          /* Regla del NT por talla (estado-de-talla.ts): solo con artículo vivo. */
          const captura = articulo ? estadoDeCapturaDeTalla(talla, t ?? null, lista) : null;
          return {
            sku: `${prenda.sku}-${talla}`,
            talla,
            /* El precio VIVO de `/api/v1/precios` (IV00108) con la misma
             * función que cobra el servidor (`precioDelRenglon`). Sin ERP, la
             * copia del 10-sep, y el aviso ámbar lo dice. */
            precio: precioDelRenglon(tablaDePrecios, prenda.sku, talla, lista).precio,
            estado,
            habilitada: captura ? captura.habilitada : true,
            leyenda: captura ? captura.leyenda : LEYENDA_TALLA[estado],
            motivo: captura?.motivo ?? null,
            /* CAT-01 · la marca VISIBLE de descontinuado. Con ERP vivo, la del
             * ERP con su existencia; sin ERP, lo que dice la copia de IV00101,
             * declarada sin verificar. `null` = no es descontinuada. */
            descontinuado: captura
              ? marcaDeDescontinuado(captura)
              : tallaDescontinuadaEnCopia(prenda.sku, talla)
                ? "Descontinuado · sin verificar con el ERP"
                : null,
            /* R12 · avisos de existencia (Diego 2026-10-06); sin ERP, null. */
            captura,
            soloCotizacion: captura?.soloCotizacion ?? false,
            /* Tope del NT (tienda siempre; almacén según pvValidaExiClase). */
            tope: captura?.tope ?? null,
          };
        })
        .filter((r) => r.precio > 0)
        .sort((x, y) => (ORDEN.get(x.talla) ?? 99) - (ORDEN.get(y.talla) ?? 99)),
    [prenda, lista, articulo, tablaDePrecios],
  );
  /* PRECIO UNITARIO UNA SOLA VEZ (Diego 2026-10-07): el precio base del modelo
   * en esta lista es el menor de sus tallas; la caja de una talla que cuesta
   * distinto (tallas extendidas: lista × SKU × talla) sólo lleva «+$N». Si
   * todas cuestan igual, ninguna marca. */
  const precioBase = skus.length ? Math.min(...skus.map((s) => s.precio)) : 0;
  const extraDeTalla = (precio: number) =>
    precio > precioBase ? `+${formatoMXN(precio - precioBase)}` : null;

  const [cant, setCant] = useState<Record<string, number>>({});
  /* Salida real de la hoja: el nodo vive lo que dura la animación. */
  const [abierto, setAbierto] = useState(true);
  const { montado, saliendo } = useSalida(abierto);
  useEffect(() => {
    if (!montado) onCerrar();
  }, [montado, onCerrar]);
  const cerrar = () => setAbierto(false);

  /* El tope del NT muerde AQUÍ, al escribir: nunca un error al final. */
  const topeDe = (sku: string) => skus.find((s) => s.sku === sku)?.tope ?? null;
  /* CAT-01 (2026-12-04): al topar un descontinuado se EXPLICA por qué, con el
   * mensaje del ERP de escritorio (UscGridPedidosAdv.cs:495-498). Antes la
   * cantidad se quedaba en el tope sin decir nada. */
  const [topeExplicado, setTopeExplicado] = useState<{ talla: string; tope: number } | null>(null);
  const set = (sku: string, v: number) => {
    const s = skus.find((x) => x.sku === sku);
    setTopeExplicado(
      s && topadaPorDescontinuado(s.captura, v) ? { talla: s.talla, tope: s.tope ?? 0 } : null,
    );
    setCant((c) => ({ ...c, [sku]: topar(v, topeDe(sku)) }));
  };

  /* EL MULTIPLICADOR DEL BUSCADOR. Es lo único que queda de aquellas burbujas:
   * cuando se tecleó "12*polo" hay doce piezas esperando talla, y la primera
   * que se señale se las lleva completas. De ahí en adelante la cantidad se
   * escribe en el campo de cada talla, que es el único control que quedó. */
  const [usado, setUsado] = useState(false);
  const elegir = (sku: string, valor: number) => {
    if (porAsignar != null && !usado) {
      setUsado(true);
      set(sku, porAsignar);
    } else {
      set(sku, (cant[sku] ?? 0) === valor ? 0 : valor);
    }
  };
  /* v49 · CADA TALLA TRAE SU CAMPO (Diego 2026-12-02): ya no se despliega un
   * renglón por talla (con 9 tallas eso era scroll). Tocar la talla lleva a
   * su campo; aquí se guardan los campos para enfocarlos. */
  const campos = useRef(new Map<string, HTMLInputElement>());
  /* Una talla que la regla del NT no deja capturar no entra al pedido. Con ERP
   * vivo manda `captura` (R12: la vigente sin existencia SÍ entra, como cotización). */
  const marcadas = skus.filter(
    (s) => (cant[s.sku] ?? 0) > 0 && s.habilitada && (s.captura != null || s.estado !== "agotada"),
  );
  const piezas = marcadas.reduce((a, s) => a + (cant[s.sku] ?? 0), 0);
  const prendas = marcadas.reduce((a, s) => a + (cant[s.sku] ?? 0) * s.precio, 0);
  const piezasContadas = useContador(piezas);

  /* TIENDA O ALMACÉN (Diego, 2026-12-30): «el usuario debe de especificar».
   * La rejilla tiene dos caras: cuántas, y de dónde salen. «Agregar» enseña la
   * segunda si hay algo que decidir, con la propuesta puesta (de tienda lo que
   * alcance); el siguiente toque la confirma. Si la tienda no tiene ninguna, o
   * el ERP no contesta, no hay decisión que pedir: va a almacén y se dice. */
  const { partidas, opciones } = usePedido();
  const [cara, setCara] = useState<"cuantas" | "de-donde">("cuantas");
  const [deTienda, setDeTienda] = useState<Record<string, number>>({});
  const tomadas = useMemo(
    () => tiendaYaTomada(partidas, prenda.sku, opciones, (t) => hayDeLaTalla(articulo?.tallas, t)),
    [partidas, prenda.sku, opciones, articulo],
  );
  const porSurtir = marcadas.map((s) => {
    const total = hayDeLaTalla(articulo?.tallas, s.talla);
    const hay = total && {
      ...total,
      tienda: opciones.incluirCinta ? 0 : Math.max(0, total.tienda - (tomadas.get(s.talla) ?? 0)),
    };
    const cantidad = cant[s.sku] ?? 0;
    return {
      sku: s.sku,
      talla: s.talla,
      cantidad,
      hay,
      tienda: repartir(cantidad, deTienda[s.sku], hay).tienda,
    };
  });
  const hayQueDecidir = porSurtir.some((t) => {
    if (!t.hay) return false;
    const l = limitesDeTienda(t.cantidad, t.hay);
    return l.max > l.min;
  });
  const enDeDonde = cara === "de-donde" && hayQueDecidir;
  const piezasDeTienda = porSurtir.reduce((a, t) => a + t.tienda, 0);
  const todasDe = (origen: "tienda" | "almacen") =>
    setDeTienda(
      Object.fromEntries(
        porSurtir.map((t) => {
          const l = limitesDeTienda(t.cantidad, t.hay);
          return [t.sku, origen === "tienda" ? l.max : l.min];
        }),
      ),
    );
  const limpiar = () => {
    setCant({});
    setDeTienda({});
    setCara("cuantas");
  };
  /* La confirmación de «Al carrito» ya no vive aquí: la ficha se cierra al
   * agregar y el aviso lo da el catálogo (Diego, 2026-10-19). */

  const renglones = (): RenglonTalla[] =>
    marcadas.map((s) => {
      /* v49 (Diego 2026-12-02): sin recorte de manga en esta hoja; la
       * prenda va como viene de fábrica. */
      return {
        sku: s.sku,
        talla: s.talla,
        cantidad: cant[s.sku] ?? 0,
        precio: s.precio,
        manga: "Original" as Manga,
        recorte: false,
        elecciones: {},
        disponibilidad: SIN_VERIFICAR,
        /* Sólo lo que se vio y se decidió; si no, queda la propuesta. */
        ...(enDeDonde || deTienda[s.sku] != null
          ? { deTienda: porSurtir.find((t) => t.sku === s.sku)?.tienda ?? 0 }
          : {}),
        ...(s.soloCotizacion ? { soloCotizacion: true } : {}),
      };
    });

  /* LA PRENDA VUELA AL HILO: al agregar, un clon de la foto viaja al
   * `#icono-carrito` del Header (`volarAlCarrito`, lib/motion.ts). Con
   * movimiento reducido no vuela nada. */
  const fotoRef = useRef<HTMLDivElement | null>(null);
  /* LA BARRA DE ACCIÓN SIEMPRE A LA VISTA (B5): la hoja mide lo que queda
   * del alto de la pantalla bajo el armazón; cada columna hace su scroll. */
  const hojaRef = useRef<HTMLElement | null>(null);
  const [alto, setAlto] = useState<number | null>(null);
  useLayoutEffect(() => {
    /* LA FICHA ABRE DESDE ARRIBA (1536×730): el paso desplaza dentro de
     * `.armazon__momento` y la ficha heredaba el scroll del catálogo, con el
     * nombre, el SKU y «Cerrar» fuera de la vista. Se sube antes de medir; el
     * scroll del catálogo ya quedó guardado y vuelve al cerrar. */
    const mo = document.querySelector(contenedor);
    if (mo) mo.scrollTop = 0;
    const medir = () => {
      const el = hojaRef.current;
      if (!el) return;
      /* Contra el fondo de `.armazon__momento`, no de la ventana: el pie de
       * estado (IVA · ERP · reloj) tapaba «Al carrito», «Bordar» y el total
       * en 1536×730 y en iPad (auditoría 2026-11-14). */
      const fondo = mo?.getBoundingClientRect().bottom ?? window.innerHeight;
      setAlto(Math.max(360, Math.floor(fondo - el.getBoundingClientRect().top - 14)));
    };
    medir();
    /* La foto de la tarjeta llega a su lugar (FLIP): se mide ya con el alto
     * puesto, en el cuadro siguiente. */
    const cuadro = requestAnimationFrame(() => abrirFotoDesdeLaTarjeta(fotoRef.current));
    window.addEventListener("resize", medir);
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener("resize", medir);
    };
  }, [contenedor]);

  return (
    <>
      <div>
        <section
          ref={hojaRef}
          aria-label={modelo.descripcion}
          style={alto ? { height: alto } : undefined}
          className={`prendas-hoja flex w-full flex-col overflow-hidden rounded-[28px] ${
            saliendo ? "sheet-down" : "sheet-up"
          }`}
        >
          {/* Cada columna hace su propio scroll (R28): la rejilla de tallas
           * queda completa desde que se abre, sin que la foto empuje. */}
          <div className="grid min-h-0 flex-1 overflow-y-auto sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] sm:grid-rows-[minmax(0,1fr)] sm:overflow-hidden">
            <div className="flex min-h-0 flex-col gap-2 bg-[var(--tela-navy-suave)] p-4 sm:overflow-y-auto">
              <div
                ref={fotoRef}
                className="hoja-foto-tela relative aspect-[3/4] w-full overflow-hidden rounded-[18px] sm:aspect-auto sm:min-h-0 sm:flex-1"
              >
                {galeria.length > 0 ? (
                  <img
                    src={galeria[vista]![1]}
                    alt={`${modelo.descripcion} — ${galeria[vista]![0]}`}
                    className="size-full object-contain"
                  />
                ) : (
                  <div className="grid size-full place-items-center px-6 text-center">
                    <div>
                      <ImageOff
                        className="mx-auto size-8 text-[var(--tela-texto-2)] opacity-60"
                        strokeWidth={1.3}
                      />
                      <p className="mt-2 text-xs text-[var(--tela-texto-2)]">Foto real pendiente</p>
                    </div>
                  </div>
                )}
              </div>
              {/* Sólo aquí, con la prenda abierta, y en todas: con foto o sin
               * ella (Diego, 2026-12-09). */}
              <p className="prendas-aviso-color" data-testid="aviso-colores-pueden-variar">
                {AVISO_COLORES_PUEDEN_VARIAR}
              </p>
              {galeria.length > 1 && (
                <div className="flex shrink-0 gap-2">
                  {galeria.map((v, i) => (
                    <button
                      key={v[0]}
                      type="button"
                      onClick={() => setVista(i)}
                      aria-label={v[0]}
                      aria-pressed={i === vista}
                      className={`press h-16 w-12 overflow-hidden rounded-lg border-2 ${
                        i === vista ? "border-[var(--tela-azure)]" : "border-[var(--tela-borde)]"
                      }`}
                    >
                      <img src={v[1]} alt="" loading="lazy" className="size-full object-contain" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div
              className="flex min-h-0 flex-col px-5 pt-4 pb-3 sm:overflow-y-auto"
              data-testid="ficha-de-la-prenda"
            >
              {/* NOMBRE, CLAVE Y «X» ARRIBA (cierre 2026-11-14). Desde v49 la
               * columna no se desplaza: todo cabe a la vista. */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="prendas-hoja__titulo line-clamp-2 text-lg leading-snug">
                    {modelo.descripcion}
                  </h3>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--tela-texto-2)]">
                    <span>
                      {[prenda.sku, leyendaDeColorYTela(prenda) || prenda.color]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    <span className="prendas-familia" data-testid="familia-ficha">
                      Familia · {nombreDeFamilia(prenda.clase)}
                    </span>
                  </p>
                  {colores && colores.length > 1 && (
                    <div
                      role="group"
                      aria-label="Color"
                      className="mt-2 flex flex-wrap items-center gap-1"
                      data-testid="ficha-colores"
                    >
                      <span className="mr-1 text-xs text-[var(--tela-texto-2)]">
                        El color que suele llevar; si hoy es otro, tócalo:
                      </span>
                      {colores.map((c) => (
                        <button
                          key={c.sku}
                          type="button"
                          className="prendas-genero mov-toque"
                          aria-pressed={c.sku === prenda.sku}
                          onClick={() => c.sku !== prenda.sku && onCambiarColor?.(c)}
                          data-testid="ficha-color"
                          data-sku={c.sku}
                        >
                          <span>{c.color || c.sku}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={cerrar}
                  aria-label="Cerrar"
                  className="prendas-flecha shrink-0"
                  style={{ width: 48, height: 48 }}
                >
                  <X className="size-5" />
                </button>
              </div>

              {/* v49 (Diego 2026-12-02): fuera la frase larga de la descripción,
               * Tela/Composición, Manga/Estilo y los destacados. Queda nombre,
               * clave, color y precio. */}

              {/* EL PRECIO, CLARO Y UNA VEZ (Diego 2026-10-07 y 2026-10-09):
               * por pieza y «+ IVA». Sin «lista MENUDEO» (v49, Diego 2026-12-02).
               * Las tallas que cuestan más lo dicen en su propia celda. */}
              {prenda.cotizable && skus.length > 0 && (
                <div className="prendas-precio mt-2" data-testid="precio-unitario">
                  <div>
                    <p className="prendas-precio__monto tabular-nums">{formatoMXN(precioBase)}</p>
                    <p className="prendas-precio__pie">
                      por pieza · + IVA
                      {skus.some((s) => extraDeTalla(s.precio)) &&
                        " · tallas extendidas con costo extra"}
                    </p>
                  </div>
                  {/* «Existencias» va en la caja del precio (2026-12-15): en renglón
                   * propio sumaba 52 px y la ficha de 9 tallas volvía a desplazarse
                   * a 1536×730 (DEFINIDO: «TODO sin desplazar aunque se pidan 9»). */}
                  <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                    <BotonExistencias
                      sku={prenda.sku}
                      descripcion={modelo.descripcion}
                      etiquetaDeTalla={(t) => ETIQUETA.get(t)}
                      ordenDeTalla={(t) => ORDEN.get(t)}
                      className="enlace-existencias"
                    />
                  </div>
                </div>
              )}

              {/* EXISTENCIAS A PETICIÓN (Diego 2026-12-14): tienda, almacén y
               * cuándo llega, como en «Agregar productos» del NT. Hoja aparte:
               * la rejilla de tallas sigue sin conteos (DEFINIDO 2026-10-06). */}
              {!(prenda.cotizable && skus.length > 0) && (
                <BotonExistencias
                  sku={prenda.sku}
                  descripcion={modelo.descripcion}
                  etiquetaDeTalla={(t) => ETIQUETA.get(t)}
                  ordenDeTalla={(t) => ORDEN.get(t)}
                  className="enlace-existencias mt-3 self-start"
                />
              )}

              {skus.length > 0 && (
                /* SUC-1 (bitácora de ingenieros, 2026-12-04): el encabezado de
                 * la captura queda fijo al desplazarse la columna. */
                <div
                  data-testid="encabezado-de-tallas"
                  className="prendas-tallas__encabezado mt-2 flex min-h-8 items-center gap-2"
                >
                  <p className="text-sm font-semibold">
                    {enDeDonde ? "¿De dónde salen?" : "¿Qué tallas y cuántas?"}
                  </p>
                  {/* v51: la pista vive sólo mientras no hay nada capturado. */}
                  {piezas === 0 && (
                    <p className="text-xs text-[var(--tela-texto-2)]">
                      Toca el número para escribirlo
                    </p>
                  )}
                  {enDeDonde && (
                    <span className="ml-auto flex flex-wrap items-center">
                      <button
                        type="button"
                        className="surtido-atajo"
                        onClick={() => todasDe("tienda")}
                      >
                        Máximo de tienda
                      </button>
                      <button
                        type="button"
                        className="surtido-atajo"
                        onClick={() => todasDe("almacen")}
                      >
                        Todo de almacén
                      </button>
                      <button
                        type="button"
                        className="surtido-atajo"
                        data-testid="surtido-volver"
                        onClick={() => setCara("cuantas")}
                      >
                        Cambiar tallas
                      </button>
                    </span>
                  )}
                  {piezas > 0 && !enDeDonde && (
                    <button
                      type="button"
                      onClick={limpiar}
                      className="ml-auto min-h-8 px-2 text-xs font-semibold text-[var(--tela-texto-2)] underline underline-offset-2"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
              )}
              {/* PLACEHOLDER HONESTO (v46, 2-dic): una prenda sin ninguna talla
               * vigente se quedaba con «¿Cuántas?» y nada que tocar. Se dice por
               * qué, en palabras de mostrador. */}
              {skus.length === 0 && (
                <p
                  role="status"
                  data-testid="prenda-sin-tallas"
                  className="mt-3 mb-3 rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground"
                >
                  Esta prenda no tiene tallas a la venta en el sistema hoy. Ofrécele otra parecida.
                </p>
              )}

              {/* v49 · TODAS LAS TALLAS A LA VISTA, SIN SCROLL (Diego 2026-12-02):
               * con 9 tallas × 8 piezas la columna se desplazaba y frenaba el
               * mostrador. Cada talla es una celda: la talla (con «+$N» si
               * cuesta más y «Quedan N» si quedan pocas) y debajo − cantidad +.
               * La cantidad se escribe o se ajusta ahí mismo; nada se despliega. */}
              {enDeDonde && (
                <RejillaDeSurtido
                  tallas={porSurtir}
                  onCambiar={(sku, n) => setDeTienda((d) => ({ ...d, [sku]: n }))}
                />
              )}
              {skus.length > 0 && !enDeDonde && (
                <div role="group" aria-label="Tallas" className="prendas-celdas">
                  {skus.map((s) => {
                    const n = cant[s.sku] ?? 0;
                    const agotada = !s.habilitada || (s.motivo == null && s.estado === "agotada");
                    /* R12 · sin existencia: apagada a la vista, pero se elige. */
                    const apagada = agotada || s.soloCotizacion;
                    const pocas = avisosDeTalla(s.captura, 0).pocas;
                    const extra = extraDeTalla(s.precio);
                    const multiplica = porAsignar != null && !usado;
                    return (
                      <div
                        key={s.sku}
                        className={`prendas-celda ${apagada ? "opacity-50" : ""}`}
                        data-con-piezas={n > 0 ? "" : undefined}
                        data-descontinuada={s.descontinuado ? "" : undefined}
                      >
                        {/* v51: un latido al cambiar la cantidad (se remonta con n). */}
                        {n > 0 && <span key={n} aria-hidden className="prendas-celda__latido" />}
                        <button
                          type="button"
                          data-testid="chip-talla"
                          data-estado={s.estado}
                          data-motivo={s.motivo ?? undefined}
                          data-solo-cotizacion={s.soloCotizacion ? "" : undefined}
                          aria-pressed={n > 0}
                          disabled={agotada}
                          aria-label={`Talla ${s.talla}${extra ? ` ${extra}` : ""}${s.descontinuado ? `, ${s.descontinuado}` : ""}${agotada ? ", no disponible" : s.soloCotizacion ? ", sólo cotización" : ""}${pocas && !s.descontinuado ? `, ${pocas}` : ""}${n > 0 ? `, ${n} piezas` : ""}`}
                          title={
                            agotada ? s.leyenda || undefined : ETIQUETA.get(s.talla) || undefined
                          }
                          onClick={() => {
                            /* «12*polo» en el buscador: la primera talla que se
                             * toca se lleva las 12. C44 (2026-12-21): el toque
                             * ya no mueve el foco a su campo de piezas. */
                            if (multiplica) elegir(s.sku, porAsignar);
                          }}
                          className="prendas-talla"
                        >
                          <span className={agotada ? "line-through" : undefined}>{s.talla}</span>
                          {extra && (
                            <span data-testid="extra-de-talla" className="prendas-talla__extra">
                              {extra}
                            </span>
                          )}
                          {/* La descontinuada ya dice cuántas quedan en su marca. */}
                          {pocas && !s.descontinuado && (
                            <span data-testid="quedan-en-stock" className="prendas-talla__pocas">
                              {pocas.replace(" en stock", "")}
                            </span>
                          )}
                        </button>
                        {/* CAT-01: la marca a la vista, en rojo como el ERP; no
                         * depende del tooltip ni de que la talla esté agotada. */}
                        {s.descontinuado && (
                          <span
                            data-testid="talla-descontinuada"
                            className="prendas-celda__descontinuada"
                          >
                            {s.descontinuado}
                          </span>
                        )}
                        <div className="prendas-celda__paso">
                          <button
                            type="button"
                            disabled={agotada || n === 0}
                            onClick={() => set(s.sku, n - 1)}
                            aria-label={`Una pieza menos talla ${s.talla}`}
                            className="prendas-celda__boton"
                          >
                            <Minus className="size-4" />
                          </button>
                          {/* LA CANTIDAD SE ESCRIBE: teclado numérico. */}
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            value={n || ""}
                            placeholder="0"
                            disabled={agotada}
                            ref={(el) => {
                              if (el) campos.current.set(s.sku, el);
                              else campos.current.delete(s.sku);
                            }}
                            onChange={(e) =>
                              set(s.sku, Number(e.target.value.replace(/\D/g, "")) || 0)
                            }
                            onFocus={(e) => e.currentTarget.select()}
                            aria-label={`Cantidad exacta talla ${s.talla}`}
                            className="prendas-celda__campo tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={agotada}
                            onClick={() =>
                              multiplica ? elegir(s.sku, porAsignar) : set(s.sku, n + 1)
                            }
                            aria-label={
                              multiplica
                                ? `Agregar pieza talla ${s.talla}, cantidad ${porAsignar}`
                                : `Una pieza más talla ${s.talla}`
                            }
                            className="prendas-celda__boton"
                          >
                            <Plus className="size-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {topeExplicado && (
                <p
                  role="alert"
                  data-testid="aviso-descontinuado"
                  className="mt-2 text-[12px] leading-snug font-semibold text-destructive"
                >
                  Talla {topeExplicado.talla}: {MSG_DESCONTINUADO}. Quedan {topeExplicado.tope}.
                </p>
              )}
              {/* LEYENDA: sólo de lo que esta prenda sí trae. */}
              {!enDeDonde &&
                (skus.some((s) => extraDeTalla(s.precio)) ||
                  skus.some((s) => avisosDeTalla(s.captura, 0).pocas)) && (
                  <p className="prendas-tallas__leyenda">
                    {skus.some((s) => extraDeTalla(s.precio)) && (
                      <span>
                        <span className="prendas-tallas__muestra" data-tipo="extra">
                          +$
                        </span>
                        esa talla cuesta más que {formatoMXN(precioBase)}
                      </span>
                    )}
                    {skus.some((s) => avisosDeTalla(s.captura, 0).pocas) && (
                      <span>
                        <span className="prendas-tallas__muestra" data-tipo="pocas">
                          Quedan
                        </span>
                        últimas piezas en existencia
                      </span>
                    )}
                  </p>
                )}

              {/* R12 · AVISOS DE EXISTENCIA (estado-de-talla.ts): avisan, no
               * bloquean. Juntos bajo la rejilla, con su talla, para que las
               * celdas no crezcan. Sin ERP, `captura` es null y no sale nada. */}
              {(() => {
                const lineas = skus.flatMap((s) => {
                  const av = avisosDeTalla(s.captura, cant[s.sku] ?? 0);
                  return [skus.length === 1 ? av.pocas : null, av.excede, av.cotizacion, av.mayoreo]
                    .filter((x): x is string => !!x)
                    .map((l) => (skus.length === 1 ? l : `${s.talla}: ${l}`));
                });
                return lineas.length > 0 ? (
                  <div
                    role="status"
                    data-testid="aviso-existencia"
                    className="mt-2 space-y-0.5 text-[12px] leading-snug font-semibold text-destructive"
                  >
                    {lineas.map((l) => (
                      <p key={l}>{l}</p>
                    ))}
                  </div>
                ) : null;
              })()}

              {/* v49 (Diego 2026-12-02): fuera «Manga larga de fábrica, recortar
               * a corta» y la curva «+1 +6 Docena» de esta hoja. */}

              {/* Sin tabla de existencias ni precio del ERP (Diego 2026-10-06):
               * la existencia se traduce en avisos por talla (R12). */}

              {/* «Corrida sin confirmar» y «Precio de la lista del 10-sep» ya no
               * se muestran (Diego, 2026-10-09). El dato sigue en el catálogo
               * (`corridaSinConfirmar`) y en `procedencia.ts`. */}
            </div>
          </div>

          <footer className="flex shrink-0 flex-wrap items-center gap-3 border-t border-dashed border-[var(--tela-papel-borde)] bg-[var(--tela-papel)] px-5 py-3.5">
            {/* SIN PRECIO: el pie se queda, deshabilitado, y dice por qué en
             * un chip y una línea corta (antes, párrafo de 3 frases arriba). */}
            {!prenda.cotizable ? (
              <div className="min-w-0 flex-1" data-testid="sin-precio-ficha">
                <span className="rounded-full bg-warning px-2.5 py-1 text-xs font-semibold text-warning-foreground">
                  Sin precio
                </span>
                <p
                  className="mt-1 truncate text-xs text-[var(--tela-texto-2)]"
                  title={prenda.motivoSinPrecio || undefined}
                >
                  {prenda.motivoSinPrecio || "Sin precio en la Lista de Precios OFICIAL"}
                </p>
              </div>
            ) : (
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3">
                  <p
                    key={piezas}
                    className="flip-num text-[13px] font-semibold text-[var(--tela-texto-2)] tabular-nums"
                  >
                    {Math.round(piezasContadas)}{" "}
                    {Math.round(piezasContadas) === 1 ? "pieza" : "piezas"} · {marcadas.length}{" "}
                    {marcadas.length === 1 ? "talla" : "tallas"}
                  </p>
                  {piezas > 0 && (
                    <p
                      className="text-[13px] text-[var(--tela-texto-2)] tabular-nums"
                      data-testid="surtido-ficha"
                    >
                      {hayQueDecidir ? (
                        <button
                          type="button"
                          className="enlace-surtido"
                          onClick={() => setCara(enDeDonde ? "cuantas" : "de-donde")}
                        >
                          {piezasDeTienda} de tienda · {piezas - piezasDeTienda} de almacén
                        </button>
                      ) : articulo ? (
                        piezasDeTienda > 0 ? (
                          `${piezasDeTienda} de tienda · ${piezas - piezasDeTienda} de almacén`
                        ) : opciones.incluirCinta ? (
                          "Todo de almacén: el pedido lleva cinta"
                        ) : (
                          "Todo de almacén: la tienda no tiene de estas tallas"
                        )
                      ) : (
                        "Todo de almacén: el ERP no contestó cuántas hay en tienda"
                      )}
                    </p>
                  )}
                </div>
                {/* El monto NO se anima (04-camino-rapido): se lee tal cual. */}
                <p
                  className="prendas-hoja__titulo text-2xl tabular-nums"
                  data-testid="subtotal-ficha"
                >
                  {formatoMXN(prendas)} {/* La misma marca que el precio por pieza (v44 H11). */}
                  <span className="text-xs font-semibold text-[var(--tela-texto-2)]">+ IVA</span>
                </p>
              </div>
            )}
            <button
              type="button"
              disabled={piezas === 0}
              onClick={() => {
                /* Primero se decide de dónde salen; el siguiente toque agrega. */
                if (hayQueDecidir && !enDeDonde) {
                  setCara("de-donde");
                  return;
                }
                volarConHilo(fotoRef.current);
                onAgregar(renglones(), false);
                /* Se limpia lo capturado (un segundo toque no duplica) y la
                 * ficha se cierra sola (Diego, 2026-10-19). */
                limpiar();
                cerrar();
              }}
              className="tela-boton-hilo"
              data-testid="agregar-al-pedido"
            >
              <ShoppingCart className="size-5" />
              {TEXTOS.pedido.agregar}
            </button>
            <button
              type="button"
              disabled={piezas === 0}
              onClick={() => onAgregar(renglones(), true)}
              className="tela-boton-hilo"
              data-avanza="si"
              data-bordar=""
            >
              {TEXTOS.logotipo.personalizar}
            </button>
          </footer>
        </section>
      </div>
    </>
  );
}
