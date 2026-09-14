import type { Entrega, Partida } from "@/lib/calculo";
import { faltaDomicilio } from "@/lib/domicilio";
import { CP_VALIDO } from "@/lib/sat";

/* Paquetería · módulos Paqueterias, PaqueteriasSucursal, GuiasPedidos,
 * GuiasPaqueterias y GuiasAdicionales del ERP (leídos el 2026-09-14).
 *
 * POR QUÉ EXISTE ESTE ARCHIVO. `src/lib/domicilio.ts` ya impide que salga una
 * caja sin dirección completa. Eso cubre la mitad del problema. La otra mitad
 * es todo lo que el ERP sí hace y la plataforma todavía no:
 *
 *   · Elegir transportista de verdad. Hoy el selector de paquetería arranca en
 *     "TIENDA" y nadie obliga a cambiarlo aunque la entrega sea a domicilio.
 *     Un pedido a domicilio con paquetería "TIENDA" es un pedido que nadie
 *     recoge: se queda en el mostrador esperando a un camión que no fue
 *     contratado.
 *   · Contar cajas. El ERP divide el peso del pedido entre lo que cabe en una
 *     caja de esa paquetería y cobra tantos fletes como cajas salgan
 *     (`UscComentariosEdit.cs:457`). Sin esa cuenta se cobra un flete y se
 *     mandan tres cajas, y las otras dos las paga la sucursal.
 *   · Mirar el peso contra el límite. Una caja pasada de peso la rechazan en
 *     el mostrador de la paquetería y regresa.
 *   · Mirar el código postal contra la cobertura. Un CP sin cobertura es una
 *     guía que se genera, se paga, viaja y vuelve.
 *   · Escribir bien el número de guía. Cada paquetería tiene su formato y el
 *     ERP lo verifica tecla por tecla (`UscAsignarGuiasOtrasPaqueterias.cs:205`).
 *     Una guía mal tecleada es una caja que existe físicamente y no existe en
 *     el sistema.
 *
 * Todo esto se paga dos veces: el flete de ida, el flete de vuelta, y el
 * cliente esperando el doble. Por eso vale la pena que la pantalla lo pregunte
 * antes y no la llamada del cliente después.
 *
 * ── BRECHAS DECLARADAS ───────────────────────────────────────────────────
 *
 * 1. NO TENEMOS LA TABLA DE PESOS POR PAQUETERÍA. El ERP la guarda en
 *    `spu_PaqueteriasPeso` con un renglón por paquetería y caja
 *    (`Unitam.Core/Paqueterias/DTO/PaqueteriaPeso.cs:12-16`: Caja, PesoCaja,
 *    PesoLimite, en gramos; el repositorio los divide entre 1000 al leerlos,
 *    `PaqueteriasComboRepository.cs:29-30`). En `datos-reales/` no está. Aquí
 *    se implementa la ARITMÉTICA —que es idéntica a la del ERP— y se deja el
 *    dato como parámetro. Sin los límites, `cajasNecesarias` devuelve `null` y
 *    la pantalla lo declara en vez de inventar un número.
 *
 * 2. NO TENEMOS EL PESO POR PRENDA. El ERP lo saca del campo `itemshwt` del
 *    catálogo de artículos, en GRAMOS, y arma el peso del pedido como
 *    `suma(itemshwt × cantidad) / 1000`
 *    (`ListadoPedidosRepository.cs:115-116` y `:294`). Ese campo no está en
 *    `datos-reales/`. Por eso `Totales.pesoKg` sigue en `null` y aquí
 *    `pesoDelPedidoKg` devuelve `null` en cuanto una sola prenda no trae peso:
 *    un peso a medias es peor que ninguno, porque se factura.
 *
 * 3. NO TENEMOS LA TABLA DE COBERTURA DE CÓDIGOS POSTALES. El ERP se la
 *    pregunta al servidor: `Usp_PedidosWeb_ValidaCP` recibe el CP y devuelve
 *    un `CodigoValidacion` y un `Mensaje`
 *    (`Unitam.Core/Paqueterias/DTO/ValidacionCPResponse.cs:5-6`,
 *    `Unitam.Repositories/Paqueterias/CodigosPostalesRepository.cs:11-28`). El
 *    catálogo de qué CP cubre cada paquetería vive en esa base y no lo
 *    tenemos. Aquí se modela el contrato y la cobertura se declara
 *    DESCONOCIDA, con aviso en pantalla. Nunca se afirma que un CP tiene
 *    cobertura sin haberlo preguntado.
 *
 * 4. NO TENEMOS LA PAQUETERÍA ASIGNADA A CADA SUCURSAL. El ERP guarda TRES por
 *    sucursal —la de pedidos, la de stock y la de pedidos de producto
 *    terminado— y las tres son obligatorias
 *    (`UscPaqSucEdit.cs:103-123`, `Spu_ActualizaPaqueteriaSuc.cs:14-17`). Esa
 *    asignación no está en `datos-reales/`.
 *
 * 5. NO TENEMOS EL CATÁLOGO DE CONTENEDORES. Los ids de empaque que el ERP usa
 *    para preseleccionar caja (6 = Bolsa Unitam, 5 = Caja 9, 3 = la grande)
 *    están en el código (`UscInbox.cs:125-136`), pero sus medidas y su
 *    descripción salen de una tabla que no tenemos
 *    (`Unitam.Core/GuiasPedidos/DTO/ContenedoresEnvios.cs:11-17`).
 *
 * ── NOTA DE SEGURIDAD ────────────────────────────────────────────────────
 *
 * La configuración de cada paquetería en el ERP NO es sólo un nombre: incluye
 * credenciales de acceso al servicio de la transportista, con juegos separados
 * para el ambiente de pruebas y el de producción
 * (`Unitam.Core/Paqueterias/DTO/Paqueteria.cs`). Por eso esa configuración vive
 * y se resuelve DEL LADO DEL SERVIDOR: ni un valor ni un nombre de campo de
 * credencial pertenece a este repositorio, ni al bundle que se descarga en la
 * tablet. La pantalla sólo conoce el id y el nombre de la paquetería; quién
 * firma la petición contra la transportista es asunto del servidor.
 */

/* ── 1. Quién es quién ───────────────────────────────────────────────────── */

/** Las paqueterías que el ERP distingue por id, con lo que el código hace con
 * cada una.
 *
 * Los ids no son decorativos: el ERP enciende y apaga botones con ellos
 * (`UscGuiasPedidos.cs:188-190`, `UscGridPedidosEnviados.cs:103-118`) y el
 * combo de "otras paqueterías" se arma filtrando `Id_Paqueteria > 2`
 * (`PaqueteriasComboRepository.cs:24`): Estafeta y DHL tienen servicio que
 * genera la guía; de la 3 en adelante la guía se teclea a mano. */
export const PAQUETERIAS_ERP = [
  { id: 1, nombre: "Estafeta", guiaAutomatica: true },
  { id: 2, nombre: "DHL", guiaAutomatica: true },
  { id: 3, nombre: "Local", guiaAutomatica: false },
  { id: 4, nombre: "Inbox", guiaAutomatica: true },
  { id: 5, nombre: "Vencedor", guiaAutomatica: true },
] as const;

export type IdPaqueteria = (typeof PAQUETERIAS_ERP)[number]["id"];

/** El valor que la plataforma guarda cuando el cliente pasa por su pedido.
 * No es una paquetería: es la ausencia de una. */
export const ENTREGA_EN_TIENDA = "TIENDA";

/** A dónde manda el ERP a rastrear cada guía
 * (`UscGridPedidosEnviados.cs:103-118`). Vencedor e Inbox no aceptan el número
 * en la liga: abren su página y ahí se teclea. */
export const RASTREO: Record<IdPaqueteria, (guia: string) => string> = {
  1: (g) => `http://www.estafeta.com/Tracking/searchByGet/?wayBillType=1&wayBill=${g}`,
  2: (g) => `https://www.logistics.dhl/mx-es/home/tracking/tracking-express.html?tracking-id=${g}`,
  3: () => "",
  4: () => "https://inbox.com.mx/contenido.php",
  5: () => "http://www.grupovencedor.com/rastreo/",
};

/* ── 2. Paquetería y tipo de entrega tienen que decir lo mismo ───────────── */

/* El ERP no deja guardar sin resolverlo: "Seleccione una paquetería o Entrega
 * Local" (`UscCotizacionesEdit.cs:523-527`), y la paquetería viaja pegada a la
 * dirección del pedido (`UscPedidosEdit.cs:807`, donde el flete se calcula con
 * `Direccion.Paqueteria`).
 *
 * DEFECTO QUE ESTO CIERRA. En la plataforma el selector de paquetería incluye
 * "TIENDA" entre las opciones y arranca ahí (`src/lib/cotizacion.ts:135`,
 * `src/lib/pedido-erp.tsx:162`). Marcar entrega a domicilio y no tocar el
 * selector deja un pedido a domicilio sin transportista, y hoy pasa todas las
 * validaciones. */

export type FaltaPaqueteria = { campo: string; que: string };

/** Qué le falta a la entrega del lado del transporte.
 *
 * Incluye lo que ya revisa `faltaDomicilio` —los ocho campos del domicilio— y
 * le suma lo que el ERP pide además: que haya paquetería de verdad cuando no
 * es entrega local, y que no haya paquetería cuando sí lo es. */
export function faltaParaEnviar(entrega: Entrega): FaltaPaqueteria[] {
  const out: FaltaPaqueteria[] = faltaDomicilio(entrega).map((f) => ({
    campo: f.campo,
    que: f.que,
  }));

  const paq = String(entrega.paqueteria ?? "").trim();

  if (entrega.tipo === "DOMICILIO") {
    if (paq === "" || paq.toUpperCase() === ENTREGA_EN_TIENDA) {
      out.push({
        campo: "paqueteria",
        que: "elegir la paquetería que se lo lleva",
      });
    }
  } else if (paq !== "" && paq.toUpperCase() !== ENTREGA_EN_TIENDA) {
    out.push({
      campo: "paqueteria",
      que: `quitar la paquetería ${paq}: el cliente pasa por su pedido a la tienda`,
    });
  }

  return out;
}

/** Lo que se lee en el mostrador cuando algo falta. */
export function motivoParaEnviar(faltan: FaltaPaqueteria[]): string {
  if (faltan.length === 0) return "";
  const lista = faltan.map((f) => f.que);
  const ultimo = lista.pop()!;
  const texto = lista.length > 0 ? `${lista.join(", ")} y ${ultimo}` : ultimo;
  return `Antes de mandarlo falta ${texto}. Una caja mal mandada se paga dos veces y el cliente espera el doble.`;
}

/* ── 3. Cuánto pesa el pedido ────────────────────────────────────────────── */

/* `PesoTotal = itemshwt × Cantidad` por renglón y `PesoTotalKg = suma / 1000`
 * (`ListadoPedidosRepository.cs:115-116`, `:137`, `:294`). El peso está en
 * gramos en el catálogo de artículos y se convierte a kilos una sola vez, al
 * final. Ver brecha 2. */

/** Peso de una prenda, en GRAMOS, tal como lo guarda el ERP. `null` cuando el
 * artículo no lo trae: ese es el estado normal hoy. */
export type PesoPorSku = Record<string, number | null>;

export type PesoDelPedido = {
  /** Kilos del contenido, sin cajas. `null` si falta el peso de alguna prenda. */
  kg: number | null;
  /** Los SKU que no tienen peso registrado. Se nombran, no se rellenan. */
  skuSinPeso: string[];
  /** Vacío cuando el peso es confiable. */
  aviso: string;
};

/** Cuánto pesa lo que va en la caja.
 *
 * Basta que una prenda no traiga peso para que el total deje de servir: se
 * usaría para contar cajas y para declarar el peso a la paquetería, y los dos
 * números acabarían mal. Se devuelve `null` y se dice cuáles faltan. */
export function pesoDelPedidoKg(partidas: Partida[], pesos: PesoPorSku): PesoDelPedido {
  let gramos = 0;
  const sinPeso = new Set<string>();

  for (const p of partidas) {
    for (const r of p.renglones) {
      const g = pesos[r.sku];
      if (g === null || g === undefined) {
        sinPeso.add(r.sku);
        continue;
      }
      gramos += g * r.cantidad;
    }
  }

  const skuSinPeso = Array.from(sinPeso).sort();
  if (skuSinPeso.length > 0) {
    const cuantos =
      skuSinPeso.length === 1
        ? `la prenda ${skuSinPeso[0]}`
        : `${skuSinPeso.length} prendas del pedido`;
    return {
      kg: null,
      skuSinPeso,
      aviso:
        `No se puede calcular el peso del envío porque ${cuantos} no tiene peso registrado. ` +
        `Pésalo en la báscula de la sucursal antes de generar la guía.`,
    };
  }

  return { kg: gramos / 1000, skuSinPeso: [], aviso: "" };
}

/* ── 4. Cuántas cajas y cuánto se declara ────────────────────────────────── */

/* La cuenta del ERP, literal (`UscComentariosEdit.cs:457-462`):
 *
 *   cajas        = techo( pesoTotal / (pesoLimite − pesoCaja) )
 *   pesoDeclarado= pesoTotal + cajas × (pesoCaja + 0.100)
 *   topePaquete  = pesoLimite + 0.100
 *
 * Y el número de fletes a cobrar es exactamente el número de cajas
 * (`EditorPedido.cs:478-498`, `UscPedidosEdit.cs:807-823`).
 *
 * Los 100 gramos que aparecen tres veces son el margen que el ERP se deja
 * para el empaque: la bolsa, la cinta, la etiqueta. No es un redondeo. */

/** Margen de empaque por caja, en kilos. Literal del ERP. */
export const MARGEN_EMPAQUE_KG = 0.1;

/** Lo que aguanta una caja de esta paquetería. Ver brecha 1: hoy no lo
 * tenemos, así que entra como parámetro y puede venir vacío. */
export type LimitesDeCaja = {
  /** Lo que pesa la caja vacía, en kilos. */
  pesoCaja: number;
  /** Lo máximo que la paquetería acepta por caja, en kilos. */
  pesoLimite: number;
};

export type Empaque = {
  /** Cuántas cajas salen. `null` cuando no hay con qué calcularlo. */
  cajas: number | null;
  /** Kilos que se declaran a la paquetería, cajas incluidas. */
  pesoDeclaradoKg: number | null;
  /** Tope por paquete que el ERP muestra en pantalla. */
  topePaqueteKg: number | null;
  /** Cuántos fletes se cobran. Uno por caja. */
  fletes: number | null;
  /** Vacío cuando el cálculo salió completo. */
  aviso: string;
};

const SIN_DATOS: Empaque = {
  cajas: null,
  pesoDeclaradoKg: null,
  topePaqueteKg: null,
  fletes: null,
  aviso: "",
};

/** Cuántas cajas hacen falta y cuánto se declara.
 *
 * Devuelve todo en `null` —con su aviso— cuando falta el peso del pedido o
 * faltan los límites de la paquetería. Un número inventado aquí se convierte
 * en un flete cobrado de menos. */
export function empaqueDelEnvio(
  pesoTotalKg: number | null,
  limites: LimitesDeCaja | null,
): Empaque {
  if (pesoTotalKg === null) {
    return {
      ...SIN_DATOS,
      aviso:
        "Falta el peso del pedido: sin él no se sabe cuántas cajas salen ni cuántos fletes se cobran.",
    };
  }
  if (limites === null) {
    return {
      ...SIN_DATOS,
      aviso:
        "No tenemos registrado cuánto aguanta una caja de esta paquetería. " +
        "Confírmalo con la paquetería antes de cerrar el pedido: si se pasa de peso, la caja regresa.",
    };
  }

  const util = limites.pesoLimite - limites.pesoCaja;
  if (util <= 0) {
    return {
      ...SIN_DATOS,
      aviso:
        "Los pesos registrados de esta paquetería no cuadran: la caja vacía pesa igual o más que el límite. " +
        "Repórtalo, no lo cierres a ojo.",
    };
  }

  const cajas = Math.max(1, Math.ceil(pesoTotalKg / util));
  const pesoDeclaradoKg = pesoTotalKg + cajas * (limites.pesoCaja + MARGEN_EMPAQUE_KG);

  return {
    cajas,
    pesoDeclaradoKg,
    topePaqueteKg: limites.pesoLimite + MARGEN_EMPAQUE_KG,
    fletes: cajas,
    aviso: "",
  };
}

/* ── 5. El código postal, contra la cobertura ────────────────────────────── */

/* El ERP le pregunta al servidor si ese CP se puede atender y se queda con dos
 * cosas: un código de validación y un mensaje para enseñar tal cual
 * (`ValidacionCPResponse.cs:5-6`). Si la consulta no devuelve exactamente un
 * renglón, el repositorio devuelve `null`: ni sí ni no
 * (`CodigosPostalesRepository.cs:24-27`).
 *
 * Aquí se respeta esa tercera respuesta. Ver brecha 3. */

export type CoberturaCP = "SIN_COBERTURA" | "CON_COBERTURA" | "DESCONOCIDA" | "CP_INVALIDO";

export type RespuestaCP = {
  cobertura: CoberturaCP;
  /** Lo que se le enseña a quien está capturando. */
  aviso: string;
};

/** La respuesta del servidor, con la forma que el ERP espera. */
export type ValidacionCPDelServidor = {
  /** El ERP no interpreta este código: lo guarda y enseña el mensaje. */
  codigoValidacion: string;
  mensaje: string;
};

/** ¿Este código postal tiene cobertura?
 *
 * Con `respuesta = null` —que es lo que hay hoy— contesta DESCONOCIDA y lo
 * dice. Nunca contesta que sí por no tener con qué contestar que no. */
export function coberturaDeCP(
  codigoPostal: string,
  respuesta: ValidacionCPDelServidor | null = null,
): RespuestaCP {
  const cp = String(codigoPostal ?? "").trim();

  if (!CP_VALIDO(cp)) {
    return {
      cobertura: "CP_INVALIDO",
      aviso: "El código postal tiene que ser de cinco dígitos.",
    };
  }

  if (respuesta === null) {
    return {
      cobertura: "DESCONOCIDA",
      aviso:
        `Todavía no podemos revisar si la paquetería llega al ${cp}. ` +
        `Confírmalo con la paquetería antes de cobrar el flete: un envío a un código postal sin ` +
        `cobertura se va, regresa y se paga dos veces.`,
    };
  }

  const mensaje = String(respuesta.mensaje ?? "").trim();
  if (mensaje !== "") {
    return { cobertura: "SIN_COBERTURA", aviso: mensaje };
  }

  return { cobertura: "CON_COBERTURA", aviso: "" };
}

/* ── 6. Qué servicio y con qué peso declarado ────────────────────────────── */

/* El ERP elige el servicio por peso, no por lo que diga la vendedora
 * (`Unitam.Core/GuiasPedidos/Models/SelectorTipoServicio.cs:11-28`):
 *
 *   hasta 2 kg  → servicio 2 (Día siguiente)
 *   hasta 5 kg  → servicio 3 (Terrestre), salvo SuperFast, que va al 1
 *   más de 5 kg → servicio 1
 *
 * Y el peso declarado de la caja sigue al servicio elegido
 * (`UscEstafeta.cs:200-224`): 1.9, 4.9 o 24.9 kg. Son los topes de cada
 * escalón de tarifa, un gramo por debajo del salto de precio. */

export type TipoServicioEstafeta = 1 | 2 | 3;

/** Qué servicio de Estafeta le toca a este peso. */
export function servicioPorPeso(pesoKg: number, esSuperFast: boolean): TipoServicioEstafeta {
  if (pesoKg <= 2) return 2;
  if (pesoKg <= 5) return esSuperFast ? 1 : 3;
  return 1;
}

/** Los kilos que Estafeta lleva declarados según el servicio. */
export function pesoDeclaradoEstafeta(servicio: TipoServicioEstafeta): number {
  if (servicio === 2) return 1.9;
  if (servicio === 3) return 4.9;
  return 24.9;
}

/** Inbox no pregunta el peso: lo fija según la caja que le toque al pedido
 * (`UscInbox.cs:125-136` elige el empaque y `:324-345` fija el peso). */
export function pesoDeclaradoInbox(pesoKg: number): number {
  if (pesoKg <= 5) return 5;
  if (pesoKg <= 10) return 10;
  return 30;
}

/** El id de empaque que Inbox preselecciona. Ver brecha 5: sabemos el id, no
 * las medidas. */
export function empaqueInbox(pesoKg: number): number {
  if (pesoKg <= 5) return 6;
  if (pesoKg <= 10) return 5;
  return 3;
}

/** Vencedor va siempre con el mismo peso declarado y el campo va bloqueado
 * (`UscVencedor.cs:115-116`). */
export const PESO_DECLARADO_VENCEDOR = 35;

/** Una guía asignada a mano —la que se teclea porque la paquetería no tiene
 * servicio— se guarda con peso 5 y referencia "GuiaManual"
 * (`AsignarGuiaEditor.cs:77-78` y `:118-119`). No es el peso real del pedido:
 * es un relleno del ERP, y como tal se marca. */
export const PESO_DE_GUIA_MANUAL = 5;
export const REFERENCIA_GUIA_MANUAL = "GuiaManual";

/* ── 7. El número de guía se escribe bien o no se escribe ────────────────── */

/* `UscAsignarGuiasOtrasPaqueterias.cs:205-254`: al soltar la tecla Enter el
 * ERP revisa el número contra la paquetería elegida y, si no cuadra, BORRA lo
 * capturado. Sin paquetería elegida ni siquiera deja teclear.
 *
 * Y para Estafeta, la guía asignada a mano son 22 dígitos
 * (`AsignarGuiaEditor.cs:157-160`).
 *
 * POR QUÉ IMPORTA. Una guía mal tecleada no falla en el momento: falla tres
 * días después, cuando el cliente llama a preguntar y el número no existe en
 * la página de la paquetería. Para entonces la caja lleva tres días donde
 * nadie sabe. */

/** Los números de guía local que el ERP acepta, literales en su código
 * (`UscAsignarGuiasOtrasPaqueterias.cs:213`). */
export const GUIAS_LOCALES = ["600017", "6000175095", "600017509596", "7000"] as const;

export type RevisionGuia = { ok: boolean; aviso: string };

/** ¿El número de guía corresponde a esta paquetería?
 *
 * `idPaqueteria` en `null` es el caso de "todavía no eligieron paquetería": el
 * ERP contesta "Primero debes elegir una paquetería" y limpia el campo. */
export function revisarNumeroDeGuia(
  idPaqueteria: IdPaqueteria | null,
  numeroGuia: string,
): RevisionGuia {
  const n = String(numeroGuia ?? "").trim();

  if (idPaqueteria === null) {
    return {
      ok: false,
      aviso: "Primero elige la paquetería; el número de guía depende de cuál sea.",
    };
  }
  if (n === "") {
    return { ok: false, aviso: "Falta el número de guía." };
  }

  switch (idPaqueteria) {
    case 1:
      if (n.length !== 22) {
        return {
          ok: false,
          aviso: "La guía de Estafeta son 22 dígitos. Vuelve a teclearla completa.",
        };
      }
      return { ok: true, aviso: "" };
    case 3:
      if (!(GUIAS_LOCALES as readonly string[]).includes(n)) {
        return { ok: false, aviso: "Ese no es un número de guía local de los autorizados." };
      }
      return { ok: true, aviso: "" };
    case 4:
      if (n.length < 10) {
        return { ok: false, aviso: "Le faltan dígitos: una guía de Inbox trae al menos 10." };
      }
      if (!n.startsWith("1010")) {
        return { ok: false, aviso: "Esa guía no es de Inbox: las de Inbox empiezan con 1010." };
      }
      return { ok: true, aviso: "" };
    case 5:
      if (n.length < 10) {
        return { ok: false, aviso: "Le faltan dígitos: una guía de Vencedor trae al menos 10." };
      }
      if (!n.startsWith("4106")) {
        return {
          ok: false,
          aviso: "Esa guía no es de Vencedor: las de Vencedor empiezan con 4106.",
        };
      }
      return { ok: true, aviso: "" };
    default:
      // DHL (2) genera su propia guía: el ERP no ofrece capturarla a mano.
      return { ok: true, aviso: "" };
  }
}

/* ── 8. Nada sale hasta que está surtido ─────────────────────────────────── */

/* Dos candados distintos, y los dos gritan lo mismo:
 *
 *  · "El pedido no se ha surtido completo, no es posible generar guía al
 *    cliente" cuando la entrega es a la dirección del cliente y queda algo por
 *    surtir (`UscGuiasPedidos.cs:347-351`, y repetido en `:687`, `:716`,
 *    `:813` para Vencedor, Inbox y otras paqueterías).
 *  · "Los pedidos complementos X no han sido surtidos, de momento no se les
 *    puede generar la guia" cuando el pedido tiene complementos que todavía no
 *    están en estatus F (`UscGenerarGuia.cs:237-241` y `:252`).
 *
 * POR QUÉ. Una guía generada es una caja recogida. Si se genera con el pedido
 * a medias, la paquetería se lleva lo que hay y lo que falta necesita su
 * propia guía y su propio flete. El cliente recibe dos cajas y paga —o le
 * cobramos— dos envíos por un solo pedido.
 *
 * DEFECTO DEL ERP QUE AQUÍ NO SE COPIA: el ERP evalúa "¿queda algo por
 * surtir?" sobre TODA la selección y no sobre el renglón que está mirando
 * (`pedidos.Where(x => x.xsurtir > 0).Count() > 0` dentro del `foreach` de
 * `UscGuiasPedidos.cs:347`). O sea: un pedido completo queda bloqueado por ir
 * seleccionado junto a otro incompleto. Aquí se evalúa pedido por pedido. */

/** Un pedido tal como llega a la cola de guías. `porSurtir` es el `xsurtir`
 * del ERP: piezas que faltan por surtir. */
export type PedidoParaGuia = {
  folio: string;
  /** true cuando la caja va a la dirección del cliente y no a otra sucursal. */
  aDomicilioDelCliente: boolean;
  /** Piezas pendientes de surtir en este pedido. */
  porSurtir: number;
  /** Folios de los complementos que todavía no están surtidos. */
  complementosSinSurtir: string[];
};

export type PermisoDeGuia = { puede: boolean; motivo: string };

/** ¿Se le puede generar guía a este pedido? */
export function puedeGenerarGuia(pedido: PedidoParaGuia): PermisoDeGuia {
  if (pedido.aDomicilioDelCliente && pedido.porSurtir > 0) {
    const piezas = pedido.porSurtir === 1 ? "1 pieza" : `${pedido.porSurtir} piezas`;
    return {
      puede: false,
      motivo:
        `Al pedido ${pedido.folio} le faltan ${piezas} por surtir y va a domicilio del cliente. ` +
        `Si se genera la guía ahora, la caja se va incompleta y lo que falta necesita otro envío.`,
    };
  }

  if (pedido.complementosSinSurtir.length > 0) {
    const lista = pedido.complementosSinSurtir.join(", ");
    const cuales =
      pedido.complementosSinSurtir.length === 1 ? "el complemento" : "los complementos";
    return {
      puede: false,
      motivo:
        `Todavía no se surte ${cuales} ${lista} de este pedido. ` +
        `Espera a que estén listos: así sale todo en la misma caja y con un solo flete.`,
    };
  }

  return { puede: true, motivo: "" };
}

/* ── 9. Remitente y destinatario completos ───────────────────────────────── */

/* La paquetería pide más que el domicilio del pedido: pide un contacto con
 * nombre, razón social y teléfono en los dos extremos. El ERP lo revisa igual
 * para Estafeta, Inbox y Vencedor, con la misma función copiada en los tres
 * (`UscVencedor.cs:181-191`, `UscInbox.cs:196-206`, `UscEstafeta.cs:320`), y
 * el mensaje que enseña es "La información está incompleta. Edite el
 * destinatario".
 *
 * La razón social entra aquí porque la etiqueta la lleva impresa, y sin ella
 * la caja llega a una recepción donde nadie sabe para quién es. */

export const CAMPOS_CONTACTO_GUIA = [
  ["nombreContacto", "el nombre de quien recibe"],
  ["razonSocial", "el nombre o razón social del destino"],
  ["calle", "la calle y el número"],
  ["colonia", "la colonia"],
  ["ciudad", "la ciudad"],
  ["estado", "el estado"],
  ["codigoPostal", "el código postal"],
  ["telefono", "un teléfono"],
] as const;

export type ContactoGuia = {
  nombreContacto: string;
  razonSocial: string;
  calle: string;
  colonia: string;
  ciudad: string;
  estado: string;
  codigoPostal: string;
  telefono: string;
};

/** Qué le falta a un extremo de la guía —remitente o destinatario—. */
export function faltaContactoDeGuia(contacto: ContactoGuia): FaltaPaqueteria[] {
  const out: FaltaPaqueteria[] = [];
  for (const [campo, que] of CAMPOS_CONTACTO_GUIA) {
    if (!String(contacto[campo] ?? "").trim()) out.push({ campo, que });
  }
  if (String(contacto.codigoPostal ?? "").trim() && !CP_VALIDO(contacto.codigoPostal)) {
    out.push({ campo: "codigoPostal", que: "un código postal de cinco dígitos" });
  }
  return out;
}

/** Lo que se lee cuando el destino o el origen están a medias. */
export function motivoContactoDeGuia(
  extremo: "remitente" | "destinatario",
  faltan: FaltaPaqueteria[],
): string {
  if (faltan.length === 0) return "";
  const lista = faltan.map((f) => f.que);
  const ultimo = lista.pop()!;
  const texto = lista.length > 0 ? `${lista.join(", ")} y ${ultimo}` : ultimo;
  const quien = extremo === "remitente" ? "Al remitente" : "Al destinatario";
  return `${quien} le falta ${texto}. La etiqueta se imprime con lo que haya: incompleta, la caja regresa.`;
}

/* ── 10. Cantidad de guías y peso declarado ──────────────────────────────── */

/* El ERP no deja generar cero guías ni declarar cero kilos
 * (`UscGenerarGuia.cs:376-380` y `:411-415`, repetido en `UscVencedor.cs:165-176`
 * y `UscInbox.cs:180-191`). Parece obvio; no lo es: los dos campos vienen
 * precargados desde la última guía del pedido y un borrado accidental los deja
 * en blanco. */
export function faltaParaGenerarGuia(cantidadGuias: number, pesoDeclaradoKg: number): string[] {
  const out: string[] = [];
  if (!(cantidadGuias > 0)) out.push("Di cuántas guías se generan: tiene que ser al menos una.");
  if (!(pesoDeclaradoKg > 0)) out.push("Falta el peso declarado de la caja: no puede ir en cero.");
  return out;
}
