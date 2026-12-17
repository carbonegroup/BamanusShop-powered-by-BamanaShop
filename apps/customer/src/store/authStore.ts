/**
 * Bamanus Shop — Auth Store
 * Phone-based OTP authentication (matching Madina Direct)
 * with biometric support
 */

import { create } from "zustand";
import { createSupabaseClient } from "@/utils/supabase";
import { Profile, UserRole, PhoneE164 } from "@bamanashop/contracts";
import { client } from "@/config/client";
import ReactNativeBiometrics from "react-native-biometrics";
import {
  resolveProfileRpcPayload,
  type ProfileUpdateInput,
} from "@/store/profilePayload";

const biometrics = new ReactNativeBiometrics({ allowDeviceCredentials: true });

const supabase = createSupabaseClient();

interface LoadedIdentity {
  profile: Profile | null;
  roles: UserRole[];
  biometricEnabled: boolean;
}

async function loadIdentity(userId: string): Promise<LoadedIdentity> {
  const [profileResult, rolesResult, preferencesResult] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
    supabase
      .from("role_memberships")
      .select("role")
      .eq("user_id", userId)
      .eq("status", "approved"),
    supabase
      .from("user_preferences")
      .select("biometric_enabled")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (profileResult.error) throw profileResult.error;
  if (rolesResult.error) throw rolesResult.error;
  if (preferencesResult.error) {
    // Preferences are optional: older environments may not have the table yet.
    console.warn(
      "[Auth] user preferences unavailable:",
      preferencesResult.error.message,
    );
  }

  return {
    profile: (profileResult.data as Profile | null) ?? null,
    roles: (rolesResult.data?.map((row) => row.role) ?? []) as UserRole[],
    biometricEnabled: preferencesResult.data?.biometric_enabled ?? false,
  };
}

interface AuthState {
  user: { id: string; phone?: string } | null;
  profile: Profile | null;
  roles: UserRole[];
  initialized: boolean;
  loading: boolean;
  biometricEnabled: boolean;
  initAuth: () => Promise<void>;
  sendOtp: (phone: PhoneE164) => Promise<{ error: Error | null }>;
  verifyOtp: (
    phone: PhoneE164,
    code: string,
  ) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  updateProfile: (profile: ProfileUpdateInput) => Promise<void>;
  enableBiometric: () => Promise<void>;
  disableBiometric: () => Promise<void>;
  authenticateWithBiometric: () => Promise<boolean>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  profile: null,
  roles: [],
  initialized: false,
  loading: false,
  biometricEnabled: false,

  initAuth: async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.user) {
        const phone = session.user.phone || session.user.user_metadata?.phone;
        set({ user: { id: session.user.id, phone } });
        set(await loadIdentity(session.user.id));
      }
    } catch (error) {
      console.error("[Auth] initAuth error:", error);
    } finally {
      set({ initialized: true });
    }
  },

  sendOtp: async (phone: PhoneE164) => {
    set({ loading: true });
    try {
      const { error } = await supabase.auth.signInWithOtp({
        phone,
        // channel: "sms", // default
      });
      if (error) throw error;
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    } finally {
      set({ loading: false });
    }
  },

  verifyOtp: async (phone: PhoneE164, code: string) => {
    set({ loading: true });
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        phone,
        token: code,
        type: "sms",
      });

      if (error) throw error;

      if (data.user) {
        const userPhone = data.user.phone || data.user.user_metadata?.phone;
        set({ user: { id: data.user.id, phone: userPhone } });
        set(await loadIdentity(data.user.id));
      }

      return { error: null };
    } catch (error) {
      return { error: error as Error };
    } finally {
      set({ loading: false });
    }
  },

  signOut: async () => {
    await supabase.auth.signOut();
    set({ user: null, profile: null, roles: [], biometricEnabled: false });
  },

  updateProfile: async (updates: ProfileUpdateInput) => {
    const { user, profile } = get();
    if (!user) throw new Error("Utilisateur non authentifié.");

    const payload = resolveProfileRpcPayload(updates, profile);
    const { data, error } = await supabase.rpc(
      "upsert_my_customer_profile",
      payload,
    );
    if (error) throw new Error(error.message);

    const identity = await loadIdentity(user.id);
    set({
      profile: (data as unknown as Profile | null) ?? identity.profile,
      roles: identity.roles,
      biometricEnabled: identity.biometricEnabled,
    });
  },

  enableBiometric: async () => {
    const { user } = get();
    if (!user) return;

    const sensor = await biometrics.isSensorAvailable();
    if (!sensor.available) {
      throw new Error(
        sensor.error ??
          "Biometric authentication is not available on this device",
      );
    }

    const prompt = await biometrics.simplePrompt({
      promptMessage:
        "Confirmez votre identité pour activer la connexion biométrique",
      cancelButtonText: "Annuler",
    });
    if (!prompt.success) {
      throw new Error("Biometric activation was cancelled");
    }

    const { error } = await supabase.from("user_preferences").upsert(
      {
        user_id: user.id,
        biometric_enabled: true,
      },
      { onConflict: "user_id" },
    );
    if (error) throw error;

    set({ biometricEnabled: true });
  },

  disableBiometric: async () => {
    const { user } = get();
    if (!user) return;

    await supabase.from("user_preferences").upsert(
      {
        user_id: user.id,
        biometric_enabled: false,
      },
      { onConflict: "user_id" },
    );

    set({ biometricEnabled: false });
  },

  authenticateWithBiometric: async () => {
    const { biometricEnabled } = get();
    if (!biometricEnabled) return false;

    try {
      const sensor = await biometrics.isSensorAvailable();
      if (!sensor.available) return false;
      const result = await biometrics.simplePrompt({
        promptMessage: `Authentifiez-vous pour accéder à ${client.name}`,
        cancelButtonText: "Annuler",
      });
      return result.success;
    } catch {
      return false;
    }
  },
}));
