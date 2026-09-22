import type { Hilo } from "@/lib/logo-compilador";

/* CATÁLOGO DE HILOS DE PRUEBA — NO ES EL DE UNITAM.
 *
 * ── ESTE COMENTARIO DECÍA QUE EL CATÁLOGO REAL NO EXISTÍA. YA NO ES CIERTO ──
 *
 * Decía que `colores-hilo.json` «conserva el esquema y cero filas, como debe
 * ser». Fue verdad hasta el 2026-09-15, cuando llegó la carta física IRIS
 * Poliseda / Ultrabrite: hoy ese archivo trae 301 filas y 298 claves pedibles,
 * y el buscador manual corre sobre ellas. Quien leyera esto creería que no hay
 * catálogo real, y lo hay.
 *
 * LO QUE SIGUE FALTANDO es solo el VALOR DE COLOR: la carta imprime la
 * referencia Pantone, no un RGB, y sin RGB no se puede comparar el arte contra
 * el catálogo. Por eso este archivo sigue vivo — para el emparejamiento
 * automático, no para la búsqueda.
 *
 * ── SUS CLAVES NO SON CLAVES LIBRES ────────────────────────────────────────
 *
 * Siete de las doce EXISTEN en la carta IRIS y ahí significan otro color: la
 * 1000 es «Negro» aquí y SPECIAL PINK en la carta; la 1147 es «Verde» aquí y
 * SOFT CHOCOLATE allá. Ver `COLISIONES_CON_LA_CARTA` y `avisoDeClaveDemo` en
 * `catalogo-hilos.ts`, que lo calculan y permiten decirlo. Las claves NO se
 * cambian a propósito: 1018 y 1254 reproducen el caso real de proceso-02.
 *
 * ESTE ARCHIVO EXISTE PARA PODER PROBAR, y nada más. Cada pantalla que lo use
 * está obligada a decir que el catálogo real no está cargado
 * (`MOTIVO_CATALOGO_DEMO`), y las claves que salgan de aquí viajan marcadas
 * hasta la ficha impresa. Presentarlas como el catálogo real es la falla que
 * arruinaría toda la función.
 *
 * Los dos primeros renglones reproducen el caso real de proceso-02 —el ERP
 * propuso naranja 1254 donde el logo llevaba rojo 1018— porque es la prueba que
 * importa. Sus RGB son inventados: los reales están en la base.
 */

export const CATALOGO_DEMO: readonly Hilo[] = [
  { clave: "1018", nombre: "Rojo 1018", rgb: "rgb(196, 30, 42)" },
  { clave: "1254", nombre: "Naranja 1254", rgb: "rgb(232, 119, 34)" },
  { clave: "1026", nombre: "Azul 1026", rgb: "rgb(28, 58, 122)" },
  { clave: "1005", nombre: "Blanco 1005", rgb: "rgb(245, 245, 245)" },
  { clave: "1000", nombre: "Negro 1000", rgb: "rgb(24, 24, 24)" },
  { clave: "1147", nombre: "Verde 1147", rgb: "rgb(28, 122, 66)" },
  { clave: "1071", nombre: "Amarillo 1071", rgb: "rgb(246, 200, 42)" },
  { clave: "1218", nombre: "Gris 1218", rgb: "rgb(140, 142, 145)" },
  { clave: "1311", nombre: "Café 1311", rgb: "rgb(96, 62, 38)" },
  { clave: "1432", nombre: "Morado 1432", rgb: "rgb(92, 44, 128)" },
  { clave: "1520", nombre: "Rosa 1520", rgb: "rgb(224, 110, 152)" },
  { clave: "1604", nombre: "Turquesa 1604", rgb: "rgb(26, 160, 168)" },
];

/** Se refiere al VALOR DE COLOR, que es lo único que falta: las 298 claves y
 *  sus nombres sí están cargados desde el 2026-09-15. Ver `catalogo-hilos.ts`. */
export const CATALOGO_REAL_DE_HILOS_CARGADO = false;
