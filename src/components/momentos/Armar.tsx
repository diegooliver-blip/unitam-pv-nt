import { lazy, Suspense, useEffect, useState } from "react";
import { usePedido } from "@/lib/pedido-erp";
import { huecosDe, huecoVivo, type Hueco } from "@/lib/momentos";
import { BloqueCliente } from "@/components/momentos/BloqueCliente";
import { Paso1Cliente } from "@/components/flujo/Paso1Cliente";
import { Paso2Prendas } from "@/components/flujo/Paso2Prendas";
import { FranjaDeCopia } from "@/components/flujo/ComprasAnteriores";
import { cargarEnReposo } from "@/lib/cargar-en-reposo";
import { precargarCatalogo } from "@/lib/erp/precarga-catalogo";
import { useNivelAtras } from "@/lib/atras";
import { useNivelDelCarrito } from "@/components/flujo/navegacion";
import { Escena } from "@/components/tela";
import { useDireccion } from "@/components/tela/useDireccion";

/* MOMENTO 1 · ARMAR.
 *
 * Quién es el cliente, qué prendas lleva y cómo van bordadas. Las tres cosas
 * en UN SOLO LIENZO que se transforma, no en tres pantallas que se suceden.
 *
 * LA DIFERENCIA CONCRETA CON LO ANTERIOR. Antes, bordar era cambiar de
 * pantalla: se elegía la prenda, se perdía de vista y se abría el paso 3. Aquí
 * la prenda ya está en la ficha y se le trabaja encima; lo que cambia es qué
 * bloque está abierto, no dónde está uno.
 *
 * QUIÉN DECIDE QUÉ SE PREGUNTA. No este componente: `momentos.ts`. Él calcula
 * los huecos de la ficha y cuál está vivo, y aquí solo se abre el bloque que
 * le corresponde. Por eso el orden de captura se puede cambiar sin tocar una
 * sola pantalla.
 *
 * P7 · Cualquier renglón ya escrito se toca y se edita AHÍ MISMO, sin volver a
 * un paso anterior y sin perder lo que venía después. Corregir no cuesta más
 * que capturar.
 */

type Bloque = "cliente" | "prendas" | "bordado";

/* EL ESTUDIO DE BORDADO SE BAJA APARTE (rendimiento, 2026-11-13): no entra a la
 * carga de la portada; se pide en reposo en cuanto se abre este momento, así
 * que al llegar a bordar ya está listo. */
const cargarEstudio = () => import("@/components/flujo/Paso3Bordado");
const Paso3Bordado = lazy(() => cargarEstudio().then((m) => ({ default: m.Paso3Bordado })));

const BLOQUE_DE: Record<Hueco["bloque"], Bloque> = {
  Cliente: "cliente",
  Sucursal: "cliente",
  Prendas: "prendas",
  Bordado: "bordado",
  Entrega: "prendas",
  Cobro: "prendas",
};

export function Armar({
  modo,
  onCerrar,
  onClienteNuevo,
  onBloque,
  abrir,
  onVerCarrito,
}: {
  modo: "registrado" | "nuevo";
  onCerrar: () => void;
  /* UN BLOQUE PEDIDO DESDE FUERA: el carrito y el cierre mandan a bordar una
   * prenda concreta. `n` cambia en cada pedido para que se repita aunque sea
   * la misma prenda. */
  abrir?: {
    bloque: "cliente" | "prendas" | "bordado";
    partida?: string | undefined;
    /** Del cierre con «atrás»: el estudio abre en 4.4 (`Paso3Bordado.enRevision`). */
    enRevision?: boolean;
    n: number;
  } | null;
  /** Abre la hoja del carrito, que vive en el header. */
  onVerCarrito?: (() => void) | undefined;
  /* La salida de emergencia de la busqueda: el cliente que se buscaba no esta
   * en la base. Esto NO lo puede resolver `Armar` solo -el camino del alta se
   * eligio en la bienvenida y vive arriba-, asi que sube. Sin esta linea, la
   * pantalla ofrece darlo de alta y el boton no lleva a ningun lado, que es
   * peor que no ofrecerlo. */
  onClienteNuevo: () => void;
  /* QUÉ BLOQUE ESTÁ ABIERTO, HACIA ARRIBA. El encabezado vive en la ruta, no
   * aquí, y necesita saberlo: sobre la búsqueda de cliente la barra es blanca
   * y la escena respira; en el catálogo y en el estudio de bordado vuelve a
   * ser vidrio sobre navy. Es lo único que sube: la decisión de qué bloque se
   * abre se sigue tomando aquí y en `momentos.ts`. */
  onBloque?: (b: "cliente" | "prendas" | "bordado") => void;
}) {
  const { encabezado, partidas, totales, entrega, opciones, firma, pagos } = usePedido();
  useEffect(() => cargarEnReposo(cargarEstudio), []);

  /* El bloque abierto a mano gana sobre el que sugiere la ficha: si alguien
   * toca "WhatsApp" cuando ya está en bordado, se edita el WhatsApp. */
  const [abiertoAMano, setAbiertoAMano] = useState<Bloque | null>(abrir?.bloque ?? null);
  const [partidaABordar, setPartidaABordar] = useState<string | undefined>(abrir?.partida);
  /* Del cierre con «atrás»: el estudio abre en 4.4. Sólo esa vez; entrar al
   * estudio desde el catálogo vuelve a empezar por 4.1. */
  const [enRevision, setEnRevision] = useState(!!abrir?.enRevision);
  useEffect(() => {
    if (!abrir) return;
    setAbiertoAMano(abrir.bloque);
    setPartidaABordar(abrir.partida);
    setEnRevision(!!abrir.enRevision);
  }, [abrir]);
  /* El alta de cliente nuevo tiene un turno que `momentos.ts` no ve: la clave
   * con la que el cliente queda registrado en el ERP. Se propone sola casi
   * siempre, pero cuando el nombre no da para una propuesta hay que teclearla
   * a mano, y verificarla contra las 4 329 reales requiere la lista completa
   * -231 KB que a propósito solo carga `BloqueCliente`, no este archivo-. Por
   * eso el ÚNICO que sabe si ese turno ya terminó es `BloqueCliente` mismo:
   * mientras no lo diga con `onListo`, el bloque "cliente" no se suelta,
   * aunque la ficha ya vea nombre, WhatsApp y comprobante contestados. Sin
   * esto, capturar un nombre sin clave posible salta derecho al catálogo y la
   * clave nunca se pregunta. */
  /* 2026-12-21 (comentario 14 de sucursal): el cliente NUEVO ya no da sus
   * datos al inicio; arranca directo al catálogo y se le piden en «¿A nombre
   * de quién?» antes del resumen (`Cerrar.tsx`). La clave la resuelve el ERP.
   * El alta de aquí sólo se abre a propósito (flecha atrás desde prendas). */
  const [, setClienteListo] = useState(true);
  /* CLIENTE REGISTRADO: SE CONFIRMA, NO SE SALTA (Diego, 2026-10-09). Elegirlo
   * en la búsqueda ya llena el hueco «cliente» de la ficha, y sin este candado
   * el bloque cambiaba solo al catálogo: la colaboradora veía su resumen un
   * instante y se iba. Ahora el bloque se queda hasta «Sí, son sus datos»
   * (`Paso1Cliente.onContinuar`). Si se vuelve con el cliente ya elegido, ya
   * estaba confirmado. */
  const [registradoConfirmado, setRegistradoConfirmado] = useState(
    () => modo !== "registrado" || encabezado.registrado,
  );
  /* El bloque de cliente se abrió con la flecha (o con «atrás» del catálogo):
   * el alta abre su último turno en vez de darse por lista y rebotar. */
  const [clientePorAtras, setClientePorAtras] = useState(false);

  const estado = { encabezado, partidas, totales, entrega, opciones, firma, pagos };
  const huecos = huecosDe(estado, "armar");
  const vivo = huecoVivo(huecos);
  /* EL ESTUDIO DE BORDADO SOLO SE ABRE A PROPÓSITO. Antes, en cuanto entraba
   * la primera prenda, el hueco vivo pasaba a «Bordado» y el catálogo se
   * cambiaba solo por el estudio: «Al carrito» terminaba en «Personaliza el
   * bordado» y no había forma de agregar la segunda prenda. Ahora la ficha
   * nunca abre el bordado por su cuenta; lo abren «Personalizar», el carrito
   * o el cierre. */
  const sugerido: Bloque = vivo ? BLOQUE_DE[vivo.bloque] : "prendas";
  const bloque: Bloque =
    abiertoAMano ??
    (modo === "registrado" && !registradoConfirmado
      ? "cliente"
      : sugerido === "bordado" || (modo === "nuevo" && sugerido === "cliente")
        ? "prendas"
        : sugerido);

  /* LA FLECHA RETROCEDE ENTRE BLOQUES. El orden del trabajo es cliente →
   * prendas → bordado, así que atrás es el bloque de la izquierda. Desde
   * "cliente" ya no hay nada que deshacer aquí y manda el fondo de la ruta:
   * salir a la bienvenida. */
  const ANTERIOR: Partial<Record<Bloque, Bloque>> = { bordado: "prendas", prendas: "cliente" };
  useNivelAtras({
    profundidad: 1,
    puede: () => ANTERIOR[bloque] !== undefined,
    volver: () => {
      const previo = ANTERIOR[bloque];
      if (previo === "cliente") setClientePorAtras(true);
      if (previo) setAbiertoAMano(previo);
    },
  });

  /* Con la hoja del carrito abierta, atrás la cierra y no cambia de bloque. */
  useNivelDelCarrito();

  /* Se avisa en un efecto y no durante el render: cambiar el estado del padre
   * mientras se pinta el hijo es justo lo que React prohíbe. */
  useEffect(() => onBloque?.(bloque), [bloque, onBloque]);
  /* El catálogo se carga en segundo plano desde que empieza el pedido, para
   * que al llegar a Prendas ya esté completo (Diego, 2026-10-21). */
  useEffect(() => precargarCatalogo(encabezado.lista), [encabezado.lista]);

  /* EL LIENZO AVANZA: cada bloque es una escena. Al pasar de cliente a
   * prendas a bordado la pregunta vieja se va a la izquierda; al volver, a la
   * derecha. El resumen ya no es una columna de cajas al costado: es el hilo
   * del pedido que cuelga arriba (lo monta la ruta).
   *
   * El alta de cliente nuevo (`BloqueCliente`) dibuja su propia hoja con sus
   * renglones y su pregunta viva; la búsqueda del registrado, el catálogo y
   * el estudio son superficies de taller. Las dos van en la misma escena. */
  const direccion = useDireccion({ cliente: 0, prendas: 1, bordado: 2 }[bloque]);
  const enFicha = bloque === "cliente" && modo === "nuevo";

  const taller = enFicha ? (
    <BloqueCliente
      desdeAtras={clientePorAtras}
      onListo={() => {
        setClientePorAtras(false);
        setClienteListo(true);
        /* A null, no a "prendas": el siguiente bloque lo vuelve a decidir la
         * ficha (`vivo`), igual que todos los demás. */
        setAbiertoAMano(null);
      }}
    />
  ) : bloque === "cliente" && modo === "registrado" ? (
    <Paso1Cliente
      onContinuar={() => {
        setRegistradoConfirmado(true);
        setAbiertoAMano("prendas");
      }}
      onClienteNuevo={onClienteNuevo}
    />
  ) : bloque === "prendas" ? (
    <Paso2Prendas
      onContinuar={(partida) => {
        /* SIN BORDADO, DE 3 SE PASA A 5 (FLUJO 2026-10-15, regla 4): ya no
         * hay pantalla «Sin bordado… pasa directo». Del cierre se regresa a
         * prendas (`volverDelCierre`, ruta). */
        if (!opciones.incluirLogo) {
          onCerrar();
          return;
        }
        setPartidaABordar(partida);
        setEnRevision(false);
        setAbiertoAMano("bordado");
      }}
      onVerCarrito={onVerCarrito}
      onAtras={() => {
        setClientePorAtras(true);
        setAbiertoAMano("cliente");
      }}
    />
  ) : (
    /* «Bordados del pedido» ya no va bajo el estudio (limpieza 2026-10-15):
     * el desglose por prenda vive sólo en el cierre. */
    <Suspense fallback={null}>
      <Paso3Bordado
        key={`${partidaABordar ?? "primera"}:${enRevision ? (abrir?.n ?? 0) : 0}`}
        partidaInicial={partidaABordar}
        enRevision={enRevision}
        onContinuar={onCerrar}
        onAtras={() => setAbiertoAMano("prendas")}
      />
    </Suspense>
  );

  return (
    /* Pantalla de 1920x1080 (Diego, 2026-10-15): cliente, catalogo y estudio
     * usan el ancho desde 1600 px. Dentro del estudio, su propio tope
     * (`styles-bordado.css`) decide cuánto de ese ancho toma. */
    <div className="mx-auto w-full max-w-[1180px] min-w-0 min-[1600px]:max-w-[1720px]">
      {/* Los avisos de «Repetir último pedido» siguen aquí al abrir una
       * prenda o cambiar de paso (hallazgo 68); se van con la ✕. */}
      <FranjaDeCopia />
      {/* v48 (Diego 2026-12-02): sin el renglón «Siguiente: …» arriba. */}
      <Escena clave={bloque} direccion={direccion}>
        <div className="w-full min-w-0">{taller}</div>
      </Escena>
    </div>
  );
}
