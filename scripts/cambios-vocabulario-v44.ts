/* Los cambios de texto de v44 · P3 (glosario, Diego 2026-11-30), antes → después.
 * `clave` es un trozo del texto NUEVO que basta para reconocerlo en el
 * inventario (`scripts/inventario-textos.ts`). La tabla legible está en
 * docs/glosario.md. */
export interface CambioDeTexto {
  archivo: string;
  antes: string;
  despues: string;
  clave: string;
}

export const CAMBIOS_V44_P3: readonly CambioDeTexto[] = [
  {
    archivo: "src/components/Header.tsx",
    antes: "Carrito",
    despues: "Pedido",
    clave: "TEXTOS.pedido.nombre",
  },
  {
    archivo: "src/components/Header.tsx",
    antes: "Ver lo que llevas en el carrito",
    despues: "Ver el pedido",
    clave: "TEXTOS.pedido.abrir",
  },
  {
    archivo: "src/components/CarritoHoja.tsx",
    antes: "Carrito del pedido (nombre del diálogo) · Carrito (título)",
    despues: "Pedido",
    clave: "TEXTOS.pedido.nombre",
  },
  {
    archivo: "src/components/CarritoHoja.tsx",
    antes: "Vaciar carrito",
    despues: "Vaciar pedido",
    clave: "TEXTOS.pedido.vaciar",
  },
  {
    archivo: "src/components/CarritoHoja.tsx",
    antes: "Cerrar el carrito",
    despues: "Cerrar el pedido",
    clave: "TEXTOS.pedido.cerrar",
  },
  {
    archivo: "src/components/CarritoHoja.tsx",
    antes: "Se vació el carrito.",
    despues: "Se vació el pedido.",
    clave: "TEXTOS.pedido.vaciado",
  },
  {
    archivo: "src/components/CarritoHoja.tsx",
    antes: "Quitar … del carrito",
    despues: "Quitar … del pedido",
    clave: "TEXTOS.pedido.quitar",
  },
  {
    archivo: "src/components/flujo/Paso2Prendas.tsx",
    antes: "Al carrito",
    despues: "Agregar al pedido",
    clave: "TEXTOS.pedido.agregar",
  },
  {
    archivo: "src/components/flujo/Paso2Prendas.tsx",
    antes: "Ver carrito y continuar",
    despues: "Ver pedido y continuar",
    clave: "TEXTOS.pedido.verYContinuar",
  },
  {
    archivo: "src/components/flujo/Paso2Prendas.tsx",
    antes: "Agregado al carrito · prenda · N piezas",
    despues: "Agregado al pedido · prenda · N piezas",
    clave: "TEXTOS.pedido.agregado",
  },
  {
    archivo: "src/routes/index.tsx",
    antes: "Atrás · Carrito",
    despues: "Atrás · Pedido",
    clave: "TEXTOS.pedido.nombre",
  },
  {
    archivo: "src/components/flujo/ComprasAnteriores.tsx",
    antes: "que ya hay en el carrito",
    despues: "que ya hay en el pedido",
    clave: "el pedido (",
  },
  {
    archivo: "src/lib/pedido-erp.tsx",
    antes: "Vaciar carrito (deshacer)",
    despues: "Vaciar pedido",
    clave: "Vaciar pedido",
  },
  {
    archivo: "src/lib/reglas/catalogo.ts",
    antes: "… en el carrito.",
    despues: "… en el pedido.",
    clave: "en el pedido.",
  },
  {
    archivo: "src/components/SeleccionBordado.tsx",
    antes: "Personalizar el bordado (N faltan)",
    despues: "Personalizar logotipo (N faltan)",
    clave: "TEXTOS.logotipo.personalizarFaltan",
  },
  {
    archivo: "src/components/SeleccionBordado.tsx",
    antes: "Personalizar el bordado / Editar logotipo nuevo",
    despues: "Personalizar logotipo",
    clave: "TEXTOS.logotipo.personalizar",
  },
  {
    archivo: "src/components/MarcaDemo.tsx",
    antes: "demo · «dato de demostración, sin fuente documentada…»",
    despues: "por confirmar · «dato por confirmar, todavía sin fuente de UNITAM»",
    clave: "TEXTOS.procedencia",
  },
  {
    archivo: "src/lib/pdf/generar.ts",
    antes: "marca impresa DEMO",
    despues: "POR CONFIRMAR",
    clave: "POR CONFIRMAR",
  },
  {
    archivo: "src/lib/pdf/secciones.ts",
    antes: "«…» es un cargo DEMO: su tarifa no sale de ninguna fuente documentada de UNITAM.",
    despues: "«…» es un cargo por confirmar: su tarifa todavía no sale de una fuente de UNITAM.",
    clave: "es un cargo por confirmar",
  },
  {
    archivo: "src/lib/pdf/secciones.ts",
    antes: "Simulación (preview)",
    despues: "Simulación sobre la prenda",
    clave: "Simulación sobre la prenda",
  },
  {
    archivo: "src/components/flujo/DescargaPdf.tsx",
    antes: "Marcas DEMO o PENDIENTE impresas",
    despues: "Marcas «por confirmar» o «pendiente» impresas",
    clave: "Marcas «por confirmar»",
  },
  {
    archivo: "src/lib/telas-muestra.ts",
    antes: "marcadas DEMO",
    despues: "marcadas «por confirmar»",
    clave: "marcadas «por confirmar»",
  },
  {
    archivo: "src/lib/erp/pedido-pv/armar.ts",
    antes: "SKU de express … monto es de demostración",
    despues: "SKU de Pedido Fast … monto está por confirmar",
    clave: "SKU de Pedido Fast",
  },
  {
    archivo: "src/lib/erp/super-fast.ts",
    antes: "express (10 avisos)",
    despues: "Pedido Fast",
    clave: "Pedido Fast",
  },
  {
    archivo: "src/components/erp/reglas/AvisoDelExpress.tsx",
    antes: "Pedido Fast · Super Fast",
    despues: "Pedido Fast",
    clave: "TEXTOS.fast.nombre",
  },
  {
    archivo: "src/components/flujo/HistorialDePedidos.tsx",
    antes: "Pedido FAST",
    despues: "Pedido Fast",
    clave: "Pedido Fast",
  },
  {
    archivo: "src/components/flujo/cierre/HojaDelPedido.tsx",
    antes: "Total de logos",
    despues: "Total de logotipos",
    clave: "Total de logotipos",
  },
  {
    archivo: "src/components/flujo/cierre/DatosDelAltaEnElCierre.tsx",
    antes: "Logo N",
    despues: "Logotipo N",
    clave: "Logotipo",
  },
  {
    archivo: "src/components/flujo/cierre/TelasDeMuestra.tsx",
    antes: "Logo N · logo N",
    despues: "Logotipo N · logotipo N",
    clave: "ogotipo",
  },
  {
    archivo: "src/lib/solicitud-de-logotipo.ts",
    antes: "Logo N: …",
    despues: "Logotipo N: …",
    clave: "Logotipo",
  },
  {
    archivo: "src/lib/acciones-de-logotipo.ts",
    antes: "¿Quitar el logo …?",
    despues: "¿Quitar el logotipo …?",
    clave: "Quitar el logotipo",
  },
  {
    archivo: "src/lib/presentacion-de-cobro.ts",
    antes: "logo CLAVE",
    despues: "logotipo CLAVE",
    clave: "logotipo",
  },
  {
    archivo: "src/components/momentos/BloqueCliente.tsx",
    antes: "mandarle el logo a autorizar",
    despues: "mandarle el logotipo a autorizar",
    clave: "el logotipo a autorizar",
  },
  {
    archivo: "src/lib/momentos.ts",
    antes: "mandarle el logo a autorizar",
    despues: "mandarle el logotipo a autorizar",
    clave: "el logotipo a autorizar",
  },
  {
    archivo: "src/routes/logotipo.tsx",
    antes: "Logo recibido correctamente",
    despues: "Logotipo recibido correctamente",
    clave: "Logotipo recibido",
  },
  {
    archivo: "src/components/erp/bordado/portal/EncontreTuLogo.tsx",
    antes: "Encontré tu logo aquí",
    despues: "Encontré tu logotipo aquí",
    clave: "tu logotipo",
  },
  {
    archivo: "src/components/erp/bordado/portal/asi-lo-hice.ts",
    antes: "… logo … (4 frases)",
    despues: "… logotipo …",
    clave: "logotipo",
  },
  {
    archivo: "src/components/erp/bordado/portal/AsiLoHice.tsx",
    antes: "Tu foto, con el logo encontrado",
    despues: "Tu foto, con el logotipo encontrado",
    clave: "logotipo encontrado",
  },
  {
    archivo: "src/components/erp/bordado/portal/BastidorClaro.tsx",
    antes: "diagonal del logo",
    despues: "diagonal del logotipo",
    clave: "diagonal del logotipo",
  },
  {
    archivo: "src/components/erp/bordado/portal/varias/FilaDeEstaciones.tsx",
    antes: "Logo N",
    despues: "Logotipo N",
    clave: "Logotipo",
  },
  {
    archivo: "src/components/erp/bordado/portal/AsiQuedaLimpio.tsx",
    antes: "Como quedó en el paso 1 / Usar el logotipo del paso 2",
    despues: "Como quedó al recortarlo / Usar el logotipo preparado",
    clave: "",
  },
  {
    archivo: "src/components/erp/bordado/portal/PortalDelLogotipo.tsx",
    antes: "… del paso 1 / del paso 2",
    despues: "… recorte original / logotipo preparado",
    clave: "",
  },
  {
    archivo: "src/lib/eleccion-del-arte.ts",
    antes: "Recorte original (paso 1) / Logotipo del paso 2",
    despues: "Recorte original / Logotipo preparado",
    clave: "",
  },
  {
    archivo: "src/lib/erp/pedido-pv/partidas.ts",
    antes: "Vuelve a elegirla en el paso 3",
    despues: "Vuelve a elegirla en «Personalizar logotipo»",
    clave: "«Personalizar logotipo»",
  },
  {
    archivo: "src/components/tela/HiloDelPedido.tsx",
    antes: "aria-label sin «N pendientes»",
    despues: "aria-label con «N pendientes» (lo que se ve)",
    clave: "Total",
  },
  {
    archivo: "src/lib/reno/situaciones.ts",
    antes: "paso 1 · paso 3 · los cuatro pasos de arriba · pon el logo",
    despues: "Datos del cliente · «Personalizar logotipo» · la pantalla · pon el logotipo",
    clave: "",
  },
  {
    archivo: "src/lib/reno/herramientas.ts",
    antes: "bienvenida, cliente, prendas, bordado o cerrar · Quito el logo",
    despues:
      "inicio, datos del cliente, prendas, personalizar logotipo o cerrar · Quito el logotipo",
    clave: "inicio (`bienvenida`)",
  },
  { archivo: "src/lib/reno/sistema.ts", antes: "logo (8 veces)", despues: "logotipo", clave: "" },
  {
    archivo: "src/lib/reno.ts",
    antes: "«logo de IMSS en espalda, grande»",
    despues: "«logotipo de IMSS en espalda, grande»",
    clave: "«logotipo de IMSS",
  },
  {
    archivo: "src/lib/reno/guias/flujo-4-pasos.md",
    antes: "Cuatro pasos, más una bienvenida…",
    despues:
      "Dos momentos: Armar y Cerrar; Inicio, Datos del cliente, Prendas, Personalizar logotipo, Cerrar",
    clave: "Dos momentos",
  },
  {
    archivo: "src/lib/reno/guias/bordado.md",
    antes: "detalle del paso 3 · elegir logo o texto",
    despues: "«Personalizar logotipo» · elegir logotipo o texto · generar (opcional)",
    clave: "",
  },
  {
    archivo: "src/lib/reno/guias/faq-sitio.md",
    antes: "cuatro pasos · la bienvenida",
    despues: "la pantalla · Inicio",
    clave: "",
  },
  {
    archivo: "src/lib/reno/guias/problemas-y-correcciones.md",
    antes: "Atrás al paso 1",
    despues: "Atrás a «Datos del cliente»",
    clave: "«Datos del cliente»",
  },
  {
    archivo: "src/lib/reno/guias/no-se-puede.md",
    antes: "elegir logo o texto",
    despues: "elegir logotipo o texto",
    clave: "elegir logotipo o texto",
  },
];
