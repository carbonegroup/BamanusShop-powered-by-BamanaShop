-- Customer identity: verified profile onboarding + device preferences.

-- Device preferences referenced by the customer app (biometric login toggle).
CREATE TABLE IF NOT EXISTS public.user_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  biometric_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_preferences_own_all" ON public.user_preferences
FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "user_preferences_admin_all" ON public.user_preferences
FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TRIGGER update_user_preferences_updated_at
BEFORE UPDATE ON public.user_preferences
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_preferences TO authenticated;

-- Self-service onboarding for authenticated customers.
-- The phone is derived from auth.users, never from client input. This is a
-- customer-only path: Pro applications remain free to submit their contact
-- phone through request_pro_access.
CREATE OR REPLACE FUNCTION public.upsert_my_customer_profile(
  p_full_name TEXT,
  p_preferred_language TEXT DEFAULT 'fr',
  p_avatar_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_phone TEXT;
  v_full_name TEXT := NULLIF(pg_catalog.btrim(p_full_name), '');
  v_language TEXT := COALESCE(NULLIF(pg_catalog.btrim(p_preferred_language), ''), 'fr');
  v_avatar_url TEXT := NULLIF(pg_catalog.btrim(p_avatar_url), '');
  v_profile public.profiles;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '28000';
  END IF;

  IF v_full_name IS NULL
     OR pg_catalog.length(v_full_name) < 2
     OR pg_catalog.length(v_full_name) > 120 THEN
    RAISE EXCEPTION 'Full name must contain between 2 and 120 characters'
      USING ERRCODE = '22023';
  END IF;

  IF v_language NOT IN ('fr', 'en', 'ff') THEN
    RAISE EXCEPTION 'Unsupported preferred language'
      USING ERRCODE = '22023';
  END IF;

  IF v_avatar_url IS NOT NULL AND pg_catalog.length(v_avatar_url) > 2048 THEN
    RAISE EXCEPTION 'Avatar URL must not exceed 2048 characters'
      USING ERRCODE = '22023';
  END IF;

  SELECT NULLIF(pg_catalog.btrim(auth_user.phone), '')
  INTO v_phone
  FROM auth.users AS auth_user
  WHERE auth_user.id = v_user_id;

  IF v_phone IS NULL THEN
    RAISE EXCEPTION 'A verified phone number is required'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.profiles AS existing_profile (
    id,
    phone,
    full_name,
    avatar_url,
    preferred_language,
    updated_at
  ) VALUES (
    v_user_id,
    v_phone,
    v_full_name,
    v_avatar_url,
    v_language,
    pg_catalog.now()
  )
  ON CONFLICT (id) DO UPDATE
  SET phone = EXCLUDED.phone,
      full_name = EXCLUDED.full_name,
      avatar_url = COALESCE(EXCLUDED.avatar_url, existing_profile.avatar_url),
      preferred_language = EXCLUDED.preferred_language,
      updated_at = pg_catalog.now()
  RETURNING * INTO v_profile;

  -- Every customer account owns the default customer role. Existing rows
  -- (including suspended/rejected ones) are left untouched.
  INSERT INTO public.role_memberships (user_id, role, status)
  VALUES (v_user_id, 'customer', 'approved')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN pg_catalog.to_jsonb(v_profile);
END;
$function$;

REVOKE ALL ON FUNCTION public.upsert_my_customer_profile(TEXT, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_my_customer_profile(TEXT, TEXT, TEXT)
  TO authenticated;

DO $customer_identity_assertions$
BEGIN
  IF pg_catalog.has_function_privilege(
    'anon',
    'public.upsert_my_customer_profile(text, text, text)',
    'EXECUTE'
  ) OR NOT pg_catalog.has_function_privilege(
    'authenticated',
    'public.upsert_my_customer_profile(text, text, text)',
    'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'Customer profile RPC permissions are not correctly restricted';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_tables
    WHERE schemaname = 'public'
      AND tablename = 'user_preferences'
  ) THEN
    RAISE EXCEPTION 'user_preferences table is missing';
  END IF;
END;
$customer_identity_assertions$;
