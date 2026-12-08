-- =========================================================================
-- DIAGNÓSTICO Y ESTANDARIZACIÓN DE ZONA HORARIA EN PEDIDOS (TIMESTAMPTZ)
-- =========================================================================
-- 1) DIAGNÓSTICO (puedes ejecutar solo este SELECT primero en SQL Editor
--    para verificar en qué zona horaria está guardando Postgres):
--
-- SELECT
--   current_setting('TIMEZONE') AS db_timezone,
--   NOW() AS ahora_utc,
--   NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires' AS ahora_argentina,
--   id,
--   created_at AS created_at_crudo,
--   created_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Argentina/Buenos_Aires' AS created_at_argentina
-- FROM public.pedidos
-- ORDER BY id DESC
-- LIMIT 5;
--
-- =========================================================================
-- 2) MIGRACIÓN RECOMENDADA: Convertir columnas TIMESTAMP (sin zona horaria)
--    a TIMESTAMPTZ (timestamp with time zone) interpretando los valores
--    actuales como UTC (horario por defecto de los servidores de Supabase).
--
-- Beneficios:
--   - Guarda el instante real con zona horaria (+00), igual que bajas_stock
--     y devoluciones_fabrica.
--   - El Table Editor de Supabase muestra la hora en tu zona horaria local.
--   - Compatible 100% con formatDate() en la aplicación web.
-- =========================================================================

ALTER TABLE public.pedidos
  ALTER COLUMN created_at TYPE TIMESTAMPTZ
  USING created_at AT TIME ZONE 'UTC';

ALTER TABLE public.pedidos
  ALTER COLUMN created_at SET DEFAULT NOW();

-- Convertir también fecha_entrega / fecha_preparacion / fecha_solicitud si existen como TIMESTAMP sin zona horaria
DO $$
DECLARE
  col TEXT;
  col_type TEXT;
BEGIN
  FOREACH col IN ARRAY ARRAY['fecha_solicitud', 'fecha_preparacion', 'fecha_entrega', 'fecha_recepcion'] LOOP
    SELECT data_type INTO col_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'pedidos'
      AND column_name = col;

    IF col_type = 'timestamp without time zone' THEN
      EXECUTE format(
        'ALTER TABLE public.pedidos ALTER COLUMN %I TYPE TIMESTAMPTZ USING %I AT TIME ZONE ''UTC''',
        col, col
      );
    END IF;
  END LOOP;
END $$;

