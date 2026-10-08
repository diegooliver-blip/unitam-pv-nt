# Pedido al NT por `Usp_InsPedidoPv` — contrato (2026-10-08)

Orden de Diego (2026-10-08): la plataforma manda TODO el pedido —logotipos nuevos, encabezado, partidas, bordados,
textos y entrega— en UN solo JSON al SP `Usp_InsPedidoPv` (creado por Sistemas el 2026-10-06 para la plataforma;
escribe «CAPTURADO: PVIA»). Deja de armarse para `spu_Pedidos_Ins_Upd` (mostrador). La definición viva del SP está en
`C:\Users\SISTEM~1\AppData\Local\Temp\claude\C--Users-SISTEMAS-11-Documents-UNITAM-PRUEBA-2-PV-NT\f14cb32e-23fc-4eb7-b737-b06c2c2b7f97\scratchpad\Usp_InsPedidoPv.sql`
(LÉELA: los nombres de las llaves JSON y sus tipos `WITH (...)` mandan).

## Decisiones (Diego, 2026-10-08)
- Sucursal: **PRUEBAS** en todo (general, pvpedidos, pvpedmod, pvPedKitLog, pvpednombre, pvpedobserv y las 4 tablas
  del logotipo — el SP usa una sola sucursal para logotipo/status/autorización/observ).
- `agente` = `qgenera` = **JBARRIOS** (`AGENTE_FIJO` / `USUARIO_DEL_ERP` en `src/lib/erp/hardcodes.ts`).
- `pvpedidos.facturado` = **null** (lo llena el ERP al facturar).
- `pvpedobserv.Sucursal` = **PRUEBAS** fijo. `DNumExterior` sí viaja.
- IVA 16 % fijo. `subtotal`, `total`, `monto_apartado` a 2 decimales; `iva` a **4 decimales**.
- Nunca se escribe en el ERP desde estas tareas: sólo se ARMA el JSON y se muestra en el plan / panel.

## Arquitectura (archivos y dueños)
```
src/lib/erp/pedido-pv/
  tipos.ts            ← contrato TS + Zod del JSON completo (orquestador/integrador)
  logotipos.ts        ← general + pvcatlogotipos[] (+ pvlogoautorizacion[], pvcatlogohil[])     (agente L)
  encabezado.ts       ← pvpedidos (+ validaciones cruzadas de montos)                             (agente E)
  partidas.ts         ← pvpedmod[] + pvPedKitLog[] (+ pvpeddigit si aplica)                       (agente P)
  textos-entrega.ts   ← pvpednombre[] + pvpedobserv                                                 (agente T)
  armar.ts            ← compone las secciones en el JSON final y junta los pendientes              (integrador)
```
Cada sección exporta UNA función pura:
```ts
export function seccionX(entrada: EntradaPedidoPv): { datos: <forma de su llave JSON>; pendientes: Pendiente[] };
export type Pendiente = { campo: string; motivo: string };   // en tipos.ts
```
`EntradaPedidoPv` = la MISMA entrada que hoy recibe `armarPedidoNT` en `src/lib/erp/pedido-nt/armar.ts` (pedido,
montos que calcula el servidor, cliente, entrega, altas de logotipo de `src/lib/alta-nt/**`). Reusa sus helpers
(`skuDelNt`, `listaDelErp`, `claveLgDelBordado`, `nombresDelPedido`, `deDomicilio`, `cmDelErp`…) importándolos;
no los dupliques. Si un helper necesita cambio, cámbialo en su archivo original de forma compatible.
Un dato que falta NUNCA se inventa: va `null` + `Pendiente` con motivo (placeholder honesto). El JSON con pendientes
no se envía.
