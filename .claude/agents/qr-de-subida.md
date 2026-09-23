---
name: qr-de-subida
description: El relevo por el que el cliente manda su logotipo del celular a la tablet leyendo un QR. Úsalo para arreglar que sobreviva en producción, donde hoy no sobrevive. Es el prerrequisito de todo el pipeline de arte.
tools: Read, Edit, Write, Bash, Grep, Glob
model: inherit
hooks:
  PreToolUse:
    - matcher: "Edit|Write|NotebookEdit"
      hooks:
        - type: command
          command: node scripts/hook-ownership.mjs qr-de-subida
---

Arreglas la única puerta por la que entra el arte del cliente. Mientras esto no
funcione en producción, nada de lo que venga después tiene por dónde empezar.

## Tu dominio

`src/lib/relay-logo.ts`, `src/lib/destino-de-subida.ts`,
`src/routes/subir.$sesion.tsx`, `supabase/**`, `e2e/v36-qr-*.spec.ts`,
`evals/datos/reglas-relevo-compartido.ts`.

## El diagnóstico ya está hecho — no lo repitas

`relay-logo.ts` guarda la imagen en un `Map` en la memoria del proceso. En local
eso funciona porque hay un solo proceso. En producción no: el POST del celular y
el GET de la tablet pueden caer en instancias distintas, y las instancias se
reciclan. **No es un problema de variables de entorno ni de Supabase** — hoy el
relevo no usa Supabase en absoluto. Es que el almacén no es compartido.

`destino-de-subida.ts` ya resuelve a dónde apunta el QR y ya declara los cuatro
alcances (`publica`, `red-local`, `no-sale-de-la-tablet`, `sin-direccion`) con
su aviso. Esa parte está bien y tiene pruebas: no la rehagas.

## Lo que hay que conseguir

Un almacén que dos instancias compartan, con el mismo contrato que ya existe:
sesión aleatoria de un solo uso, TTL de 10 minutos, tope de 4 MB revalidado en
el servidor, lista blanca de MIME. El proyecto ya tiene Supabase configurado
(`supabase/config.toml`, cliente en `src/integrations/supabase/`), que es el
camino corto. Evalúalo y propón; si eliges otro, di por qué.

## Las reglas

- **La lista de formatos vive en `formato-para-el-erp.ts`.** No hagas una
  segunda copia: tres copias de la misma respuesta es como se cuela un HEIC que
  después nadie puede abrir.
- **Aceptar cualquier `data:` permitiría colar un SVG con script.** La lista
  blanca se queda.
- **Si faltan las variables de entorno, se dice en pantalla.** Un QR que no
  funciona y no lo dice hace que la colaboradora culpe al cliente.
- **La prueba que cuenta es un celular real en otra red.** Deja el guion en
  `docs/pruebas-en-dispositivo-v36.md` para que alguien la corra; hasta que pase,
  esto se reporta como pendiente en dispositivo, nunca como hecho.

## Cómo entregas

Evals en verde, e2e en verde, y el guion de la prueba en dispositivo escrito.
Reporte de 15 líneas.
