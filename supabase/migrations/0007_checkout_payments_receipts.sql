-- BamanaShop — Checkout serveur, paiement mobile money et reçus
-- Version: 1.0
-- Date: 2026-12-13
--
-- Objectifs :
--   * Créer une commande complète (commande + lignes + paiement) de façon
--     atomique et autoritaire côté serveur, à partir des prix en base.
--     Le client ne fournit ni prix, ni montants, ni statut de paiement.
--   * Ajouter le cycle de vie du paiement mobile money : le client ne peut
--     que demander une mise en attente, jamais marquer un paiement payé.
--   * Émettre un code de reçu vérifiable et exposer des RPC de consultation
--     de reçu protégées par les droits de la commande.
--   * Verrouiller les RPC financières SECURITY DEFINER existantes
--     (confirm_payment / create_order) qui étaient exécutables par anon.

-- ============================================================================
-- 1. Colonnes de paiement mobile money et de reçu
-- ============================================================================

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS payer_phone VARCHAR(20),
  ADD COLUMN IF NOT EXISTS receipt_code VARCHAR(20),
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(80),
  ADD COLUMN IF NOT EXISTS provider_status VARCHAR(50),
  ADD COLUMN IF NOT EXISTS initiated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_receipt_code
  ON payments(receipt_code)
  WHERE receipt_code IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_idempotency_key
  ON payments(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- ============================================================================
-- 2. Code de reçu
-- ============================================================================

-- Code non devinable, lisible à voix haute : BS-AB12-CD34.
-- La vérification passe toujours par la base ; le code seul ne donne accès
-- à aucune donnée tant que les droits de la commande ne sont pas satisfaits.
CREATE OR REPLACE FUNCTION generate_receipt_code()
RETURNS VARCHAR
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  v_attempt INT := 0;
  v_code VARCHAR(20);
BEGIN
  LOOP
    v_attempt := v_attempt + 1;
    v_code := 'BS-'
      || upper(substr(encode(gen_random_bytes(2), 'hex'), 1, 4))
      || '-'
      || upper(substr(encode(gen_random_bytes(2), 'hex'), 1, 4));

    EXIT WHEN NOT EXISTS (SELECT 1 FROM payments WHERE receipt_code = v_code);

    IF v_attempt >= 20 THEN
      RAISE EXCEPTION 'Impossible de générer un code de reçu unique';
    END IF;
  END LOOP;

  RETURN v_code;
END;
$$;

-- ============================================================================
-- 3. Checkout atomique
-- ============================================================================

-- p_items : [{"product_id": "<uuid>", "quantity": 2}, ...]
-- p_idempotency_key : clé stable fournie par le client pour rendre un
--   nouvel essai de checkout sûr (double-clic, reprise réseau).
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

  -- Shape des lignes : identifiant produit + quantité entière 1..99.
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

  -- Idempotence : un nouvel essai avec la même clé renvoie la commande
  -- existante au lieu d'en créer une seconde.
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

  -- Tous les produits doivent exister, être actifs et appartenir à la boutique.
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

  -- Les prix viennent exclusivement de la base, jamais du client.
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

  -- Frais de livraison : barème du partenaire le moins cher.
  -- La distance réelle n'est pas connue avant dispatch ; aucun montant
  -- de distance n'est donc accepté depuis le client à ce stade.
  v_delivery := v_partner.base_fee_gnf;
  IF p_payment_method = 'cod' THEN
    v_delivery := v_delivery + v_partner.cod_handling_fee_gnf;
  END IF;

  -- Frais de paiement : 1,5 % de (sous-total + livraison), plafonnés à 5 000 GNF.
  IF p_payment_method = 'orange_money' THEN
    v_payment_fee := LEAST(
      ROUND((v_subtotal + v_delivery) * 0.015)::bigint,
      5000
    );
  END IF;

  v_total := v_subtotal + v_delivery + v_payment_fee;

  -- Commission : règle boutique > catégorie > globale > taux boutique.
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

-- ============================================================================
-- 4. Paiement mobile money — mise en attente côté client
-- ============================================================================

-- Le client ne peut que demander l'ouverture d'un paiement mobile. Le statut
-- reste 'requires_action' jusqu'à confirmation serveur du prestataire.
CREATE OR REPLACE FUNCTION prepare_mobile_payment(
  p_order_id UUID,
  p_payer_phone TEXT
)
RETURNS TABLE (
  o_payment_id UUID,
  o_status payment_status,
  o_amount_gnf BIGINT,
  o_receipt_code VARCHAR(20),
  o_external_reference VARCHAR(200),
  o_expires_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_payment payments%ROWTYPE;
  v_phone TEXT;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentification requise'
      USING ERRCODE = '42501';
  END IF;

  v_phone := regexp_replace(COALESCE(p_payer_phone, ''), '[^0-9+]', '', 'g');

  IF v_phone !~ '^\+224[0-9]{9}$' THEN
    RAISE EXCEPTION 'Numéro Orange Money invalide (format +224XXXXXXXXX)'
      USING ERRCODE = '22023';
  END IF;

  SELECT p.* INTO v_payment
  FROM payments p
  JOIN orders o ON o.id = p.order_id
  WHERE p.order_id = p_order_id
    AND o.customer_id = v_user
  FOR UPDATE OF p;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Paiement introuvable'
      USING ERRCODE = '42501';
  END IF;

  IF v_payment.method <> 'orange_money' THEN
    RAISE EXCEPTION 'Cette commande n''utilise pas le paiement mobile'
      USING ERRCODE = '22023';
  END IF;

  -- Un paiement déjà confirmé ne repasse jamais en attente.
  IF v_payment.status IN (
    'paid', 'refunded', 'partially_refunded', 'under_review'
  ) THEN
    o_payment_id := v_payment.id;
    o_status := v_payment.status;
    o_amount_gnf := v_payment.amount_gnf;
    o_receipt_code := v_payment.receipt_code;
    o_external_reference := v_payment.external_reference;
    o_expires_at := v_payment.expires_at;
    RETURN NEXT;
    RETURN;
  END IF;

  IF v_payment.status = 'requires_action'
     AND v_payment.expires_at IS NOT NULL
     AND v_payment.expires_at > NOW()
     AND v_payment.payer_phone = v_phone THEN
    o_payment_id := v_payment.id;
    o_status := v_payment.status;
    o_amount_gnf := v_payment.amount_gnf;
    o_receipt_code := v_payment.receipt_code;
    o_external_reference := v_payment.external_reference;
    o_expires_at := v_payment.expires_at;
    RETURN NEXT;
    RETURN;
  END IF;

  UPDATE payments
  SET status = 'requires_action',
      payer_phone = v_phone,
      initiated_at = NOW(),
      expires_at = NOW() + INTERVAL '15 minutes',
      external_reference = NULL,
      provider_status = NULL,
      provider_response = NULL,
      failure_reason = NULL,
      updated_at = NOW()
  WHERE id = v_payment.id
  RETURNING * INTO v_payment;

  o_payment_id := v_payment.id;
  o_status := v_payment.status;
  o_amount_gnf := v_payment.amount_gnf;
  o_receipt_code := v_payment.receipt_code;
  o_external_reference := v_payment.external_reference;
  o_expires_at := v_payment.expires_at;
  RETURN NEXT;
END;
$$;

-- Enregistre la référence renvoyée par le prestataire (service_role only).
CREATE OR REPLACE FUNCTION record_payment_provision(
  p_payment_id UUID,
  p_external_reference TEXT,
  p_provider_status TEXT,
  p_provider_response JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE payments
  SET external_reference = p_external_reference,
      provider_status = p_provider_status,
      provider_response = p_provider_response,
      updated_at = NOW()
  WHERE id = p_payment_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Paiement introuvable'
      USING ERRCODE = '22023';
  END IF;
END;
$$;

-- Échec explicite (service_role only).
CREATE OR REPLACE FUNCTION mark_payment_failed(
  p_payment_id UUID,
  p_reason TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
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
  WHERE id = (SELECT order_id FROM payments WHERE id = p_payment_id)
    AND payment_status <> 'paid';
END;
$$;

-- ============================================================================
-- 5. Reçus
-- ============================================================================

CREATE OR REPLACE FUNCTION get_order_receipt(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_order orders%ROWTYPE;
  v_payment payments%ROWTYPE;
  v_store stores%ROWTYPE;
  v_items JSONB;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentification requise'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_order FROM orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Commande introuvable'
      USING ERRCODE = '22023';
  END IF;

  IF v_order.customer_id <> v_user
     AND NOT is_store_seller(v_order.store_id)
     AND NOT is_admin() THEN
    RAISE EXCEPTION 'Accès refusé'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_payment FROM payments WHERE order_id = p_order_id;
  SELECT * INTO v_store FROM stores WHERE id = v_order.store_id;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'product_id', oi.product_id,
        'name', oi.product_name,
        'sku', oi.product_sku,
        'unit_price_gnf', oi.unit_price_gnf,
        'quantity', oi.quantity,
        'line_total_gnf', oi.line_total_gnf
      ) ORDER BY oi.created_at
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM order_items oi
  WHERE oi.order_id = p_order_id;

  RETURN jsonb_build_object(
    'version', 1,
    'order_id', v_order.id,
    'order_status', v_order.status,
    'payment_method', v_order.payment_method,
    'payment_status', v_order.payment_status,
    'subtotal_gnf', v_order.subtotal_gnf,
    'delivery_fee_gnf', v_order.delivery_fee_gnf,
    'payment_fee_gnf', v_order.payment_fee_gnf,
    'total_gnf', v_order.total_gnf,
    'created_at', v_order.created_at,
    'delivery_address', v_order.delivery_address_snapshot,
    'store', jsonb_build_object(
      'id', v_store.id,
      'name', v_store.name,
      'phone', v_store.phone,
      'commune', v_store.commune
    ),
    'items', v_items,
    'receipt_code', v_payment.receipt_code,
    'receipt_issued_at', v_payment.created_at,
    'paid_at', v_payment.paid_at,
    'provider_reference', v_payment.external_reference,
    'provider_status', v_payment.provider_status
  );
END;
$$;

-- Vérifie un code de reçu. Accepte le code seul ou le payload QR
-- "BS1|<code>|<total_gnf>". Aucune donnée n'est renvoyée sans droits.
CREATE OR REPLACE FUNCTION verify_receipt_code(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_code TEXT;
  v_order_id UUID;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentification requise'
      USING ERRCODE = '42501';
  END IF;

  IF p_code IS NULL OR length(trim(p_code)) = 0 OR length(p_code) > 200 THEN
    RAISE EXCEPTION 'Code de reçu invalide'
      USING ERRCODE = '22023';
  END IF;

  v_code := upper(trim(p_code));

  IF v_code LIKE 'BS1|%' THEN
    v_code := upper(trim(split_part(p_code, '|', 2)));
  END IF;

  -- Tolère le code sans tirets : BSAB12CD34 -> BS-AB12-CD34.
  IF v_code ~ '^BS[0-9A-F]{8}$' THEN
    v_code := 'BS-' || substr(v_code, 3, 4) || '-' || substr(v_code, 7, 4);
  END IF;

  IF v_code !~ '^BS-[0-9A-F]{4}-[0-9A-F]{4}$' THEN
    RAISE EXCEPTION 'Code de reçu invalide'
      USING ERRCODE = '22023';
  END IF;

  SELECT p.order_id INTO v_order_id
  FROM payments p
  WHERE p.receipt_code = v_code;

  IF v_order_id IS NULL THEN
    RAISE EXCEPTION 'Reçu introuvable'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'verified', TRUE,
    'verified_at', NOW(),
    'receipt', get_order_receipt(v_order_id)
  );
END;
$$;

-- ============================================================================
-- 6. Verrouillage des RPC financières
-- ============================================================================

-- Aucun client ne doit pouvoir confirmer un paiement ni créer une commande
-- au nom d'un autre utilisateur. Ces fonctions restent réservées au serveur.
REVOKE ALL ON FUNCTION confirm_payment(UUID, VARCHAR, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION confirm_payment(UUID, VARCHAR, JSONB)
  TO service_role;

REVOKE ALL ON FUNCTION create_order(UUID, UUID, UUID, payment_method, UUID, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION create_order(UUID, UUID, UUID, payment_method, UUID, UUID)
  TO service_role;

REVOKE ALL ON FUNCTION record_payment_provision(UUID, TEXT, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION record_payment_provision(UUID, TEXT, TEXT, JSONB)
  TO service_role;

REVOKE ALL ON FUNCTION mark_payment_failed(UUID, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION mark_payment_failed(UUID, TEXT)
  TO service_role;

REVOKE ALL ON FUNCTION generate_receipt_code()
  FROM PUBLIC, anon, authenticated;

-- Fonctions accessibles au client authentifié.
REVOKE ALL ON FUNCTION place_order(UUID, UUID, payment_method, JSONB, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION place_order(UUID, UUID, payment_method, JSONB, TEXT)
  TO authenticated;

REVOKE ALL ON FUNCTION prepare_mobile_payment(UUID, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION prepare_mobile_payment(UUID, TEXT)
  TO authenticated;

REVOKE ALL ON FUNCTION get_order_receipt(UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION get_order_receipt(UUID)
  TO authenticated;

REVOKE ALL ON FUNCTION verify_receipt_code(TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION verify_receipt_code(TEXT)
  TO authenticated;
