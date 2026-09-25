import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { usePedido } from "@/lib/pedido-erp";
import { huecosDe, huecoVivo, listoParaCerrar, type Hueco } from "@/lib/momentos";
import { FichaDelPedido } from "@/components/ficha";
import { PanelReno } from "@/components/escena/PanelReno";
import { BloqueCliente } from "@/components/momentos/BloqueCliente";
import { Paso1Cliente } from "@/components/flujo/Paso1Cliente";
import { Paso2Prendas } from "@/components/flujo/Paso2Prendas";
import { Paso3Bordado } from "@/components/flujo/Paso3Bordado";
import { DetalleDeBordados } from "@/components/flujo/DetalleDeBordados";
import { useNivelAtras } from "@/lib/atras";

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
  abrir?: { bloque: "prendas" | "bordado"; partida?: string | undefined; n: number } | null;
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
  const { encabezado, partidas, totales, entrega, opciones, firma, pagos, setEncabezado } =
    usePedido();

  /* El bloque abierto a mano gana sobre el que sugiere la ficha: si alguien
   * toca "WhatsApp" cuando ya está en bordado, se edita el WhatsApp. */
  const [abiertoAMano, setAbiertoAMano] = useState<Bloque | null>(abrir?.bloque ?? null);
  const [partidaABordar, setPartidaABordar] = useState<string | undefined>(abrir?.partida);
  useEffect(() => {
    if (!abrir) return;
    setAbiertoAMano(abrir.bloque);
    setPartidaABordar(abrir.partida);
  }, [abrir]);
  const [ultimo, setUltimo] = useState<{ titulo: string; valor: string } | undefined>(undefined);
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
  const [clienteListo, setClienteListo] = useState(modo !== "nuevo");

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
    (modo === "nuevo" && !clienteListo ? "cliente" : sugerido === "bordado" ? "prendas" : sugerido);
  const puedeCerrar = listoParaCerrar(estado);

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
      if (previo) setAbiertoAMano(previo);
    },
  });

  /* Se avisa en un efecto y no durante el render: cambiar el estado del padre
   * mientras se pinta el hijo es justo lo que React prohíbe. */
  useEffect(() => onBloque?.(bloque), [bloque, onBloque]);

  /* R4 · Una propuesta de voz entra al pedido SOLO aquí, y solo porque alguien
   * la confirmó con un toque. */
  function aceptarPropuesta(campos: { id: string; titulo: string; valor: string }[]) {
    for (const c of campos) {
      if (c.id === "cliente.nombre") setEncabezado({ cliente: c.valor.toUpperCase() });
      if (c.id === "cliente.telefono") setEncabezado({ telefono: c.valor.replace(/\D/g, "") });
    }
    const primero = campos[0];
    if (primero) setUltimo({ titulo: primero.titulo, valor: primero.valor });
    /* Lo que la voz propone sobre prendas o bordado no se puede asentar a
     * ciegas: abre el bloque para que se termine de decidir a la vista. */
    const deTaller = campos.find((c) => c.id === "prendas" || c.id === "bordado");
    if (deTaller) setAbiertoAMano(deTaller.id === "prendas" ? "prendas" : "bordado");
  }

  function editar(id: string) {
    const h = huecos.find((x) => x.id === id);
    if (h) setAbiertoAMano(BLOQUE_DE[h.bloque]);
  }

  /* EL LIENZO SE TRANSFORMA, no cambia de pantalla.
   *
   * Cuando lo que falta es un dato corto —un nombre, un teléfono, si factura—
   * la ficha ocupa el centro y la pregunta se monta pegada al renglón que va a
   * llenar. Cuando lo que toca es una superficie de taller —el catálogo, el
   * estudio de bordado— la ficha se retira a un costado y sigue a la vista. Es
   * el mismo documento en los dos casos: lo único que cambia es cuánto espacio
   * necesita lo que se está haciendo.
   *
   * La búsqueda de cliente registrado trae su propia superficie —lista de
   * resultados contra la base real— y no cabe en un renglón, así que va al
   * costado como las de taller. Solo el alta de cliente nuevo es la ficha. */
  const enFicha = bloque === "cliente" && modo === "nuevo";

  /* El alta del cliente ES la ficha mientras dura.
   *
   * `BloqueCliente` ya dibuja su propia hoja con sus renglones y su pregunta
   * viva pegada debajo, y es el único que sabe si alguien contestó todavía lo
   * de la factura —ese dato vive en su estado, no en el pedido—. Montarlo
   * dentro de otra ficha pintaba dos veces el rótulo CLIENTE, dejaba una
   * sección vacía en medio y mandaba la pregunta abajo del documento en vez de
   * pegada a su renglón. Una hoja, una verdad. */
  const ficha = enFicha ? (
    <BloqueCliente
      onListo={() => {
        setClienteListo(true);
        /* A "prendas" no, a null: el siguiente bloque lo vuelve a decidir la
         * ficha (`vivo`), igual que decide todos los demás. Fijarlo aquí
         * -aunque hoy coincida con "prendas"- deja ese valor pegado y tapa
         * cualquier otro hueco que la ficha tenga que abrir después. (El
         * bordado ya no se abre solo: ver `bloque` más arriba.) */
        setAbiertoAMano(null);
      }}
    />
  ) : (
    <FichaDelPedido huecos={huecos} vivo={vivo} onEditar={editar} />
  );

  /* EL PASO A CERRAR ES UN GESTO EXPLICITO, y solo existe cuando de verdad se
   * puede dar. Un boton oscuro de ancho completo, apagado, debajo del boton
   * oscuro de ancho completo que si esta vivo, no informa: compite. Mientras
   * falte algo, lo que se ve es la frase que dice que falta. */
  const cerrar = puedeCerrar ? (
    <div className="entra-escena flex flex-wrap items-center gap-3 border-t border-[var(--escena-linea)] pt-5">
      <p className="min-w-0 flex-1 text-xs text-[var(--escena-tenue)]">
        Cuando ya esté completo, se revisa todo junto con el cliente.
      </p>
      <button
        type="button"
        onClick={onCerrar}
        className="touch press cta-escena inline-flex items-center justify-center gap-2 rounded-xl px-6 text-base font-bold"
      >
        Ya está, vamos a cerrar
        <ArrowRight className="flecha size-5" strokeWidth={2.5} />
      </button>
    </div>
  ) : null;

  /* LAS DOS SUPERFICIES.
   *
   * La escena -navy, viva- es donde RENO pregunta. El papel -blanco, con
   * sombra- es el pedido y la mesa de trabajo. No es decoración que sean dos:
   * el cliente ve un documento de verdad tomando forma y, alrededor, una
   * atención. Por eso el catálogo y el estudio de bordado se montan DENTRO de
   * una hoja: ahí el texto oscuro y los bordes claros que ya tenían siguen
   * leyéndose como siempre, sin repintar una sola pantalla de taller.
   */
  if (enFicha) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-8">
        <PanelReno huecos={huecos} cambio={ultimo} onProponer={aceptarPropuesta} />
        <div className="entra-escena" style={{ "--i": 2 } as React.CSSProperties}>
          {ficha}
        </div>
        {cerrar}
      </div>
    );
  }

  /* EL ORBE, DEL TAMAÑO DEL INICIO, MIENTRAS SE RECONOCE AL CLIENTE.
   *
   * En el catálogo y en el estudio de bordado el orbe es una firma pequeña: lo
   * que importa es la prenda. Aquí no hay todavía nada que mirar salvo un
   * campo, y es el primer momento de la atención —el mismo en el que el
   * cliente acaba de llegar al mostrador—, así que RENO vuelve a tener el
   * tamaño con el que saludó en la pantalla de inicio. Mismo componente y
   * mismo azure: no hay un segundo orbe que mantener. */
  const orbeGrande = bloque === "cliente" && modo === "registrado";

  const taller =
    bloque === "cliente" && modo === "registrado" ? (
      <Paso1Cliente
        onContinuar={() => setAbiertoAMano("prendas")}
        onClienteNuevo={onClienteNuevo}
      />
    ) : bloque === "prendas" ? (
      <Paso2Prendas
        onContinuar={(partida) => {
          setPartidaABordar(partida);
          setAbiertoAMano("bordado");
        }}
        onVerCarrito={onVerCarrito}
        onAtras={() => setAbiertoAMano("cliente")}
      />
    ) : (
      <>
        <Paso3Bordado
          key={partidaABordar ?? "primera"}
          partidaInicial={partidaABordar}
          onContinuar={onCerrar}
          onAtras={() => setAbiertoAMano("prendas")}
        />
        {/* El desglose de los bordados es una lectura del pedido COMPLETO,
         * no de la partida que se esta editando. Sin el, el cargo de
         * digitalizacion y el sobreprecio por tamano solo aparecen al
         * final -que es justo el defecto del ERP que se vino a quitar. */}
        <DetalleDeBordados />
      </>
    );

  return (
    /* EL DOCUMENTO AL LADO EMPIEZA EN `lg`, NO EN `xl`, y esto no es un ajuste
     * de gusto: era la diferencia entre que el ticket exista o no en el
     * aparato real.
     *
     * `xl` es 1280 px. El iPad de mostrador mide 1194 en horizontal y 834 en
     * vertical. O sea que la rejilla de dos columnas —mesa y documento— que
     * DESIGN.md describe NUNCA se activaba en la tablet: en las dos
     * orientaciones el ticket caía al pie, fuera de la vista, durante todo el
     * bordado. Se cumplía la letra de la regla y se incumplía su motivo.
     *
     * A 1024 sí entra, y a 360 px de ancho el ticket sigue cabiendo con la
     * mesa cómoda. */
    <div className="mx-auto grid w-full max-w-[1500px] gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-7">
      <div className="min-w-0 space-y-7">
        <PanelReno
          huecos={huecos}
          cambio={ultimo}
          onProponer={aceptarPropuesta}
          orbe={orbeGrande ? "grande" : "normal"}
        />
        {/* La mesa de trabajo, sobre papel. `key` por bloque para que cada
         * superficie entre animada en vez de reemplazarse en seco. */}
        <div
          key={bloque}
          className="entra-escena hoja rounded-3xl p-4 sm:p-6"
          style={{ "--i": 2 } as React.CSSProperties}
        >
          {taller}
        </div>
        {cerrar}
      </div>

      {/* El documento, siempre a la vista: es la prueba de que nada de lo que
       * ya se contestó se perdió, y de que el pedido se arma solo mientras se
       * platica. En tablet vertical baja al pie; nunca desaparece. */}
      <aside
        className="entra-escena min-w-0 lg:sticky lg:top-24 lg:self-start"
        style={{ "--i": 3 } as React.CSSProperties}
      >
        {ficha}
      </aside>
    </div>
  );
}
