import { createClient, SupabaseClient } from "@supabase/supabase-js";
import Config from "react-native-config";
import * as Keychain from "react-native-keychain";
import { appConfig } from "@/config/client";

const supabaseUrl = Config.SUPABASE_URL?.trim() ?? "";
const supabaseAnonKey = Config.SUPABASE_ANON_KEY?.trim() ?? "";
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

if (!isSupabaseConfigured) {
  console.warn(
    "[Supabase] Missing SUPABASE_URL or SUPABASE_ANON_KEY. Using mock client in development.",
  );
}

const keychainService = (key: string) =>
  `${appConfig.bundleId}.supabase.${key}`;

const secureStorage = {
  getItem: async (key: string): Promise<string | null> => {
    const credentials = await Keychain.getGenericPassword({
      service: keychainService(key),
    });
    return credentials ? credentials.password : null;
  },
  setItem: async (key: string, value: string): Promise<void> => {
    await Keychain.setGenericPassword("supabase", value, {
      service: keychainService(key),
      accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  },
  removeItem: async (key: string): Promise<void> => {
    await Keychain.resetGenericPassword({ service: keychainService(key) });
  },
};

function createMockClient(): SupabaseClient {
  const mockFrom = () => ({
    select: () => ({ data: [], error: null }),
    insert: () => ({ data: null, error: { message: "Mock mode" } }),
    upsert: () => ({ data: null, error: { message: "Mock mode" } }),
    update: () => ({ data: null, error: { message: "Mock mode" } }),
    delete: () => ({ data: null, error: { message: "Mock mode" } }),
  });

  return {
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: () => {} } },
      }),
      signInWithPassword: async () => ({
        data: { user: null, session: null },
        error: { message: "Mock mode" },
      }),
      signInWithOtp: async () => ({
        data: { user: null, session: null },
        error: { message: "Mock mode" },
      }),
      verifyOtp: async () => ({
        data: { user: null, session: null },
        error: { message: "Mock mode" },
      }),
      signUp: async () => ({
        data: { user: null, session: null },
        error: { message: "Mock mode" },
      }),
      signOut: async () => ({ error: null }),
    },
    from: mockFrom,
    rpc: () => ({ data: null, error: { message: "Mock mode" } }),
  } as unknown as SupabaseClient;
}

export const createSupabaseClient = (): SupabaseClient => {
  if (!isSupabaseConfigured) {
    return createMockClient();
  }

  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storage: secureStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
};

/**
 * Client partagé : plusieurs instances sur le même stockage Keychain
 * provoqueraient des rafraîchissements de session concurrents.
 */
let sharedClient: SupabaseClient | null = null;

export const getSupabaseClient = (): SupabaseClient => {
  if (!sharedClient) {
    sharedClient = createSupabaseClient();
  }
  return sharedClient;
};
