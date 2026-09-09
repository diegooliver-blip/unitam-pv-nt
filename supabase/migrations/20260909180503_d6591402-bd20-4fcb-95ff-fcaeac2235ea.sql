CREATE TABLE public.pedidos (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  folio TEXT NOT NULL UNIQUE,
  cliente_nombre TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  consentimiento BOOLEAN NOT NULL DEFAULT false,
  sucursal TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  bordado JSONB NOT NULL DEFAULT '{}'::jsonb,
  entrega JSONB NOT NULL DEFAULT '{}'::jsonb,
  firma_base64 TEXT,
  total NUMERIC(10,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT INSERT ON public.pedidos TO anon;
GRANT SELECT, INSERT ON public.pedidos TO authenticated;
GRANT ALL ON public.pedidos TO service_role;

ALTER TABLE public.pedidos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Kiosko puede registrar pedidos"
ON public.pedidos FOR INSERT TO anon, authenticated
WITH CHECK (consentimiento = true);