import type { DigitalizacionSuelta } from "@/lib/digitalizacion-suelta";
import { recodificacionesDelPedido, textoDelCargo } from "@/lib/erp/recodificacion";
import { formatoMXN, SUCURSALES } from "@/lib/datos-reales";
import { nombreDeLogo } from "@/lib/logos-norte-url";
import {
  bordadosDeRenglon,
  cargosDe,
  piezasDe,
  subtotalPrendasDe,
  type Partida,
} from "@/lib/pedido-erp";
import {
  partidasConBordado,
  recodificacionesConPrecio,
  type Encabezado,
  type Entrega,
  type Totales,
} from "@/lib/calculo";
import { formatoFecha } from "@/lib/entrega-plazo";
import { cargosDeDigitalizacion } from "@/lib/digitalizacion";
import {
  ETIQUETA_ESTADO,
  NOTA_SIN_MONTO,
  partidaDeDigitalizaciones,
} from "@/lib/pdf/partida-digitalizaciones";
import { sinVerificar } from "@/lib/existencia";
import { MarcaDemo } from "@/components/MarcaDemo";
import { partirFolio } from "@/lib/folio";
import { formaDe, metodoDePago, type Pago } from "@/lib/pago";
import { observacionesDeApartado } from "@/lib/entrega-parcial";
import { renglonesImpresosDeNombres } from "@/lib/textos/nombres-por-pieza";

/* El documento que el cliente se lleva · R27.
 *
 * Las colaboradoras lo confirmaron (proceso-02): el pedido SE IMPRIME y se
 * revisa con el cliente en mostrador antes de que se vaya. Ese papel ya existía
 * en el ERP y la plataforma lo tenía a medias: había un botón de imprimir, pero
 * nunca se diseñó la hoja. Lo que salía de la impresora era la página web con
 * su barra, sus botones y el chat de RENO.
 *
 * Esta hoja vive SOLO en la impresión (`hoja-impresa`, oculta en pantalla) y es
 * lo que el cliente firma de conformidad. Dos reglas la gobiernan:
 *
 *  1. Lleva TODO lo que se acordó, no un resumen: partidas, tallas, bordados,
 *     servicios, la fecha con su conformidad y lo que se cobró.
 *  2. Ningún dato DEMO llega sin su marca. Si el papel dice un monto que
 *     nosotros inventamos, el papel lo dice también.
 */

export function DocumentoPedido({
  folio,
  encabezado: e,
  partidas,
  totales: t,
  entrega,
  observaciones,
  firma,
  pagos = [],
  sueltas = [],
  incluirLogo = true,
}: {
  /** La digitalización como producto (Diego, 2026-11-04): entra a la partida
   *  de digitalizaciones de la hoja. */
  sueltas?: readonly DigitalizacionSuelta[];
  folio: string;
  encabezado: Encabezado;
  partidas: Partida[];
  totales: Totales;
  entrega: Entrega;
  observaciones: string;
  firma: string | null;
  /* Con qué se pagó. En el ERP esto va en el ticket: el cliente tiene que poder
   * ver que su tarjeta se cobró por lo que dijo, y con qué referencia. */
  pagos?: readonly Pago[];
  /** Con el bordado apagado, sus digitalizaciones y recodificaciones no se
   *  cobran (`partidasConBordado`, igual que el total). */
  incluirLogo?: boolean;
}) {
  const suc = SUCURSALES.find((s) => s.clave === e.sucursal);
  const conLogos = partidasConBordado(partidas, incluirLogo);
  const digi = partidaDeDigitalizaciones(
    cargosDeDigitalizacion(conLogos, undefined, sueltas),
    partidas,
    t.tasaIva,
  );
  const sinStock = sinVerificar(partidas);
  const saldo = Math.max(0, t.total - (e.montoApartado || 0));

  return (
    <article className="hoja-impresa" aria-hidden>
      <header className="hoja-cabecera">
        <img src="/logo-unitam-ajustado.png" alt="UNITAM" className="hoja-logo" />
        <div className="hoja-folio">
          <p className="hoja-rotulo">Folio</p>
          <p className="hoja-folio-valor">{folio}</p>
          {/* Serie y folio por separado: asi los pide el ERP para reimprimir. */}
          {partirFolio(folio) && (
            <p className="hoja-chico">
              serie {partirFolio(folio)!.serie} · folio {partirFolio(folio)!.folio}
            </p>
          )}
          <p className="hoja-fecha">
            {new Date().toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short" })}
          </p>
        </div>
      </header>

      <section className="hoja-datos">
        <div>
          <p className="hoja-rotulo">Cliente</p>
          <p className="hoja-fuerte">{e.cliente}</p>
          {e.rfc && <p className="hoja-mono">RFC {e.rfc}</p>}
          {e.telefono && <p>WhatsApp {e.telefono}</p>}
          {e.correo && <p>{e.correo}</p>}
        </div>
        <div>
          <p className="hoja-rotulo">Sucursal</p>
          <p className="hoja-fuerte">
            {suc?.clave} · serie {suc?.serie}
          </p>
          <p>Lista {e.lista}</p>
          {e.agente && <p>Agente {e.agente}</p>}
        </div>
        <div>
          <p className="hoja-rotulo">Entrega</p>
          <p className="hoja-fuerte">
            {entrega.tipo === "TIENDA" ? "Recoge en tienda" : "Envío a domicilio"}
          </p>
          {entrega.fechaEntrega ? (
            <>
              <p>{formatoFecha(entrega.fechaEntrega)}</p>
              <p className={entrega.fechaAceptada ? "hoja-ok" : "hoja-alerta"}>
                {entrega.fechaAceptada
                  ? "Fecha aceptada por el cliente"
                  : "PENDIENTE de conformidad del cliente"}
              </p>
            </>
          ) : (
            <p className="hoja-alerta">Sin fecha acordada</p>
          )}
        </div>
      </section>

      <table className="hoja-tabla">
        <thead>
          <tr>
            <th>#</th>
            <th>Prenda</th>
            <th>Tallas</th>
            <th className="hoja-der">Pzas</th>
            <th className="hoja-der">Importe</th>
          </tr>
        </thead>
        <tbody>
          {partidas.map((p, i) => {
            const piezas = piezasDe(p);
            const importe = subtotalPrendasDe(p);
            /* LA NOTA DEL BORDADO SE IMPRIME. El campo del paso 4 promete que
             * "viaja con el pedido al taller": si no saliera aquí, la promesa
             * sería falsa y la instrucción se perdería entre la caja y el
             * taller, que es justo lo que el campo vino a evitar. */
            const bordados = p.renglones.flatMap((r) =>
              bordadosDeRenglon(r).map((b) => {
                /* Con texto distinto por prenda no se imprime el primer nombre
                 * como si fuera el de todas: la lista por pieza va abajo. */
                const porPieza = b.modo === "texto" && (b.texto.nombresPorPieza?.length ?? 0) > 0;
                const que = porPieza
                  ? "texto distinto por prenda"
                  : b.modo === "texto"
                    ? b.texto.texto
                    : nombreDeLogo(b.logo, b.logoNombre);
                const nota = b.nota?.trim();
                return `${r.talla}: ${que}${nota ? ` — ${nota}` : ""}`;
              }),
            );
            const nombresPorPieza = renglonesImpresosDeNombres(p);
            return (
              <tr key={p.id}>
                <td>{String(i + 1).padStart(3, "0")}</td>
                <td>
                  <span className="hoja-fuerte">{p.descripcion}</span>
                  <br />
                  <span className="hoja-mono">
                    {p.modelo} · {p.color}
                  </span>
                  {bordados.length > 0 && (
                    <>
                      <br />
                      <span className="hoja-chico">Bordado — {bordados.join(" · ")}</span>
                    </>
                  )}
                  {/* 2026-12-14 (orden de Diego) · los N textos por pieza, con su
                   * talla y su número de pieza; la que falta se dice. */}
                  {nombresPorPieza.map((linea) => (
                    <span
                      key={linea}
                      className="hoja-chico hoja-bloque"
                      data-testid="documento-nombres-por-pieza"
                    >
                      Nombres bordados — {linea}
                    </span>
                  ))}
                  {cargosDe(p).map((c) => (
                    <span key={c.concepto} className="hoja-chico hoja-bloque">
                      {c.concepto}
                      {c.monto > 0 ? ` ${formatoMXN(c.monto)}` : ""}
                      {c.demo && <MarcaDemo que={c.concepto} />}
                    </span>
                  ))}
                </td>
                <td className="hoja-chico">
                  {p.renglones
                    .filter((r) => r.cantidad > 0)
                    .map((r) => `${r.cantidad}×${r.talla}`)
                    .join("  ")}
                </td>
                <td className="hoja-der">{piezas}</td>
                <td className="hoja-der hoja-mono">{formatoMXN(importe)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* v40 · LA PARTIDA «DIGITALIZACIONES», la misma del cierre y del PDF:
       * una fila por logotipo + técnica + tamaño, con el motivo del motor.
       * Lo que no suma va marcado y sin monto. */}
      {recodificacionesDelPedido(conLogos).length > 0 && (
        <section className="hoja-servicios" data-testid="hoja-recodificaciones">
          <p className="hoja-rotulo">Recodificaciones (logotipo de otra sucursal)</p>
          {recodificacionesConPrecio(conLogos).map((c) => (
            <p key={c.cveLogo}>
              {textoDelCargo(c)} — {formatoMXN(c.monto ?? 0)}
            </p>
          ))}
        </section>
      )}
      {digi.filas.length > 0 && (
        <section className="hoja-servicios" data-testid="hoja-partida-digitalizaciones">
          <p className="hoja-rotulo">
            Digitalizaciones (IVA {(t.tasaIva * 100).toFixed(0)} % incluido)
          </p>
          {digi.filas.map((f) => (
            <p key={f.id} data-testid="hoja-fila-digitalizacion" data-estado={f.estado}>
              <span className={f.clave ? "hoja-mono" : undefined}>{f.logotipo}</span> · {f.tecnica}{" "}
              {f.tamano} · {f.motivo} —{" "}
              {f.montoConIva != null ? formatoMXN(f.montoConIva) : ETIQUETA_ESTADO[f.estado]}
              <span className="hoja-chico"> (aplica en: {f.aplicaEn.join("; ")})</span>
            </p>
          ))}
          <p data-testid="hoja-subtotal-digitalizaciones">
            Subtotal de digitalizaciones: {formatoMXN(digi.subtotalConIva)}{" "}
            <span className="hoja-chico">
              (IVA incl.; {formatoMXN(digi.subtotalSinIva)} + IVA dentro de «Cargos»)
            </span>
          </p>
          {digi.sinMonto > 0 && <p className="hoja-chico">{NOTA_SIN_MONTO}</p>}
        </section>
      )}

      <section className="hoja-totales">
        <div className="hoja-avisos">
          {sinStock > 0 && (
            <p className="hoja-alerta">
              Existencia sin verificar en {sinStock} {sinStock === 1 ? "talla" : "tallas"}:
              confirmar con almacén antes de prometer la entrega.
            </p>
          )}
          {/* La leyenda del apartado vuelve si el campo quedo vacio: este papel es
           * el que despues autoriza la entrega, y sin ella el cliente reclama sin
           * nada por escrito. El ERP hace lo mismo (UscComentariosEdit.cs:194). */}
          <p className="hoja-chico hoja-obs">{observacionesDeApartado(observaciones)}</p>
        </div>
        <dl className="hoja-cuenta">
          <div>
            <dt>Prendas</dt>
            <dd>{formatoMXN(t.subtotalPrendas)}</dd>
          </div>
          {t.subtotalBordados > 0 && (
            <div>
              <dt>Bordados</dt>
              <dd>{formatoMXN(t.subtotalBordados)}</dd>
            </div>
          )}
          {t.cargos > 0 && (
            <div>
              <dt>Cargos y servicios</dt>
              <dd>{formatoMXN(t.cargos)}</dd>
            </div>
          )}
          <div>
            <dt>IVA {(t.tasaIva * 100).toFixed(0)} %</dt>
            <dd>{formatoMXN(t.iva)}</dd>
          </div>
          <div className="hoja-total">
            <dt>Total</dt>
            <dd>{formatoMXN(t.total)}</dd>
          </div>
          {pagos.map((p) => (
            <div key={p.id}>
              <dt>
                {formaDe(p.clave).nombre}
                {p.referencia.trim() ? ` · ref. ${p.referencia.trim()}` : ""}
              </dt>
              <dd>{formatoMXN(p.importe)}</dd>
            </div>
          ))}
          {e.montoApartado > 0 && (
            <>
              <div>
                <dt>Recibido</dt>
                <dd>{formatoMXN(e.montoApartado)}</dd>
              </div>
              <div>
                <dt>Método de pago</dt>
                <dd>{metodoDePago(pagos)}</dd>
              </div>
              <div className="hoja-total">
                <dt>Saldo</dt>
                <dd>{formatoMXN(saldo)}</dd>
              </div>
            </>
          )}
        </dl>
      </section>

      <footer className="hoja-firma">
        <div>
          {firma ? (
            <img src={firma} alt="" className="hoja-firma-trazo" />
          ) : (
            <span className="hoja-firma-vacia" />
          )}
          <p className="hoja-linea">{e.cliente}</p>
          <p className="hoja-chico">Firma de conformidad del cliente</p>
        </div>
        <p className="hoja-chico hoja-pie">
          Este comprobante es obligatorio para la entrega del pedido.
        </p>
      </footer>
    </article>
  );
}
