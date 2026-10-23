/* LA MARCA DE UNITAM · un solo lugar para el logotipo de la casa.
 *
 * Diego, 2026-10-23: «Haz más uso del logo de unitam… MÁS GRANDE… esta es SU
 * página y quiero que se sienta así». El archivo es el mismo `logo-unitam.png`
 * de siempre, recortado a su tinta (`logo-unitam-ajustado.png`, sin redibujar
 * ni recolorear): el original trae mucho aire alrededor, y por eso a 36 px de
 * alto el venado medía 15 px y no se leía de lejos.
 *
 * Sólo existe la versión navy. No hay versión clara y no se inventa: sobre un
 * fondo oscuro va encima de una superficie clara (`sobreOscuro`).
 *
 * Tamaños (styles-armazon.css, `.marca-unitam--*`):
 *  · cabeza    el encabezado de la tablet (se lee a un brazo de distancia)
 *  · portada   la bienvenida y la página del celular: la marca recibe
 *  · etiqueta  al pie del QR, del comprobante y de las pantallas de error
 */
export function MarcaUnitam({
  tamano,
  alt = "UNITAM",
  sobreOscuro = false,
  className = "",
}: {
  tamano: "cabeza" | "portada" | "etiqueta";
  alt?: string;
  sobreOscuro?: boolean;
  className?: string;
}) {
  return (
    <img
      src="/logo-unitam-ajustado.png"
      alt={alt}
      width={1061}
      height={247}
      decoding="async"
      draggable={false}
      className={`marca-unitam marca-unitam--${tamano}${sobreOscuro ? " marca-unitam--sobre-oscuro" : ""} ${className}`}
    />
  );
}
