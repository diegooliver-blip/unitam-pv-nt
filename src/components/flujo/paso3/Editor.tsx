import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Image as IconoImagen,
  ImageOff,
  Maximize2,
  PenLine,
  TriangleAlert,
  Type,
  Zap,
} from "lucide-react";
import { AVISO_SIN_POSICIONES, posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { nombreDelLogotipo, textoParaQuitarLogotipo } from "@/lib/acciones-de-logotipo";
import { useMapaDelErp } from "@/lib/erp/use-mapa-del-erp";
import {
  avisoNoCabe,
  cabeEnLaPosicion,
  logoMedido,
  queCaben,
} from "@/lib/erp/medida-de-la-posicion";
import { useEspaldaDeLaPrenda } from "@/lib/erp/posiciones-por-prenda";
import { useLogotiposDelCliente } from "@/lib/erp/bridge-cliente";
import { logoDelPedidoDe, yaOcupada } from "@/lib/erp/restricciones-posiciones";
import { avisoDeLogoExistente, ordenarLogosDelCliente } from "@/lib/restricciones-logotipo";
import { ladoMayorCm as maxCmDeLaMedida } from "@/lib/erp/posiciones-del-erp";
import { OrigenDelErp } from "@/components/AvisoDelErp";
import {
  claveEncendida,
  delTipoDeBordado,
  FILAS_PRINCIPALES,
  posicionDeClave,
  posicionesDelMapa,
  posicionesMarcadas,
  vistaDeLaPosicion,
  type PosicionDelMapa,
} from "@/lib/mapa-de-posiciones";
import { AVISO_CORTE_EN_POSICION, posicionEnZonaDeCorte } from "@/lib/manga-del-renglon";
import { formatoMXN, listaValida } from "@/lib/precios";
import { fotoDe } from "@/lib/fotos";
import { SIN_COSTO_POR_AHORA } from "@/lib/calculo";
import {
  cmDeTamano,
  encuadreEnVista,
  POSICION_DEFAULT,
  precioBordado,
  claveLogotipo,
} from "@/lib/bordado";
import { ELECCION_INICIAL, usePedido, type Eleccion, type Partida } from "@/lib/pedido-erp";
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
import { arteDeEleccion, queLlevaDe, medidaEnTexto, anchoDelBordadoPct } from "./vistas";
import { BordadoCompuesto } from "./BordadoCompuesto";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";
import { Bloque, DireccionDelEstudio } from "./Bloque";
import { ARTE_SIN_CONTORNO, arteConMedidaDeTamano } from "./camino-automatico";
import { Logo } from "./Logo";
import { Texto } from "./TextoBordado";
import { AvisoDigitalizacion, PuntoDeCargo } from "./AvisoDigitalizacion";
import { useDigitalizaciones } from "./digitalizaciones-del-pedido";
import { ClaveDeLogo } from "./ClaveDeLogo";
import { GuiasDeLaPrenda } from "./GuiasDeLaPrenda";
import { DatosDelAltaNt } from "./DatosDelAltaNt";
import { descripcionSugerida } from "@/lib/erp/sugerir-tela-de-muestra";
import { tecnicaDelCompilador } from "@/components/erp/AjustarLogotipo";
import { cargoEnLaPosicion } from "@/lib/digitalizacion";

/* ── Editor ──────────────────────────────────────────────────────────────── */

/** Cuánto se acerca la prenda a una parte chica (cuello). */
const LENTE = 2.1;

/** UscLogotipoEdit.cs:844 · «Ya existe un elemento en la posición …». */
const MOTIVO_OCUPADA = "Ya hay un bordado en esta posición de la prenda: el ERP no la repite.";

/* «¿EN CUÁL VAS A BORDAR?» SE FUE (v39, 6-B). Era el paso 1 de esta
 * entrevista: tarjetas de prenda con «Bordar en esta» debajo, mientras arriba
 * ya decía en cuál se estaba bordando. Preguntaba dos veces lo mismo, y la
 * pregunta de verdad —qué prendas llevan bordado— se contesta al cerrar, con
 * el pedido completo a la vista (`InterruptorTodasLasFamilias`). El estudio
 * abre directo en «¿Dónde va el bordado?» sobre la prenda con la que se llegó,
 * o la primera marcada (`Paso3Bordado`). */
/** Los sub-pasos del estudio, en orden: una sección a la vez. Desde el
 *  2026-10-15 (orden de Diego, sustituye la del 2026-10-05) lo primero es el
 *  logotipo; luego dónde va, el tamaño y revisar. «Revisar» es la vista bordada (`Modelado`), que se
 *  abre con el toque de GENERAR en `Paso3Bordado`. */
export type SubpasoDelEstudio = "logotipo" | "donde" | "tamano";
export const SUBPASOS_DEL_ESTUDIO = [
  { id: "logotipo", n: 1, titulo: "Logotipo" },
  { id: "donde", n: 2, titulo: "Dónde va" },
  { id: "tamano", n: 3, titulo: "Tamaño" },
  { id: "revisar", n: 4, titulo: "Revisar y confirmar" },
] as const;

/** La tira de sub-pasos: solo indica, no salta. Cada sub-paso se deja con
 *  «Siguiente» / «Atrás» o con la flecha de atrás del armazón. */
export function TiraDeSubpasos({ actual }: { actual: SubpasoDelEstudio | "revisar" }) {
  const i = SUBPASOS_DEL_ESTUDIO.findIndex((x) => x.id === actual);
  return (
    <ol
      className="estudio-subpasos"
      data-testid="subpasos-del-estudio"
      aria-label="Pasos del bordado"
    >
      {SUBPASOS_DEL_ESTUDIO.map((x, k) => (
        <li
          key={x.id}
          className="estudio-subpasos__paso"
          data-estado={k < i ? "hecho" : k === i ? "actual" : "pendiente"}
          aria-current={k === i ? "step" : undefined}
        >
          <span className="estudio-subpasos__n" aria-hidden>
            {x.n}
          </span>
          <span className="estudio-subpasos__titulo">{x.titulo}</span>
        </li>
      ))}
    </ol>
  );
}

export function Editor({
  partida,
  onSubpaso,
}: {
  partida: Partida;
  /** Avisa en qué sub-paso está, para que `Paso3Bordado` enseñe GENERAR solo
   *  en «Tamaño en la prenda». */
  onSubpaso?: (s: SubpasoDelEstudio) => void;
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
  /* TODAS LAS PARTES, DE UNA SOLA FUENTE: las cinco de siempre y las del
   * catálogo del ERP (cuello izquierdo y derecho, parte baja, costado, puño).
   * Antes eran dos listas y solo una se sabía dibujar: ver
   * `mapa-de-posiciones.ts`. */
  /* CON EL BRIDGE DEL ERP (v42), las partes y sus posiciones exactas salen
   * del ERP en vivo (`use-mapa-del-erp.ts`); sin bridge, la copia de siempre.
   * El encuadre en la foto es SIEMPRE el calibrado de `mapa-de-posiciones.ts`. */
  /* LOS LOGOTIPOS DEL CLIENTE EN EL ERP (spu_pvCatLogotipos_Grd): se ofrecen
   * primero en «¿Qué va?» y deciden tipo / 3D / giro de los SP de abajo. */
  const logosDelCliente = useLogotiposDelCliente(encabezado.cliente || null).r?.datos ?? null;
  const logosOrdenados = useMemo(
    () => (logosDelCliente ? ordenarLogosDelCliente(logosDelCliente) : []),
    [logosDelCliente],
  );
  /* EL LOGO REAL DEL PEDIDO PARA LOS SP (restricciones-posiciones.ts): la
   * elección que ya lleva logotipo, o la primera; su técnica, y si es un logo
   * del cliente en el ERP, su tipo, su «3D» y su giro. Sin elección, el
   * bordado plano sin girar de siempre. */
  const [enfocada, setEnfocada] = useState<string>(
    () =>
      (renglon && posicionesMarcadas(renglon.elecciones, renglon.sku)[0]?.clave) ??
      /* La primera posición REAL del ERP (lado izquierdo si la prenda lo
       * tiene); la clave corta de siempre sólo si la prenda no tiene ninguna. */
      (
        posicionesDelMapa(sku).find((f) => f.nombre === POSICION_DEFAULT.nombre) ??
        posicionesDelMapa(sku)[0]
      )?.clave ??
      POSICION_DEFAULT.clave,
  );
  /* CON VARIOS LOGOTIPOS EN LA PRENDA (2026-10-07) manda el de la posición
   * enfocada: antes era siempre el primero, y el tipo / 3D / giro de un logo
   * decidía las posiciones del ERP del otro. */
  const eleccionGuia = renglon
    ? renglon.elecciones[enfocada]?.logo
      ? renglon.elecciones[enfocada]
      : (Object.values(renglon.elecciones).find((e) => e?.logo) ??
        Object.values(renglon.elecciones)[0])
    : undefined;
  /* SÓLO POSICIONES DEL ERP para esta prenda y esta técnica (Diego,
   * 2026-10-08; `posicionesDelMapa`). Sin catálogo, la lista va vacía y el
   * aviso «Esta prenda no tiene posiciones dadas de alta en el ERP» lo dice. */
  const tecnicaGuia = eleccionGuia?.tipo ?? null;
  const copiaDelMapa = useMemo(() => posicionesDelMapa(sku, tecnicaGuia), [sku, tecnicaGuia]);
  const logoDelPedido = useMemo(() => {
    const clave = eleccionGuia?.logo?.trim();
    const delErp = clave ? logosDelCliente?.find((l) => l.clave.trim() === clave) : null;
    return logoDelPedidoDe(eleccionGuia?.tipo, delErp);
  }, [eleccionGuia?.tipo, eleccionGuia?.logo, logosDelCliente]);
  const delErp = useMapaDelErp(sku, copiaDelMapa, renglon?.talla, logoDelPedido);
  const mapa = delErp.filas;
  /* LA ESPALDA DE ESTA PRENDA EN ESTA TALLA (Diego, 2026-10-07): todas sus
   * regiones y posiciones exactas del ERP, para «+posiciones» de la fila
   * «Espalda» (`src/lib/erp/posiciones-por-prenda.ts`). `null` mientras carga su chunk. */
  const espalda = useEspaldaDeLaPrenda(sku, renglon?.talla);

  const [zoom, setZoom] = useState(false);
  const [masAbierto, setMasAbierto] = useState(false);
  const posDeLaCopia: PosicionDelMapa =
    posicionDeClave(enfocada, sku) ?? posicionDeClave(POSICION_DEFAULT.clave)!;
  /* La medida máxima de ESTA talla según el ERP, si la tiene tabulada; si no,
   * la de siempre. */
  const maxCmDelErp = maxCmDeLaMedida(delErp.medidaDe(posDeLaCopia.clave));
  const pos: PosicionDelMapa = useMemo(
    () => (maxCmDelErp != null ? { ...posDeLaCopia, maxCm: maxCmDelErp } : posDeLaCopia),
    [posDeLaCopia, maxCmDelErp],
  );
  const el = renglon?.elecciones[enfocada];
  const foto = fotoDe(partida.modelo);
  /* LO QUE ESTE PEDIDO DIGITALIZA (v40, 6-B): el motor se recalcula con cada
   * cambio; aquí solo se pregunta cuál toca a cada posición. */
  const { cargos, tasaIva } = useDigitalizaciones();
  const cargoDe = (clave: string) => cargoEnLaPosicion(cargos, partida.id, clave);
  const cargoEnfocado = cargoDe(enfocada);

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
  const clavesConLogo = (renglon ? posicionesMarcadas(renglon.elecciones, renglon.sku) : [])
    .filter((x) => renglon?.elecciones[x.clave]?.logo)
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
    const quiere = vistaAMano ?? vistaDeLaPosicion(pos);
    const propia = foto.vistas.find((v) => v[0] === quiere)?.[1];
    return {
      vistaFoto: propia ?? foto.principal,
      vistaMostrada: propia ? quiere : "Frente",
    };
  }, [foto, pos, vistaAMano]);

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
    ? (foto.vistas.find((v) => v[0] === vistaDeLaPosicion(pos))?.[0] ?? "Frente") === vistaMostrada
    : true;

  /* ── LAS POSICIONES MARCADAS, TODAS A LA VEZ ─────────────────────────────
   *
   * REPORTADO: con dos, tres o cuatro posiciones marcadas, la prenda sólo
   * pintaba la enfocada; las demás eran un punto verde, y las miniaturas de
   * las cuatro vistas eran la foto lisa. Tampoco había dónde decir qué tamaño
   * lleva cada una. Ahora cada posición se dibuja en su vista y a su medida, en
   * la foto grande y en las miniaturas, y tiene su propia fila de tamaño. */
  const marcadas = renglon ? posicionesMarcadas(renglon.elecciones, renglon.sku) : [];
  const enTalla = (p: PosicionPrevia) => posicionEnLaTalla(p, renglon?.talla ?? "", partida.modelo);
  /** La vista desde la que se ve una posición en ESTA prenda (sin la vista
   *  propia, el frente). La misma cuenta que `seVeDesdeAqui`. */
  const vistaDe = (p: PosicionPrevia) =>
    foto ? (foto.vistas.find((v) => v[0] === vistaDeLaPosicion(p))?.[0] ?? "Frente") : "Frente";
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

  /* LA DESCRIPCIÓN SUGERIDA SE GUARDA (Diego, 2026-10-08): en cuanto hay un
   * arte del cliente sin descripción (`undefined`: nadie la ha tocado), se
   * escribe el nombre del cliente en mayúsculas en TODAS sus tallas, aunque no
   * se abra el sub-paso «Logotipo». Borrarla a mano (`""`) no la vuelve a
   * llenar. La tela NO: sigue esperando «Confirmar». */
  const sinDescripcion = partida.renglones
    .flatMap((r) =>
      Object.entries(r.elecciones)
        .filter(([, e]) => e.arteDelCliente && e.modo === "imagen" && e.descripcion === undefined)
        .map(([clave]) => `${r.sku} ${clave}`),
    )
    .join("|");
  useEffect(() => {
    const d = descripcionSugerida(encabezado.cliente);
    if (!d || !sinDescripcion) return;
    for (const k of sinDescripcion.split("|")) {
      const [sku, clave] = k.split(" ");
      if (sku && clave) setEleccion(partida.id, sku, clave, { descripcion: d }, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sinDescripcion, encabezado.cliente]);

  /* «MISMO LOGOTIPO EN TODAS LAS POSICIONES». Encendido, lo que lleva la
   * posición enfocada se copia a las demás marcadas —cada una con su tamaño y
   * su posición—, y se sigue copiando mientras se edite. Si la enfocada todavía
   * está vacía (se acaba de marcar), manda la primera que ya lleve algo: así la
   * nueva se llena en vez de vaciar a las otras. La vista previa y la firma se
   * caen solas en `setEleccion` en cuanto cambia lo que el cliente vio. */
  const [mismoLogo, setMismoLogo] = useState(false);
  /* OTRO LOGOTIPO (2026-10-07): el selector «¿En qué posición va?», la
   * posición ocupada que espera el segundo toque para reemplazarse y el aviso
   * de que «mismo logotipo en todas» se apagó. */
  const [selector, setSelector] = useState<
    null | { modo: "agregar" } | { modo: "mover"; desde: string }
  >(null);
  const [porReemplazar, setPorReemplazar] = useState<string | null>(null);
  /* ACCIONES POR LOGOTIPO (MEJORAS-2026-10-14 §2): «Reemplazar archivo» pide a
   * `Logo` de esa posición que quite su arte (`quitarElArte`); «Eliminar» espera
   * la confirmación que nombra el logotipo, la prenda y la posición. */
  const [reemplazo, setReemplazo] = useState<{ clave: string; n: number } | null>(null);
  const [porQuitar, setPorQuitar] = useState<{
    texto: string;
    nombre: string;
    claves: string[];
  } | null>(null);
  const [avisoMismoLogo, setAvisoMismoLogo] = useState(false);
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
    const p = posicionDeClave(clave, sku);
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
    const p = posicionDeClave(clave, sku);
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
  /* UN SOLO BOTÓN DE AVANZAR (Diego, 2026-10-07). Con el resultado del logo o
   * Hilos a la vista, ellos traen su botón; el «Siguiente» de la barra se
   * esconde para que no haya dos que digan lo mismo. */
  const [logoConBotonPropio, setLogoConBotonPropio] = useState(false);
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
  /* «¿Dónde va?» (2) ya no es un paso que se abre y se cierra: está siempre a
   * la vista. Lo que avanza es lo de la posición enfocada: qué va (3) y su
   * tamaño (4). Los números se conservan porque los usan las pruebas y el
   * estilo (`data-paso-abierto`). */
  /* SUB-PASOS (2026-10-05): contestar el logotipo ya no salta solo al tamaño.
   * El logotipo se queda en pantalla —con su ajuste automático a la vista—
   * hasta que quien atiende toca «Siguiente». Se recuerda por posición. */
  const [alTamano, setAlTamano] = useState<Record<string, boolean>>({});
  const primerPendiente = !el ? 2 : !contestado3 || !alTamano[enfocada] ? 3 : 4;
  /* DOS SECCIONES, NO UNA (pedido de Diego, 2026-10-04): primero «¿Dónde va
   * el bordado?» —las partes y su posición exacta— y, al tocar «Listo», «¿Qué
   * va?» en su propia pantalla. Juntas en una sola columna obligaban a bajar
   * para llegar a la segunda pregunta y se leían como un solo paso. Se entra
   * directo a «¿Qué va?» solo si la prenda ya trae algo bordado (se volvió a
   * editar desde el carrito o el cierre). */
  /* LOGOTIPO PRIMERO (Diego, 2026-10-15): el estudio siempre abre en «¿Qué
   * va?» (4.1 Logotipo). «Dónde va» (4.2) llega después, con los logotipos ya
   * elegidos flotando junto a la prenda. */
  const [seccion, setSeccion] = useState<"donde" | "que">("que");
  /* LA POSICIÓN DE TRABAJO DEL 4.1. `Logo` guarda el arte en una posición;
   * mientras nadie haya dicho dónde va, se usa la primera del ERP como
   * cajón y se marca aquí: en 4.2 el logotipo se ve «sin posición» hasta que
   * quien atiende toca una. No se da por elegida. */
  const [provisional, setProvisional] = useState<string | null>(null);
  /** El logotipo tocado en 4.2 (su huella), para asignarlo a una posición. */
  const [logoSel, setLogoSel] = useState<string | null>(null);
  useEffect(() => {
    if (!renglon || marcadas.length > 0) return;
    setEleccion(partida.id, renglon.sku, enfocada, { ...ELECCION_INICIAL });
    setProvisional(enfocada);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renglon?.sku, marcadas.length]);
  useEffect(() => {
    /* Cada sección empieza arriba: quien toca «Listo» no tiene que buscar la
     * pregunta nueva. El que hace scroll es el momento del armazón. */
    document.querySelector(".armazon__momento")?.scrollTo({ top: 0 });
  }, [seccion]);
  const paso = reteniendo ? 3 : (aMano ?? primerPendiente);
  /* Del logotipo al tamaño. Suelta el resultado del logo (regla ffc6395): lo
   * usan el «Siguiente» de la barra y el «Siguiente» de Hilos, que es el mismo
   * botón en el momento en que está a la vista. */
  /* 2026-10-15: el «Siguiente» del logotipo ya no va al tamaño sino a «Dónde
   * va» (4.2); el tamaño (4.3) se abre desde ahí. Se conserva el nombre. */
  const irAlTamano = () => {
    setReteniendo(false);
    setLogoConBotonPropio(false);
    setAlTamano((m) => ({ ...m, [enfocada]: true }));
    setAMano(null);
    setSeccion("donde");
  };
  const subpaso: SubpasoDelEstudio =
    seccion === "donde" ? "donde" : paso === 3 ? "logotipo" : "tamano";
  /* 5b · LAS POSICIONES LIBRES DE ESTA VISTA, como puntos discretos sobre la
   * prenda en «Tamaño en la prenda» (Diego, 2026-10-14). Sólo las del ERP de
   * esta prenda (`mapa`); tocar una lleva a «Dónde va» para encenderla. */
  const libresEnEstaVista =
    subpaso === "tamano"
      ? mapa.filter(
          (p) => vistaDe(p) === vistaMostrada && !marcadas.some((m) => m.nombre === p.nombre),
        )
      : [];
  /* PRENDA Y PANEL A LA MISMA ALTURA (Diego, 2026-10-07). En «Tamaño en la
   * prenda» la prenda bajaba sola hasta arriba de la columna y el panel del
   * tamaño quedaba ~206 px más abajo, detrás de la tira y los renglones ya
   * contestados. Se mide dónde empieza el panel y la prenda arranca ahí. Sólo
   * en dos columnas (≥768 px); apilado, cada uno va en su renglón. */
  const editorRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const ed = editorRef.current;
    if (!ed) return;
    const medir = () => {
      const panel = ed.querySelector<HTMLElement>('[data-testid="paso-4"]');
      const prenda = ed.querySelector<HTMLElement>(".estudio-prenda-grande");
      const enColumnas = window.matchMedia("(min-width: 768px)").matches;
      if (subpaso !== "tamano" || !panel || !prenda || !enColumnas) {
        ed.style.removeProperty("--tope-prenda");
        return;
      }
      /* Contra donde arranca la prenda SIN su margen (no contra el editor): en la
       * cuadrícula del tamaño (2026-10-14) la prenda empieza en la fila 2, no
       * arriba del todo. */
      const margenActual = parseFloat(getComputedStyle(prenda).marginTop) || 0;
      const tope =
        panel.getBoundingClientRect().top - (prenda.getBoundingClientRect().top - margenActual);
      ed.style.setProperty("--tope-prenda", `${Math.max(0, Math.round(tope))}px`);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(ed);
    const entrevista = ed.querySelector(".estudio-entrevista");
    if (entrevista) ro.observe(entrevista);
    window.addEventListener("resize", medir);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", medir);
    };
  }, [subpaso]);
  useEffect(() => {
    onSubpaso?.(subpaso);
    document.querySelector(".armazon__momento")?.scrollTo({ top: 0 });
  }, [subpaso, onSubpaso]);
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

  /* LA FLECHA RETROCEDE EN LA ENTREVISTA. Estando en el tamaño, atrás abre
   * «qué va»; desde «qué va», vuelve a «¿Dónde va?». Desde ahí ya no hay nada
   * que abrir aquí y manda el bloque de arriba, que lleva al catálogo.
   *
   * Retroceder NO borra: el paso al que se vuelve se abre con su respuesta
   * puesta, y los de abajo siguen contestados. Es moverse por la escalera, no
   * deshacer lo hecho. */
  /* ATRÁS EXACTO (2026-10-15): 4.3 Tamaño → 4.2 Dónde va → 4.1 Logotipo; en
   * 4.1 no hay nivel aquí y manda el de arriba (sale al paso 3). */
  useNivelAtras({
    profundidad: 3,
    puede: () => seccion === "donde" || subpaso === "tamano",
    volver: () => {
      setAMano(null);
      if (seccion === "donde") {
        setAlTamano((m) => ({ ...m, [enfocada]: false }));
        setSeccion("que");
      } else {
        setSeccion("donde");
      }
    },
  });

  const [masPartes, setMasPartes] = useState(false);
  /** La fila con «+posiciones» desplegado (una a la vez). */
  const [desplegada, setDesplegada] = useState<string | null>(null);
  /* QUITAR NO SE CONFIRMA, PERO TAMPOCO SE PIERDE (v39, 6-D). Apagar una
   * posición es un gesto de todos los días y la regla es no confirmarlo; si ya
   * llevaba logotipo o texto, se ofrece «Deshacer» unos segundos en lugar de
   * un diálogo. Cero toques extra y nada se va sin vuelta. */
  const [deshacer, setDeshacer] = useState<{
    nombre: string;
    /** Todas las posiciones que se quitaron juntas (la «Espalda» quita todas
     *  las de atrás de un toque); la primera es la que vuelve al foco. */
    quitadas: { clave: string; e: Eleccion }[];
  } | null>(null);
  useEffect(() => {
    if (!deshacer) return;
    const id = window.setTimeout(() => setDeshacer(null), 6000);
    return () => window.clearTimeout(id);
  }, [deshacer]);

  if (!renglon) return null;

  /* ¿EL ERP TIENE MEDIDAS PARA ESTA TALLA EN ALGUNA PARTE? Si en ninguna,
   * no se declara «sin medida» en todas: lo más probable es que la talla se
   * llame distinto en el ERP o que no haya datos, y apagar la prenda entera
   * sería peor que el aviso de siempre. */
  const clavesDe = (p: PosicionDelMapa) =>
    [p.clave, ...p.especificas.map((x) => x.clave)].filter(Boolean);
  const hayMedidasEnLaTalla =
    delErp.origen != null &&
    Boolean(renglon.talla) &&
    mapa.some((p) => clavesDe(p).some((c) => delErp.medidaDe(c) != null));
  /* SIN MEDIDA EN LA TALLA NO BLOQUEA (Diego, 2026-10-07, «como el NT»):
   * ManualMedidasEditor.cs:2851-2861 solo junta la talla en `tallasNoEnc` (el
   * aviso está comentado) y se salta la validación de medida. Aquí: nota en la
   * fila, la parte se puede encender. */
  const sinMedidaDeParte = (p: PosicionDelMapa) =>
    hayMedidasEnLaTalla && clavesDe(p).every((c) => delErp.medidaDe(c) == null);
  /** La fila «Espalda» cuenta como encendida con cualquier posición de espalda
   *  de la prenda (todas se eligen desde su «+posiciones»). */
  const clavesDeEspalda = espalda?.regiones.flatMap((r) => r.posiciones.map((x) => x.clave)) ?? [];
  const deLaFila = (p: PosicionDelMapa): PosicionDelMapa =>
    p.nombre === "Espalda" && clavesDeEspalda.length > 0
      ? { ...p, claves: [...new Set([...p.claves, ...clavesDeEspalda])] }
      : p;
  /** Por qué una parte APAGADA no se puede encender, o `null`. */
  const bloqueoDeParte = (p: PosicionDelMapa): { chip: string; motivo: string } | null => {
    if (renglon.recorte && posicionEnZonaDeCorte(p.clave))
      return { chip: "se recorta", motivo: AVISO_CORTE_EN_POSICION };
    if (p.clave && yaOcupada(Object.keys(renglon.elecciones), p.clave))
      return { chip: "ya ocupada", motivo: MOTIVO_OCUPADA };
    return null;
  };

  /** Encender una parte: se crea su elección con la posición de siempre (o la
   *  exacta que se eligió en «+posiciones») y queda enfocada. */
  const activar = (p: PosicionDelMapa, clave = p.clave) => {
    /* «TAL LOGOTIPO, EN TAL POSICIÓN» (2026-10-15): con un logotipo tocado en
     * 4.2, la posición nueva lo lleva. Si ese logotipo seguía en la posición
     * de trabajo del 4.1, se muda; si no, se copia (el mismo arte en dos
     * posiciones). */
    const g = logoActivo;
    /* Sin logotipo tocado (p. ej. el 4.1 fue un texto), lo que esté en la
     * posición de trabajo es lo que se muda. */
    if (
      provisional &&
      renglon.elecciones[provisional] &&
      (!g || g.posiciones.some((x) => x.clave === provisional))
    ) {
      const e = renglon.elecciones[provisional]!;
      setEleccion(partida.id, renglon.sku, clave, { ...e });
      if (clave !== provisional) {
        quitarPosicion(partida.id, renglon.sku, provisional);
        moverDecisiones(partida.id, provisional, clave);
        setMapas((m) => ({ ...m, [clave]: m[provisional] ?? null }));
        setFondos((f) => ({ ...f, [clave]: f[provisional] ?? null }));
      }
      setProvisional(null);
      setAlTamano((m) => ({ ...m, [clave]: true }));
      setEnfocada(clave);
      setVistaAMano(null);
      setAMano(null);
      return;
    }
    setEleccion(partida.id, renglon.sku, clave, g ? { ...g.e } : { ...ELECCION_INICIAL });
    if (g) setAlTamano((m) => ({ ...m, [clave]: true }));
    setEnfocada(clave);
    setVistaAMano(null);
    setAMano(null);
  };
  /** Apagar una parte la quita del pedido, con la posición exacta que tuviera.
   *  Si era la enfocada, el foco pasa a la siguiente encendida. */
  /* «ESPALDA» ES UNA SOLA FILA (Diego, 2026-10-07): apagarla quita TODAS sus
   * posiciones de atrás (cuello, alta, baja, inferior…), no solo la primera. */
  const desactivar = (p: PosicionDelMapa) => {
    const quitadas = [...new Set(p.claves)]
      .filter((k) => renglon.elecciones[k])
      .map((k) => ({ clave: k, e: renglon.elecciones[k]! }));
    if (quitadas.length === 0) return;
    for (const q of quitadas) quitarPosicion(partida.id, renglon.sku, q.clave);
    const conArte = quitadas.filter((q) => conContenido(q.e));
    setDeshacer(conArte.length ? { nombre: p.nombre, quitadas: conArte } : null);
    if (quitadas.some((q) => q.clave === enfocada)) {
      const fuera = new Set(quitadas.map((q) => q.clave));
      const resto = marcadas.filter((x) => !fuera.has(x.clave));
      setEnfocada(resto[0]?.clave ?? POSICION_DEFAULT.clave);
    }
    setAMano(null);
  };
  /** Elegir la posición EXACTA de una parte (lo de «+posiciones»). Si la parte
   *  ya estaba encendida, lo que llevaba se muda a la posición nueva: cambiar
   *  de «lado izquierdo» a «lado izquierdo a 1 cm de la plaqueta» no borra el
   *  logotipo. */
  const elegirEspecifica = (p: PosicionDelMapa, clave: string) => {
    const k = claveEncendida(p, renglon.elecciones);
    if (!k) return activar(p, clave);
    /* Tocar una posición exacta de la parte donde está el cajón del 4.1 es
     * elegirla: el logotipo deja de estar «sin posición». */
    if (k === provisional) {
      setProvisional(null);
      setAlTamano((m) => ({ ...m, [clave]: true }));
    }
    if (k === clave) return;
    const e = renglon.elecciones[k]!;
    setEleccion(partida.id, renglon.sku, clave, { ...e });
    quitarPosicion(partida.id, renglon.sku, k);
    moverDecisiones(partida.id, k, clave);
    setMapas((m) => ({ ...m, [clave]: m[k] ?? null }));
    setFondos((f) => ({ ...f, [clave]: f[k] ?? null }));
    setEnfocada(clave);
  };
  const enfocar = (clave: string) => {
    setEnfocada(clave);
    setAMano(null);
  };

  /* ── OTRO LOGOTIPO EN LA MISMA PRENDA (Diego, 2026-10-07) ────────────────
   * Cada posición ya guarda su propio arte completo (`Eleccion`), y todo lo de
   * abajo —digitalización, alta al NT, PDF— agrupa por huella del arte. Un
   * logotipo nuevo es una posición más del catálogo con OTRO arte: no hay
   * biblioteca aparte. Tope: 3 logotipos distintos por prenda. */
  const logotipos = (() => {
    const grupos = new Map<
      string,
      { huella: string; e: Eleccion; posiciones: { clave: string; nombre: string }[] }
    >();
    for (const p of marcadas) {
      const e = renglon.elecciones[p.clave];
      if (!e || e.modo !== "imagen" || !e.logo) continue;
      /* El arte del cliente se distingue por el arte, no por su clave: todos
       * llevan el centinela `ARTE-CLIENTE` (igual que `digitalizacion.ts`). */
      const huella = e.arteDelCliente ? `arte:${e.logoNombre}` : e.logo;
      const g = grupos.get(huella) ?? { huella, e, posiciones: [] };
      g.posiciones.push({ clave: p.clave, nombre: p.nombre });
      grupos.set(huella, g);
    }
    return [...grupos.values()];
  })();
  /** El logotipo listo para asignar en 4.2: el tocado, o el único que hay. */
  const logoActivo =
    logotipos.find((g) => g.huella === logoSel) ?? (logotipos.length === 1 ? logotipos[0]! : null);
  const yaGenerado = Object.values(renglon.elecciones).some((e) => e?.generado);
  /** Las filas de «¿Dónde va?» para el selector: libres primero. */
  const filasDelSelector = mapa
    .map((p) => {
      const k = claveEncendida(deLaFila(p), renglon.elecciones);
      const e = k ? renglon.elecciones[k] : undefined;
      return {
        p,
        k,
        ocupada: Boolean(e && conContenido(e)),
        logoNombre: e?.arteDelCliente ? "Arte del cliente" : (e?.logo ?? ""),
        bloqueo: k ? null : bloqueoDeParte(p),
      };
    })
    .sort((a, b) => Number(a.ocupada) - Number(b.ocupada));
  /** Enfoca una posición y abre su `Logo` («Logotipo» del estudio). */
  const abrirLogotipoEn = (clave: string) => {
    setReteniendo(false);
    setEnfocada(clave);
    setSeccion("que");
    setAMano(null);
    setAlTamano((m) => ({ ...m, [clave]: false }));
  };
  /** «Cambiar tamaño»: enfoca la posición y abre «Tamaño en la prenda». */
  const abrirTamanoEn = (clave: string) => {
    setReteniendo(false);
    setEnfocada(clave);
    setSeccion("que");
    setAMano(null);
    setAlTamano((m) => ({ ...m, [clave]: true }));
  };
  /** «Reemplazar archivo»: abre su `Logo` y le pide quitar el arte actual. */
  const reemplazarArchivoEn = (clave: string) => {
    abrirLogotipoEn(clave);
    setReemplazo((r) => ({ clave, n: (r?.n ?? 0) + 1 }));
  };
  /** «Cambiar posición»: el selector vive en «Logotipos de este pedido». */
  const moverLogotipoDesde = (clave: string) => {
    abrirLogotipoEn(clave);
    setPorReemplazar(null);
    setSelector({ modo: "mover", desde: clave });
  };
  /** «Eliminar»: primero se pregunta, nombrando qué logo y dónde. */
  const pedirQuitarLogotipo = (g: (typeof logotipos)[number]) =>
    setPorQuitar({
      texto: textoParaQuitarLogotipo({
        logo: nombreDelLogotipo(g.e),
        posiciones: g.posiciones.map((x) => x.nombre),
        prenda: partida.descripcion,
        talla: renglon.talla,
        generado: g.posiciones.some((x) => renglon.elecciones[x.clave]?.generado),
      }),
      nombre: g.posiciones.map((x) => x.nombre).join(", "),
      claves: g.posiciones.map((x) => x.clave),
    });
  /** Quita el logotipo confirmado; «Deshacer» lo devuelve, como al apagar. */
  const quitarLogotipoConfirmado = () => {
    if (!porQuitar) return;
    const quitadas = porQuitar.claves
      .filter((k) => renglon.elecciones[k])
      .map((k) => ({ clave: k, e: renglon.elecciones[k]! }));
    for (const q of quitadas) quitarPosicion(partida.id, renglon.sku, q.clave);
    setDeshacer(quitadas.length ? { nombre: porQuitar.nombre, quitadas } : null);
    if (quitadas.some((q) => q.clave === enfocada)) {
      const fuera = new Set(quitadas.map((q) => q.clave));
      const resto = marcadas.filter((x) => !fuera.has(x.clave));
      setEnfocada(resto[0]?.clave ?? POSICION_DEFAULT.clave);
    }
    setAMano(null);
    setPorQuitar(null);
  };
  /** Las acciones de un logotipo, iguales en la lista y en el panel del tamaño
   *  (en el panel, «Cambiar tamaño» son los botones de arriba). */
  const accionesDelLogotipo = (g: (typeof logotipos)[number], donde: "lista" | "tamano") => {
    const clave = g.posiciones[0]!.clave;
    const enEste = g.posiciones.some((x) => x.clave === enfocada);
    const editando = donde === "lista" && enEste && paso === 3;
    const boton =
      "touch press inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-[13px] font-bold text-foreground disabled:opacity-50";
    return (
      <div className="flex flex-wrap gap-1.5" data-testid={`acciones-del-logotipo-${donde}`}>
        <button
          type="button"
          data-testid="editar-logotipo"
          disabled={editando}
          onClick={() => abrirLogotipoEn(enEste ? enfocada : clave)}
          className={boton}
        >
          <PenLine className="size-4" aria-hidden />
          {editando ? "Editando" : "Editar"}
        </button>
        <button
          type="button"
          data-testid="reemplazar-archivo-logotipo"
          disabled={!g.e.arteDelCliente}
          title={g.e.arteDelCliente ? undefined : "Es un logotipo del catálogo: no hay archivo"}
          onClick={() => reemplazarArchivoEn(enEste ? enfocada : clave)}
          className={boton}
        >
          Reemplazar archivo
        </button>
        <button
          type="button"
          data-testid="cambiar-posicion-logotipo"
          onClick={() => moverLogotipoDesde(enEste ? enfocada : clave)}
          className={boton}
        >
          Cambiar posición
        </button>
        {donde === "lista" && (
          <button
            type="button"
            data-testid="cambiar-tamano-logotipo"
            onClick={() => abrirTamanoEn(enEste ? enfocada : clave)}
            className={boton}
          >
            Cambiar tamaño
          </button>
        )}
        <button
          type="button"
          data-testid="eliminar-logotipo"
          onClick={() => pedirQuitarLogotipo(g)}
          className={`${boton} text-destructive`}
        >
          Eliminar
        </button>
      </div>
    );
  };
  const cerrarSelector = () => {
    setSelector(null);
    setPorReemplazar(null);
  };
  const elegirEnSelector = (fila: (typeof filasDelSelector)[number]) => {
    if (!selector) return;
    if (selector.modo === "agregar") {
      /* Una celda = un logotipo: una posición ocupada se reemplaza, con un
       * segundo toque que lo confirma. */
      if (fila.ocupada && porReemplazar !== fila.p.clave) {
        setPorReemplazar(fila.p.clave);
        return;
      }
      /* Con «mismo logotipo en todas» encendido, el logo nuevo se
       * sobrescribiría con el de las demás: se apaga y se avisa. */
      if (mismoLogo) {
        setMismoLogo(false);
        setAvisoMismoLogo(true);
      }
      if (fila.k && fila.ocupada) quitarPosicion(partida.id, renglon.sku, fila.k);
      const clave = fila.k ?? fila.p.clave;
      if (!fila.k || fila.ocupada) activar(fila.p, clave);
      abrirLogotipoEn(clave);
    } else {
      /* Mover: lo mismo que `onMoverLugar` del ajuste, sólo a una posición libre. */
      const desde = selector.desde;
      const e = renglon.elecciones[desde];
      const hacia = fila.p.clave;
      if (!e || fila.k || hacia === desde) return;
      setEleccion(partida.id, renglon.sku, hacia, { ...e });
      quitarPosicion(partida.id, renglon.sku, desde);
      moverDecisiones(partida.id, desde, hacia);
      setMapas((m) => ({ ...m, [hacia]: m[desde] ?? null }));
      setFondos((f) => ({ ...f, [hacia]: f[desde] ?? null }));
      setEnfocada(hacia);
    }
    cerrarSelector();
  };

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

  /* ¿Se acerca la cámara? Solo con una parte de cuello ENCENDIDA y enfocada,
   * y en la vista de frente, que es donde están sus coordenadas. */
  const acercar = Boolean(el) && pos.acercar && vistaMostrada === pos.vista;
  /** Lleva el punto (x, y)% hacia el centro de la foto y acerca, sin dejar
   *  ver el borde de la foto: el desplazamiento se topa en los bordes. */
  const lenteHacia = (x: number, y: number) => {
    const tope = (v: number) => Math.min(0, Math.max(100 - LENTE * 100, v));
    return `translate(${tope(50 - LENTE * x)}%, ${tope(45 - LENTE * y)}%) scale(${LENTE})`;
  };
  /* Con los dos lados del cuello encendidos la lente se centra ENTRE ellos:
   * centrada en uno, el otro quedaba fuera de la foto. */
  const conLente = enEstaVista.filter((p) => p.acercar);
  const centroX =
    conLente.length > 1 ? conLente.reduce((a, p) => a + p.xPct, 0) / conLente.length : pos.xPct;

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
      ref={editorRef}
      className="estudio-editor mt-2"
      data-paso-abierto={seccion === "donde" ? 2 : paso}
      data-seccion={seccion}
      data-subpaso={subpaso}
      data-con-prenda="si"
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
          <TiraDeSubpasos actual={subpaso} />
          {/* EL RECUADRO «ESTE BORDADO VA EN LAS N TALLAS» SE FUE (Diego,
           * 2026-10-15). El bordado sigue yendo en todas las tallas de la
           * partida (`setEleccion`). La talla sí importa para la medida (tope
           * de la posición por talla, `topeDeLaPosicion`), así que en 4.3
           * queda un selector discreto para ver otra talla; no es un recuadro
           * ni dice nada de cuántas tallas lleva el bordado. */}
          {subpaso === "tamano" && renglones.length > 1 && (
            <div
              className="mb-3 flex flex-wrap items-center gap-1.5"
              role="radiogroup"
              aria-label="Talla que se ve"
              data-testid="talla-que-se-ve"
            >
              <span className="text-[12px] text-muted-foreground">Ver en talla</span>
              {renglones.map((r) => {
                const act = r.sku === renglon.sku;
                return (
                  <button
                    key={r.sku}
                    type="button"
                    role="radio"
                    aria-checked={act}
                    onClick={() => {
                      setSku(r.sku);
                      setAMano(null);
                    }}
                    className={`press min-h-11 min-w-11 rounded-lg border px-2.5 text-[14px] font-bold tabular-nums ${
                      act ? "border-primary bg-brand-50 text-primary" : "border-border bg-card"
                    }`}
                  >
                    {r.talla}
                  </button>
                );
              })}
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

          {/* ═══ ¿DÓNDE VA EL BORDADO? · SIEMPRE ABIERTO (v39, 6-E) ═══════════
           *
           * Era un paso del acordeón: se encogía en cuanto había una posición y
           * para marcar otra había que tocar «cambiar». Y era una rejilla de
           * botones donde «puesta», «enfocada» y «vacía» se distinguían por un
           * tono de borde; desde el mostrador no se sabía qué estaba encendido.
           *
           * Ahora es una lista de interruptores: verde y a la derecha es que esa
           * parte lleva bordado, gris y a la izquierda que no. Toda la fila se
           * toca. Las filas tienen siempre el mismo alto —el renglón de abajo
           * dice la medida o lo que lleva, nunca aparece ni desaparece—, así que
           * encender una no mueve a las demás. */}
          {seccion === "donde" && (
            <section
              className="estudio-posiciones"
              data-testid="paso-2"
              data-estado="abierto"
              aria-labelledby="titulo-posiciones"
            >
              <h3 id="titulo-posiciones" className="estudio-pregunta__texto">
                ¿Dónde va el bordado?
                <OrigenDelErp origen={delErp.origen} />
              </h3>
              {/* LOS LOGOTIPOS ELEGIDOS, A LA MANO (Diego, 2026-10-15): se toca
               * uno y luego la posición: «tal logotipo, en tal posición». Con
               * uno solo, va tocado de entrada (no es uno de los 6 toques). */}
              {logotipos.length > 0 && (
                <div
                  className="sticky top-0 z-10 mt-2 flex flex-wrap gap-2 rounded-2xl border border-border bg-card p-2 shadow-[var(--shadow-soft)]"
                  role="radiogroup"
                  aria-label="Logotipos para asignar"
                  data-testid="logotipos-para-asignar"
                >
                  {logotipos.map((g) => {
                    const sel = logoActivo?.huella === g.huella;
                    const sinPos =
                      provisional !== null && g.posiciones.some((x) => x.clave === provisional);
                    return (
                      <button
                        key={g.huella}
                        type="button"
                        role="radio"
                        aria-checked={sel}
                        onClick={() => setLogoSel(g.huella)}
                        data-testid="logotipo-para-asignar"
                        className={`press flex min-h-14 items-center gap-2 rounded-xl border-2 px-2.5 py-1.5 text-left ${
                          sel ? "border-primary bg-brand-50" : "border-border bg-card"
                        }`}
                      >
                        {/* La miniatura es el arte real (el mismo origen que
                         * «Logotipos de este pedido»); sin imagen, sólo el nombre. */}
                        {(() => {
                          const src = g.e.arteDelCliente
                            ? g.e.logoNombre.startsWith("data:")
                              ? g.e.logoNombre
                              : ""
                            : urlArteLogo(g.e.logo);
                          return src ? (
                            <img
                              src={src}
                              alt=""
                              data-testid="miniatura-logotipo-para-asignar"
                              className="size-11 shrink-0 rounded-lg border border-border bg-white object-contain p-0.5"
                            />
                          ) : null;
                        })()}
                        <span className="min-w-0 text-[13px] leading-tight">
                          <span className="block font-semibold text-foreground">
                            {g.e.arteDelCliente ? "Arte del cliente" : g.e.logoNombre || g.e.logo}
                          </span>
                          <span className="block text-muted-foreground tabular-nums">
                            {sinPos
                              ? "Sin posición: toca dónde va"
                              : g.posiciones.map((x) => x.nombre).join(" · ")}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {/* ── ESTA PRENDA NO TIENE POSICIONES PROPIAS ─────────────────────
               * Va pegado a las partes: es justo al elegir dónde va el bordado
               * cuando importa saber que el máximo no sale de esta prenda. */}
              {cobertura.medidaSinVerificar && (
                <p
                  role="alert"
                  data-testid="prenda-sin-posiciones"
                  className="mt-2.5 flex items-start gap-2 rounded-xl border border-dashed border-[var(--tela-aviso)] bg-warning/10 px-3 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{cobertura.aviso}</span>
                </p>
              )}
              {!cobertura.medidaSinVerificar && mapa.length === 0 && (
                <p
                  role="alert"
                  data-testid="prenda-sin-posiciones"
                  className="mt-2.5 flex items-start gap-2 rounded-xl border border-dashed border-[var(--tela-aviso)] bg-warning/10 px-3 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    {AVISO_SIN_POSICIONES}
                    {tecnicaGuia ? ` No hay ninguna para ${tecnicaGuia.toLowerCase()}.` : ""}
                  </span>
                </p>
              )}
              <ul className="estudio-interruptores">
                {mapa
                  .filter(
                    (p) =>
                      masPartes ||
                      FILAS_PRINCIPALES.includes(p.nombre) ||
                      claveEncendida(deLaFila(p), renglon.elecciones),
                  )
                  .map((p0) => {
                    const p = deLaFila(p0);
                    const k = claveEncendida(p, renglon.elecciones);
                    const on = Boolean(k);
                    const foco = on && k === enfocada;
                    /* «TEXTO» (Diego, 2026-10-08; UscImagenPrendaPosicion.cs:297-310):
                     * a un logotipo el ERP no le ofrece las posiciones cuya
                     * descripción dice TEXTO; a un texto, sólo ésas. Y la región
                     * sin ninguna no se ofrece (`:355`). Igual con el ERP vivo
                     * que con la copia: se filtra lo que la fila ya trae. */
                    const modoDeLaFila = k ? renglon.elecciones[k]?.modo : undefined;
                    /* POR MEDIDA (Diego, 2026-10-08; UscImagenPrendaPosicion.cs:312-321 →
                     * ManualMedidasEditor.cs:2797-2869): con el logo ya medido en cm,
                     * no se ofrece la posición donde no cabe en alguna talla de la
                     * partida; sin medida en la talla, sí (`medida-de-la-posicion.ts`).
                     * La ya elegida se queda en la lista y se avisa abajo: no se cambia
                     * en silencio. */
                    const eDeLaFila = k ? renglon.elecciones[k] : undefined;
                    const logoDeLaFila = logoMedido(
                      eDeLaFila?.arte?.anchoCm,
                      eDeLaFila?.arte?.altoCm,
                    );
                    const tallasDeLaPartida = renglones.map((r) => r.talla);
                    const cabeAqui = (x: { clave: string }) =>
                      x.clave === k ||
                      queCaben([x], logoDeLaFila, tallasDeLaPartida, delErp.medidaEnTalla).length >
                        0;
                    const noCabe =
                      k && logoDeLaFila
                        ? cabeEnLaPosicion(logoDeLaFila, tallasDeLaPartida, (t) =>
                            delErp.medidaEnTalla(k, t),
                          )
                        : null;
                    const especificas = delTipoDeBordado(p.especificas, modoDeLaFila).filter(
                      cabeAqui,
                    );
                    /* «+posiciones» de la ESPALDA: todas sus regiones del ERP. */
                    const regionesDeEspalda =
                      p.nombre === "Espalda" && espalda
                        ? espalda.regiones
                            .map((r) => ({
                              ...r,
                              posiciones: delTipoDeBordado(r.posiciones, modoDeLaFila).filter(
                                cabeAqui,
                              ),
                            }))
                            .filter((r) => r.posiciones.length > 0)
                        : [];
                    const grupos = regionesDeEspalda.length > 0 ? regionesDeEspalda : null;
                    /* «+posiciones» POR REGIÓN también fuera de la espalda (Diego,
                     * 2026-10-13): el pecho trae arriba de la bolsa, bolsa, bajo la
                     * bolsa e inferior de su lado; la manga, su puño
                     * (`FAMILIA_DE` en mapa-de-posiciones.ts). */
                    const gruposDeFila =
                      !grupos && p.grupos
                        ? p.grupos
                            .map((g) => ({
                              ...g,
                              especificas: delTipoDeBordado(g.especificas, modoDeLaFila).filter(
                                cabeAqui,
                              ),
                            }))
                            .filter((g) => g.especificas.length > 0)
                        : [];
                    const exacta = k
                      ? (p.especificas.find((x) => x.clave === k) ??
                        espalda?.regiones.flatMap((r) => r.posiciones).find((x) => x.clave === k))
                      : undefined;
                    const sinMedida = sinMedidaDeParte(p);
                    const abierta = desplegada === p.nombre;
                    const id = `posiciones-${p.nombre.replace(/\s+/g, "-")}`;
                    /* LA MANGA DE ESTA TALLA SE RECORTA y esta parte cae en lo que
                     * se corta (`manga-del-renglon.ts`). Se avisa, no se mueve. */
                    const corte = Boolean(renglon.recorte) && posicionEnZonaDeCorte(k ?? p.clave);
                    /* RESTRICCIONES DEL ERP EN LA FILA (auditoría UX #5): una parte
                     * apagada que no se puede pedir no se deja encender para avisar
                     * hasta el cierre. Chip corto en la fila, motivo en el tooltip.
                     * Una parte YA encendida nunca se bloquea: se tiene que poder
                     * apagar. */
                    const bloqueo = on ? null : bloqueoDeParte(p);
                    return (
                      <li
                        key={p.nombre}
                        className="estudio-interruptor"
                        data-encendida={on ? "si" : undefined}
                        data-enfocada={foco ? "si" : undefined}
                        data-desplegada={abierta ? "si" : undefined}
                        data-bloqueada={bloqueo ? "si" : undefined}
                        title={bloqueo?.motivo}
                      >
                        <button
                          type="button"
                          role="switch"
                          aria-checked={on}
                          onClick={() =>
                            on
                              ? k === provisional
                                ? setProvisional(null)
                                : desactivar(p)
                              : activar(p)
                          }
                          disabled={Boolean(bloqueo)}
                          /* El gancho de prueba lleva el NOMBRE de mostrador, no la
                           * clave del catálogo. */
                          data-testid={`parte-${p.nombre.replace(/\s+/g, "-")}`}
                          data-puesta={on ? "si" : undefined}
                          className="estudio-interruptor__fila disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <span className="estudio-interruptor__texto">
                            <span className="estudio-interruptor__nombre">
                              {p.nombre}
                              {k && <PuntoDeCargo cargo={cargoDe(k)} />}
                            </span>
                            <span className="estudio-interruptor__nota">
                              {/* La posición exacta elegida, si se eligió una; si
                               * no, la medida y cuántas tiene la parte. */}
                              {exacta ? exacta.descripcion : p.nota || "\u00a0"}
                              {p.soloImpreso && (
                                <span className="text-warning-foreground"> · solo impreso</span>
                              )}
                              {sinMedida && (
                                <span
                                  data-testid="parte-sin-medida"
                                  className="text-warning-foreground"
                                  title={`El ERP no tiene la medida de ${p.nombre.toLowerCase()} para la talla ${renglon.talla}; el NT la deja pedir igual.`}
                                >
                                  {" "}
                                  · sin medida
                                </span>
                              )}
                              {noCabe && !noCabe.cabe && (
                                <span
                                  role="status"
                                  data-testid="posicion-no-cabe"
                                  className="block font-semibold text-warning-foreground"
                                >
                                  {avisoNoCabe(p.nombre, noCabe)}
                                </span>
                              )}
                              {p.nombre === "Espalda" &&
                                espalda &&
                                espalda.regiones.length === 0 && (
                                  <span data-testid="espalda-sin-region-del-erp">
                                    {" "}
                                    · el ERP no marca espalda para esta prenda
                                  </span>
                                )}
                              {corte && !bloqueo && (
                                <span
                                  data-testid="posicion-en-corte-de-manga"
                                  className="text-warning-foreground"
                                >
                                  {" "}
                                  · se recorta
                                </span>
                              )}
                              {bloqueo && (
                                <span
                                  data-testid="restriccion-de-parte"
                                  data-restriccion={bloqueo.chip}
                                  className="font-semibold text-warning-foreground"
                                >
                                  {" "}
                                  · {bloqueo.chip}
                                  <span className="sr-only">: {bloqueo.motivo}</span>
                                </span>
                              )}
                            </span>
                          </span>
                          <span className="estudio-switch" aria-hidden>
                            <span className="estudio-switch__perilla" />
                          </span>
                        </button>
                        {/* «+POSICIONES» · las posiciones exactas de esta parte
                         * según el ERP (`pvuPosicionPrenda` de su región), las
                         * todas, como el clic derecho del ERP. El hueco existe siempre (sin salto). */}
                        <span className="estudio-interruptor__accion"></span>
                        {/* TOP-5 + «MÁS POSICIONES…» (Diego, 2026-10-15): cada parte
                         * enseña sus 5 posiciones exactas más usadas del ERP
                         * (num_usos) y un 6.º botón despliega el resto. Ya
                         * filtradas por TEXTO y por medida (arriba). */}
                        {(() => {
                          const todas = grupos
                            ? grupos.flatMap((r) => r.posiciones)
                            : gruposDeFila.length > 1
                              ? gruposDeFila.flatMap((g) => g.especificas)
                              : especificas;
                          if (todas.length === 0 || bloqueo) return null;
                          const top = [...todas]
                            .sort(
                              (x, y) =>
                                ((y as { usos?: number }).usos ?? 0) -
                                ((x as { usos?: number }).usos ?? 0),
                            )
                            .slice(0, 5);
                          return (
                            <div
                              id={`${id}-top`}
                              className="estudio-especificas"
                              role="group"
                              aria-label={`Posiciones de ${p.nombre}`}
                              data-testid={`top-posiciones-${p.nombre.replace(/\s+/g, "-")}`}
                            >
                              {!abierta &&
                                top.map((x) => {
                                  const ocupada =
                                    x.clave !== k &&
                                    yaOcupada(Object.keys(renglon.elecciones), x.clave);
                                  return (
                                    <button
                                      key={x.clave}
                                      type="button"
                                      aria-pressed={k === x.clave}
                                      onClick={() => elegirEspecifica(p, x.clave)}
                                      disabled={ocupada}
                                      title={ocupada ? MOTIVO_OCUPADA : undefined}
                                      data-testid="posicion-top"
                                      data-clave={x.clave}
                                      className="press estudio-especifica disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                      <span className="estudio-especifica__punto" aria-hidden />
                                      <span className="estudio-especifica__texto min-w-0 flex-1">
                                        {x.descripcion}
                                      </span>
                                    </button>
                                  );
                                })}
                              {todas.length > 5 && (
                                <button
                                  type="button"
                                  onClick={() => setDesplegada(abierta ? null : p.nombre)}
                                  aria-expanded={abierta}
                                  aria-controls={id}
                                  data-testid={`mas-posiciones-${p.nombre.replace(/\s+/g, "-")}`}
                                  className="press estudio-especifica"
                                >
                                  <span className="estudio-especifica__texto">
                                    {abierta
                                      ? "Ver sólo las 5 más usadas"
                                      : `Más posiciones… (${todas.length - 5})`}
                                  </span>
                                </button>
                              )}
                            </div>
                          );
                        })()}
                        {abierta && grupos && (
                          <div
                            id={id}
                            role="radiogroup"
                            aria-label={`Posición exacta de ${p.nombre}`}
                            className="estudio-especificas"
                            data-testid="espalda-por-region"
                          >
                            {grupos.map((r) => (
                              <div key={r.idRegion} role="group" aria-label={r.nombre}>
                                <p
                                  className="estudio-especifica__marca"
                                  data-testid="region-de-espalda"
                                  data-region={r.nombreErp}
                                >
                                  {r.nombre}
                                </p>
                                {r.posiciones.map((x) => {
                                  const ocupada =
                                    x.clave !== k &&
                                    yaOcupada(Object.keys(renglon.elecciones), x.clave);
                                  return (
                                    <button
                                      key={x.clave}
                                      type="button"
                                      role="radio"
                                      aria-checked={k === x.clave}
                                      onClick={() => elegirEspecifica(p, x.clave)}
                                      disabled={ocupada}
                                      title={
                                        ocupada ? MOTIVO_OCUPADA : x.especificacion || undefined
                                      }
                                      data-testid="posicion-especifica"
                                      data-clave={x.clave}
                                      data-ocupada={ocupada ? "si" : undefined}
                                      data-sin-medida={x.nota ? "si" : undefined}
                                      className="press estudio-especifica disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                      <span className="estudio-especifica__punto" aria-hidden />
                                      <span className="min-w-0 flex-1">
                                        <span className="estudio-especifica__texto">
                                          {x.descripcion}
                                        </span>
                                        <span
                                          className={`estudio-especifica__marca${ocupada || x.nota ? " text-warning-foreground" : ""}`}
                                        >
                                          {ocupada
                                            ? "ya ocupada"
                                            : x.nota
                                              ? x.nota
                                              : x.maxCm != null
                                                ? `hasta ${x.maxCm} cm`
                                                : `tallas ${x.rango}`}
                                        </span>
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            ))}
                          </div>
                        )}
                        {abierta && !grupos && (
                          <div
                            id={id}
                            role="radiogroup"
                            aria-label={`Posición exacta de ${p.nombre}`}
                            className="estudio-especificas"
                          >
                            {/* TODAS, como el menú del clic derecho del ERP sobre
                             * el punto de la región (Diego, 2026-10-08;
                             * `UscImagenPrendaPosicion.cs:355-370`): sin el tope
                             * de 5, la más usada primero. */}
                            {(gruposDeFila.length > 1
                              ? gruposDeFila
                              : [{ nombre: "", especificas }]
                            ).map((g) => (
                              <Fragment key={g.nombre || "todas"}>
                                {g.nombre && (
                                  <p
                                    className="estudio-especifica__marca"
                                    data-testid="region-de-la-fila"
                                    data-region={g.nombre}
                                  >
                                    {g.nombre}
                                  </p>
                                )}
                                {g.especificas.map((x, i) => {
                                  /* Una posición no se repite en la misma prenda
                                   * (PedidoItem.cs:1019-1031): la que ya ocupa otra
                                   * parte se ve, atenuada y con su motivo. */
                                  const ocupada =
                                    x.clave !== k &&
                                    yaOcupada(Object.keys(renglon.elecciones), x.clave);
                                  return (
                                    <button
                                      key={x.clave}
                                      type="button"
                                      role="radio"
                                      aria-checked={k === x.clave}
                                      onClick={() => elegirEspecifica(p, x.clave)}
                                      disabled={ocupada}
                                      title={ocupada ? MOTIVO_OCUPADA : undefined}
                                      data-testid="posicion-especifica"
                                      data-clave={x.clave}
                                      data-ocupada={ocupada ? "si" : undefined}
                                      className="press estudio-especifica disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                      <span className="estudio-especifica__punto" aria-hidden />
                                      <span className="min-w-0 flex-1">
                                        <span className="estudio-especifica__texto">
                                          {x.descripcion}
                                        </span>
                                        {ocupada ? (
                                          <span className="estudio-especifica__marca text-warning-foreground">
                                            ya ocupada
                                          </span>
                                        ) : (
                                          i === 0 &&
                                          x.usos != null && (
                                            <span className="estudio-especifica__marca">
                                              La más usada
                                            </span>
                                          )
                                        )}
                                      </span>
                                    </button>
                                  );
                                })}
                              </Fragment>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
              </ul>
              {/* REGIONES DEL ERP QUE LA FOTO NO SABE DIBUJAR: se dicen en una
               * línea gris en vez de callarlas (restricciones-posiciones.ts). */}
              {delErp.sinVista && (
                <p
                  className="mt-1.5 text-[11px] leading-snug text-muted-foreground"
                  data-testid="regiones-sin-vista"
                >
                  {delErp.sinVista}
                </p>
              )}
              {/* LAS PARTES DE TODOS LOS DÍAS, A LA VISTA; LAS DEMÁS, A UN TOQUE.
               * Con las catorce abiertas la lista empujaba «¿qué va?» fuera de la
               * pantalla. Una parte poco usada que ya está encendida se queda a
               * la vista aunque esto esté plegado. */}
              {mapa.some((p) => !FILAS_PRINCIPALES.includes(p.nombre)) && (
                <button
                  type="button"
                  onClick={() => setMasPartes((v) => !v)}
                  aria-expanded={masPartes}
                  data-testid="mas-partes"
                  className="estudio-mas__abrir mt-2.5"
                >
                  {masPartes
                    ? "Ver solo las partes de siempre"
                    : `Más partes de esta prenda (${mapa.filter((p) => !FILAS_PRINCIPALES.includes(p.nombre)).length})`}
                </button>
              )}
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
              {/* LISTO: a la segunda sección, en la primera parte que todavía no
               * lleva nada. */}
              <div className="mt-4">
                <button
                  type="button"
                  disabled={marcadas.length === 0 || provisional !== null}
                  onClick={() => {
                    /* 4.2 → 4.3 Tamaño, en la posición enfocada. */
                    const prim = marcadas.find((x) => x.clave === enfocada) ?? marcadas[0];
                    if (prim) {
                      setEnfocada(prim.clave);
                      setAlTamano((m) => ({ ...m, [prim.clave]: true }));
                    }
                    setAMano(null);
                    setDesplegada(null);
                    setSeccion("que");
                  }}
                  data-testid="continuar-posiciones"
                  className="tela-boton-hilo"
                >
                  {marcadas.length === 0
                    ? "Enciende al menos una parte"
                    : provisional !== null
                      ? "Toca dónde va el logotipo"
                      : "Siguiente: tamaño"}
                </button>
              </div>
            </section>
          )}

          {/* ═══ ¿QUÉ VA? · SU PROPIA SECCIÓN ════════════════════════════════
           * Arriba, las partes encendidas como pestañas —se toca una para
           * trabajarla— y «Posiciones» para volver a la sección anterior. */}
          {seccion === "que" && (
            <nav
              className="estudio-que__posiciones"
              aria-label="Posiciones del bordado"
              data-testid="tira-de-posiciones"
            >
              <button
                type="button"
                onClick={() => {
                  setAMano(null);
                  setSeccion("donde");
                }}
                data-testid="volver-posiciones"
                className="press estudio-que__volver"
              >
                <ArrowLeft className="size-4" aria-hidden />
                Posiciones
              </button>
              {marcadas.map((x) => {
                const e = renglon.elecciones[x.clave]!;
                return (
                  <button
                    key={x.clave}
                    type="button"
                    onClick={() => enfocar(x.clave)}
                    aria-pressed={x.clave === enfocada}
                    aria-label={`Editar ${x.nombre}`}
                    data-listo={conContenido(e) ? "si" : undefined}
                    className="press estudio-que__chip"
                  >
                    <span className="estudio-que__nombre">
                      {x.nombre}
                      <PuntoDeCargo cargo={cargoDe(x.clave)} />
                    </span>
                    <span className="estudio-que__estado">{queLlevaDe(e)}</span>
                    {/* LA CLAVE DEL LOGOTIPO EN LA PESTAÑA (v40, 6-D). */}
                    {e.modo === "imagen" && (e.logo || e.arteDelCliente) && (
                      <ClaveDeLogo
                        clave={e.arteDelCliente ? null : e.logo}
                        arteDelCliente={e.arteDelCliente}
                        className="estudio-que__clave"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          {porQuitar && (
            <SobreLaPantalla>
              <div
                role="alertdialog"
                aria-label="Quitar logotipo"
                className="estudio-deshacer"
                data-testid="confirmar-quitar-logotipo"
              >
                <span>{porQuitar.texto}</span>
                <button
                  type="button"
                  onClick={quitarLogotipoConfirmado}
                  data-testid="si-quitar-logotipo"
                  className="estudio-deshacer__boton"
                >
                  Sí, quitar
                </button>
                <button
                  type="button"
                  onClick={() => setPorQuitar(null)}
                  data-testid="no-quitar-logotipo"
                  className="estudio-deshacer__boton"
                >
                  No
                </button>
              </div>
            </SobreLaPantalla>
          )}
          {deshacer && (
            <SobreLaPantalla>
              <div role="status" className="estudio-deshacer" data-testid="deshacer-posicion">
                <span>
                  Se quitó el bordado de <b>{deshacer.nombre.toLowerCase()}</b>.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    for (const q of deshacer.quitadas)
                      setEleccion(partida.id, renglon.sku, q.clave, q.e);
                    enfocar(deshacer.quitadas[0]!.clave);
                    setDeshacer(null);
                  }}
                  className="estudio-deshacer__boton"
                >
                  Deshacer
                </button>
              </div>
            </SobreLaPantalla>
          )}

          {seccion === "que" && el && (
            <>
              {/* RESUMEN: la ayuda ya no repite las dos opciones de abajo
               * ("Un logotipo del catálogo, el arte del cliente, o un texto
               * bordado" vs. los botones "Un logotipo"/"Un texto"); solo
               * agrega lo que los botones no dicen —que "Un logotipo" cubre
               * tanto el catálogo como el arte que trae el cliente—. El aviso
               * de que el estudio limpia el arte del cliente se quita: es una
               * ayuda que se lee una vez en la vida y el propio botón AJUSTAR
               * LOGOTIPO, cuando aplica, ya lleva ahí a esa pantalla. */}
              {/* EN «TAMAÑO EN LA PRENDA» EL LOGOTIPO QUEDA COMO RENGLÓN CONTESTADO
               * (con hilos, digitalización y fondo en `estado-logo`): el sub-paso
               * no debe esconder en qué va el arte. Tocarlo regresa a «Logotipo». */}
              {(paso === 3 || contestado3) && (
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
                  {/* LOS LOGOTIPOS DEL CLIENTE EN EL ERP, PRIMERO. Ninguno se
                   * elige solo: tocar uno ES el tap «elegir logo/texto». Su
                   * estatus es un dato, no un candado (el grid del NT solo excluye
                   * los cancelados: restricciones-logotipo.ts). */}
                  {el.modo === "imagen" && !el.logo && logosOrdenados.length > 0 && (
                    <div className="mt-3" data-testid="logos-del-cliente-erp">
                      <p className="mb-1.5 text-[13px] font-semibold text-muted-foreground">
                        Logotipos del cliente
                      </p>
                      <ul className="grid gap-1.5">
                        {logosOrdenados.map((l) => {
                          const dato = avisoDeLogoExistente(l);
                          return (
                            <li key={l.clave}>
                              <button
                                type="button"
                                onClick={() =>
                                  setEleccion(partida.id, renglon.sku, enfocada, {
                                    logo: l.clave.trim(),
                                    logoNombre: l.descripcion.trim(),
                                    arteDelCliente: false,
                                  })
                                }
                                data-testid="logo-del-cliente-erp"
                                data-clave={l.clave.trim()}
                                className="press flex w-full min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-left"
                              >
                                <span className="font-mono text-[11px] font-bold tabular-nums text-primary">
                                  {l.clave.trim()}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
                                  {l.descripcion.trim()}
                                </span>
                                <span className="text-[11px] text-muted-foreground">
                                  {l.descripcionTamano.trim()}
                                </span>
                                {dato && (
                                  <span className="text-[11px] font-semibold text-warning-foreground">
                                    {dato}
                                  </span>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                  <div className="mt-3">
                    {el.modo === "imagen" ? (
                      <Logo
                        /* Un `Logo` por posición: con varios logotipos en la
                         * prenda, su estado interno (camino automático, mapa
                         * leído) no se cruza de uno a otro. */
                        key={`${renglon.sku}:${enfocada}`}
                        pedirReemplazo={reemplazo?.clave === enfocada ? reemplazo.n : 0}
                        onReemplazoAtendido={() => setReemplazo(null)}
                        el={el}
                        sku={renglon.sku}
                        talla={renglon.talla}
                        cliente={encabezado.cliente}
                        onRetener={setReteniendo}
                        onAlTamano={irAlTamano}
                        onAvanceEnPantalla={setLogoConBotonPropio}
                        saludados={saludados}
                        /* La elección es la fuente; el registro de la pantalla, respaldo. */
                        mapaLeido={el.mapaHilos ?? mapas[enfocada] ?? null}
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
                        fondoDelArte={el.fondo ?? fondos[enfocada] ?? null}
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
                        medidaDelErp={
                          delErp.origen
                            ? (delErp.medidaDe(enfocada) ?? { ancho: null, diametro: null })
                            : undefined
                        }
                        onCambiar={(texto) =>
                          setEleccion(partida.id, renglon.sku, enfocada, { texto })
                        }
                      />
                    )}
                  </div>
                </Bloque>
              )}

              {/* LOGOTIPOS DE ESTE PEDIDO + «Agregar otro logotipo» (2026-10-07).
               * Navegar y elegir posición: no es uno de los 6 toques. */}
              {paso === 3 && logotipos.length > 0 && (
                <section
                  className="mt-3 rounded-xl border border-border bg-card p-3"
                  data-testid="logotipos-del-pedido"
                >
                  <h3 className="text-[13px] font-bold text-foreground">
                    Logotipos de este pedido
                  </h3>
                  <ul className="mt-2 space-y-2">
                    {logotipos.map((g, i) => {
                      const src = g.e.arteDelCliente
                        ? g.e.logoNombre.startsWith("data:")
                          ? g.e.logoNombre
                          : ""
                        : urlArteLogo(g.e.logo);
                      const enEste = g.posiciones.some((x) => x.clave === enfocada);
                      return (
                        <li
                          key={g.posiciones[0]!.clave}
                          data-testid="logotipo-del-pedido"
                          data-enfocado={enEste ? "si" : "no"}
                          className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border px-2.5 py-2"
                        >
                          {src ? (
                            <img
                              src={src}
                              alt=""
                              className="size-10 shrink-0 rounded-lg border border-border bg-white object-contain p-0.5"
                            />
                          ) : (
                            <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-white">
                              <IconoImagen className="size-4 text-muted-foreground" />
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-[12px] font-bold text-foreground">
                              Logo {i + 1} · {g.e.arteDelCliente ? "Arte del cliente" : g.e.logo}
                            </p>
                            <p
                              className="truncate text-[11px] text-muted-foreground"
                              data-testid="posiciones-del-logotipo"
                            >
                              {g.posiciones.map((x) => x.nombre).join(" · ")}
                            </p>
                          </div>
                          {accionesDelLogotipo(g, "lista")}
                          {g.e.arteDelCliente && g.e.arte && (
                            <DatosDelAltaNt
                              eleccion={g.e}
                              tipoLogo={tecnicaDelCompilador(g.e.tipo)}
                              prenda={{ sku: partida.modelo || renglon.sku, color: partida.color }}
                              nombreSugerido={encabezado.cliente}
                              onCambio={(parche) => {
                                /* En TODAS las tallas de la partida: el plan al NT
                                 * arma el alta desde la primera talla que lleva
                                 * el logo, no desde la que está abierta. */
                                for (const r of partida.renglones)
                                  for (const x of g.posiciones)
                                    if (r.elecciones?.[x.clave])
                                      setEleccion(partida.id, r.sku, x.clave, parche);
                              }}
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  {avisoMismoLogo && (
                    <p className="mt-2 text-[12px] text-warning-foreground" role="status">
                      Se apagó «mismo logotipo en todas»: cada posición lleva ahora su propio
                      logotipo.
                    </p>
                  )}
                  {el?.logo &&
                    (logotipos.length < 3 ? (
                      <button
                        type="button"
                        data-testid="agregar-otro-logotipo"
                        onClick={() => {
                          setPorReemplazar(null);
                          setSelector({ modo: "agregar" });
                        }}
                        data-variante="suave"
                        className="tela-boton-hilo mt-2 w-full"
                      >
                        Agregar otro logotipo · Logo {logotipos.length + 1} de 3
                      </button>
                    ) : (
                      <p
                        className="mt-2 text-[12px] text-muted-foreground"
                        data-testid="tope-de-logotipos"
                      >
                        Ya van 3 logotipos en esta prenda: es el máximo.
                      </p>
                    ))}
                  {selector && (
                    <div
                      className="mt-3 rounded-xl border border-primary bg-background p-3"
                      data-testid="selector-de-posicion"
                      role="dialog"
                      aria-label="¿En qué posición va?"
                    >
                      <p className="text-[14px] font-bold text-foreground">
                        {selector.modo === "agregar"
                          ? "¿En qué posición va el logotipo nuevo?"
                          : "¿A qué posición se mueve?"}
                      </p>
                      {selector.modo === "agregar" && yaGenerado && (
                        <p
                          className="mt-1 text-[12px] text-warning-foreground"
                          data-testid="aviso-regenerar"
                        >
                          Al agregar otro logotipo hay que generar y firmar otra vez.
                        </p>
                      )}
                      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                        {filasDelSelector
                          .filter((f) => selector.modo === "agregar" || !f.k)
                          .map((f) => (
                            <li key={f.p.nombre}>
                              <button
                                type="button"
                                data-testid="posicion-para-logotipo"
                                data-nombre={f.p.nombre}
                                data-ocupada={f.ocupada ? "si" : "no"}
                                disabled={Boolean(f.bloqueo)}
                                title={f.bloqueo?.motivo}
                                onClick={() => elegirEnSelector(f)}
                                className="touch press flex min-h-11 w-full flex-col items-start rounded-xl border border-border bg-card px-3 py-2 text-left disabled:opacity-50"
                              >
                                <span className="text-[13px] font-bold text-foreground">
                                  {f.p.nombre}
                                </span>
                                <span className="text-[11px] text-muted-foreground">
                                  {f.bloqueo
                                    ? f.bloqueo.chip
                                    : f.ocupada
                                      ? porReemplazar === f.p.clave
                                        ? "Toca otra vez para reemplazar su logotipo"
                                        : `Ya lleva: ${f.logoNombre}`
                                      : "Libre"}
                                </span>
                              </button>
                            </li>
                          ))}
                      </ul>
                      <button
                        type="button"
                        onClick={cerrarSelector}
                        data-variante="suave"
                        className="tela-boton-hilo mt-2"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </section>
              )}

              {/* SIGUIENTE: del logotipo al tamaño sobre la prenda. Es navegar,
               * no uno de los 6 toques: elegir el logotipo ya fue su toque. */}
              {paso === 3 && (
                <div className="estudio-subpasos__acciones" data-testid="acciones-logotipo">
                  <button
                    type="button"
                    onClick={() => {
                      setAMano(null);
                      setSeccion("donde");
                    }}
                    data-variante="suave"
                    className="tela-boton-hilo"
                  >
                    <ArrowLeft className="size-4" />
                    Dónde va
                  </button>
                  {/* Se esconde mientras el resultado o Hilos están a la vista:
                   * ahí el único botón de avanzar es el suyo (Diego 2026-10-07). */}
                  {!logoConBotonPropio && (
                    <button
                      type="button"
                      disabled={!contestado3}
                      onClick={irAlTamano}
                      data-testid="siguiente-al-tamano"
                      className="tela-boton-hilo flex-1"
                    >
                      Siguiente: tamaño en la prenda
                      <ArrowRight className="flecha size-5" strokeWidth={2.5} />
                    </button>
                  )}
                </div>
              )}

              {/* RESUMEN: la ayuda decía "el tamaño en centímetros es el real
               * de esa parte de la prenda", pero cada botón de tamaño ya
               * enseña su cm justo debajo de la etiqueta: quitarla no calla
               * ningún dato, lo deja en un solo lugar. */}
              {paso !== 3 && (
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
                  {/* ═══ EL PANEL DEL TAMAÑO (reestructura, Diego 2026-10-14) ═══════
                   * Antes: tamaño y técnica escondidos en «Más opciones», la nota y
                   * el pedido Fast revueltos con ellos y la prenda arrinconada. Ahora
                   * el panel va a la derecha de la prenda y dice, en orden y siempre a
                   * la vista: tamaño (los del ERP, con su medida y su precio), técnica
                   * y lo que cuesta esta posición. Sólo la nota y el Fast se pliegan.
                   * Mismas acciones y mismas reglas que antes: cambia el orden. */}
                  <div className="tamano-panel" data-testid="panel-del-tamano">
                    <section className="tamano-panel__seccion" aria-label="Tamaño">
                      <div className="tamano-panel__cabeza">
                        <span className="tamano-panel__etiqueta">Tamaño</span>
                        <span className="tamano-panel__medida" data-testid="medida-del-tamano">
                          {medidaDelAjuste(el)
                            ? `${medidaDelAjuste(el)!.anchoCm.toFixed(1)} × ${medidaDelAjuste(el)!.altoCm.toFixed(1)} cm`
                            : cmDeTamano(pos, el.tamano) != null
                              ? `${cmDeTamano(pos, el.tamano)} cm`
                              : "sin medida"}
                        </span>
                      </div>
                      <div className="tamano-panel__segmentos">
                        {opcionesTamanoDe(el.tipo).map((t, i) => {
                          const cm = cmDeTamano(pos, t.valor);
                          return (
                            <button
                              key={t.valor}
                              type="button"
                              data-testid="tamano-segmento"
                              data-tamano={t.valor}
                              aria-pressed={el.tamano === t.valor}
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
                    </section>

                    {/* EL AVISO EN LÍNEA (v40, 6-B): qué se cobra de digitalización. */}
                    <div className="empty:hidden">
                      <AvisoDigitalizacion
                        key={`${renglon.sku}:${enfocada}`}
                        cargo={cargoEnfocado}
                        tasaIva={tasaIva}
                      />
                    </div>

                    <section className="tamano-panel__seccion" aria-label="Técnica">
                      <div className="tamano-panel__cabeza">
                        <span className="tamano-panel__etiqueta">Técnica</span>
                      </div>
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
                    </section>

                    {/* LO QUE CUESTA ESTA POSICIÓN, por pieza, con la lista del bordado. */}
                    <p className="tamano-panel__precio" data-testid="precio-de-la-posicion">
                      <span>
                        {pos.nombre} · {el.tipo} {NOMBRE_TAMANO[el.tamano].toLowerCase()}
                      </span>
                      <span className="tamano-panel__monto">
                        {sinPrecio(el.tipo, NOMBRE_TAMANO[el.tamano])
                          ? "sin precio"
                          : `${formatoMXN(precioBordado(el.tipo, el.tamano, lista))} por pieza`}
                      </span>
                    </p>

                    <details
                      className="estudio-mas tamano-panel__mas"
                      onToggle={(ev) =>
                        setMasAbierto((ev.currentTarget as HTMLDetailsElement).open)
                      }
                    >
                      <summary className="estudio-mas__abrir">
                        Nota para el taller · pedido Fast
                        {masAbierto ? "" : el.nota?.trim() ? " · con nota" : ""}
                      </summary>
                      <div className="mt-3">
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
                              Pedido Fast · {SIN_COSTO_POR_AHORA}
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
                    </details>
                    {/* Las mismas acciones del logotipo que en «Logotipos de este
                     * pedido»; el tamaño ya está arriba (MEJORAS-2026-10-14 §2). */}
                    {(() => {
                      const g = logotipos.find((x) =>
                        x.posiciones.some((y) => y.clave === enfocada),
                      );
                      return g ? accionesDelLogotipo(g, "tamano") : null;
                    })()}
                  </div>
                </Bloque>
              )}
              {paso !== 3 && (
                <div className="estudio-subpasos__acciones" data-testid="acciones-tamano">
                  <button
                    type="button"
                    onClick={() => setAMano(3)}
                    data-testid="atras-al-logotipo"
                    data-variante="suave"
                    className="tela-boton-hilo"
                  >
                    <ArrowLeft className="size-4" />
                    Logotipo
                  </button>
                </div>
              )}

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
                      data-testid="autorizacion-del-logotipo"
                      className={`tamano-autorizacion rounded-2xl border px-4 py-3 ${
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
          {seccion === "que" && paso !== 3 && marcadas.length > 1 && panelPosiciones}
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
      {/* En «Logotipo» la prenda no se pinta: primero el arte y su ajuste;
       * la previsualización sobre la prenda es el sub-paso siguiente. */}
      <div className="estudio-prenda-grande" hidden={subpaso === "logotipo"}>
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
            {/* LA LENTE · la foto y sus marcas se acercan JUNTAS al cuello
             * (v39, 6-G): en la foto completa el cuello mide un par de dedos y
             * un logotipo ahí no se distingue. Solo `transform`, sin reflujo;
             * al apagar el cuello o enfocar otra parte vuelve a la vista
             * entera. Las señales (punto y flecha) se contra-escalan para
             * conservar su tamaño; el arte sí crece, que es lo que se quiere
             * ver. */}
            <div
              className="prenda-lente absolute inset-0"
              data-acercada={acercar ? "si" : undefined}
              style={{
                transform: acercar ? lenteHacia(centroX, pos.yPct) : undefined,
                transformOrigin: "0 0",
                ["--contra" as string]: acercar ? String(1 / LENTE) : "1",
              }}
            >
              {foto ? (
                <img
                  /* La vista nueva entra con un fundido, no de golpe: al
                   * encender la espalda la prenda se voltea sola. */
                  key={vistaFoto}
                  src={vistaFoto}
                  alt={`${partida.descripcion} — ${pos.nombre}`}
                  className="prenda-foto absolute inset-0 size-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 grid place-items-center px-5 text-center">
                  <div>
                    <ImageOff
                      className="mx-auto size-7 text-muted-foreground/60"
                      strokeWidth={1.2}
                    />
                    <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
                      Foto real pendiente. La posición y el tamaño sí son los reales.
                    </p>
                  </div>
                </div>
              )}

              {/* Guías de centro y pecho con sub-líneas en cm: debajo de las
               * marcas, sin toque; ver `GuiasDeLaPrenda.tsx`. */}
              {foto && <GuiasDeLaPrenda />}

              {/* CADA PARTE ENCENDIDA, EN SU LUGAR. Con arte, el arte a su
               * medida; sin arte todavía, un punto que late (o la flecha «Logo
               * aquí» en el cuello). Tocar una marca enfoca esa parte y su fila
               * de la lista se ilumina: la prenda y la lista son el mismo mapa. */}
              {enEstaVista.map((p) => {
                const e = renglon.elecciones[p.clave]!;
                const pt = enTalla(p);
                const src = arteDeEleccion(e);
                const conTexto = e.modo === "texto" && e.texto.texto.trim().length > 0;
                const vacio = !src && !conTexto;
                const foco = p.clave === enfocada;
                const enc = encuadreEnVista(p, vistaMostrada);
                const ancho =
                  (e.modo === "texto" ? anchoTextoPct(pt, e.texto, vistaMostrada) : null) ??
                  anchoDelBordadoPct(pt, e, vistaMostrada);
                return (
                  <button
                    key={p.clave}
                    type="button"
                    onClick={() => enfocar(p.clave)}
                    aria-label={`${p.nombre}: ${queLlevaDe(e)}`}
                    data-testid={foco ? "posicion-enfocada-en-la-prenda" : "bordado-en-la-prenda"}
                    data-posicion={p.nombre}
                    data-enfocada={foco ? "si" : undefined}
                    data-vacia={vacio ? "si" : undefined}
                    className="prenda-marca"
                    style={{
                      left: `${enc.xPct}%`,
                      top: `${enc.yPct}%`,
                      width: vacio ? undefined : `${ancho}%`,
                      /* El pico del cuello va inclinado: el bordado sigue la
                       * hoja (ver CALIBRACIÓN DEL CUELLO en el mapa). */
                      transform:
                        vacio || !enc.giroGrados
                          ? undefined
                          : `translate(-50%, -50%) rotate(${enc.giroGrados}deg)`,
                    }}
                    data-giro={enc.giroGrados || undefined}
                  >
                    {vacio ? (
                      <span className="prenda-marca__senal">
                        <span className="prenda-marca__punto" />
                        {p.marcador === "pin" && (
                          /* Arriba de la prenda no hay lugar para el globo: ahí
                           * apunta desde abajo, hacia arriba. */
                          <span
                            className="prenda-pin"
                            data-abajo={enc.yPct < 30 ? "si" : undefined}
                            aria-hidden
                          >
                            <span className="prenda-pin__flecha" />
                            <span className="prenda-pin__globo">Logo aquí</span>
                          </span>
                        )}
                      </span>
                    ) : src ? (
                      <img
                        key={src}
                        src={src}
                        alt=""
                        data-testid={foco ? "logo-sobre-la-prenda" : undefined}
                        data-medida={
                          e.arte?.anchoCm != null && e.arte.altoCm != null
                            ? `${e.arte.anchoCm}x${e.arte.altoCm}`
                            : ""
                        }
                        onError={(ev) => {
                          (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                        }}
                        className="pop-in w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
                      />
                    ) : (
                      <TextoEnLaPrenda texto={e.texto} relieve="fuerte" />
                    )}
                  </button>
                );
              })}
            </div>

            {libresEnEstaVista.map((p) => {
              const enc = encuadreEnVista(p, vistaMostrada);
              return (
                <button
                  key={`libre-${p.nombre}`}
                  type="button"
                  onClick={() => {
                    setAMano(null);
                    setSeccion("donde");
                  }}
                  aria-label={`${p.nombre}: libre. Ir a «Dónde va» para encenderla`}
                  title={`${p.nombre} · libre`}
                  data-testid="posicion-libre-en-la-prenda"
                  data-posicion={p.nombre}
                  className="prenda-libre"
                  style={{ left: `${enc.xPct}%`, top: `${enc.yPct}%` }}
                >
                  <span className="prenda-libre__punto" aria-hidden />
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
              {enEstaVista.length > 0 && !acercar && (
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
          {/* 5a · LA VISTA AMPLIADA LLEVA LOS LOGOTIPOS (Diego, 2026-10-14). Antes
           * pintaba sólo la foto: los bordados no se veían en grande. Ahora es
           * la MISMA composición que las miniaturas y las 4 vistas
           * (`BordadoCompuesto`, caja 3:4 y coordenadas en %), así que cada
           * logotipo cae donde en la vista normal, a su proporción. */}
          <span
            className="pop-in block w-[min(92vw,calc(88vh*0.75))]"
            data-testid="prenda-ampliada"
          >
            <BordadoCompuesto
              foto={foto}
              vista={vistaMostrada}
              renglon={renglon}
              ajustar={enTalla}
            />
          </span>
        </button>
      )}
    </div>
  );
}
