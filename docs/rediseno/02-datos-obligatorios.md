# Rediseño total · 02 · Qué exige el sistema (lectura, 2026-09-30)

S = obligatorio siempre · SI(x) = solo si x · O = opcional · av = solo avisa (`revisarCierre`) · BLOQ = `bloqueosParaLevantar` (cierre.ts:390), la misma función que apaga el botón y que el servidor vuelve a correr (calcular.ts:177).

## 0 · Tablet (se recuerda entre pedidos: NO preguntar)
- Sucursal · S · zod (contrato.ts:39) · omisión `PRUEBAS` → av (cierre.ts:161) · hoy Paso1Cliente.tsx:693 / BloqueCliente.tsx:262.
- Quién atiende · av aquí (ERP lo exige) · recordado (`leerAgente`) · Paso1Cliente.tsx:650.
- Lista de precios · S · zod · `MENUDEO` o la del expediente.
- IVA, serie, PUE/PPD: los calcula el servidor.

## 1 · Cliente (registrado = búsqueda Paso1Cliente; nuevo = BloqueCliente)
- Nombre · S (≥2) · contrato.ts:102, cierre.ts:123.
- WhatsApp 10 dígitos · SI(nuevo) · O(registrado).
- ¿Factura? · SI(nuevo) · «No factura» ⇒ RFC XAXX010101000 + régimen 616.
- RFC · SI(factura) · BLOQ si inválido. Régimen · SI(factura) · BLOQ. Uso CFDI · SI(factura) · omisión G01. CP fiscal · SI(factura).
- Clave de cliente · SI(nuevo) · se propone sola; solo se pregunta si choca.
- Correo · O (si se escribe, válido). Orden de compra · O.
- Huecos: `faltaParaAlta` (cliente-alta.ts:66) no se usa; cliente registrado sin RFC no factura.

## 2 · Prendas
- ≥1 partida con ≥1 pieza · S · BLOQ (cierre.ts:393). Modelo · S (solo cotizables). Talla+cantidad 1–99 · S. Precio > 0 · BLOQ (lo pone el servidor).
- Manga · O · omisión Original (solo manga larga recortable). Existencia · «sin verificar».

## 3 · Bordado (solo si lleva)
- Activar · tap intocable · `incluirLogo: true` ya viene puesto.
- Qué prendas · SI(>1 partida). Posición · S · omisión lado izquierdo. Logo o texto · S. Tamaño · omisión chico. Técnica · omisión dry action. Hilos · automáticos (O en pedido). Digitalización · se agrega sola (logo × tamaño, $160). Límites/3D ≥10 · BLOQ. Nota al taller · O.
- Nombre del logotipo para el NT · no bloquea el pedido; se pide DESPUÉS de levantar (ComprobanteLevantado → EntregaADiseno → ListoParaElNT).
- Los 6 taps (orden actual): activar (Paso3Bordado.tsx:131) → elegir logo/texto (Editor.tsx:931) → generar (Paso3Bordado.tsx:208, BLOQ) → consentimiento (SeccionFirma/Consentimiento.tsx:119) → firmar (SeccionFirma.tsx:76, BLOQ + evidencia) → confirmar (BarraCierre.tsx:44). Cambiar diseño/cobro tira la firma.

## 4 · Cierre
- Fecha de entrega + conformidad · av · no fin de semana ni pasada.
- Tienda o domicilio · S · omisión TIENDA. Domicilio (atención a, calle, núm. ext., colonia, municipio, estado, CP, teléfono) · SI(domicilio) · BLOQ · del expediente. Paquetería · O.
- Pago · S · BLOQ: ≥1 pago, cubre lo de hoy, no pasa del total. Omisión efectivo; anticipo 50 % si total > $3,000, si no el total. Referencia · O. Crédito · restringido.
- Observaciones · O (texto legal puesto). Total firmado · automático (MONTO_DISTINTO_AL_FIRMADO).
- Cotización: solo cliente/prospecto + ≥1 pieza; folio local; prospecto sin pantalla.

## Lo mínimo indispensable
- **(a) Mostrador sin bordado:** nombre; si nuevo: WhatsApp + «no factura» + clave válida; ≥1 prenda con talla y cantidad; un pago que cubra el anticipo; Confirmar. (+ domicilio si envío; + fiscal si factura; recomendable: agente y fecha.)
- **(b) Con bordado:** (a) + posición, logo/texto (tamaño y técnica ya puestos), generar, digitalización si es arte del cliente (sin crédito), consentimiento, firma con evidencia, Confirmar. Después: nombre del logotipo (≤60) para el NT.
- **(c) Cotización:** nombre + ≥1 pieza.
