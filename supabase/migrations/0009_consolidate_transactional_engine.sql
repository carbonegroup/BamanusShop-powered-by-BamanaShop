-- ============================================================================
-- 0009 — Consolidation du moteur transactionnel (issue #46)
--
-- Objectifs :
--   * Réservation atomique du stock dans place_order (concurrence sûre).
--   * Idempotence renforcée des webhooks (verrouillage FOR UPDATE).
--   * Mise à jour de orders.payment_status lors de la confirmation de paiement.
--   * Suppression de l'écriture financière redondante pour le COD.
--   * dispatch_delivery : frais COD basés sur le mode de paiement réel.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. place_order : réservation atomique du stock
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION place_order(
  p_store_id UUID,
  p_delivery_address_id UUID,
  p_payment_method payment_method,
  p_items JSONB,
  p_idempotency_key TEXT DEFAULT NULL
)
RETURNS TABLE (
  o_order_id UUID,
  o_payment_id UUID,
  o_receipt_code VARCHAR(20),
  o_payment_status payment_status,
  o_total_gnf BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_store stores%ROWTYPE;
  v_partner delivery_partners%ROWTYPE;
  v_address addresses%ROWTYPE;
  v_order_id UUID := gen_random_uuid();
  v_payment_id UUID;
  v_receipt_code VARCHAR(20);
  v_payment_status payment_status;
  v_subtotal BIGINT := 0;
  v_delivery BIGINT := 0;
  v_payment_fee BIGINT := 0;
  v_total BIGINT := 0;
  v_rate_bps INT;
  v_commission BIGINT := 0;
  v_courier_cost BIGINT := 0;
  v_category_id UUID;
  v_item_count INT := 0;
  v_distinct_count INT := 0;
  v_matched_count INT := 0;
  v_existing_payment_id UUID;
  v_existing_order_id UUID;
  v_existing_receipt_code VARCHAR(20);
  v_existing_status payment_status;
  v_existing_total BIGINT;
  v_snapshot JSONB;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentification requise'
      USING ERRCODE = '42501';
  END IF;

  IF p_items IS NULL
     OR jsonb_typeof(p_items) <> 'array'
     OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Le panier est vide'
      USING ERRCODE = '22023';
  END IF;

  IF jsonb_array_length(p_items) > 50 THEN
    RAISE EXCEPTION 'Le panier dépasse la limite de 50 lignes'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_items) AS item
    WHERE item->>'product_id' IS NULL
       OR (item->>'quantity') IS NULL
       OR (item->>'quantity') !~ '^[0-9]{1,2}$'
       OR (item->>'quantity')::int < 1
       OR (item->>'quantity')::int > 99
  ) THEN
    RAISE EXCEPTION 'Ligne de panier invalide'
      USING ERRCODE = '22023';
  END IF;

  SELECT count(*), count(DISTINCT item->>'product_id')
  INTO v_item_count, v_distinct_count
  FROM jsonb_array_elements(p_items) AS item;

  IF v_item_count <> v_distinct_count THEN
    RAISE EXCEPTION 'Produits dupliqués dans le panier'
      USING ERRCODE = '22023';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    IF length(p_idempotency_key) < 8 OR length(p_idempotency_key) > 80 THEN
      RAISE EXCEPTION 'Clé d''idempotence invalide'
        USING ERRCODE = '22023';
    END IF;

    PERFORM pg_advisory_xact_lock(
      hashtext(v_user::text || ':' || p_idempotency_key)
    );

    SELECT p.id, p.order_id, p.receipt_code, p.status, p.amount_gnf
    INTO v_existing_payment_id, v_existing_order_id, v_existing_receipt_code,
         v_existing_status, v_existing_total
    FROM payments p
    JOIN orders o ON o.id = p.order_id
    WHERE p.idempotency_key = p_idempotency_key
      AND o.customer_id = v_user
    LIMIT 1;

    IF v_existing_payment_id IS NOT NULL THEN
      o_order_id := v_existing_order_id;
      o_payment_id := v_existing_payment_id;
      o_receipt_code := v_existing_receipt_code;
      o_payment_status := v_existing_status;
      o_total_gnf := v_existing_total;
      RETURN NEXT;
      RETURN;
    END IF;
  END IF;

  SELECT * INTO v_store FROM stores WHERE id = p_store_id;
  IF NOT FOUND OR v_store.status <> 'active' THEN
    RAISE EXCEPTION 'Boutique introuvable ou inactive'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_address
  FROM addresses
  WHERE id = p_delivery_address_id
    AND user_id = v_user;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Adresse de livraison introuvable'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_partner
  FROM delivery_partners
  WHERE is_active = TRUE
  ORDER BY base_fee_gnf ASC, id ASC
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Aucun partenaire de livraison actif'
      USING ERRCODE = '22023';
  END IF;

  SELECT count(*)
  INTO v_matched_count
  FROM jsonb_array_elements(p_items) AS item
  JOIN products pr ON pr.id = (item->>'product_id')::uuid
  WHERE pr.store_id = p_store_id
    AND pr.status = 'active';

  IF v_matched_count <> jsonb_array_length(p_items) THEN
    RAISE EXCEPTION 'Produit introuvable, inactif ou hors boutique'
      USING ERRCODE = '22023';
  END IF;

  -- Verrouillage atomique des lignes produits pour éviter les ventes concurrentes.
  PERFORM 1
  FROM products p
  WHERE p.id IN (
    SELECT (item->>'product_id')::uuid
    FROM jsonb_array_elements(p_items) AS item
  )
  FOR UPDATE;

  -- Vérification du stock disponible pour chaque produit demandé.
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_items) AS item
    WHERE COALESCE((
      SELECT SUM(im.quantity_delta)
      FROM inventory_movements im
      WHERE im.product_id = (item->>'product_id')::uuid
    ), 0) < (item->>'quantity')::int
  ) THEN
    RAISE EXCEPTION 'Stock insuffisant pour un ou plusieurs produits'
      USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(SUM(pr.price_gnf * (item->>'quantity')::int), 0)
  INTO v_subtotal
  FROM jsonb_array_elements(p_items) AS item
  JOIN products pr ON pr.id = (item->>'product_id')::uuid
  WHERE pr.store_id = p_store_id
    AND pr.status = 'active';

  IF v_subtotal <= 0 THEN
    RAISE EXCEPTION 'Montant de commande invalide'
      USING ERRCODE = '22023';
  END IF;

  SELECT pr.category_id
  INTO v_category_id
  FROM products pr
  WHERE pr.id = (p_items->0->>'product_id')::uuid;

  v_delivery := v_partner.base_fee_gnf;
  IF p_payment_method = 'cod' THEN
    v_delivery := v_delivery + v_partner.cod_handling_fee_gnf;
  END IF;

  IF p_payment_method = 'orange_money' THEN
    v_payment_fee := LEAST(
      ROUND(((v_subtotal + v_delivery)::numeric * 15) / 1000),
      5000
    );
  END IF;

  v_total := v_subtotal + v_delivery + v_payment_fee;

  SELECT rate_bps INTO v_rate_bps
  FROM commission_rules
  WHERE is_active
    AND scope = 'store'
    AND scope_id = p_store_id
    AND effective_from <= NOW()
    AND (effective_to IS NULL OR effective_to >= NOW())
  ORDER BY effective_from DESC
  LIMIT 1;

  IF v_rate_bps IS NULL THEN
    SELECT rate_bps INTO v_rate_bps
    FROM commission_rules
    WHERE is_active
      AND scope = 'category'
      AND scope_id = v_category_id
      AND effective_from <= NOW()
      AND (effective_to IS NULL OR effective_to >= NOW())
    ORDER BY effective_from DESC
    LIMIT 1;
  END IF;

  IF v_rate_bps IS NULL THEN
    SELECT rate_bps INTO v_rate_bps
    FROM commission_rules
    WHERE is_active
      AND scope = 'global'
      AND effective_from <= NOW()
      AND (effective_to IS NULL OR effective_to >= NOW())
    ORDER BY effective_from DESC
    LIMIT 1;
  END IF;

  IF v_rate_bps IS NULL THEN
    v_rate_bps := v_store.commission_rate_bps;
  END IF;

  v_commission := ROUND(v_subtotal * v_rate_bps / 10000.0)::bigint;
  v_courier_cost := v_partner.base_fee_gnf;

  v_payment_status := CASE
    WHEN p_payment_method = 'cod' THEN 'cash_due'::payment_status
    ELSE 'pending'::payment_status
  END;

  v_snapshot := jsonb_build_object(
    'commune', v_address.commune,
    'quartier', v_address.quartier,
    'landmark', v_address.landmark,
    'street_details', v_address.street_details,
    'phone', v_address.phone,
    'instructions', v_address.instructions
  );

  INSERT INTO orders (
    id, customer_id, store_id, status, subtotal_gnf, delivery_fee_gnf,
    payment_fee_gnf, total_gnf, commission_rate_bps, commission_gnf,
    courier_cost_gnf, seller_payable_gnf, payment_method, payment_status,
    delivery_status, delivery_address_id, delivery_address_snapshot,
    assigned_partner_id, created_at, updated_at
  ) VALUES (
    v_order_id, v_user, p_store_id, 'pending', v_subtotal, v_delivery,
    v_payment_fee, v_total, v_rate_bps, v_commission,
    v_courier_cost, v_subtotal - v_commission - v_courier_cost,
    p_payment_method, v_payment_status,
    'unassigned', p_delivery_address_id, v_snapshot,
    v_partner.id, NOW(), NOW()
  );

  INSERT INTO order_items (
    order_id, product_id, product_name, product_sku, unit_price_gnf,
    quantity, line_total_gnf
  )
  SELECT
    v_order_id, pr.id, pr.name, pr.sku, pr.price_gnf,
    (item->>'quantity')::int,
    pr.price_gnf * (item->>'quantity')::int
  FROM jsonb_array_elements(p_items) AS item
  JOIN products pr ON pr.id = (item->>'product_id')::uuid
  WHERE pr.store_id = p_store_id
    AND pr.status = 'active';

  -- Réservation du stock : mouvements 'sale' négatifs, traçables par commande.
  INSERT INTO inventory_movements (product_id, quantity_delta, reason, reference_id, created_by)
  SELECT (item->>'product_id')::uuid, -(item->>'quantity')::int, 'sale', v_order_id, v_user
  FROM jsonb_array_elements(p_items) AS item;

  v_receipt_code := generate_receipt_code();

  INSERT INTO payments (
    order_id, method, status, amount_gnf, currency, receipt_code,
    idempotency_key, created_at, updated_at
  ) VALUES (
    v_order_id, p_payment_method, v_payment_status, v_total, 'GNF',
    v_receipt_code, p_idempotency_key, NOW(), NOW()
  )
  RETURNING id INTO v_payment_id;

  INSERT INTO financial_entries (
    order_id, store_id, type, amount_gnf, currency, description,
    reference_id, reference_type
  ) VALUES (
    v_order_id, p_store_id, 'order_revenue', v_subtotal, 'GNF',
    'Encaissement commande', v_order_id, 'order'
  );

  INSERT INTO audit_logs (
    actor_id, action, entity_type, entity_id, new_values
  ) VALUES (
    v_user, 'order_create', 'orders', v_order_id,
    jsonb_build_object(
      'order_id', v_order_id::text,
      'store_id', p_store_id::text,
      'payment_method', p_payment_method::text,
      'subtotal_gnf', v_subtotal,
      'total_gnf', v_total,
      'receipt_code', v_receipt_code
    )
  );

  o_order_id := v_order_id;
  o_payment_id := v_payment_id;
  o_receipt_code := v_receipt_code;
  o_payment_status := v_payment_status;
  o_total_gnf := v_total;
  RETURN NEXT;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. confirm_payment : verrouillage FOR UPDATE + mise à jour orders
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION confirm_payment(
  p_payment_id UUID,
  p_provider_event_id VARCHAR,
  p_provider_response JSONB,
  OUT o_payment_status payment_status,
  OUT o_amount_gnf BIGINT,
  OUT o_seller_payable_gnf BIGINT,
  OUT o_refund_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_payment payments%ROWTYPE;
  v_order orders%ROWTYPE;
  v_existing_event payment_events%ROWTYPE;
  v_provider_status VARCHAR;
BEGIN
  SELECT * INTO v_payment FROM payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    o_payment_status := 'failed';
    o_amount_gnf := 0;
    o_seller_payable_gnf := 0;
    o_refund_id := NULL;
    RETURN;
  END IF;

  SELECT * INTO v_order FROM orders WHERE id = v_payment.order_id FOR UPDATE;

  SELECT * INTO v_existing_event FROM payment_events
  WHERE payment_id = p_payment_id AND provider_event_id = p_provider_event_id;

  IF FOUND THEN
    o_payment_status := v_payment.status;
    o_amount_gnf := v_payment.amount_gnf;
    o_seller_payable_gnf := v_order.seller_payable_gnf;
    o_refund_id := NULL;
    RETURN;
  END IF;

  v_provider_status := COALESCE(NULLIF(TRIM(p_provider_response->>'status'), ''), NULL);
  IF v_provider_status IS NULL THEN
    INSERT INTO payment_events (payment_id, event_type, provider_event_id, payload, processed, created_at)
    VALUES (p_payment_id, 'provider_response', p_provider_event_id, p_provider_response, FALSE, NOW());

    o_payment_status := 'failed';
    o_amount_gnf := v_payment.amount_gnf;
    o_seller_payable_gnf := 0;
    o_refund_id := NULL;
    RETURN;
  END IF;

  IF v_provider_status <> 'paid' AND v_provider_status <> 'cash_collected' THEN
    INSERT INTO payment_events (payment_id, event_type, provider_event_id, payload, processed, created_at)
    VALUES (p_payment_id, 'provider_response', p_provider_event_id, p_provider_response, FALSE, NOW());

    o_payment_status := 'failed';
    o_amount_gnf := v_payment.amount_gnf;
    o_seller_payable_gnf := 0;
    o_refund_id := NULL;
    RETURN;
  END IF;

  -- Un paiement déjà confirmé ou échoué ne repasse pas en 'paid' par un
  -- webhook tardif (protection contre les replays et les courses).
  IF v_payment.status NOT IN ('pending', 'requires_action', 'cash_due') THEN
    o_payment_status := v_payment.status;
    o_amount_gnf := v_payment.amount_gnf;
    o_seller_payable_gnf := v_order.seller_payable_gnf;
    o_refund_id := NULL;
    RETURN;
  END IF;

  UPDATE payments
  SET status = 'paid',
      paid_at = NOW(),
      provider_response = p_provider_response,
      provider_status = v_provider_status,
      updated_at = NOW()
  WHERE id = p_payment_id;

  UPDATE orders
  SET payment_status = 'paid',
      updated_at = NOW()
  WHERE id = v_payment.order_id
    AND payment_status <> 'paid';

  o_payment_status := 'paid';
  o_amount_gnf := v_payment.amount_gnf;
  o_seller_payable_gnf := v_order.seller_payable_gnf;

  INSERT INTO payment_events (payment_id, event_type, provider_event_id, payload, processed, processed_at, created_at)
  VALUES (p_payment_id, 'provider_confirmation', p_provider_event_id, p_provider_response, TRUE, NOW(), NOW());

  INSERT INTO financial_entries (
    order_id, store_id, type, amount_gnf, currency, description,
    reference_id, reference_type
  ) VALUES (
    v_order.id, v_order.store_id, 'payment_fee',
    v_order.payment_fee_gnf, 'GNF', 'Payment processed', p_payment_id, 'payment'
  );

  INSERT INTO audit_logs (
    actor_id, action, entity_type, entity_id, old_values, new_values,
    ip_address, user_agent, created_at
  ) VALUES (
    NULL, 'payment_confirm', 'payments', p_payment_id,
    NULL, jsonb_build_object(
      'payment_id', p_payment_id::text,
      'status', 'paid',
      'amount', v_payment.amount_gnf
    ), NULL, NULL, NOW()
  );

  o_refund_id := NULL;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. mark_payment_failed : verrouillage FOR UPDATE
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION mark_payment_failed(
  p_payment_id UUID,
  p_reason TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_payment payments%ROWTYPE;
BEGIN
  SELECT * INTO v_payment FROM payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  UPDATE payments
  SET status = 'failed',
      failed_at = NOW(),
      failure_reason = left(p_reason, 500),
      updated_at = NOW()
  WHERE id = p_payment_id
    AND status <> 'paid';

  UPDATE orders
  SET payment_status = 'failed',
      updated_at = NOW()
  WHERE id = v_payment.order_id
    AND payment_status <> 'paid';
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. confirm_cash_collection : suppression de l'écriture redondante
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION confirm_cash_collection(
  p_job_id UUID,
  p_collected_gnf BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_job delivery_jobs%ROWTYPE;
  v_order orders%ROWTYPE;
  v_payment payments%ROWTYPE;
  v_reference VARCHAR(200);
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentification requise'
      USING ERRCODE = '42501';
  END IF;

  IF p_collected_gnf IS NULL OR p_collected_gnf <= 0 THEN
    RAISE EXCEPTION 'Montant encaisse invalide'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_job FROM delivery_jobs WHERE id = p_job_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mission introuvable'
      USING ERRCODE = '22023';
  END IF;

  IF v_job.courier_id IS DISTINCT FROM v_user AND NOT is_admin() THEN
    RAISE EXCEPTION 'Acces refuse'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_order FROM orders WHERE id = v_job.order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_payment FROM payments WHERE order_id = v_order.id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Paiement introuvable'
      USING ERRCODE = '22023';
  END IF;

  IF v_payment.method <> 'cod' THEN
    RAISE EXCEPTION 'Cette commande n''utilise pas le paiement a la livraison'
      USING ERRCODE = '22023';
  END IF;

  IF v_payment.status IN ('cash_collected', 'paid') THEN
    RETURN jsonb_build_object(
      'order_id', v_order.id,
      'delivery_job_id', v_job.id,
      'payment_status', v_payment.status,
      'order_status', v_order.status,
      'collected_gnf', COALESCE(v_job.cod_collected_gnf, v_payment.amount_gnf),
      'receipt_code', v_payment.receipt_code,
      'reference', v_payment.external_reference,
      'already_confirmed', TRUE
    );
  END IF;

  IF v_payment.status <> 'cash_due' THEN
    RAISE EXCEPTION 'Paiement non encaissable dans son etat actuel (%)', v_payment.status
      USING ERRCODE = '22023';
  END IF;

  IF p_collected_gnf <> v_payment.amount_gnf THEN
    RAISE EXCEPTION 'Montant encaisse incorrect : % GNF attendus, % recus',
      v_payment.amount_gnf, p_collected_gnf
      USING ERRCODE = '22023';
  END IF;

  v_reference := 'COD-' || upper(substr(v_job.id::text, 1, 8));

  UPDATE payments
  SET status = 'cash_collected',
      paid_at = NOW(),
      provider_status = 'cash_collected',
      external_reference = v_reference,
      updated_at = NOW()
  WHERE id = v_payment.id;

  UPDATE delivery_jobs
  SET status = 'delivered',
      cod_collected_gnf = p_collected_gnf,
      actual_fee_gnf = COALESCE(actual_fee_gnf, estimated_fee_gnf),
      delivered_at = NOW(),
      updated_at = NOW()
  WHERE id = v_job.id;

  UPDATE orders
  SET payment_status = 'cash_collected',
      status = 'completed',
      delivery_status = 'delivered',
      delivered_at = NOW(),
      updated_at = NOW()
  WHERE id = v_order.id;

  INSERT INTO delivery_events (id, delivery_job_id, status, actor_id, note, created_at)
  VALUES (
    gen_random_uuid(), v_job.id, 'delivered', v_user,
    'Encaissement COD confirme : ' || p_collected_gnf::text || ' GNF', NOW()
  );

  -- Pas d'écriture financière redondante : 'order_revenue' a été créée
  -- à la commande (place_order). L'encaissement est tracé par le paiement
  -- (status cash_collected) et l'audit log ci-dessous.

  INSERT INTO audit_logs (
    id, actor_id, action, entity_type, entity_id, old_values, new_values,
    ip_address, user_agent, created_at
  ) VALUES (
    gen_random_uuid(), v_user, 'cod_collection_confirmed', 'payments', v_payment.id,
    jsonb_build_object('status', v_payment.status::text),
    jsonb_build_object(
      'status', 'cash_collected',
      'order_id', v_order.id::text,
      'delivery_job_id', v_job.id::text,
      'amount_gnf', p_collected_gnf,
      'reference', v_reference
    ), NULL, NULL, NOW()
  );

  RETURN jsonb_build_object(
    'order_id', v_order.id,
    'delivery_job_id', v_job.id,
    'payment_status', 'cash_collected',
    'order_status', 'completed',
    'collected_gnf', p_collected_gnf,
    'receipt_code', v_payment.receipt_code,
    'reference', v_reference,
    'already_confirmed', FALSE
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. courier_advance_delivery : verrouillage FOR UPDATE
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION courier_advance_delivery(
  p_job_id UUID,
  p_status delivery_status,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_job delivery_jobs%ROWTYPE;
  v_order orders%ROWTYPE;
  v_payment payments%ROWTYPE;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentification requise'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_job FROM delivery_jobs WHERE id = p_job_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Mission introuvable'
      USING ERRCODE = '22023';
  END IF;

  IF v_job.courier_id IS DISTINCT FROM v_user AND NOT is_admin() THEN
    RAISE EXCEPTION 'Acces refuse'
      USING ERRCODE = '42501';
  END IF;

  IF p_status NOT IN ('accepted', 'picked_up', 'in_transit', 'delivered', 'failed') THEN
    RAISE EXCEPTION 'Statut de livraison non autorise'
      USING ERRCODE = '22023';
  END IF;

  IF NOT (
    (v_job.status = 'assigned' AND p_status = 'accepted')
    OR (v_job.status = 'accepted' AND p_status = 'picked_up')
    OR (v_job.status = 'picked_up' AND p_status = 'in_transit')
    OR (v_job.status = 'in_transit' AND p_status = 'delivered')
    OR (v_job.status IN ('assigned', 'accepted', 'picked_up', 'in_transit') AND p_status = 'failed')
  ) THEN
    RAISE EXCEPTION 'Transition de livraison invalide (% vers %)', v_job.status, p_status
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_order FROM orders WHERE id = v_job.order_id FOR UPDATE;

  IF p_status = 'delivered' THEN
    SELECT * INTO v_payment FROM payments WHERE order_id = v_job.order_id FOR UPDATE;
    IF FOUND AND v_payment.method = 'cod' AND v_payment.status <> 'cash_collected' THEN
      RAISE EXCEPTION 'Encaissement du paiement a la livraison a confirmer avant cloture'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  UPDATE delivery_jobs
  SET status = p_status,
      accepted_at = CASE WHEN p_status = 'accepted' THEN NOW() ELSE accepted_at END,
      picked_up_at = CASE WHEN p_status = 'picked_up' THEN NOW() ELSE picked_up_at END,
      delivered_at = CASE WHEN p_status = 'delivered' THEN NOW() ELSE delivered_at END,
      failed_at = CASE WHEN p_status = 'failed' THEN NOW() ELSE failed_at END,
      failure_reason = CASE WHEN p_status = 'failed' THEN NULLIF(trim(p_note), '') ELSE failure_reason END,
      updated_at = NOW()
  WHERE id = v_job.id;

  UPDATE orders
  SET delivery_status = p_status,
      picked_up_at = CASE WHEN p_status = 'picked_up' THEN NOW() ELSE picked_up_at END,
      delivered_at = CASE WHEN p_status = 'delivered' THEN NOW() ELSE delivered_at END,
      updated_at = NOW()
  WHERE id = v_job.order_id;

  INSERT INTO delivery_events (id, delivery_job_id, status, actor_id, note, created_at)
  VALUES (gen_random_uuid(), v_job.id, p_status, v_user, NULLIF(trim(p_note), ''), NOW());

  INSERT INTO audit_logs (
    id, actor_id, action, entity_type, entity_id, old_values, new_values,
    ip_address, user_agent, created_at
  ) VALUES (
    gen_random_uuid(), v_user, 'courier_delivery_status', 'delivery_jobs', v_job.id,
    jsonb_build_object('status', v_job.status::text),
    jsonb_build_object('status', p_status::text, 'order_id', v_job.order_id::text),
    NULL, NULL, NOW()
  );

  RETURN jsonb_build_object(
    'order_id', v_job.order_id,
    'delivery_job_id', v_job.id,
    'delivery_status', p_status,
    'previous_status', v_job.status,
    'order_status', v_order.status
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. dispatch_delivery : frais COD basés sur le mode de paiement réel
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION dispatch_delivery(
  p_order_id UUID,
  p_partner_id UUID,
  p_courier_id UUID,
  OUT o_delivery_job_id UUID,
  OUT o_status delivery_status,
  OUT o_estimated_fee_gnf BIGINT,
  OUT o_actual_fee_gnf BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order orders%ROWTYPE;
  v_partner delivery_partners%ROWTYPE;
  v_new_status delivery_status := 'assigned';
  v_distance_km NUMERIC(10,2) := 5;
  v_estimated_fee_gnf BIGINT;
  v_is_cod BOOLEAN;
BEGIN
  SELECT * INTO v_order FROM orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    o_delivery_job_id := NULL;
    o_status := 'unassigned';
    o_estimated_fee_gnf := 0;
    o_actual_fee_gnf := NULL;
    RETURN;
  END IF;

  IF v_order.status NOT IN ('confirmed', 'preparing', 'ready_for_pickup') THEN
    o_delivery_job_id := NULL;
    o_status := 'unassigned';
    o_estimated_fee_gnf := 0;
    o_actual_fee_gnf := NULL;
    RETURN;
  END IF;

  SELECT * INTO v_partner FROM delivery_partners WHERE id = p_partner_id;
  IF NOT FOUND OR NOT v_partner.is_active THEN
    o_delivery_job_id := NULL;
    o_status := 'unassigned';
    o_estimated_fee_gnf := 0;
    o_actual_fee_gnf := NULL;
    RETURN;
  END IF;

  v_is_cod := (v_order.payment_method = 'cod');

  v_estimated_fee_gnf := (
    v_partner.base_fee_gnf
    + (v_partner.per_km_fee_gnf * v_distance_km)
    + CASE WHEN v_is_cod THEN v_partner.cod_handling_fee_gnf ELSE 0 END
  )::BIGINT;

  INSERT INTO delivery_jobs (
    id, order_id, partner_id, courier_id, status,
    pickup_address, dropoff_address, distance_km,
    estimated_fee_gnf, created_at, updated_at
  ) VALUES (
    gen_random_uuid(), p_order_id, p_partner_id, p_courier_id, v_new_status,
    v_order.delivery_address_snapshot,
    v_order.delivery_address_snapshot,
    v_distance_km,
    v_estimated_fee_gnf, NOW(), NOW()
  ) RETURNING id INTO o_delivery_job_id;

  o_status := v_new_status;
  o_estimated_fee_gnf := v_estimated_fee_gnf;
  o_actual_fee_gnf := NULL;

  UPDATE orders SET delivery_status = v_new_status, updated_at = NOW() WHERE id = p_order_id;

  INSERT INTO audit_logs (
    id, actor_id, action, entity_type, entity_id, old_values, new_values,
    ip_address, user_agent, created_at
  ) VALUES (
    gen_random_uuid(), NULL, 'dispatch_delivery', 'delivery_jobs', o_delivery_job_id,
    NULL, jsonb_build_object(
      'order_id', p_order_id::text,
      'partner_id', p_partner_id::text,
      'courier_id', p_courier_id::text,
      'status', v_new_status::text
    ), NULL, NULL, NOW()
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Droits
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION place_order(UUID, UUID, payment_method, JSONB, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION place_order(UUID, UUID, payment_method, JSONB, TEXT)
  TO authenticated;

REVOKE ALL ON FUNCTION confirm_payment(UUID, VARCHAR, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION confirm_payment(UUID, VARCHAR, JSONB)
  TO service_role;

REVOKE ALL ON FUNCTION mark_payment_failed(UUID, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION mark_payment_failed(UUID, TEXT)
  TO service_role;

REVOKE ALL ON FUNCTION confirm_cash_collection(UUID, BIGINT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION confirm_cash_collection(UUID, BIGINT)
  TO authenticated;

REVOKE ALL ON FUNCTION courier_advance_delivery(UUID, delivery_status, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION courier_advance_delivery(UUID, delivery_status, TEXT)
  TO authenticated;

REVOKE ALL ON FUNCTION dispatch_delivery(UUID, UUID, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION dispatch_delivery(UUID, UUID, UUID)
  TO service_role;
