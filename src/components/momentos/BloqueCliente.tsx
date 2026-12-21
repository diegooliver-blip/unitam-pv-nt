import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ReceiptText, Store, TriangleAlert } from "lucide-react";
import { Aviso, ChipsOpcion, TecladoNumerico } from "@/components/ficha";
import { BurbujaOpcion, Escena, Espera, Pregunta } from "@/components/tela";
import type { OpcionChip } from "@/components/ficha";
import { formatoTelefono } from "@/lib/momentos";
import { turnoDelAlta } from "@/lib/solo-continuar";
import type { Hueco } from "@/lib/momentos";
import { usePedido } from "@/lib/pedido-erp";
import { useNivelAtras, useSubNodo } from "@/lib/atras";
import { useMarcarPaso } from "@/components/flujo/navegacion";
import { avisoDeTasa } from "@/lib/iva-frontera";
import { claveBaseDelNombre, MAX_CLAVE, motivoClave, revisarClave } from "@/lib/clave-cliente";
import { CLIENTES_SIN_CLAVE_POR_EL_RFC } from "@/lib/rfc-de-cliente";
import {
  correoCompleto,
  correoInterno,
  CP_VALIDO,
  etiqueta,
  nombrePersona,
  personaDeRfc,
  regimenesPara,
  rfcValido,
  telefonoCompleto,
  RFC_MOSTRADOR,
  USO_CFDI_DEFAULT,
  USOS_CFDI,
} from "@/lib/sat";

/* EL CLIENTE, PREGUNTADO DE UNO EN UNO.
 *
 * EL DEFECTO QUE ESTE ARCHIVO VIENE A QUITAR.
 *
 * El alta de hoy (src/components/flujo/AltaClienteNuevo.tsx) pinta siete
 * controles fiscales vacíos —RFC, código postal, régimen, uso de CFDI,
 * sucursal, lista y el botón de cambiar— ANTES de que nadie haya contestado si
 * el cliente va a facturar. Nueve de cada diez pedidos de mostrador no
 * facturan, así que lo normal es que esos siete controles existan para no
 * usarse: la vendedora los lee en voz alta para comprobar que no le faltó
 * nada, con el cliente esperando. Aquí un control no se pinta hasta que su
 * dato toca (P9), y solo hay una pregunta abierta a la vez (P2).
 *
 * DE DÓNDE SALEN LAS REGLAS.
 *
 * De AltaClienteNuevo, literalmente: el criterio de `listo`, el orden, los
 * mensajes y el manejo del RFC son los suyos. Lo que cambia es la FORMA —la
 * ficha viva en vez del formulario—, no el negocio. Las validaciones siguen
 * viviendo en sat.ts y clave-cliente.ts; aquí no se escribe ninguna.
 *
 * POR QUÉ LA LISTA DE HUECOS SE ARMA AQUÍ Y NO CON `huecosDe`.
 *
 * momentos.ts cuenta lo fiscal como UN renglón de la ficha, que es lo correcto
 * para el documento: el cliente lee "Datos fiscales" y ve si están o no. Pero
 * para preguntarlo hacen falta cuatro turnos —RFC, CP, régimen, uso— porque
 * cada uno depende del anterior: el régimen que se ofrece sale del RFC. Así
 * que la ficha se queda con su renglón (mismo id, `cliente.fiscal`) y la
 * captura lo abre en cuatro. Si esto se resolviera partiendo el renglón en la
 * ficha, el cliente vería cuatro huecos donde solo hay un dato.
 */

/** Los turnos de la captura. No son pasos numerados: son los datos, en el
 * orden en que se dicen en mostrador. */
type Paso = "nombre" | "tel" | "factura" | "rfc" | "cp" | "regimen" | "correo" | "clave";

/** El orden de los turnos en pantalla: decide si la escena va o vuelve. */
const ORDEN: (Paso | "cierre")[] = [
  "nombre",
  "tel",
  "correo",
  "factura",
  "rfc",
  "cp",
  "regimen",
  "clave",
  "cierre",
];

const MOTIVO = {
  nombre: "Es el nombre que va impreso en el pedido.",
  tel: "Es para mandarle el logotipo a autorizar antes de bordarlo.",
  factura: "Si factura, el SAT pide RFC, régimen y uso de CFDI desde el alta.",
  fiscal: "Con catálogos vigentes del SAT. Sin esto la factura se rechaza.",
  correo: "Por ahí se le manda la autorización del logotipo.",
  clave: "Es su identidad en el ERP: por ahí le cuelgan sus logotipos y su historial.",
} as const;

/* QUÉ FALTA, dicho una sola vez.
 *
 * El mismo dato en blanco se nombra en tres lugares -el renglón de la hoja, la
 * pregunta viva cuando le toca su turno, y la línea bajo el botón de salida-, y
 * los tres tienen que decir exactamente lo mismo: si el renglón dice una cosa y
 * la pregunta otra, la colaboradora deja de creerle a la hoja. Tener el texto
 * tres veces escrito era tener tres verdades esperando a separarse. */
const FALTA = {
  nombre: "Todavía no sé a quién se le levanta el pedido.",
  tel: "Falta el WhatsApp, diez dígitos.",
  factura: "Falta decir si va a facturar.",
  fiscal: "Para facturar faltan RFC, código postal, régimen y uso de CFDI.",
  correo: "Falta el correo del cliente.",
} as const;

/* "Te faltan 2" se lee como un contador; "te faltan dos" se lee como alguien
 * que está enfrente. El aviso es lo único que el cliente ve cuando algo no
 * cuadra, así que ahí sí se escribe como se habla. */
const LETRAS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"];
const enLetras = (n: number): string => LETRAS[n] ?? String(n);

export function BloqueCliente({
  onListo,
  desdeAtras = false,
  abrirEn,
}: {
  onListo: () => void;
  /** Abre en ese turno («¿A nombre de quién?» abre lo fiscal, 2026-12-21). */
  abrirEn?: Paso;
  /** Se llegó con la flecha desde prendas: abre el último turno contestado. */
  desdeAtras?: boolean;
}) {
  const { encabezado: e, setEncabezado, entrega, setEntrega } = usePedido();

  /* null = todavía no se pregunta. Se deduce del RFC al volver al bloque: si
   * ya hay datos fiscales capturados, es que dijo que sí. Igual que el alta. */
  const [factura, setFactura] = useState<boolean | null>(() =>
    /* El RFC genérico de mostrador es justo el «no factura»: leerlo como «sí»
     * reabría el código postal al volver con la flecha a un cliente de
     * mostrador ya completo. */
    typeof e.factura === "boolean" ? e.factura : e.rfc ? e.rfc !== RFC_MOSTRADOR : null,
  );
  /* Las claves reales del ERP ya NO viajan al navegador (auditoría H4): el
   * servidor propone la clave para el nombre y contesta si una clave ya está
   * ocupada (`revisarClaveEnDirectorio`). Aquí solo se guarda cuántas hay para
   * comparar y las que el servidor dijo que están ocupadas. `null` = todavía
   * no contestó, que es lo mismo que antes «las claves no han cargado». */
  /* 2026-12-21 (comentario 14): la clave ya NO se decide contra el índice
   * estático. Aquí sólo se propone la BASE desde el nombre; el bridge le busca
   * sufijo libre contra el ERP al dar de alta (`bridge/alta-cliente.ts`). El
   * directorio queda en null: el turno de la clave no se enseña. */
  const [directorio] = useState<{
    comparadas: number;
    repetidas: string[];
  } | null>(null);
  const claves = directorio?.repetidas ?? [];
  /* La última clave que el servidor ya comprobó. Mientras la del campo no sea
   * esa, la clave NO está «ok»: si lo estuviera, el alta se completaría —y
   * pasaría sola a prendas— antes de saber si está repetida. */
  const [revisada, setRevisada] = useState<string | null>(null);
  const [tocoClave, setTocoClave] = useState(false);
  /** Turno que se reabrió a mano tocando un renglón ya escrito. */
  /* AL VOLVER CON LA FLECHA se abre el último turno contestado. Con `null`,
   * un alta completa se daba por lista otra vez en el primer render y
   * `onListo` rebotaba a prendas: atrás no hacía nada visible. */
  const [editando, setEditando] = useState<Paso | null>(() =>
    abrirEn
      ? abrirEn
      : desdeAtras &&
          e.cliente.trim().length > 1 &&
          (telefonoCompleto(e.telefono) || correoCompleto(e.correo))
        ? e.rfc && e.rfc !== RFC_MOSTRADOR
          ? "regimen"
          : "factura"
        : null,
  );
  /* P8 · La validación aparece al SALIR del dato, no mientras se teclea. Un
   * teléfono de cuatro dígitos no está mal: está a medio escribir, y regañarlo
   * en el tercer dígito enseña a ignorar los avisos. */
  const [intento, setIntento] = useState<Paso | null>(null);
  const indiceAnterior = useRef(0);

  const nombre = e.cliente.trim();
  const nombreOk = nombre.length > 1;
  const telOk = telefonoCompleto(e.telefono);
  const correoOk = correoCompleto(e.correo);
  /* TELÉFONO O CORREO, UNO DE LOS DOS (Diego, 2026-11-13: «con que ponga
   * telefono o correo, uno de los dos, ya permitele continuar»). Sustituye
   * el correo obligatorio del 2026-11-06. El WhatsApp se puede saltar con
   * «No tiene WhatsApp» y entonces el correo es obligatorio; con WhatsApp,
   * el correo se puede dejar vacío. Lo que se escribe a medias no sirve. */
  const telVacio = e.telefono.replace(/\D/g, "").length === 0;
  const [sinWhatsApp, setSinWhatsApp] = useState(() => telVacio && correoOk);
  const telResuelto = telOk || (sinWhatsApp && telVacio);
  const correoVacio = e.correo.trim() === "";
  const correoSirve = correoOk || (telOk && correoVacio);
  /* El correo no tiene largo correcto: «x@gmail.co» ya es válido a media
   * escritura. Su turno sólo se cierra con «Seguir» o Enter. */
  const [correoDicho, setCorreoDicho] = useState(
    () => correoOk || ((desdeAtras || abrirEn !== undefined) && telOk && correoVacio),
  );
  const rfcOk = rfcValido(e.rfc);
  const cpOk = CP_VALIDO(entrega.codigoPostal);
  const persona = personaDeRfc(e.rfc);
  const fiscalOk = rfcOk && cpOk && !!e.regimenFiscal && !!e.usoCfdi;
  const claveEnCampo = e.clienteClave.trim().toUpperCase();
  const estadoBase = revisarClave(e.clienteClave, claves);
  const comprobandoClave = estadoBase === "ok" && revisada !== claveEnCampo;
  const estadoClave = comprobandoClave ? "vacia" : estadoBase;

  /* MISMO criterio que AltaClienteNuevo. Si aquí se relajara, habría dos
   * verdades sobre cuándo un cliente está completo y el ERP recibiría altas
   * que una pantalla acepta y la otra no. */
  const listo =
    nombreOk &&
    telResuelto &&
    correoSirve &&
    estadoClave === "ok" &&
    (factura === false || (factura === true && fiscalOk));

  /* Este bloque es el ÚNICO que valida la clave contra las 4 329 reales -eso
   * vive aquí y no en `momentos.ts` porque la lista pesa 231 KB y solo se
   * carga cuando ya hace falta (línea 82)-, así que también es el único que
   * puede decir con certeza que el alta terminó. Por eso el aviso a `Armar`
   * no espera a que alguien busque el botón "Elegir prendas": en cuanto
   * `listo` se vuelve cierto, se avisa solo. Si alguien reabrió un renglón a
   * mano para corregirlo (P7), se espera: no se le arranca la pantalla de
   * abajo de los dedos mientras sigue corrigiendo. */
  /* C44 (Diego, 2026-12-21): SOLO «CONTINUAR» AVANZA. El alta completa ya no
   * avisa sola a `Armar`: el turno de cierre tiene su «Continuar» y es lo
   * único que llama `onListo`. */

  /* El turno SIGUIENTE se deduce del avance: nadie tiene que decidir dónde
   * escribir. La clave va al final porque se propone sola y solo interrumpe
   * si choca con una de las 4 329 que ya existen. El correo va justo después
   * del WhatsApp: desde el 2026-11-06 es obligatorio (nombre, teléfono y
   * correo). Pero el turno que SE VE es `fijo` (C44): sólo cambia cuando la
   * persona toca «Seguir» o Enter (`salir`). */
  const derivado: Paso | "cierre" =
    (!nombreOk
      ? "nombre"
      : !telResuelto
        ? "tel"
        : !correoSirve || !correoDicho
          ? "correo"
          : factura === null
            ? "factura"
            : factura && !rfcOk
              ? "rfc"
              : factura && !cpOk
                ? "cp"
                : factura && !e.regimenFiscal
                  ? "regimen"
                  : estadoClave !== "ok" && directorio !== null
                    ? "clave"
                    : "cierre");
  const [fijo, setFijo] = useState<Paso | "cierre">(derivado);
  const [pideAvance, setPideAvance] = useState(false);
  if (pideAvance) {
    /* Se resuelve en el mismo render en que «Seguir» dejó asentado el dato:
     * `derivado` ya ve el estado nuevo y no hay un cuadro intermedio. */
    setPideAvance(false);
    setFijo(derivado);
  }
  const paso: Paso | "cierre" = turnoDelAlta(editando, fijo, derivado);

  /* La clave del cliente es su identidad en el ERP. Se propone sola desde el
   * nombre —lo que hoy se teclea a mano— y se comprueba contra las que ya
   * existen, porque el ERP rechaza las repetidas. */
  useEffect(() => {
    if (!nombreOk) return;
    let vivo = true;
    const id = setTimeout(() => {
      if (!vivo || tocoClave) return;
      const propuesta = claveBaseDelNombre(nombre);
      setRevisada(propuesta);
      if (propuesta !== e.clienteClave) setEncabezado({ clienteClave: propuesta });
    }, 250);
    return () => {
      vivo = false;
      clearTimeout(id);
    };
    // Solo al cambiar el nombre: si ya la editaron a mano, no se pisa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nombre, nombreOk, tocoClave]);

  /* ¿La clave que hay en el campo ya existe en el ERP? Se pregunta al
   * servidor al dejar de teclear; si dice que sí, entra a `repetidas` y
   * `revisarClave` la marca como repetida igual que antes. */
  useEffect(() => {
    const clave = e.clienteClave.trim();
    if (!nombreOk || revisarClave(clave, []) !== "ok") return;
    if (revisada === clave.toUpperCase()) return;
    let vivo = true;
    const id = setTimeout(() => {
      /* Si está libre lo dice el ERP al dar de alta, no la tablet. */
      if (vivo) setRevisada(clave.toUpperCase());
    }, 0);
    return () => {
      vivo = false;
      clearTimeout(id);
    };
  }, [e.clienteClave, nombreOk, revisada]);

  /* La misma tasa, mas de donde salio. Ver `iva-frontera.ts`. */
  const tasa = avisoDeTasa(e.sucursal);

  /* Los regímenes que el SAT permite para ESE RFC: de los ocho reales, a una
   * persona moral solo le tocan tres. Caben como chips sin "ver todas", y por
   * eso no hay un "ver todas" que esconda la mitad del catálogo. */
  const opcionesRegimen = useMemo<OpcionChip[]>(
    () =>
      regimenesPara(e.rfc).map((r) => ({
        clave: etiqueta(r),
        etiqueta: r.nombre,
        nota: `Clave ${r.clave}`,
      })),
    [e.rfc],
  );

  const opcionesUso = useMemo<OpcionChip[]>(
    () =>
      USOS_CFDI.map((u) => ({ clave: etiqueta(u), etiqueta: u.nombre, nota: `Clave ${u.clave}` })),
    [],
  );

  /* Si el RFC cambia de persona física a moral, el régimen elegido puede dejar
   * de ser válido para ese RFC. Se limpia en vez de mandar al ERP una
   * combinación que el SAT rechaza al timbrar. */
  function cambiarRfc(v: string) {
    const rfc = v.toUpperCase().replace(/\s/g, "").slice(0, 13);
    const p = personaDeRfc(rfc);
    const sigueValido =
      !e.regimenFiscal || !p || regimenesPara(rfc).some((r) => etiqueta(r) === e.regimenFiscal);
    setEncabezado({
      rfc,
      tipoPersona: nombrePersona(p),
      ...(sigueValido ? {} : { regimenFiscal: "" }),
    });
  }

  function responder(quiere: boolean) {
    setFactura(quiere);
    /* Queda en el encabezado: el cobro ya no la vuelve a preguntar. */
    setEncabezado({ factura: quiere });
    /* C44: escoger SELECCIONA y se queda; el turno pasa con «Seguir». */
    setIntento(null);
    if (quiere) {
      /* Uniformes es compra de mercancía: G01 va puesto, no en blanco. Por eso
       * el uso de CFDI no es una pregunta más —se muestra resuelto dentro del
       * bloque fiscal y se cambia de un toque—. */
      if (!e.usoCfdi) setEncabezado({ usoCfdi: USO_CFDI_DEFAULT });
    } else {
      /* Dijo que no factura. Lo que lo deja asentado es el RFC generico del
       * SAT para publico en general, que es lo que el ERP escribe y lo que
       * `esMostrador` reconoce -no un tipo de documento inventado: "FA" no
       * existe en TIPOS_DOCUMENTO de datos-reales.ts-. Los demas datos
       * fiscales se limpian: a medias no sirven y confunden. */
      setEncabezado({
        rfc: RFC_MOSTRADOR,
        tipoPersona: "Venta mostrador",
        regimenFiscal: "616 · Sin obligaciones fiscales",
        usoCfdi: "",
      });
    }
  }

  /** Salir del dato: es el gesto que dispara P8, y sólo lo dispara «Seguir»
   * o Enter (C44). Si el dato sirve, el turno pasa; si no, aparece el aviso
   * —qué falta— y el cursor se queda donde está. */
  function salir(p: Paso, sirve: boolean) {
    if (sirve) {
      if (p === "correo") setCorreoDicho(true);
      setEditando(null);
      setIntento(null);
      setPideAvance(true);
    } else {
      setIntento(p);
    }
  }

  const revisando = (p: Paso) => intento === p;

  /* HUECO DECLARADO, Y VA DONDE SE VE LA CLAVE PROPUESTA.
   *
   * `revisarClave` compara contra las claves del índice del servidor, y ese
   * directorio se encogió: al sacar los RFC del repo se fueron con ellos las
   * claves de los 2 725 clientes que tenían su RFC COMO clave. Quedan 1 604 de
   * 4 329. Una clave que aquí sale "libre" puede estar ocupada en el ERP, y
   * esto no hay forma de detectarlo desde el navegador. No se tapa: se dice
   * junto a la clave, sin frenar el alta. Desaparece cuando se encienda el
   * origen privado de `src/lib/rfc-de-cliente.ts`.
   *
   * BAJO EL NOMBRE, UNA LÍNEA (B28). Aquí iban las tres líneas de cifras del
   * directorio; esas se leen completas en la pregunta de la clave, que es
   * donde se decide. Bajo el nombre basta con decir que falta confirmarla. */
  const avisoClaveSinDirectorio =
    e.clienteClave && directorio !== null
      ? "Revisa en el ERP que el cliente no exista ya."
      : undefined;

  /* ── Los renglones ya escritos del bloque Cliente ──────────────────────── */

  const renglones: Hueco[] = [];
  const base = { bloque: "Cliente", momento: "armar" } as const;

  renglones.push({
    ...base,
    id: "cliente.nombre",
    titulo: "A nombre de",
    estado: !nombreOk ? "pendiente" : estadoClave === "ok" ? "confirmado" : "aviso",
    valor: nombreOk ? (e.clienteClave ? `${nombre} · ${e.clienteClave}` : nombre) : undefined,
    detalle: !nombreOk
      ? FALTA.nombre
      : estadoClave === "ok"
        ? avisoClaveSinDirectorio
        : motivoClave(estadoClave, e.clienteClave) || "Falta la clave con la que queda registrado.",
    patron: "P3.texto",
    motivo: MOTIVO.nombre,
  });

  /* Los renglones del documento NO son controles: se ven desde el primer
   * momento, en blanco, como los de una ficha de papel. P9 dice que no se
   * pinta un CONTROL hasta que su dato toca -y no se pinta: el teclado del
   * WhatsApp sigue sin aparecer hasta su turno-, pero esconder el renglon
   * dejaria la primera pantalla sin ficha, que es justo lo contrario de lo
   * que el formato promete: ver el pedido tomando forma. */
  renglones.push({
    ...base,
    id: "cliente.telefono",
    titulo: "WhatsApp",
    estado: telResuelto ? "confirmado" : "pendiente",
    valor: telOk ? formatoTelefono(e.telefono) : telResuelto ? "No tiene WhatsApp" : undefined,
    detalle: telResuelto ? undefined : FALTA.tel,
    patron: "P3.telefono",
    motivo: MOTIVO.tel,
  });

  renglones.push({
    ...base,
    id: "cliente.factura",
    titulo: "Comprobante",
    estado: factura === null ? "pendiente" : "confirmado",
    valor: factura === null ? undefined : factura ? "Con factura" : "Venta de mostrador",
    detalle: factura === null ? FALTA.factura : undefined,
    patron: "P3.chips",
    motivo: MOTIVO.factura,
  });

  if (factura === true) {
    renglones.push({
      ...base,
      id: "cliente.fiscal",
      titulo: "Datos fiscales",
      estado: fiscalOk ? "confirmado" : "pendiente",
      valor: fiscalOk ? `${e.rfc} · ${e.regimenFiscal} · ${e.usoCfdi}` : e.rfc || undefined,
      detalle: fiscalOk ? undefined : FALTA.fiscal,
      patron: "P3.chips",
      motivo: MOTIVO.fiscal,
    });
  }

  /* El correo SÍ se pregunta desde el 2026-11-06: Diego lo pidió obligatorio
   * para el cliente nuevo, junto con el nombre y el teléfono. */
  renglones.push({
    ...base,
    id: "cliente.correo",
    titulo: "Correo",
    estado:
      correoOk || (correoSirve && correoDicho) ? "confirmado" : correoVacio ? "pendiente" : "aviso",
    valor: correoOk ? e.correo.trim() : correoSirve && correoDicho ? "Sin correo" : undefined,
    detalle: correoSirve ? undefined : avisoCorreo(e.correo),
    patron: "P3.texto",
    motivo: MOTIVO.correo,
  });

  const idDePaso: Record<Paso, string> = {
    nombre: "cliente.nombre",
    clave: "cliente.nombre",
    tel: "cliente.telefono",
    factura: "cliente.factura",
    rfc: "cliente.fiscal",
    cp: "cliente.fiscal",
    regimen: "cliente.fiscal",
    correo: "cliente.correo",
  };
  const pasoDeId: Record<string, Paso> = {
    "cliente.nombre": "nombre",
    "cliente.telefono": "tel",
    "cliente.factura": "factura",
    "cliente.fiscal": "rfc",
    "cliente.correo": "correo",
  };

  const vivo: Hueco | null = paso === "cierre" ? null : preguntaDe(paso);

  function preguntaDe(p: Paso): Hueco {
    const comun = { ...base, id: idDePaso[p], estado: "pendiente" as const };
    if (p === "nombre")
      return {
        ...comun,
        titulo: "A nombre de",
        patron: "P3.texto",
        motivo: MOTIVO.nombre,
        detalle: FALTA.nombre,
      };
    if (p === "clave")
      return { ...comun, titulo: "Clave del cliente", patron: "P3.texto", motivo: MOTIVO.clave };
    if (p === "tel")
      return {
        ...comun,
        titulo: "WhatsApp",
        patron: "P3.telefono",
        motivo: MOTIVO.tel,
        detalle: FALTA.tel,
      };
    if (p === "factura")
      return {
        ...comun,
        titulo: "¿Comprobante?",
        patron: "P3.chips",
        motivo: MOTIVO.factura,
        detalle: FALTA.factura,
      };
    if (p === "rfc")
      return {
        ...comun,
        titulo: "RFC",
        patron: "P3.texto",
        motivo: MOTIVO.fiscal,
        detalle: FALTA.fiscal,
      };
    if (p === "cp")
      return {
        ...comun,
        titulo: "CP del domicilio fiscal",
        patron: "P3.texto",
        motivo: "Va en la factura y tiene que ser el de la constancia, no el de la entrega.",
        detalle: FALTA.fiscal,
      };
    if (p === "correo")
      return {
        ...comun,
        titulo: "Correo",
        patron: "P3.texto",
        motivo: MOTIVO.correo,
        detalle: FALTA.correo,
      };
    return {
      ...comun,
      titulo: "Régimen fiscal",
      patron: "P3.chips",
      motivo: MOTIVO.fiscal,
      detalle: FALTA.fiscal,
    };
  }

  /* ── La pantalla · un turno por escena ────────────────────────────────── */

  /* El turno que SE VE es `paso`: el nombre ya no se va solo al dejar de
   * teclear (C44, 2026-12-21); se va con Enter o con «Seguir». */
  const visible: Paso | "cierre" = paso;
  /* 1 · Cliente mientras se escribe el nombre; 2 · Datos del cliente después. */
  useMarcarPaso(visible === "nombre" ? "1" : "2");
  /* Cada turno del alta es un nodo de la pila de atrás (v44 · P4). */
  useSubNodo(`${visible === "nombre" ? "1" : "2"}·${visible}`);
  const indice = ORDEN.indexOf(visible);
  const direccion = indice >= indiceAnterior.current ? "adelante" : "atras";
  useEffect(() => {
    indiceAnterior.current = indice;
  }, [indice]);

  /* ATRÁS ENTRE TURNOS, NO A LA BIENVENIDA. El alta tiene cuatro turnos
   * —nombre, WhatsApp, factura y sus datos fiscales— y no registraba nivel:
   * atrás desde el WhatsApp caía al fondo y salía del pedido. Ahora reabre el
   * turno anterior con `editando`, que es el mismo gesto de tocar su renglón
   * (P7): lo capturado no se borra. La clave no es destino de atrás —solo
   * aparece cuando algo falla—, así que se salta. */
  const TURNOS_ATRAS: Paso[] = [
    "nombre",
    "tel",
    "correo",
    "factura",
    ...(factura ? (["rfc", "cp", "regimen"] as const) : []),
  ];
  const turnoAnterior = (() => {
    const i = ORDEN.indexOf(visible);
    for (let k = TURNOS_ATRAS.length - 1; k >= 0; k--) {
      if (ORDEN.indexOf(TURNOS_ATRAS[k]!) < i) return TURNOS_ATRAS[k]!;
    }
    return null;
  })();
  useNivelAtras({
    profundidad: 2,
    puede: () => turnoAnterior !== null,
    volver: () => {
      if (!turnoAnterior) return;
      setIntento(null);
      setEditando(turnoAnterior);
    },
  });

  function teclearNombre(v: string) {
    setEncabezado({ cliente: v });
  }
  function salirDelNombre() {
    salir("nombre", nombreOk);
  }

  /* Lo ya cosido: los renglones contestados, como etiquetas pequeñas bajo la
   * pregunta. Tocar una reabre su turno (P7). La del turno visible no sale:
   * esa se está contestando. */
  const cosidos = renglones.filter(
    (h) => h.estado !== "pendiente" && h.id !== (visible === "cierre" ? "" : idDePaso[visible]),
  );
  const avisoCosido = cosidos.find((h) => h.detalle)?.detalle;

  const PREGUNTA: Record<Paso | "cierre", string> = {
    nombre: "¿A nombre de quién va el pedido?",
    tel: "¿A qué WhatsApp le avisamos?",
    factura: "¿Lleva factura?",
    rfc: "¿Cuál es su RFC?",
    cp: "¿Qué código postal trae su constancia?",
    regimen: "¿En qué régimen fiscal está?",
    correo: "¿Cuál es su correo?",
    clave: "¿Con qué clave queda en el ERP?",
    cierre: listo ? "Listo, ya está cosido." : "Un momento…",
  };
  const AYUDA: Record<Paso | "cierre", string> = {
    nombre: MOTIVO.nombre,
    tel: MOTIVO.tel,
    factura: MOTIVO.factura,
    rfc: MOTIVO.fiscal,
    cp: "Va en la factura y tiene que ser el de la constancia, no el de la entrega.",
    regimen: MOTIVO.fiscal,
    correo: MOTIVO.correo,
    clave: MOTIVO.clave,
    cierre: listo ? "Seguimos con las prendas." : "Comprobando la clave contra el ERP.",
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col min-[1600px]:max-w-5xl gap-5 px-4">
      <Escena clave={visible} direccion={direccion}>
        <div className="flex flex-col items-center gap-6 pt-2">
          <Pregunta id={`turno-${visible}`} texto={PREGUNTA[visible]} ayuda={AYUDA[visible]} />

          <div className="w-full max-w-xl min-[1600px]:max-w-2xl">
            {visible === "nombre" && (
              <Control
                onSeguir={salirDelNombre}
                puede={nombreOk}
                falta="Falta el nombre completo del cliente."
                aviso={
                  revisando("nombre") && !nombreOk
                    ? "Con una letra no alcanza para imprimirlo en el pedido — escribe el nombre completo."
                    : null
                }
              >
                <input
                  type="text"
                  autoFocus
                  autoComplete="off"
                  autoCapitalize="words"
                  aria-label="Nombre del cliente"
                  data-testid="cliente-nombre"
                  placeholder="Nombre, empresa o escuela"
                  enterKeyHint="next"
                  value={e.cliente}
                  onChange={(ev) => teclearNombre(ev.target.value)}
                  onKeyDown={(ev) => {
                    if (ev.key !== "Enter") return;
                    ev.preventDefault();
                    salirDelNombre();
                  }}
                  className="tela-campo"
                />
              </Control>
            )}

            {visible === "clave" && (
              <Control
                onSeguir={() => salir("clave", estadoClave === "ok")}
                puede={estadoClave === "ok"}
                aviso={
                  estadoClave === "ok"
                    ? null
                    : comprobandoClave
                      ? "Comprobando la clave contra el ERP…"
                      : motivoClave(estadoClave, e.clienteClave) ||
                        "Falta la clave con la que queda registrado."
                }
              >
                <input
                  type="text"
                  autoFocus
                  autoComplete="off"
                  aria-label="Clave del cliente"
                  placeholder="Clave en el ERP"
                  enterKeyHint="next"
                  value={e.clienteClave}
                  onChange={(ev) => {
                    setTocoClave(true);
                    setEncabezado({
                      clienteClave: ev.target.value.toUpperCase().slice(0, MAX_CLAVE),
                    });
                  }}
                  onKeyDown={(ev) => {
                    if (ev.key !== "Enter") return;
                    ev.preventDefault();
                    salir("clave", estadoClave === "ok");
                  }}
                  className="tela-campo font-mono tracking-wide uppercase"
                />
                {/* HUECO DECLARADO. «Libre aquí» ya no quiere decir «libre en el
                 * ERP»: el directorio perdió las claves que eran el RFC. Se
                 * dice, no se tapa (src/lib/rfc-de-cliente.ts). */}
                <div className="mt-2.5">
                  <Aviso tono="nota">
                    Solo podemos compararla contra {conMiles(directorio?.comparadas ?? 0)} claves de
                    las 4 329 del ERP: a {conMiles(CLIENTES_SIN_CLAVE_POR_EL_RFC)} clientes su clave
                    les llegaba con el RFC, que ya no se guarda aquí. Confírmala en el ERP antes de
                    dar de alta.
                  </Aviso>
                </div>
              </Control>
            )}

            {visible === "tel" && (
              <Control
                onSeguir={() => salir("tel", telResuelto)}
                puede={telResuelto}
                aviso={
                  revisando("tel") && !telResuelto
                    ? e.telefono.replace(/\D/g, "").length === 0
                      ? "Van diez dígitos. Si no tiene WhatsApp, toca «No tiene WhatsApp» y pon su correo."
                      : `Ese teléfono va con 10 dígitos — te faltan ${enLetras(10 - e.telefono.replace(/\D/g, "").length)}.`
                    : null
                }
                /* C44 (2026-12-21): a los diez dígitos el turno SE QUEDA, con
                 * el número en grande y agrupado para leerlo; pasa con «Seguir»
                 * o Enter. Sustituye el avance solo del teclado. */
              >
                <TecladoNumerico
                  valor={e.telefono}
                  onCambio={(v) => {
                    setSinWhatsApp(false);
                    setEncabezado({ telefono: v });
                  }}
                  onEnter={() => salir("tel", telResuelto)}
                  etiqueta="WhatsApp del cliente"
                  tecladoFisico
                />
                {/* Uno de los dos basta (Diego, 2026-11-13): sin WhatsApp, el
                 * correo pasa a ser obligatorio en el turno siguiente. C44:
                 * el botón SELECCIONA «sin WhatsApp» y se queda. */}
                <div className="mt-3 flex justify-center">
                  <button
                    type="button"
                    data-testid="sin-whatsapp"
                    aria-pressed={sinWhatsApp && telVacio}
                    className="tela-boton-hilo min-w-[12rem]"
                    data-variante="suave"
                    onClick={() => {
                      setEncabezado({ telefono: "" });
                      setSinWhatsApp(true);
                      setIntento(null);
                    }}
                  >
                    No tiene WhatsApp · usar su correo
                  </button>
                </div>
              </Control>
            )}

            {visible === "factura" && (
              /* Venta de mostrador va primera: es la respuesta de casi todos
               * los pedidos, y el primer lugar es el toque más barato. */
              <Control
                onSeguir={() => salir("factura", factura !== null)}
                puede={factura !== null}
                aviso={null}
                falta="Elige si lleva factura o es venta de mostrador."
              >
                <div
                  role="group"
                  aria-labelledby="turno-factura"
                  className="tela-burbujas tela-burbujas--pareja"
                >
                  <BurbujaOpcion
                    desfase={0}
                    icono={Store}
                    etiqueta="Sin factura"
                    subtitulo="Venta de mostrador · sin datos fiscales"
                    id="factura-mostrador"
                    aria-pressed={factura === false}
                    onElegir={() => responder(false)}
                  />
                  <BurbujaOpcion
                    desfase={1}
                    icono={ReceiptText}
                    etiqueta="Con factura"
                    subtitulo="RFC, código postal y régimen."
                    id="factura-si"
                    aria-pressed={factura === true}
                    onElegir={() => responder(true)}
                  />
                </div>
              </Control>
            )}

            {visible === "rfc" && (
              <Control
                onSeguir={() => salir("rfc", rfcOk)}
                puede={rfcOk}
                aviso={
                  revisando("rfc") && !rfcOk
                    ? "Ese RFC todavía no tiene forma de RFC — son 12 caracteres para empresa y 13 para persona."
                    : null
                }
              >
                <input
                  type="text"
                  autoFocus
                  autoComplete="off"
                  aria-label="RFC del cliente"
                  placeholder="XAXX010101000"
                  value={e.rfc}
                  onChange={(ev) => cambiarRfc(ev.target.value)}
                  onKeyDown={(ev) => {
                    if (ev.key !== "Enter") return;
                    ev.preventDefault();
                    salir("rfc", rfcOk);
                  }}
                  className="tela-campo font-mono tracking-wide uppercase"
                />
                {persona && (
                  <p className="mt-1.5 text-sm font-semibold text-[var(--tela-azure)]">
                    {nombrePersona(persona)}
                  </p>
                )}
                {/* Público en general: se ofrece como atajo, no como campo. */}
                {!rfcOk && (
                  <div className="mt-2.5">
                    <Aviso
                      tono="nota"
                      accion={{
                        etiqueta: "Usar el genérico del SAT",
                        onAccion: () => {
                          setEncabezado({
                            rfc: RFC_MOSTRADOR,
                            tipoPersona: "Venta mostrador",
                            regimenFiscal: "616 · Sin obligaciones fiscales",
                          });
                          setIntento(null);
                        },
                      }}
                    >
                      Si el cliente quiere factura pero no trae su RFC, va el genérico de público en
                      general.
                    </Aviso>
                  </div>
                )}
              </Control>
            )}

            {visible === "cp" && (
              <Control
                onSeguir={() => salir("cp", cpOk)}
                puede={cpOk}
                aviso={
                  revisando("cp") && !cpOk
                    ? "El código postal va con cinco dígitos, el de la constancia de situación fiscal."
                    : null
                }
              >
                <input
                  autoFocus
                  inputMode="numeric"
                  autoComplete="postal-code"
                  aria-label="Código postal del domicilio fiscal"
                  placeholder="89000"
                  value={entrega.codigoPostal}
                  onChange={(ev) =>
                    setEntrega({ codigoPostal: ev.target.value.replace(/\D/g, "").slice(0, 5) })
                  }
                  onKeyDown={(ev) => {
                    if (ev.key !== "Enter") return;
                    ev.preventDefault();
                    salir("cp", cpOk);
                  }}
                  className="tela-campo mx-auto block max-w-[14rem] text-center tracking-[0.2em] tabular-nums"
                />
              </Control>
            )}

            {visible === "regimen" && (
              <Control
                onSeguir={() => salir("regimen", !!e.regimenFiscal)}
                puede={!!e.regimenFiscal}
                aviso={null}
                falta="Elige el régimen fiscal de su constancia."
              >
                <div role="group" aria-labelledby="turno-regimen" className="tela-burbujas">
                  {opcionesRegimen.map((o, i) => (
                    <BurbujaOpcion
                      key={o.clave}
                      desfase={i}
                      etiqueta={o.etiqueta}
                      {...(o.nota ? { subtitulo: o.nota } : {})}
                      id={`regimen-${i}`}
                      aria-pressed={e.regimenFiscal === o.clave}
                      onElegir={() => {
                        /* C44: escoger selecciona y se queda. */
                        setEncabezado({ regimenFiscal: o.clave });
                        setIntento(null);
                      }}
                    />
                  ))}
                </div>
              </Control>
            )}

            {visible === "correo" && (
              <Control
                onSeguir={() => salir("correo", correoSirve)}
                puede={correoSirve}
                aviso={
                  !correoSirve && (revisando("correo") || correoInterno(e.correo))
                    ? avisoCorreo(e.correo)
                    : null
                }
                falta={
                  correoVacio
                    ? "Sin WhatsApp, el correo es su único contacto: sin él no se puede continuar."
                    : "Ese correo todavía no tiene forma de correo (nombre@dominio.com)."
                }
              >
                <input
                  type="email"
                  autoFocus
                  inputMode="email"
                  autoComplete="email"
                  aria-label="Correo del cliente"
                  placeholder="correo@delcliente.com"
                  value={e.correo}
                  onChange={(ev) => setEncabezado({ correo: ev.target.value })}
                  onKeyDown={(ev) => {
                    if (ev.key !== "Enter") return;
                    ev.preventDefault();
                    salir("correo", correoSirve);
                  }}
                  className="tela-campo"
                />
              </Control>
            )}

            {visible === "cierre" &&
              (listo ? (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      if (listo) onListo();
                    }}
                    data-testid="cliente-continuar"
                    data-avanza="si"
                    className="tela-boton-hilo"
                  >
                    Continuar
                    <ArrowRight className="size-5" strokeWidth={2.5} aria-hidden />
                  </button>
                </div>
              ) : (
                <div className="flex justify-center">
                  <Espera etapa="Comprobando la clave contra el ERP…" />
                </div>
              ))}
          </div>

          {/* Uso de CFDI · P5 · resuelto y explicado, no preguntado. */}
          {factura === true && (visible === "regimen" || visible === "cierre") && (
            <div className="w-full max-w-xl min-[1600px]:max-w-2xl">
              <ResueltoDeUnToque
                rotulo="Uso de CFDI"
                valor={e.usoCfdi || USO_CFDI_DEFAULT}
                porque="Uniformes es compra de mercancía: G01 es el uso que corresponde en mostrador."
              >
                <ChipsOpcion
                  etiqueta="Uso de CFDI"
                  columnas={1}
                  valor={e.usoCfdi || USO_CFDI_DEFAULT}
                  onElegir={(k) => setEncabezado({ usoCfdi: k })}
                  opciones={opcionesUso}
                />
              </ResueltoDeUnToque>
            </div>
          )}
        </div>
      </Escena>

      {/* ── Lo ya cosido · etiquetas que reabren su turno ─────────────────── */}
      {cosidos.length > 0 && (
        <div className="flex flex-col items-center gap-2">
          <ul className="flex flex-wrap justify-center gap-2" aria-label="Lo que ya contestó">
            {cosidos.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  onClick={() => {
                    const destino = pasoDeId[h.id];
                    if (destino) {
                      setEditando(destino);
                      setIntento(null);
                    }
                  }}
                  className="tela-chip max-w-[30rem] text-sm"
                  data-estado={h.estado}
                  title={h.valor ? `${h.titulo}: ${h.valor}` : h.titulo}
                >
                  <span className="shrink-0 text-[11px] font-semibold tracking-wide whitespace-nowrap text-[var(--tela-azure)] uppercase">
                    {h.titulo}
                  </span>
                  <span className="min-w-0 truncate font-semibold">{h.valor}</span>
                </button>
              </li>
            ))}
          </ul>
          {avisoCosido && (
            <p className="max-w-[52ch] text-center text-xs leading-snug text-[var(--tela-texto-2)]">
              {avisoCosido}
            </p>
          )}
        </div>
      )}

      {/* Sucursal y lista ya no se cambian aquí (limpieza del flujo, 2026-10-15):
       * todo es PRUEBAS por orden del 06-oct y la lista sale de la prioridad del
       * cliente. Queda sólo el aviso de la tasa cuando pide factura. */}
      {tasa.aviso && factura === true && (
        <p
          data-testid="aviso-tasa-inferida"
          className={`mx-auto flex max-w-xl items-start justify-center gap-1.5 text-center text-[11px] leading-snug ${
            tasa.dudosa ? "text-destructive" : "text-[var(--tela-texto-2)]"
          }`}
        >
          <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>{tasa.aviso}</span>
        </p>
      )}
    </div>
  );
}

/* ── Piezas de esta pantalla ─────────────────────────────────────────────── */

/** Un dato de texto con su forma de salir. En tablet nadie oprime Enter, así
 * que el botón ES el gesto de salir del dato: sin él, P8 no tendría momento
 * en el que dispararse y el aviso aparecería mientras se teclea. */
function Control({
  children,
  onSeguir,
  puede,
  aviso,
  sinSeguir = false,
  falta,
}: {
  children: React.ReactNode;
  onSeguir: () => void;
  puede: boolean;
  aviso: string | null;
  /** Por qué «Seguir» está apagado, dicho en texto (Diego, 2026-11-06: el
   * cliente nuevo no continúa sin nombre, teléfono y correo). */
  falta?: string;
  /** El control sabe solo cuándo terminó y avanza sin que nadie lo empuje. */
  sinSeguir?: boolean;
}) {
  return (
    <div>
      {children}
      {aviso && (
        <div className="mt-2.5">
          <Aviso tono="aviso">{aviso}</Aviso>
        </div>
      )}
      {/* El "Seguir" existe donde el sistema NO puede saber que el dato ya
       * está completo —un nombre no tiene largo correcto—. */}
      {!sinSeguir && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={onSeguir}
            data-avanza="si"
            className="tela-boton-hilo min-w-[12rem]"
            data-variante={puede ? undefined : "suave"}
            disabled={!puede && !!falta}
          >
            Seguir
            <ArrowRight className="size-5" strokeWidth={2.5} aria-hidden />
          </button>
        </div>
      )}
      {!sinSeguir && !puede && falta && !aviso && (
        <p
          data-testid="motivo-no-sigue"
          className="mt-2 text-center text-sm text-[var(--tela-texto-2)]"
        >
          {falta}
        </p>
      )}
    </div>
  );
}

/** P5 · Un dato que ya está resuelto, con el porqué a la vista y un toque para
 * cambiarlo. No es una pregunta: preguntarlo costaría un turno a todos los
 * pedidos para servir a los pocos en los que cambia. */
function ResueltoDeUnToque({
  rotulo,
  valor,
  porque,
  children,
}: {
  rotulo: string;
  valor: string;
  porque: string;
  children: React.ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <section className="mt-3 rounded-xl border border-border bg-brand-50 px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-[10px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
          {rotulo}
        </span>
        <span className="text-[13px] font-bold text-navy">{valor}</span>
        <button
          type="button"
          onClick={() => setAbierto((v) => !v)}
          aria-expanded={abierto}
          className="press ml-auto min-h-11 rounded-lg px-2 text-[13px] font-bold text-azure underline decoration-dotted"
        >
          {abierto ? "Listo" : "Cambiar"}
        </button>
      </div>
      <p className="mt-1 max-w-[46ch] text-[11px] leading-snug text-muted-foreground">{porque}</p>
      {abierto && (
        <div>
          <div className="pt-3">{children}</div>
        </div>
      )}
    </section>
  );
}

/** Lo que se le dice a un correo que no sirve. Vacío ya no es válido
 * (2026-11-06). */
function avisoCorreo(v: string): string {
  if (v.trim() === "") return FALTA.correo;
  return correoInterno(v)
    ? "Ese es un correo de UNITAM. Aquí va el del cliente: por ahí se le manda la autorización del logotipo."
    : "Ese correo no se ve completo: va como nombre@dominio.com.";
}

/** Miles con espacio, como los escribe este proyecto: «1 604», no «1,604».
 * En la misma frase conviven con «4 329», y dos cifras separadas de dos formas
 * distintas hacen dudar de las dos. */
function conMiles(n: number): string {
  return n.toLocaleString("es-MX").replace(/,/g, " ");
}
