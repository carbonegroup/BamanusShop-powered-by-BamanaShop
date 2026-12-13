-- ============================================================================
-- 0008 — Paiement à la livraison (COD) : encaissement par le livreur
--
-- Objectifs :
--   1. Le livreur ne peut plus modifier orders / delivery_jobs en direct :
--      toutes les transitions passent par des fonctions SECURITY DEFINER
--      qui contrôlent l'affectation, l'ordre des statuts et l'argent.
--   2. `confirm_cash_collection` encaisse le COD de façon atomique :
--      paiement -> cash_collected, commande -> completed + delivered,
--      mission -> delivered + cod_collected_gnf, journal financier + audit.
--   3. Le reçu électronique reste valable pour tous les modes de paiement :
--      le code est émis à la création de la commande (0007) et la référence
--      d'encaissement est ajoutée ici.
--   4. Correction de `confirm_payment` : l'écriture financière utilisait
--      l'id du paiement comme id de commande, ce qui violait la clé étrangère
--      et faisait échouer toute confirmation de paiement.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Fermer l'écriture directe côté livreur
-- ----------------------------------------------------------------------------
-- Ces policies autorisaient un UPDATE de n'importe quelle colonne de `orders`
-- (y compris `status`) et de `delivery_jobs` (y compris les montants COD).
DROP POLICY IF EXISTS "orders_courier_update_delivery" ON orders;
DROP POLICY IF EXISTS "delivery_jobs_courier_update" ON delivery_jobs;

-- ----------------------------------------------------------------------------
-- 2. Avancement d'une mission (accepted, picked_up, in_transit, failed, delivered)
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

  SELECT * INTO v_job FROM delivery_jobs WHERE id = p_job_id;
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

  -- Matrice de transitions : on n'autorise que l'avancement séquentiel.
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

  SELECT * INTO v_order FROM orders WHERE id = v_job.order_id;

  -- Le COD ne peut être clôturé que par l'encaissement confirmé.
  IF p_status = 'delivered' THEN
    SELECT * INTO v_payment FROM payments WHERE order_id = v_job.order_id;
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
-- 3. Encaissement du paiement à la livraison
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

  IF v_job.status NOT IN ('accepted', 'picked_up', 'in_transit', 'delivered', 'failed') THEN
    RAISE EXCEPTION 'Mission non livrable dans son etat (%)', v_job.status
      USING ERRCODE = '22023';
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

  -- Idempotence : un encaissement déjà confirmé renvoie l'état existant.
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

  -- Montant exact dû : aucun encaissement partiel ni surplus en MVP.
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

  INSERT INTO financial_entries (
    id, order_id, store_id, delivery_job_id, type, amount_gnf, currency,
    description, reference_id, reference_type, created_at
  ) VALUES (
    gen_random_uuid(), v_order.id, v_order.store_id, v_job.id, 'order_revenue',
    p_collected_gnf, 'GNF', 'COD cash collected', v_payment.id, 'payment', NOW()
  );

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
-- 4. Correction de confirm_payment (écriture financière)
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
  SELECT * INTO v_payment FROM payments WHERE id = p_payment_id;
  IF NOT FOUND THEN
    o_payment_status := 'failed';
    o_amount_gnf := 0;
    o_seller_payable_gnf := 0;
    o_refund_id := NULL;
    RETURN;
  END IF;

  SELECT * INTO v_order FROM orders WHERE id = v_payment.order_id;

  -- Idempotence : même événement prestataire déjà traité.
  SELECT * INTO v_existing_event FROM payment_events
  WHERE payment_id = p_payment_id AND provider_event_id = p_provider_event_id;

  IF FOUND THEN
    o_payment_status := v_payment.status;
    o_amount_gnf := v_payment.amount_gnf;
    o_seller_payable_gnf := v_order.seller_payable_gnf;
    o_refund_id := NULL;
    RETURN;
  END IF;

  -- Statut lu uniquement dans la charge vérifiée côté serveur.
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

  UPDATE payments
  SET status = 'paid',
      paid_at = NOW(),
      provider_response = p_provider_response,
      provider_status = v_provider_status,
      updated_at = NOW()
  WHERE id = p_payment_id;

  o_payment_status := 'paid';
  o_amount_gnf := v_payment.amount_gnf;
  o_seller_payable_gnf := v_order.seller_payable_gnf;

  INSERT INTO payment_events (payment_id, event_type, provider_event_id, payload, processed, processed_at, created_at)
  VALUES (p_payment_id, 'provider_confirmation', p_provider_event_id, p_provider_response, TRUE, NOW(), NOW());

  -- Écriture financière corrigée : order_id et store_id viennent de la commande.
  INSERT INTO financial_entries (
    id, order_id, store_id, type, amount_gnf, currency, description,
    reference_id, reference_type, created_at
  ) VALUES (
    gen_random_uuid(), v_order.id, v_order.store_id, 'payment_fee',
    v_order.payment_fee_gnf, 'GNF', 'Payment processed', p_payment_id, 'payment', NOW()
  );

  INSERT INTO audit_logs (
    id, actor_id, action, entity_type, entity_id, old_values, new_values,
    ip_address, user_agent, created_at
  ) VALUES (
    gen_random_uuid(), NULL, 'payment_confirm', 'payments', p_payment_id,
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
-- 5. Droits
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION courier_advance_delivery(UUID, delivery_status, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION courier_advance_delivery(UUID, delivery_status, TEXT)
  TO authenticated;

REVOKE ALL ON FUNCTION confirm_cash_collection(UUID, BIGINT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION confirm_cash_collection(UUID, BIGINT)
  TO authenticated;

REVOKE ALL ON FUNCTION confirm_payment(UUID, VARCHAR, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION confirm_payment(UUID, VARCHAR, JSONB)
  TO service_role;

-- ----------------------------------------------------------------------------
-- 6. Index de suivi COD
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_delivery_jobs_cod_pending
  ON delivery_jobs(courier_id, status)
  WHERE status IN ('assigned', 'accepted', 'picked_up', 'in_transit');
