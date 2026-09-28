import { useState } from "react";
import { usePedido } from "@/lib/pedido-erp";
import { serviciosDe } from "@/lib/calculo";
import { anticipoDe } from "@/lib/anticipo";
import { leerImporte } from "@/lib/centavos";
import { esMostrador } from "@/lib/sat";
import {
  agregarPago,
  creditoImposible,
  faltaParaCobrar,
  pendienteDe,
  revisarPago,
  totalPagado,
  type ClaveFormaPago,
  type Pago,
} from "@/lib/pago";

/** Id de un pago capturado: único en la vida de la pantalla. */
let pagosCapturados = 0;
const nuevoIdDePago = (medio: string): string =>
  `pg-${medio}-${Date.now().toString(36)}-${++pagosCapturados}`;

/** El cobro del cierre: lo que se cobra hoy, con qué formas de pago, y lo que
 *  falta. Estado y cuentas movidos tal cual desde `Paso4Cerrar`. */
export function useCobro(servicios: ReturnType<typeof serviciosDe>) {
  const { encabezado: e, totales: t, pagos, setPagos, setEncabezado } = usePedido();
  const [cambio, setCambio] = useState(0);
  /* Formas de pago del ticket · Facturas/Venta Mostrador del ERP. Un cobro real
   * casi nunca es un solo medio: mitad efectivo, mitad tarjeta. Hasta hoy aqui
   * habia un unico campo de "monto recibido" que no decia COMO se pago. */
  const [medio, setMedio] = useState<ClaveFormaPago>("EF");
  const [importeTecleado, setImporteTecleado] = useState("");
  const [referencia, setReferencia] = useState("");
  const [rechazoPago, setRechazoPago] = useState<string | null>(null);

  /* R26 · Umbral de anticipo, confirmado en los dos procesos documentados.
   * Hasta hoy la regla existia en codigo y no tenia donde aplicarse: el pedido
   * no tenia paso de cobro. El ERP si lo tiene (MontoApartado) y nuestro
   * encabezado tambien, solo que nadie lo capturaba. */
  const anticipo = anticipoDe(t.total);
  const pagado = totalPagado(pagos);
  /* Lo que se esta cobrando HOY. Por omision el anticipo minimo; los atajos lo
   * suben al total. No es lo mismo que lo ya capturado en formas de pago.
   *
   * SE GUARDA LA ELECCIÓN, NO EL MONTO. Antes se guardaba el número del botón
   * (`setObjetivo(t.total)`): si después cambiaba una cantidad, «Pago total»
   * seguía cobrando el total VIEJO y el pedido quedaba con un cobro que no era
   * ni el anticipo ni el total. Ahora el monto se deriva cada vez del total
   * vigente. */
  const [cobrarTotal, setCobrarTotal] = useState(false);
  const aCobrarHoy = cobrarTotal && anticipo.admiteAnticipo ? t.total : anticipo.montoMinimo;
  const pendiente = pendienteDe(aCobrarHoy, pagos);
  const cobroInsuficiente = pagado > 0 && pagado < anticipo.montoMinimo;

  /* Digitalizacion: el ERP exige logos relacionados y prohibe el credito
   * (UscVentaMostrador.cs:594 y :601). Aqui la digitalizacion SALE de los
   * logotipos del pedido, asi que lo que falta detectar es el arte sin clave. */
  const logosRelacionados = servicios.filter(
    (x) => x.detalle.logo.trim() || x.detalle.logoNombre.trim(),
  ).length;
  /* Se factura cuando hay RFC del cliente y no es el generico de mostrador. */
  const facturar = Boolean(e.rfc.trim()) && !esMostrador(e.rfc);
  const faltaCobro = faltaParaCobrar({
    aCobrar: aCobrarHoy,
    pagos,
    hayDigitalizacion: servicios.length > 0,
    logosRelacionados,
    regimenFiscal: e.regimenFiscal,
    facturar,
  });
  const noHayCredito = creditoImposible({
    hayDigitalizacion: servicios.length > 0,
    clienteRegistrado: e.registrado,
  });

  /** Un pago entra y el encabezado se entera: montoApartado es la suma, no un
   * numero tecleado aparte. */
  function asentarPagos(siguientes: Pago[]) {
    setPagos(siguientes);
    setEncabezado({ montoApartado: totalPagado(siguientes) });
  }

  function capturarPago() {
    /* Campo vacio = se cobra exactamente lo que falta. Es el caso comun en
     * mostrador y evita que un redondeo deje tres centavos pendientes
     * bloqueando el pedido. */
    /* «1.500,50» y «1,500.50» son mil quinientos cincuenta los dos. Antes el
     * primero se leía como $1.50 (`replace(/[^\d.]/g, "")`). Lo que no se
     * puede leer no se adivina: se dice. Ver `leerImporte` en centavos.ts. */
    const leido = importeTecleado.trim() ? leerImporte(importeTecleado) : pendiente;
    if (leido === null) {
      setRechazoPago("No se entiende ese importe. Escríbelo como 1500.50 o 1,500.50.");
      return;
    }
    const tecleado = leido;
    // El credito entra por el total, nunca por una parte (UscGridPagos.cs:62).
    const monto = medio === "CR" ? t.total : tecleado;
    const revision = revisarPago(medio, monto, medio === "CR" ? t.total : pendiente);
    if (revision.rechazo) {
      setRechazoPago(revision.rechazo.motivo);
      return;
    }
    setRechazoPago(null);
    setCambio(revision.cambio);
    asentarPagos(
      agregarPago(pagos, {
        /* Único aunque se quite y se vuelva a agregar: `pg${n + 1}` repetía
         * el id de un pago quitado y React confundía los renglones. */
        id: nuevoIdDePago(medio),
        clave: medio,
        importe: revision.aplica,
        referencia: referencia.trim(),
        autorizacion: "",
      }),
    );
    setImporteTecleado("");
    setReferencia("");
  }

  return {
    cambio,
    setCambio,
    medio,
    setMedio,
    importeTecleado,
    setImporteTecleado,
    referencia,
    setReferencia,
    rechazoPago,
    setRechazoPago,
    anticipo,
    pagado,
    cobrarTotal,
    setCobrarTotal,
    aCobrarHoy,
    pendiente,
    cobroInsuficiente,
    faltaCobro,
    noHayCredito,
    asentarPagos,
    capturarPago,
  };
}
