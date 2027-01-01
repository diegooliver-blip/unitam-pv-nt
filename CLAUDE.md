# CLAUDE.md — UNITAM PV-NT

Contexto operativo para agentes que trabajen en este repo. Léelo antes de tocar código.

## Qué es este proyecto

Plataforma web que **sustituye** al ERP/POS de escritorio de UNITAM (Uniformes de Tampico)
para el levantamiento de pedidos en sucursal. Usuario final: trabajadoras de mostrador
(no perfiles técnicos), en tablet, con alto volumen diario.

Es la **PRUEBA 2** del proyecto. La PRUEBA 1 (`../UNITAM PV-NT PRUEBA 1`) fue el kiosko
orientado al cliente final; de ahí se heredan datos reales, tokens de marca y reglas de
negocio ya verificadas en producción, pero **no su código**.

## Fuentes de verdad — en este orden

1. **`datos-reales/MASTER-DATOS-REALES.md`** — todo dato, catálogo, precio y cifra real.
   Si necesitas un número, sale de aquí. No lo estimes ni lo re-investigues.
2. **`conocimiento/`** — **las reglas del ERP leídas de su código fuente**, no de
   entrevistas: SVN `UnitamCode`, cada regla con su `Archivo.cs:línea`. 142 reglas
   confirmadas tras una pasada adversarial que refutó 27 de 169.
   `negocio/reglas-del-erp.md` es el índice; `negocio/contrato-logotipo-nt.md` es lo que el
   NT exige para dar de alta un logotipo; `logotipo/07-formato-del-arte.md` es el formato
   real del arte, medido sobre 210 archivos de producción.
   **Si una regla del ERP no está aquí, no la supongas: búscala aquí primero.**
   Esta carpeta estuvo sin declarar hasta el 2026-09-22, y por eso el contrato de formato
   del NT se buscó a ciegas más de una vez.
3. **`docs/PROMPT MAESTRO.md`** — funcionalidad exacta a replicar del ERP actual (campos,
   botones, columnas, validaciones, pantalla por pantalla).
4. **`docs/ESTRUCTURA INCIAL PV-NT.md`** — captura literal de las pantallas del ERP actual.
5. **`docs/AUDITORIA GENERAL.md`** — auditoría de PRUEBA 1: los 6 taps intocables, los
   bloqueadores heredados, los tokens de marca reales.
6. **`docs/PROMPT ARRANQUE.md`** — prompt v27 del rediseño en 4 pasos (aplica a PRUEBA 1;
   sus reglas de eficiencia y sus intocables siguen vigentes aquí).
7. **`docs/referencia-prueba1/`** — decisiones de producto, arquitectura, fuentes de datos
   externas y lecciones aprendidas de PRUEBA 1.
8. **`docs/referencias-claude.md`** — biblioteca de skills, agentes y MCP
   clonada en `~/Documents/referencias-claude`. Antes de escribir un agente
   nuevo, mina esos repos en vez de inventar el prompt desde cero.
9. **`graphify-out/`** — MASTER GRAFO del proyecto. Ante una pregunta sobre el código o el
   contenido, consúltalo primero (`graphify query "<pregunta>"`) antes de leer archivos.
   Ojo: el grafo indexa `src/`, `evals/`, `docs/` y `datos-reales/`; **`conocimiento/` hay
   que leerla directo.**

**«Arma la carpeta» (INSTALADORES Vn para IIS):** seguir `docs/ARMAR-CARPETA-IIS.md` de principio a fin; ahí
está también lo que tiene que correr Sistemas. Sólo se arma cuando Diego lo pide.

## Reglas duras

- **Lo que Diego definió está bloqueado.** `docs/DEFINIDO-POR-DIEGO.md` es la lista. Nada de
  ahí se cambia, compacta, "mejora" ni revierte sin que Diego lo pida explícitamente; una
  mejora se propone en el reporte, no se aplica. Cuando Diego pide un cambio, se agrega a
  esa lista en el mismo commit.

- **Cero rastro de plataformas de terceros de generación de código.** Ni en código, ni en
  dependencias, ni en metadatos, ni en documentación, ni en el historial de git.
- **No se inventan datos.** Si un dato no está en `datos-reales/`, es un hueco declarado
  (§8 de MASTER-DATOS-REALES.md): se marca como pendiente, no se rellena a ojo.
- **Placeholder honesto.** Un dato incompleto siempre se marca en UI y en código, nunca en
  silencio. Los nombres vivos son `cotizable` + `motivoSinPrecio` (`catalogo-oficial.ts`):
  una prenda sin precio en ninguna lista dice por qué y `Paso2Prendas.tsx` la marca en
  pantalla. Desde el 2026-10-15 se cobra con el precio por talla de IV00108 aunque no esté
  en la Lista OFICIAL, así que de las 593 prendas reales hoy **0 quedan sin precio** (antes
  68, todas con precio en IV00108); la regla sigue viva para la que llegue sin ninguno. Los 191 modelos sin foto (de 608, tras la tanda «4 lados» del 2026-12-23; eran 209) dejan el campo
  **vacío**, nunca una imagen de relleno. Del 2026-10-13 al 2026-11-06 no se ofrecían; desde el
  2026-11-06 **vuelven al catálogo** con «Foto pendiente» (`ESCONDER_SIN_FOTO = false`, `seOfrece` en
  `catalogo-oficial.ts`; DEFINIDO 2026-11-06). Con foto siguen primero. Lo inventado va con `<MarcaDemo>` (cargo express,
  recorte de manga) y todo dato de negocio está censado en `procedencia.ts`.
  `reglas-placeholder-honesto.ts` fija el invariante.
  *Ojo con los nombres viejos:* `fotoEsGenerica` (17) y `esPrecioEstimado` (20) son de
  `datos-reales/seeds/`, el catálogo curado de PRUEBA 1 con SKUs tipo `BC-001`. **PRUEBA 2
  no usa esos seeds** y ningún archivo de `src/` los importa. La regla sigue viva; esos dos
  nombres, no.
- **Los 6 taps intocables** del flujo con bordado no se fusionan, preseleccionan ni vuelven
  implícitos: consentimiento → activar bordado → elegir logo/texto → generar → firmar →
  confirmar. Es la cadena de evidencia legal, no deuda de interacción.
  **Desde el 2026-11-14 «generar» es OPCIONAL** (Diego: «quita la restricción de que el
  cliente a huevo tiene que ver el bordado generado, NO ES DE AHUEVO ESO»): sigue disponible y
  `generado` nunca nace true, pero un bordado sin generar ya no detiene la firma ni el pedido.
  Los demás taps siguen intocables.
- **IVA: el del ERP por sucursal desde el 2026-12-07** (orden de Diego, al volverse reales los
  pedidos): 8 % en las 11 fronterizas y 16 % en las demás (`tasaIvaDeSucursal`,
  `src/lib/erp/sucursales-del-erp.ts`). Sustituye el «16 % fijo» del 2026-10-06.
- **La cuenta manda desde el 2026-12-07** (orden de Diego: «ya no hay NADA hardcodeado, ya todo va a
  ser REAL»): usuario, vendedor, sucursal de consulta y sucursal del pedido salen de quien inició
  sesión (`src/lib/erp/identidad.ts`). El bridge sólo escribe un pedido con la sesión firmada de esa
  persona y si el ERP le tiene asignada esa sucursal (`bridge/pedido-pv.ts`, `autorizar`). Sistemas
  instaló `Usp_InsPedidoPv` v4.9 el 2026-12-16 (idéntica a `docs/erp/Usp_InsPedidoPv.v4.9.sql`): desde
  el 17-dic los pedidos caen en su sucursal real. Lo que aún falta en el ERP vive en
  `docs/erp/PARA-SISTEMAS-2026-12-28.md`.
- **No hay precio único por partida.** El precio es lista × SKU × talla; las tallas extendidas
  cuestan más en 98 de 128 combinaciones.
- **Los montos nunca vienen del cliente.** El servidor los calcula.
- **Datos personales fuera del repo.** Sin `leads.json`, sin `pedidos.json`, sin el CSV del
  ERP. El RFC no se indexa en la búsqueda de logotipos.
- **No se inventan colores ni tipografías.** Todo sale de `packages/design-system/tokens.css`.
- **Cumplimiento SAT** (RFC, Régimen Fiscal, Uso de CFDI con catálogos oficiales vigentes) es
  requisito no negociable del alta de cliente y la facturación.

## Economía de tokens

- Trabajo incremental y secuencial: una pantalla/paso completo y verificado antes del
  siguiente. Nunca los cuatro pasos mezclados en las mismas ediciones.
- Ediciones puntuales; no reescribir un archivo completo por cambiar una sección.
- Reporte corto (≤15 líneas) al cierre de cada pieza: archivos tocados + qué cambió.
- Una sola ronda de verificación por pieza, con evidencia real (app corriendo), no loops de
  capturas repetidas.
- Antes de explorar el repo a mano, pregunta al grafo (`graphify-out/`).

## Comandos

```sh
npm run dev       # dev server en :8080
npm run build     # build de producción
npm run lint      # eslint
npm run format    # prettier
```
