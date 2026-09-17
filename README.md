# UNITAM PV-NT — Levantamiento de Pedidos en Sucursal

Plataforma web que sustituye al ERP/POS de escritorio (estilo Office 2013) que hoy usan las
trabajadoras de sucursal de **Uniformes de Tampico (UNITAM)** para levantar pedidos,
cotizaciones, dar de alta clientes y consultar inventario.

La misión no es reinventar el negocio: es trasladar el **100 % de la funcionalidad e
información** existentes a una interfaz moderna, rápida y usable en tablet de mostrador.

## Stack

| Capa        | Tecnología                                                       |
| ----------- | ---------------------------------------------------------------- |
| Frontend    | React 19 · TypeScript · TanStack Start + Router · Tailwind CSS 4 |
| UI          | shadcn/ui sobre Radix · lucide-react · sonner                    |
| Datos       | Supabase (Postgres + RLS)                                        |
| Build       | Vite 8 · Nitro                                                   |
| Formularios | react-hook-form + zod                                            |

## Estructura

```
src/
  components/        Paso1Cliente · Paso2Productos · Paso3Bordado · Paso4Confirmar · Pasos · FirmaCliente
  components/ui/     shadcn/ui
  integrations/supabase/   cliente browser + SSR, middleware de auth
  lib/               catalogo · pedido-store (estado único del pedido) · reporte-errores
  routes/            __root.tsx · index.tsx (una sola ruta, 4 pasos internos)
  server.ts          wrapper de errores de SSR
  start.ts           middlewares de request y de server functions
datos-reales/        fuente de verdad de datos (ver MASTER-DATOS-REALES.md)
docs/                prompts maestros, auditoría y referencia de PRUEBA 1
packages/design-system/  tokens de marca reales de UNITAM
supabase/            migraciones
graphify-out/        grafo de conocimiento del proyecto (MASTER GRAFO)
```

## Arrancar en local

```sh
npm install
cp .env.example .env   # y llenar las llaves de Supabase
npm run dev            # http://localhost:8080
```

Otros scripts: `npm run build`, `npm run preview`, `npm run lint`, `npm run format`.

## Datos reales

Todo número, catálogo, precio y regla de negocio del proyecto sale de
[`datos-reales/MASTER-DATOS-REALES.md`](datos-reales/MASTER-DATOS-REALES.md) — derivado de los
archivos reales del ERP, los Excel de logotipos y posiciones, y el catálogo comercial 2026.
Nada se estima: 102 sucursales, 27 estatus, 4 listas de precios, 442 SKUs con precio,
9 548 reglas de posición de bordado y 26 859 logotipos, todos medidos.

## Diseño

Los tokens de marca (`packages/design-system/tokens.css`) se extrajeron **en vivo** de
unitam.com: navy `#081d3e`, azure `#1979c3`, Montserrat de cuerpo, Playfair Display de
display. No se inventan paletas ni tipografías nuevas.

## Privacidad

Datos personales (leads, pedidos con firma, RFC de clientes) **no viven en este repo**.
`.env` está fuera de git. El RFC nunca se indexa en la búsqueda de logotipos.
