/* LAS EXPLICACIONES DEL JSON DE «SIMULAR ENVÍO» (Diego, 2026-10-22).
 *
 * Diego pidió que el JSON que se copia explique cada proceso, fácil de leer y
 * sin ambigüedad, SIN cambiar su estructura. JSON no tiene comentarios, así que
 * cada objeto que es un proceso lleva una llave más, `_explicacion`, como
 * PRIMERA llave: se lee antes que los datos que explica.
 *
 * Por qué no rompe nada:
 *  · Sólo la lleva el TEXTO que se muestra y se copia (`textoJsonDelPlan`); el
 *    objeto `plan.envio.json` que manda el comprobante no la tiene.
 *  · Si alguien manda el texto copiado (`npm run pedido:enviar`), `deLlavesDelSp`
 *    arma el JSON sólo con las secciones conocidas y `sinExplicaciones` la quita
 *    de todos lados antes del POST.
 *  · El SP lee rutas fijas (`JSON_VALUE` / `OPENJSON WITH`): una llave de más en
 *    el objeto raíz no la lee nadie.
 *
 * Los textos salen del contrato del SP (docs/erp/pedido-pv-contrato-v4.md), de
 * la definición viva (docs/erp/Usp_InsPedidoPv.vivo.sql) y de los armadores
 * (`pedido-pv/*.ts`). Si cambia un campo, `reglas-plan-json` falla hasta que
 * su explicación se escriba aquí. Puro. */

import type { TransaccionJson } from "@/lib/erp/plan-json";

export const LLAVE_EXPLICACION = "_explicacion";

type Seccion = {
  "qué es": string;
  "a dónde va en el NT": string;
  "cuándo viaja": string;
  campos: Record<string, string>;
};

/* ── EL OBJETO RAÍZ ─────────────────────────────────────────────────────── */

export const EXPLICACION_DEL_PLAN = {
  "qué es":
    "La simulación del envío de este pedido al punto de venta (NT). Nada de esto se escribió en el ERP: es lo que se mandaría, campo por campo.",
  "cómo leerlo": [
    "1. Cada «_explicacion» describe el objeto donde está. Es sólo para leer: ni el bridge ni el SP la usan, y se quita sola al enviar.",
    "2. Lo que de verdad se manda es «envio.json», al SP Usp_InsPedidoPv, en una sola transacción.",
    "3. Si «envio.listoParaEnviar» es false, el pedido NO se puede mandar todavía; «envio.pendientes» dice qué falta y «envio.porTipo» de quién depende.",
    "4. «transacciones» es el armado ANTERIOR (mostrador). Queda sólo como referencia; no se ejecuta.",
  ],
  "cómo leer un valor": {
    "un texto, número o 0/1": "es el valor exacto que viaja.",
    null: "el dato no aplica o falta; si falta, está explicado en «pendientes».",
    "«PENDIENTE: <motivo>»": "el dato falta y NO se inventa; el motivo dice por qué.",
    "{ PENDIENTE, candidato }":
      "hay un valor probable («candidato») pero nadie lo ha confirmado, así que NO se manda.",
  },
  campos: {
    simulacion: "Siempre true: esto es una simulación, no un envío.",
    sucursal: "Sucursal/cuenta del NT donde se escribiría el pedido (hoy fija: PRUEBAS).",
    envio:
      "El envío oficial: el JSON de Usp_InsPedidoPv, sus pendientes y las imágenes de logotipo.",
    anterior: "Aviso de que «transacciones» es el armado anterior.",
    transacciones: "El armado ANTERIOR de mostrador, paso por paso. Sólo referencia.",
    pendientes:
      "Lo que le faltaría al armado ANTERIOR («SP.parámetro — motivo»). No bloquea el envío oficial.",
  },
} as const;

/* ── EL ENVÍO OFICIAL ───────────────────────────────────────────────────── */

export const EXPLICACION_DEL_ENVIO = {
  "qué es":
    "El envío oficial al NT (Diego, 2026-10-08): todo el pedido en UN JSON al SP Usp_InsPedidoPv. Si falla cualquier parte, el SP deshace todo (ROLLBACK): no queda medio pedido.",
  "el proceso, en orden": [
    "1. La tablet arma «json» con los mismos armadores del envío real; los montos los calcula el servidor, nunca la tablet.",
    "2. Si «listoParaEnviar» es true, el comprobante lo manda al bridge (POST /erp/pedido-pv). El bridge vuelve a revisar los montos contra la lista de precios IV00108.",
    "3. El bridge ejecuta Usp_InsPedidoPv con «json». El SP da de alta los logotipos nuevos, escribe el pedido y regresa el folio y las claves de los logotipos nuevos.",
    "4. Con esas claves, el bridge sube cada JPG de «imagenes» al servicio PHP del ERP (SolicitudLogotiposweb.php).",
  ],
  campos: {
    sp: "El SP que recibe el JSON: Usp_InsPedidoPv.",
    listoParaEnviar:
      "true = se puede mandar. false = hay al menos un pendiente de «captura» o de «plataforma».",
    pendientes: "Todo lo que falta, como «campo — motivo», en el orden en que se detectó.",
    porTipo: {
      captura:
        "Lo llena la colaboradora en la tablet (descripción, dirección, apartado…). BLOQUEA el envío.",
      plataforma: "Un hueco o error de la plataforma (un dato que no cuadra). BLOQUEA el envío.",
      sistemas: "Depende de Sistemas (algo del SP o del servidor del ERP). Es aviso: no bloquea.",
      erp: "El ERP no respondió (p. ej. sin existencias de tienda y ALM PT). Es aviso: no bloquea.",
    },
    json: "Lo que recibe el SP, con las llaves exactas que lee el SP vivo (camelCase). Ver su propia «_explicacion».",
    imagenes:
      "Un elemento por logotipo nuevo: qué JPG (350 px, fondo blanco) se sube al ERP después del SP, con qué nombre y a qué servicio. «jpg» trae la imagen en base64 cuando ya está lista; «imagen» dice de qué vista sale («Así lo dejamos» o «Así se va a bordar»).",
  },
} as const;

/* ── LAS SECCIONES DE envio.json, en el orden en que el SP las procesa ──── */

const SECCIONES: Record<string, Seccion> = {
  general: {
    "qué es":
      "Los datos comunes del envío. El SP los lee UNA vez y valen para todos los logotipos nuevos y para el pedido.",
    "a dónde va en el NT":
      "pvcatlogotipos, pvcatlogstatus, pvlogoautorizacion, pvlogoobserv y pvcatlogohil (logotipos) y pvpedidos (pedido).",
    "cuándo viaja": "Siempre.",
    campos: {
      cveSucursal: "Sucursal/cuenta del NT donde se escribe. Hoy fija: PRUEBAS.",
      cveCte:
        "Clave del cliente en el NT. null = el cliente no tiene alta en el NT (pendiente de captura).",
      agente: "Vendedor del pedido. Hoy fijo: JBARRIOS.",
      qGenera: "Usuario del ERP que captura (queda como autor). Hoy fijo: JBARRIOS.",
    },
  },
  logotipos: {
    "qué es":
      "Los logotipos NUEVOS del pedido (arte que trajo el cliente). Uno por arte distinto: el mismo arte, tamaño y técnica en varias prendas o tallas es UN solo logotipo. Un logotipo que ya existe en el NT NO va aquí: va en «pedidoLogos[].logo».",
    "a dónde va en el NT":
      "El SP le asigna su clave real (serie de la sucursal + consecutivo) y escribe pvcatlogotipos, pvcatlogstatus, pvlogoautorizacion, pvlogoobserv, pvcatlogohil y sus posiciones (spu_GuardaPosicionesSolicitudLogotipo_Ins).",
    "cuándo viaja": "Siempre; arreglo vacío [] si el pedido no trae logotipos nuevos.",
    campos: {
      refLogo:
        "Referencia TEMPORAL (máx. 10) que liga este logotipo con sus renglones en «pedidoLogos» y «pedidoDigit». El SP la cambia por la clave real y la regresa en su segundo resultado. No se repite.",
      descripcion: "Descripción del logotipo que capturó la colaboradora (máx. 60).",
      ancho: "Ancho en cm, como texto con 1 decimal («5.7»). El SP lo guarda con 2 («5.70»).",
      alto: "Alto en cm, como texto con 1 decimal. El SP lo guarda con 2.",
      tamano:
        "Nombre del tamaño en el ERP, derivado de la medida y la técnica. En gorra, el tamaño ES la posición (Frente, Costado sin Ojillo, Costado con Ojillo).",
      cveTamano: "Clave de ese tamaño en el catálogo del ERP (pvcatborimp_codigo).",
      codigoDigit: "Fijo «N» (Diego, 2026-10-13): el SP lo lee como un solo carácter.",
      cveTipoTela: "Tela de muestra elegida para el logotipo (máx. 16).",
      numHilos: "Cuántos colores de hilo lleva (de 1 a 12).",
      tipoLogo: "Técnica del logotipo (p. ej. bordado), tal como la nombra el ERP.",
      itemNmbr: "Artículo (SKU) de la tela de muestra (ITEMNMBR, máx. 17).",
      autorizacion:
        "Quién autoriza el logotipo → pvlogoautorizacion: «celular» (texto, sólo dígitos; «0» si no hay) y «correo» (vacío si no hay). Siempre viaja: sin esto el SP no inserta la fila.",
      hilos:
        "Los colores de hilo → pvcatlogohil: «cveColor» = clave del color en el ERP (pvcatcolor) y «num» = su orden (1, 2, 3…).",
      observacion:
        "Nota del logotipo → pvlogoobserv. El SP la guarda como «--#-- <observacion> CAPTURADO: PVIA ».",
      tieneImagen:
        "1 = el JPG del logotipo viaja con el envío y el SP marca su FechaImagen. 0 = no viaja imagen.",
      contorno:
        "El recorte del logotipo → pvuPuntContornoImgLogo (spu_pvuPuntContornoImgLogo_Ins): de 3 a 50 segmentos cerrados (recorte automático preciso, opción B) {LinIniX, LinIniY, LinFinX, LinFinY, Aro} en píxeles del lienzo de 500 del NT (centro 250,250; px/cm según el aro). Son los mismos puntos que el cliente vio en pantalla. Con menos de 3 el SP no lo guarda y el NT lo pide a mano.",
    },
  },
  pedidoEnc: {
    "qué es": "El encabezado del pedido: montos, condiciones y entrega.",
    "a dónde va en el NT": "pvpedidos (un renglón). El folio lo da el SP (pvcatsucfolio).",
    "cuándo viaja": "Siempre.",
    campos: {
      mc: "«S» si el pedido es todo manga corta o algún renglón lleva manga corta; si no, «N».",
      plazo: "Condición de pago del cliente en el ERP (RM00101.PYMTRMID).",
      subtotal: "Suma sin IVA, a 2 decimales. Lo calcula el servidor.",
      iva: "subtotal × la tasa de IVA de la sucursal del pedido (16 %, u 8 % en las 11 fronterizas; la del ERP desde el 2026-12-07).",
      total: "subtotal + iva, a 2 decimales.",
      idDireccion:
        "Tipo de pedido, no una dirección: BO = con logotipo, BC = logotipo y cinta, DE = sin logotipo, EC = sin logotipo con cinta.",
      cveLp: "Lista de precios de las prendas en el ERP (la del bordado no decide aquí).",
      cveIva: "Tasa de IVA de la sucursal como texto: «16» u «8».",
      montoApartado: "Anticipo que deja el cliente: mayor que 0 y no mayor que el total.",
      fechaEnt:
        "Fecha de entrega, AAAAMMDD. Si viene null, `npm run pedido:enviar` pone la de --fechaent o hoy + 2 días.",
      cveEntrega:
        "Plazo de entrega que se eligió en el cierre (catálogo de plazos de la sucursal).",
      superFast: "«S» = pedido SuperFast (pvpedidos.paquete). Sólo marca: no cambia precios.",
      idOrigen:
        "De dónde nace el pedido (pvpedidos.Id_Origen, catálogo pv_cat_origenes): 6 = «PvIA», esta plataforma (1 NT, 2 Shopify, 3 Magento, 4 Mercado Libre, 5 Aplicación B2B). Si no viene, el SP pone 6 (desde la v4.6).",
      idProspecto:
        "Prospecto del pedido (pvpedidos.Id_Prospecto). La plataforma manda 0, sin prospecto, como el ERP de escritorio. Si no viene, el SP pone 0 (lo lee desde la v4.7).",
      equipoGen:
        "Equipo que generó el pedido (pvpedidos.EquipoGen): el servidor que atiende a la tablet. El SP guarda los primeros 25 caracteres; si no viene, lo deja vacío (lo lee desde la v4.7).",
    },
  },
  pedidoPartidas: {
    "qué es":
      "Las prendas del pedido, un renglón por modelo + talla. También van aquí los cargos que el NT cobra como artículo (p. ej. DIGITALIZACIO).",
    "a dónde va en el NT": "pvpedmod.",
    "cuándo viaja": "Siempre.",
    campos: {
      clave: "SKU de la prenda (modelo de 13 caracteres) o del cargo.",
      talla: "Talla del renglón.",
      cantidad: "Piezas.",
      precioU:
        "Precio unitario sin IVA de esa talla en la lista del cliente (lista × SKU × talla).",
      iva: "IVA del renglón: cantidad × precioU × la tasa de la sucursal, a 4 decimales.",
      total: "cantidad × precioU, sin IVA.",
      cveLp: "Lista de precios con la que se cobró el renglón.",
      cantTienda: "Piezas que se toman de la tienda.",
      cantAlmpt:
        "Piezas que se piden al almacén ALM PT. cantTienda + cantAlmpt = cantidad, siempre.",
      num_part:
        "Número de partida del NT («001», «002»…). Agrupa las tallas del mismo modelo, precio y lista; una talla extendida con otro precio es otra partida.",
    },
  },
  pedidoLogos: {
    "qué es":
      "Cada bordado (logotipo o texto) que se cobra, ligado a la partida de la prenda que lo lleva.",
    "a dónde va en el NT": "pvPedKitLog.",
    "cuándo viaja": "Siempre; arreglo vacío [] si el pedido no lleva bordados.",
    campos: {
      clave: "SKU de la prenda que lleva el bordado.",
      cantidad: "Piezas bordadas.",
      cveLp: "Lista de precios con la que se cobra el bordado.",
      precioU: "Precio unitario del bordado sin IVA.",
      total: "cantidad × precioU, sin IVA.",
      iva: "IVA del renglón, a 4 decimales.",
      refLogo: "Si el logotipo es NUEVO: su «refLogo» de «logotipos». Si no, null.",
      logo: "Si el logotipo YA EXISTE en el NT: su clave. Si es nuevo: null. En un texto bordado: la misma clave que «cveLogotipo» (LG006A o LG007A).",
      cvePosic: "Clave de la posición en la prenda, del catálogo del ERP para ESE modelo.",
      cveLinea: "Línea de la posición (p. ej. 08).",
      cveSublinea:
        "Sublínea de la posición: dice la técnica (p. ej. 03 bordado, 05 impreso, 09 vinil).",
      cveLogotipo:
        "Clave del TAMAÑO del bordado (LG00xx), que es lo que se cobra. En texto: LG006A = un renglón, LG007A = dos.",
      cveGpoGp: "Clase de la prenda en el ERP (IV00101.ITMCLSCD, p. ej. PT_CAMISA).",
      num_part: "La partida de la prenda en «pedidoPartidas» que lleva este bordado.",
      recodificar:
        "1 = el «logo» es de OTRA sucursal y el SP lo recodifica a la del pedido (Spu_SolLogGeneraRecodificacion) antes de usarlo. 0 = no.",
      sucursalLogo:
        "Sucursal dueña del «logo» que se recodifica (p. ej. REYNOSA). Vacío si no se recodifica.",
      ruta: "Sólo en texto bordado: qué renglones de «pedidoNombres» cobra («1», «12», «23»…). Vacío en un logotipo.",
      contorno:
        "Sólo en una recodificación cuyo contorno original era malo (sin puntos, menos de 4 segmentos o su caja a más de 0.5 cm del catálogo): el recorte automático preciso del original, hasta 50 segmentos {LinIniX, LinIniY, LinFinX, LinFinY, Aro} en el lienzo de 500 del NT. El SP v4.5 lo escribe en la clave recodificada (spu_pvuPuntContornoImgLogo_Ins); si no viene, copia los puntos del original.",
    },
  },
  pedidoObserv: {
    "qué es": "Las observaciones del pedido y el domicilio de entrega.",
    "a dónde va en el NT": "pvpedobserv (un renglón).",
    "cuándo viaja":
      "Siempre. Un campo en null se guarda vacío; si no hay observaciones, el SP pone su leyenda fija.",
    campos: {
      observaciones: "Notas del pedido para el taller (incluye la posición de cada nota).",
      dirEntrega: "Domicilio de entrega completo en una línea.",
      codigoPostal: "Código postal (máx. 10).",
      dDireccion1: "Calle (máx. 140).",
      dDireccion2: "Entre calles (máx. 140).",
      dNumExterior: "Número exterior (máx. 20).",
      dNumInterior: "Número interior (máx. 10).",
      dCiudad: "Ciudad (máx. 50).",
      dColonia: "Colonia (máx. 160).",
      dEstado: "Estado (máx. 50).",
      telefono: "Teléfono de contacto (máx. 20).",
      celular: "Celular de contacto (máx. 20).",
      atencionA: "A quién se entrega (máx. 100).",
      idPaqueteria: "Paquetería: 3 = entrega local / recoge en tienda.",
      sucursal: "Sucursal que envía.",
      recogerEnSucursal: "«S» = el cliente recoge en sucursal; «N» = se envía.",
      fletesCalculados: "Costo de flete calculado (hoy 0).",
    },
  },
  pedidoNombres: {
    "qué es":
      "Los textos bordados (nombre, departamento y un tercer renglón), uno por texto DISTINTO: el mismo nombre en varias tallas o partidas va una sola vez.",
    "a dónde va en el NT": "pvpednombre.",
    "cuándo viaja": "Siempre; arreglo vacío [] si no hay textos.",
    campos: {
      num_part: "Consecutivo del texto, 4 dígitos («0001»). No es la partida de la prenda.",
      nombre: "Primer renglón (máx. 50).",
      depto: "Segundo renglón / departamento (vacío si no hay).",
      cveColorn: "Color del hilo del primer renglón (clave del ERP).",
      cveLetran: "Letra (tipografía) del primer renglón (clave del ERP).",
      cveColord: "Color del segundo renglón (vacío si no hay segundo renglón).",
      cveLetrad: "Letra del segundo renglón (vacío si no hay).",
      texto3: "Tercer renglón (vacío si no hay).",
      cveColort3: "Color del tercer renglón (vacío si no hay).",
      cveLetrat3: "Letra del tercer renglón (vacío si no hay).",
    },
  },
  pedidoNombresPartidas: {
    "qué es": "La liga de cada texto con la partida y la talla que lo llevan, y cuántas piezas.",
    "a dónde va en el NT": "pvpednommod.",
    "cuándo viaja": "Siempre; arreglo vacío [] si no hay textos.",
    campos: {
      num_part: "El «num_part» del texto en «pedidoNombres» (4 dígitos).",
      kit: "La partida de la prenda en «pedidoPartidas» (3 dígitos).",
      clave: "Modelo de la prenda (13 caracteres).",
      talla: "Talla.",
      cantidad: "Piezas de esa partida y talla con ese texto.",
      mc: "«S» = manga corta; «N» = no.",
    },
  },
  pedidoDigit: {
    "qué es": "La liga entre el cargo de digitalización y el logotipo que se digitaliza.",
    "a dónde va en el NT": "pvpeddigit (una fila por logotipo distinto).",
    "cuándo viaja": "Siempre; arreglo vacío [] si no hay digitalización.",
    campos: {
      num_part:
        "La partida DIGITALIZACIO en «pedidoPartidas» que cobra esta digitalización (informativa: el SP no la guarda).",
      refLogo: "Si el logotipo es NUEVO: su «refLogo»; el SP guarda la clave real.",
      logo: "Si el logotipo ya existe: su clave (si se recodificó, el SP guarda la nueva).",
    },
  },
};

/** La explicación de `envio.json`: el proceso del SP y SÓLO las secciones
 *  que trae este JSON, en su orden. */
export function explicacionDelJson(json: Record<string, unknown>) {
  return {
    "qué es":
      "El JSON que recibe Usp_InsPedidoPv, con las llaves exactas que lee el SP vivo. Se puede pegar tal cual en EXEC Usp_InsPedidoPv.",
    "lo que hace el SP, en orden, dentro de UNA transacción": [
      "1. «logotipos»: da de alta cada logotipo nuevo con su clave real, sus hilos, su autorización, su observación y sus posiciones.",
      "2. «pedidoLogos» con recodificar = 1: recodifica a la sucursal del pedido cada logotipo de otra sucursal.",
      "3. «pedidoEnc»: crea el pedido (pvpedidos) con el siguiente folio de la sucursal.",
      "4. «pedidoPartidas»: escribe las prendas (pvpedmod).",
      "5. «pedidoLogos»: escribe los bordados (pvPedKitLog), ya con la clave real de cada logotipo.",
      "6. «pedidoObserv»: escribe observaciones y domicilio (pvpedobserv).",
      "7. «pedidoNombres» y «pedidoNombresPartidas»: escribe los textos bordados y su liga a las partidas (pvpednombre, pvpednommod).",
      "8. «pedidoDigit»: liga la digitalización con su logotipo (pvpeddigit).",
      "9. Confirma todo (COMMIT) y regresa: serie y folio del pedido, las claves de los logotipos nuevos (refLogo → clave) y los recodificados. Si algo falla, deshace todo.",
    ],
    secciones: Object.fromEntries(
      Object.keys(json)
        .filter((k) => k !== LLAVE_EXPLICACION)
        .map((k) => [k, SECCIONES[k] ?? `Sin explicación escrita para «${k}».`]),
    ),
  };
}

/* ── LAS TRANSACCIONES DEL ARMADO ANTERIOR ──────────────────────────────── */

const PASOS: Record<TransaccionJson["paso"], string> = {
  solicitud:
    "Alta de la solicitud de un logotipo nuevo (Spu_SolLogInsertaNvoLog): descripción, tela, medida, técnica, posiciones y contorno. Su salida sería la clave del logotipo.",
  hilos: "Los colores de hilo del logotipo de arriba y su imagen (Spu_SolLogInsertaHilos).",
  recodificacion:
    "Solicitud de recodificación de un logotipo de otra sucursal para usarlo en esta (Spu_SolLogGeneraRecodificacion).",
  pedido: "El pedido completo como lo guarda el mostrador (spu_Pedidos_Ins_Upd).",
};

export function explicacionDeTransaccion(t: TransaccionJson) {
  return {
    "qué hace": PASOS[t.paso],
    OJO: "Armado ANTERIOR, sólo referencia: no se ejecuta. El envío oficial es «envio».",
    campos: {
      orden: "Orden en que corría este paso.",
      transaccion: "1 = alta de logotipos (va antes); 2 = el pedido.",
      sp: "El SP que se llamaba.",
      paso: "Qué parte del proceso es.",
      ...(t.logotipo !== undefined ? { logotipo: "A qué logotipo pertenece el paso." } : {}),
      parametros: "Cada parámetro del SP con su valor, o «PENDIENTE: <motivo>».",
    },
  };
}

/* ── QUITARLAS ──────────────────────────────────────────────────────────── */

/** Quita toda `_explicacion`, a cualquier profundidad. Lo demás queda igual. */
export function sinExplicaciones<T>(v: T): T {
  if (Array.isArray(v)) return v.map(sinExplicaciones) as T;
  if (typeof v !== "object" || v === null) return v;
  return Object.fromEntries(
    Object.entries(v)
      .filter(([k]) => k !== LLAVE_EXPLICACION)
      .map(([k, x]) => [k, sinExplicaciones(x)]),
  ) as T;
}

/** Las secciones con explicación escrita (para la prueba de cobertura). */
export const SECCIONES_EXPLICADAS = SECCIONES;

/* ── LA EXPLICACIÓN DENTRO DE CADA NODO (Diego, 2026-10-23) ──────────────
 * Diego no veía la explicación: producción sí la tenía (7b2e971 desplegado),
 * pero vivía sólo en la RAÍZ y en `envio.json._explicacion.secciones`, lejos
 * de los nodos que él lee y copia (pedidoEnc, pedidoPartidas…). Ahora cada
 * nodo la lleva como su PRIMERA llave (en un arreglo, en su primer elemento),
 * resumida: qué es, OBLIGATORIA u opcional según el SP, tipo y máximo que lee
 * el `WITH (...)` / `JSON_VALUE` de docs/erp/Usp_InsPedidoPv.vivo.sql. El
 * detalle, con el tamaño real de la columna destino:
 * docs/erp/diccionario-json-pedido-pv.md. Se quita al enviar. */
const OB = "OBLIGATORIA";
const OP = "opcional";
const FORMATO_DEL_SP: Record<string, Record<string, string>> = {
  general: {
    cveSucursal: `${OB} · VARCHAR(15) · llave clave: sucursal de todo el envío`,
    cveCte: `${OB} · VARCHAR(15) → pvpedidos.cve_cte`,
    agente: `${OB} · el SP lee 45, pvpedidos.agente admite 15: máx. 15`,
    qGenera: `${OB} · VARCHAR(15)`,
  },
  logotipos: {
    refLogo: `${OB} · VARCHAR(10) · llave clave: liga con pedidoLogos y pedidoDigit`,
    descripcion: `${OB} · VARCHAR(60)`,
    ancho: `${OB} · VARCHAR(15)`,
    alto: `${OB} · VARCHAR(15)`,
    tamano: `${OB} · VARCHAR(80)`,
    cveTamano: `${OB} · VARCHAR(15)`,
    codigoDigit: `${OP} · CHAR(1)`,
    cveTipoTela: `${OB} · VARCHAR(16)`,
    numHilos: `${OB} · VARCHAR(2)`,
    tipoLogo: `${OB} · VARCHAR(50)`,
    itemNmbr: `${OP} · VARCHAR(17)`,
    tieneImagen: `${OP} · INT (0/1)`,
    contorno: `${OP} · [≤ 50 × { LinIniX, LinIniY, LinFinX, LinFinY SMALLINT, Aro NUMERIC(8,2) }] → pvuPuntContornoImgLogo`,
    observacion: `${OP} · NVARCHAR(MAX) → pvlogoobserv`,
    autorizacion: `${OB} · { celular NUMERIC, correo VARCHAR(100) }: sin ella no hay pvlogoautorizacion`,
    hilos: `${OB} · [{ cveColor VARCHAR(2), num VARCHAR(2) }] → pvcatlogohil`,
  },
  pedidoEnc: {
    superFast: `${OP} · «S»/«N» → pvpedidos.paquete (otro valor o ausente = N)`,
    mc: `${OB} · «S»/«N»`,
    plazo: `${OB} · texto`,
    subtotal: `${OB} · número, 2 decimales`,
    iva: `${OB} · número`,
    total: `${OB} · número`,
    idDireccion: `${OB} · BO/BC/DE/EC`,
    cveLp: `${OB} · texto`,
    cveIva: `${OB} · máx. 2 (pvpedidos.cve_iva)`,
    montoApartado: `${OB} · número`,
    fechaEnt: `${OB} · AAAAMMDD`,
    cveEntrega: `${OB} · máx. 2 (pvpedidos.cve_entrega)`,
  },
  pedidoPartidas: {
    clave: `${OB} · VARCHAR(15) · llave clave`,
    talla: `${OB} · VARCHAR(50)`,
    cantidad: `${OB} · numeric`,
    precioU: `${OB} · NUMERIC(10,2)`,
    iva: `${OP} · NUMERIC(14,4)`,
    total: `${OP} · NUMERIC(18,2)`,
    cveLp: `${OB} · VARCHAR(15)`,
    cantTienda: `${OB} · VARCHAR(15)`,
    cantAlmpt: `${OB} · VARCHAR(15)`,
    num_part: `${OB} · VARCHAR(3) · llave clave: la partida del NT`,
  },
  pedidoLogos: {
    clave: `${OB} · VARCHAR(15) · llave clave`,
    cantidad: `${OB} · numeric`,
    cveLp: `${OB} · VARCHAR(15)`,
    precioU: `${OB} · DECIMAL(10,2)`,
    total: `${OB} · DECIMAL(18,2)`,
    iva: `${OP} · numeric(14,4)`,
    refLogo: `${OB} si el logo es nuevo · VARCHAR(10) · llave clave`,
    logo: `${OB} si el logo ya existe · VARCHAR(15) · llave clave`,
    cvePosic: `${OB} · VARCHAR(2)`,
    cveLinea: `${OB} · VARCHAR(2)`,
    cveSublinea: `${OB} · VARCHAR(2)`,
    cveLogotipo: `${OB} · VARCHAR(15)`,
    cveGpoGp: `${OP} · VARCHAR(15)`,
    num_part: `${OB} · VARCHAR(3) · llave clave: la partida de SU prenda`,
    recodificar: `${OP} · INT (0/1)`,
    sucursalLogo: `${OP} · VARCHAR(15)`,
    ruta: `${OP} · VARCHAR(5), sólo texto bordado`,
    contorno: `${OP} · [≤ 50 × { LinIniX, LinIniY, LinFinX, LinFinY SMALLINT, Aro NUMERIC(8,2) }], sólo recodificación → pvuPuntContornoImgLogo (SP v4.5)`,
  },
  pedidoObserv: {
    observaciones: `${OP} · NVARCHAR(MAX) → pvpedobserv.observaciones`,
    dirEntrega: `${OP} · NVARCHAR(MAX)`,
    codigoPostal: `${OP} · VARCHAR(10)`,
    dDireccion1: `${OP} · VARCHAR(140)`,
    dDireccion2: `${OP} · VARCHAR(140)`,
    dNumExterior: `${OP} · VARCHAR(20)`,
    dNumInterior: `${OP} · VARCHAR(10)`,
    dCiudad: `${OP} · VARCHAR(50)`,
    dColonia: `${OP} · VARCHAR(160)`,
    dEstado: `${OP} · VARCHAR(50)`,
    telefono: `${OP} · VARCHAR(20)`,
    celular: `${OP} · VARCHAR(20)`,
    atencionA: `${OP} · VARCHAR(100)`,
    idPaqueteria: `${OP} · TINYINT`,
    sucursal: `${OP} · VARCHAR(20)`,
    recogerEnSucursal: `${OP} · VARCHAR(2)`,
    fletesCalculados: `${OP} · INT`,
  },
  pedidoNombres: {
    num_part: `${OB} · VARCHAR(4) · llave clave`,
    nombre: `${OB} · VARCHAR(50)`,
    depto: `${OP} · VARCHAR(50)`,
    cveColorn: `${OB} · VARCHAR(4)`,
    cveLetran: `${OB} · VARCHAR(4)`,
    cveColord: `${OP} · VARCHAR(4)`,
    cveLetrad: `${OP} · VARCHAR(4)`,
    texto3: `${OP} · VARCHAR(50)`,
    cveColort3: `${OP} · VARCHAR(4)`,
    cveLetrat3: `${OP} · VARCHAR(4)`,
  },
  pedidoNombresPartidas: {
    num_part: `${OB} · VARCHAR(4) · llave clave`,
    kit: `${OB} · VARCHAR(3) · llave clave: num_part de la prenda`,
    clave: `${OB} · VARCHAR(15)`,
    talla: `${OB} · VARCHAR(50)`,
    cantidad: `${OB} · NUMERIC(18,2)`,
    mc: `${OP} · VARCHAR(1)`,
  },
  pedidoDigit: {
    num_part: `${OP} · VARCHAR(3), informativa: pvpeddigit no tiene esa columna`,
    refLogo: `${OB} si el logo es nuevo · VARCHAR(10) · llave clave`,
    logo: `${OB} si el logo ya existe · VARCHAR(20) · llave clave`,
  },
};

/** El resumen de un nodo: qué es y, por llave, «OBLIGATORIA|opcional · tipo
 *  (máx.) · descripción». */
export function explicacionDelNodo(nodo: string) {
  const s = SECCIONES[nodo];
  if (!s) return `Sin explicación escrita para «${nodo}».`;
  const f = FORMATO_DEL_SP[nodo] ?? {};
  const llaves = [...new Set([...Object.keys(f), ...Object.keys(s.campos)])];
  return {
    "qué es": s["qué es"],
    "a dónde va en el NT": s["a dónde va en el NT"],
    "cuándo viaja": s["cuándo viaja"],
    llaves: Object.fromEntries(
      llaves.map((k) => [k, [f[k], s.campos[k]].filter(Boolean).join(" · ")]),
    ),
  };
}

/** Pone `_explicacion` como primera llave de cada nodo de `json` (en un
 *  arreglo, en su primer elemento). No cambia nada más. */
export function conExplicacionPorNodo(json: Record<string, unknown>): Record<string, unknown> {
  const poner = (v: unknown, e: unknown): unknown => {
    if (Array.isArray(v)) return v.length === 0 ? v : [poner(v[0], e), ...v.slice(1)];
    if (typeof v === "object" && v !== null) return { [LLAVE_EXPLICACION]: e, ...v };
    return v;
  };
  return Object.fromEntries(
    Object.entries(json).map(([k, v]) =>
      k === LLAVE_EXPLICACION ? [k, v] : [k, poner(v, explicacionDelNodo(k))],
    ),
  );
}
