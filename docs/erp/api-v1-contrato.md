# API v1 del ERP — contrato común (2026-10-07)

Orden de Diego (2026-10-07): todo dato del ERP sale del SQL en vivo por APIs con API keys.
Decisiones de Diego: **túnel seguro** (tablet → función de servidor en Vercel, que guarda la key →
Cloudflare Tunnel saliente → bridge en una PC de UNITAM → SQL), **login obligatorio** de las
colaboradoras, y **SELECT parametrizados desde el bridge, sin crear SPs** ni escribir en la base.

## Capas

```
navegador ──(sesión de colaboradora)──▶ src/server/erp/*.ts (createServerFn + contextoDePlataforma)
          ──(Authorization: Bearer unt_…, ERP_API_URL/ERP_API_KEY sólo en servidor)──▶
          Cloudflare Tunnel ──▶ bridge/servidor.ts  /api/v1/*  ──▶ SQL (solo lectura)
```
`/erp/*` se queda como alias autenticado durante la migración. Ninguna key llega al navegador.

## Interfaces fijas (todos programan contra esto)

```ts
// bridge/llaves.ts
export type Scope =
  | "salud:leer" | "clientes:buscar" | "clientes:leer" | "clientes:historial" | "listas:leer"
  | "precios:leer" | "catalogo:leer" | "existencias:leer" | "posiciones:leer"
  | "logotipos:leer" | "sucursales:leer" | "hilos:leer" | "flete:autorizar";
export type RegistroDeLlave = {
  id: string; nombre: string; scopes: Scope[]; sucursales: string[]; // [] = todas
  creada: string; expira: string; revocada: boolean; rpm: number;
};
export function verificarLlave(cabecera: string | undefined): RegistroDeLlave | null;

// bridge/rutas.ts  (cada módulo de consultas exporta su arreglo; el router los monta)
export type Peticion = { params: Record<string, string>; query: URLSearchParams; llave: RegistroDeLlave; sucursal: string };
export type Ruta = { plantilla: string; scope: Scope; ttlMs: number; manejar(ctx: Peticion): Promise<unknown> };
```
- La sucursal sale de la llave (`sucursales[0]` o `?sucursal=` sólo si la llave la incluye); nunca se confía en la URL.
- Respuesta: envoltura existente `{ datos, origen: "vivo" | "snapshot" | "simulado", al }`; páginas: `{ datos: T[], total, mas }`.
- Errores: `{ error: { codigo, mensaje, ref } }`; 400 validación, 401 sin/mala/vencida (mismo cuerpo), 403 scope o sucursal, 429 con `Retry-After`, 503 ERP caído.
- Validación Zod a la entrada y a la salida. Esquemas en `src/lib/erp/api-v1/*.ts`.
- Consultas: SELECT parametrizados (`request.input`), `TOP` siempre, timeout por consulta, sin `EXEC` dinámico ni concatenación. Clientes nunca a snapshot. Bitácora sin datos personales (id de llave, plantilla de ruta, status, filas, ms).

## Recursos y dueños

| Ruta `/api/v1` | Scope | Fuente | Módulo |
|---|---|---|---|
| `GET /salud` | salud:leer | `SELECT @@VERSION` | router |
| `GET /clientes?q=` (≥3 car., máx 20, `mas`) | clientes:buscar | SELECT TOP 21 RM00101 ⨝ pvcatclientes, prefijo/clave exacta primero, «contiene» como respaldo | `bridge/consultas-clientes.ts` |
| `GET /clientes/:clave` | clientes:leer | `spu_pvuClientes_Sel` + ListaPrecio + SALSTERR; RFC enmascarado | idem |
| `GET /clientes/:clave/listas` | listas:leer | `spu_ListaPrecio_Lkp(@suc)` ∩ prioridad (`CUSTPRIORITY` + `fncClasifCli`) ∩ candados de `spu_Pedidos_Ins_Upd` :179/:366/:432/:439 → `{habilitadas[], preferida, motivos{lista: porqué}}` | idem |
| `GET /listas` | listas:leer | IV40800 ordenado por `pvOrdenLista` | idem |
| `GET /precios?modelo=<10|13>&lista=` | precios:leer | IV00108 ⨝ IV00101, MXP, UOMPRICE>0, por talla y color | idem |
| `GET /catalogo/familias` | catalogo:leer | `spu_FamiliasDisponibles_Grd` | `bridge/consultas-catalogo.ts` |
| `GET /catalogo/modelos?clase=` | catalogo:leer | consulta de `spu_Productos_Pedidos_Grd` + nº de tallas vigentes | idem |
| `GET /catalogo/modelos/:sku13` | catalogo:leer | tallas, precio × lista, existencia (tienda/almacén/tránsito) de la sucursal de la llave | idem |
| `GET /existencias/:sku13` | existencias:leer | equivalente SELECT de `Spu_ExistenciaxSuc` (todas las sucursales) | idem |
| `GET /sucursales` | sucursales:leer | `spu_pvCatSucursal_Lkp` sin `PassOrig` | idem |
| `GET /hilos` | hilos:leer | `pvcatcolor` activos (clave, nombre, RGB) | idem |
| posiciones, logotipos, historial, flete | (existentes) | SP actuales de la lista blanca | router (alias) |
