import { TEXTOS } from "@/lib/textos";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNivelAtras, useSubNodo } from "@/lib/atras";
import { BotonAtras } from "./BotonAtras";
import { useMarcarPaso, volverComoElNavegador } from "./navegacion";
import {
  ArrowRight,
  Minus,
  ChevronLeft,
  ChevronRight,
  ImageOff,
  Plus,
  Search,
  SearchX,
  ShoppingCart,
  X,
} from "lucide-react";
import { TALLAS } from "@/lib/datos-reales";
import { fotoDe } from "@/lib/fotos";
import {
  clasesConPrendas,
  PRENDAS,
  seOfrece,
  rangoPrenda,
  tallaDescontinuadaEnCopia,
  tallaSeOfrece,
  type Lista,
  type Prenda,
} from "@/lib/catalogo-oficial";
import { formatoMXN, listaValida } from "@/lib/precios";
import { SIN_VERIFICAR } from "@/lib/existencia";
import {
  avisoMultiplicador,
  leerConsulta,
  paraComparar,
  partirSkuConTalla,
} from "@/lib/busqueda-rapida";
import {
  buscarHibrido,
  consultaParaElModelo,
  textoDeLaPrenda,
  vocabularioDe,
} from "@/lib/busqueda-semantica";
import { usePuntajesSemanticos } from "@/lib/busqueda-semantica-cliente";
import { useContador, useSalida } from "@/lib/motion";
import "./prendas-tela.css";
import "./catalogo-alta-costura.css";
import { abrirFotoDesdeLaTarjeta, recordarFotoDeLaTarjeta, volarConHilo } from "./vuelo-al-carrito";
import { listaErp, precioDelRenglon, tablaDeLaRespuesta } from "@/server/pedidos/precio-vivo";
import { HistorialDePedidos } from "./HistorialDePedidos";
import { BotonBuscadorDeLogotipos } from "@/components/flujo/BotonBuscadorDeLogotipos";
import { BotonPedidoDesdeArchivo } from "./pedido-desde-archivo/PedidoDesdeArchivo";
import { TarjetaPrenda } from "./TarjetaPrenda";
import {
  CarruselDePrendas,
  ConmutadorDeVista,
  useVistaDelCatalogo,
  type PiezaDelCarrusel,
} from "./catalogo/CarruselDePrendas";
import { BotonExistencias } from "./ExistenciasDeLaPrenda";
import { EsqueletoRejilla } from "@/components/estados/Cargando";
import { LoQueSueleComprar } from "./LoQueSueleComprar";
import {
  calcularHabituales,
  desempateHabitual,
  MAX_EN_SECCION,
  razonBreve,
  TEXTO_DEL_MOTIVO,
  type Habitual,
} from "@/lib/habituales";
import {
  useAgotadosDelErp,
  useComprasDelCliente,
  useArticuloDelErpActualizable,
  usePreciosDelModelo,
  useProductosDelErp,
} from "@/lib/erp/bridge-cliente";
import {
  avisosDeTalla,
  estadoDeCapturaDeTalla,
  marcaDeDescontinuado,
  MSG_DESCONTINUADO,
  topadaPorDescontinuado,
  topar,
} from "@/lib/erp/estado-de-talla";
import { estadoDeTalla, type EstadoDeTalla } from "@/lib/erp/contrato-bridge";
import {
  AVISO_CATALOGO_SIN_VERIFICAR,
  catalogoVerificado,
  catalogoVivo,
} from "@/lib/erp/catalogo-vivo";
import { compararPrendas } from "@/lib/vitrinas-del-catalogo";
import { nombresVivos } from "@/lib/erp/familias-del-erp";
import { chipsDeRestriccion } from "@/lib/erp/restricciones-catalogo";
import { nombreDeFamilia, nombresParaTarjetas } from "@/lib/descripcion-breve";
import { useCarretes } from "./useCarretes";
import { piezasDe, usePedido, type Manga, type RenglonTalla } from "@/lib/pedido-erp";
import { EstadoVacio } from "../estados/EstadoVacio";
import {
  HojaDigitalizacion,
  TarjetaDigitalizacion,
  precioDeLaDigitalizacion,
} from "./DigitalizacionDelCatalogo";
import { AVISO_COLORES_PUEDEN_VARIAR, leyendaDeColorYTela } from "@/lib/catalogo/color-y-tela";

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

const MEMORIA_VACIA = {
  q: "",
  clase: "Todas",
  pagina: 0,
};
let memoria = { ...MEMORIA_VACIA };
/** La prenda del centro del carrusel, para volver a ella (como `memoria.pagina`). */
let centroRecordado = 0;

export function Paso2Prendas({
  onContinuar,
  onVerCarrito,
  onAtras,
}: {
  /** Al estudio de bordado, con la prenda que se quiere personalizar. */
  onContinuar: (partida?: string) => void;
  /** Abre el carrito: ahí se decide qué lleva bordado y se pasa a pagar. */
  onVerCarrito?: (() => void) | undefined;
  onAtras: () => void;
}) {
  const { encabezado, partidas, agregarPartida, digitalizaciones } = usePedido();
  /* LA DIGITALIZACIÓN COMO PRODUCTO (Diego, 2026-11-04): su hoja ocupa el paso
   * como la de una prenda (`DigitalizacionDelCatalogo.tsx`). */
  const [digiAbierta, setDigiAbierta] = useState(false);
  /* AL VOLVER, EL CATÁLOGO ESTÁ DONDE SE DEJÓ (Diego, 2026-10-15): misma
   * búsqueda, misma familia, misma página. Un pedido sin prendas empieza limpio. */
  const [mem] = useState(() => (partidas.length === 0 ? { ...MEMORIA_VACIA } : memoria));
  const [q, setQ] = useState(mem.q);
  const [clase, setClase] = useState(mem.clase);
  /* v48 (Diego 2026-12-02): sin filtros de género ni vitrinas («Todos»,
   * «Dama», «Caballero», «Unisex», «Más vendidos»). El catálogo enseña todo;
   * quedan el buscador y las familias. «Incluir descontinuados» se quitó
   * (Diego, 2026-10-09): el catálogo sólo ofrece lo vigente. */
  const { ref: carretesRef, centrar: centrarChip } = useCarretes();
  const [pagina, setPagina] = useState(mem.pagina);
  /* EL CATÁLOGO EN CARRUSEL (Diego, 2026-12-16): una prenda al centro, de
   * arrastre y rotativo; la cuadrícula queda como vista alterna
   * (`catalogo/CarruselDePrendas.tsx`). La prenda del centro se recuerda en un
   * ref: moverse por el carrusel no vuelve a pintar el paso. */
  const [vista, setVista] = useVistaDelCatalogo();
  const centroRef = useRef(partidas.length === 0 ? 0 : centroRecordado);
  const [abierto, setAbierto] = useState<Prenda | null>(null);
  /* v44 · Abierta desde «Lo que suele comprar»: los colores para cambiar el
   * propuesto (el habitual primero). `null` = abierta desde la rejilla. */
  const [coloresAbierto, setColoresAbierto] = useState<Prenda[] | null>(null);
  /* EL AVISO DE «AL CARRITO» VIVE EN EL CATÁLOGO (Diego, 2026-10-19): la
   * ficha se cierra sola al agregar, y el catálogo dice qué entró. `k`
   * reinicia el temporizador si se agrega otra prenda antes de que se apague. */
  const [agregado, setAgregado] = useState<{
    piezas: number;
    descripcion: string;
    k: number;
  } | null>(null);
  useEffect(() => {
    if (!agregado) return;
    const t = window.setTimeout(() => setAgregado(null), 4000);
    return () => window.clearTimeout(t);
  }, [agregado]);
  const abrirFicha = (m: Prenda, colores: Prenda[] | null = null) => {
    scrollGuardado.current = {
      ventana: window.scrollY,
      momento: document.querySelector(".armazon__momento")?.scrollTop ?? 0,
    };
    setColoresAbierto(colores);
    setAbierto(m);
  };
  useEffect(() => {
    memoria = { q, clase, pagina };
  }, [q, clase, pagina]);
  const lista = listaValida(encabezado.lista);
  /* Atajos del ERP: "12*polo blanca" busca la polo blanca y deja 12 piezas
   * listas para la talla que se toque. */
  const consulta = leerConsulta(q);
  /* v41 · 7-E. Con `/erp/productos` vivo, los descontinuados del ERP salen
   * del catálogo y del buscador (`catalogo-vivo.ts`); sin ERP, PRENDAS tal cual. */
  const productos = useProductosDelErp();
  const productosErp = productos.r?.datos ?? null;
  /* SIN JALÓN (Diego, 2026-10-21): el catálogo vivo se precarga desde el paso
   * 1 (`precarga-catalogo.ts`) y casi siempre ya está aquí. Si todavía no,
   * la rejilla espera en un solo esqueleto con las mismas medidas y se
   * reemplaza de una vez; nunca se pintan las curadas para luego saltar. */
  const esperandoCatalogo = productos.cargando;
  /* Sin foto no se ofrece por ahora (`seOfrece`, Diego 2026-10-13). */
  const catalogo = useMemo(
    () => catalogoVivo(PRENDAS, productosErp).filter(seOfrece),
    [productosErp],
  );
  /* Las familias se cuentan sobre el catálogo VIVO: con el ERP, sus modelos
   * entran a su clase real (`ITMCLSCD`) y el chip los encuentra. */
  const clasesDelCatalogo = useMemo(
    () => clasesConPrendas(catalogo, nombresVivos(productosErp)),
    [catalogo, productosErp],
  );
  /* «LO QUE SUELE COMPRAR» (Diego, 2026-11-30; `habituales.ts`). Se pide al
   * identificar al cliente (precarga en el paso 1) y aquí sale de la caché.
   * Atado a la clave: con otro cliente, lo del anterior no se ve nunca. */
  const claveCliente = encabezado.registrado ? encabezado.clienteClave.trim().toUpperCase() : "";
  const comprasCli = useComprasDelCliente(claveCliente || null);
  const datosCli = comprasCli.datos;
  const baseHabituales = useMemo(
    () =>
      datosCli ? calcularHabituales(datosCli.compras, catalogo, { ahora: datosCli.ahora }) : null,
    [datosCli, catalogo],
  );
  /* Agotadas al final y no agregables: se pregunta por las primeras 16. */
  const agotadosHabituales = useAgotadosDelErp(
    (baseHabituales?.habituales ?? []).slice(0, 16).map((h) => h.prenda.sku),
  );
  const resultadoHabituales = useMemo(
    () =>
      datosCli && baseHabituales
        ? calcularHabituales(datosCli.compras, catalogo, {
            ahora: datosCli.ahora,
            agotados: agotadosHabituales,
          })
        : null,
    [datosCli, baseHabituales, catalogo, agotadosHabituales],
  );
  const habituales = useMemo(() => resultadoHabituales?.habituales ?? [], [resultadoHabituales]);
  /* Las descontinuadas (sin equivalente en el catálogo) no se muestran: van
   * al reporte de la consola, con su modelo, para revisarlas. */
  useEffect(() => {
    const d = resultadoHabituales?.descontinuadas ?? [];
    if (d.length > 0)
      console.info(
        `[habituales] ${d.length} sin equivalente en el catálogo (no se muestran): ${d
          .map((x) => `${x.estilo} (${x.modelos.join("/")}, ${x.pedidos} ped.)`)
          .join(", ")}`,
      );
  }, [resultadoHabituales]);
  const puntajePorEstilo = useMemo(
    () => new Map(habituales.map((h) => [h.estilo, h.puntaje] as const)),
    [habituales],
  );
  const loCompra = (sku: string) => puntajePorEstilo.has(sku.trim().toUpperCase().slice(0, 10));
  /* Tocar una habitual: la ficha con el color habitual PROPUESTO; los demás
   * colores del modelo quedan a un toque (los que ha comprado, primero). */
  const abrirHabitual = (h: Habitual) => {
    const otros = catalogo.filter(
      (p) => p.sku.toUpperCase().slice(0, 10) === h.estilo && !h.colores.includes(p),
    );
    abrirFicha(h.prenda, [...h.colores, ...otros]);
  };
  /* Plegada / «Ver todas», atadas al cliente: con otro cliente, de cero. */
  const [vistaHab, setVistaHab] = useState({ clave: "", plegada: false, todas: false });
  const vistaViva =
    vistaHab.clave === claveCliente
      ? vistaHab
      : { clave: claveCliente, plegada: false, todas: false };
  const plegarHabituales = useCallback(
    () => setVistaHab({ clave: claveCliente, plegada: true, todas: false }),
    [claveCliente],
  );

  /* v45 · BÚSQUEDA QUE ENTIENDE CÓMO SE HABLA (`busqueda-semantica.ts`):
   * el texto de hoy primero, siempre; luego errores de dedo, abreviaturas del
   * ERP y, si el servidor contesta a tiempo, el significado. */
  const desplegados = useMemo(
    () => new Map(catalogo.map((m) => [m.sku, textoDeLaPrenda(m)] as const)),
    [catalogo],
  );
  const vocabulario = useMemo(() => vocabularioDe(catalogo), [catalogo]);
  /* SKU de 15 (modelo + talla), como en el ERP o en la etiqueta: se busca
   * por su modelo de 13. Y sin acentos: «bambu» encuentra «BAMBÚ». */
  const skuConTalla = useMemo(
    () =>
      partirSkuConTalla(consulta.texto, (modelo) =>
        catalogo.some((m) => m.sku.toUpperCase() === modelo),
      ),
    [consulta.texto, catalogo],
  );
  const textoBuscado = paraComparar(skuConTalla ? skuConTalla.modelo : consulta.texto.trim());
  const puntajesSemanticos = usePuntajesSemanticos(
    skuConTalla ? "" : consultaParaElModelo(textoBuscado),
  );
  const busqueda = useMemo(() => {
    const t = textoBuscado;
    const ofrecibles = catalogo
      .filter((m) => {
        /* Lo que la lista del pedido no cotiza no se ofrece. Pero la prenda que
         * la Lista de Precios OFICIAL no cotiza en NINGUNA lista sí se muestra:
         * tiene foto real y existe en el almacén, y esconderla haría creer que
         * no existe. Se ve, se declara y no se puede pedir. */
        return !(m.cotizable && !rangoPrenda(m.sku, lista));
      })
      /* Primero lo que se puede vender, y dentro de eso lo que tiene foto:
       * en mostrador se compra viendo, pero no se ofrece lo que no se cobra.
       * Con ranking real del ERP, lo más vendido primero (`compararPrendas`). */
      .sort(compararPrendas(undefined, t ? desempateHabitual(puntajePorEstilo) : undefined));
    if (!t) return { lista: ofrecibles, exactas: ofrecibles.length, rescatadas: 0, cambios: [] };
    return buscarHibrido(
      ofrecibles,
      t,
      vocabulario,
      (m) => desplegados.get(m.sku) ?? "",
      puntajesSemanticos,
    );
  }, [
    textoBuscado,
    lista,
    catalogo,
    puntajePorEstilo,
    vocabulario,
    desplegados,
    puntajesSemanticos,
  ]);
  const resultadosDeTodas = busqueda.lista;
  const resultados = useMemo(
    () =>
      clase === "Todas" ? resultadosDeTodas : resultadosDeTodas.filter((m) => m.clase === clase),
    [clase, resultadosDeTodas],
  );
  /* LOS CONTADORES DICEN LO QUE HAY CON LA BÚSQUEDA (auditoría 2026-11-14):
   * con «zzzxx» los chips seguían diciendo «Todas 498 · Camisas 115». Con
   * texto se cuenta lo que esa búsqueda encuentra en cada familia. */
  const conTexto = consulta.texto.trim() !== "";
  const resultadosSinFamilia = conTexto ? resultadosDeTodas : null;
  const clases = useMemo(() => {
    if (!conTexto || !resultadosSinFamilia) return clasesDelCatalogo;
    const n = new Map<string, number>();
    for (const m of resultadosSinFamilia) n.set(m.clase, (n.get(m.clase) ?? 0) + 1);
    return clasesDelCatalogo.map((c) => ({ ...c, n: n.get(c.clase) ?? 0 }));
  }, [conTexto, resultadosSinFamilia, clasesDelCatalogo]);
  const totalDeTodas =
    conTexto && resultadosSinFamilia ? resultadosSinFamilia.length : catalogo.length;

  /* Al montar no: la página que se recuerda no se pisa con la primera. */
  const filtrosMontados = useRef(false);
  useEffect(() => {
    if (!filtrosMontados.current) {
      filtrosMontados.current = true;
      return;
    }
    setPagina(0);
  }, [q, clase, lista]);

  /* Resultado unico se abre solo, como en el ERP: un toque menos, y en mostrador
   * los toques se cuentan. Solo con busqueda escrita, para no abrir una ficha
   * cuando el filtro de clase deja una sola prenda por casualidad. */
  /* La búsqueda recordada al volver al catálogo no reabre su hoja: atrás que
   * vuelve a abrir lo que se acaba de cerrar no es atrás. */
  const busquedaRecordada = useRef<string | null>(mem.q || null);
  useEffect(() => {
    if (busquedaRecordada.current !== null) {
      if (q === busquedaRecordada.current) return;
      busquedaRecordada.current = null;
    }
    /* v45 · Sólo la coincidencia de TEXTO se abre sola: lo que encontró una
     * corrección de dedo o el significado se enseña, no se abre (con
     * «uniforme medico» la corrección sola daba MEDIO MANDIL y se abría). */
    const exactas = new Set(busqueda.lista.slice(0, busqueda.exactas));
    const unicas = resultados.filter((m) => exactas.has(m));
    if (consulta.texto.trim().length >= 3 && unicas.length === 1 && !abierto) {
      abrirFicha(unicas[0]!);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultados, consulta.texto]);

  const enCarrito = partidas.reduce((a, p) => a + piezasDe(p), 0);
  const prendasContadas = useContador(resultados.length);

  /* EL CARRUSEL CABE EN EL ALTO. La página no baja (regla 1 del rediseño):
   * se mide cuánto espacio queda entre la rejilla y el pie, y de ahí salen
   * las filas, las columnas y el alto de cada tarjeta. Se vuelve a medir si
   * la tablet gira. Solo en efecto: en render no hay `window`. */
  const rejillaRef = useRef<HTMLDivElement | null>(null);
  const pieRef = useRef<HTMLDivElement | null>(null);
  const [medida, setMedida] = useState({ cols: 5, filas: 2, alto: 250, hueco: 14, disp: 514 });
  useLayoutEffect(() => {
    const medir = () => {
      const caja = rejillaRef.current;
      if (!caja) return;
      const r = caja.getBoundingClientRect();
      const pie = pieRef.current?.getBoundingClientRect().height ?? 72;
      const W = window.innerWidth;
      const hueco = W >= 1600 ? 22 : 14;
      // El paso vive dentro de `.armazon__momento`, que termina antes que la
      // ventana (encima del pie del armazón): se mide contra su fondo.
      const fondo =
        caja.closest(".armazon__momento")?.getBoundingClientRect().bottom ?? window.innerHeight;
      const disponible = Math.max(150, fondo - r.top - pie - 22);
      /* LA VITRINA (Diego, 2026-11-30: «unas 8-12 prendas, unas 4 por fila
       * tal vez»). Columnas fijas por ancho, no por tarjeta mínima: 6 en
       * 1920, 5 en el iPad horizontal (DIGITALIZACIÓN ocupa el primer lugar
       * de la página 1, DEFINIDO 2026-11-04: con 4×2 quedaban 7 prendas), 3
       * en vertical, 2 en angosto. Las filas salen del alto: al menos 2
       * cuando caben, y la tarjeta conserva un formato de retrato. */
      const anchoRejilla = Math.max(200, r.width - 2 * (46 + 10));
      const cols = anchoRejilla < 520 ? 2 : anchoRejilla < 860 ? 3 : W >= 1600 ? 6 : 5;
      const anchoCelda = (anchoRejilla - hueco * (cols - 1)) / cols;
      const altoIdeal = Math.min(Math.max(anchoCelda * 1.1, 170), 340);
      const caben = Math.floor((disponible + hueco) / (altoIdeal + hueco));
      const filas = Math.max(disponible >= 2 * 150 + hueco ? 2 : 1, Math.min(4, caben));
      const alto = Math.min(
        Math.floor((disponible - hueco * (filas - 1)) / filas),
        Math.round(anchoCelda * 1.7),
      );
      setMedida((m) =>
        m.cols === cols &&
        m.filas === filas &&
        m.alto === alto &&
        m.hueco === hueco &&
        m.disp === Math.floor(disponible)
          ? m
          : { cols, filas, alto, hueco, disp: Math.floor(disponible) },
      );
    };
    medir();
    window.addEventListener("resize", medir);
    /* v46 (1-dic, 1536×698): «Qué sigue» y los avisos de arriba aparecen
     * DESPUÉS de medir y empujaban la rejilla; «Atrás» y «Ver pedido y
     * continuar» quedaban bajo el pie de estado. Se vuelve a medir cuando
     * cambia lo de arriba o el pie, no sólo al girar la tablet. */
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => medir());
    const momento = rejillaRef.current?.closest(".armazon__momento");
    if (ro && momento?.firstElementChild) ro.observe(momento.firstElementChild);
    if (ro && pieRef.current) ro.observe(pieRef.current);
    return () => {
      window.removeEventListener("resize", medir);
      ro?.disconnect();
    };
  }, [consulta.cantidad, abierto, esperandoCatalogo]);
  /* EL CATÁLOGO SE QUEDA DONDE ESTABA (Diego, 2026-10-16): al abrir una
   * ficha se guarda el scroll (de la ventana y de `.armazon__momento`, que es
   * quien desplaza el paso); al cerrarla se devuelve antes de pintar, y otra
   * vez en el siguiente cuadro, cuando la rejilla ya se midió. */
  const scrollGuardado = useRef<{ ventana: number; momento: number } | null>(null);
  useLayoutEffect(() => {
    if (abierto || !scrollGuardado.current) return;
    const g = scrollGuardado.current;
    scrollGuardado.current = null;
    const devolver = () => {
      const mo = document.querySelector(".armazon__momento");
      if (mo) mo.scrollTop = g.momento;
      window.scrollTo(window.scrollX, g.ventana);
    };
    devolver();
    const id = requestAnimationFrame(devolver);
    return () => cancelAnimationFrame(id);
  }, [abierto]);
  const porPagina = medida.cols * medida.filas;
  /* La tarjeta DIGITALIZACIÓN va primero en la página 1, sin filtro de familia
   * ni vitrina, y con la búsqueda vacía o que diga «digit». Ocupa un lugar de la
   * rejilla: las prendas se recorren uno, no se esconde ninguna. */
  /* «LO QUE SUELE COMPRAR» (v44): sus tarjetas son las primeras de la página 1,
   * después de DIGITALIZACIÓN; sólo con el catálogo sin filtros ni búsqueda.
   * Con «Ver todas», la rejilla enseña sólo las habituales. */
  const sinFiltros = !conTexto && clase === "Todas";
  const conHabituales =
    !!claveCliente &&
    sinFiltros &&
    !esperandoCatalogo &&
    habituales.length > 0 &&
    !vistaViva.plegada;
  const soloHabituales = conHabituales && vistaViva.todas;
  const conDigi =
    !soloHabituales &&
    clase === "Todas" &&
    (consulta.texto.trim() === "" || /digit/i.test(consulta.texto));
  const enRejilla = Math.max(
    1,
    Math.min(MAX_EN_SECCION, porPagina - (conDigi ? 1 : 0) - Math.min(2, medida.cols - 1)),
  );
  const habEnRejilla = conHabituales
    ? soloHabituales
      ? habituales
      : habituales.slice(0, enRejilla)
    : [];
  /* La que ya va arriba no se repite abajo. */
  const yaArriba = new Set(habEnRejilla.map((h) => h.prenda.sku));
  const cuerpo = soloHabituales
    ? []
    : yaArriba.size
      ? resultados.filter((m) => !yaArriba.has(m.sku))
      : resultados;
  const cabeza: ({ t: "digi" } | { t: "hab"; h: Habitual })[] = [
    ...(conDigi ? [{ t: "digi" as const }] : []),
    ...habEnRejilla.map((h) => ({ t: "hab" as const, h })),
  ];
  const totalCeldas = cabeza.length + cuerpo.length;
  const paginas = Math.max(1, Math.ceil(totalCeldas / porPagina));
  const paginaViva = Math.min(pagina, paginas - 1);
  const desde = paginaViva * porPagina;
  const cabezaVisible = cabeza.slice(desde, desde + porPagina);
  const visibles = cuerpo.slice(
    Math.max(0, desde - cabeza.length),
    Math.max(0, desde + porPagina - cabeza.length),
  );
  /* Lo que distingue a cada prenda de sus vecinas va primero (CAB, DAMA, ML). */
  const nombresEnTarjeta = nombresParaTarjetas(visibles.map((m) => m.descripcion));
  const nombresHabituales = nombresParaTarjetas(
    cabezaVisible.flatMap((c) => (c.t === "hab" ? [c.h.prenda.descripcion] : [])),
  );
  /* v41 · 7-D. La prenda que el ERP da por agotada en todas sus tallas se
   * queda en la rejilla, deshabilitada y diciendo por qué. */
  const enCarrusel = vista === "carrusel";
  const agotados = useAgotadosDelErp(enCarrusel ? [] : visibles.map((m) => m.sku));
  /* Las mismas celdas de la cuadrícula, en el mismo orden (DIGITALIZACIÓN, lo
   * que suele comprar, el resto), una por lugar del carrusel. */
  const piezasDelCarrusel: PiezaDelCarrusel[] = enCarrusel
    ? [
        ...cabeza.map((c): PiezaDelCarrusel =>
          c.t === "digi"
            ? {
                t: "digi",
                precio: precioDeLaDigitalizacion(lista),
                onAbrir: () => setDigiAbierta(true),
              }
            : {
                t: "prenda",
                prenda: c.h.prenda,
                marca: TEXTO_DEL_MOTIVO[c.h.motivo],
                razon: razonBreve(c.h),
                agotada: c.h.agotada,
                onAbrir: () => abrirHabitual(c.h),
              },
        ),
        ...cuerpo.map((m): PiezaDelCarrusel => ({
          t: "prenda",
          prenda: m,
          marca: conTexto && loCompra(m.sku) ? "Lo compra" : undefined,
          onAbrir: () => abrirFicha(m),
        })),
      ]
    : [];
  const [direccion, setDireccion] = useState<"adelante" | "atras">("adelante");
  const puntadaViva = paginas <= 9 ? paginaViva : Math.round((paginaViva / (paginas - 1)) * 8);
  const irAPagina = (p: number) => {
    setDireccion(p >= paginaViva ? "adelante" : "atras");
    setPagina(Math.max(0, Math.min(paginas - 1, p)));
  };

  /* UN NIVEL DE ATRÁS (Diego, 2026-10-15): con la hoja de una prenda abierta,
   * atrás la cierra; en la página 2 o más, regresa una página; en la primera,
   * manda el bloque de arriba (paso 2, datos del cliente). El botón «Atrás» de
   * la pantalla usa este mismo camino (`volverComoElNavegador`). */
  useNivelAtras({
    profundidad: 2,
    puede: () => abierto !== null || digiAbierta || paginaViva > 0,
    volver: () =>
      digiAbierta ? setDigiAbierta(false) : abierto ? setAbierto(null) : irAPagina(paginaViva - 1),
  });
  useMarcarPaso("3");
  /* Cada página y la hoja de la prenda son un nodo de la pila de atrás. */
  useSubNodo(abierto ? "3·hoja" : digiAbierta ? "3·digitalizacion" : `3·p${paginaViva}`);

  /* LA HOJA DE LA PRENDA OCUPA EL PASO: el catálogo no se ve detrás (medido
   * en producción: con la hoja encima, la rejilla de atrás competía con las
   * tallas). Se vuelve al catálogo con la misma búsqueda y la misma página. */
  if (digiAbierta) {
    return (
      <div className="mx-auto w-full max-w-6xl min-[1600px]:max-w-[1720px]">
        <HojaDigitalizacion
          onCerrar={() => setDigiAbierta(false)}
          onListo={() => setDigiAbierta(false)}
        />
      </div>
    );
  }
  if (abierto) {
    return (
      <div className="mx-auto w-full max-w-6xl min-[1600px]:max-w-[1720px]">
        <FichaPrenda
          key={abierto.sku}
          porAsignar={consulta.cantidad}
          prenda={abierto}
          lista={lista}
          colores={coloresAbierto}
          onCambiarColor={setAbierto}
          onCerrar={() => {
            setAbierto(null);
            setColoresAbierto(null);
          }}
          onAgregar={(renglones, irABordado) => {
            const id = agregarPartida({
              modelo: abierto.sku,
              descripcion: abierto.descripcion,
              color: abierto.color,
              genero: abierto.genero || "NA",
              material: abierto.material,
              mangaBase: abierto.manga,
              lista,
              mc: false,
              renglones,
              costoCintas: 0,
            });
            /* «AL CARRITO» CIERRA LA FICHA (Diego, 2026-10-19; sustituye
             * «se queda en la ficha» del 2026-10-16): la ficha sale con su
             * animación (`FichaPrenda` llama a su `cerrar`) y el catálogo
             * vuelve con la misma búsqueda, página y scroll (`scrollGuardado`).
             * Solo «Bordar» abre el estudio, y con ESTA prenda. */
            if (irABordado) {
              scrollGuardado.current = null;
              setAbierto(null);
              onContinuar(id);
              return;
            }
            const piezas = renglones.reduce((a, r) => a + r.cantidad, 0);
            setAgregado((a) => ({
              piezas,
              descripcion: abierto.descripcion,
              k: (a?.k ?? 0) + 1,
            }));
          }}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl min-[1600px]:max-w-[1720px] flex-col">
      {/* LA CABECERA DE LA TIENDA (v44, 2026-11-30: «que en el catálogo quepan
       * más prendas»): la pregunta va en un renglón, a la izquierda, y a su
       * derecha lo que acaba de entrar al pedido y «Lo que suele comprar». El
       * nombre completo (B31) sigue en el `title`. */}
      <div className="prendas-cabecera">
        <h2
          className="prendas-pregunta prendas-pregunta--catalogo"
          title={`¿Qué prendas lleva ${encabezado.cliente.trim() || "el cliente"}?`}
        >
          ¿Qué prendas lleva {encabezado.cliente.trim() || "el cliente"}?
        </h2>
        {/* Lo que acaba de entrar al pedido (Diego, 2026-10-19): no tapa nada
         * ni toma el foco; se apaga solo. */}
        <p
          role="status"
          aria-live="polite"
          data-testid="catalogo-agregado"
          className="prendas-agregado text-sm font-semibold text-[var(--tela-azure)]"
        >
          {agregado ? TEXTOS.pedido.agregado(agregado.descripcion, agregado.piezas) : ""}
        </p>
        {/* «LO QUE SUELE COMPRAR»: sus tarjetas son las primeras de la
         * rejilla; aquí sólo su nombre y, si caben, «Ver todas» y «Ocultar».
         * Al buscar se oculta y las habituales llevan «Lo compra». */}
        {claveCliente && sinFiltros && !esperandoCatalogo && (
          <LoQueSueleComprar
            n={habituales.length}
            enRejilla={enRejilla}
            cargando={comprasCli.cargando}
            plegada={vistaViva.plegada}
            todas={vistaViva.todas}
            origen={datosCli?.origen ?? null}
            onPlegar={plegarHabituales}
            onDesplegar={() => setVistaHab({ clave: claveCliente, plegada: false, todas: false })}
            onTodas={(todas) => {
              setVistaHab({ clave: claveCliente, plegada: false, todas });
              setPagina(0);
            }}
          />
        )}
      </div>
      {/* 2026-11-24 · Las cajas de compras anteriores se fueron: botón flotante
       * «Historial de pedidos» con la lista total y la hoja de cada pedido. */}
      <HistorialDePedidos />

      <div className="mt-2">
        {/* El buscador (v48: sin género ni vitrinas a su lado). */}
        <div className="prendas-fila-busqueda">
          <label className="prendas-buscador">
            <Search aria-hidden />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar: playera, polo, filipina, color, modelo…"
              data-testid="buscador-de-prendas"
              enterKeyHint="search"
              className="tela-campo"
            />
          </label>
          <BotonBuscadorDeLogotipos />
          <BotonPedidoDesdeArchivo
            onAgregado={(piezas) =>
              setAgregado((a) => ({
                piezas,
                descripcion: "lo leído del pedido",
                k: (a?.k ?? 0) + 1,
              }))
            }
          />
          <ConmutadorDeVista
            vista={vista}
            onCambiar={(v) => {
              setVista(v);
              setPagina(0);
            }}
          />
        </div>
        {conTexto && (busqueda.cambios.length > 0 || busqueda.rescatadas > 0) && (
          <p className="prendas-aviso mt-2" data-testid="busqueda-entendida" aria-live="polite">
            {busqueda.cambios.length > 0 && (
              <>
                Buscando <strong>{busqueda.cambios.map((c) => c.a).join(", ")}</strong> (escribiste{" "}
                {busqueda.cambios.map((c) => c.de).join(", ")}).{" "}
              </>
            )}
            {busqueda.rescatadas > 0 &&
              (busqueda.exactas === 0
                ? `Sin coincidencia exacta: ${busqueda.rescatadas === 1 ? "la más parecida" : "las más parecidas"} a lo que escribiste.`
                : `Al final, ${busqueda.rescatadas} ${busqueda.rescatadas === 1 ? "parecida" : "parecidas"} a lo que escribiste.`)}
          </p>
        )}
        {consulta.cantidad != null && (
          <p className="prendas-aviso mt-2 font-semibold">
            {avisoMultiplicador(consulta.cantidad)}
          </p>
        )}
        {/* LAS FAMILIAS: el nombre oficial del ERP (ITMCLSDC; `familias-del-erp.ts`),
         * el mismo de `NOMBRE_CLASE` que lleva cada
         * tarjeta. Tira con scroll táctil, imán por chip, desvanecido en los
         * bordes y una invitación a deslizar una vez por sesión (`useCarretes`). */}
        {/* NV-5 (bitácora de ingenieros, 2026-12-04): la barra se cortaba a la
         * derecha y no había cómo moverse sin ponerse justo en la orilla. Una
         * flecha de 44 px a cada lado, sólo cuando hay familias escondidas de
         * ese lado (`data-izq` / `data-der` de `useCarretes`). */}
        <div className="prendas-carretes-marco" data-testid="prendas-carretes-marco">
          <button
            type="button"
            data-lado="izq"
            data-testid="familias-anterior"
            aria-label="Familias anteriores"
            className="prendas-carretes-flecha mov-toque"
            onClick={() => {
              const el = carretesRef.current;
              el?.scrollBy({ left: -Math.max(160, el.clientWidth * 0.7), behavior: "smooth" });
            }}
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <div
            ref={carretesRef}
            role="group"
            aria-label="Categorías"
            className="prendas-carretes"
            data-testid="prendas-carretes"
          >
            {[
              { clase: "Todas", nombre: "Todas", n: totalDeTodas },
              ...(esperandoCatalogo ? [] : clases),
            ].map((c, i) => (
              <button
                key={c.clase}
                type="button"
                aria-pressed={clase === c.clase}
                /* Sin resultados con esta búsqueda: tono bajo, sin quitarlo ni
                 * moverlo (v44 S-H5). */
                aria-disabled={conTexto && c.n === 0 && clase !== c.clase ? true : undefined}
                onClick={(ev) => {
                  setClase(c.clase);
                  centrarChip(ev.currentTarget);
                }}
                style={{ "--i": i } as React.CSSProperties}
                className="tela-chip prendas-carrete mov-toque"
              >
                {c.nombre}
                <span className="chip-conteo">{esperandoCatalogo ? "…" : c.n}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            data-lado="der"
            data-testid="familias-siguiente"
            aria-label="Más familias"
            className="prendas-carretes-flecha mov-toque"
            onClick={() => {
              const el = carretesRef.current;
              el?.scrollBy({ left: Math.max(160, el.clientWidth * 0.7), behavior: "smooth" });
            }}
          >
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
        {/* CAT-01 (bitácora de ingenieros, 2026-12-04): sin respuesta del ERP el
         * catálogo sale de la copia y no se puede filtrar lo descontinuado de
         * hoy. Se dice a la vista; antes se ofrecía todo sin aviso. */}
        {!esperandoCatalogo && !catalogoVerificado(productosErp) && (
          <p
            role="status"
            data-testid="catalogo-sin-verificar"
            className="prendas-aviso mt-1 font-semibold text-destructive"
          >
            {AVISO_CATALOGO_SIN_VERIFICAR}
          </p>
        )}
      </div>
      <div ref={rejillaRef} className="mt-1 min-w-0">
        {/* ESTADO VACÍO: Paso1 y Paso3 ya dicen "sin resultados" cuando la
         * búsqueda no encuentra nada; este catálogo se quedaba mudo. */}
        {esperandoCatalogo ? (
          <div className="prendas-carrusel" data-testid="catalogo-esqueleto" aria-busy="true">
            <span aria-hidden className="prendas-flecha" />
            {/* El esqueleto de siempre (`estados/Cargando.tsx`) con la medida
             * viva de la rejilla: mismas columnas, alto y hueco que las tarjetas
             * que vienen, así que al llegar el catálogo nada se recorre. */}
            <EsqueletoRejilla
              tarjetas={porPagina}
              etiqueta="Cargando el catálogo"
              medida={medida}
              className="min-w-0"
            />
            <span aria-hidden className="prendas-flecha" />
          </div>
        ) : totalCeldas === 0 ? (
          <div className="grid place-items-center" style={{ minHeight: medida.alto }}>
            <EstadoVacio
              icono={SearchX}
              titulo={`Sin prendas para esa búsqueda${clase !== "Todas" ? ` en ${clase}` : ""}.`}
              detalle="Prueba con otra palabra o toca «Todas»."
            />
          </div>
        ) : enCarrusel ? (
          <CarruselDePrendas
            piezas={piezasDelCarrusel}
            lista={lista}
            clase={clase}
            alto={medida.disp}
            inicial={centroRef.current}
            llave={`${clase}|${consulta.texto}|${soloHabituales}|${lista}`}
            onCentro={(i) => {
              centroRef.current = i;
              centroRecordado = i;
            }}
          />
        ) : (
          <div className="prendas-carrusel">
            <button
              type="button"
              onClick={() => irAPagina(paginaViva - 1)}
              disabled={paginaViva === 0}
              aria-label="Página anterior"
              className="prendas-flecha"
            >
              <ChevronLeft className="size-6" />
            </button>
            <ul
              key={`${paginaViva}-${clase}-${consulta.texto}-${soloHabituales}`}
              data-direccion={direccion}
              className="grid prendas-rejilla"
              style={
                {
                  "--cols": medida.cols,
                  "--alto-tarjeta": `${medida.alto}px`,
                  "--hueco-rejilla": `${medida.hueco}px`,
                } as React.CSSProperties
              }
            >
              {cabezaVisible.map((c, i) =>
                c.t === "digi" ? (
                  <li key="digitalizacion">
                    <TarjetaDigitalizacion lista={lista} onAbrir={() => setDigiAbierta(true)} />
                  </li>
                ) : (
                  <li key={`hab-${c.h.estilo}`} style={{ "--i": i } as React.CSSProperties}>
                    <TarjetaPrenda
                      prenda={c.h.prenda}
                      indice={i}
                      nombre={nombresHabituales[i - (cabezaVisible[0]?.t === "digi" ? 1 : 0)]}
                      clase={clase}
                      lista={lista}
                      agotada={c.h.agotada}
                      onAbrir={() => abrirHabitual(c.h)}
                      marca={TEXTO_DEL_MOTIVO[c.h.motivo]}
                      razon={razonBreve(c.h)}
                      testId="tarjeta-habitual"
                    />
                  </li>
                ),
              )}
              {visibles.map((m, i) => (
                <li key={m.sku} style={{ "--i": i + cabezaVisible.length } as React.CSSProperties}>
                  <TarjetaPrenda
                    prenda={m}
                    indice={i}
                    nombre={nombresEnTarjeta[i]}
                    clase={clase}
                    lista={lista}
                    agotada={agotados.has(m.sku.toUpperCase())}
                    onAbrir={() => abrirFicha(m)}
                    marca={conTexto && loCompra(m.sku) ? "Lo compra" : undefined}
                  />
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => irAPagina(paginaViva + 1)}
              disabled={paginaViva === paginas - 1}
              aria-label="Página siguiente"
              className="prendas-flecha"
            >
              <ChevronRight className="size-6" />
            </button>
          </div>
        )}
      </div>

      <div ref={pieRef} className="mt-4 flex flex-wrap items-center gap-3">
        <BotonAtras onClick={() => volverComoElNavegador(onAtras)} tamano="size-5" />
        {paginas > 1 && !enCarrusel && (
          <nav aria-label="Páginas de prendas" className="prendas-puntadas flex-1">
            {Array.from({ length: Math.min(paginas, 9) }, (_, i) => (
              <span
                key={i}
                aria-hidden
                className="prendas-puntada"
                data-activa={i === puntadaViva ? "" : undefined}
              />
            ))}
            <span className="ml-2 whitespace-nowrap">
              {paginaViva + 1} de {paginas} · {Math.round(prendasContadas)}{" "}
              {Math.round(prendasContadas) === 1 ? "prenda" : "prendas"}
            </span>
          </nav>
        )}
        {/* EL AVANCE ES EL CARRITO, NO EL BORDADO. Ahí se ve el pedido
         * completo, se marca qué prendas llevan bordado y se pasa a pagar.
         * Bordar sigue a un toque —«Bordar» en la hoja de la prenda o
         * en el carrito—, pero ya no es el único camino hacia adelante. */}
        <button
          type="button"
          onClick={() => (onVerCarrito ? onVerCarrito() : onContinuar())}
          disabled={partidas.length === 0 && digitalizaciones.length === 0}
          data-avanza="si"
          data-testid="ver-pedido-y-continuar"
          className="tela-boton-hilo ml-auto"
        >
          <ShoppingCart className="size-5" />
          {TEXTOS.pedido.verYContinuar}
          {enCarrito > 0 && (
            <span className="rounded-full bg-[var(--tela-azure)] px-2 py-0.5 text-xs tabular-nums">
              {enCarrito}
            </span>
          )}
          <ArrowRight className="size-5" strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}

/* ── Ficha de producto ───────────────────────────────────────────────────── */

function FichaPrenda({
  porAsignar,
  prenda,
  lista,
  colores,
  onCambiarColor,
  onCerrar,
  onAgregar,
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
  const consultaArticulo = useArticuloDelErpActualizable(prenda.sku);
  const articulo = consultaArticulo.r?.datos ?? null;
  /* EL PRECIO: `/api/v1/precios` con la lista del ERP, la MISMA ruta y la MISMA
   * cuenta (`precio-vivo.ts`) con que cobra el servidor. Si no, el pedido se
   * rechazaba por «monto distinto al firmado». Sin respuesta, copia declarada. */
  const consultaPrecios = usePreciosDelModelo(prenda.sku, listaErp(lista));
  const tablaDePrecios = useMemo(
    () => tablaDeLaRespuesta(prenda.sku, lista, consultaPrecios.r),
    [prenda.sku, lista, consultaPrecios.r],
  );
  const actualizarPrecios = () => {
    consultaArticulo.actualizar();
    consultaPrecios.actualizar();
  };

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
    const mo = document.querySelector(".armazon__momento");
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
  }, []);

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
                    <button
                      type="button"
                      onClick={actualizarPrecios}
                      className="text-[11px] font-semibold text-[var(--tela-texto-2)] underline underline-offset-2"
                    >
                      Actualizar precios
                    </button>
                    <BotonExistencias
                      sku={prenda.sku}
                      descripcion={modelo.descripcion}
                      etiquetaDeTalla={(t) => ETIQUETA.get(t)}
                      ordenDeTalla={(t) => ORDEN.get(t)}
                      className="inline-flex min-h-11 items-center self-start rounded-[var(--tela-radio-s)] border border-[var(--tela-navy)] px-4 text-sm font-semibold text-[var(--tela-navy)]"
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
                  className="mt-2 inline-flex min-h-11 items-center self-start rounded-[var(--tela-radio-s)] border border-[var(--tela-navy)] px-4 text-sm font-semibold text-[var(--tela-navy)]"
                />
              )}

              {skus.length > 0 && (
                /* SUC-1 (bitácora de ingenieros, 2026-12-04): el encabezado de
                 * la captura queda fijo al desplazarse la columna. */
                <div
                  data-testid="encabezado-de-tallas"
                  className="prendas-tallas__encabezado mt-2 flex min-h-8 items-center gap-2"
                >
                  <p className="text-sm font-semibold">¿Qué tallas y cuántas?</p>
                  {/* v51: la pista vive sólo mientras no hay nada capturado. */}
                  {piezas === 0 && (
                    <p className="text-xs text-[var(--tela-texto-2)]">
                      Toca el número para escribirlo
                    </p>
                  )}
                  {piezas > 0 && (
                    <button
                      type="button"
                      onClick={() => setCant({})}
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
              {skus.length > 0 && (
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
                             * toca se lleva las 12. Si no, el toque lleva al campo. */
                            if (multiplica) elegir(s.sku, porAsignar);
                            campos.current.get(s.sku)?.focus({ preventScroll: true });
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
              {(skus.some((s) => extraDeTalla(s.precio)) ||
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
                <p
                  key={piezas}
                  className="flip-num text-[13px] font-semibold text-[var(--tela-texto-2)] tabular-nums"
                >
                  {Math.round(piezasContadas)}{" "}
                  {Math.round(piezasContadas) === 1 ? "pieza" : "piezas"} · {marcadas.length}{" "}
                  {marcadas.length === 1 ? "talla" : "tallas"}
                </p>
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
                volarConHilo(fotoRef.current);
                onAgregar(renglones(), false);
                /* Se limpia lo capturado (un segundo toque no duplica) y la
                 * ficha se cierra sola (Diego, 2026-10-19). */
                setCant({});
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
