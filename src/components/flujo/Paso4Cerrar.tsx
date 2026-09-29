import { useEffect, useMemo, useRef, useState } from "react";
import { BordadoParaTodas } from "@/components/SeleccionBordado";
import { FileText } from "lucide-react";
import {
  arteConAjuste,
  arteDelLogotipo,
  claveDeArte,
  fichasConArte,
  marcarReconstruccion,
  podarDecisiones,
  recordarArteVectorial,
  recordarEleccionDelArte,
  useDecisionesDelArte,
  type ArteParaDiseno,
} from "@/components/flujo/ficha-del-pedido";
import type { EntradaDelPdf } from "@/lib/pdf/entrada";
import { armarAltaDelLogotipo, entradaDesdeEleccion } from "@/lib/alta-nt/armar";
import { notaDeReconstruccion } from "@/lib/vector/reconstruir-logotipo";
import type { AltaDeLogotipoNT, ImagenDelAlta } from "@/lib/alta-nt/contrato";
import { imagenParaElNTDesde } from "@/lib/alta-nt/imagen";
import { tecnicaDelCompilador } from "@/components/erp/AjustarLogotipo";
import { formatoMXN } from "@/lib/datos-reales";
import { cargosDe, costoBordadoDe, usePedido } from "@/lib/pedido-erp";
import { importeDe, piezasDe, serviciosDe, subtotalPrendasDe } from "@/lib/calculo";
import { faltanDigitalizaciones } from "@/lib/digitalizacion";
import { faltaExistencia, sinVerificar, sucursalEsLibre } from "@/lib/existencia";
import { faltaParaCotizar, faltaParaPedido, PROSPECTO_VACIO } from "@/lib/cotizacion";
import { folioSugerido } from "@/lib/pedido-erp";
import { esMostrador } from "@/lib/sat";
import {
  bloqueosParaLevantar,
  hayBordado as hayBordadoEnPedido,
  revisarCierre,
} from "@/lib/cierre";
import { bordadosImposibles, falta3D } from "@/lib/limites-logo";
import { AVISO_CORTE_EN_POSICION, tallasConCorteEnConflicto } from "@/lib/manga-del-renglon";
import { logotiposSinPrecio } from "@/lib/cotizacion-vida";
import { useCobro } from "./cierre/useCobro";
import { useEvidenciaFirma } from "./cierre/useEvidenciaFirma";
import { ComprobanteLevantado } from "./cierre/ComprobanteLevantado";
import { DesglosePartidas } from "./cierre/DesglosePartidas";
import { SeccionEntrega } from "./cierre/SeccionEntrega";
import { SeccionTotales } from "./cierre/SeccionTotales";
import { SeccionCobro } from "./cierre/SeccionCobro";
import { SeccionFirma } from "./cierre/SeccionFirma";
import { BarraCierre } from "./cierre/BarraCierre";
import { InterruptorTodasLasFamilias } from "./cierre/InterruptorTodasLasFamilias";

/** El cierre está (o va a estar) volviendo a trazar el vector de este arte. */
const esperandoVector = (a: ArteParaDiseno): boolean =>
  a.estado === "preparando" || (a.estado === "sin-portal" && a.reconstruible);

export function Paso4Cerrar({
  onAtras,
  onSiguienteCliente,
  onIrBordado,
}: {
  onAtras: () => void;
  /** Al estudio de bordado de esa prenda: la que se marcó con bordado y aún
   *  no lo tiene. Sin esto el cierre solo deja marcar, no bordar. */
  onIrBordado?: ((partidaId?: string) => void) | undefined;
  /** Volver al principio de la atención después de levantar el pedido.
   *
   *  ES OBLIGATORIA A PROPÓSITO. Antes este botón llamaba directo a
   *  `reiniciar()` del pedido, que limpia el documento pero no sabe nada de en
   *  qué momento está la pantalla. El folio se iba a null y el momento seguía
   *  siendo «cerrar», así que la tablet volvía a pintar el cierre —el de un
   *  pedido vacío, encima del que se acababa de mandar—. Reportado así: «le
   *  pongo nuevo pedido y me manda a seguir haciendo otro cierre del pedido
   *  que acaba de mandarse».
   *
   *  Limpiar el pedido y reponer la navegación son dos cosas, y quien sabe
   *  hacer las dos es `volverAlInicio()` en la ruta. Pedirla por prop —y no
   *  opcional— es lo que impide que el atajo vuelva a colarse. */
  onSiguienteCliente: () => void;
}) {
  const {
    encabezado: e,
    partidas,
    totales: t,
    opciones,
    entrega,
    observaciones,
    setObservaciones,
    firma,
    consentimiento,
    paramsFirmados,
    evidencia,
    pagos,
    folio,
    avisoFirmaCaida,
  } = usePedido();
  const [verObs, setVerObs] = useState(false);
  /* La cotizacion es un pedido SIN COMPROMISO: no pide anticipo ni fecha, y
   * puede ir a nombre de un prospecto. En mostrador mucha gente entra solo a
   * preguntar precios, y hasta hoy la plataforma los obligaba a levantar un
   * pedido o irse con las manos vacias. */
  const [folioCotizacion, setFolioCotizacion] = useState<string | null>(null);
  /* R24 · Sin la linea de digitalizacion el pedido no recibe seguimiento y
   * nadie se entera. En el sistema actual eso es un punto de falla silencioso;
   * aqui es una validacion dura: el pedido no se puede levantar. */
  const servicios = serviciosDe(partidas);
  const faltaDigi = faltanDigitalizaciones(
    partidas,
    servicios.map((x) => x.detalle),
  );

  /* R1 y R2 · Existencia, traducidas de ValidarInventario.cs del ERP.
   * La regla está completa y muerde en cuanto haya feed de inventario. Hoy no
   * lo hay, así que lo que sale es el conteo de renglones sin verificar: se
   * declara, no se finge. */
  const faltaStock = faltaExistencia(partidas, sucursalEsLibre(e.sucursal));
  const renglonesSinVerificar = sinVerificar(partidas);

  const faltaCotizar = faltaParaCotizar(e, PROSPECTO_VACIO, partidas);
  const faltaPedir = faltaParaPedido(e, PROSPECTO_VACIO, t);

  /* Prendas que no aceptan bordado y minimo de piezas del 3D. El ERP lo
   * frena antes de abrir la ventana; aqui frena el cierre.
   * Ver src/lib/limites-logo.ts */
  const bordadoImposible = bordadosImposibles(partidas);
  const sin3D = falta3D(partidas);

  /* Nada se regala: ni una prenda sin precio en la lista elegida, ni un
   * logotipo cuya variante no esta cotizada. Ver cierre.ts */
  const sinPrecioLogo = logotiposSinPrecio(partidas);
  const regaladas = partidas.flatMap((p) =>
    p.renglones
      .filter((r) => r.cantidad > 0 && r.precio <= 0)
      .map((r) => `${p.descripcion} ${r.talla}`),
  );

  const cobro = useCobro(servicios);
  const { aCobrarHoy } = cobro;

  /* Un pedido con bordado necesita firma; uno sin bordado no tiene diseño que
   * aprobar, y pedirla sería un trámite inventado. */
  const hayBordado = hayBordadoEnPedido(partidas, opciones.incluirLogo);

  const evidenciaFirma = useEvidenciaFirma();
  const { firmaVigente } = evidenciaFirma;

  /* Lo que impide levantar el pedido lo decide cierre.ts, no esta pantalla.
   * Antes eran diez condiciones dentro del `disabled` del botón, y el
   * checklist calculaba lo mismo por su lado: dos verdades del cierre que
   * podían desmentirse entre sí. Ahora la lista es una sola. */
  const impedimentos = bloqueosParaLevantar({
    encabezado: e,
    partidas,
    totales: t,
    entrega,
    firma: firmaVigente,
    evidencia,
    incluirLogo: opciones.incluirLogo,
    pagos,
    aCobrar: aCobrarHoy,
  });

  /* QUIÉN ATIENDE. Es un aviso de cierre.ts que solo se leía en la ficha del
   * costado, y en el iPad esa ficha ya no se pinta (auditoría C6). Se trae el
   * mismo punto, con su mismo texto, al cuerpo del cierre. */
  const avisoAgente =
    revisarCierre(e, partidas, t, entrega, firma, opciones.incluirLogo, pagos).find(
      (x) => x.id === "agente" && x.estado === "avisa",
    ) ?? null;

  /* LOS MONTOS SE MUESTRAN FIJOS (auditoría C10). Antes contaban hacia su
   * valor; en mostrador eso es una cifra que baila mientras el cliente la
   * lee en voz alta, y un número a medio contar parece un error de cobro. */

  /* ── LA FICHA DE LOGOTIPO, ARMADA DESDE ESTE PEDIDO ──────────────────────
   *
   * Una por logotipo, no una por prenda: el mismo emblema en cinco modelos es
   * un solo trabajo para Diseño con cinco posiciones. El puente vive en
   * `ficha-del-pedido.ts` y no recalcula nada —el ajuste contra el ERP lo hace
   * el mismo motor del estudio—, así que la ficha que se imprime y la que se
   * vio en pantalla no pueden decir cosas distintas.
   *
   * `useDecisionesDelArte` es lo que hace que la decisión del fondo y los
   * hilos leídos en el momento de armar lleguen hasta aquí. */
  const decididoDelArte = useDecisionesDelArte();
  /* `decididoDelArte` entra en las dependencias a propósito, y el linter no
   * puede verlo: la ficha SÍ depende de él —el fondo y los hilos salen de ahí—
   * pero no se lee dentro del cuerpo. Sin esta dependencia, volver a armar,
   * decidir el fondo y regresar dejaba la ficha calculada de antes, porque las
   * partidas no cambian al decidir un fondo. */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const conArte = useMemo(() => fichasConArte(partidas), [partidas, decididoDelArte]);

  /* ── EL VECTOR QUE SE PERDIÓ, SE VUELVE A TRAZAR ─────────────────────────
   *
   * El vector del camino automático vive en memoria (`ficha-del-pedido.ts`)
   * y una recarga o un borrador retomado lo pierden aunque la foto siga en el
   * pedido. Aquí se vuelve a correr LA MISMA cuenta del camino automático
   * (`vectorAutomatico`) sobre esa foto, sin pedirle nada a nadie: el cierre
   * dice «preparando el vector» mientras tanto. Si el trazo no sale, se anota
   * `null` y la pantalla dice «sin vectorizar» con su motivo, que es la
   * verdad.
   *
   * UNA VEZ POR ARTE: la clave es la del arte, no la del lugar, y el mismo
   * emblema a dos tamaños se traza una sola vez —el otro lo toma por arte—.
   * El pipeline entra con `import()`: el cierre no lo carga si no hace falta. */
  const retrazados = useRef<Set<string>>(new Set());
  useEffect(() => {
    podarDecisiones(partidas.map((p) => p.id));
  }, [partidas]);
  useEffect(() => {
    for (const { arte, logotipo } of conArte) {
      if (arte.estado !== "sin-portal" || !arte.reconstruible) continue;
      const clave = claveDeArte(logotipo.eleccion);
      const uso = logotipo.usos[0];
      const foto =
        logotipo.usos.map((u) => u.eleccion.arte?.proceso?.recibida).find(Boolean) ??
        arteDelLogotipo(logotipo.eleccion);
      if (retrazados.current.has(clave) || !uso || !foto) continue;
      retrazados.current.add(clave);
      marcarReconstruccion(clave, true);
      const medida = arteConAjuste(logotipo.eleccion);
      void (async () => {
        try {
          const { vectorAutomatico } = await import("@/lib/vector/vector-por-omision");
          const r = await vectorAutomatico(foto, uso.posicion, medida);
          if (r.eleccion) recordarEleccionDelArte(uso.partida.id, uso.posicion, r.eleccion);
          recordarArteVectorial(uso.partida.id, uso.posicion, r.vector);
        } catch {
          /* La foto no se pudo leer: «sin vectorizar», dicho, no un silencio. */
          recordarArteVectorial(uso.partida.id, uso.posicion, null);
        } finally {
          marcarReconstruccion(clave, false);
        }
      })();
    }
  }, [conArte]);

  /* ── EL ALTA PARA EL NT, DE CADA LOGOTIPO ────────────────────────────────
   *
   * Todo logotipo con arte sale del cierre con su alta armada: el JPG de 350
   * px del arte trabajado, la medida, el aro, la clave de tamaño, los hilos y
   * el contorno, con las reglas del ERP ya corridas. Es el MISMO armador que
   * /logotipo (`alta-nt/armar.ts`), así que el mismo arte da la misma alta en
   * los dos lados. Se arma DESPUÉS de que el vector se vuelve a trazar: un
   * logotipo que todavía está «preparando» no se da por listo a medias.
   *
   * Viaja con el pedido (`entradaDelPdf.logotipos[].altaNT`) para mandarse el
   * día que el endpoint exista; hoy no se manda a ningún lado. */
  const [jpgs, setJpgs] = useState<Record<string, { img: ImagenDelAlta | null; fallo?: string }>>(
    {},
  );
  const jpgPedidos = useRef<Set<string>>(new Set());
  useEffect(() => {
    for (const { arte, logotipo } of conArte) {
      if (arte.estado === "catalogo" || esperandoVector(arte)) continue;
      const png = arteDelLogotipo(logotipo.eleccion);
      const clave = claveDeArte(logotipo.eleccion);
      if (!png || jpgPedidos.current.has(clave)) continue;
      jpgPedidos.current.add(clave);
      /* DESDE EL VECTOR si pasó la compuerta de fidelidad; si no, de la foto
       * (`imagenParaElNTDesde` dice cuál en `fuenteDelJpg`). */
      const vec = arte.estado === "vector" ? arte.arte : null;
      imagenParaElNTDesde({
        png,
        svg: vec?.vector.svg ?? null,
        fidelidad: vec?.fidelidad ?? null,
      }).then(
        (img) => setJpgs((m) => ({ ...m, [clave]: { img } })),
        (err: unknown) =>
          setJpgs((m) => ({
            ...m,
            [clave]: {
              img: null,
              fallo: `No se pudo preparar el JPG del NT: ${err instanceof Error ? err.message : String(err)}`,
            },
          })),
      );
    }
  }, [conArte]);
  const altasNT = useMemo<(AltaDeLogotipoNT | null | "catalogo")[]>(
    () =>
      conArte.map(({ arte, logotipo }) => {
        if (arte.estado === "catalogo") return "catalogo";
        if (esperandoVector(arte)) return null;
        const png = arteDelLogotipo(logotipo.eleccion);
        const jpg = jpgs[claveDeArte(logotipo.eleccion)];
        if (png && !jpg) return null;
        /* Si el arte lo reconstruyó un modelo de imagen, el NT lo recibe dicho
         * en `observacion`, antes de las notas de mostrador. */
        const reconstruccion = logotipo.usos
          .map((u) => u.eleccion.arte?.reconstruccion)
          .find(Boolean);
        const notas = [
          ...(reconstruccion ? [notaDeReconstruccion(reconstruccion)] : []),
          ...new Set(logotipo.usos.map((u) => (u.eleccion.nota ?? "").trim()).filter(Boolean)),
        ];
        /* El nombre para el NT lo teclea quien atiende (`ListoParaElNT`) y se
         * guarda en cada uso del logotipo. Sin nombre no se inventa uno: el
         * alta lo reporta como error. */
        const descripcion =
          logotipo.usos.map((u) => (u.eleccion.descripcion ?? "").trim()).find(Boolean) ?? "";
        return armarAltaDelLogotipo(
          entradaDesdeEleccion(logotipo.eleccion, {
            cliente: {
              clave: e.clienteClave,
              esMostrador: esMostrador(e.rfc) || e.tipoPersona === "mostrador",
            },
            sucursal: e.sucursal,
            /* El agente es texto libre (hasta 80): va de candidato de `agente`,
             * NO a `qgenera` (varchar(15), «usuario de la sesión»). Sin
             * `usuarioDeSesion` el alta lo marca pendiente con su motivo, y el
             * servidor lo llena con el usuario verificado si cabe
             * (`alta-nt/entrada.ts`). Nunca se corta. */
            usuario: e.agente,
            tipo: tecnicaDelCompilador(logotipo.eleccion.tipo),
            imagen: jpg?.img ?? null,
            motivoSinImagen:
              jpg?.fallo ?? "El pedido no guarda el arte trabajado de este logotipo.",
            ...(notas.length ? { observacion: notas.join(" · ") } : {}),
            descripcion,
          }),
        );
      }),
    [conArte, jpgs, e],
  );

  /* ── EL DOCUMENTO QUE SE LLEVA EL CLIENTE ────────────────────────────────
   *
   * LO QUE NO EXISTE VA EN `null` Y EL PDF LO IMPRIME COMO PENDIENTE. El
   * `ArteVectorial` se queda hoy dentro del portal del logotipo y no llega al
   * pedido; el trazo en vectores no existe porque `FirmaCliente` guarda un
   * PNG. Los dos se declaran, no se rellenan a ojo.
   *
   * LOS MONTOS LOS CALCULA LA TABLET, y el documento lo dice: `params` lleva
   * `origen: "calculado-en-la-tablet"`. Cuando haya servidor de cotización,
   * aquí entra su respuesta y la marca cambia sola. */
  const entradaDelPdf = useMemo<EntradaDelPdf | null>(() => {
    if (!folio) return null;
    return {
      folio,
      emitidoEn: new Date().toISOString(),
      encabezado: e,
      partidas,
      opciones,
      entrega,
      observaciones,
      cotizacion: {
        etiqueta: "Pedido levantado en mostrador",
        totales: t,
        partidas: partidas.map((p) => ({
          modelo: p.modelo,
          descripcion: p.descripcion,
          piezas: piezasDe(p),
          prendas: subtotalPrendasDe(p),
          bordados: opciones.incluirLogo ? costoBordadoDe(p) : 0,
          cargos: cargosDe(p).map((c) => ({ concepto: c.concepto, monto: c.monto })),
          importe: importeDe(p, opciones),
        })),
        fallas: [],
        preciosCorregidos: false,
      },
      params: paramsFirmados,
      /* TODAS las fichas, no la primera: el PDF repite la sección de la
       * transformación por cada logotipo. Y EL ARTE YA VIAJA CON ELLAS: el
       * vector del portal llega al cierre, así que la sección se imprime con
       * lo que de verdad se trazó. Sigue en `null` cuando no hubo vector —ruta
       * de escape, o un arte que no pasó por el portal—, y ahí el documento lo
       * imprime como pendiente en vez de callarlo. */
      logotipos: conArte.map(({ ficha, arte, proceso }, i) => ({
        ficha,
        /* El alta para el NT, lista para mandarse cuando haya endpoint. */
        altaNT: typeof altasNT[i] === "object" ? altasNT[i] : null,
        arte: arte.estado === "vector" ? arte.arte : null,
        /* Lo que llegó, cómo quedó y cómo se va a bordar: la sección de la
         * transformación lo imprime; sin proceso, lo dice con una línea. */
        proceso,
      })),
      evidencia,
      consentimiento,
      firmaPng: firma,
      trazoSvg: null,
      simulacion: null,
    };
  }, [
    folio,
    e,
    partidas,
    opciones,
    entrega,
    observaciones,
    t,
    paramsFirmados,
    evidencia,
    consentimiento,
    firma,
    conArte,
    altasNT,
  ]);

  if (folio) {
    return (
      <ComprobanteLevantado
        folio={folio}
        conArte={conArte}
        altasNT={altasNT}
        entradaDelPdf={entradaDelPdf}
        onSiguienteCliente={onSiguienteCliente}
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <header>
        {/* El interruptor va en la fila del título, a la derecha, solo con
         * bordado. Copia con la lógica de siempre (`bordado-para-todas.ts`). */}
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <h2 className="mt-1 font-display text-3xl font-semibold text-foreground sm:text-4xl">
            {hayBordado ? "Revisa tu bordado y cierra" : "Revisa y cierra"}
          </h2>
          {hayBordado && <InterruptorTodasLasFamilias />}
        </div>
        <p className="mt-1.5 max-w-lg text-sm text-muted-foreground">
          {hayBordado
            ? "Todo en una sola pantalla: lo que se va a bordar, la entrega, la firma y el cierre. Lo que firma el cliente es exactamente esto."
            : "Revisa el desglose con el cliente, define la entrega y levanta el pedido."}
        </p>
      </header>

      {/* La firma se cae cuando cambia lo que el cliente vio (store). Se dice
       * en mostrador para que se vuelva a generar, firmar y confirmar. */}
      {avisoFirmaCaida && (
        <p
          role="status"
          className="mt-4 rounded-xl border border-warning bg-warning/12 px-3 py-2.5 text-sm leading-snug font-semibold text-warning-foreground"
        >
          {avisoFirmaCaida}
        </p>
      )}

      {avisoAgente && (
        <p
          role="status"
          className="mt-4 rounded-xl border border-warning bg-warning/10 px-3 py-2.5 text-[11px] leading-snug text-warning-foreground"
        >
          <span className="font-bold">{avisoAgente.titulo}.</span> {avisoAgente.detalle}
        </p>
      )}

      {/* BORDADO EN LA MANGA QUE SE RECORTA. Llega al cierre como AVISO, no
       * como bloqueo: el ERP no lo bloquea (`EditorPedido.cs:2112-2130`,
       * `spu_RegionesPrendaPosic_Sel.sql:49-52`). `manga-del-renglon.ts`. */}
      {tallasConCorteEnConflicto(partidas).length > 0 && (
        <p
          role="status"
          data-testid="aviso-corte-de-manga-cierre"
          className="mt-4 rounded-xl border border-warning bg-warning/10 px-3 py-2.5 text-[11px] leading-snug text-warning-foreground"
        >
          <span className="font-bold">Bordado en la manga que se recorta.</span>{" "}
          {AVISO_CORTE_EN_POSICION} (
          {tallasConCorteEnConflicto(partidas)
            .map((x) => `${x.modelo} talla ${x.talla}`)
            .join(", ")}
          )
        </p>
      )}

      {/* Desglose por partida y por talla */}
      <DesglosePartidas onIrBordado={onIrBordado} />

      {/* QUÉ PRENDAS LLEVAN BORDADO, y el mismo para todas, adaptado por
       * familia. Cambiar cualquiera de las dos cosas tira la firma. */}
      <div className="mt-4">
        <BordadoParaTodas onPersonalizar={onIrBordado} />
      </div>

      {/* Servicios del pedido · R24 y R25.
       * No son de la partida: la digitalizacion se cobra una vez por tamano de
       * logotipo en todo el pedido, aunque el mismo logo vaya en cinco prendas. */}
      {servicios.length > 0 && (
        <section className="mt-5 rounded-xl border border-border bg-card p-3.5">
          <h3 className="text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
            Servicios del pedido
          </h3>
          <ul className="mt-2 space-y-1.5">
            {servicios.map((x) => (
              <li key={x.concepto} className="flex justify-between gap-3 text-xs">
                <span className="min-w-0">
                  <span className="font-semibold text-foreground">{x.concepto}</span>
                  {x.detalle.prendas > 1 && (
                    <span className="block text-[11px] text-muted-foreground">
                      Va en {x.detalle.prendas} prendas y se cobra una sola vez: la digitalización
                      es por tamaño de logotipo, no por prenda.
                    </span>
                  )}
                </span>
                <span className="shrink-0 font-bold tabular-nums">{formatoMXN(x.monto)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* R1 · Existencia sin verificar: se declara en el pedido que el cliente
       * revisa, no se descubre al intentar guardar como en el ERP. */}
      {renglonesSinVerificar > 0 && (
        <p className="mt-3 rounded-xl border border-warning bg-warning/10 px-3.5 py-2.5 text-[11px] leading-relaxed text-warning-foreground">
          <span className="font-bold">Existencia sin verificar.</span> No hay conexión con el
          inventario del ERP, así que la disponibilidad de{" "}
          {renglonesSinVerificar === 1 ? "una talla" : `${renglonesSinVerificar} tallas`} de este
          pedido no se pudo consultar. Confírmala con almacén antes de prometer la entrega.
        </p>
      )}

      {/* Entrega */}
      <SeccionEntrega />

      {/* Totales */}
      <SeccionTotales />

      {/* R26 y Facturas/Venta Mostrador · Lo que se cobra hoy y CON QUÉ.
       *
       * Antes aquí había un solo campo, "monto recibido", que no decía cómo se
       * pagó. El ticket del ERP admite varias formas de pago a la vez, cada una
       * con su referencia, y el método de pago (PUE/PPD) no se elige: lo pone
       * el crédito. Ver src/lib/pago.ts */}
      {t.total > 0 && <SeccionCobro cobro={cobro} />}

      {/* Observaciones */}
      <section className="mt-4">
        <button
          type="button"
          onClick={() => setVerObs((v) => !v)}
          className="text-sm font-bold text-primary"
        >
          {verObs ? "Ocultar" : "Ver"} observaciones y aviso legal
        </button>
        {verObs && (
          <textarea
            rows={4}
            value={observaciones}
            onChange={(ev) => setObservaciones(ev.target.value)}
            className="mt-2 w-full resize-y rounded-xl border border-input bg-card px-3 py-2.5 text-sm leading-relaxed outline-none focus:border-primary"
          />
        )}
      </section>

      {/* ── Firma · aquí mismo, no en otra pantalla ──────────────────────
       * Antes el cliente firmaba en una pantalla previa y luego tenía que
       * leer este desglose otra vez y volver a confirmar. Dos lecturas del
       * mismo pedido y dos toques finales, para nada: lo que se firma es
       * exactamente lo que está arriba. La cadena no se comprime —generar,
       * ver, firmar, confirmar siguen siendo cuatro actos— solo se acabó la
       * pantalla de tránsito. */}
      {hayBordado && <SeccionFirma evidenciaFirma={evidenciaFirma} />}

      {/* La cotizacion, cuando el pedido todavia no se puede levantar. */}
      {faltaPedir.length > 0 && faltaCotizar.length === 0 && t.total > 0 && (
        <section className="mt-5 rounded-2xl border border-azure bg-azure-soft p-4">
          <h3 className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-azure uppercase">
            <FileText className="size-3.5" />
            Todavía no es pedido, pero sí es cotización
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-foreground">
            {faltaPedir[0]!.que} Una cotización no pide anticipo ni fecha, y el cliente se la lleva
            con los precios en firme.
          </p>
          {folioCotizacion ? (
            <p className="mt-3 rounded-xl border border-success/40 bg-success/10 px-3 py-2 text-xs font-bold text-success">
              {/* LO QUE HACE DE VERDAD, no lo que haría (auditoría A6). El folio
               * se anota en esta pantalla y nada más: todavía no hay dónde
               * guardar la cotización para retomarla después. */}
              Cotización {folioCotizacion} generada. Imprímesela al cliente con este folio.{" "}
              <span className="font-semibold text-warning-foreground">
                Todavía no se guarda en el sistema: si regresa, el pedido se vuelve a capturar.
              </span>
            </p>
          ) : (
            <button
              type="button"
              onClick={() => setFolioCotizacion(folioSugerido("CT"))}
              className="touch press mt-3 inline-flex items-center gap-2 rounded-xl border-2 border-azure bg-card px-4 text-sm font-bold text-azure"
            >
              <FileText className="size-4" />
              Guardar como cotización
            </button>
          )}
        </section>
      )}

      <BarraCierre
        onAtras={onAtras}
        impedimentos={impedimentos}
        faltaStock={faltaStock}
        sinPrecioLogo={sinPrecioLogo}
        regaladas={regaladas}
        bordadoImposible={bordadoImposible}
        sin3D={sin3D}
        faltaDigi={faltaDigi}
      />
    </div>
  );
}
