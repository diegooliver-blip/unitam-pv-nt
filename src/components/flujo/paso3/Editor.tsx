import { useEffect, useMemo, useRef, useState } from "react";
import {
  BadgeCheck,
  Check,
  Image as IconoImagen,
  ImageOff,
  Maximize2,
  PenLine,
  Trash2,
  TriangleAlert,
  Type,
  Zap,
} from "lucide-react";
import { partesQueFaltan, posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { AVISO_CORTE_EN_POSICION, posicionEnZonaDeCorte } from "@/lib/manga-del-renglon";
import { formatoMXN, listaValida } from "@/lib/precios";
import { fotoDe } from "@/lib/fotos";
import {
  CARGO_EXPRESS,
  cmDeTamano,
  encuadreEnVista,
  POSICION_DEFAULT,
  POSICIONES_PREVIA,
  precioBordado,
  claveLogotipo,
} from "@/lib/bordado";
import {
  bordadosDe,
  ELECCION_INICIAL,
  usePedido,
  type Eleccion,
  type Partida,
} from "@/lib/pedido-erp";
import { llevaBordado } from "@/lib/bordado-para-todas";
import { urlArteLogo, nombreDeLogo } from "@/lib/logos-norte-url";
import {
  PosicionesDelBordado,
  type FilaDePosicion,
} from "@/components/erp/bordado/PosicionesDelBordado";
import {
  arteConLadoMayor,
  copiaDelBordado,
  ladoMayorCm,
  posicionEnLaTalla,
  proporcionDelArte,
  tamanoDeCm,
  topeDeLaPosicion,
} from "@/components/erp/bordado/posiciones-del-bordado";
import {
  decisionesDe,
  medidaDelAjuste,
  moverDecisiones,
  recordarArteVectorial,
  recordarEleccionDelArte,
  recordarFondo,
  recordarMapa,
  recordarSalidaDelPortal,
} from "@/components/flujo/ficha-del-pedido";
import type { PosicionPrevia } from "@/lib/bordado";
import { anchoTextoPct, TextoEnLaPrenda } from "@/components/erp/TextoEnLaPrenda";
import type { MapaDeHilos as Mapa } from "@/lib/hilos-mapa";
import type { DecisionDeFondo } from "@/lib/arte-vectorial";
import { useNivelAtras } from "@/lib/atras";
import {
  articulosDe,
  opcionesTamanoDe,
  sinPrecio,
  tamanosNoOfrecidos,
  TIPOS_LOGO,
  varianteAmbigua,
} from "@/lib/variantes-logo";
import { NOMBRE_TAMANO } from "@/lib/variantes-logo";
import { situacion as situacionAutorizacion } from "@/lib/autorizacion-logo";
import {
  vistaDePosicion,
  arteDeEleccion,
  queLlevaDe,
  medidaEnTexto,
  anchoDelBordadoPct,
} from "./vistas";
import { BordadoCompuesto } from "./BordadoCompuesto";
import { Bloque, DireccionDelEstudio } from "./Bloque";
import { ARTE_SIN_CONTORNO, arteConMedidaDeTamano } from "./camino-automatico";
import { Logo } from "./Logo";
import { Texto } from "./TextoBordado";

/* ── Editor ──────────────────────────────────────────────────────────────── */

export function Editor({
  partida,
  partidas,
  onPartida,
  onConmutar,
  onMarcarTodas,
  onSeguir,
  prendaElegida,
}: {
  partida: Partida;
  /** Todas las del pedido: la primera pregunta es cuáles llevan bordado. */
  partidas: readonly Partida[];
  /** Cambia la prenda activa entre las ya marcadas, sin tocar la marca. */
  onPartida: (id: string) => void;
  /** Marca o desmarca «lleva bordado» (la marca del pedido, no una propia). */
  onConmutar: (id: string) => void;
  /** Marca «lleva bordado» en todas las partidas del pedido (solo marca). */
  onMarcarTodas: () => void;
  /** Se contestó el paso 1: hay al menos una marcada y se tocó «Seguir». */
  onSeguir: () => void;
  /** Alguien ya contestó el paso 1. Llega de arriba porque este componente se
   *  remonta al cambiar de prenda y perdería la respuesta. */
  prendaElegida: boolean;
}) {
  const { encabezado, setEleccion, quitarPosicion, actualizarPartida, copiarBordadosA } =
    usePedido();
  const lista = listaValida(encabezado.lista);
  const renglones = partida.renglones.filter((r) => r.cantidad > 0);
  const [sku, setSku] = useState(renglones[0]?.sku ?? "");
  const renglon = renglones.find((r) => r.sku === sku) ?? renglones[0];
  /* QUÉ POSICIONES ADMITE ESTA PRENDA, y si su medida está respaldada por el
   * catálogo del ERP. Ver `posiciones-de-la-prenda.ts`: hasta hoy el estudio
   * medía toda prenda contra un Polo Caballero escrito a mano. */
  const cobertura = useMemo(() => posicionesDeLaPrenda(sku, { soloBordado: true }), [sku]);
  /* LAS PARTES QUE EL FLUJO RAPIDO NO OFRECIA. Cuello, puño, costado y parte
   * baja existen en el catálogo del ERP con su medida, y en la pantalla no se
   * podían ni tocar: los cinco encuadres de `POSICIONES_PREVIA` se las comían.
   * Si alguien pedía un bordado en el cuello, no había dónde decirlo. */
  const otrasPartes = useMemo(() => partesQueFaltan(sku), [sku]);

  const [enfocada, setEnfocada] = useState<string>(
    () =>
      (renglon && POSICIONES_PREVIA.find((p) => renglon.elecciones[p.clave])?.clave) ??
      POSICION_DEFAULT.clave,
  );
  const [zoom, setZoom] = useState(false);
  const pos = POSICIONES_PREVIA.find((p) => p.clave === enfocada) ?? POSICION_DEFAULT;
  const el = renglon?.elecciones[enfocada];
  const foto = fotoDe(partida.modelo);

  /* LA POSICIÓN YA NO SE PONE SOLA, y eso es el rediseño, no un descuido.
   *
   * Aquí se creaba una elección en el pecho izquierdo en cuanto se abría la
   * pantalla, para que "nadie tuviera que adivinar que hay que tocar algo".
   * Con los cuatro bloques abiertos a la vez tenía sentido. Con la entrevista
   * paso a paso ya no: dejaba el paso 2 contestado antes de preguntarlo, así
   * que la pantalla abría en el paso 3 hablando de una posición que nadie
   * eligió. Ahora el paso 2 ES la pregunta, y se contesta tocando. */

  /* Si el bordado lo puso RENO por voz mientras esta pantalla ya estaba
   * abierta, el foco se mueve a la posición que acaba de recibir el logotipo.
   * Sin esto la vendedora sigue viendo el pecho derecho vacío y cree que el
   * dictado no se aplicó. Solo se mueve cuando el número de logotipos crece,
   * nunca cuando ella misma abre una posición vacía para poner el siguiente. */
  const clavesConLogo = POSICIONES_PREVIA.filter((x) => renglon?.elecciones[x.clave]?.logo)
    .map((x) => x.clave)
    .join("|");
  const antesConLogo = useRef(clavesConLogo);
  useEffect(() => {
    const ahora = clavesConLogo ? clavesConLogo.split("|") : [];
    const antes = antesConLogo.current ? antesConLogo.current.split("|") : [];
    /* Con «mismo logotipo en todas» encendido, los logotipos que aparecen
     * son copias, no un dictado nuevo: el foco se queda donde está. */
    if (ahora.length > antes.length && !mismoLogo) {
      const ultima = ahora[ahora.length - 1];
      if (ultima) setEnfocada(ultima);
    }
    antesConLogo.current = clavesConLogo;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- el interruptor no mueve el foco al cambiar
  }, [clavesConLogo]);

  /* La foto que se muestra y la vista que representa de verdad. Si el modelo
   * no tiene la vista que toca, se cae al frente Y las coordenadas se calculan
   * para el frente: dibujar la manga con las coordenadas del lateral sobre una
   * foto de frente la dejaba flotando fuera de la prenda. */
  /* LAS CUATRO VISTAS, Y QUIÉN MANDA.
   *
   * Por omisión la vista la elige la POSICIÓN: si el bordado va en la manga se
   * enseña el lateral, porque dibujar la manga sobre una foto de frente la deja
   * flotando fuera de la prenda. Eso no cambia.
   *
   * Lo que se agrega es poder verlas las cuatro a mano. Las 261 prendas tienen
   * frente, espalda y los dos laterales (`fotos.ts`), y hasta aquí tres de esas
   * cuatro no se podían ver: la pantalla decidía por ti. Ahora hay una tira de
   * miniaturas debajo, y lo que se elija ahí manda.
   *
   * SE SUELTA AL CAMBIAR DE POSICIÓN. Si alguien está viendo la espalda y se
   * pasa a pecho izquierdo, seguir en la espalda sería enseñar un bordado que
   * no se ve desde ahí. La elección a mano dura lo que dura la posición. */
  const [vistaAMano, setVistaAMano] = useState<string | null>(null);
  useEffect(() => setVistaAMano(null), [pos.clave]);

  const { vistaFoto, vistaMostrada } = useMemo(() => {
    if (!foto) return { vistaFoto: "", vistaMostrada: "Frente" };
    const quiere = vistaAMano ?? vistaDePosicion(pos.nombre);
    const propia = foto.vistas.find((v) => v[0] === quiere)?.[1];
    return {
      vistaFoto: propia ?? foto.principal,
      vistaMostrada: propia ? quiere : "Frente",
    };
  }, [foto, pos.nombre, vistaAMano]);
  const enc = encuadreEnVista(pos, vistaMostrada);

  /* ¿SE VE ESTE BORDADO DESDE LA VISTA QUE SE ESTÁ MIRANDO?
   *
   * Salió al probar la tira de vistas: con la espalda en pantalla, el logotipo
   * del PECHO seguía dibujándose encima —`encuadreEnVista` solo cambia las
   * coordenadas de la manga—, así que la prenda enseñaba un bordado en la
   * espalda que no existe. Mentir sobre dónde va el bordado es exactamente lo
   * que esta pantalla no puede hacer.
   *
   * Mientras la vista la elija la posición esto siempre es cierto; solo puede
   * dejar de serlo cuando alguien mira otra vista a mano, y entonces se dice
   * en vez de dibujar. */
  const seVeDesdeAqui = foto
    ? (foto.vistas.find((v) => v[0] === vistaDePosicion(pos.nombre))?.[0] ?? "Frente") ===
      vistaMostrada
    : true;

  const arte =
    el && el.modo === "imagen" && el.logo
      ? el.arteDelCliente
        ? el.logoNombre.startsWith("data:")
          ? el.logoNombre
          : null
        : urlArteLogo(el.logo)
      : null;

  /* ── LAS POSICIONES MARCADAS, TODAS A LA VEZ ─────────────────────────────
   *
   * REPORTADO: con dos, tres o cuatro posiciones marcadas, la prenda sólo
   * pintaba la enfocada; las demás eran un punto verde, y las miniaturas de
   * las cuatro vistas eran la foto lisa. Tampoco había dónde decir qué tamaño
   * lleva cada una. Ahora cada posición se dibuja en su vista y a su medida, en
   * la foto grande y en las miniaturas, y tiene su propia fila de tamaño. */
  const marcadas = renglon ? POSICIONES_PREVIA.filter((p) => renglon.elecciones[p.clave]) : [];
  const enTalla = (p: PosicionPrevia) =>
    posicionEnLaTalla(p, renglon?.talla ?? "", partida.modelo);
  /** La vista desde la que se ve una posición en ESTA prenda (sin la vista
   *  propia, el frente). La misma cuenta que `seVeDesdeAqui`. */
  const vistaDe = (p: PosicionPrevia) =>
    foto
      ? (foto.vistas.find((v) => v[0] === vistaDePosicion(p.nombre))?.[0] ?? "Frente")
      : "Frente";
  const enEstaVista = marcadas.filter((p) => vistaDe(p) === vistaMostrada);

  /* LA PROPORCIÓN DE LOS LOGOTIPOS DEL CATÁLOGO. No traen medida: sin saber
   * cuánto miden de alto por cada cm de ancho, la regla de centímetros no puede
   * escribir una medida sin inventar el alto. Se mide la imagen real. */
  const [proporciones, setProporciones] = useState<Record<string, number>>({});
  const urlsSinMedida = marcadas
    .map((p) => renglon?.elecciones[p.clave])
    .filter((e): e is Eleccion => Boolean(e && e.modo === "imagen" && e.logo && !e.arte))
    .map((e) => arteDeEleccion(e))
    .filter((u): u is string => Boolean(u))
    .join("|");
  useEffect(() => {
    let vivo = true;
    for (const u of urlsSinMedida ? urlsSinMedida.split("|") : []) {
      if (proporciones[u]) continue;
      const img = new Image();
      img.onload = () => {
        if (vivo && img.naturalHeight > 0) {
          setProporciones((p) => ({ ...p, [u]: img.naturalWidth / img.naturalHeight }));
        }
      };
      img.src = u;
    }
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlsSinMedida]);
  const proporcionDe = (e: Eleccion): number | null => {
    const deArte = proporcionDelArte(e.arte);
    if (deArte) return deArte;
    const u = arteDeEleccion(e);
    return u ? (proporciones[u] ?? null) : null;
  };

  /* «MISMO LOGOTIPO EN TODAS LAS POSICIONES». Encendido, lo que lleva la
   * posición enfocada se copia a las demás marcadas —cada una con su tamaño y
   * su posición—, y se sigue copiando mientras se edite. Si la enfocada todavía
   * está vacía (se acaba de marcar), manda la primera que ya lleve algo: así la
   * nueva se llena en vez de vaciar a las otras. La vista previa y la firma se
   * caen solas en `setEleccion` en cuanto cambia lo que el cliente vio. */
  const [mismoLogo, setMismoLogo] = useState(false);
  const conContenido = (e: Eleccion | undefined): e is Eleccion =>
    Boolean(e && (e.modo === "imagen" ? e.logo : e.texto.texto.trim()));
  const origenDelLogo = conContenido(el)
    ? enfocada
    : marcadas.find((p) => conContenido(renglon?.elecciones[p.clave]))?.clave;
  const origenEl = origenDelLogo ? renglon?.elecciones[origenDelLogo] : undefined;
  const textoDelOrigen = JSON.stringify(origenEl?.texto ?? null);
  const clavesMarcadas = marcadas.map((p) => p.clave).join("|");
  useEffect(() => {
    if (!mismoLogo || !renglon || !origenDelLogo || !origenEl) return;
    for (const p of marcadas) {
      if (p.clave === origenDelLogo) continue;
      const d = renglon.elecciones[p.clave];
      if (!d) continue;
      const parche = copiaDelBordado(origenEl, d, enTalla(p));
      if (parche) setEleccion(partida.id, renglon.sku, p.clave, parche);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mismoLogo,
    origenDelLogo,
    origenEl?.modo,
    origenEl?.logo,
    origenEl?.logoNombre,
    origenEl?.arteDelCliente,
    origenEl?.tipo,
    textoDelOrigen,
    clavesMarcadas,
  ]);

  /** Un tamaño para UNA posición: el precio y la clave salen de `el.tamano`
   *  (`calculo.ts`); si el arte ya tiene medida, se lleva al cm del tamaño. */
  const cambiarTamano = (clave: string, t: Eleccion["tamano"]) => {
    const p = POSICIONES_PREVIA.find((x) => x.clave === clave);
    const e = renglon?.elecciones[clave];
    if (!p || !e || !renglon) return;
    const cm = cmDeTamano(enTalla(p), t);
    const prop = proporcionDelArte(e.arte);
    setEleccion(partida.id, renglon.sku, clave, {
      tamano: t,
      ...(e.arte && cm != null && prop != null
        ? {
            arte: {
              ...arteConLadoMayor(e.arte, cm, prop),
              claveTamano: claveLogotipo(e.tipo, t),
            },
          }
        : {}),
    });
  };
  /** Una medida en cm para UNA posición, dentro de su máximo. El tamaño se
   *  deriva con las mismas bandas que enseñan los botones. */
  const cambiarCm = (clave: string, cm: number) => {
    const p = POSICIONES_PREVIA.find((x) => x.clave === clave);
    const e = renglon?.elecciones[clave];
    const prop = e ? proporcionDe(e) : null;
    if (!p || !e || !renglon || prop == null) return;
    const pt = enTalla(p);
    const t =
      tamanoDeCm(
        pt,
        cm,
        opcionesTamanoDe(e.tipo).map((o) => o.valor),
      ) ?? e.tamano;
    setEleccion(partida.id, renglon.sku, clave, {
      tamano: t,
      arte: {
        ...arteConLadoMayor(e.arte ?? ARTE_SIN_CONTORNO, cm, prop),
        claveTamano: claveLogotipo(e.tipo, t),
      },
    });
  };
  const filasDePosicion: FilaDePosicion[] = marcadas.map((p) => {
    const e = renglon!.elecciones[p.clave]!;
    const pt = enTalla(p);
    const tope = topeDeLaPosicion(p, renglon!.talla, partida.modelo);
    return {
      clave: p.clave,
      nombre: p.nombre,
      enfocada: p.clave === enfocada,
      tamano: e.tamano,
      medidaCm: ladoMayorCm(pt, e),
      topeCm: e.modo === "texto" || proporcionDe(e) == null ? null : tope.cm,
      topeDeLaTalla: tope.deLaTalla,
      opciones: opcionesTamanoDe(e.tipo).map((t) => ({
        valor: t.valor,
        etiqueta: t.etiqueta,
        cm: cmDeTamano(pt, t.valor),
        precio: sinPrecio(e.tipo, t.etiqueta)
          ? "sin precio"
          : formatoMXN(precioBordado(e.tipo, t.valor, lista)),
      })),
      queLleva: queLlevaDe(e),
    };
  });

  /* ── LA ENTREVISTA · una pregunta a la vez ───────────────────────────────
   *
   * Qué está contestado se deriva del pedido, no de un contador: si alguien
   * vuelve atrás y borra el logotipo, el paso 3 se vuelve a abrir solo. Lo
   * único que se guarda en la pantalla es qué paso abrió a mano quien
   * atiende, para poder volver a uno ya contestado sin perder el resto. */
  const contestado3 = el
    ? el.modo === "imagen"
      ? Boolean(el.logo)
      : el.texto.texto.trim().length > 0
    : false;
  /* Con una sola prenda y una sola talla no hay nada que preguntar: el paso 1
   * nace contestado y se queda encogido diciendo cuál es. Preguntar lo que no
   * tiene alternativa es el ruido que esta pantalla vino a quitar. */
  const preguntarPrenda = partidas.length > 1;
  /* No es estado propio: lo guarda `Paso3Bordado`, que no se remonta al cambiar
   * de prenda. Ver el comentario de `prendaElegida` allá arriba. */
  const prendaLista = !preguntarPrenda || prendaElegida;
  const prendasMarcadas = partidas.filter(llevaBordado);
  const [aMano, setAMano] = useState<number | null>(null);
  /* ── LA ENTREVISTA SE ESTABA COMIENDO LA RECEPCIÓN DEL LOGOTIPO ───────────
   *
   * EL DEFECTO, tal cual: se sube el arte del cliente → `onElegir` lo escribe
   * en la partida → `contestado3` pasa a `true` → `primerPendiente` salta al 4
   * → el paso 3 se cierra → `Bloque` no pinta lo cerrado → `Logo` se DESMONTA
   * → y con él se van «¡Recibimos tu logo!» y el ajuste del bordado, que son
   * hijos suyos.
   *
   * Consecuencia: el cliente sube su logotipo y NO LO VE. La pantalla salta a
   * «¿de qué tamaño?» sin haber enseñado nunca el arte que acaba de llegar, ni
   * los hilos que el sistema leyó solo, ni haberle pedido a nadie que confirme
   * que esos son. La cadena entera —recibir, enseñar, confirmar, ajustar— era
   * inalcanzable desde el pedido; el único sitio donde todavía se veía era la
   * ruta suelta `/logotipo`.
   *
   * Así se explica también que los dieciséis casos de `recepcion-logo.spec.ts`
   * estuvieran en rojo: no es que la recepción se rompiera, es que ya no había
   * manera de llegar a ella.
   *
   * LA REGLA: mientras el sistema está recibiendo un logotipo o hay una
   * pantalla suya encima, la entrevista NO AVANZA. Avanzar es lo correcto en
   * cuanto una pregunta se contesta; recibir un arte no es contestar una
   * pregunta, es abrir otra conversación. */
  const [reteniendo, setReteniendo] = useState(false);
  /* EN QUÉ VA EL LOGOTIPO, subido desde `Logo`. Con la posición a la que
   * pertenece, porque la misma prenda lleva varias y el renglón de una no dice
   * nada de la otra. */
  const [enQueVa, setEnQueVa] = useState<{ pos: string; texto: string } | null>(null);
  /* QUÉ ARTES YA SE SALUDARON. Vive aquí y no en `Logo` porque `Logo` se monta
   * y se desmonta con la pregunta 3: en una ref suya, la memoria nacía vacía
   * cada vez que se volvía al paso y el mismo logotipo se recibía otra vez. */
  const saludados = useRef<Set<string>>(new Set());
  /* LOS HILOS LEÍDOS, POR POSICIÓN. Vive aquí y no en `Logo` por lo mismo:
   * `Logo` se desmonta con la pregunta 3 y se llevaba la lectura consigo. Por
   * posición porque la misma prenda lleva varios bordados y el mapa de uno no
   * dice nada del otro. */
  const [mapas, setMapas] = useState<Record<string, Mapa | null>>({});
  /* LO QUE SE DECIDIÓ DEL FONDO, POR POSICIÓN. Vive junto a los hilos y por la
   * misma razón: es de la ficha del logotipo, no de la pantalla que la preguntó.
   *
   * Y ES UN SOLO CAMPO PARA LAS DOS VÍAS. Lo escribe el camino corto —la parada
   * de «¿con fondo o sin fondo?» de la recepción— y lo escribe el estudio
   * cuando el portal termina. Dos campos serían dos fichas del mismo trabajo, y
   * eso es peor que no haber preguntado. */
  const [fondos, setFondos] = useState<Record<string, DecisionDeFondo | null>>({});
  const primerPendiente = !prendaLista ? 1 : !el ? 2 : !contestado3 ? 3 : 4;
  const paso = reteniendo ? 3 : (aMano ?? primerPendiente);
  /* Contestar avanza: se suelta el paso abierto a mano para que mande otra vez
   * el primero que falte. */
  const contestado = () => setAMano(null);
  /* Hacia dónde entra la pregunta nueva (rediseño): se deriva del paso, con el
   * patrón de «valor anterior» en estado, sin leer refs durante el render. */
  const [pasoPrevio, setPasoPrevio] = useState(paso);
  const [direccion, setDireccion] = useState<"adelante" | "atras">("adelante");
  if (pasoPrevio !== paso) {
    setDireccion(paso > pasoPrevio ? "adelante" : "atras");
    setPasoPrevio(paso);
  }
  const piezasDeRenglones = renglones.reduce((a, r) => a + r.cantidad, 0);

  /* LA FLECHA RETROCEDE EN LA ENTREVISTA. Estando en el paso 3, atrás abre el
   * 2; estando en el 2, abre el 1. Desde el 1 ya no hay nada que deshacer aquí
   * y manda el bloque de arriba, que lleva al catálogo de prendas.
   *
   * Retroceder NO borra: el paso al que se vuelve se abre con su respuesta
   * puesta, y los de abajo siguen contestados. Es moverse por la escalera, no
   * deshacer lo hecho. */
  useNivelAtras({
    profundidad: 3,
    puede: () => paso > 1,
    volver: () => setAMano(paso - 1),
  });

  if (!renglon) return null;

  /* EL PANEL DE POSICIONES, Y POR QUÉ EN «¿DÓNDE VA?» VA ABAJO.
   *
   * REPORTADO (tablet): «solo me deja seleccionar 2 posiciones; cuando escojo
   * la segunda me pasa a la siguiente sección». La entrevista NO avanzaba —el
   * paso seguía en 2—: al marcar la SEGUNDA parte, este panel (que solo existe
   * con más de una) se montaba ENCIMA de la pregunta, con dos tarjetas de
   * tamaño de ~240 px cada una, y empujaba «¿Dónde va el bordado?» y su rejilla
   * de partes por debajo del borde de la pantalla. Lo que quedaba a la vista
   * eran botones de Chico/Mediano/Grande: parecía el paso de tamaño, y ya no
   * había ninguna parte que tocar sin desplazarse. Cada parte más lo empeoraba.
   *
   * El panel baja DETRÁS de la pregunta abierta en todos los pasos: la
   * pregunta es lo que se contesta; el panel es un complemento. */
  const panelPosiciones = (
    <PosicionesDelBordado
      talla={renglon.talla}
      filas={filasDePosicion}
      mismoLogo={mismoLogo}
      onMismoLogo={setMismoLogo}
      onEnfocar={setEnfocada}
      onTamano={cambiarTamano}
      onCm={cambiarCm}
    />
  );

  return (
    /* ═══ UNA SOLA COLUMNA, Y LA PRENDA AL CENTRO ══════════════════════════
     *
     * REPORTADO, y van varias veces: "no me gusta, se tienen que hacer muchos
     * clicks, por qué no sale la imagen de la prenda en el centro en pantalla
     * grande y arriba las opciones, que vayan apareciendo y desapareciendo".
     *
     * Estaba en dos columnas —todas las preguntas a la izquierda, la prenda
     * arrinconada a la derecha—, y esa forma obliga a las dos cosas que se
     * reclaman: la prenda sale chica aunque sea lo único que el cliente mira, y
     * las preguntas se apilan en vertical, así que hay que bajar para llegar a
     * la siguiente.
     *
     * Ahora manda la prenda. Arriba, una tira con los cuatro pasos —dónde vas y
     * qué llevas contestado, de un vistazo— y debajo SOLO la pregunta abierta,
     * en horizontal. Al contestar, esa pregunta se va y entra la siguiente: las
     * opciones aparecen y desaparecen sobre la prenda, que no se mueve. */
    <div
      className="estudio-editor mt-2"
      data-paso-abierto={paso}
      data-con-prenda={paso >= 2 ? "si" : undefined}
    >
      {/* EL TOPE DE ALTO SE FUE, Y ERA MIO.
       *
       * Puse `lg:max-h-[46vh] overflow-y-auto` para que las opciones no
       * empujaran la prenda. No lo conseguia —la pagina seguia desplazandose
       * igual, porque la prenda no estaba anclada— y cobraba tres peajes:
       * dos ejes de desplazamiento superpuestos sin ninguna señal visual, un
       * `overscroll-contain` que mataba el arrastre al llegar al tope, y unos
       * 400 px recortados sin avisar que incluian la tarjeta de autorizacion
       * del logotipo, que es un eslabon de la cadena de evidencia.
       *
       * Lo que de verdad hacia falta era quitarle bulto a las opciones —el SKU
       * de auditoria, los apartados que no pertenecen al paso— y eso es lo que
       * se hizo. */}
      <DireccionDelEstudio.Provider value={direccion}>
        <div className="estudio-entrevista">
          {/* ═══ LAS TALLAS, SIEMPRE A LA VISTA Y DICIENDO LA VERDAD ═══════
           *
           * REPORTADO: "no sé cuándo estoy escogiendo las de cierta talla, y por
           * default me las pone las dos como una sola".
           *
           * Las dos mitades del reclamo eran ciertas, y la segunda destapó algo
           * peor que un problema de diseño:
           *
           *   · La talla vivía DENTRO del paso 1, así que al contestarlo el paso
           *     se encogía y la talla desaparecía de la pantalla. Seguías
           *     eligiendo posición, logotipo y tamaño sin nada que dijera para
           *     cuál, y el botón de cambiarla quedaba detrás de un "Cambiar" que
           *     hablaba de la prenda.
           *
           *   · Y LA PANTALLA MENTÍA. Decía "cada talla lleva sus propios
           *     bordados", contaba bordados por talla y ofrecía un botón para
           *     "poner lo mismo en las demás". Nada de eso era verdad:
           *     `setEleccion` (`pedido-erp.tsx`) escribe el bordado en TODOS los
           *     renglones de la partida salvo que se le pida lo contrario. Poner
           *     un logotipo en la 44 lo ponía también en la 48, y el contador de
           *     la 48 se encendía solo. Quien atendía veía aparecer un bordado
           *     que no había puesto: exactamente lo que se reportó.
           *
           * Se corrige diciendo lo que el sistema hace: el bordado va en todas
           * las tallas de esta prenda. Las tallas siguen aquí, visibles y
           * tocables, pero para lo que de verdad cambia entre ellas —cómo se ve
           * y cuántas piezas son—, no como cajones de bordados separados.
           *
           * Con una sola talla no se pinta: no hay nada que aclarar. */}
          {renglones.length > 1 && (
            <div
              data-testid="barra-de-tallas"
              className="mb-4 rounded-2xl border-2 border-primary/25 bg-brand-50 p-3"
            >
              <p className="text-[13px] font-semibold text-primary">
                Este bordado va en las {renglones.length} tallas
              </p>
              <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
                Lo que elijas aquí se aplica a las {piezasDeRenglones} piezas de esta prenda. Toca
                una talla para verla.
              </p>

              <div className="mt-2 flex flex-wrap gap-2">
                {renglones.map((r) => {
                  const act = r.sku === renglon.sku;
                  return (
                    <button
                      key={r.sku}
                      type="button"
                      onClick={() => {
                        setSku(r.sku);
                        const prim = POSICIONES_PREVIA.find((p) => r.elecciones[p.clave]);
                        setEnfocada(prim?.clave ?? enfocada);
                        setAMano(null);
                      }}
                      aria-pressed={act}
                      className={`press min-h-14 min-w-[5.5rem] rounded-xl border-2 px-3.5 py-2 text-left ${
                        act
                          ? "border-primary bg-brand-50 text-primary shadow-[var(--shadow-soft)]"
                          : "border-border bg-card"
                      }`}
                    >
                      {/* LA TALLA NO VA EN PLAYFAIR. Es un control y ademas una
                       * cifra: las dos cosas que la regla de las dos voces
                       * prohibe expresamente poner en la serif. Geist 700 a
                       * 18 px la deja igual de legible y devuelve a Playfair su
                       * trabajo, que es decir donde estas parado. */}
                      <span className="block text-[18px] leading-none font-bold tabular-nums">
                        {r.talla}
                      </span>
                      <span
                        className={`mt-1 block text-[11px] leading-tight font-semibold ${
                          act ? "text-primary/70" : "text-muted-foreground"
                        }`}
                      >
                        {r.cantidad} pzas
                      </span>
                      <span
                        className={`block text-[11px] leading-tight ${
                          act ? "text-primary/60" : "text-muted-foreground/80"
                        }`}
                      >
                        {act ? "viéndola" : "ver"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* LA TIRA DE PASTILLAS SE FUE, y el acordeón ocupa su lugar.
           *
           * Existía para decir «dónde estoy» y «qué llevo» mientras los pasos
           * contestados desaparecían de la pantalla. Ahora cada pregunta
           * contestada se queda en su sitio, con su respuesta y su «cambiar»,
           * así que la tira repetía el mismo dato en una pastilla de 120 px
           * —y era el ÚNICO lugar donde se podía corregir, lejos de donde se
           * había contestado—. El formulario es el mapa. */}

          {/* RESUMEN: la ayuda que traía este bloque ("cada talla puede llevar
           * logotipos distintos") ya la dice cada botón de abajo —"N
           * logotipos" / "sin logotipos" por talla—; repetirla arriba era el
           * mismo dato dos veces. */}

          <Bloque
            n={1}
            titulo="¿Qué prendas van a llevar bordado?"
            corto="Prendas"
            ayuda="Marca todas las que llevan bordado. Empiezas por la primera que marques."
            abierto={paso === 1}
            hecho={prendaLista}
            onAbrir={() => setAMano(1)}
            resumen={
              prendasMarcadas.length > 1
                ? `${prendasMarcadas.length} prendas · ahora ${partida.descripcion}`
                : partida.descripcion
            }
          >
            {/* LAS PRENDAS, CON SU FOTO, Y SE MARCAN VARIAS. Cada tarjeta conmuta
             * «lleva bordado» del pedido —la misma marca del carrito y del
             * cierre—; la activa (la que se ve abajo) es la primera que se marcó
             * y la decide `Paso3Bordado`. «Bordar esta» cambia de activa entre
             * las marcadas sin tocar la marca. */}
            {partidas.length > 1 && (
              <>
                {/* «BORDAR EN TODAS» · un toque marca todas las prendas. Con
                 * todas ya marcadas se apaga y lo dice: no desmarca, porque
                 * desmarcar borra los bordados de cada prenda. Para quitar una,
                 * se toca su tarjeta. */}
                {(() => {
                  const todas = prendasMarcadas.length === partidas.length;
                  return (
                    <button
                      type="button"
                      onClick={onMarcarTodas}
                      disabled={todas}
                      data-testid="bordar-en-todas"
                      data-variante="suave"
                      className="tela-boton-hilo mb-3"
                    >
                      <Check className="size-4" strokeWidth={3} aria-hidden />
                      {todas
                        ? `Las ${partidas.length} prendas llevan bordado`
                        : `Bordar en todas (${partidas.length})`}
                    </button>
                  );
                })()}
                <div className="estudio-prendas">
                  {partidas.map((pa) => {
                    const n = bordadosDe(pa).length;
                    const f = fotoDe(pa.modelo);
                    const lleva = llevaBordado(pa);
                    const act = lleva && pa.id === partida.id;
                    return (
                      <div
                        key={pa.id}
                        data-testid="prenda-a-bordar"
                        className="flex flex-col gap-1"
                      >
                        <button
                          type="button"
                          onClick={() => onConmutar(pa.id)}
                          aria-pressed={lleva}
                          style={{ ["--i" as string]: String(partidas.indexOf(pa)) }}
                          className="press estudio-prenda"
                        >
                          {lleva && (
                            <span className="estudio-prenda__marca">
                              <Check className="size-3.5" strokeWidth={3} aria-hidden />
                            </span>
                          )}
                          <span className="estudio-prenda__foto">
                            {f ? (
                              <img src={f.mini} alt="" className="size-full object-cover" />
                            ) : (
                              <span className="grid size-full place-items-center">
                                <ImageOff className="size-5 text-muted-foreground/60" />
                              </span>
                            )}
                          </span>
                          <span className="block px-1 pt-2 text-center">
                            <span className="line-clamp-2 text-[12px] leading-tight font-bold text-foreground">
                              {pa.descripcion}
                            </span>
                            <span
                              className={`mt-0.5 block text-[11px] font-semibold ${
                                n > 0 ? "text-success" : "text-muted-foreground"
                              }`}
                            >
                              {act
                                ? "viéndola"
                                : n > 0
                                  ? `${n} bordado${n > 1 ? "s" : ""}`
                                  : lleva
                                    ? "lleva bordado"
                                    : "sin bordado"}
                            </span>
                          </span>
                        </button>
                        {lleva && !act && (
                          <button
                            type="button"
                            onClick={() => {
                              onPartida(pa.id);
                              /* Elegir cuál se borda ahora también contesta el
                               * paso: sigue a «¿en qué parte va?» de esa prenda. */
                              contestado();
                            }}
                            className="press min-h-11 rounded-lg border border-border bg-card px-2 text-[12px] font-bold text-primary"
                          >
                            Bordar esta
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  disabled={prendasMarcadas.length === 0}
                  onClick={() => {
                    onSeguir();
                    /* Contestar suelta el paso abierto a mano; si no, la
                     * entrevista se queda mirando la misma pregunta. */
                    contestado();
                  }}
                  className="tela-boton-hilo"
                >
                  Seguir
                </button>
              </>
            )}

            {partidas.length === 1 && (
              <p className="text-sm text-muted-foreground">
                Es la única prenda del pedido. La talla se elige en la barra de arriba.
              </p>
            )}
          </Bloque>

          {/* RESUMEN: "toca una parte para trabajar en ella" se quita de la
           * ayuda porque el propio grid de posiciones, de botones, ya invita a
           * tocarlo. Se queda solo el dato que el grid no dice: se puede
           * repetir posición. */}
          <Bloque
            n={2}
            titulo="¿Dónde va el bordado?"
            corto="Lugar"
            ayuda="Toca la parte de la prenda. Puedes poner varios logotipos en la misma prenda."
            abierto={paso === 2}
            hecho={Boolean(el)}
            onAbrir={() => setAMano(2)}
            resumen={
              el
                ? `${pos.nombre}${
                    POSICIONES_PREVIA.filter((p) => renglon.elecciones[p.clave]).length > 1
                      ? ` · ${POSICIONES_PREVIA.filter((p) => renglon.elecciones[p.clave]).length} posiciones en esta talla`
                      : ""
                  }`
                : undefined
            }
          >
            {/* EL RENGLÓN "TRABAJANDO EN X" SE FUE. Existía porque los pasos 3
             * y 4 cambiaban según esta posición y, con todo abierto a la vez, la
             * pantalla parecía cambiar sola. Con la entrevista paso a paso lo
             * dice el título del paso 3 —"¿Qué va en pecho izquierdo?"— y el
             * resumen de este cuando se encoge. Decirlo tres veces era ruido. */}
            {/* ── ESTA PRENDA NO TIENE POSICIONES PROPIAS ─────────────────────
             * Va AQUI, pegado a las opciones de parte, y no mas adentro: es
             * justo al elegir dónde va el bordado cuando importa saber que el
             * maximo con el que se va a medir no sale de esta prenda.
             *
             * El catalogo del ERP cubre un tipo de prenda de ocho —alcanza para
             * 18 de las 512—, y hasta hoy las otras 494 se median contra un Polo
             * Caballero escrito a mano, en silencio. */}
            {cobertura.medidaSinVerificar && (
              <p
                role="alert"
                data-testid="prenda-sin-posiciones"
                className="mb-2.5 flex items-start gap-2 rounded-xl border border-dashed border-[var(--tela-aviso)] bg-warning/10 px-3 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>{cobertura.aviso}</span>
              </p>
            )}

            <div className="estudio-partes">
              {[
                ...POSICIONES_PREVIA.map((p) => ({
                  clave: p.clave,
                  nombre: p.nombre,
                  nota: p.maxCm != null ? `hasta ${p.maxCm} cm` : "",
                  soloImpreso: false,
                })),
                /* Y DETRAS, LAS QUE FALTABAN. Van después a propósito: las cinco
                 * de siempre son las de todos los días y no se mueven de sitio.
                 * Cada una trae cuántas posiciones tiene esta prenda de verdad. */
                ...otrasPartes.map((p) => ({
                  clave: p.clave,
                  nombre: p.nombre,
                  nota: `${p.cuantas} ${p.cuantas === 1 ? "posición" : "posiciones"}${
                    p.maxCm != null ? ` · hasta ${p.maxCm} cm` : ""
                  }`,
                  soloImpreso: p.soloImpreso,
                })),
              ].map((p, i) => {
                const act = p.clave === enfocada;
                const puesta = Boolean(renglon.elecciones[p.clave]);
                return (
                  <button
                    key={p.clave}
                    type="button"
                    onClick={() => {
                      setEnfocada(p.clave);
                      if (!puesta) {
                        setEleccion(partida.id, renglon.sku, p.clave, { ...ELECCION_INICIAL });
                      }
                      /* Tocar NO avanza: se pueden marcar varias posiciones a la
                       * vez. Se pasa a «¿qué va?» con el botón de abajo.
                       * El paso abierto se DERIVA (`primerPendiente`): en cuanto
                       * existe una elección, saltaría solo al 3. Retenerlo a
                       * mano en el 2 es lo que deja marcar la segunda. */
                      setAMano(2);
                    }}
                    aria-pressed={act}
                    /* El gancho de prueba lleva el NOMBRE de mostrador, no la
                     * clave del catálogo: lo que una prueba afirma es «se toca
                     * pecho izquierdo», no «se toca 08014C». */
                    data-testid={`parte-${p.nombre.replace(/\s+/g, "-")}`}
                    style={{ ["--i" as string]: String(i) }}
                    data-puesta={puesta ? "si" : undefined}
                    className={`press stagger estudio-parte relative flex min-h-14 flex-col justify-center gap-0.5 overflow-hidden rounded-xl border pl-3.5 pr-2.5 py-2 text-left text-xs font-bold ${
                      act
                        ? "border-primary bg-brand-50 text-primary shadow-[var(--shadow-soft)]"
                        : puesta
                          ? "border-success bg-success/10 text-success"
                          : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    {/* Barra a la izquierda en la posición activa: se distingue de
                     * un tirón, incluso de reojo y con la tablet en la mano. */}
                    {act && (
                      <span className="absolute inset-y-0 left-0 w-1.5 bg-primary-foreground/70" />
                    )}
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="truncate">{p.nombre}</span>
                      {puesta && !act && <Check className="size-3.5 shrink-0" strokeWidth={3} />}
                    </span>
                    <span
                      className={`block text-[13px] font-semibold ${
                        act
                          ? "text-primary/70"
                          : puesta
                            ? "text-success/80"
                            : "text-muted-foreground/70"
                      }`}
                    >
                      {act ? "Editando aquí" : puesta ? "Con logotipo" : (p.nota ?? "Vacía")}
                    </span>
                    {/* SOLO IMPRESO NO ES BORDADO. Las tres posiciones de puño
                     * son de sublínea 05: se prensan, no llevan bastidor. Quien
                     * atiende tiene que saberlo ANTES de prometer un bordado
                     * ahí, no cuando el taller lo rechace. */}
                    {p.soloImpreso && (
                      <span className="block text-[12px] font-semibold text-warning-foreground">
                        solo impreso
                      </span>
                    )}
                    {/* LA MANGA DE ESTA TALLA SE RECORTA y esta posición cae en
                     * la parte que se corta (`manga-del-renglon.ts`). Se avisa; no
                     * se mueve el logotipo: no hay posiciones de manga corta en
                     * los datos reales. */}
                    {renglon.recorte && posicionEnZonaDeCorte(p.clave) && (
                      <span
                        data-testid="posicion-en-corte-de-manga"
                        className="flex items-center gap-1 text-[12px] font-semibold text-warning-foreground"
                      >
                        <TriangleAlert className="size-3 shrink-0" aria-hidden />
                        se recorta
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {renglon.recorte &&
              [enfocada, ...Object.keys(renglon.elecciones)].some(posicionEnZonaDeCorte) && (
                <p
                  role="alert"
                  data-testid="aviso-corte-de-manga-posicion"
                  className="mt-2.5 flex items-start gap-2 rounded-xl border border-dashed border-[var(--tela-aviso)] bg-warning/10 px-3 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{AVISO_CORTE_EN_POSICION}</span>
                </p>
              )}
            {el && (
              <button
                type="button"
                onClick={() => {
                  quitarPosicion(partida.id, renglon.sku, enfocada);
                  const resto = POSICIONES_PREVIA.filter(
                    (p) => p.clave !== enfocada && renglon.elecciones[p.clave],
                  );
                  setEnfocada(resto[0]?.clave ?? POSICION_DEFAULT.clave);
                }}
                className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-destructive"
              >
                <Trash2 className="size-3" />
                Quitar el bordado de {pos.nombre.toLowerCase()}
              </button>
            )}
            {el && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={contestado}
                  data-testid="continuar-posiciones"
                  className="tela-boton-hilo"
                >
                  Listo, ¿qué va en{" "}
                  {(() => {
                    const n = [...POSICIONES_PREVIA, ...otrasPartes].filter(
                      (x) => renglon.elecciones[x.clave],
                    ).length;
                    return n > 1 ? `las ${n} posiciones` : pos.nombre.toLowerCase();
                  })()}
                  ?
                </button>
              </div>
            )}
          </Bloque>

          {el && (
            <>
              {/* RESUMEN: la ayuda ya no repite las dos opciones de abajo
               * ("Un logotipo del catálogo, el arte del cliente, o un texto
               * bordado" vs. los botones "Un logotipo"/"Un texto"); solo
               * agrega lo que los botones no dicen —que "Un logotipo" cubre
               * tanto el catálogo como el arte que trae el cliente—. El aviso
               * de que el estudio limpia el arte del cliente se quita: es una
               * ayuda que se lee una vez en la vida y el propio botón AJUSTAR
               * LOGOTIPO, cuando aplica, ya lleva ahí a esa pantalla. */}
              <Bloque
                n={3}
                titulo={`¿Qué va en ${pos.nombre.toLowerCase()}?`}
                corto="Qué va"
                ayuda="Un logotipo —del catálogo o el que traiga el cliente— o un texto bordado."
                abierto={paso === 3}
                hecho={contestado3}
                onAbrir={() => setAMano(3)}
                resumen={
                  el.modo === "texto"
                    ? `Texto: “${el.texto.texto.trim()}”`
                    : el.arteDelCliente
                      ? "Arte del cliente"
                      : nombreDeLogo(el.logo, el.logoNombre)
                }
                /* EN QUÉ VA, en el propio renglón contestado: cuántos hilos trae
                 * el arte y cuánto cuesta digitalizarlo. Vivía dentro de `Logo`,
                 * que se desmonta al contestar, así que para saberlo había que
                 * volver a abrir el paso. */
                detalle={enQueVa && enQueVa.pos === enfocada ? enQueVa.texto : null}
                detalleTestId="estado-logo"
              >
                <div className="estudio-que-va">
                  {(
                    [
                      ["imagen", "Un logotipo", IconoImagen],
                      ["texto", "Un texto", Type],
                    ] as const
                  ).map(([modo, etiqueta, Icono]) => (
                    <button
                      key={modo}
                      type="button"
                      onClick={() => setEleccion(partida.id, renglon.sku, enfocada, { modo })}
                      aria-pressed={el.modo === modo}
                      className="press estudio-que-va__burbuja"
                    >
                      <Icono className="size-5" aria-hidden />
                      {etiqueta}
                    </button>
                  ))}
                </div>
                <div className="mt-3">
                  {el.modo === "imagen" ? (
                    <Logo
                      el={el}
                      sku={renglon.sku}
                      talla={renglon.talla}
                      cliente={encabezado.cliente}
                      onRetener={setReteniendo}
                      saludados={saludados}
                      mapaLeido={mapas[enfocada] ?? el.mapaHilos ?? null}
                      /* Y SE ANOTA CONTRA EL ARTE, no sólo en esta pantalla: al
                       * pasar a cerrar, este componente se desmonta y con él se
                       * iban los hilos leídos y la decisión del fondo. Son de la
                       * Ficha de Logotipo —lo que recibe Diseño—, así que tienen
                       * que llegar al cierre. Ver `ficha-del-pedido.ts`. */
                      setMapaLeido={(m) => {
                        setMapas((p) => ({ ...p, [enfocada]: m }));
                        recordarMapa(partida.id, enfocada, m);
                        /* Y EN LA ELECCIÓN, que es el pedido: sobrevive a una
                         * recarga y la leen la ficha y el PDF. */
                        setEleccion(partida.id, renglon.sku, enfocada, { mapaHilos: m });
                      }}
                      fondoDelArte={fondos[enfocada] ?? el.fondo ?? null}
                      setFondoDelArte={(f) => {
                        setFondos((p) => ({ ...p, [enfocada]: f }));
                        recordarFondo(partida.id, enfocada, f);
                        setEleccion(partida.id, renglon.sku, enfocada, { fondo: f });
                      }}
                      salidaDelPortal={decisionesDe(partida.id, enfocada).salida ?? null}
                      setSalidaDelPortal={(s) => recordarSalidaDelPortal(partida.id, enfocada, s)}
                      setEleccionDelArte={(x) => recordarEleccionDelArte(partida.id, enfocada, x)}
                      onAjusteDelBordado={(parche) =>
                        setEleccion(partida.id, renglon.sku, enfocada, parche)
                      }
                      /* EL LUGAR QUE SE ELIGE EN EL AJUSTE MUEVE EL BORDADO EN LA
                       * PRENDA. Antes el ajuste medía contra el pecho derecho y
                       * el pedido seguía dibujándolo, cobrándolo e imprimiéndolo
                       * en el izquierdo. Si el lugar de destino ya tiene su
                       * propio bordado no se pisa: se queda donde está. */
                      fotoDeLaPrenda={foto ?? null}
                      lugarElegido={pos.nombre}
                      onMoverLugar={(hacia, parche) => {
                        if (hacia === enfocada || renglon.elecciones[hacia]) return false;
                        setEleccion(partida.id, renglon.sku, hacia, { ...el, ...parche });
                        quitarPosicion(partida.id, renglon.sku, enfocada);
                        moverDecisiones(partida.id, enfocada, hacia);
                        const desde = enfocada;
                        setMapas((p) => ({ ...p, [hacia]: p[desde] ?? null }));
                        setFondos((p) => ({ ...p, [hacia]: p[desde] ?? null }));
                        setEnfocada(hacia);
                        return true;
                      }}
                      /* EL VECTOR TAMBIÉN SE ANOTA CONTRA EL ARTE. Es lo que va
                       * dentro de la carpeta de Diseño, y sin esto se quedaba en
                       * el estudio: se trazaba, se enseñaba y se perdía al
                       * cerrar. No vive en el estado de este componente porque
                       * nadie de esta pantalla lo pinta —lo pinta el cierre—. */
                      setArteVectorial={(a) => recordarArteVectorial(partida.id, enfocada, a)}
                      onEstado={(texto) => setEnQueVa(texto ? { pos: enfocada, texto } : null)}
                      cmDestino={cmDeTamano(pos, el.tamano)}
                      onElegir={(logo, logoNombre, arteDelCliente, arte) =>
                        setEleccion(partida.id, renglon.sku, enfocada, {
                          logo,
                          logoNombre,
                          arteDelCliente,
                          /* El contorno solo se escribe cuando de verdad hubo uno.
                           * Un logotipo del catálogo no lo trae, y sobrescribir
                           * con `undefined` borraría el del arte anterior. */
                          ...(arte ? { arte } : {}),
                        })
                      }
                    />
                  ) : (
                    <Texto
                      el={el}
                      pos={pos}
                      lista={lista}
                      onCambiar={(texto) =>
                        setEleccion(partida.id, renglon.sku, enfocada, { texto })
                      }
                    />
                  )}
                </div>
              </Bloque>

              {/* RESUMEN: la ayuda decía "el tamaño en centímetros es el real
               * de esa parte de la prenda", pero cada botón de tamaño ya
               * enseña su cm justo debajo de la etiqueta: quitarla no calla
               * ningún dato, lo deja en un solo lugar. */}
              <Bloque
                n={4}
                titulo="¿Así está bien el tamaño?"
                corto="Tamaño"
                ayuda={`Ya va en ${NOMBRE_TAMANO[el.tamano].toLowerCase()} y ${el.tipo.toLowerCase()}. Cámbialo solo si el cliente lo pide.`}
                abierto={paso === 4}
                hecho={paso !== 4 && contestado3}
                onAbrir={() => setAMano(4)}
                resumen={`${NOMBRE_TAMANO[el.tamano]}${
                  medidaDelAjuste(el)
                    ? ` · ${medidaDelAjuste(el)!.anchoCm.toFixed(1)} × ${medidaDelAjuste(el)!.altoCm.toFixed(1)} cm`
                    : cmDeTamano(pos, el.tamano) != null
                      ? ` · ${cmDeTamano(pos, el.tamano)} cm`
                      : ""
                } · ${el.tipo}${el.nota?.trim() ? " · con nota" : ""}`}
              >
                {/* MÁS OPCIONES (rediseño): tamaño y técnica ya vienen puestos
                 * (chico, dry action). Solo se abren si se quieren cambiar. */}
                <details className="estudio-mas">
                  <summary className="estudio-mas__abrir">
                    Más opciones · tamaño, técnica y nota
                  </summary>
                  <div className="estudio-mas__cuerpo">
                    <div>
                      <p className="mb-1.5 text-[13px] font-semibold text-muted-foreground">
                        Tamaño
                      </p>
                      <div className="grid grid-cols-[repeat(auto-fit,minmax(176px,1fr))] gap-2">
                        {opcionesTamanoDe(el.tipo).map((t, i) => {
                          const cm = cmDeTamano(pos, t.valor);
                          return (
                            <button
                              key={t.valor}
                              type="button"
                              onClick={() =>
                                setEleccion(partida.id, renglon.sku, enfocada, {
                                  tamano: t.valor,
                                  /* SI EL AJUSTE YA DIO MEDIDA, EL BOTÓN LA MUEVE. Sin
                                   * esto la prenda seguía dibujando la medida del ajuste
                                   * y el botón parecía no hacer nada. Una persona eligió
                                   * un tamaño: queda como medida fijada. */
                                  ...(medidaDelAjuste(el) && cm != null
                                    ? { arte: arteConMedidaDeTamano(el, cm) }
                                    : {}),
                                })
                              }
                              style={{ ["--i" as string]: String(i) }}
                              className={`touch press stagger rounded-xl border px-1.5 py-2 text-center ${
                                el.tamano === t.valor
                                  ? "border-primary bg-brand-50"
                                  : "border-border bg-card"
                              }`}
                            >
                              <span className="block text-xs font-bold text-foreground">
                                {t.etiqueta}
                              </span>
                              <span className="block text-[11px] tabular-nums text-muted-foreground">
                                {cm != null ? `${cm} cm` : "sin medida"}
                              </span>
                              <span className="block text-[11px] font-bold tabular-nums text-primary">
                                {sinPrecio(el.tipo, t.etiqueta)
                                  ? "sin precio"
                                  : formatoMXN(precioBordado(el.tipo, t.valor, lista))}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* R3 · Los tamanos salen del catalogo real y son distintos por
                       * tecnica: una gorra no existe en Grande, y el impreso y el
                       * vinil si tienen Extra Grande. Lo que el catalogo tiene y este
                       * flujo todavia no sabe componer, se declara en vez de
                       * desaparecerlo. */}
                      {tamanosNoOfrecidos(el.tipo).length > 0 && (
                        <p className="mt-2 text-[11px] leading-snug text-warning-foreground">
                          {el.tipo} también existe en{" "}
                          <span className="font-bold">
                            {tamanosNoOfrecidos(el.tipo).join(" y ")}
                          </span>
                          , que todavía no se puede componer en la vista previa. Pídelo con tu
                          asesor.
                        </p>
                      )}

                      {/* Tecnica x tamano NO identifica el articulo: hay combinaciones
                       * con dos y tres articulos distintos y precios distintos. Se dice
                       * cual se esta cobrando, en vez de cobrarlo en silencio.
                       *
                       * ESTE AVISO MENTIA, y mentia hacia el lado peor.
                       *
                       * Decia "se esta cobrando LOGOTIPO BORDADO CUBREBOCAS PAQ/5"
                       * sobre un logo de pecho en una bata. No era verdad: pintaba
                       * `articulosDe(...)[0]` —el primero de una lista sin ordenar—
                       * mientras el cobro sale de `claveLogotipo`/`precioBordado`
                       * (`bordado.ts`), que resuelven por `servicioLogo` y aciertan con
                       * LOGOTIPO BORDADO CHICO, $29.31. Pasaba en las seis
                       * combinaciones ambiguas del catalogo.
                       *
                       * El daño no es el texto: es que mandaba a la vendedora a
                       * corregir un precio que estaba bien. Si le hacia caso, rompia un
                       * cobro correcto.
                       *
                       * Ahora el aviso pregunta por la MISMA clave que se cobra, y las
                       * otras candidatas se enseñan como lo que son -las otras
                       * opciones-, no como el cargo. */}
                      {varianteAmbigua(el.tipo, NOMBRE_TAMANO[el.tamano]) &&
                        (() => {
                          const tam = NOMBRE_TAMANO[el.tamano];
                          const todas = articulosDe(el.tipo, tam);
                          const cobrada = claveLogotipo(el.tipo, el.tamano);
                          const cobrado = todas.find((a) => a.sku === cobrada);
                          const otras = todas.filter((a) => a.sku !== cobrada);
                          return (
                            <p className="mt-2 rounded-xl border border-warning bg-warning/10 px-2.5 py-1.5 text-[11px] leading-snug text-warning-foreground">
                              {el.tipo} {tam} son{" "}
                              <span className="font-bold">{todas.length} artículos distintos</span>{" "}
                              en la lista de precios. Se está cobrando{" "}
                              <span className="font-bold">
                                {cobrado
                                  ? `${cobrado.sku} · ${cobrado.descripcion}`
                                  : cobrada || "ningún artículo todavía"}
                              </span>
                              {otras.length > 0 && (
                                <>
                                  {" "}
                                  y no{" "}
                                  {otras.map((a, i) => (
                                    <span key={a.sku}>
                                      {i > 0 ? " ni " : ""}
                                      {a.descripcion}
                                    </span>
                                  ))}
                                </>
                              )}
                              . Confírmalo con tu asesor antes de cerrar.
                            </p>
                          );
                        })()}
                    </div>
                    <div>
                      <p className="mb-2 text-[13px] font-semibold text-muted-foreground">
                        Técnica
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {TIPOS_LOGO.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() =>
                              setEleccion(partida.id, renglon.sku, enfocada, { tipo: t })
                            }
                            /* LA TÉCNICA ELEGIDA TIENE QUE ANUNCIARSE, y no lo hacía.
                             * Siete botones donde uno está seleccionado y la única
                             * señal era el color: para un lector de pantalla los siete
                             * eran idénticos, y ninguna prueba podía afirmar cuál está
                             * puesta sin mirarle las clases de Tailwind. Es el mismo
                             * `aria-pressed` que ya llevan los chips de tamaño, de
                             * lugar y de talla. */
                            aria-pressed={el.tipo === t}
                            className={`press rounded-xl border px-2.5 py-1.5 text-[11px] font-bold ${
                              el.tipo === t
                                ? "border-primary bg-brand-50 text-primary"
                                : "border-border bg-card text-muted-foreground"
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>

                      <label className="mt-4 flex cursor-pointer items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={partida.express}
                          onChange={() =>
                            actualizarPartida(partida.id, { express: !partida.express })
                          }
                          className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
                        />
                        <span>
                          <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                            <Zap className="size-3.5 text-warning" />
                            Producción prioritaria · {formatoMXN(CARGO_EXPRESS)}
                          </span>
                          <span className="block text-[11px] leading-snug text-muted-foreground">
                            Una vez por partida. Da prioridad en el taller; no promete un plazo.
                          </span>
                        </span>
                      </label>

                      {/* ── LO QUE NO CABE EN NINGÚN BOTÓN ───────────────────────────
                       * Pedido desde mostrador: "un cuadro de texto por si se necesita
                       * hacer un ajuste más específico". Los botones cubren lo que el
                       * catálogo sabe medir —tamaño, técnica, posición—; no cubren "que
                       * quede un dedo arriba de la bolsa" ni "el azul como la muestra
                       * que trajo". Eso se apuntaba en un papel y se perdía entre la
                       * caja y el taller.
                       *
                       * NO TOCA NINGÚN CÁLCULO, y el pie lo dice: ni la medida, ni el
                       * aro, ni el precio. Es una instrucción para quien borda. */}
                      <label className="mt-4 block">
                        <span className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">
                          <PenLine className="size-3.5" />
                          ¿Algo más específico?
                        </span>
                        <textarea
                          value={el.nota ?? ""}
                          onChange={(ev) =>
                            setEleccion(partida.id, renglon.sku, enfocada, {
                              nota: ev.target.value,
                            })
                          }
                          rows={2}
                          maxLength={240}
                          placeholder="Ej: que quede 2 cm arriba de la bolsa, alineado con el del otro lado."
                          data-testid="nota-del-bordado"
                          className="w-full resize-y rounded-xl border border-input bg-card px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/15"
                        />
                        <span className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
                          <span className="text-[11px] text-muted-foreground">
                            Viaja con el pedido al taller. No cambia la medida ni el precio.
                          </span>
                          <span className="text-[11px] text-muted-foreground tabular-nums">
                            {(el.nota ?? "").length}/240
                          </span>
                        </span>
                      </label>
                    </div>
                  </div>
                </details>
              </Bloque>

              {/* R6 y R21 · Como se va a autorizar este logotipo.
               * El modo NO se pregunta: sale de si el cliente dejo por donde
               * avisarle. Si hay celular o correo es remota --se le manda el
               * link--; si no, se autoriza aqui en mostrador. Un logotipo del
               * catalogo ya se bordo y aprobo antes: se salta la muestra. */}
              {el?.logo &&
                (() => {
                  const a = situacionAutorizacion(
                    { celular: encabezado.telefono, correo: encabezado.correo },
                    "sin-respuesta",
                    !el.arteDelCliente,
                  );
                  return (
                    <div
                      className={`rounded-2xl border px-4 py-3 ${
                        a.estado === "autorizado"
                          ? "border-success/40 bg-success/8"
                          : a.modo === "remota"
                            ? "border-border bg-card"
                            : "border-warning bg-warning/10"
                      }`}
                    >
                      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">
                        <BadgeCheck className="size-3.5" />
                        Autorización del logotipo
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-foreground">
                        {a.siguiente}
                      </p>
                    </div>
                  );
                })()}
            </>
          )}

          {/* CON VARIAS POSICIONES: el tamaño de cada una y el interruptor de
           * «mismo logotipo en todas», DEBAJO de la pregunta abierta (ver
           * `panelPosiciones`). Con una sola posición no se pinta: el paso 4 ya
           * dice su tamaño. */}
          {marcadas.length > 1 && paso >= 2 && panelPosiciones}
        </div>
      </DireccionDelEstudio.Provider>

      {/* ═══ LA PRENDA · al centro y grande, que es lo que se mira ═══
       *
       * Estaba a la derecha, en una columna de 600 px que en tablet se
       * encogía a 520. Es la única pieza que el cliente mira por encima del
       * mostrador —"¿así me va a quedar?"— y competía por el ancho con siete
       * preguntas. Ahora las preguntas van arriba, una a la vez, y la prenda
       * se queda con el centro entero.
       *
       * LA VISTA PREVIA VIVA EXISTE DESDE «¿DÓNDE VA?» HASTA «TAMAÑO».
       * El rediseño «El pedido se cose» la había dejado SOLO en el paso 2
       * (`hidden={paso !== 2}`): reportado desde tablet, «antes de GENERAR no se
       * muestra la prenda, sus 4 vistas ni los logos actualizados». Al elegir el
       * logotipo (3) y el tamaño (4) es justo cuando el cliente necesita verlo
       * sobre la prenda. Ahora se pinta en los pasos 2, 3 y 4, junto a la
       * pregunta, con todas las posiciones marcadas y sus miniaturas bordadas.
       * En el paso 1 (elegir prendas) se queda oculta: ahí la pregunta es otra.
       * «Generar» sigue siendo su propio toque en `Paso3Bordado`. */}
      <div className="estudio-prenda-grande" hidden={paso < 2}>
        <div
          /* EL ANCHO SALE DEL ALTO DE LA PANTALLA, no al revés.
           *
           * La foto es 3:4, así que un `max-w` de 640 px la deja de 853 de
           * alto: con las opciones encima había que bajar para verle el pecho
           * a la prenda, que es justo donde va el bordado. Fijando el ancho en
           * `56vh × 0.75` el alto queda en 56 vh —la prenda entera, con sus
           * opciones arriba, sin mover la pantalla— y la proporción no se
           * toca, que es lo que mantiene válidas las coordenadas del bordado. */
          data-testid="prenda-activa"
          data-partida={partida.id}
          data-descripcion={partida.descripcion}
          className="relative mx-auto w-full max-w-[min(560px,calc(44vh*0.75))] overflow-hidden rounded-3xl border border-border bg-secondary shadow-[var(--shadow-soft)]"
        >
          <div className="relative aspect-[3/4] w-full">
            {foto ? (
              <img
                src={vistaFoto}
                alt={`${partida.descripcion} — ${pos.nombre}`}
                className="absolute inset-0 size-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 grid place-items-center px-5 text-center">
                <div>
                  <ImageOff className="mx-auto size-7 text-muted-foreground/60" strokeWidth={1.2} />
                  <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
                    Foto real pendiente. La posición y el tamaño sí son los reales.
                  </p>
                </div>
              </div>
            )}

            {el && seVeDesdeAqui && (
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-[transform,width] duration-[420ms] ease-[cubic-bezier(0.76,0,0.24,1)]"
                style={{
                  left: `${enc.xPct}%`,
                  top: `${enc.yPct}%`,
                  /* Mismo criterio que la tira de arriba: el texto ocupa lo
                   * que midan sus letras, no lo que mida su tamaño. */
                  width: `${
                    (el.modo === "texto"
                      ? anchoTextoPct(enTalla(pos), el.texto, vistaMostrada)
                      : null) ?? anchoDelBordadoPct(enTalla(pos), el, vistaMostrada)
                  }%`,
                }}
              >
                {/* EL MARCADOR LATE MIENTRAS SE ELIGE: el bordado todavía no
                 * está generado ni firmado, así que la prenda tiene que seguir
                 * diciendo "aquí se está decidiendo", tenga ya arte puesto o
                 * no. Deja de latir hasta Modelado, donde ya es definitivo. */}
                <span className="pulse-ring relative block">
                  {arte ? (
                    <img
                      key={arte}
                      src={arte}
                      alt=""
                      data-testid="logo-sobre-la-prenda"
                      data-medida={
                        el.arte?.anchoCm != null && el.arte.altoCm != null
                          ? `${el.arte.anchoCm}x${el.arte.altoCm}`
                          : ""
                      }
                      className="pop-in w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
                    />
                  ) : el.modo === "texto" && el.texto.texto.trim() ? (
                    <TextoEnLaPrenda texto={el.texto} relieve="fuerte" />
                  ) : (
                    <span className="grid aspect-square w-full place-items-center rounded-xl border-2 border-dashed border-white/85 bg-navy/25 px-1 text-center text-[11px] leading-tight font-bold text-white backdrop-blur-[1px]">
                      aquí
                    </span>
                  )}
                </span>
              </div>
            )}

            {/* LAS DEMÁS POSICIONES DE ESTA VISTA, BORDADAS Y A SU MEDIDA. Antes
             * eran un punto verde: con tres logotipos la prenda enseñaba uno.
             * Siguen siendo un blanco de toque que enfoca esa posición. */}
            {enEstaVista
              .filter((p) => p.clave !== enfocada)
              .map((p) => {
                const e = renglon.elecciones[p.clave]!;
                const pt = enTalla(p);
                const src = arteDeEleccion(e);
                const ancho =
                  (e.modo === "texto" ? anchoTextoPct(pt, e.texto, vistaMostrada) : null) ??
                  anchoDelBordadoPct(pt, e, vistaMostrada);
                return (
                  <button
                    key={p.clave}
                    type="button"
                    onClick={() => setEnfocada(p.clave)}
                    aria-label={`Ver ${p.nombre}`}
                    data-testid="bordado-en-la-prenda"
                    data-posicion={p.nombre}
                    className="press absolute -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: `${encuadreEnVista(p, vistaMostrada).xPct}%`,
                      top: `${encuadreEnVista(p, vistaMostrada).yPct}%`,
                      width: `${ancho}%`,
                    }}
                  >
                    {src ? (
                      <img
                        key={src}
                        src={src}
                        alt=""
                        onError={(ev) => {
                          (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                        }}
                        className="pop-in w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
                      />
                    ) : e.modo === "texto" && e.texto.texto.trim() ? (
                      <TextoEnLaPrenda texto={e.texto} relieve="fuerte" />
                    ) : (
                      <span className="grid aspect-square w-full place-items-center rounded-xl border-2 border-dashed border-white/85 bg-navy/25 px-1 text-center text-[11px] leading-tight font-bold text-white">
                        aquí
                      </span>
                    )}
                  </button>
                );
              })}

            {/* LA ETIQUETA DICE LO QUE SE VE EN ESTA VISTA. Decía siempre la
             * posición enfocada, así que en la espalda seguía diciendo «pecho
             * izquierdo». Ahora nombra los bordados de la vista, y debajo va el
             * tamaño y la medida de cada uno. */}
            <div className="absolute top-2.5 left-2.5 flex max-w-[calc(100%-4.5rem)] flex-col items-start gap-1">
              <span
                key={`${renglon.talla}-${vistaMostrada}-${enEstaVista.map((p) => p.clave).join()}`}
                data-testid="etiqueta-de-la-vista"
                className="animate-fade rounded-full bg-navy/85 px-2.5 py-1 text-[11px] font-bold text-white"
              >
                {renglon.talla} ·{" "}
                {marcadas.length === 0
                  ? pos.nombre
                  : enEstaVista.length > 0
                    ? enEstaVista.map((p) => p.nombre).join(" · ")
                    : `${vistaMostrada} · sin bordado`}
              </span>
              {enEstaVista.length > 0 && (
                <ul data-testid="datos-de-la-vista" className="flex flex-col items-start gap-1">
                  {enEstaVista.map((p) => {
                    const e = renglon.elecciones[p.clave]!;
                    return (
                      <li
                        key={p.clave}
                        data-posicion={p.nombre}
                        className="animate-fade rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-navy tabular-nums shadow-sm"
                      >
                        <span className="font-bold">{p.nombre}</span> · {NOMBRE_TAMANO[e.tamano]} ·{" "}
                        {medidaEnTexto(enTalla(p), e)}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {foto && (
              <button
                type="button"
                onClick={() => setZoom(true)}
                aria-label="Ver de cerca"
                /* BLANCO DE DEDO: size-9 medía 36 px, por debajo del mínimo de
                 * 44 px con el que un dedo acierta sin mirar. */
                className="press absolute top-2 right-2 grid size-11 place-items-center rounded-full bg-white/90 text-navy shadow-md"
              >
                <Maximize2 className="size-4" />
              </button>
            )}
          </div>
        </div>
        {/* LAS CUATRO VISTAS. La que corresponde a la posición viene marcada;
         * tocar otra la enseña sin mover el bordado de sitio. */}
        {foto && foto.vistas.length > 1 && (
          <div className="mt-2 flex justify-center gap-1.5" data-testid="vistas-de-la-prenda">
            {foto.vistas.map(([nombre]) => {
              const act = nombre === vistaMostrada;
              return (
                <button
                  key={nombre}
                  type="button"
                  onClick={() => setVistaAMano(nombre)}
                  aria-pressed={act}
                  title={nombre}
                  className={`press overflow-hidden rounded-xl border-2 bg-secondary ${
                    act ? "border-primary" : "border-transparent opacity-65"
                  }`}
                >
                  {/* LA MINIATURA TAMBIÉN VA BORDADA: cada vista con los
                   * bordados que le tocan, a su medida. Era la foto lisa. */}
                  <span
                    className="block h-20 w-15"
                    data-testid={`miniatura-${nombre.replace(/\s+/g, "-")}`}
                  >
                    <BordadoCompuesto
                      foto={foto}
                      vista={nombre}
                      renglon={renglon}
                      mini
                      ajustar={enTalla}
                    />
                  </span>
                  <span className="sr-only">{nombre}</span>
                </button>
              );
            })}
          </div>
        )}
        <p className="mt-2 text-center text-[11px] leading-snug text-muted-foreground">
          {el && !seVeDesdeAqui && enEstaVista.length > 0 ? (
            <>
              Desde {vistaMostrada.toLowerCase()} se ve{enEstaVista.length > 1 ? "n" : ""}{" "}
              {enEstaVista.map((p) => p.nombre.toLowerCase()).join(" y ")}. El de{" "}
              {pos.nombre.toLowerCase()} sigue puesto.
            </>
          ) : el && !seVeDesdeAqui ? (
            <>
              El bordado de {pos.nombre.toLowerCase()} no se ve desde {vistaMostrada.toLowerCase()}.
              Sigue puesto.
            </>
          ) : (
            <>
              Así se va a ver el bordado en las {renglon.talla}
              {vistaAMano ? ` · viendo ${vistaMostrada.toLowerCase()}` : ""}.
              {renglones.length > 1 ? " Va igual en las demás tallas." : ""}
            </>
          )}
        </p>
      </div>

      {zoom && foto && (
        <button
          type="button"
          onClick={() => setZoom(false)}
          className="backdrop-in fixed inset-0 z-[60] grid place-items-center bg-navy/85 p-4 backdrop-blur"
          aria-label="Cerrar"
        >
          <img
            src={vistaFoto}
            alt=""
            className="pop-in max-h-full max-w-full rounded-xl object-contain"
          />
        </button>
      )}
    </div>
  );
}
