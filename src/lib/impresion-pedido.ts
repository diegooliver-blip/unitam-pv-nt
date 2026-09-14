import type { Encabezado, Entrega, Partida } from "@/lib/calculo";
import { bordadosDeRenglon } from "@/lib/calculo";
import { partirFolio } from "@/lib/folio";

/* La hoja que sale de la impresora · módulos ImpresionPedidos y AuditarPedido
 * del ERP (leídos el 2026-09-14).
 *
 * POR QUÉ EXISTE ESTE ARCHIVO. R27 dice que el pedido se imprime y se revisa
 * con el cliente en mostrador antes de que se vaya. La plataforma ya tiene su
 * hoja (`src/components/DocumentoPedido.tsx`), pero esa hoja se diseñó a partir
 * de lo que contaron las colaboradoras: **nunca se había leído el módulo del
 * ERP que decide qué lleva ese papel**. Este archivo es esa lectura.
 *
 * QUÉ SE ROMPE SIN ESTO. El papel del ERP no es un resumen de cortesía: es la
 * orden de trabajo. Con él, almacén sabe qué surtir, bordado sabe dónde va cada
 * logo, y quien audita sabe contra qué contar antes de que la caja salga. Si a
 * nuestra hoja le falta un campo que allá sí va, el cliente firma un
 * comprobante incompleto y el taller trabaja a ciegas: el bordado se pone del
 * lado equivocado, la caja se va sin dirección, y nadie puede probar qué se
 * acordó.
 *
 * TRES COSAS QUE ESTE ARCHIVO HACE:
 *
 *  1. Cataloga campo por campo lo que lleva el papel del ERP y marca cuáles
 *     NO lleva el nuestro (`CAMPOS_HOJA_ERP`, `faltantesDeLaHoja`). Esa
 *     comparación es el valor de todo el trabajo.
 *  2. Traduce las reglas de impresión y reimpresión que se pueden hacer ya:
 *     cuándo se puede imprimir, cómo se arma el código de barras, cómo se
 *     normaliza el folio para volver a sacar el papel.
 *  3. Traduce lo que el ERP revisa de un pedido antes de darlo por bueno
 *     (AuditarPedido): peso del contenedor, procesos por los que tuvo que
 *     pasar, y cuándo el auditado está completo.
 *
 * BRECHAS DECLARADAS, para que nadie las descubra tarde:
 *
 *  a. El diseño visual del reporte (`Reportes.ImpresionPedidos.RptPedido`) NO
 *     está en la copia del ERP que tenemos. Se conoce **qué datos** recibe la
 *     hoja —el DTO `Pedido` y sus hijos, que sí están— pero no el orden exacto
 *     de los bloques ni cuántas copias salen por impresión. Eso sigue
 *     pendiente de ver en papel.
 *  b. La plataforma no lleva contador de impresiones por pedido. El ERP lo
 *     guarda y lo estampa en el papel ("1 a. vez"), y lo mete en el código de
 *     barras. Aquí las funciones lo reciben por parámetro; de dónde sale ese
 *     número es un hueco.
 *  c. El ERP imprime cantidad surtida, por surtir, asignada y ubicación de
 *     almacén por renglón. Nosotros no tenemos feed de inventario ni de
 *     surtido (ver `src/lib/existencia.ts`): esas columnas no se estiman.
 *  d. El ERP imprime la lista de nombres bordados con su departamento, su
 *     color de hilo y su tipo de letra. La `Partida` de la plataforma no lleva
 *     lista de nombres. No se inventa.
 */

/* ── 1. Qué lleva el papel del ERP, y qué le falta al nuestro ────────────── */

/** Un campo del papel del ERP, comparado contra el nuestro. */
export type CampoHoja = {
  clave: string;
  /** Qué es, dicho como se dice en el mostrador. */
  que: string;
  /** Dónde está en el ERP: archivo y línea. */
  evidencia: string;
  /** ¿Nuestra hoja (`DocumentoPedido.tsx`) ya lo imprime? */
  enNuestraHoja: boolean;
  /** Qué se rompe cuando el papel sale sin esto. */
  seRompe: string;
  /** Cuando la plataforma ni siquiera tiene el dato: qué falta para tenerlo.
   * Vacío significa que el dato ya existe y solo falta imprimirlo. */
  brecha: string;
  /** ¿Este pedido en concreto trae algo que imprimir en este campo?
   * Los campos con brecha no la tienen: no hay de dónde sacarlo. */
  tiene?: (d: DatosDeLaHoja) => boolean;
};

/** Lo que hay que tener a la mano para comparar una hoja contra la del ERP. */
export type DatosDeLaHoja = {
  encabezado: Encabezado;
  partidas: Partida[];
  entrega: Entrega;
  /** Las dos banderas del pedido que el ERP estampa en el papel. */
  surtirParcial?: boolean;
  prendasDanadas?: boolean;
};

const lleno = (v: unknown) => String(v ?? "").trim() !== "";

/** Los campos que el papel del ERP lleva y el nuestro no —y los que sí—.
 *
 * Sale del DTO del reporte (`Unitam.Core/ImpresionPedidos/DTO/Reporte/`), que
 * es literalmente lo que la hoja recibe para imprimirse. */
export const CAMPOS_HOJA_ERP: readonly CampoHoja[] = [
  /* — Lo que nuestra hoja ya trae — */
  {
    clave: "folio",
    que: "el folio partido en serie y folio",
    evidencia: "DTO/Reporte/Pedido.cs:128-134 — `this.Serie + this.Folio`",
    enNuestraHoja: true,
    seRompe: "Sin folio nadie puede volver a encontrar el pedido.",
    brecha: "",
  },
  {
    clave: "sucursal",
    que: "la sucursal que levantó el pedido",
    evidencia: "DTO/Reporte/Pedido.cs:12-14 — `Sucursal`, `NombreSuc`, `NumeroSuc`",
    enNuestraHoja: true,
    seRompe: "No se sabe a qué mostrador reclamar.",
    brecha: "",
  },
  {
    clave: "cliente",
    que: "el nombre del cliente y su RFC",
    evidencia: "DTO/Reporte/Pedido.cs:20-22,30 — `NombreCliente`, `IdCliente`, `RFC`",
    enNuestraHoja: true,
    seRompe: "El papel no dice de quién es el pedido.",
    brecha: "",
  },
  {
    clave: "fechaEntrega",
    que: "la fecha comprometida de entrega",
    evidencia: "DTO/Reporte/Pedido.cs:23 — `FechaEntrega`",
    enNuestraHoja: true,
    seRompe: "El cliente vuelve el día que él cree, no el que se acordó.",
    brecha: "",
  },
  {
    clave: "partidas",
    que: "las prendas con su modelo, descripción y talla",
    evidencia: "DTO/Reporte/PedidoItem.cs:24-36 — `Modelo`, `Descripcion`, `Talla`",
    enNuestraHoja: true,
    seRompe: "Sin las prendas y sus tallas no hay nada que surtir ni que cobrar.",
    brecha: "",
  },
  {
    clave: "observaciones",
    que: "las observaciones del pedido",
    evidencia: "DTO/Reporte/Pedido.cs:43 — `Observaciones`",
    enNuestraHoja: true,
    seRompe: "Se pierde la leyenda legal del apartado.",
    brecha: "",
  },

  /* — Lo que falta y el dato YA lo tenemos: se puede cerrar hoy — */
  {
    clave: "ordenCompra",
    que: "la orden de compra del cliente",
    evidencia: "DTO/Reporte/Pedido.cs:24 — `OrdenCompra`",
    enNuestraHoja: false,
    seRompe:
      "El cliente de empresa paga contra su número de orden de compra. Sin él en el papel, " +
      "el pedido llega a su área de cuentas y nadie sabe a qué compra pertenece.",
    brecha: "",
    tiene: (d) => lleno(d.encabezado.ordenCompra),
  },
  {
    clave: "atencionA",
    que: "a nombre de quién llega el paquete",
    evidencia: "DTO/Reporte/Pedido.cs:46 — `AtencionA`",
    enNuestraHoja: false,
    seRompe: "La paquetería llega y no sabe a quién entregar. La caja regresa.",
    brecha: "",
    tiene: (d) => lleno(d.entrega.atencionA),
  },
  {
    clave: "direccionEntrega",
    que: "el domicilio a donde va la mercancía",
    evidencia:
      "DTO/Reporte/Pedido.cs:31-37,44 — `ADDRESS1..3`, `Ciudad`, `CP`, `Estado`, " +
      "`Pais`, `DireccionEntrega`; armados en `Dir1`..`Dir4` (:160-190)",
    enNuestraHoja: false,
    seRompe:
      "Nuestra hoja dice 'Envío a domicilio' y no dice a cuál. El papel que acompaña la caja " +
      "es el que la paquetería lee. Sin dirección impresa, la caja viaja y regresa.",
    brecha: "",
    tiene: (d) => d.entrega.tipo === "DOMICILIO",
  },
  {
    clave: "paqueteria",
    que: "por qué paquetería se manda",
    evidencia: "DTO/Reporte/Pedido.cs:42,48,50 — `Paqueteria`, `IdPaqueteria`, `IMGPaqueteria`",
    enNuestraHoja: false,
    seRompe: "Nadie sabe a qué mensajería entregar la caja en el andén.",
    brecha: "",
    tiene: (d) => d.entrega.tipo === "DOMICILIO" && lleno(d.entrega.paqueteria),
  },
  {
    clave: "posicionDelBordado",
    que: "en qué parte de la prenda va cada logo",
    evidencia:
      "DTO/Reporte/PersonalizacionDetalle.cs:23,27,31 — `Posicion`, `ObsPosicion`, " +
      "`ClavePosicion`; el ERP hasta resalta la posición por color " +
      "(ImpresionPedidosRepository.cs:515-528)",
    enNuestraHoja: false,
    seRompe:
      "ESTE ES EL HUECO MÁS CARO. La plataforma SÍ tiene la posición —es la llave de " +
      "`renglon.elecciones`— y la hoja la tira: solo imprime 'talla: nombre del logo'. " +
      "Bordado recibe un papel que dice qué logo va y no dónde. Un logo bordado en el " +
      "lado equivocado no se despinta: se pierde la prenda.",
    brecha: "",
    tiene: (d) =>
      d.partidas.some((p) =>
        p.renglones.some(
          (r) => bordadosDeRenglon(r).length > 0 && Object.keys(r.elecciones).length > 0,
        ),
      ),
  },
  {
    clave: "tamanoDelBordado",
    que: "de qué tamaño va el logo",
    evidencia: "DTO/Reporte/PersonalizacionDetalle.cs:34 — `ClaveTamLogotipo`",
    enNuestraHoja: false,
    seRompe: "El mismo logo a dos tamaños son dos trabajos distintos y dos precios distintos.",
    brecha: "",
    tiene: (d) => d.partidas.some((p) => p.renglones.some((r) => bordadosDeRenglon(r).length > 0)),
  },
  {
    clave: "tecnicaDelBordado",
    que: "con qué técnica se personaliza (bordado, vinil, serigrafía)",
    evidencia: "DTO/Reporte/PersonalizacionDetalle.cs:33,35 — `SerigrafiaVinil`, `TipoLogotipo`",
    enNuestraHoja: false,
    seRompe: "Cada técnica la hace un área distinta. Sin ella, el pedido no se encamina.",
    brecha: "",
    tiene: (d) => d.partidas.some((p) => p.renglones.some((r) => bordadosDeRenglon(r).length > 0)),
  },
  {
    clave: "mangaCorta",
    que: "la marca MC de las prendas que se recortan de manga",
    evidencia:
      'ImpresionPedidosRepository.cs:635-638 — `item.MangaCorta = mc == "S" ? "MC" : null`',
    enNuestraHoja: false,
    seRompe:
      "El recorte de manga es mano de obra que alguien tiene que hacer antes de entregar. " +
      "Si no viene marcado en el papel, la prenda sale con la manga original.",
    brecha: "",
    tiene: (d) =>
      d.partidas.some((p) => p.mc || p.renglones.some((r) => r.manga === "Corta" || r.recorte)),
  },
  {
    clave: "surtirParcial",
    que: "si el pedido se puede entregar por partes",
    evidencia: "DTO/Reporte/Pedido.cs:25 — `SurtirParcial`",
    enNuestraHoja: false,
    seRompe:
      "Almacén no sabe si puede mandar lo que ya tiene o si tiene que esperar a completarlo.",
    brecha: "",
    tiene: (d) => d.surtirParcial === true,
  },
  {
    clave: "prendasDanadas",
    que: "si el pedido incluye prendas dañadas",
    evidencia: "DTO/Reporte/Pedido.cs:27 — `PrendasDanadas`",
    enNuestraHoja: false,
    seRompe:
      "Se reclama como defecto de fábrica algo que el cliente aceptó dañado y con descuento.",
    brecha: "",
    tiene: (d) => d.prendasDanadas === true,
  },

  /* — Lo que falta y el dato TAMPOCO lo tenemos: brecha declarada — */
  {
    clave: "numeroImpresion",
    que: "cuántas veces se ha impreso este pedido ('1 a. vez', '2 a. vez')",
    evidencia: 'DTO/Reporte/Pedido.cs:144-150 — `NumeroImpresion + " a. vez"`',
    enNuestraHoja: false,
    seRompe:
      "Dos papeles idénticos del mismo pedido circulando a la vez: el taller no sabe cuál " +
      "es el bueno y se surte dos veces.",
    brecha: "contador de impresiones por pedido; la plataforma no lo lleva",
  },
  {
    clave: "codigoBarras",
    que: "el código de barras que escanea producción",
    evidencia: 'DTO/Reporte/Pedido.cs:269-275 — `Serie + NumeroPedido + "-" + NumeroImpresion`',
    enNuestraHoja: false,
    seRompe:
      "Todo el seguimiento del pedido en el taller se hace escaneando ese código. Sin él, " +
      "el papel no entra al flujo de producción.",
    brecha: "el contador de impresiones (ver campo anterior); el folio ya lo tenemos",
  },
  {
    clave: "fechaGeneracion",
    que: "la fecha en que se levantó el pedido",
    evidencia: "DTO/Reporte/Pedido.cs:19 — `FechaGen`",
    enNuestraHoja: false,
    seRompe:
      "Nuestra hoja estampa la fecha del momento de imprimir. Una reimpresión de un pedido " +
      "de hace un mes sale fechada hoy, y el papel deja de probar cuándo se acordó.",
    brecha: "el encabezado del pedido no guarda fecha de captura",
  },
  {
    clave: "cantidadesDeSurtido",
    que: "cuánto se pidió, cuánto se surtió, cuánto falta y cuánto se asignó",
    evidencia:
      "DTO/Reporte/PedidoItem.cs:31-34 — `CantidadPedida`, `CantidadSurtida`, " +
      "`CantidadPorSurtir`, `CantidadAsignada`",
    enNuestraHoja: false,
    seRompe:
      "El papel del ERP es también la lista de surtido. El nuestro solo dice lo pedido, " +
      "así que no sirve para contra qué contar en almacén.",
    brecha: "feed de surtido e inventario; ver src/lib/existencia.ts",
  },
  {
    clave: "ubicacion",
    que: "en qué ubicación del almacén está cada artículo",
    evidencia: "DTO/Reporte/PedidoItem.cs:27 — `Ubicacion`",
    enNuestraHoja: false,
    seRompe: "Quien surte camina el almacén buscando en vez de ir directo.",
    brecha: "catálogo de ubicaciones de almacén; no lo tenemos",
  },
  {
    clave: "nombresBordados",
    que: "la lista de nombres y departamentos bordados, con su color de hilo y su letra",
    evidencia:
      "DTO/Reporte/PedidoItemNombre.cs:22-32 — `Nombre`, `Paquete`, `ColorNombre`, " +
      "`LetraNombre`; se arman hasta tres renglones (nombre, departamento y texto3) en " +
      "ImpresionPedidosRepository.cs:676-730",
    enNuestraHoja: false,
    seRompe:
      "Un pedido escolar de 200 prendas lleva 200 nombres. Sin la lista impresa, bordado no " +
      "tiene de dónde leerlos y el cliente no puede revisar la ortografía antes de bordar.",
    brecha: "la Partida de la plataforma no lleva lista de nombres por pieza",
  },
  {
    clave: "autorizacionDelLogo",
    que: "si el logo de cada partida está autorizado",
    evidencia: "DTO/Reporte/PersonalizacionDetalle.cs:29 — `Autorizado`",
    enNuestraHoja: false,
    seRompe: "Se manda a bordar un arte que el cliente todavía no aprobó.",
    brecha: "el estado de autorización no viaja dentro de la Elección de la partida",
  },
  {
    clave: "complementoDePedido",
    que: "que este pedido es complemento de otro",
    evidencia: 'DTO/Reporte/Pedido.cs:192-236 — `"Complemento del pedido " + Complementos`',
    enNuestraHoja: false,
    seRompe: "Se entrega el complemento como si fuera el pedido entero y falta lo demás.",
    brecha: "la plataforma no encadena pedidos padre e hijo",
  },
  {
    clave: "tipoDeArreglo",
    que: "que la prenda lleva arreglo de cinta o de parche",
    evidencia: "DTO/Reporte/Pedido.cs:238-265 — `ArregloDesc`",
    enNuestraHoja: false,
    seRompe: "El arreglo es mano de obra aparte; sin marcarlo, la prenda sale sin hacer.",
    brecha: "la plataforma no distingue parche de cinta en la partida",
  },
  {
    clave: "propiedadDeCliente",
    que: "que hay prendas que trajo el cliente",
    evidencia:
      "ImpresionPedidosRepository.cs:118-133 — SKU que contiene `PROPCLI`; y " +
      "DTO/Reporte/PedidoItem.cs:29 — `SkuRelacionado`",
    enNuestraHoja: false,
    seRompe:
      "Una prenda del cliente que se daña bordando no se repone del inventario: es suya. " +
      "El taller tiene que saberlo antes de tocarla.",
    brecha: "la plataforma no marca prendas propiedad del cliente",
  },
  {
    clave: "correosDelCliente",
    que: "todos los correos a los que se avisa del pedido",
    evidencia: 'ImpresionPedidosRepository.cs:849-861 — `string.Join(", ", correos)`',
    enNuestraHoja: false,
    seRompe: "Solo imprimimos un correo; el ERP imprime la lista de destinatarios del aviso.",
    brecha: "la plataforma guarda un correo por cliente, no una lista de destinatarios",
  },
  {
    clave: "nombreDelAgente",
    que: "el nombre de quien atendió, no solo su clave",
    evidencia: "DTO/Reporte/Pedido.cs:21 — `NombreAgente`",
    enNuestraHoja: false,
    seRompe: "El cliente vuelve preguntando por una clave que nadie reconoce.",
    brecha: "catálogo de agentes con su nombre; no está en datos-reales",
  },
  {
    clave: "totalDeCajas",
    que: "en cuántas cajas va el pedido",
    evidencia: "DTO/Reporte/Pedido.cs:49 — `Cajas`",
    enNuestraHoja: false,
    seRompe: "El cliente recibe 2 de 3 cajas y firma de conformidad sin saberlo.",
    brecha: "la plataforma no arma contenedores",
  },
] as const;

/** Los campos del papel del ERP que el nuestro no imprime **y para los que este
 * pedido sí trae contenido**. Esto es lo que hoy se pierde en la impresora. */
export function faltantesDeLaHoja(datos: DatosDeLaHoja): CampoHoja[] {
  return CAMPOS_HOJA_ERP.filter((c) => !c.enNuestraHoja && c.tiene !== undefined && c.tiene(datos));
}

/** Los campos que faltan porque la plataforma todavía no tiene el dato.
 * No se estiman ni se rellenan: se declaran. */
export function brechasDeLaHoja(): CampoHoja[] {
  return CAMPOS_HOJA_ERP.filter((c) => !c.enNuestraHoja && c.brecha !== "");
}

/** Lo que se le dice a quien va a imprimir, antes de que el cliente firme. */
export function avisoDeHojaIncompleta(datos: DatosDeLaHoja): string {
  const faltan = faltantesDeLaHoja(datos);
  if (faltan.length === 0) return "";
  const lista = faltan.map((f) => f.que);
  const ultimo = lista.pop()!;
  const texto = lista.length > 0 ? `${lista.join(", ")} y ${ultimo}` : ultimo;
  return (
    `Este pedido tiene datos que el papel todavía no imprime: ${texto}. ` +
    `Revísalos en voz alta con el cliente antes de que firme.`
  );
}

/* ── 2. El número de impresión y el código de barras ─────────────────────── */

/* El ERP cuenta cuántas veces se imprimió cada pedido y lo estampa en el papel.
 * La vista preliminar NO cuenta: solo la impresión de verdad incrementa
 * (`ImpresionPedidosRepository.cs:82-88`, `if (esImpresion) numImp++`).
 *
 * POR QUÉ IMPORTA. Dos papeles idénticos del mismo pedido son dos órdenes de
 * trabajo para el taller. El número es lo único que distingue el original de la
 * copia, y por eso también va dentro del código de barras: cada reimpresión
 * tiene su propio código y el escaneo no se confunde. */

/** Cómo se lee el número de impresión en el papel. Literal del ERP. */
export function leyendaNumeroImpresion(numeroImpresion: number): string {
  return `${Math.max(0, Math.trunc(numeroImpresion))} a. vez`;
}

/** El siguiente número de impresión. Una vista preliminar no consume número. */
export function siguienteNumeroImpresion(actual: number, esImpresionReal: boolean): number {
  const n = Math.max(0, Math.trunc(actual));
  return esImpresionReal ? n + 1 : n;
}

/** El código de barras del papel: serie + folio sin ceros a la izquierda +
 * guion + número de impresión (`Pedido.cs:269-275`, con `NumeroPedido` que es
 * `Convert.ToInt32(Folio)` en `:136-142`).
 *
 * Devuelve cadena vacía si el folio no es un folio: no se inventa un código. */
export function codigoBarrasPedido(folio: string, numeroImpresion: number): string {
  const p = partirFolio(folio);
  if (!p) return "";
  const numero = Number(p.folio);
  if (!Number.isFinite(numero)) return "";
  return `${p.serie}${numero}-${Math.max(0, Math.trunc(numeroImpresion))}`;
}

/* ── 3. Cuándo se puede imprimir y cuándo se puede volver a imprimir ─────── */

/* El ERP no imprime cualquier pedido. Pone dos candados en la primera impresión
 * (`UscImpresionPedidos.cs:223-250`) y otros dos en la reimpresión
 * (`UscReimpresionPedidos.cs:138-159`).
 *
 * POR QUÉ. El papel impreso es la orden que echa a andar el taller. Imprimirlo
 * antes de que el arte esté autorizado significa bordar algo que el cliente
 * todavía puede rechazar, y ese bordado ya no se quita. */

/** Las tres marcas de logo con las que el ERP deja imprimir
 * (`UscImpresionPedidos.cs:223`). */
export const LOGO_AUTORIZADO_PARA_IMPRIMIR = ["SI", "YA", "EX"] as const;

/** El estatus de pedido con el que el ERP bloquea la impresión
 * (`ImpresionPedidosEditor.cs:112-123`). */
export const ESTATUS_QUE_BLOQUEA_IMPRESION = "A";

export type EstadoDeImpresion = {
  /** Marca de autorización del logo del pedido: SI, YA, EX, NO… */
  logoAutorizado: string;
  /** Estatus del pedido tal como lo devuelve el ERP. */
  estatus: string;
};

export function puedeImprimirse(e: EstadoDeImpresion): boolean {
  const marca = e.logoAutorizado.trim().toUpperCase();
  const autorizado = (LOGO_AUTORIZADO_PARA_IMPRIMIR as readonly string[]).includes(marca);
  const bloqueado = e.estatus.trim().toUpperCase() === ESTATUS_QUE_BLOQUEA_IMPRESION;
  return autorizado && !bloqueado;
}

export function motivoNoImprime(e: EstadoDeImpresion): string {
  if (puedeImprimirse(e)) return "";
  const marca = e.logoAutorizado.trim().toUpperCase();
  if (!(LOGO_AUTORIZADO_PARA_IMPRIMIR as readonly string[]).includes(marca)) {
    return (
      "El logo de este pedido todavía no está autorizado, así que el papel no puede salir. " +
      "Un bordado que el cliente no aprobó no se quita de la prenda."
    );
  }
  return "Este pedido está en un estatus que no admite impresión. Consúltalo antes de seguir.";
}

export type EstadoDeReimpresion = {
  /** ¿Todos los logotipos del pedido están autorizados?
   * El ERP lo pregunta al servidor: `Usp_ValidaReimpPedidos` devuelve 1 cuando NO. */
  logotiposAutorizados: boolean;
  /** Un pedido abierto se está editando: no se reimprime
   * (`UscReimpresionPedidos.cs:146,158`). */
  pedidoAbierto: boolean;
};

export function puedeReimprimirse(e: EstadoDeReimpresion): boolean {
  return e.logotiposAutorizados && !e.pedidoAbierto;
}

export function motivoNoReimprime(e: EstadoDeReimpresion): string {
  if (!e.logotiposAutorizados) {
    return "No se puede reimprimir: el pedido tiene logotipos sin autorizar.";
  }
  if (e.pedidoAbierto) {
    return "El pedido está abierto ahora mismo. Ciérralo y vuelve a intentar la impresión.";
  }
  return "";
}

/* ── 4. El folio con el que se pide una reimpresión ──────────────────────── */

/* Para volver a sacar el papel, el ERP pide tres cosas por separado: sucursal,
 * serie y folio (`Spu_ImpresionPedidos_Rpt.cs:14-17`). Y normaliza el folio
 * rellenándolo con ceros a la izquierda hasta quince dígitos
 * (`UscReimpresionPedidos.cs:111-112`, `string.Format("{0:000000000000000}")`).
 * El campo además solo acepta dígitos (`:81-98`).
 *
 * POR QUÉ. La trabajadora teclea "123" porque es lo que ve en el papel, y la
 * base guarda "000000000000123". Sin el relleno no encuentra nada y concluye
 * que el pedido se perdió. */

/** Los dígitos que el ERP le exige al folio, sin contar la serie. */
export const DIGITOS_FOLIO = 15;

/** El folio tal como el ERP lo manda a buscar: solo dígitos, rellenado a 15. */
export function folioParaReimprimir(folio: string): string {
  const soloDigitos = folio.replace(/\D/g, "");
  if (soloDigitos === "") return "";
  return soloDigitos.replace(/^0+/, "").padStart(DIGITOS_FOLIO, "0");
}

export type PedidoParaReimprimir = { sucursal: string; serie: string; folio: string };

/** Parte un folio completo en lo que el ERP pide para reimprimir.
 *
 * La sucursal sale de la serie: el ERP la busca en el catálogo del usuario
 * (`UscReimpresionPedidos.cs:63-79`) y si no la encuentra rechaza la captura
 * con "Capture una serie correcta". Aquí se recibe resuelta. */
export function pedidoParaReimprimir(folio: string, sucursal: string): PedidoParaReimprimir | null {
  const p = partirFolio(folio);
  if (!p) return null;
  return { sucursal, serie: p.serie, folio: folioParaReimprimir(p.folio) };
}

/* ── 5. Los bloques que el ERP arma para el papel ────────────────────────── */

/* El ERP no imprime los campos crudos: los junta en renglones. Se copian tal
 * cual para que el papel nuevo se lea igual que el viejo, que es el que las
 * colaboradoras y el taller llevan años leyendo. */

/** El domicilio fiscal en los cuatro renglones del ERP (`Pedido.cs:160-190`).
 *
 * Ojo con el renglón 1: el ERP mete el RFC ahí, no en el bloque del cliente. */
export function direccionFiscalImpresa(d: {
  rfc: string;
  calle: string;
  ciudad: string;
  estado: string;
  codigoPostal: string;
  pais: string;
  referencia: string;
}): string[] {
  return [
    `RFC: ${d.rfc}`,
    `${d.calle} ${d.ciudad}`.trim(),
    `${d.estado} ${d.codigoPostal}`.trim(),
    `${d.pais} ${d.referencia}`.trim(),
  ];
}

/** El rótulo del pedido complemento (`Pedido.cs:223-236`).
 * Vacío cuando el pedido no es complemento de nadie. */
export function textoComplemento(padre: string, hijo: string): string {
  const complementos = `${padre}${hijo}`;
  return complementos === "" ? "" : `Complemento del pedido ${complementos}`;
}

/** El rótulo del arreglo (`Pedido.cs:241-265`). Texto literal del ERP. */
export function descripcionArreglo(cinta: boolean, parche: boolean): string {
  if (cinta && parche) return "ARREGLO DE CINTA  Y  PARCHE";
  if (cinta) return "ARREGLO DE CINTA";
  if (parche) return "ARREGLO DE PARCHE";
  return "";
}

/** Las posiciones que el ERP resalta en la observación del bordado
 * (`ImpresionPedidosRepository.cs:517-523`).
 *
 * El ERP les pone color para que no se confundan de lado. Aquí se devuelven
 * como marcas, no como color: los colores salen de tokens.css, no de aquí. */
export const POSICIONES_RESALTADAS = [
  "IZQUIERDO CENTRADO",
  "DERECHO CENTRADO",
  "MANGA IZQUIERDA",
  "MANGA DERECHA",
  "LADO IZQUIERDO",
  "LADO DERECHO",
  "CENTRADO",
] as const;

/** La observación de posición como la imprime el ERP: en mayúsculas y con el
 * prefijo "Obs: " (`ImpresionPedidosRepository.cs:516,528`). */
export function observacionDePosicion(observacion: string): string {
  return `Obs: ${observacion.toUpperCase()}`;
}

/** Qué posiciones nombra esa observación, para poder resaltarlas.
 *
 * Se revisan de la más específica a la más general, igual que el ERP: allá
 * "IZQUIERDO CENTRADO" se sustituye DESPUÉS de "CENTRADO" justamente para que
 * gane la frase larga (`:522-523`). Un logo "IZQUIERDO CENTRADO" marcado solo
 * como "CENTRADO" va al centro del pecho en vez de al lado. */
export function posicionesResaltadas(observacion: string): string[] {
  const texto = observacion.toUpperCase();
  const out: string[] = [];
  let restante = texto;
  for (const pos of POSICIONES_RESALTADAS) {
    if (restante.includes(pos)) {
      out.push(pos);
      restante = restante.split(pos).join(" ");
    }
  }
  return out;
}

/* ── 6. Qué se revisa de un pedido antes de darlo por bueno ──────────────── */

/* Módulo AuditarPedido. Auditar es contar la caja contra el papel antes de que
 * salga: se escanea el contenedor, luego cada pieza, y el pedido no se cierra
 * mientras quede variación.
 *
 * POR QUÉ IMPORTA AQUÍ. Es la última revisión antes de que la mercancía se vaya.
 * Todo lo que el papel no diga, la auditoría no lo puede comprobar. */

/** Los tres procesos por los que un pedido con retrabajo tiene que haber pasado
 * (`UscGridPedidosCntdorref.cs:791-884`). La clave es la que trae el
 * contenedor; el nombre es el que sale en el aviso. */
export const PROCESOS_DE_RETRABAJO = [
  ["ARRE", "ARREGLOS"],
  ["BORD", "BORDADOS"],
  ["SERI", "SERIGRAFÍA"],
] as const;

export type MovimientosDeRetrabajo = {
  entroArreglos: number;
  salioArreglos: number;
  entroBordados: number;
  salioBordados: number;
  entroSerigrafia: number;
  salioSerigrafia: number;
};

/** Un contenedor del pedido, como lo ve quien audita. */
export type ContenedorAuditado = {
  contenedor: string;
  /** Piezas que debería traer. */
  articulos: number;
  /** Piezas que faltan por contar. Cero significa contenedor completo. */
  variacion: number;
  /** Los procesos por los que pasó, separados por coma: "BORD,ARRE". */
  retrabajos: string;
  /** Kilos. */
  peso: number;
  /** Id de paquetería del ERP. */
  paqueteria: number;
};

/** Qué le falta al pedido para poder darse por auditado, en procesos.
 *
 * El ERP lo revisa por proceso: si algún contenedor trae retrabajo de bordados,
 * el pedido tuvo que haber entrado Y salido de bordados. Si no, avisa. */
export function faltaParaAuditar(
  contenedores: ContenedorAuditado[],
  m: MovimientosDeRetrabajo,
): string[] {
  const entradas: Record<string, [number, number]> = {
    ARRE: [m.entroArreglos, m.salioArreglos],
    BORD: [m.entroBordados, m.salioBordados],
    SERI: [m.entroSerigrafia, m.salioSerigrafia],
  };

  const out: string[] = [];
  for (const [clave, nombre] of PROCESOS_DE_RETRABAJO) {
    const hay = contenedores.some((c) => c.retrabajos.includes(clave));
    if (!hay) continue;
    const par = entradas[clave];
    if (!par) continue;
    const [entro, salio] = par;
    if (entro === 0) out.push(`El pedido no ha entrado a ${nombre}`);
    if (salio === 0) out.push(`El pedido no ha salido de ${nombre}`);
  }
  return out;
}

/** El aviso que ve quien audita, ya redactado. */
export function motivoAuditoriaIncompleta(faltan: string[]): string {
  if (faltan.length === 0) return "";
  return (
    `${faltan.join(". ")}. Si la mercancía sale sin haber pasado por ahí, el cliente recibe ` +
    `prendas sin bordar y el pedido regresa completo.`
  );
}

/** El auditado está completo cuando no queda ninguna pieza por contar
 * (`UscAuditarContenedores.cs:132-136,237-241`). */
export function auditadoCompleto(contenedores: ContenedorAuditado[]): boolean {
  return contenedores.length > 0 && contenedores.every((c) => c.variacion === 0);
}

/** El ERP de pedidos generales se conforma con que al menos un contenedor esté
 * contado completo (`UscAuditarContenedores.cs:190-194`). */
export function hayAlMenosUnContenedorAuditado(contenedores: ContenedorAuditado[]): boolean {
  return contenedores.length > 0 && contenedores.some((c) => c.variacion === 0);
}

/* El tope de peso. El ERP pinta de amarillo el contenedor que pasa de 23.300 kg
 * cuando va por la paquetería 1, y no deja continuar sin que un usuario
 * autorizado lo libere con contraseña
 * (`UscGridPedidosCntdorref.cs:919`, `UscAutorizaAuditado.cs:34`).
 *
 * POR QUÉ. Es el límite que la paquetería cobra distinto —o rechaza—. Una caja
 * de 25 kg que se manda igual llega con sobrecosto o no llega. */

/** Kilos. Límite literal del ERP. */
export const PESO_MAXIMO_CONTENEDOR = 23.3;

/** La paquetería a la que el ERP le aplica el tope. */
export const PAQUETERIA_CON_TOPE_DE_PESO = 1;

export function sobrepasaPeso(c: ContenedorAuditado): boolean {
  return c.peso > PESO_MAXIMO_CONTENEDOR && c.paqueteria === PAQUETERIA_CON_TOPE_DE_PESO;
}

export function contenedoresConSobrepeso(contenedores: ContenedorAuditado[]): string[] {
  return contenedores.filter(sobrepasaPeso).map((c) => c.contenedor);
}

export function motivoSobrepeso(contenedores: ContenedorAuditado[]): string {
  const pasados = contenedoresConSobrepeso(contenedores);
  if (pasados.length === 0) return "";
  const cuales = pasados.join(", ");
  const plural = pasados.length === 1 ? "esta caja pasa" : "estas cajas pasan";
  return (
    `No se puede seguir con el auditado: ${plural} de ${PESO_MAXIMO_CONTENEDOR} kg (${cuales}). ` +
    `Repártela antes de mandarla o pide autorización.`
  );
}
