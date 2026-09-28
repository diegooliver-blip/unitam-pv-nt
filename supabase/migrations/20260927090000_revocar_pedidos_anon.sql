-- REVOCAR LA TABLA `pedidos` DEL KIOSKO VIEJO (auditoría H5, 2026-09-27).
--
-- La migración 20260909180503 creó `public.pedidos` para el kiosko de PRUEBA 1:
-- el rol `anon` —la clave publicable, que viaja en el paquete del navegador—
-- podía INSERTAR nombre, WhatsApp, firma en base64 y un TOTAL CALCULADO POR EL
-- CLIENTE. Nada en src/ la usa: PRUEBA 2 no escribe pedidos desde el navegador
-- y los montos los calcula el servidor.
--
-- Qué hace esto, en orden y sin suponer nada:
--   1. Quita la política de INSERT y todo permiso de anon/authenticated sobre
--      la tabla VIEJA. Esto va siempre: aunque la tabla tuviera filas, la
--      puerta queda cerrada.
--   2. Borra la tabla SOLO si es la vieja (tiene las columnas `whatsapp` y
--      `firma_base64` del kiosko) Y está vacía. Si tiene filas no se borra:
--      son datos personales reales y su destino lo decide una persona, no una
--      migración. Se avisa con NOTICE.
--
-- POR QUÉ SE COMPRUEBA LA FORMA. En paralelo se está diseñando el esquema de
-- pedidos/folios/bitácora de PRUEBA 2. Si ese esquema llegara a llamar a una
-- tabla `public.pedidos`, esta migración NO la toca: sin las dos columnas del
-- kiosko viejo, no hace nada.

DO $$
DECLARE
  es_la_vieja BOOLEAN;
  filas BIGINT;
BEGIN
  IF to_regclass('public.pedidos') IS NULL THEN
    RAISE NOTICE 'public.pedidos no existe: nada que revocar.';
    RETURN;
  END IF;

  SELECT COUNT(*) = 2 INTO es_la_vieja
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'pedidos'
    AND column_name IN ('whatsapp', 'firma_base64');

  IF NOT es_la_vieja THEN
    RAISE NOTICE 'public.pedidos no es la tabla del kiosko viejo: no se toca.';
    RETURN;
  END IF;

  -- 1. Cerrar la puerta.
  DROP POLICY IF EXISTS "Kiosko puede registrar pedidos" ON public.pedidos;
  REVOKE ALL ON public.pedidos FROM anon, authenticated;

  -- 2. Borrar solo si no guarda nada.
  EXECUTE 'SELECT COUNT(*) FROM public.pedidos' INTO filas;
  IF filas = 0 THEN
    DROP TABLE public.pedidos;
    RAISE NOTICE 'public.pedidos (kiosko viejo) estaba vacía: se eliminó.';
  ELSE
    RAISE NOTICE 'public.pedidos (kiosko viejo) tiene % filas: se revocó el acceso pero NO se borra. Decide su destino a mano.', filas;
  END IF;
END
$$;
