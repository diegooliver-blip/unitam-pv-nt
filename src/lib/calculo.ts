import type { DecisionDeFondo } from "@/lib/arte-vectorial";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import type { ProcesoDelArte } from "@/lib/pdf/entrada";
import { nombreDeLogo } from "@/lib/logos-norte-url";
/* Motor de cálculo del pedido. Puro: sin React, sin estado, sin efectos.
 *
 * Vive aparte del store por una razón concreta: los montos no se calculan en
 * el cliente. Este módulo es el que corre también en el servidor (cotizar de
 * @/lib/reno/cotizar), así que el precio que ve el cliente y el que cotiza el
 * servidor salen del MISMO código y de la MISMA Lista de Precios OFICIAL. Si
 * alguien edita el DOM o el estado del navegador, la cotización del servidor
 * no cambia.
 *
 * Decisión de modelo (la que manda en todo lo demás): el bordado vive en el
 * RENGLÓN DE TALLA, no en la partida. El caso real que lo obliga: 5 polos M
 * con IMSS, PEMEX y TELCEL, y 8 XL del mismo modelo con Alpura, CFE y Telmex.
 * Con el bordado colgado de la partida esos dos grupos no se distinguen sin
 * duplicar la prenda. Los cargos (digitalización, express) siguen siendo UNA
 * VEZ POR PARTIDA.
 */
import { redondear, redondear4, sumar } from "@/lib/centavos";
import { tasaIvaDeSucursal } from "@/lib/erp/sucursales-del-erp";
import {
  digitalizacionesDe,
  LLAVE_SUELTA_PENDIENTE,
  type Digitalizacion,
} from "@/lib/digitalizacion";
import type { DigitalizacionSuelta } from "@/lib/digitalizacion-suelta";
import { listaValida, type Lista } from "@/lib/precios";
import {
  conPrecio,
  recodificacionesDelPedido,
  type CargoDeRecodificacion,
} from "@/lib/erp/recodificacion";
import { cuantosTextosDeRuta, precioTexto, rutaDelTexto } from "@/lib/texto-bordado";
import { precioDeClaveDeTexto } from "@/lib/texto-reparto";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import { partidasPorGrupos, renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import {
  CARGO_DIGITALIZACION,
  precioBordado,
  TEXTO_INICIAL,
  type ModoBordado,
  type TamanoBordado,
  type TextoBordado,
} from "@/lib/bordado";

/** Recorte de manga larga a corta: GRATIS SIEMPRE (Diego 2026-10-08, «el corte
 *  de manga es gratis, no lleva costo NUNCA»). No es un monto pendiente de
 *  artículo en el ERP: es $0 fijo. Se anota para producción y no suma. */
export const CARGO_RECORTE_MANGA = 0;
export const SIN_COSTO = "sin costo";

/** Diego 2026-10-08: el pedido Fast (bandera `express` de la partida, Super
 *  Fast del NT) sale del cobro hasta que exista su artículo en el ERP. Sigue
 *  siendo DATO del pedido (producción lo lee), pero su monto es $0 y no entra
 *  a subtotal ni total. */
export const CARGOS_SIN_COBRO = true;
export const SIN_COSTO_POR_AHORA = "sin costo por ahora";

export type Manga = "Original" | "Larga" | "Corta";

/* LO QUE EL AJUSTE DEL ARTE DEJA LISTO PARA EL ERP, y por qué vive en la
 * partida y no en el estado de una pantalla.
 *
 * EL DEFECTO QUE ESTO CIERRA. `logo-imagen.ts` traza el contorno del arte en
 * píxeles, lo encaja en el aro y entrega vértices, segmentos, aro, clave de
 * tamaño y confianza. Hasta aquí el estudio se quedaba con DOS cosas —el PNG y
 * el ancho/alto en cm— y tiraba el resto al cerrar la pantalla. El contorno que
 * se acababa de trazar no llegaba nunca al pedido.
 *
 * Y el ERP lo exige: el logotipo debe traer contorno capturado, y si el aro
 * guardado es 0 o mayor al de la posición, allá se borra el contorno
 * (`conocimiento/negocio/reglas-del-erp.md:176`). Sin esto no había nada que
 * mandar, y no se notaba porque el envío al sistema tampoco se armaba nunca en
 * una venta real.
 *
 * Opcional a propósito: un logotipo del catálogo que ya está digitalizado no
 * vuelve a pasar por el compilador, y ahí no hay contorno nuestro que guardar
 * —lo tiene el ERP—. `undefined` es "este arte no pasó por aquí", que es
 * distinto de un contorno vacío. */
export type ArteAjustado = {
  /** El bastidor con el que se midió. */
  aro: number | null;
  anchoCm: number | null;
  altoCm: number | null;
  /** El contorno trazado, en coordenadas del lienzo de trabajo del ERP. */
  vertices: readonly import("@/lib/logo-compilador").Punto[];
  segmentos: readonly import("@/lib/logo-compilador").Segmento[];
  /** La clave de la variante, vacía si todavía hay que elegirla. */
  claveTamano: string;
  /** El eslabón más débil del ajuste, 0 a 1. Viaja para poder revisarlo. */
  confianza: number;
  /** Píxeles del PNG que se preparó para el sistema. */
  anchoPx: number;
  altoPx: number;
  /** Clave de posición del catálogo del ERP (`linea+sublinea+clave`) contra la
   *  que el ajuste del bordado resolvió la medida. Sin ella, la medida no está
   *  amarrada a ninguna posición. */
  posicionAjuste?: string;
  /** Una persona fijó la medida a mano: el ajuste deja de encuadrar al máximo. */
  medidaFijada?: boolean;
  /** La medida la puso el menú 4.3 como SUGERIDA (Diego, 2026-10-16), no una
   *  persona: al cambiar de tamaño se recalcula. Escribir a mano la apaga. */
  medidaSugerida?: boolean;
  /** C46 (sucursal, 2026-12-21): la persona ESCRIBIÓ esta medida en Ancho ×
   *  Largo. Nada la reemplaza en silencio (ni el ajuste al aro, ni la red del
   *  estudio, ni el bastidor, ni la ficha): si no cabe se marca fuera de límite
   *  y se ofrecen opciones. `medida-del-logotipo-cm.ts`. */
  medidaEscrita?: boolean;
  /** La medida REGISTRADA del logotipo existente en el ERP (bitácora REV-6,
   *  2026-12-04; `erp/medida-del-logotipo.ts`). Mientras `anchoCm`/`altoCm`
   *  sigan siendo ésta, no hubo cambio de tamaño ni se ajusta sola. */
  medidaDelErp?: { anchoCm: number; altoCm: number };
  /** CÓMO SE TRABAJÓ LA FOTO DEL CLIENTE: lo que llegó, el recorte sin fondo,
   *  la vista con puntada, las etapas en palabras de mostrador y la confianza.
   *  Lo llena Paso 3 al terminar el camino automático (`prepararLogotipo`) y
   *  viaja al PDF por `fichasConArte`. NO se guarda en el borrador: son tres
   *  data URL que no caben en localStorage (ver `borrador.ts`). */
  proceso?: ProcesoDelArte;
  /** CUÁL DE LAS DOS IMÁGENES VIAJA AL NT (Diego, 2026-10-07): «Así lo
   *  dejamos» (el recorte limpio, que es `logo`) o «Así se va a bordar» (la
   *  vista con puntada, `proceso.conPuntada`). Ausente = «dejamos», lo de
   *  siempre. Es sólo cuál PNG viaja: no se vuelve a correr la foto. El JPG
   *  del alta, el PDF y el plan lo derivan con `arteAlNtDe`
   *  (`ficha-del-pedido.ts`). Entra a la huella del bordado
   *  (`evidencia-preview.ts`): cambiarlo después de generar tira la firma. */
  imagenAlNt?: "dejamos" | "bordar";
  /** EL FONDO DEL LOGOTIPO QUE CONTINÚA (Diego, 2026-10-20). El resultado del
   *  4.1 entrega UNA imagen, siempre sin fondo, y quien atiende decide:
   *  transparente (sin fondo), claro (blanco) u oscuro (navy de la marca). El
   *  elegido ES el arte del pedido (`logoNombre`): de ahí lo toman la prenda,
   *  el PDF y el alta al NT (`arteAlNtDe`). `fondoBase` guarda el PNG sin
   *  fondo para volver a «transparente» sin correr la foto otra vez. */
  fondoFinal?: "transparente" | "claro" | "oscuro";
  fondoBase?: string;
  /** LA TELA DE MUESTRA DEL ALTA (Diego, 2026-10-08): el par exacto que el NT
   *  valida, pvuTipoTela.Cve_tela + art (AccionesLogotipos.cs:1755-1775), que
   *  ELIGIÓ o CONFIRMÓ quien atiende en el paso del logo. Ausente = pendiente.
   *  Sólo textos: sobrevive al borrador. Va a `EntradaDelAlta.tela`
   *  (`entradaDesdeEleccion`). Ver `erp/sugerir-tela-de-muestra.ts`. */
  telaMuestra?: { cve_tipotela: string; art: string };
  /** EL ARTE LO RECONSTRUYÓ UN MODELO DE IMAGEN a partir de la foto del
   *  cliente, que no alcanzaba, y el cliente lo aceptó con «Usar este». Quién,
   *  con qué modelo, las huellas y cuánto se parece. Sólo textos y números: SÍ
   *  sobrevive al borrador, porque Diseño y el NT tienen que saberlo siempre.
   *  Ver `reconstruir-logotipo.ts`. Ausente = el arte salió de la foto. */
  reconstruccion?: import("@/lib/vector/reconstruir-logotipo").ProcedenciaReconstruida;
  /** «MARCA TU LOGOTIPO» (Diego, 2026-10-07): el recuadro que marcó quien
   *  atiende, en px de la imagen completa que llegó (`src/lib/recorte-manual.ts`).
   *  Sólo cuatro números: SÍ sobrevive al borrador. Es evidencia de qué parte de
   *  la foto entró al pipeline y la caja de partida de «Volver a marcar».
   *  Ausente = arte de antes de esta etapa, o sin foto del cliente. */
  cajaDelUsuario?: import("@/lib/recorte-manual").Caja;
  /** LA FOTO ORIGINAL DEL CLIENTE, PARA «EDITAR LOGOTIPO» (Diego, 2026-11-13:
   *  «no tengo una manera en la plataforma de editar el logotipo que subí»).
   *  Data URL tal como llegó (tablet o QR). A diferencia de `proceso`, SÍ va
   *  al borrador (una sola vez en la tabla `artes`); si no cabe en la cuota,
   *  `guardarBorrador` reintenta sin ella antes de rendirse. */
  recibidaDelCliente?: string;
  /** EL RECORTE DEL USUARIO (Diego, 2026-11-30: «solo permíteles RECORTAR la
   *  imagen, y que REALMENTE se guarde»). `sinRecortar` es la imagen de
   *  trabajo (sin fondo) de ANTES del primer recorte: el respaldo intacto del
   *  que se vuelve a recortar. Nunca viaja aguas abajo (PDF, ficha, ERP usan
   *  `logoNombre`/`fondoBase`, que ya son el recorte); `pedido-json` la quita
   *  y el borrador la suelta antes que el pedido si la cuota no alcanza.
   *  `recorteDelUsuario` es el último rectángulo aplicado, en px de
   *  `sinRecortar`: cuatro números que SÍ sobreviven siempre al borrador y
   *  marcan el arte como ya trabajado (no vuelve al pipeline ni lo pisa la HD).
   *  Ver `src/lib/recorte-del-logotipo.ts`. */
  sinRecortar?: string | undefined;
  recorteDelUsuario?: import("@/lib/recorte-del-logotipo").CajaPx | undefined;
  /** LA VÍA HD (Diego, 2026-10-07, `src/lib/logo-hd.ts`): quién la hizo, a qué
   *  resolución, cuánto tardó cada paso y qué dijo la compuerta. Sólo números
   *  y textos: SÍ sobrevive al borrador. La imagen no viaja aquí: si pasó la
   *  compuerta, ya ES `logoNombre` («Así lo dejamos»). */
  hd?: import("@/lib/logo-hd").ArteHD;
};

export type Eleccion = {
  modo: ModoBordado;
  logo: string;
  logoNombre: string;
  /** true cuando el arte lo sube el cliente: dispara la digitalización. */
  arteDelCliente: boolean;
  /** Lo que el compilador dejó listo para el ERP. Ver `ArteAjustado`. */
  arte?: ArteAjustado;
  tamano: TamanoBordado;
  tipo: string;
  /* CON QUÉ TÉCNICA Y TAMAÑO SE ELIGIÓ ESTA CLAVE DEL CATÁLOGO (v40). La clave
   * de un logotipo ya es una digitalización hecha en UNA técnica y UN tamaño;
   * cambiar la técnica después cobra una nueva (regla D2). Lo anota
   * `setEleccion` vía `conOrigenDeLaClave` y lo lee `digitalizacion.ts`. No
   * existe para el arte del cliente: ese no tiene ninguna digitalización. */
  origenDeLaClave?: { tipo: string; tamano: TamanoBordado };
  /* ESTACIONADO EN 4.1, SIN POSICIÓN ELEGIDA (2026-10-15). `Logo` necesita una
   * clave donde guardar el arte; mientras nadie diga dónde va (4.2), se guarda
   * en la primera posición del ERP con esta marca. Vive en el pedido —no en el
   * estado del Editor— para que sobreviva a salir del estudio y al borrador.
   * Marcada, NO cuenta como bordado: ni se cobra, ni se pinta, ni viaja al NT
   * (`cuentaComoBordado`), y el cierre la bloquea (`logo-sin-posicion.ts`). */
  sinPosicion?: boolean | undefined;
  texto: TextoBordado;
  /* LO QUE NO CABE EN NINGÚN BOTÓN. Mostrador pide cosas que el catálogo no
   * tiene campo para decir: "que quede un dedo más arriba de la bolsa", "el
   * azul un poco más oscuro que la muestra", "centrado con el del otro lado".
   * Sin un sitio donde escribirlo se apunta en un papel y se pierde entre la
   * caja y el taller. Viaja con la partida y se imprime con el pedido.
   *
   * NO CAMBIA NINGÚN CÁLCULO: ni la medida, ni el aro, ni el precio. Es una
   * instrucción para la persona que borda, y así se presenta. */
  nota?: string;
  /* QUÉ SE DECIDIÓ DEL ARTE, GUARDADO DONDE VIVE EL PEDIDO.
   *
   * La decisión del fondo y el mapa de hilos se tomaron en el estudio, y hasta
   * ahora viajaban en un registro aparte, indexado por partida y posición. Eso
   * funcionaba y era frágil: dos verdades del mismo bordado, y la de fuera se
   * pierde en cuanto alguien reordena las partidas o retoma un borrador.
   *
   * Viven aquí porque son parte de lo que se pidió, no de cómo se pintó: la
   * ficha que recibe Diseño y el documento del cliente los necesitan, y los dos
   * leen del pedido.
   *
   * NO CAMBIAN NINGÚN CÁLCULO. Ni la medida, ni el aro, ni el precio. Igual que
   * `nota`, son datos que acompañan al bordado: quitarlos no movería un peso. */
  fondo?: DecisionDeFondo | null;
  mapaHilos?: MapaDeHilos | null;
  /** 2026-12-21 · La COMBINACIÓN DE HILOS (colorway) de la que sale
   *  `mapaHilos` (`personalizacion/combinaciones-de-hilo.ts`). Ausente = la
   *  combinación base del logotipo. `mapaHilos` sigue siendo lo que leen el
   *  PDF y el alta: el id sólo dice de cuál se derivó. No entra en la firma. */
  combinacionId?: string;
  /* EL NOMBRE CON QUE EL LOGOTIPO SE DA DE ALTA EN EL NT. Es el parámetro 1
   * del alta, `descripcion` varchar(60), requerido (`alta-nt/contrato.ts:67`).
   * Lo teclea quien atiende en el cierre (`ListoParaElNT`); NO HAY VALOR POR
   * OMISIÓN: un nombre inventado entraría al catálogo del NT como si alguien
   * lo hubiera decidido. Vacío o ausente = el alta lo reporta como error.
   * No cambia ningún cálculo. */
  descripcion?: string;
  /* SE ACEPTÓ RECODIFICAR (Diego, 2026-10-06): el logotipo es de otra
   * sucursal y se manda a recodificar antes del pedido. Ver
   * `src/lib/erp/recodificacion.ts`. No cambia la medida ni el aro. */
  recodificar?: import("@/lib/erp/recodificacion").Recodificar | null;
  /* DE QUÉ SUCURSAL ES EL LOGOTIPO DEL CATÁLOGO (2026-12-09), anotado al
   * elegirlo cuando es de la sucursal que pide (el de otra lo dice en
   * `recodificar.deSucursal`). Va con su clave: si `logo` cambia por otro
   * camino, el dato viejo no vale. Con él el armado decide con la sucursal del
   * pedido de HOY (`pedido-pv/partidas.ts`, `ligaDe`). No cambia ningún cálculo. */
  logoDeSucursal?: { clave: string; sucursal: string } | null;
  /* DENTRO/FUERA DEL BASTIDOR, DECIDIDO UNA VEZ (Diego, 2026-10-15). La medida
   * escrita se revisa con la mejor medida de la posición (ERP vivo si contestó;
   * si no, catálogo local) y el veredicto se GUARDA aquí con su origen: menú
   * 4.3, «Generar», «Para levantar» y el cierre leen este mismo. Ver
   * `veredictoDelBastidor` en `lib/medida-libre.ts`. No cambia el precio. */
  bastidor?: import("@/lib/medida-libre").VeredictoDelBastidor | undefined;
  /** AVISO DE MEDIDA FUERA DEL BASTIDOR (Diego, 2026-10-16): ya no bloquea.
   *  El texto completo del aviso mientras la medida no quepa; ausente si cabe.
   *  Lo escribe el menú 4.3 junto con `bastidor` (`avisoFueraDeLimite`) para
   *  que el resumen del pedido lo enseñe. */
  medidaFueraDeLimite?: string | undefined;
  /** v44 · P7 · AVISO DE LA PRENDA QUE IMPIDE (REAL): el texto del aviso
   *  mientras la posición pise un detalle validado que no se puede bordar
   *  (`avisosDeLaPrenda`, zona de avisos del estudio). Apaga «Generar»
   *  (`bloqueosParaGenerar`); ausente si nada lo impide. */
  avisoQueImpide?: string | undefined;
  /** SOLICITUD DE LOGOTIPO CERRADA (Diego, 2026-10-23): huella del resumen que
   *  la colaboradora cerró en el cierre (`lib/solicitud-de-logotipo.ts`). Si el
   *  resumen cambia, deja de coincidir y la solicitud se reabre. No cambia
   *  ningún cálculo. */
  solicitudCerrada?: string | undefined;
  generado: boolean;
};

export type RenglonTalla = {
  sku: string;
  talla: string;
  cantidad: number;
  precio: number;
  /** Manga pedida. "Original" respeta la de fábrica; "Corta" sobre una prenda
   * de manga larga implica recorte y su mano de obra por pieza. */
  manga: Manga;
  recorte: boolean;
  /** posición → elección. Cada talla puede llevar su propio juego de logos. */
  elecciones: Record<string, Eleccion>;
  /** 2026-12-09 · GRUPOS DE PIEZAS (`personalizacion/grupos-de-piezas.ts`): los
   *  grupos APARTADOS de esta talla, cada uno con sus piezas y su juego;
   *  `elecciones` es el juego del grupo activo. Ausente = un grupo por todo. */
  grupos?: import("@/lib/personalizacion/grupos-de-piezas").GrupoDePiezas[];
  grupoActivo?: string;
  /** 2026-12-21 · CONTRATO POR PIEZA: la manga y el recorte PROPIOS del grupo
   *  activo cuando difieren de los de la talla (`manga`/`recorte` siguen
   *  siendo los de la talla). Sólo existen con `grupos`; ausentes = los de la
   *  talla. Los apartados llevan los suyos en `GrupoDePiezas`. */
  mangaDelActivo?: Manga;
  recorteDelActivo?: boolean;
  /* De dónde se surte esta talla y cuánto hay. Traducido de PedidoItemTalla del
   * ERP, que lleva CantidadAlmacen, CantidadTienda, CantidadTraspaso y
   * ExistenciaAlmacen. Opcional porque hoy no hay feed de inventario: sin él,
   * la existencia se declara sin verificar en vez de inventarse.
   * Ver src/lib/existencia.ts */
  disponibilidad?: import("@/lib/existencia").Disponibilidad;
  /** 2026-12-30 · Piezas que la colaboradora decidió tomar de TIENDA; el resto
   *  sale de almacén (`surtido.ts`). Ausente = nadie lo ha decidido: va la
   *  propuesta (de tienda lo que alcance). No cambia ningún monto. */
  deTienda?: number;
  /** Talla vigente sin existencia en tienda ni almacén al elegirla (ERP en
   * vivo): el pedido se guarda como cotización, no se levanta.
   * `estado-de-talla.ts` R12 · Diego 2026-10-06. */
  soloCotizacion?: boolean;
  /** 2026-12-04 (NV-6) · El ERP confirmó este SKU al copiar una compra
   * (`comprar-otra-vez.ts`, `/erp/articulo`): la talla existe y se puede
   * capturar aunque el catálogo de la plataforma no la tenga. Con la marca,
   * `problemasDeLaPartida` no la frena por «no existe en este modelo». */
  tallaDelErp?: boolean;
};

export type Partida = {
  id: string;
  grupo: string;
  modelo: string;
  descripcion: string;
  color: string;
  genero: string;
  material: string;
  mangaBase: string;
  lista: string;
  /* LA LISTA DEL BORDADO PUEDE SER OTRA (v41, H8). En el ERP el logotipo toma
   * la lista preferida del cliente o MENUDEO, sin mirar la de la prenda
   * (`UscLogotipoEdit.cs:808-834`), y el SP de pedido la valida aparte
   * (`spu_Pedidos_Ins_Upd.sql:725-731`). Ausente = la misma de la prenda. */
  listaBordado?: string;
  mc: boolean;
  renglones: RenglonTalla[];
  express: boolean;
  costoCintas: number;
  /** Lo que se marcó en el carrito o en el cierre: si esta prenda lleva
   *  bordado. `undefined` = nadie lo ha dicho; entonces se deduce de si ya
   *  tiene bordados (`llevaBordado` en `bordado-para-todas.ts`). NO CAMBIA
   *  NINGÚN CÁLCULO: lo que se cobra sigue saliendo de las elecciones. */
  llevaBordado?: boolean;
  /** 2026-10-23 · Lo que «aplicar a todas» no puso en esta prenda y por qué
   *  (`bordado-para-todas.ts`). Sólo aviso de pantalla: no cambia ningún monto. */
  noAplicado?: { posicion: string; motivo: string }[];
  /** 2026-10-23 · Si el bordado lo puso «aplicar» (a todas, o la
   *  PERSONALIZACIÓN que se prendió en la hoja): de qué prenda vino y la huella
   *  de lo que se le puso (`bordado-para-todas.ts`). Si la huella ya no
   *  coincide, la editaron a mano. No cambia ningún monto. */
  aplicada?: { origenId: string; huella: string; deHuella?: string };
  /** 2026-12-09 · SKU de la talla cuyo grupo de piezas se está editando: el
   *  estudio escribe sólo en ella (`grupos-de-piezas.ts`). No cambia montos. */
  grupoEnEdicion?: string;
};

export type Opciones = {
  surtirParcial: boolean;
  prendasDanadas: boolean;
  todoMC: boolean;
  ivaDesglosado: boolean;
  incluirLogo: boolean;
  incluirCinta: boolean;
};

export type Entrega = {
  tipo: "TIENDA" | "DOMICILIO";
  calle: string;
  numExt: string;
  numInt: string;
  colonia: string;
  codigoPostal: string;
  municipio: string;
  estado: string;
  atencionA: string;
  telefono: string;
  /** pvpedobserv.DDireccion2 (@pCalle2) y .Celular (@pCelular). Opcionales para
   *  no romper borradores viejos; ver src/lib/erp/entrega-domicilio.ts. */
  calle2?: string | undefined;
  celular?: string | undefined;
  paqueteria: string;
  /* R9 · La fecha se acuerda EN VOZ ALTA y hoy no queda en ningun lado. Aqui
   * queda, junto con la conformidad del cliente. Ver src/lib/entrega-plazo.ts */
  fechaEntrega: string;
  fechaAceptada: boolean;
};

export type Encabezado = {
  cliente: string;
  clienteClave: string;
  rfc: string;
  correo: string;
  telefono: string;
  ordenCompra: string;
  agente: string;
  sucursal: string;
  lista: string;
  condicionPago: string;
  tipoDocumento: string;
  montoApartado: number;
  /** El cliente venía de la base: sus logotipos ya están digitalizados. */
  registrado: boolean;
  regimenFiscal: string;
  usoCfdi: string;
  tipoPersona: string;
  /** 2026-10-25 · ¿Va a facturar? Se contesta en «¿Cuánto deja hoy?» (o en el
   *  alta del cliente nuevo). `null`/ausente = nadie lo ha preguntado: el RFC
   *  que trae del ERP un cliente registrado NO es un «sí» (`facturaDe`, sat.ts). */
  factura?: boolean | null | undefined;
  /** v41 · Listas que el ERP le permite a este cliente (`listasHabilitadas`,
   *  candado de `spu_Pedidos_Ins_Upd`). Ausente = no vino del bridge: se
   *  ofrecen todas, como antes. */
  listasHabilitadas?: Lista[] | undefined;
  /** v41 · `RM00101.CUSTPRIORITY` del cliente; `null` = el ERP no la trajo. */
  prioridad?: number | null | undefined;
  /** 2026-10-31 · El nombre se está tecleando en la búsqueda del cliente
   *  registrado y aún no se elige ni se sigue «solo con el nombre»: lo
   *  tecleado no es todavía el cliente del pedido (hilo y reglas lo ignoran). */
  buscandoCliente?: boolean | undefined;
  /** 2026-10-14 · «CONFIRMAR TELA DE MUESTRA»: quién, cuándo y la huella de lo
   *  confirmado (`src/lib/erp/confirmacion-de-telas.ts`). Se cae sola si cambia. */
  confirmacionTelas?: import("@/lib/erp/confirmacion-de-telas").ConfirmacionDeTelas | undefined;
  /** 2026-10-14 · Cada cambio de lista con prendas ya capturadas: quién,
   *  cuándo, de cuál a cuál, totales y motivo (`src/lib/bitacora-de-listas.ts`). */
  bitacoraListas?: import("@/lib/bitacora-de-listas").CambioDeLista[] | undefined;
};

export const OBSERVACIONES_DEFAULT = [
  "Una vez facturado el apartado no se aceptará ningún tipo de modificación, devolución o cancelación.",
  "Es obligatorio presentar este comprobante para la entrega del pedido.",
  "Favor de firmar de conformidad este apartado.",
].join("\n");

export const ELECCION_INICIAL: Eleccion = {
  modo: "imagen",
  logo: "",
  logoNombre: "",
  arteDelCliente: false,
  tamano: "chico",
  /* Dry action viene puesto porque es lo que se pide en 7 de cada 10 pedidos
   * (Diego, 2026-09-15). Traer la técnica equivocada no es neutral: obliga a
   * cambiarla en cada partida, y la que se olvida sale mal a producción. Se
   * cambia en un toque cuando toca otra. */
  tipo: "Bordado dry action",
  texto: TEXTO_INICIAL,
  generado: false,
};

/* ── Cálculo ─────────────────────────────────────────────────────────────── */

export function piezasDe(p: Partida): number {
  return p.renglones.reduce((a, r) => a + r.cantidad, 0);
}

/** Lo que cuestan las prendas de una partida, sin bordado ni cargos.
 *
 * Existe porque este `reduce` estaba escrito a mano en seis lugares —el
 * ticket, el documento impreso, el resumen del carrito, el cotizador y dos
 * veces aquí mismo—. Seis copias del mismo peso: la que se corrija primero
 * deja mintiendo a las otras cinco. */
export function subtotalPrendasDe(p: Partida): number {
  return p.renglones.reduce((a, r) => a + importeDeRenglon(r), 0);
}

/** El importe de UNA talla de la partida: sus piezas por su precio de lista,
 *  sin IVA (el mismo criterio del unitario que se enseña «c/u + IVA») y sin
 *  bordado ni cargos, que son de la partida y no de la talla. La suma de los
 *  renglones de una partida es `subtotalPrendasDe`, la parte de prenda de
 *  `importeDe`: sale de aquí mismo, no de una segunda cuenta. No redondea, como
 *  no redondea `subtotalPrendasDe`: a centavos redondea quien lo enseña
 *  (`formatoMXN`) y quien cobra (`calcularTotales`). */
export function importeDeRenglon(r: Pick<RenglonTalla, "cantidad" | "precio">): number {
  return r.cantidad * r.precio;
}

/** EL PUNTO COMÚN de «esta elección es un bordado del pedido»: lleva logotipo
 *  o texto Y tiene posición elegida. Una elección estacionada en el 4.1
 *  (`sinPosicion`) no se cobra, no se pinta ni sale al NT. */
export function cuentaComoBordado(e: Eleccion | undefined): e is Eleccion {
  return Boolean(e && !e.sinPosicion && (e.logo || e.texto.texto.trim()));
}

/** ¿Se EMPEZÓ un bordado en esta elección? Lleva logotipo o texto, tenga o no
 *  posición. Es `cuentaComoBordado` sin la posición: lo que distingue «Falta
 *  definir el bordado» de una prenda lisa desde que el carrito ya no marca
 *  «Lleva bordado» (Diego, 2026-11-23). */
export function empezoBordado(e: Eleccion | undefined): e is Eleccion {
  return Boolean(e && (e.logo || e.texto.texto.trim()));
}

export function bordadosDeRenglon(r: RenglonTalla): Eleccion[] {
  return Object.values(r.elecciones).filter(cuentaComoBordado);
}

export function bordadosDe(p: Partida): Eleccion[] {
  return renglonesPorGrupo(p.renglones).flatMap(bordadosDeRenglon);
}

/** LO QUE CUESTA UN BORDADO, Y POR QUÉ EL TEXTO NO PASA POR EL MISMO CAMINO.
 *
 * Un logotipo de imagen se cobra por técnica y tamaño: `precioBordado()` busca
 * su artículo en la matriz técnica × tamaño de la lista oficial.
 *
 * UN TEXTO NO TIENE TAMAÑO. Sus dos artículos —`LG006A` «1 BORDADO TEXTO» y
 * `LG007A` «2 BORDADO TEXTO 1 Y TEXTO 2»— traen `tamano: ""` y no están en esa
 * matriz, así que `precioBordado()` NO LOS ENCONTRABA y cobraba el texto como
 * si fuera un logotipo de esa técnica y ese tamaño: un texto en «Bordado /
 * Grande» salía en $111.21 en vez de $31.90, en un pedido firmado por el
 * cliente. Ver `src/lib/texto-bordado.ts`.
 *
 * Cuál de los dos artículos toca lo dice la POSICIÓN, no la vendedora: el
 * catálogo real distingue «BORDAR TEXTO LADO IZQUIERDO» de «BORDAR TEXTO 1 Y
 * TEXTO 2 LADO IZQUIERDO». Por eso aquí se recorren las elecciones CON SU
 * CLAVE y no con `bordadosDeRenglon`, que solo devuelve los valores.
 *
 * El precio se multiplica por las piezas de ESE renglón, no por las de toda la
 * partida. */
export function precioDeUnBordado(e: Eleccion, clavePosicion: string, lista: string): number {
  if (e.modo === "texto") {
    /* `null` significa que el artículo NO SE VENDE en esa lista —no que valga
     * cero—. Aquí hay que devolver un número, así que se devuelve cero y la
     * pantalla lo dice con todas sus letras («sin precio en esta lista»),
     * igual que ya hace con los logotipos sin precio. Nunca se cierra en
     * silencio un texto regalado. */
    /* El artículo lo deciden la posición Y la ruta de renglones con la regla
     * ÚNICA (`articuloDeRuta` vía `cuantosTextosDeRuta`), la misma del PV
     * (pedido-pv/partidas.ts), del NT (pedido-nt/armar.ts) y de la pantalla
     * (`cobroDeTexto`): un renglón LG006A, dos o más LG007A («13» y «23»
     * incluidos). Sólo «123» deja el tercero como hueco (`HUECO_RUTA_123`).
     * 2026-11-23 · Con CLAVE ELEGIDA (texto-reparto.ts) cobra la clave × piezas,
     * no los renglones capturados. */
    if (e.texto.clave) return precioDeClaveDeTexto(e.texto.clave, listaValida(lista)) ?? 0;
    const cuantos = cuantosTextosDeRuta(
      rutaDelTexto(e.texto.texto, e.texto.nombresPorPieza),
      clavePosicion,
    );
    return precioTexto(cuantos, listaValida(lista)) ?? 0;
  }
  /* El escalón cobrado sale de la medida con la regla del NT (Diego,
   * 2026-11-04), no de la tarjeta tocada: `escalonCobrado`. */
  return precioBordado(e.tipo, escalonCobrado(e), listaValida(lista));
}

export function costoBordadoDe(p: Partida): number {
  return renglonesPorGrupo(p.renglones).reduce(
    (a, r) =>
      a +
      Object.entries(r.elecciones).reduce((b, [clave, e]) => {
        if (!cuentaComoBordado(e)) return b;
        return b + precioDeUnBordado(e, clave, p.listaBordado ?? p.lista) * r.cantidad;
      }, 0),
    0,
  );
}

/** Siempre $0: el recorte de manga es gratis (Diego 2026-10-08). Se conserva
 *  la función porque el resumen y el pedido al ERP la leen. */
export function costoRecorteDe(_p: Partida): number {
  return CARGO_RECORTE_MANGA;
}

/** Cargos derivados, nunca guardados como bandera: una vez por partida.
 *
 * La digitalizacion NO esta aqui a proposito. Se cobra una vez por TAMANO DE
 * LOGOTIPO en todo el pedido, no por partida (R25, proceso-02 2026-09-11):
 * cobrarla aqui le cobraba cinco veces lo mismo al cliente que pone el mismo
 * logo en cinco prendas. Vive en serviciosDe(), al nivel del pedido. */
export function cargosDe(p: Partida): { concepto: string; monto: number; demo: boolean }[] {
  const out: { concepto: string; monto: number; demo: boolean }[] = [];
  const piezas = p.renglones.reduce((a, r) => a + (r.recorte ? r.cantidad : 0), 0);
  /* Diego 2026-10-08: el recorte de manga es gratis SIEMPRE (monto $0 fijo,
   * «sin costo»); el pedido Fast se anota con $0 y «sin costo por ahora»
   * hasta que exista su artículo en el ERP. Los dos viajan a producción. */
  if (piezas > 0)
    out.push({
      concepto: `Recorte de manga (${piezas} pzas) · ${SIN_COSTO}`,
      monto: 0,
      demo: false,
    });
  /* 2026-11-24 · El pedido Fast ya no es cargo de la partida: es del PEDIDO y
   * lo calcula `cargoFastDelPedido` (+$40 por logotipo, +$50 por digitalización). */
  return out;
}

/** PEDIDO FAST (orden de Diego, 2026-11-24): «+$40 por CADA logotipo y +$50 por
 *  CADA digitalización de logo. Textos, cintas y corte de mangas NO tienen
 *  fast. Las recodificaciones no se cobran».
 *
 *  Los $40 y $50 son los recargos SuperFast del ERP CON IVA: `pvPrecioSF`
 *  (SELECT 2026-11-23) trae IdTamano 2/3/4 = 34.48 (bordado) e IdTamano 9 =
 *  43.10 (digitalización), sin IVA; × 1.16 = 40.00 y 50.00. Aquí van SIN IVA,
 *  como todo monto del subtotal. En el ERP el recargo va DENTRO del precio
 *  unitario del bordado (`CambioPrecioSuperFast`), o sea por pieza bordada:
 *  aquí igual, cada logotipo cuenta × las piezas de su renglón. Los textos
 *  (modo «texto») no cuentan; las recodificaciones no entran al conteo. */
export const RECARGO_FAST_LOGOTIPO = 34.48;
export const RECARGO_FAST_DIGITALIZACION = 43.1;

export type CargoFast = {
  activo: boolean;
  logotipos: number;
  digitalizaciones: number;
  monto: number;
};

export function cargoFastDelPedido(
  partidas: readonly Partida[],
  incluirLogo: boolean,
  sueltas: readonly DigitalizacionSuelta[] = [],
): CargoFast {
  partidas = partidasPorGrupos(partidas);
  const activo = partidas.some((p) => p.express);
  if (!activo) return { activo, logotipos: 0, digitalizaciones: 0, monto: 0 };
  let logotipos = 0;
  if (incluirLogo)
    for (const p of partidas)
      for (const r of p.renglones)
        for (const e of Object.values(r.elecciones))
          if (cuentaComoBordado(e) && e.modo !== "texto") logotipos += r.cantidad;
  const digitalizaciones = serviciosDe(
    partidasConBordado(partidas as Partida[], incluirLogo),
    sueltas,
  ).length;
  const monto = redondear(
    logotipos * RECARGO_FAST_LOGOTIPO + digitalizaciones * RECARGO_FAST_DIGITALIZACION,
  );
  return { activo, logotipos, digitalizaciones, monto };
}

/** Servicios del PEDIDO, no de la partida. Hoy solo la digitalizacion.
 *
 * R24: sin esta linea el pedido no recibe seguimiento. Por eso es una linea de
 * verdad, con su monto, y no una bandera escondida en el calculo. */
export function serviciosDe(
  partidas: Partida[],
  sueltas: readonly DigitalizacionSuelta[] = [],
): { concepto: string; monto: number; detalle: Digitalizacion }[] {
  /* v40 · una línea por digitalización que SE COBRA (logotipo + técnica +
   * tamaño), con el precio del artículo de su técnica: LG012A bordado, LG013A
   * impreso. Las «por confirmar» y «por cotizar» no son líneas: no suman. */
  return digitalizacionesDe(partidasPorGrupos(partidas), "MENUDEO", sueltas).map((d) => ({
    /* EL MONTO VA SIN IVA y el concepto lo dice: en otra tarjeta la misma
     * digitalización sale con IVA ($160.00 = $137.93 × 1.16), y sin la
     * etiqueta parecían dos precios distintos. */
    concepto: `Digitalización de ${d.id.startsWith(LLAVE_SUELTA_PENDIENTE) ? "logotipo pendiente de subir" : nombreDeLogo(d.logo, d.logoNombre, "arte del cliente")} (${d.tecnica}, ${d.tamano}) · + IVA`,
    monto: d.monto ?? CARGO_DIGITALIZACION,
    detalle: d,
  }));
}

/** Las partidas como cuentan para la digitalización y la recodificación: con
 *  el bordado apagado («Quitar el bordado», `opciones.incluirLogo` en false)
 *  sus logotipos no se bordan, así que tampoco se cobran ni viajan al PV. Las
 *  digitalizaciones sueltas no dependen de esto (son un producto aparte). */
export function partidasConBordado<T extends Pick<Partida, "renglones">>(
  partidas: T[],
  incluirLogo: boolean,
): T[] {
  return incluirLogo
    ? partidas
    : partidas.map((p) => ({
        ...p,
        /* Grupos de piezas (2026-12-09): apagar el bordado apaga también los
         * juegos apartados; si se quedaran, `renglonesPorGrupo` los abriría y
         * se cobraría su digitalización con el bordado apagado. */
        renglones: p.renglones.map((r) => {
          if (!r.grupos) return { ...r, elecciones: {} };
          const { grupos: _g, grupoActivo: _a, ...resto } = r;
          return { ...resto, elecciones: {} };
        }),
      }));
}

/** Las recodificaciones del pedido con su monto, que desde el 2026-11-24 es
 *  siempre $0 (antes: digitalización LG012A/LG013A a precio de lista). */
export function recodificacionesConPrecio(partidas: Partida[]): CargoDeRecodificacion[] {
  /* RECODIFICACIONES GRATIS SIEMPRE (Diego, 2026-11-24): $0, con o sin Fast.
   * Sustituye el cobro como digitalización del 2026-10-16. Se siguen listando
   * (carrito, cierre, PDF) para que se vea que van sin costo. */
  return conPrecio(recodificacionesDelPedido(partidas), () => 0);
}

export function importeDe(p: Partida, o: Opciones): number {
  const prendas = subtotalPrendasDe(p);
  const bordado = o.incluirLogo ? costoBordadoDe(p) : 0;
  const cintas = o.incluirCinta ? p.costoCintas : 0;
  return prendas + bordado + cintas + cargosDe(p).reduce((a, c) => a + c.monto, 0);
}

export type Totales = {
  prendas: number;
  partidas: number;
  subtotalPrendas: number;
  subtotalBordados: number;
  cargos: number;
  subtotalCintas: number;
  subtotal: number;
  tasaIva: number;
  iva: number;
  /** El IVA que viaja al NT (`pvpedidos.iva` de `Usp_InsPedidoPv`): el mismo
   *  subtotal × tasa, a CUATRO decimales (`redondear4`, Diego 2026-10-08). No
   *  sustituye a `iva`: pantalla, PDF y cobro siguen a centavos. */
  ivaNt: number;
  total: number;
  totalLogotipos: number;
  totalMC: number;
  /** Pendiente: no existe peso por SKU en ninguna fuente real. No se estima. */
  pesoKg: number | null;
};

export function calcularTotales(
  partidas: Partida[],
  opciones: Opciones,
  sucursal: string,
  /** La digitalización como producto (`digitalizacion-suelta.ts`, 2026-11-04). */
  sueltas: readonly DigitalizacionSuelta[] = [],
): Totales {
  let prendas = 0;
  let subtotalPrendas = 0;
  let bordados = 0;
  let subtotalCintas = 0;
  let cargos = 0;
  let totalLogotipos = 0;
  let totalMC = 0;
  partidas = partidasPorGrupos(partidas); // grupos de piezas: cada uno cobra sus piezas

  for (const p of partidas) {
    prendas += piezasDe(p);
    subtotalPrendas += subtotalPrendasDe(p);
    bordados += costoBordadoDe(p);
    totalLogotipos += bordadosDe(p).length;
    cargos += cargosDe(p).reduce((a, c) => a + c.monto, 0);
    if (opciones.incluirCinta) subtotalCintas += p.costoCintas;
    if (p.mc || opciones.todoMC) totalMC += 1;
  }

  // R25: una digitalizacion por tamano de logotipo en TODO el pedido.
  // Con el bordado apagado no se cobra la digitalización de logos que no se bordan.
  const conBordado = partidasConBordado(partidas, opciones.incluirLogo);
  const servicios = serviciosDe(conBordado, sueltas).reduce((a, x) => a + x.monto, 0);
  cargos += servicios;
  /* RECODIFICACIÓN: gratis siempre desde el 2026-11-24 (Diego); no suma. */
  /* PEDIDO FAST del pedido (2026-11-24): recargo por logotipo y digitalización. */
  cargos += cargoFastDelPedido(partidas, opciones.incluirLogo, sueltas).monto;

  /* A CENTAVOS, CADA RENGLÓN DEL DESGLOSE. Antes nada se redondeaba: el IVA
   * salía con doce decimales, el total los heredaba y la comparación contra lo
   * que el cliente firmó —y contra lo que calcula el servidor— veía residuos
   * que la pantalla escondía al formatear. Cada monto se lleva a centavos y el
   * total es la suma EXACTA de los dos que se imprimen (subtotal + IVA): lo
   * que el cliente lee arriba suma lo que lee abajo. El porqué del redondeo
   * «al par» y la diferencia con el IVA por renglón del ERP viven en
   * `centavos.ts`. */
  const subtotalBordados = redondear(opciones.incluirLogo ? bordados : 0);
  const subtotal = sumar(subtotalPrendas, subtotalBordados, subtotalCintas, cargos);
  const tasaIva = tasaIvaDeSucursal(sucursal).tasa; // TaxSchid → TX00201 (sucursales-del-erp.ts)
  const iva = redondear(subtotal * tasaIva);

  return {
    prendas,
    partidas: partidas.length,
    subtotalPrendas: redondear(subtotalPrendas),
    subtotalBordados,
    cargos: redondear(cargos),
    subtotalCintas: redondear(subtotalCintas),
    subtotal,
    tasaIva,
    iva,
    ivaNt: redondear4(subtotal * tasaIva),
    total: sumar(subtotal, iva),
    totalLogotipos,
    totalMC,
    pesoKg: null,
  };
}
