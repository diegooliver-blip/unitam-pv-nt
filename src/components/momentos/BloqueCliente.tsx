import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Store, TriangleAlert } from "lucide-react";
import {
  Aviso,
  CampoTexto,
  ChipsOpcion,
  HuecoVivo,
  RenglonFicha,
  TecladoNumerico,
} from "@/components/ficha";
import type { OpcionChip } from "@/components/ficha";
import { formatoTelefono } from "@/lib/momentos";
import type { Hueco } from "@/lib/momentos";
import { usePedido } from "@/lib/pedido-erp";
import { ivaDeSucursal, SUCURSALES } from "@/lib/datos-reales";
import { avisoDeTasa } from "@/lib/iva-frontera";
import { LISTAS } from "@/lib/precios";
import { MAX_CLAVE, motivoClave, revisarClave } from "@/lib/clave-cliente";
import { revisarClaveEnDirectorio } from "@/server/clientes/directorio";
import { CLIENTES_SIN_CLAVE_POR_EL_RFC } from "@/lib/rfc-de-cliente";
import {
  correoInterno,
  correoValido,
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

const MOTIVO = {
  nombre: "Es el nombre que va impreso en el pedido.",
  tel: "Es para mandarle el logo a autorizar antes de bordarlo.",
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
} as const;

/* "Te faltan 2" se lee como un contador; "te faltan dos" se lee como alguien
 * que está enfrente. El aviso es lo único que el cliente ve cuando algo no
 * cuadra, así que ahí sí se escribe como se habla. */
const LETRAS = ["cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"];
const enLetras = (n: number): string => LETRAS[n] ?? String(n);

export function BloqueCliente({ onListo }: { onListo: () => void }) {
  const { encabezado: e, setEncabezado, entrega, setEntrega } = usePedido();

  /* null = todavía no se pregunta. Se deduce del RFC al volver al bloque: si
   * ya hay datos fiscales capturados, es que dijo que sí. Igual que el alta. */
  const [factura, setFactura] = useState<boolean | null>(() => (e.rfc ? true : null));
  /* Las claves reales del ERP ya NO viajan al navegador (auditoría H4): el
   * servidor propone la clave para el nombre y contesta si una clave ya está
   * ocupada (`revisarClaveEnDirectorio`). Aquí solo se guarda cuántas hay para
   * comparar y las que el servidor dijo que están ocupadas. `null` = todavía
   * no contestó, que es lo mismo que antes «las claves no han cargado». */
  const [directorio, setDirectorio] = useState<{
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
  const [editando, setEditando] = useState<Paso | null>(null);
  /* P8 · La validación aparece al SALIR del dato, no mientras se teclea. Un
   * teléfono de cuatro dígitos no está mal: está a medio escribir, y regañarlo
   * en el tercer dígito enseña a ignorar los avisos. */
  const [intento, setIntento] = useState<Paso | null>(null);
  const [cambiandoTablet, setCambiandoTablet] = useState(false);
  const [filtroSucursal, setFiltroSucursal] = useState("");

  const nombre = e.cliente.trim();
  const nombreOk = nombre.length > 1;
  const telOk = telefonoCompleto(e.telefono);
  const correoOk = correoValido(e.correo);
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
    telOk &&
    correoOk &&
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
  useEffect(() => {
    if (listo && editando === null) onListo();
    // Solo cuando `listo` cambia de valor: `onListo` es una función nueva en
    // cada render del padre y volver a dispararla con ella no hace nada
    // distinto -sigue siendo el mismo aviso de "ya terminé".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, editando]);

  /* El turno se deduce del avance: nadie tiene que decidir dónde escribir.
   * La clave va al final porque se propone sola y solo interrumpe si choca
   * con una de las 4 329 que ya existen; el correo solo aparece si trae algo
   * que no sirve —vacío es válido y no se pregunta—. */
  const paso: Paso | "cierre" =
    editando ??
    (!nombreOk
      ? "nombre"
      : !telOk
        ? "tel"
        : factura === null
          ? "factura"
          : factura && !rfcOk
            ? "rfc"
            : factura && !cpOk
              ? "cp"
              : factura && !e.regimenFiscal
                ? "regimen"
                : !correoOk
                  ? "correo"
                  : estadoClave !== "ok" && directorio !== null
                    ? "clave"
                    : "cierre");

  /* La clave del cliente es su identidad en el ERP. Se propone sola desde el
   * nombre —lo que hoy se teclea a mano— y se comprueba contra las que ya
   * existen, porque el ERP rechaza las repetidas. */
  useEffect(() => {
    if (!nombreOk) return;
    let vivo = true;
    const id = setTimeout(() => {
      revisarClaveEnDirectorio({ data: tocoClave ? {} : { nombre } })
        .then((r) => {
          if (!vivo) return;
          setDirectorio((d) => ({ comparadas: r.comparadas, repetidas: d?.repetidas ?? [] }));
          if (!tocoClave && r.propuesta && r.propuesta !== e.clienteClave) {
            /* La propuesta ya viene comprobada: no choca con ninguna. */
            setRevisada(r.propuesta.toUpperCase());
            setEncabezado({ clienteClave: r.propuesta });
          }
        })
        /* Sin servidor, la clave se captura a mano y no se compara: el mismo
         * hueco declarado de siempre. */
        .catch(() => undefined);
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
      revisarClaveEnDirectorio({ data: { clave } })
        .then((r) => {
          if (!vivo) return;
          setRevisada(clave.toUpperCase());
          setDirectorio((d) => {
            const repetidas = d?.repetidas ?? [];
            const nueva = r.repetida && !repetidas.includes(clave.toUpperCase());
            return {
              comparadas: r.comparadas,
              repetidas: nueva ? [...repetidas, clave.toUpperCase()] : repetidas,
            };
          });
        })
        /* Sin servidor no se puede comprobar: no se frena el alta (el aviso
         * de «confírmala en el ERP» sigue a la vista), igual que antes. */
        .catch(() => vivo && setRevisada(clave.toUpperCase()));
    }, 150);
    return () => {
      vivo = false;
      clearTimeout(id);
    };
  }, [e.clienteClave, nombreOk, revisada]);

  const suc = SUCURSALES.find((s) => s.clave === e.sucursal);
  const iva = ivaDeSucursal(e.sucursal);
  /* La misma tasa, mas de donde salio. Ver `iva-frontera.ts`. */
  const tasa = avisoDeTasa(e.sucursal);

  /* Ocho sucursales de las 102 reales, filtrables. El catálogo llega ordenado
   * por volumen de renglones, así que sin escribir nada ya están arriba las
   * que de verdad se usan; con 102 chips a la vez el filtro sería la pantalla. */
  const opcionesSucursal = useMemo<OpcionChip[]>(() => {
    const q = filtroSucursal.trim().toUpperCase();
    return SUCURSALES.filter((s) => s.clave.includes(q))
      .slice(0, 8)
      .map((s) => ({
        clave: s.clave,
        etiqueta: s.clave,
        nota: `IVA ${(ivaDeSucursal(s.clave) * 100).toFixed(0)} % · serie ${s.serie}`,
      }));
  }, [filtroSucursal]);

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
    setEditando(null);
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

  /** Salir del dato: es el gesto que dispara P8. Si el dato sirve, el turno
   * pasa solo; si no, aparece el aviso y el cursor se queda donde está. */
  function salir(p: Paso, sirve: boolean) {
    if (sirve) {
      setEditando(null);
      setIntento(null);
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
      ? "Clave sin comprobar contra todo el ERP: confírmala ahí."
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
    estado: telOk ? "confirmado" : "pendiente",
    valor: telOk ? formatoTelefono(e.telefono) : undefined,
    detalle: telOk ? undefined : FALTA.tel,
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

  /* El correo NO se pregunta: es opcional y vacío es válido, así que pedirlo
   * sería justo el control de más que este archivo vino a quitar. Solo se
   * pinta cuando ya trae algo que el ERP va a rechazar —un cliente traído de
   * la base con el correo de la tienda, por ejemplo—, porque entonces sí hay
   * un dato que arreglar y `listo` no avanza sin él. */
  if (e.correo.trim() !== "" || !correoOk) {
    renglones.push({
      ...base,
      id: "cliente.correo",
      titulo: "Correo",
      estado: correoOk ? "confirmado" : "aviso",
      valor: correoOk ? e.correo.trim() : undefined,
      detalle: correoOk
        ? undefined
        : correoInterno(e.correo)
          ? "Ese es un correo de UNITAM. Aquí va el del cliente: por ahí se le manda la autorización del logotipo."
          : "Ese correo no se ve completo. Déjalo en blanco si no lo tienes.",
      patron: "P3.texto",
      motivo: MOTIVO.correo,
    });
  }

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
      return { ...comun, titulo: "Correo", patron: "P3.texto", motivo: MOTIVO.correo };
    return {
      ...comun,
      titulo: "Régimen fiscal",
      patron: "P3.chips",
      motivo: MOTIVO.fiscal,
      detalle: FALTA.fiscal,
    };
  }

  /* ── La pantalla ──────────────────────────────────────────────────────── */

  /* TODO EL ALTA ES UNA HOJA. Sobre la escena navy, las piezas sueltas de esta
   * pantalla -la hoja, la pregunta, la sucursal, el uso de CFDI- se veían como
   * cuatro papelitos flotando. Son una sola cosa: el alta del cliente. Van
   * sobre un solo papel, y ahí dentro el texto oscuro y los bordes claros que
   * ya tenían siguen leyéndose igual que siempre. */
  return (
    <div className="hoja mx-auto w-full max-w-2xl rounded-3xl p-3.5 sm:p-5">
      {/* La hoja está SIEMPRE, desde antes de que haya un solo dato escrito.
       * Es la promesa del formato: el cliente ve su pedido tomando forma, y
       * entiende cuánto falta porque ve el documento incompleto —no porque un
       * contador se lo diga—.
       *
       * El renglón que se está preguntando ahora TAMBIÉN se queda en la hoja
       * -atenuado como los demás, no retirado-: si se sacara del documento
       * mientras se captura, la ficha dejaría de tener "A nombre de" en
       * pantalla justo en el momento en que más hace falta verlo. Se dibuja
       * de más contraste (prop `vivo`) y su control aparece pegado debajo, en
       * `HuecoVivo`; es el mismo patrón que usa `FichaDelPedido`. */}
      <article className="overflow-hidden rounded-xl border border-border bg-card">
        <h3 className="px-4 pt-3.5 pb-1 text-[10px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
          Cliente
        </h3>
        <div className="pb-2">
          {renglones.map((h) => {
            const esVivo = h.id === vivo?.id;
            return (
              <RenglonFicha
                key={h.id}
                hueco={h}
                vivo={esVivo}
                atenuado={vivo !== null && !esVivo}
                onEditar={(id) => {
                  const destino = pasoDeId[id];
                  if (destino) {
                    setEditando(destino);
                    setIntento(null);
                  }
                }}
              />
            );
          })}
        </div>
      </article>

      {vivo && (
        <div className="mt-3">
          <HuecoVivo hueco={vivo}>
            {/* La llave por turno remonta el control: así el teclado se abre
             * en el campo que toca sin que nadie lo busque con el dedo. */}
            <div key={paso}>
              {paso === "nombre" && (
                <Control
                  onSeguir={() => salir("nombre", nombreOk)}
                  puede={nombreOk}
                  aviso={
                    revisando("nombre") && !nombreOk
                      ? "Con una letra no alcanza para imprimirlo en el pedido — escribe el nombre completo."
                      : null
                  }
                >
                  <CampoTexto
                    valor={e.cliente}
                    onCambio={(v) => setEncabezado({ cliente: v })}
                    onAvanzar={() => salir("nombre", nombreOk)}
                    marcador="Nombre, empresa o escuela"
                    etiqueta="Nombre del cliente"
                    autoFoco
                  />
                </Control>
              )}

              {paso === "clave" && (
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
                  <CampoTexto
                    valor={e.clienteClave}
                    onCambio={(v) => {
                      setTocoClave(true);
                      setEncabezado({ clienteClave: v.toUpperCase().slice(0, MAX_CLAVE) });
                    }}
                    onAvanzar={() => salir("clave", estadoClave === "ok")}
                    marcador="Clave en el ERP"
                    etiqueta="Clave del cliente"
                    autoFoco
                  />
                  {/* HUECO DECLARADO. La comprobación de "esta clave ya existe"
                   * solo alcanza hasta donde llega el directorio, y el directorio
                   * se encogió: al sacar los RFC del repo se fueron con ellos las
                   * claves de 2 725 clientes que tenían su RFC COMO clave. Quedan
                   * 1 604 de 4 329. Así que "libre aquí" ya no quiere decir "libre
                   * en el ERP", y eso se dice, no se tapa. Se va cuando se encienda
                   * el origen privado de src/lib/rfc-de-cliente.ts. */}
                  <div className="mt-2.5">
                    <Aviso tono="nota">
                      Solo podemos compararla contra {conMiles(directorio?.comparadas ?? 0)} claves
                      de las 4 329 del ERP: a {conMiles(CLIENTES_SIN_CLAVE_POR_EL_RFC)} clientes su
                      clave les llegaba con el RFC, que ya no se guarda aquí. Confírmala en el ERP
                      antes de dar de alta.
                    </Aviso>
                  </div>
                </Control>
              )}

              {paso === "tel" && (
                <Control
                  onSeguir={() => salir("tel", telOk)}
                  puede={telOk}
                  aviso={
                    revisando("tel") && !telOk
                      ? e.telefono.replace(/\D/g, "").length === 0
                        ? "Sin el WhatsApp no hay por dónde mandarle el logo — van diez dígitos."
                        : `Ese teléfono va con 10 dígitos — te faltan ${enLetras(10 - e.telefono.replace(/\D/g, "").length)}.`
                      : null
                  }
                  /* Diez dígitos es el único dato de todo el alta donde el
                   * sistema sabe con certeza que ya terminó. Por eso aquí, y
                   * solo aquí, el "Seguir" sobra: el teclado avanza solo. */
                  sinSeguir
                >
                  <TecladoNumerico
                    valor={e.telefono}
                    onCambio={(v) => setEncabezado({ telefono: v })}
                    onCompleto={() => salir("tel", true)}
                    etiqueta="WhatsApp del cliente"
                  />
                </Control>
              )}

              {paso === "factura" && (
                /* El orden NO es decorativo: venta de mostrador va primera
                 * porque es la respuesta de casi todos los pedidos, y el
                 * primer lugar del primer renglón es el tap más barato que
                 * hay. Ponerla segunda le cobraría a la mayoría el recorrido
                 * que debería pagar la minoría. */
                <ChipsOpcion
                  etiqueta="Tipo de comprobante"
                  valor={factura === null ? null : factura ? "factura" : "mostrador"}
                  onElegir={(k) => responder(k === "factura")}
                  opciones={[
                    {
                      clave: "mostrador",
                      etiqueta: "Venta de mostrador",
                      nota: "Se lleva su pedido impreso. Sin datos fiscales.",
                    },
                    {
                      clave: "factura",
                      etiqueta: "Con factura",
                      nota: "El SAT pide RFC, código postal, régimen y uso.",
                    },
                  ]}
                />
              )}

              {paso === "rfc" && (
                <Control
                  onSeguir={() => salir("rfc", rfcOk)}
                  puede={rfcOk}
                  aviso={
                    revisando("rfc") && !rfcOk
                      ? "Ese RFC todavía no tiene forma de RFC — son 12 caracteres para empresa y 13 para persona."
                      : null
                  }
                >
                  <CampoTexto
                    valor={e.rfc}
                    onCambio={cambiarRfc}
                    onAvanzar={() => salir("rfc", rfcOk)}
                    marcador="XAXX010101000"
                    etiqueta="RFC del cliente"
                    autoFoco
                  />
                  {persona && (
                    <p className="mt-1.5 text-[12px] font-semibold text-azure">
                      {nombrePersona(persona)}
                    </p>
                  )}
                  {/* Público en general: el ERP escribe solo este RFC y exige
                   * que sea exactamente este. Se ofrece como atajo, no como
                   * campo, porque es una respuesta y no un dato que teclear. */}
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
                        Si el cliente quiere factura pero no trae su RFC, va el genérico de público
                        en general.
                      </Aviso>
                    </div>
                  )}
                </Control>
              )}

              {paso === "cp" && (
                <Control
                  onSeguir={() => salir("cp", cpOk)}
                  puede={cpOk}
                  aviso={
                    revisando("cp") && !cpOk
                      ? "El código postal va con cinco dígitos, el de la constancia de situación fiscal."
                      : null
                  }
                >
                  {/* Cinco dígitos, no diez: la variante teléfono agruparía
                   * 3-3-4 y le dejaría teclear de más. Aquí el recorte es del
                   * campo; quien dice si sirve sigue siendo CP_VALIDO. */}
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
                    className="h-14 w-40 rounded-xl border-2 border-input bg-card px-3.5 text-lg font-semibold tracking-[0.12em] text-foreground tabular-nums outline-none placeholder:font-normal placeholder:text-muted-foreground/70 focus:border-azure"
                  />
                </Control>
              )}

              {paso === "regimen" && (
                <ChipsOpcion
                  etiqueta="Régimen fiscal"
                  columnas={1}
                  valor={e.regimenFiscal || null}
                  onElegir={(k) => {
                    setEncabezado({ regimenFiscal: k });
                    setEditando(null);
                    setIntento(null);
                  }}
                  opciones={opcionesRegimen}
                />
              )}

              {paso === "correo" && (
                <Control
                  onSeguir={() => salir("correo", correoOk)}
                  puede={correoOk}
                  aviso={
                    correoOk
                      ? null
                      : correoInterno(e.correo)
                        ? "Ese es un correo de UNITAM. Aquí va el del cliente: por ahí se le manda la autorización del logotipo."
                        : "Ese correo no se ve completo. Déjalo en blanco si no lo tienes."
                  }
                >
                  <CampoTexto
                    valor={e.correo}
                    onCambio={(v) => setEncabezado({ correo: v })}
                    onAvanzar={() => salir("correo", correoOk)}
                    marcador="correo@delcliente.com"
                    etiqueta="Correo del cliente"
                    autoFoco
                  />
                </Control>
              )}
            </div>
          </HuecoVivo>
        </div>
      )}

      {/* ── Uso de CFDI · P5 · resuelto y explicado, no preguntado ────────── */}
      {factura === true && (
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
      )}

      {/* ── Sucursal y lista · P5 · salen de la tablet ────────────────────── */}
      <section className="mt-3 rounded-xl border border-border bg-brand-50 px-3.5 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Store className="size-4 shrink-0 text-azure" strokeWidth={2.2} aria-hidden />
          <span className="text-[13px] font-bold text-navy">{suc?.clave ?? e.sucursal}</span>
          <span className="text-[12px] text-muted-foreground tabular-nums">
            IVA {(iva * 100).toFixed(0)} %
          </span>
          {iva === 0.08 && (
            <span className="rounded bg-warning/25 px-1.5 text-[11px] font-bold text-warning-foreground">
              frontera
            </span>
          )}
          <span className="text-[13px] font-bold text-azure">{e.lista}</span>
          <button
            type="button"
            onClick={() => setCambiandoTablet((v) => !v)}
            aria-expanded={cambiandoTablet}
            className="press ml-auto min-h-11 rounded-lg px-2 text-[13px] font-bold text-azure underline decoration-dotted"
          >
            {cambiandoTablet ? "Listo" : "Cambiar"}
          </button>
        </div>

        {/* LA TASA ESTA INFERIDA, Y ESO SE DICE ANTES DE FACTURAR.
         *
         * Las dos tasas son reales y medidas sobre el export del ERP; lo que
         * no tiene fuente es el REPARTO —que sucursal va en cual—.
         * `MASTER §8 #3` declara que el mapa oficial no existe y que la lista
         * se infirio del nombre de la ciudad. Una factura con la tasa
         * equivocada no se arregla despues, asi que se avisa aqui.
         *
         * No cambia ninguna tasa: `avisoDeTasa` devuelve exactamente lo mismo
         * que `ivaDeSucursal`, y hay un eval que lo fija. */}
        {tasa.aviso && (
          <p
            data-testid="aviso-tasa-inferida"
            className={`mt-2 flex items-start gap-1.5 text-[11px] leading-snug ${
              tasa.dudosa ? "text-destructive" : "text-muted-foreground"
            }`}
          >
            <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
            <span>{tasa.aviso}</span>
          </p>
        )}
        {/* Un default invisible es una trampa: el día que la tablet esté mal
         * configurada, el pedido sale con el IVA de otra plaza y nadie lo vio.
         * Un default explicado es cortesía. */}
        <p className="mt-1 max-w-[46ch] text-[11px] leading-snug text-muted-foreground">
          Sale de esta tablet. Decide el IVA y la lista de precios.
        </p>

        {cambiandoTablet && (
          <div>
            <div className="space-y-2.5 pt-3">
              <CampoTexto
                valor={filtroSucursal}
                onCambio={setFiltroSucursal}
                marcador="Buscar sucursal"
                etiqueta="Buscar sucursal"
              />
              <ChipsOpcion
                etiqueta="Sucursal"
                valor={e.sucursal}
                onElegir={(k) => setEncabezado({ sucursal: k })}
                opciones={opcionesSucursal}
              />
              <ChipsOpcion
                etiqueta="Lista de precios"
                valor={e.lista}
                onElegir={(k) => setEncabezado({ lista: k })}
                opciones={LISTAS.map((l) => ({ clave: l, etiqueta: l }))}
              />
            </div>
          </div>
        )}
      </section>

      {/* ── Seguir · el avance es un gesto ────────────────────────────────── */}
      <div className="mt-5">
        <button
          type="button"
          disabled={!listo}
          onClick={() => {
            if (listo) onListo();
          }}
          /* SIN `.cta-primario`, A PROPOSITO. Esa clase vive fuera de las capas
           * de Tailwind, asi que le ganaba a `disabled:bg-muted` sin importar
           * la especificidad: el boton apagado se seguia pintando navy y se
           * leia como disponible. Un boton que parece vivo y no responde es
           * peor que uno que se ve apagado. Los dos estados se escriben aqui,
           * explicitos, y el que manda es el que se ve. */
          className={`touch press inline-flex w-full items-center justify-center gap-2 rounded-2xl px-6 text-base font-bold ${
            listo
              ? "bg-primary text-primary-foreground shadow-[var(--shadow-glow)]"
              : "cursor-not-allowed border border-border bg-muted text-muted-foreground"
          }`}
        >
          Elegir prendas
          <ArrowRight className="flecha size-5" strokeWidth={2.5} />
        </button>
        <p className="mt-2.5 text-center text-[11px] text-muted-foreground">
          {!nombreOk
            ? "Empieza por el nombre."
            : !telOk
              ? FALTA.tel
              : factura === null
                ? "Contesta si va a facturar."
                : factura && !fiscalOk
                  ? FALTA.fiscal
                  : !correoOk
                    ? "Arregla el correo o déjalo en blanco."
                    : estadoClave !== "ok"
                      ? "Falta la clave con la que queda registrado."
                      : "Todo listo."}
        </p>
      </div>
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
}: {
  children: React.ReactNode;
  onSeguir: () => void;
  puede: boolean;
  aviso: string | null;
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
       * está completo —un nombre no tiene largo correcto—. Donde sí puede
       * saberlo, poner el botón es cobrar un toque por nada. */}
      {!sinSeguir && (
        <button
          type="button"
          onClick={onSeguir}
          className={`touch press mt-2.5 w-full rounded-xl border-2 text-[15px] font-bold ${
            puede ? "border-azure bg-azure-soft text-navy" : "border-input bg-card text-foreground"
          }`}
        >
          Seguir
        </button>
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

/** Miles con espacio, como los escribe este proyecto: «1 604», no «1,604».
 * En la misma frase conviven con «4 329», y dos cifras separadas de dos formas
 * distintas hacen dudar de las dos. */
function conMiles(n: number): string {
  return n.toLocaleString("es-MX").replace(/,/g, " ");
}
