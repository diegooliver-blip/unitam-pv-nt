/* LA CLAVE DEL LOGOTIPO, A LA VISTA (v40, 6-D).
 *
 * La clave es como el ERP nombra un logotipo (`pvcatlogotipos`): es lo que
 * Diseño busca, lo que va en la orden y lo que distingue dos logotipos con el
 * mismo nombre. Se enseña en la fuente mono del sistema (`--font-mono`), como
 * un chip discreto, en todos los lugares donde se habla de un logotipo.
 *
 * El arte que trae el cliente todavía NO tiene clave: se la da Diseño al
 * digitalizarlo. No se inventa una: se dice «Nuevo · clave pendiente».
 *
 * Exportado para que el cierre, el PDF y el modelado lo usen igual. */

export function ClaveDeLogo({
  clave,
  arteDelCliente = false,
  className = "",
}: {
  /** Clave real del catálogo; vacía o `null` cuando el arte aún no la tiene. */
  clave: string | null | undefined;
  arteDelCliente?: boolean;
  className?: string;
}) {
  const pendiente = arteDelCliente || !clave;
  return (
    <span
      data-testid="clave-de-logo"
      data-pendiente={pendiente ? "si" : undefined}
      title={pendiente ? "El arte del cliente recibe su clave al digitalizarse" : `Clave ${clave}`}
      className={`clave-de-logo ${className}`}
    >
      {pendiente ? "Nuevo · clave pendiente" : clave}
    </span>
  );
}
