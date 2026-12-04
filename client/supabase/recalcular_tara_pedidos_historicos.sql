-- =========================================================================
-- DIAGNÓSTICO Y CORRECCIÓN RETROACTIVA DE TARA EN PEDIDOS RECEPCIONADOS
-- Archivo: supabase/recalcular_tara_pedidos_historicos.sql
-- =========================================================================
-- INSTRUCCIONES IMPORTANTES:
--   Ejecutá este archivo POR PASOS en el SQL Editor de Supabase (NO todo junto).
--   1. Primero ejecutá SOLO el PASO 1 (consulta de lectura) para revisar
--      exactamente qué pedidos y cuántos kilos de tara están afectados.
--   2. Luego decidí:
--      - Si ya hiciste ajustes semanales / inventarios físicos después de
--        esos pedidos, ejecutá SOLO el PASO 2 (corrige el historial de
--        pedidos y reportes SIN tocar el stock actual).
--      - Si querés ajustar también el stock actual de los pedidos recibidos
--        DESPUÉS de tu último inventario físico, ajustá la fecha en el
--        PASO 3 y ejecutalo una sola vez.
-- =========================================================================


-- =========================================================================
-- PASO 1: DIAGNÓSTICO PREVIO (SOLO LECTURA — NO MODIFICA NINGÚN DATO)
-- Seleccioná desde aquí hasta el final del PASO 1 y hacé clic en "Run".
-- =========================================================================
WITH pedidos_sin_tara AS (
  SELECT
    p.id AS pedido_id,
    p.created_at AS fecha_pedido,
    p.sucursal_destino_id,
    s.nombre AS sucursal_destino,
    p.es_evento,
    pd.id AS detalle_id,
    pd.producto_id,
    pr.nombre AS producto_nombre,
    pr.tipo,
    GREATEST(1, ROUND(COALESCE(NULLIF(pd.cantidad_preparada, 0), NULLIF(pd.cantidad_solicitada, 0), 1)))::INT AS envases_estimados,
    CASE pr.tipo
      WHEN 'vasqueta_5_6k' THEN 0.630
      WHEN 'balde_4k' THEN 0.190
      WHEN 'balde_8k' THEN 0.270
      ELSE 0.0
    END AS tara_unitaria,
    pd.cantidad_recibida AS kg_registrados
  FROM public.pedidos p
  JOIN public.pedido_detalles pd ON pd.pedido_id = p.id
  JOIN public.productos pr ON pr.id = pd.producto_id
  LEFT JOIN public.sucursales s ON s.id = p.sucursal_destino_id
  WHERE p.estado IN ('entregado', 'con_discrepancia')
    AND pr.categoria = 'helados'
    AND pr.tipo IN ('vasqueta_5_6k', 'balde_4k', 'balde_8k')
    AND pd.cantidad_recibida > 0
    -- Excluir pedidos que ya fueron recepcionados o corregidos con tara
    AND COALESCE(pd.diferencias, '') NOT ILIKE '%tara corregida%'
    AND NOT EXISTS (
      SELECT 1
      FROM public.historial_movimientos hm
      WHERE hm.producto_id = pd.producto_id
        AND hm.sucursal_id = p.sucursal_destino_id
        AND hm.tipo_movimiento = 'recepcion'
        AND hm.detalle ILIKE ('%Pedido #' || p.id || '%')
        AND hm.detalle ILIKE '%tara%'
    )
)
SELECT
  pedido_id,
  fecha_pedido,
  sucursal_destino,
  producto_nombre,
  tipo,
  envases_estimados,
  kg_registrados AS kg_brutos_cargados,
  ROUND((envases_estimados * tara_unitaria)::NUMERIC, 3) AS tara_total_a_restar,
  ROUND(GREATEST(0, kg_registrados - (envases_estimados * tara_unitaria))::NUMERIC, 3) AS kg_netos_corregidos,
  CASE
    WHEN kg_registrados <= (envases_estimados * tara_unitaria) THEN 'REVISAR (peso <= tara, posible carga en unidades)'
    ELSE 'OK para corregir'
  END AS estado_revision
FROM pedidos_sin_tara
ORDER BY fecha_pedido DESC, pedido_id DESC;


-- =========================================================================
-- PASO 2: CORREGIR HISTORIAL (pedido_detalles + historial_movimientos)
-- ⚠️ NO modifica stock_sucursales. Seguro si ya hiciste inventario físico.
-- Para ejecutarlo: seleccioná el bloque DO $$ ... END $$; y hacé clic en "Run".
-- =========================================================================
/*
DO $$
DECLARE
  v_rec RECORD;
  v_tara_total NUMERIC;
  v_neto NUMERIC;
  v_corregidos INT := 0;
BEGIN
  FOR v_rec IN
    SELECT
      p.id AS pedido_id,
      p.sucursal_destino_id,
      p.es_evento,
      pd.id AS detalle_id,
      pd.producto_id,
      pr.tipo,
      GREATEST(1, ROUND(COALESCE(NULLIF(pd.cantidad_preparada, 0), NULLIF(pd.cantidad_solicitada, 0), 1)))::INT AS envases_estimados,
      CASE pr.tipo
        WHEN 'vasqueta_5_6k' THEN 0.630
        WHEN 'balde_4k' THEN 0.190
        WHEN 'balde_8k' THEN 0.270
        ELSE 0.0
      END AS tara_unitaria,
      pd.cantidad_recibida AS kg_brutos
    FROM public.pedidos p
    JOIN public.pedido_detalles pd ON pd.pedido_id = p.id
    JOIN public.productos pr ON pr.id = pd.producto_id
    WHERE p.estado IN ('entregado', 'con_discrepancia')
      AND pr.categoria = 'helados'
      AND pr.tipo IN ('vasqueta_5_6k', 'balde_4k', 'balde_8k')
      AND pd.cantidad_recibida > 0
      AND COALESCE(pd.diferencias, '') NOT ILIKE '%tara corregida%'
      AND NOT EXISTS (
        SELECT 1
        FROM public.historial_movimientos hm
        WHERE hm.producto_id = pd.producto_id
          AND hm.sucursal_id = p.sucursal_destino_id
          AND hm.tipo_movimiento = 'recepcion'
          AND hm.detalle ILIKE ('%Pedido #' || p.id || '%')
          AND hm.detalle ILIKE '%tara%'
      )
  LOOP
    v_tara_total := ROUND((v_rec.envases_estimados * v_rec.tara_unitaria)::NUMERIC, 3);

    -- Solo corregir registros donde el peso registrado sea estrictamente mayor a la tara
    IF v_rec.kg_brutos > v_tara_total THEN
      v_neto := ROUND((v_rec.kg_brutos - v_tara_total)::NUMERIC, 3);

      -- 1) Actualizar cantidad_recibida en pedido_detalles y marcar como corregido
      UPDATE public.pedido_detalles
      SET
        cantidad_recibida = v_neto,
        diferencias = LEFT(
          TRIM(COALESCE(diferencias, '') || CASE WHEN COALESCE(diferencias, '') <> '' THEN ' | ' ELSE '' END
            || 'Tara corregida: -' || v_tara_total || ' kg (' || v_rec.envases_estimados || ' env.)'),
          300
        )
      WHERE id = v_rec.detalle_id;

      -- 2) Actualizar auditoría de recepción en sucursal
      UPDATE public.historial_movimientos
      SET
        cantidad = v_neto,
        detalle = detalle || ' (tara corregida: -' || v_tara_total || ' kg)'
      WHERE sucursal_id = v_rec.sucursal_destino_id
        AND producto_id = v_rec.producto_id
        AND tipo_movimiento = 'recepcion'
        AND detalle ILIKE ('%Pedido #' || v_rec.pedido_id || '%')
        AND detalle NOT ILIKE '%tara%';

      -- 3) Actualizar auditoría de envío en fábrica
      UPDATE public.historial_movimientos
      SET
        cantidad = -v_neto,
        detalle = detalle || ' (tara corregida: -' || v_tara_total || ' kg)'
      WHERE sucursal_id = 1
        AND producto_id = v_rec.producto_id
        AND tipo_movimiento = 'envio_sucursal'
        AND detalle ILIKE ('%Pedido #' || v_rec.pedido_id || '%')
        AND detalle NOT ILIKE '%tara%';

      v_corregidos := v_corregidos + 1;
    END IF;
  END LOOP;

  RAISE NOTICE 'Historial corregido en % renglones de pedidos.', v_corregidos;
END $$;
*/


-- =========================================================================
-- PASO 3 (OPCIONAL): AJUSTAR STOCK ACTUAL (stock_sucursales) SOLO DESDE UNA FECHA
-- ⚠️ USÁ ESTO ÚNICAMENTE PARA PEDIDOS RECIBIDOS *DESPUÉS* DE TU ÚLTIMO
--    INVENTARIO FÍSICO / AJUSTE SEMANAL (y ANTES de ejecutar el PASO 2,
--    o indicando la fecha exacta).
--    - Resta la tara que se sumó de más en cada sucursal.
--    - Devuelve a Fábrica (sucursal_id = 1) la tara que se le descontó de más.
-- =========================================================================
/*
DO $$
DECLARE
  -- CAMBIÁ ESTA FECHA por la fecha de tu último ajuste semanal / inventario físico:
  v_desde_fecha TIMESTAMPTZ := '2026-11-28 00:00:00-03';
  v_rec RECORD;
  v_tara_total NUMERIC;
  v_ajustados INT := 0;
BEGIN
  FOR v_rec IN
    SELECT
      p.id AS pedido_id,
      p.sucursal_destino_id,
      p.es_evento,
      pd.id AS detalle_id,
      pd.producto_id,
      GREATEST(1, ROUND(COALESCE(NULLIF(pd.cantidad_preparada, 0), NULLIF(pd.cantidad_solicitada, 0), 1)))::INT AS envases_estimados,
      CASE pr.tipo
        WHEN 'vasqueta_5_6k' THEN 0.630
        WHEN 'balde_4k' THEN 0.190
        WHEN 'balde_8k' THEN 0.270
        ELSE 0.0
      END AS tara_unitaria,
      pd.cantidad_recibida AS kg_brutos
    FROM public.pedidos p
    JOIN public.pedido_detalles pd ON pd.pedido_id = p.id
    JOIN public.productos pr ON pr.id = pd.producto_id
    WHERE p.estado IN ('entregado', 'con_discrepancia')
      AND p.created_at >= v_desde_fecha
      AND pr.categoria = 'helados'
      AND pr.tipo IN ('vasqueta_5_6k', 'balde_4k', 'balde_8k')
      AND pd.cantidad_recibida > 0
      AND COALESCE(pd.diferencias, '') NOT ILIKE '%tara corregida%'
      AND NOT EXISTS (
        SELECT 1
        FROM public.historial_movimientos hm
        WHERE hm.producto_id = pd.producto_id
          AND hm.sucursal_id = p.sucursal_destino_id
          AND hm.tipo_movimiento = 'recepcion'
          AND hm.detalle ILIKE ('%Pedido #' || p.id || '%')
          AND hm.detalle ILIKE '%tara%'
      )
  LOOP
    v_tara_total := ROUND((v_rec.envases_estimados * v_rec.tara_unitaria)::NUMERIC, 3);

    IF v_rec.kg_brutos > v_tara_total THEN
      -- Restar la tara excedente en la sucursal destino (nunca menor a 0)
      UPDATE public.stock_sucursales
      SET cantidad = ROUND(GREATEST(0, cantidad - v_tara_total)::NUMERIC, 3)
      WHERE sucursal_id = v_rec.sucursal_destino_id
        AND producto_id = v_rec.producto_id
        AND es_evento = COALESCE(v_rec.es_evento, FALSE);

      -- Devolver a Fábrica la tara que se había restado de más
      UPDATE public.stock_sucursales
      SET cantidad = ROUND((cantidad + v_tara_total)::NUMERIC, 3)
      WHERE sucursal_id = 1
        AND producto_id = v_rec.producto_id
        AND es_evento = COALESCE(v_rec.es_evento, FALSE);

      v_ajustados := v_ajustados + 1;
    END IF;
  END LOOP;

  RAISE NOTICE 'Stock ajustado retroactivamente para % renglones recibidos desde %.', v_ajustados, v_desde_fecha;
END $$;
*/
