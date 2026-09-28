-- PEDIDOS LEVANTADOS EN MOSTRADOR · folios, pedidos, partidas, pagos, evidencia
-- de la firma y bitácora.
--
-- ── EDITADA EN SITIO EL 2026-09-28, SIN MIGRACIÓN NUEVA ─────────────────────
--
-- Esta migración NO se ha aplicado en ninguna base (todavía no hay acceso a
-- Supabase), así que se corrige aquí en vez de apilar una migración encima:
--   · pv_partidas lleva partida_ordinal + renglon_ordinal, y pv_guardar_pedido
--     busca los bordados por esa posición (antes: partida + SKU con LIMIT 1,
--     que a dos renglones con el mismo SKU en una partida les daba los
--     bordados del primero).
--   · `apartado > 0` se queda (regla 101, UscPedidosEdit.cs:1474-1479); lo
--     que cambió es que `bloqueosParaLevantar` (src/lib/cierre.ts) lo rechaza
--     antes como BLOQUEADO, así que el CHECK ya no se dispara como INTERNO.
-- Si algún día ya estuviera aplicada, estos cambios van en una migración nueva.
--
-- Lo escribe UNA sola pieza: `src/server/pedidos/repositorio.ts`
-- (PedidosEnSupabase / BitacoraEnSupabase), llamada por la función de servidor
-- `levantarPedido` (`src/server/pedidos/levantar.ts`). Nadie más.
--
-- ── POR QUÉ EL PREFIJO `pv_` ────────────────────────────────────────────────
--
-- Ya existe `public.pedidos`, del kiosko de PRUEBA 1 (migración 20260909…): un
-- JSON por pedido, con INSERT para `anon`. No es este modelo y no se reusa: sus
-- montos venían del navegador. Estas tablas son las de PRUEBA 2 y llevan `pv_`
-- para no chocar con ella ni heredar sus permisos.
--
-- ── QUIÉN PUEDE TOCARLAS: SOLO EL SERVIDOR ─────────────────────────────────
--
-- RLS encendida y CERO políticas en todas: `anon` y `authenticated` no leen ni
-- escriben nada. Solo `service_role` (que salta la RLS) entra, y solo desde la
-- función de servidor, que es la que valida el contrato y calcula los montos.
-- Los montos de estas tablas NUNCA vienen del cliente: los calcula
-- `server/pedidos/calcular.ts`.
--
-- ── LO QUE ES ATÓMICO ───────────────────────────────────────────────────────
--
--   pv_siguiente_folio(serie)  un UPSERT con RETURNING: dos tablets de la misma
--                              sucursal no reciben el mismo número. Un folio que
--                              se toma y no se usa (carrera de idempotencia)
--                              queda como hueco, igual que un folio cancelado.
--   pv_guardar_pedido(r, ev)   encabezado + partidas + pagos + evidencia +
--                              bitácora en UNA transacción (la de la función).
--                              La llave de idempotencia es UNIQUE: si otra
--                              petición ganó, devuelve el registro que quedó.

-- ═══════════════════════════════════════════════════════════════════════════
-- FOLIOS · una secuencia por serie
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.pv_folios (
  -- La serie real de la sucursal (`SUCURSALES[].serie`: "A-", "H-", "PB", …).
  serie TEXT NOT NULL PRIMARY KEY CHECK (length(serie) BETWEEN 1 AND 2),
  ultimo BIGINT NOT NULL DEFAULT 0 CHECK (ultimo >= 0),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.pv_siguiente_folio(p_serie TEXT)
RETURNS BIGINT
LANGUAGE sql
VOLATILE
SECURITY INVOKER
SET search_path = public
AS $$
  INSERT INTO public.pv_folios AS f (serie, ultimo, actualizado_en)
  VALUES (p_serie, 1, now())
  ON CONFLICT (serie) DO UPDATE
    SET ultimo = f.ultimo + 1, actualizado_en = now()
  RETURNING f.ultimo;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- PEDIDOS
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.pv_pedidos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  -- serie + 15 dígitos, 17 caracteres (`src/lib/folio.ts`, formato del ERP).
  folio TEXT NOT NULL UNIQUE CHECK (length(folio) <= 17),
  serie TEXT NOT NULL,
  sucursal TEXT NOT NULL,
  llave_idempotencia UUID NOT NULL UNIQUE,
  huella_solicitud TEXT NOT NULL CHECK (huella_solicitud ~ '^[0-9a-f]{64}$'),
  cliente_clave TEXT NOT NULL DEFAULT '',
  cliente_nombre TEXT NOT NULL,
  -- Fiscales: requisito SAT del alta y la facturación.
  rfc TEXT NOT NULL DEFAULT '',
  regimen_fiscal TEXT NOT NULL DEFAULT '',
  uso_cfdi TEXT NOT NULL DEFAULT '',
  agente TEXT NOT NULL DEFAULT '',
  lista TEXT NOT NULL,
  -- Montos CALCULADOS EN EL SERVIDOR, a centavos.
  subtotal NUMERIC(14, 2) NOT NULL CHECK (subtotal >= 0),
  tasa_iva NUMERIC(5, 4) NOT NULL CHECK (tasa_iva IN (0.16, 0.08)),
  iva NUMERIC(14, 2) NOT NULL CHECK (iva >= 0),
  total NUMERIC(14, 2) NOT NULL CHECK (total >= 0),
  total_firmado NUMERIC(14, 2) NOT NULL,
  anticipo_minimo NUMERIC(14, 2) NOT NULL,
  -- Regla 101 del ERP: el apartado es mayor que cero (UscPedidosEdit.cs:1474-1479)
  -- y no pasa del total (:1500-1504). El servidor lo rechaza antes como
  -- BLOQUEADO (cierre.ts); este CHECK es la última red, no el mensaje.
  apartado NUMERIC(14, 2) NOT NULL CHECK (apartado > 0 AND apartado <= total),
  metodo_pago TEXT NOT NULL CHECK (metodo_pago IN ('PUE', 'PPD')),
  entrega JSONB NOT NULL,
  opciones JSONB NOT NULL,
  observaciones TEXT NOT NULL DEFAULT '',
  avisos JSONB NOT NULL DEFAULT '[]'::jsonb,
  request_id TEXT,
  usuario_id UUID,
  levantado_en TIMESTAMPTZ NOT NULL,
  -- El registro completo, tal como lo armó el servidor: es lo que devuelve un
  -- reintento idempotente sin tener que reconstruirlo de las tablas hijas.
  registro JSONB NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pv_pedidos_sucursal_idx ON public.pv_pedidos (sucursal, levantado_en DESC);

CREATE TABLE IF NOT EXISTS public.pv_partidas (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  pedido_id UUID NOT NULL REFERENCES public.pv_pedidos (id) ON DELETE RESTRICT,
  partida_id TEXT NOT NULL,
  -- Posición (desde 1) de la partida en la solicitud y del renglón en ella.
  partida_ordinal INTEGER NOT NULL CHECK (partida_ordinal >= 1),
  renglon_ordinal INTEGER NOT NULL CHECK (renglon_ordinal >= 1),
  modelo TEXT NOT NULL,
  lista TEXT NOT NULL,
  sku TEXT NOT NULL,
  talla TEXT NOT NULL,
  cantidad INTEGER NOT NULL CHECK (cantidad BETWEEN 1 AND 99),
  -- De la Lista de Precios OFICIAL (lista × SKU × talla), buscado por el servidor.
  precio_unitario NUMERIC(14, 2) NOT NULL CHECK (precio_unitario >= 0),
  -- Bordados de ese renglón: parámetros, sin precio.
  bordados JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE UNIQUE INDEX IF NOT EXISTS pv_partidas_pedido_idx
  ON public.pv_partidas (pedido_id, partida_ordinal, renglon_ordinal);

CREATE TABLE IF NOT EXISTS public.pv_pagos (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  pedido_id UUID NOT NULL REFERENCES public.pv_pedidos (id) ON DELETE RESTRICT,
  -- Claves del ticket del ERP (`src/lib/pago.ts`).
  clave TEXT NOT NULL CHECK (clave IN ('EF', 'TA', 'TD', 'CH', 'CP', 'TR', 'CR')),
  importe NUMERIC(14, 2) NOT NULL CHECK (importe > 0),
  referencia TEXT NOT NULL DEFAULT '',
  autorizacion TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS pv_pagos_pedido_idx ON public.pv_pagos (pedido_id);

CREATE TABLE IF NOT EXISTS public.pv_evidencia_firma (
  pedido_id UUID NOT NULL PRIMARY KEY REFERENCES public.pv_pedidos (id) ON DELETE RESTRICT,
  sha256_trazo TEXT NOT NULL,
  sha256_posicion TEXT NOT NULL,
  sha256_params TEXT NOT NULL,
  sha256_preview TEXT NOT NULL,
  timestamp_cliente TIMESTAMPTZ NOT NULL,
  folio_provisional TEXT NOT NULL,
  consentimiento_version TEXT NOT NULL,
  consentimiento_aceptado_en TIMESTAMPTZ NOT NULL,
  consentimiento_sha256_texto TEXT NOT NULL,
  recibido_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ═══════════════════════════════════════════════════════════════════════════
-- BITÁCORA · append-only
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Sin datos personales: ni nombre, ni RFC, ni teléfono. Con el folio y el
-- request_id se encuentra lo demás. Nadie la edita ni la borra —tampoco
-- `service_role`—: los triggers de abajo lo impiden aunque se salte la RLS.

CREATE TABLE IF NOT EXISTS public.pv_bitacora (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (
    tipo IN ('pedido-levantado', 'reintento-idempotente', 'llave-reusada', 'rechazado-monto', 'rechazado-bloqueos')
  ),
  en TIMESTAMPTZ NOT NULL,
  request_id TEXT,
  llave_idempotencia UUID NOT NULL,
  sucursal TEXT NOT NULL,
  folio TEXT,
  detalle JSONB NOT NULL DEFAULT '{}'::jsonb,
  registrado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pv_bitacora_llave_idx ON public.pv_bitacora (llave_idempotencia);
CREATE INDEX IF NOT EXISTS pv_bitacora_folio_idx ON public.pv_bitacora (folio);

CREATE OR REPLACE FUNCTION public.pv_bitacora_solo_agrega()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'pv_bitacora es append-only: no se permite %', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS pv_bitacora_sin_update ON public.pv_bitacora;
CREATE TRIGGER pv_bitacora_sin_update
  BEFORE UPDATE OR DELETE ON public.pv_bitacora
  FOR EACH ROW EXECUTE FUNCTION public.pv_bitacora_solo_agrega();

DROP TRIGGER IF EXISTS pv_bitacora_sin_truncate ON public.pv_bitacora;
CREATE TRIGGER pv_bitacora_sin_truncate
  BEFORE TRUNCATE ON public.pv_bitacora
  FOR EACH STATEMENT EXECUTE FUNCTION public.pv_bitacora_solo_agrega();

-- ═══════════════════════════════════════════════════════════════════════════
-- GUARDAR · todo en una transacción
-- ═══════════════════════════════════════════════════════════════════════════
--
-- p_registro es `RegistroDePedido` (repositorio.ts) y p_evento la fila de
-- bitácora. Devuelve {guardado: true} o {guardado: false, existente: registro}
-- si la llave ya estaba (otra petición ganó la carrera).

CREATE OR REPLACE FUNCTION public.pv_guardar_pedido(p_registro JSONB, p_evento JSONB)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
  v_sol JSONB := p_registro -> 'solicitud';
  v_montos JSONB := p_registro -> 'calculado' -> 'montos';
  v_firma JSONB := v_sol -> 'firma';
  v_existente JSONB;
  v_renglon_sol JSONB;
  v_renglon JSONB;
BEGIN
  INSERT INTO public.pv_pedidos (
    folio, serie, sucursal, llave_idempotencia, huella_solicitud,
    cliente_clave, cliente_nombre, rfc, regimen_fiscal, uso_cfdi, agente, lista,
    subtotal, tasa_iva, iva, total, total_firmado, anticipo_minimo, apartado, metodo_pago,
    entrega, opciones, observaciones, avisos, request_id, usuario_id, levantado_en, registro
  ) VALUES (
    p_registro ->> 'folio',
    p_registro ->> 'serie',
    v_sol ->> 'sucursal',
    (p_registro ->> 'llaveIdempotencia')::uuid,
    p_registro ->> 'huellaSolicitud',
    v_sol -> 'cliente' ->> 'clave',
    v_sol -> 'cliente' ->> 'nombre',
    v_sol -> 'cliente' ->> 'rfc',
    v_sol -> 'cliente' ->> 'regimenFiscal',
    v_sol -> 'cliente' ->> 'usoCfdi',
    v_sol ->> 'agente',
    v_sol ->> 'lista',
    (v_montos ->> 'subtotal')::numeric,
    (v_montos ->> 'tasaIva')::numeric,
    (v_montos ->> 'iva')::numeric,
    (v_montos ->> 'total')::numeric,
    (v_sol ->> 'totalMostrado')::numeric,
    (v_montos ->> 'anticipoMinimo')::numeric,
    (v_montos ->> 'apartado')::numeric,
    v_montos ->> 'metodoPago',
    v_sol -> 'entrega',
    v_sol -> 'opciones',
    v_sol ->> 'observaciones',
    p_registro -> 'avisos',
    p_registro ->> 'requestId',
    NULLIF(p_registro ->> 'usuarioId', '')::uuid,
    (p_registro ->> 'levantadoEn')::timestamptz,
    p_registro
  )
  ON CONFLICT (llave_idempotencia) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    SELECT registro INTO v_existente
      FROM public.pv_pedidos
     WHERE llave_idempotencia = (p_registro ->> 'llaveIdempotencia')::uuid;
    RETURN jsonb_build_object('guardado', false, 'existente', v_existente);
  END IF;

  -- Renglones con el precio que puso el servidor; bordados de la solicitud,
  -- del renglón que está EN ESA POSICIÓN (partidaOrdinal/renglonOrdinal, que
  -- arma servicio.ts desde 1). Por partida + SKU dos renglones con el mismo
  -- SKU se llevaban los bordados del primero.
  FOR v_renglon IN SELECT * FROM jsonb_array_elements(p_registro -> 'calculado' -> 'renglones') LOOP
    v_renglon_sol := (v_sol -> 'partidas'
                    -> ((v_renglon ->> 'partidaOrdinal')::integer - 1)
                    -> 'renglones'
                    -> ((v_renglon ->> 'renglonOrdinal')::integer - 1));
    IF v_renglon_sol IS NULL
       OR v_sol -> 'partidas' -> ((v_renglon ->> 'partidaOrdinal')::integer - 1) ->> 'id'
          IS DISTINCT FROM v_renglon ->> 'partidaId'
       OR v_renglon_sol ->> 'sku' IS DISTINCT FROM v_renglon ->> 'sku' THEN
      RAISE EXCEPTION 'pv_guardar_pedido: el renglón %/% no corresponde a la solicitud',
        v_renglon ->> 'partidaOrdinal', v_renglon ->> 'renglonOrdinal';
    END IF;
    INSERT INTO public.pv_partidas (
      pedido_id, partida_id, partida_ordinal, renglon_ordinal,
      modelo, lista, sku, talla, cantidad, precio_unitario, bordados
    )
    VALUES (
      v_id,
      v_renglon ->> 'partidaId',
      (v_renglon ->> 'partidaOrdinal')::integer,
      (v_renglon ->> 'renglonOrdinal')::integer,
      v_renglon ->> 'modelo',
      v_renglon ->> 'lista',
      v_renglon ->> 'sku',
      v_renglon ->> 'talla',
      (v_renglon ->> 'cantidad')::integer,
      (v_renglon ->> 'precioUnitario')::numeric,
      COALESCE(v_renglon_sol -> 'bordados', '[]'::jsonb)
    );
  END LOOP;

  INSERT INTO public.pv_pagos (pedido_id, clave, importe, referencia, autorizacion)
  SELECT v_id, pg ->> 'clave', (pg ->> 'importe')::numeric, pg ->> 'referencia', pg ->> 'autorizacion'
    FROM jsonb_array_elements(p_registro -> 'calculado' -> 'pagos') AS pg;

  IF v_firma IS NOT NULL AND jsonb_typeof(v_firma) = 'object' THEN
    INSERT INTO public.pv_evidencia_firma (
      pedido_id, sha256_trazo, sha256_posicion, sha256_params, sha256_preview, timestamp_cliente,
      folio_provisional, consentimiento_version, consentimiento_aceptado_en, consentimiento_sha256_texto
    ) VALUES (
      v_id,
      v_firma ->> 'sha256Trazo',
      v_firma ->> 'sha256Posicion',
      v_firma ->> 'sha256Params',
      v_firma ->> 'sha256Preview',
      (v_firma ->> 'timestampCliente')::timestamptz,
      v_firma ->> 'folioProvisional',
      v_firma -> 'consentimiento' ->> 'version',
      (v_firma -> 'consentimiento' ->> 'aceptadoEn')::timestamptz,
      v_firma -> 'consentimiento' ->> 'sha256Texto'
    );
  END IF;

  INSERT INTO public.pv_bitacora (tipo, en, request_id, llave_idempotencia, sucursal, folio, detalle)
  VALUES (
    p_evento ->> 'tipo',
    (p_evento ->> 'en')::timestamptz,
    p_evento ->> 'request_id',
    (p_evento ->> 'llave_idempotencia')::uuid,
    p_evento ->> 'sucursal',
    p_evento ->> 'folio',
    COALESCE(p_evento -> 'detalle', '{}'::jsonb)
  );

  RETURN jsonb_build_object('guardado', true);
END;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- PERMISOS · solo service_role
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE public.pv_folios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pv_pedidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pv_partidas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pv_pagos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pv_evidencia_firma ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pv_bitacora ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.pv_folios, public.pv_pedidos, public.pv_partidas, public.pv_pagos,
  public.pv_evidencia_firma, public.pv_bitacora FROM anon, authenticated;
GRANT ALL ON public.pv_folios, public.pv_pedidos, public.pv_partidas, public.pv_pagos,
  public.pv_evidencia_firma TO service_role;
-- La bitácora: solo leer y agregar, ni siquiera service_role la cambia.
GRANT SELECT, INSERT ON public.pv_bitacora TO service_role;

REVOKE ALL ON FUNCTION public.pv_siguiente_folio(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pv_guardar_pedido(JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pv_siguiente_folio(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.pv_guardar_pedido(JSONB, JSONB) TO service_role;

COMMENT ON TABLE public.pv_pedidos IS
  'Pedidos levantados en mostrador (PRUEBA 2). Montos calculados en el servidor. Solo service_role.';
COMMENT ON TABLE public.pv_bitacora IS
  'Bitácora append-only de levantamiento de pedidos. Sin datos personales. UPDATE/DELETE/TRUNCATE bloqueados por trigger.';
