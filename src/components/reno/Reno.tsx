import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  Check,
  ImageOff,
  ImageUp,
  Loader2,
  Mic,
  MicOff,
  Minus,
  Plus,
  Send,
  Search,
  ShieldAlert,
  ShoppingCart,
  Sparkles,
  Trash2,
  Undo2,
} from "lucide-react";
import { fotoDe } from "@/lib/fotos";
import { PRENDAS, type Lista, type Prenda } from "@/lib/catalogo-oficial";
import { formatoMXN, listaValida } from "@/lib/precios";
import {
  cmDeTamano,
  OPCIONES_TAMANO,
  POSICIONES_PREVIA,
  precioBordado,
  type TamanoBordado,
} from "@/lib/bordado";
import { urlArteLogo, nombreDeLogo } from "@/lib/logos-norte-url";
import { cotizar } from "@/lib/reno/cotizar";
import { pensar, type AccionPropuesta } from "@/lib/reno/cerebro";
import { anotar } from "@/lib/reno/bitacora";
import type { FilaLogo, Sugerencias } from "@/lib/logos-busqueda";
import {
  CHIPS_INICIO,
  mensajePaso,
  pendienteDe,
  responder,
  respuestaAplicar,
  SALUDO_RENO,
  tallasConPrecio,
  type Accion,
  type Logo,
  type Pendiente,
  type Respuesta,
} from "@/lib/reno";
import { ELECCION_INICIAL, usePedido, type RenglonTalla } from "@/lib/pedido-erp";

/* RENO en pantalla. Acompaña todo el pedido: en el paso 2 es la superficie
 * principal, y de ahí en adelante vive en la columna derecha para que el
 * cliente pueda pedir algo en voz normal en cualquier momento.
 */

type Msj = {
  de: "reno" | "cliente";
  texto: string;
  accion?: Accion;
  chips?: string[];
  imagen?: string;
};

type Dictado = {
  start: () => void;
  stop: () => void;
  abort: () => void;
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

export function Reno({
  variante,
  paso,
  onIrPrendas,
  onIrBordado,
  onIrCerrar,
  onSubirLogo,
}: {
  variante: "principal" | "columna";
  /** Ventana en la que está la vendedora. RENO contesta según dónde esté. */
  paso: number;
  onIrPrendas?: () => void;
  onIrBordado?: () => void;
  onIrCerrar?: () => void;
  onSubirLogo?: () => void;
}) {
  const {
    encabezado,
    partidas,
    opciones,
    agregarPartida,
    eliminarPartida,
    setEleccion,
    quitarPosicion,
    actualizarRenglon,
    actualizarPartida,
    cambiarListaGlobal,
    totales,
    respaldar,
    deshacer,
    respaldo,
    folio,
  } = usePedido();
  const lista = listaValida(encabezado.lista);

  const [msjs, setMsjs] = useState<Msj[]>([
    { de: "reno", texto: SALUDO_RENO, chips: [...CHIPS_INICIO] },
  ]);
  const [entrada, setEntrada] = useState("");
  /* La única memoria de la conversación: la pregunta que quedó abierta. */
  const [pendiente, setPendiente] = useState<Pendiente>(null);
  /* Ventana de "Deshacer": diez segundos después de cada escritura. El
   * deshacer revierte el estado directamente, sin volver a pasar por el
   * asistente, para que no pueda "interpretar" un arrepentimiento. */
  const [deshacerHasta, setDeshacerHasta] = useState(0);
  /* Id de la conversación. Solo le lleva la cuenta al presupuesto del chat: no
   * identifica a nadie y nace de nuevo con cada pedido. */
  const sesion = useRef(`s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
  const [pensando, setPensando] = useState(false);
  const [dictando, setDictando] = useState(false);
  const fin = useRef<HTMLDivElement | null>(null);
  const archivo = useRef<HTMLInputElement | null>(null);
  const reconocedor = useRef<Dictado | null>(null);

  /* Lo que el pedido ya trae puesto. Con esto RENO no vuelve a preguntar cuál
   * es el logotipo cada vez que se agrega una posición, y sabe qué bordados
   * hay para poder quitarlos. */
  const ultima = partidas[partidas.length - 1];
  const renglonVivo = ultima?.renglones.find((r) => r.cantidad > 0);
  const puestos = POSICIONES_PREVIA.filter((x) => renglonVivo?.elecciones[x.clave]?.logo);
  const elActual =
    puestos.length > 0 ? renglonVivo?.elecciones[puestos[puestos.length - 1]!.clave] : undefined;
  const logoActual: Logo | null = elActual?.logo
    ? { clave: elActual.logo, nombre: nombreDeLogo(elActual.logo, elActual.logoNombre), arte: 1 }
    : null;
  const posicionesConLogo = puestos.map((x) => x.clave);
  const tallasCapturadas = partidas.flatMap((p) =>
    p.renglones
      .filter((r) => r.cantidad > 0)
      .map((r) => ({ partidaId: p.id, talla: r.talla, cantidad: r.cantidad })),
  );

  const hayVoz = useMemo(
    () =>
      typeof window !== "undefined" &&
      Boolean(
        (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition ??
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition,
      ),
    [],
  );

  useEffect(() => {
    fin.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [msjs, pensando]);

  /* El transcript no sobrevive al cliente. Al cerrar el pedido o al cambiar de
   * persona atendida, la conversación se borra: lo que se dijo de un cliente no
   * lo puede leer el siguiente, y RENO tampoco lo puede usar como contexto. */
  const clienteAnterior = useRef(encabezado.cliente);
  const folioAnterior = useRef(folio);
  useEffect(() => {
    const cambioCliente = encabezado.cliente !== clienteAnterior.current;
    const cerroPedido = Boolean(folio) && folio !== folioAnterior.current;
    clienteAnterior.current = encabezado.cliente;
    folioAnterior.current = folio;
    if (!cambioCliente && !cerroPedido) return;
    setPendiente(null);
    setDeshacerHasta(0);
    setMsjs([{ de: "reno", texto: SALUDO_RENO, chips: [...CHIPS_INICIO] }]);
  }, [encabezado.cliente, folio]);

  /* RENO sabe en qué ventana está la vendedora: al cambiar de paso dice qué
   * se puede hacer ahí, para que el chat nunca quede desfasado de la pantalla. */
  const pasoAnterior = useRef(paso);
  useEffect(() => {
    if (paso === pasoAnterior.current) return;
    pasoAnterior.current = paso;
    const m = mensajePaso(paso, { conPartidas: partidas.length > 0, piezas: totales.prendas });
    if (!m) return;
    setPendiente(null);
    setMsjs((x) => [...x, { de: "reno", texto: m.texto, ...(m.chips ? { chips: m.chips } : {}) }]);
  }, [paso, partidas.length, totales.prendas]);

  function decir(r: Respuesta) {
    setMsjs((m) => [
      ...m,
      {
        de: "reno",
        texto: r.texto,
        ...(r.accion ? { accion: r.accion } : {}),
        ...(r.chips ? { chips: r.chips } : {}),
      },
    ]);
    setPendiente(pendienteDe(r.accion));
    if (r.accion?.tipo === "irBordado") onIrBordado?.();
    if (r.accion?.tipo === "irCerrar") onIrCerrar?.();
    if (r.accion?.tipo === "irPrendas") onIrPrendas?.();
    if (r.accion?.tipo === "subirLogo") onSubirLogo?.();
    // "pedirLogo" no aplica nada por su cuenta: lleva a la pantalla de bordado
    // para que la prenda se vea, y espera el toque de la vendedora.
    if (r.accion?.tipo === "pedirLogo") onIrBordado?.();
    if (r.accion?.tipo === "aplicar") aplicarBordado(r.accion);
    if (r.accion?.tipo === "quitarBordado") quitarBordado(r.accion.posiciones);
    if (r.accion?.tipo === "cantidad" || r.accion?.tipo === "duplicar") ejecutar(r.accion);
    if (r.accion?.tipo === "lista") {
      const nueva = r.accion.lista;
      conRespaldo("la lista de precios", () => cambiarListaGlobal(nueva));
    }
    if (r.accion?.tipo === "manga") {
      const a = r.accion;
      const p = partidas.find((x) => x.id === a.partidaId);
      if (p) {
        conRespaldo("la manga", () => {
          for (const rr of p.renglones.filter((x) => x.cantidad > 0)) {
            actualizarRenglon(p.id, rr.sku, { manga: a.manga, recorte: a.recorte });
          }
        });
      }
    }
    if (r.accion?.tipo === "express") {
      const a = r.accion;
      conRespaldo("el express", () => actualizarPartida(a.partidaId, { express: a.activo }));
    }
    if (r.accion?.tipo === "cotizar") void pedirCotizacion();
    if (r.accion?.tipo === "asesor") {
      anotar("asesor", r.accion.motivo, paso);
      setMsjs((m) => [
        ...m,
        {
          de: "reno",
          texto:
            "Ya quedó anotado para el asesor, con el motivo y sin ningún dato personal. Mientras llega, seguimos con lo que sí puedo resolver.",
        },
      ]);
    }
  }

  function enviar(texto: string) {
    const t = texto.trim();
    if (!t) return;
    setMsjs((m) => [...m, { de: "cliente", texto: t }]);
    setEntrada("");
    setPensando(true);
    void (async () => {
      try {
        if (await pensarConModelo(t)) {
          setPensando(false);
          return;
        }
      } catch {
        /* el respaldo local contesta igual */
      }
      decir(
        responder(t, lista, {
          paso,
          conPartidas: partidas.length > 0,
          piezas: totales.prendas,
          total: totales.total,
          pendiente,
          logoActual,
          tamanoActual: elActual?.tamano ?? null,
          posicionesConLogo,
          tallasCapturadas,
        }),
      );
      setPensando(false);
    })();
  }

  /* ── Voz. La reconoce el propio dispositivo: no sale audio de la tablet. */
  function alternarVoz() {
    if (dictando) {
      reconocedor.current?.stop();
      setDictando(false);
      return;
    }
    const C =
      (window as unknown as { SpeechRecognition?: new () => Dictado }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => Dictado })
        .webkitSpeechRecognition;
    if (!C) return;
    const r = new C();
    r.lang = "es-MX";
    r.continuous = false;
    r.interimResults = false;
    r.onresult = (ev) => {
      const dicho = ev.results[0]?.[0]?.transcript ?? "";
      if (dicho) enviar(dicho);
    };
    r.onend = () => setDictando(false);
    r.onerror = () => setDictando(false);
    reconocedor.current = r;
    r.start();
    setDictando(true);
  }

  /* ── Imagen. El caso real es "aquí está mi logotipo". */
  function conImagen(f: File | undefined) {
    if (!f) return;
    const lector = new FileReader();
    lector.onload = () => {
      const url = String(lector.result);
      setMsjs((m) => [
        ...m,
        { de: "cliente", texto: "Este es el logotipo", imagen: url },
        {
          de: "reno",
          texto:
            partidas.length === 0
              ? "Ya lo tengo. Primero elige la prenda y en cuanto la tengamos lo pongo y lo dejo listo para bordar."
              : "Ya lo tengo. Lo mando al estudio para dejarlo listo en un clic y te lo pongo en la prenda.",
        },
      ]);
      if (partidas.length > 0) {
        const p = partidas[partidas.length - 1]!;
        const r = p.renglones.find((x) => x.cantidad > 0);
        if (r) {
          setEleccion(p.id, r.sku, POSICIONES_PREVIA[0]!.clave, {
            ...ELECCION_INICIAL,
            logo: "ARTE-CLIENTE",
            logoNombre: url,
            arteDelCliente: true,
          });
        }
        onIrBordado?.();
      }
    };
    lector.readAsDataURL(f);
  }

  /* ── Acciones que RENO ejecuta por su cuenta ── */

  function agregar(p: Prenda, cantidades: Record<string, number>) {
    const renglones: RenglonTalla[] = tallasConPrecio(p, lista)
      .filter((x) => (cantidades[x.talla] ?? 0) > 0)
      .map((x) => ({
        sku: `${p.sku}-${x.talla}`,
        talla: x.talla,
        cantidad: cantidades[x.talla] ?? 0,
        precio: x.precio,
        manga: "Original" as const,
        recorte: false,
        elecciones: {},
      }));
    if (renglones.length === 0) return;
    respaldar("la prenda que agregamos");
    setDeshacerHasta(Date.now() + 10_000);
    agregarPartida({
      modelo: p.sku,
      descripcion: p.descripcion,
      color: p.color,
      genero: p.genero || "NA",
      material: p.material,
      mangaBase: p.manga,
      lista,
      mc: false,
      renglones,
      costoCintas: 0,
    });
    const piezas = renglones.reduce((a, r) => a + r.cantidad, 0);
    setMsjs((m) => [
      ...m,
      {
        de: "reno",
        texto: `Listo: ${piezas} piezas de ${p.descripcion}${p.color ? ` en ${p.color.toLowerCase()}` : ""}. ¿Este pedido lleva bordado?`,
        accion: { tipo: "preguntaBordado" },
      },
    ]);
  }

  /* La suma sale del servidor, con el mismo motor de calculo y la misma Lista
   * de Precios OFICIAL que imprime el paso de cierre. RENO nunca suma: pide.
   * Si un precio del navegador no coincide con la lista, el servidor lo
   * corrige y RENO lo dice en vez de cotizar a la buena. */
  async function pedirCotizacion() {
    try {
      const r = await cotizar({
        data: {
          escenarios: [
            { etiqueta: "el pedido", partidas, opciones, sucursal: encabezado.sucursal },
          ],
        },
      });
      const c = r.ok ? r.cotizaciones[0] : null;
      if (!c) {
        setMsjs((m) => [
          ...m,
          { de: "reno", texto: "No pude sacar la cuenta ahora. Vuelve a pedírmela en un momento." },
        ]);
        return;
      }
      const t = c.totales;
      setMsjs((m) => [
        ...m,
        {
          de: "reno",
          texto:
            `${t.prendas} piezas en ${t.partidas} ${t.partidas === 1 ? "partida" : "partidas"}. ` +
            `Prendas ${formatoMXN(t.subtotalPrendas)}` +
            (t.subtotalBordados > 0 ? `, bordados ${formatoMXN(t.subtotalBordados)}` : "") +
            (t.cargos > 0 ? `, cargos ${formatoMXN(t.cargos)}` : "") +
            `. IVA ${(t.tasaIva * 100).toFixed(0)} % ${formatoMXN(t.iva)}. ` +
            `Total ${formatoMXN(t.total)}.` +
            (c.preciosCorregidos
              ? " Ojo: algun precio del pedido no coincidia con la lista oficial y el servidor lo corrigio."
              : ""),
          chips: ["Ver el desglose", "Agregar otra prenda"],
        },
      ]);
    } catch {
      setMsjs((m) => [
        ...m,
        {
          de: "reno",
          texto:
            "Me quede sin conexion para sacar la cuenta. El desglose del paso de cierre sigue siendo el bueno.",
        },
      ]);
    }
  }

  /* Toda escritura pasa por aqui: respalda antes y abre los diez segundos de
   * "Deshacer" despues. Que sea un solo camino es lo que garantiza que no
   * exista un cambio de RENO sin vuelta atras. */
  function conRespaldo(que: string, escribir: () => void) {
    respaldar(que);
    escribir();
    setDeshacerHasta(Date.now() + 10_000);
    window.setTimeout(() => setDeshacerHasta((h) => (h <= Date.now() ? 0 : h)), 10_200);
  }

  /* ── Lo que RENO ejecuta cuando la vendedora toca ───────────────────────
   *
   * El bordado se arma preguntando de a una cosa: logotipo → dónde → de qué
   * tamaño. Ese es el orden del mostrador y el de la metodología: el logo
   * primero, y la posición y el tamaño viéndolos puestos sobre la prenda.
   * Nada se escribe en el pedido hasta que las tres están resueltas.
   */

  const nombresDe = (claves: string[]) =>
    claves
      .map((c) => POSICIONES_PREVIA.find((x) => x.clave === c)?.nombre ?? c)
      .join(", ")
      .toLowerCase();

  /** Tap 3 de los seis intocables: elegir el logotipo. */
  function elegirLogo(
    fila: FilaLogo,
    posiciones: string[],
    tipoLogo: string | null,
    tamano: string | null,
  ) {
    const logo: Logo = { clave: fila[0], nombre: fila[1], arte: fila[3] };
    const tam: TamanoBordado | null =
      tamano === "grande"
        ? "grande"
        : tamano === "mediano"
          ? "mediano"
          : tamano === "chico"
            ? "chico"
            : null;
    setMsjs((m) => [...m, { de: "cliente", texto: `El logotipo ${logo.nombre}` }]);
    if (posiciones.length === 0) {
      decir({
        texto: `Va con ${logo.nombre}. ¿Dónde lo quieres? Puedes marcar varias posiciones y las pongo todas de una vez.`,
        accion: { tipo: "pedirPosicion", logo, tipoLogo, tamano: tam },
      });
      return;
    }
    conPosiciones(logo, posiciones, tipoLogo, tam);
  }

  /* Con las posiciones ya dichas no se pregunta el tamaño: se pone chico, que
   * es el que sale en la gran mayoría de los pedidos, y cambiarlo queda a un
   * toque. Menos toques, y ninguno irreversible. */
  function conPosiciones(
    logo: Logo,
    posiciones: string[],
    tipoLogo: string | null,
    tamano: TamanoBordado | null,
  ) {
    decir(respuestaAplicar(logo, posiciones, tamano ?? "chico", tipoLogo ?? "Bordado", lista));
  }

  /** Quitar el bordado de una o varias posiciones. Se puede pedir de viva voz
   * en el modelado ("quita el de la espalda") porque no destruye nada: el
   * logotipo se vuelve a poner en un toque, y la firma se invalida sola. */
  function quitarBordado(claves: string[]) {
    const p = partidas[partidas.length - 1];
    const r = p?.renglones.find((x) => x.cantidad > 0);
    if (!p || !r) return;
    conRespaldo("el bordado que quitamos", () => {
      for (const clave of claves) quitarPosicion(p.id, r.sku, clave);
    });
  }

  /** Escribe el bordado en el pedido. Se replica a las demás tallas del
   * renglón, que es lo que pasa el 95 % de las veces; el caso especial de una
   * talla con otro logotipo se abre en el paso 3. */
  function aplicarBordado(a: Extract<Accion, { tipo: "aplicar" }>) {
    const p = partidas[partidas.length - 1];
    if (!p) return;
    const renglon = p.renglones.find((x) => x.cantidad > 0);
    if (!renglon) return;
    respaldar("el bordado");
    setDeshacerHasta(Date.now() + 10_000);
    for (const clave of a.posiciones) {
      setEleccion(p.id, renglon.sku, clave, {
        ...ELECCION_INICIAL,
        logo: a.logo.clave,
        logoNombre: a.logo.nombre,
        arteDelCliente: false,
        tipo: a.tipoLogo,
        tamano: a.tamano,
      });
    }
    onIrBordado?.();
  }

  /** Quitar una prenda del pedido. Siempre con un toque de por medio: RENO
   * ofrece la lista, nunca borra por su cuenta lo que alguien pidió. */
  function quitarPrenda(id: string, descripcion: string) {
    conRespaldo("la prenda que quitamos", () => eliminarPartida(id));
    const quedan = partidas.filter((x) => x.id !== id).length;
    setMsjs((m) => [
      ...m,
      { de: "cliente", texto: `Quita ${descripcion}` },
      {
        de: "reno",
        texto:
          `Fuera: ${descripcion}. ` +
          (quedan === 0
            ? "El pedido quedó vacío. Dime otra prenda y lo volvemos a armar."
            : `Quedan ${quedan} ${quedan === 1 ? "partida" : "partidas"} en el pedido.`),
        chips:
          quedan === 0
            ? ["Quiero una polo negra"]
            : ["¿Cuánto es el total?", "Agregar otra prenda"],
      },
    ]);
  }

  /* ── El cerebro ─────────────────────────────────────────────────────────
   *
   * Primero piensa el modelo, en el servidor, con las herramientas de lectura
   * ejecutándose ahí mismo contra los datos reales. Si no hay llave, no hay
   * crédito o se cae la red, contesta el motor determinista de la tablet: un
   * mostrador no se puede quedar sin asistente porque un proveedor tenga un
   * mal día, y esa caída no se le cuenta al cliente como un error suyo.
   *
   * Las escrituras que propone el modelo NO se ejecutan en el servidor: llegan
   * aquí como propuestas y pasan por la misma política que las manuales
   * —verde con Deshacer, ámbar con eco exacto y aprobación—. La frontera de
   * permisos no depende de lo que el modelo decida obedecer.
   */
  async function pensarConModelo(t: string): Promise<boolean> {
    const historial: Array<{ rol: "cliente" | "reno"; texto: string }> = [
      ...msjs.map((m) => ({
        rol: m.de === "cliente" ? ("cliente" as const) : ("reno" as const),
        texto: m.texto,
      })),
      { rol: "cliente", texto: t },
    ];
    const p = await pensar({
      data: {
        mensajes: historial,
        contexto: {
          sesion: sesion.current,
          // Nombre de pila nada más: sin RFC, sin WhatsApp, sin terceros.
          nombre: encabezado.cliente,
          registrado: encabezado.registrado,
          sucursal: encabezado.sucursal,
          lista: encabezado.lista,
          paso,
          partidas,
          opciones,
        },
      },
    });
    if (p.modo !== "modelo") return false;

    const deUI = p.acciones.find(
      (a) => a.tipo === "opciones" || a.tipo === "pedirLogo" || a.tipo === "aprobar",
    );
    const accion = deUI ? aAccionDelChat(deUI) : undefined;
    setMsjs((m) => [...m, { de: "reno", texto: p.texto, ...(accion ? { accion } : {}) }]);
    setPendiente(null);
    for (const a of p.acciones) if (a !== deUI) ejecutar(a);
    return true;
  }

  /** Las propuestas que se pintan como tarjeta, traducidas al tipo que el
   * chatbox ya sabe renderizar. */
  function aAccionDelChat(a: AccionPropuesta): Accion | undefined {
    if (a.tipo === "opciones") {
      /* RENO no propone lo que no se puede cobrar: una prenda fuera de la
       * Lista de Precios OFICIAL no tiene monto, y ofrecerla en mostrador
       * termina en una promesa que el pedido no puede cumplir. */
      const prendas = a.skus
        .map((s) => PRENDAS.find((p) => p.sku === s))
        .filter((p): p is Prenda => Boolean(p?.cotizable));
      return prendas.length > 0 ? { tipo: "opciones", prendas } : undefined;
    }
    if (a.tipo === "pedirLogo") {
      return {
        tipo: "pedirLogo",
        posiciones: a.posiciones,
        consulta: a.consulta,
        tipoLogo: a.tipoLogo,
        tamano: a.tamano,
      };
    }
    if (a.tipo === "aprobar") {
      return {
        tipo: "aprobar",
        op: a.op,
        partidaId: a.partidaId,
        posiciones: a.posiciones,
        eco: a.eco,
        etiquetaSi: a.etiquetaSi,
      };
    }
    return undefined;
  }

  /** Las propuestas con efecto. Verde: se ejecutan ya, con respaldo. */
  function ejecutar(a: AccionPropuesta) {
    switch (a.tipo) {
      case "aplicar":
        aplicarBordado({
          tipo: "aplicar",
          logo: a.logo,
          posiciones: a.posiciones,
          tamano: a.tamano,
          tipoLogo: a.tipoLogo,
        });
        break;
      case "cantidad": {
        const p = partidas.find((x) => x.id === a.partidaId);
        const r = p?.renglones.find((x) => x.talla === a.talla);
        if (!p || !r) break;
        conRespaldo("la cantidad", () => actualizarRenglon(p.id, r.sku, { cantidad: a.cantidad }));
        break;
      }
      case "duplicar": {
        const objetivo = a.partidaId ? partidas.filter((x) => x.id === a.partidaId) : [...partidas];
        if (objetivo.length === 0) break;
        conRespaldo("el pedido duplicado", () => {
          for (const p of objetivo) {
            const { id: _id, grupo: _grupo, express: _express, ...resto } = p;
            agregarPartida({ ...resto, renglones: p.renglones.map((r) => ({ ...r })) });
          }
        });
        break;
      }
      case "irPrendas":
        onIrPrendas?.();
        break;
      case "irBordado":
        onIrBordado?.();
        break;
      case "irCerrar":
        onIrCerrar?.();
        break;
      case "asesor":
        anotar("asesor", a.motivo, paso);
        break;
      default:
        break;
    }
  }

  const esColumna = variante === "columna";

  return (
    <section
      className={
        esColumna
          ? "surface flex max-h-[70vh] min-h-0 flex-col overflow-hidden rounded-lg lg:sticky lg:top-[6.5rem] lg:max-h-[calc(100vh-9rem)]"
          : "surface mx-auto flex min-h-[62vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg"
      }
    >
      <header className="flex shrink-0 items-center gap-2.5 border-b border-border bg-secondary/50 px-4 py-3">
        <span className="relative grid size-9 shrink-0 place-items-center rounded-md bg-primary text-white">
          <Bot className="size-4.5" />
          <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-card bg-success" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">RENO</p>
          <p className="truncate text-[11px] text-muted-foreground">
            Asistente digital de UNITAM · lista {lista}
          </p>
        </div>
        {totales.prendas > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-azure-soft px-2.5 py-1 text-[11px] font-semibold text-foreground">
            <ShoppingCart className="size-3" />
            {totales.prendas}
          </span>
        )}
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {msjs.map((m, i) => (
          <div key={i}>
            <div
              className={`animate-rise max-w-[88%] rounded-lg px-3.5 py-2.5 text-[13px] leading-snug ${
                m.de === "cliente"
                  ? "ml-auto bg-primary text-primary-foreground"
                  : "border border-border bg-card text-foreground"
              }`}
            >
              {m.texto}
              {m.imagen && (
                <img
                  src={m.imagen}
                  alt=""
                  className="mt-2 max-h-32 rounded-md border border-white/20 bg-white object-contain p-1"
                />
              )}
            </div>

            {m.accion?.tipo === "opciones" && (
              <ul className="mt-2.5 space-y-2">
                {m.accion.prendas.map((p) => (
                  <li key={p.sku}>
                    <TarjetaOpcion prenda={p} lista={lista} onElegir={agregar} />
                  </li>
                ))}
              </ul>
            )}

            {m.accion?.tipo === "pedirLogo" && (
              <SelectorLogos
                consulta={m.accion.consulta}
                cliente={encabezado.cliente}
                {...(onSubirLogo ? { onSubirLogo } : {})}
                onElegir={(fila) =>
                  elegirLogo(
                    fila,
                    (m.accion as { posiciones: string[] }).posiciones,
                    (m.accion as { tipoLogo: string | null }).tipoLogo,
                    (m.accion as { tamano: string | null }).tamano,
                  )
                }
              />
            )}

            {m.accion?.tipo === "pedirPosicion" && (
              <SelectorPosicion
                logo={m.accion.logo}
                onListo={(claves) => {
                  const a = m.accion as Extract<Accion, { tipo: "pedirPosicion" }>;
                  setMsjs((x) => [...x, { de: "cliente", texto: `En ${nombresDe(claves)}` }]);
                  conPosiciones(a.logo, claves, a.tipoLogo, a.tamano);
                }}
              />
            )}

            {m.accion?.tipo === "pedirTamano" && (
              <SelectorTamano
                posiciones={m.accion.posiciones}
                tipoLogo={m.accion.tipoLogo ?? "Bordado"}
                lista={lista}
                onElegir={(tam) => {
                  const a = m.accion as Extract<Accion, { tipo: "pedirTamano" }>;
                  setMsjs((x) => [...x, { de: "cliente", texto: `Tamaño ${tam}` }]);
                  decir(
                    respuestaAplicar(a.logo, a.posiciones, tam, a.tipoLogo ?? "Bordado", lista),
                  );
                }}
              />
            )}

            {/* Tarjeta ámbar. Dos botones que dicen qué pasa al tocarlos, y el
             * eco exacto de lo que se va a quitar. Un "¿Estás seguro? Sí/No"
             * se contesta sin leer; esto no. */}
            {m.accion?.tipo === "aprobar" && (
              <div className="mt-2.5 rounded-lg border border-warning bg-warning/10 p-3">
                <p className="flex items-start gap-2 text-[12px] leading-snug font-semibold text-foreground">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning-foreground" />
                  {m.accion.eco}
                </p>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const a = m.accion as Extract<Accion, { tipo: "aprobar" }>;
                      if (a.op === "quitarLogo") quitarBordado(a.posiciones);
                      else {
                        const p = partidas.find((x) => x.id === a.partidaId);
                        if (p) quitarPrenda(p.id, p.descripcion);
                      }
                      setMsjs((z) => [
                        ...z,
                        {
                          de: "reno",
                          texto:
                            a.op === "quitarLogo"
                              ? "Quitado. La vista se actualiza sola y lo demás queda igual."
                              : "Fuera del pedido. Lo demás queda igual.",
                          chips: ["¿Cuánto es el total?", "Otro logotipo"],
                        },
                      ]);
                    }}
                    className="press min-h-11 flex-1 rounded-md bg-destructive px-3 text-[13px] font-semibold text-destructive-foreground"
                  >
                    {m.accion.etiquetaSi}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMsjs((z) => [
                        ...z,
                        { de: "cliente", texto: "Conservar" },
                        { de: "reno", texto: "Lo dejo como está. ¿Seguimos?" },
                      ])
                    }
                    className="press min-h-11 flex-1 rounded-md border border-border bg-card px-3 text-[13px] font-semibold text-foreground"
                  >
                    Conservar
                  </button>
                </div>
              </div>
            )}

            {m.accion?.tipo === "quitarLogo" && (
              <ul className="mt-2.5 space-y-1.5">
                {puestos.map((x) => {
                  const el = renglonVivo?.elecciones[x.clave];
                  return (
                    <li key={x.clave}>
                      <button
                        type="button"
                        onClick={() => {
                          /* Desambiguado: ya se sabe cuál. Ahora se confirma
                           * con el eco exacto, no con un "¿estás seguro?". */
                          const dueno = ultima?.descripcion.toLowerCase() ?? "la prenda";
                          setMsjs((z) => [
                            ...z,
                            { de: "cliente", texto: `El de ${x.nombre.toLowerCase()}` },
                            {
                              de: "reno",
                              texto: `Confírmame para quitarlo.`,
                              accion: {
                                tipo: "aprobar",
                                op: "quitarLogo",
                                partidaId: ultima?.id ?? "",
                                posiciones: [x.clave],
                                eco: `Quitar el logotipo ${nombreDeLogo(el?.logo, el?.logoNombre)} de ${x.nombre.toLowerCase()} en ${dueno}`,
                                etiquetaSi: "Quitar logotipo",
                              },
                            },
                          ]);
                        }}
                        className="press flex w-full items-center gap-2 rounded-md border border-border bg-card p-2 text-left"
                      >
                        <Trash2 className="size-4 shrink-0 text-destructive" />
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-1 block text-[12px] font-semibold text-foreground">
                            {x.nombre}
                          </span>
                          <span className="line-clamp-1 block text-[11px] text-muted-foreground">
                            {nombreDeLogo(el?.logo, el?.logoNombre)} · {el?.tamano}
                          </span>
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-destructive">
                          Quitar
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {m.accion?.tipo === "quitarPrenda" && (
              <ul className="mt-2.5 space-y-1.5">
                {partidas.map((p) => {
                  const piezas = p.renglones.reduce((a, r) => a + r.cantidad, 0);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() =>
                          setMsjs((z) => [
                            ...z,
                            { de: "cliente", texto: p.descripcion },
                            {
                              de: "reno",
                              texto: "Confírmame para sacarla del pedido.",
                              accion: {
                                tipo: "aprobar",
                                op: "quitarPartida",
                                partidaId: p.id,
                                posiciones: [],
                                eco: `Quitar ${p.descripcion}${p.color ? ` ${p.color.toLowerCase()}` : ""}, ${piezas} piezas, del pedido`,
                                etiquetaSi: "Quitar prenda",
                              },
                            },
                          ])
                        }
                        className="press flex w-full items-center gap-2 rounded-md border border-border bg-card p-2 text-left"
                      >
                        <Trash2 className="size-4 shrink-0 text-destructive" />
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-1 block text-[12px] font-semibold text-foreground">
                            {p.descripcion}
                          </span>
                          <span className="block text-[11px] text-muted-foreground">
                            {p.color || "—"} · {piezas} piezas
                          </span>
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-destructive">
                          Quitar
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {m.accion?.tipo === "preguntaBordado" && (
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMsjs((x) => [...x, { de: "cliente", texto: "Sí, lleva bordado" }]);
                    onIrBordado?.();
                  }}
                  className="press cta-primario min-h-11 flex-1 rounded-md px-4 text-sm font-semibold text-primary-foreground"
                >
                  <Sparkles className="mr-1.5 inline size-4" />
                  Sí, lleva bordado
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMsjs((x) => [...x, { de: "cliente", texto: "No lleva bordado" }]);
                    onIrCerrar?.();
                  }}
                  className="press min-h-11 flex-1 rounded-md border border-border bg-card px-4 text-sm font-semibold text-foreground"
                >
                  No, así está bien
                </button>
              </div>
            )}

            {m.chips && m.chips.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {m.chips.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => enviar(c)}
                    className="press inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-[12px] font-medium text-muted-foreground"
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {/* Deshacer: diez segundos, y revierte el estado sin volver a pasar por
         * RENO. Es lo que permite que los cambios verdes se hagan al
         * instante, sin preguntar. */}
        {respaldo && deshacerHasta > Date.now() && (
          <button
            type="button"
            onClick={() => {
              deshacer();
              setDeshacerHasta(0);
              setMsjs((m) => [
                ...m,
                { de: "cliente", texto: "Deshacer" },
                { de: "reno", texto: `Listo, regresé ${respaldo.que} a como estaba.` },
              ]);
            }}
            className="press inline-flex min-h-11 items-center gap-2 rounded-md border border-border bg-card px-4 text-[12px] font-semibold text-foreground"
          >
            <Undo2 className="size-4" />
            Deshacer {respaldo.que}
          </button>
        )}

        {pensando && (
          <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" />
            RENO está buscando…
          </p>
        )}
        <div ref={fin} />
      </div>

      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          enviar(entrada);
        }}
        className="shrink-0 border-t border-border px-3 py-3"
      >
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => archivo.current?.click()}
            aria-label="Enviar una imagen"
            title="Enviar el logotipo del cliente"
            className="press grid min-h-11 w-11 shrink-0 place-items-center rounded-md border border-border bg-card text-muted-foreground"
          >
            <ImageUp className="size-4" />
          </button>
          {hayVoz && (
            <button
              type="button"
              onClick={alternarVoz}
              aria-label={dictando ? "Dejar de dictar" : "Dictar"}
              title="Dictar en voz alta"
              className={`press grid min-h-11 w-11 shrink-0 place-items-center rounded-md border ${
                dictando
                  ? "border-destructive bg-destructive/10 text-destructive"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              {dictando ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            </button>
          )}
          <input
            value={entrada}
            onChange={(ev) => setEntrada(ev.target.value)}
            placeholder={dictando ? "Te escucho…" : "Quiero una polo negra…"}
            className="min-w-0 flex-1 rounded-md border border-input bg-card px-3 py-2.5 text-sm outline-none focus:border-azure"
          />
          <button
            type="submit"
            aria-label="Enviar"
            className="press cta-primario grid min-h-11 w-11 shrink-0 place-items-center rounded-md text-primary-foreground"
          >
            <Send className="size-4" />
          </button>
        </div>
        <p className="mt-2 text-[10px] leading-snug text-muted-foreground">
          Escribe, dicta o manda la foto del logotipo. RENO busca sobre el catálogo real y los
          precios de la lista {lista}: no inventa prendas ni logotipos que no existan.
        </p>
        <input
          ref={archivo}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(ev) => conImagen(ev.target.files?.[0])}
        />
      </form>
    </section>
  );
}

/* ── Tarjeta de opción, con su captura de tallas ─────────────────────────── */

function TarjetaOpcion({
  prenda,
  lista,
  onElegir,
}: {
  prenda: Prenda;
  lista: Lista;
  onElegir: (p: Prenda, cantidades: Record<string, number>) => void;
}) {
  const foto = fotoDe(prenda.foto);
  const tallas = useMemo(() => tallasConPrecio(prenda, lista), [prenda, lista]);
  const [abierto, setAbierto] = useState(false);
  const [cant, setCant] = useState<Record<string, number>>({});
  const piezas = Object.values(cant).reduce((a, b) => a + b, 0);
  const importe = tallas.reduce((a, t) => a + (cant[t.talla] ?? 0) * t.precio, 0);

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="press flex w-full items-center gap-3 p-2.5 text-left"
      >
        <span className="block w-16 shrink-0 overflow-hidden rounded-md bg-secondary">
          <span className="block aspect-[3/4]">
            {foto ? (
              <img
                src={foto.principal}
                alt=""
                ref={(el) => {
                  if (el?.complete) el.dataset["cargada"] = "true";
                }}
                onLoad={(ev) => {
                  (ev.currentTarget as HTMLImageElement).dataset["cargada"] = "true";
                }}
                className="foto-lazy size-full object-cover"
              />
            ) : (
              <span className="grid size-full place-items-center">
                <ImageOff className="size-4 text-muted-foreground/60" />
              </span>
            )}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 block text-[12px] leading-snug font-medium text-foreground">
            {prenda.descripcion}
          </span>
          <span className="mt-0.5 block text-[11px] text-muted-foreground">
            {prenda.color || prenda.genero || "—"}
            {prenda.vistas >= 4 && " · 4 vistas"}
          </span>
          <span className="block text-[12px] font-semibold text-foreground">
            {tallas.length > 0
              ? `desde ${formatoMXN(Math.min(...tallas.map((t) => t.precio)))}`
              : "sin precio"}
          </span>
        </span>
        <span className="shrink-0 text-[11px] font-semibold text-azure">
          {abierto ? "Cerrar" : "Elegir"}
        </span>
      </button>

      <div className="disclose" data-abierto={abierto}>
        <div className="border-t border-border p-2.5">
          <div className="mb-2 flex flex-wrap gap-1">
            {([1, 6, 12] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setCant(Object.fromEntries(tallas.map((t) => [t.talla, n])))}
                className="press min-h-11 flex-1 rounded-md border border-border bg-card text-[11px] font-semibold text-muted-foreground active:border-azure active:bg-azure-soft"
              >
                {n === 12 ? "Docena" : `${n} c/talla`}
              </button>
            ))}
          </div>
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
            {tallas.map((t) => {
              const n = cant[t.talla] ?? 0;
              return (
                <li
                  key={t.talla}
                  className={`flex items-center gap-2 px-2.5 py-1.5 ${n > 0 ? "bg-azure-soft" : ""}`}
                >
                  <span className="w-10 text-[12px] font-semibold text-foreground">{t.talla}</span>
                  <span className="flex-1 text-[11px] text-muted-foreground">
                    {formatoMXN(t.precio)}
                  </span>
                  <span className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setCant((c) => ({ ...c, [t.talla]: Math.max(0, n - 1) }))}
                      disabled={n === 0}
                      aria-label={`Quitar talla ${t.talla}`}
                      className="press grid size-11 place-items-center rounded text-muted-foreground disabled:opacity-25"
                    >
                      <Minus className="size-3.5" strokeWidth={2.5} />
                    </button>
                    <span className="w-7 text-center text-[13px] font-semibold">{n || ""}</span>
                    <button
                      type="button"
                      onClick={() => setCant((c) => ({ ...c, [t.talla]: Math.min(99, n + 1) }))}
                      aria-label={`Agregar talla ${t.talla}`}
                      className="press grid size-11 place-items-center rounded text-azure"
                    >
                      <Plus className="size-3.5" strokeWidth={2.5} />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            disabled={piezas === 0}
            onClick={() => {
              onElegir(prenda, cant);
              setAbierto(false);
              setCant({});
            }}
            className="press cta-primario mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
          >
            <Check className="size-4" strokeWidth={3} />
            Agregar {piezas > 0 ? `${piezas} pzas · ${formatoMXN(importe)}` : ""}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Selector de logotipos dentro del chat ────────────────────────────────
 *
 * Por qué se elige tocando y no dictando: el índice real trae 26 859
 * logotipos y muchos comparten descripción ("IMSS" son decenas de claves
 * distintas). Que RENO resolviera "el de IMSS" por su cuenta sería adivinar
 * cuál, y el bordado se produce con la clave, no con el nombre. Así que RENO
 * propone en tres grupos, cada uno etiquetado por lo que realmente es, y la
 * vendedora toca. El índice pesa 1.4 MB: se carga solo aquí, cuando ya se
 * pidió un bordado, nunca en el arranque.
 */
function SelectorLogos({
  consulta,
  cliente,
  onElegir,
  onSubirLogo,
}: {
  consulta: string | null;
  cliente: string;
  onElegir: (fila: FilaLogo) => void;
  onSubirLogo?: () => void;
}) {
  const [sug, setSug] = useState<Sugerencias | null>(null);
  const [q, setQ] = useState(consulta ?? "");
  const [filas, setFilas] = useState<FilaLogo[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [puesto, setPuesto] = useState("");

  useEffect(() => {
    let vivo = true;
    import("@/lib/logos-busqueda").then((m) => {
      if (vivo) setSug(m.sugerirLogos(cliente, consulta));
    });
    return () => {
      vivo = false;
    };
  }, [cliente, consulta]);

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2 || t === (consulta ?? "").trim()) {
      setFilas(null);
      return;
    }
    let vivo = true;
    setBuscando(true);
    const id = window.setTimeout(() => {
      import("@/lib/logos-busqueda")
        .then((m) => vivo && setFilas(m.buscarLogos(t, 8)))
        .finally(() => vivo && setBuscando(false));
    }, 180);
    return () => {
      vivo = false;
      window.clearTimeout(id);
    };
  }, [q, consulta]);

  function elegir(f: FilaLogo) {
    setPuesto(f[0]);
    onElegir(f);
  }

  const grupos: Array<{ titulo: string; nota?: string; filas: FilaLogo[] }> =
    filas !== null
      ? [{ titulo: `Resultados de «${q.trim()}»`, filas }]
      : sug
        ? [
            ...(sug.suyos.length > 0
              ? [
                  {
                    titulo: `Logotipos de ${cliente}`,
                    nota: "Ya digitalizados: no se vuelven a cobrar.",
                    filas: sug.suyos,
                  },
                ]
              : []),
            ...(sug.coincidencias.length > 0
              ? [
                  {
                    titulo: `Coincidencias con «${(consulta ?? "").toUpperCase()}»`,
                    filas: sug.coincidencias,
                  },
                ]
              : []),
          ]
        : [];

  return (
    <div className="mt-2.5 rounded-lg border border-border bg-card p-2.5">
      <label className="flex items-center gap-2 rounded-md border border-border bg-secondary/40 px-2.5">
        <Search className="size-3.5 shrink-0 text-muted-foreground" />
        <input
          value={q}
          onChange={(ev) => setQ(ev.target.value)}
          placeholder="Buscar logotipo por nombre o clave"
          className="min-h-10 w-full bg-transparent text-[12px] text-foreground outline-none placeholder:text-muted-foreground"
        />
        {buscando && <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />}
      </label>

      {sug === null && (
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Loader2 className="size-3 animate-spin" />
          Abriendo el índice de logotipos…
        </p>
      )}

      {grupos.map((g) => (
        <div key={g.titulo} className="mt-2.5">
          <p className="text-[10px] font-bold tracking-[0.1em] text-muted-foreground uppercase">
            {g.titulo}
          </p>
          {g.nota && (
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{g.nota}</p>
          )}
          <ul className="mt-1.5 space-y-1">
            {g.filas.map((f) => (
              <li key={f[0]}>
                <button
                  type="button"
                  onClick={() => elegir(f)}
                  className={`press flex w-full items-center gap-2.5 rounded-md border p-1.5 text-left ${
                    puesto === f[0] ? "border-success bg-success/10" : "border-border bg-card"
                  }`}
                >
                  {f[3] === 1 ? (
                    <img
                      src={urlArteLogo(f[0])}
                      alt=""
                      loading="lazy"
                      onError={(ev) => {
                        (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                      }}
                      className="size-10 shrink-0 rounded border border-border bg-white object-contain p-0.5"
                    />
                  ) : (
                    <span
                      title="Arte pendiente de publicar"
                      className="grid size-10 shrink-0 place-items-center rounded border border-dashed border-border bg-secondary/50"
                    >
                      <ImageOff className="size-3.5 text-muted-foreground/70" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-1 block text-[12px] font-semibold text-foreground">
                      {f[1]}
                    </span>
                    <span className="line-clamp-1 block text-[11px] text-muted-foreground">
                      {f[2]}
                    </span>
                    <span className="block font-mono text-[10px] text-muted-foreground">
                      {f[0]}
                      {f[3] === 0 && " · arte pendiente"}
                    </span>
                  </span>
                  {puesto === f[0] ? (
                    <Check className="size-4 shrink-0 text-success" strokeWidth={3} />
                  ) : (
                    <span className="shrink-0 text-[11px] font-semibold text-azure">Poner</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {sug !== null && grupos.length === 0 && (
        <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
          {/* UN SOLO MENSAJE. Antes había uno para el cliente de la base y
           * otro —"no tiene logotipos propios"— para el capturado como nuevo,
           * que además era falso: el mismo nombre sí tenía logotipos, solo que
           * no se los buscábamos. */}
          {`No hay logotipos a nombre de ${cliente} en el índice, y no te muestro los de otros clientes para no ensuciar la lista.`}{" "}
          Búscalo por nombre aquí arriba — hay {sug.total.toLocaleString("es-MX")} en el índice — o
          sube su arte.
        </p>
      )}

      {onSubirLogo && (
        <button
          type="button"
          onClick={onSubirLogo}
          className="press mt-2.5 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md border border-border bg-card text-[12px] font-semibold text-foreground"
        >
          <ImageUp className="size-4" />
          El logotipo es nuevo: subirlo
        </button>
      )}
    </div>
  );
}

/* ── ¿Dónde va el logotipo? ───────────────────────────────────────────────
 *
 * Se marcan varias de una vez porque así se pide en mostrador: "espalda,
 * frontal derecho y manga derecha". Las cinco posiciones son las más usadas
 * del catálogo real de 9 548 reglas; las 131 completas siguen en el paso 3.
 */
function SelectorPosicion({ logo, onListo }: { logo: Logo; onListo: (claves: string[]) => void }) {
  const [marcadas, setMarcadas] = useState<string[]>([]);
  return (
    <div className="mt-2.5 rounded-lg border border-border bg-card p-2.5">
      <p className="text-[11px] font-semibold text-foreground">¿Dónde va {logo.nombre}?</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {POSICIONES_PREVIA.map((p) => {
          const puesta = marcadas.includes(p.clave);
          return (
            <button
              key={p.clave}
              type="button"
              onClick={() =>
                setMarcadas((x) => (puesta ? x.filter((c) => c !== p.clave) : [...x, p.clave]))
              }
              className={`press min-h-10 rounded-md border px-3 text-[12px] font-semibold ${
                puesta
                  ? "border-azure bg-azure-soft text-foreground"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              {puesta && <Check className="mr-1 inline size-3.5" strokeWidth={3} />}
              {p.nombre}
              {p.maxCm != null && (
                <span className="ml-1 font-normal text-muted-foreground">hasta {p.maxCm} cm</span>
              )}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        disabled={marcadas.length === 0}
        onClick={() => onListo(marcadas)}
        className="press cta-primario mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground"
      >
        {marcadas.length === 0
          ? "Marca al menos una posición"
          : `Continuar con ${marcadas.length === 1 ? "1 posición" : `${marcadas.length} posiciones`}`}
      </button>
    </div>
  );
}

/* ── ¿De qué tamaño? ──────────────────────────────────────────────────────
 *
 * Cada tamaño muestra su medida real EN ESA POSICIÓN y su precio real de la
 * Lista de Precios OFICIAL. El cm no es una constante: sale del máximo de la
 * posición por el factor con el que se compone, así que "grande" no mide lo
 * mismo en un pecho que en una espalda. Donde no hay medida capturada, no se
 * promete ningún cm.
 */
function SelectorTamano({
  posiciones,
  tipoLogo,
  lista,
  onElegir,
}: {
  posiciones: string[];
  tipoLogo: string;
  lista: Lista;
  onElegir: (t: TamanoBordado) => void;
}) {
  const pos = POSICIONES_PREVIA.find((p) => p.clave === posiciones[0]) ?? null;
  return (
    <div className="mt-2.5 rounded-lg border border-border bg-card p-2.5">
      <p className="text-[11px] font-semibold text-foreground">¿De qué tamaño?</p>
      <ul className="mt-2 space-y-1.5">
        {OPCIONES_TAMANO.map((o) => {
          const cm = cmDeTamano(pos, o.valor);
          const precio = precioBordado(tipoLogo, o.valor, lista);
          return (
            <li key={o.valor}>
              <button
                type="button"
                onClick={() => onElegir(o.valor)}
                className="press flex w-full items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 text-left"
              >
                <span>
                  <span className="block text-[12px] font-semibold text-foreground">
                    {o.etiqueta}
                  </span>
                  <span className="block text-[11px] text-muted-foreground">
                    {cm != null ? `${cm} cm de ancho` : "medida pendiente de capturar"}
                  </span>
                </span>
                <span className="shrink-0 text-[12px] font-semibold tabular-nums text-foreground">
                  {formatoMXN(precio)}
                  <span className="block text-[10px] font-normal text-muted-foreground">
                    por prenda
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
