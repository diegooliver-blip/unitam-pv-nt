-- ════════════════════════════════════════════════════════════════════════════
-- RELEVO DEL LOGOTIPO · una cola por sesión (fase F1)
-- ════════════════════════════════════════════════════════════════════════════
--
-- Hasta aquí la tabla guardaba UNA imagen por sesión (clave primaria `sesion`):
-- la segunda subida pisaba a la primera. Ahora cada imagen tiene su `id`, que
-- manda el celular, y la llave es `(sesion, id)`. Ver
-- `docs/AUDITORIA-VARIOS-LOGOTIPOS.md` §5 F1 y `src/lib/relay-logo.ts`.
--
-- COMPATIBLE HACIA ATRÁS: las filas que ya existan (y las de un celular con el
-- código anterior, que no manda `id`) quedan con `id = 'legacy'`, y se portan
-- como siempre: volver a subir reemplaza mientras la tablet no lo recoja.
--
-- SI ESTA MIGRACIÓN NO SE HA APLICADO, el código no se cae: el `select` de
-- `id` y el upsert por `(sesion,id)` fallan, `relay-logo.ts` lo anota en el
-- log (`[relevo] …`) y usa el siguiente almacén (Blob, o la memoria).
--
-- El formato del `id` lo decide `PATRON_ID_DE_IMAGEN` (`destino-de-subida.ts`)
-- antes de tocar la tabla; no se copia a un CHECK por la misma razón que el de
-- la sesión: dos copias de una regla terminan separándose.

ALTER TABLE public.relevo_logo
  ADD COLUMN IF NOT EXISTS id TEXT NOT NULL DEFAULT 'legacy';

-- El lote del celular (una misma selección de varias imágenes). Sólo agrupa.
ALTER TABLE public.relevo_logo
  ADD COLUMN IF NOT EXISTS lote TEXT NULL;

ALTER TABLE public.relevo_logo DROP CONSTRAINT IF EXISTS relevo_logo_pkey;
ALTER TABLE public.relevo_logo ADD CONSTRAINT relevo_logo_pkey PRIMARY KEY (sesion, id);

COMMENT ON TABLE public.relevo_logo IS
  'Relevo del arte que el cliente sube por QR desde su celular. Una fila por imagen, llave (sesion, id), hasta 8 por sesión. Efímero: diez minutos de vida, lo barre relay-logo.ts en cada publicación. Solo service_role.';
