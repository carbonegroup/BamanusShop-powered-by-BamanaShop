// AUTO-GENERATED FILE — do not edit by hand.
// Source: config/client.config.json
// Regenerate with: pnpm run sync:client-config
import type { ClientConfig } from "@bamanashop/contracts";

export const clientConfig = {
  version: "2.0.0",
  client: {
    id: "bamanus-demo",
    name: "Bamanus Shop",
    legalName: "Bamanus Shop (démonstration fictive)",
    country: "GN",
    currency: "GNF",
    timezone: "Africa/Conakry",
  },
  branding: {
    primaryColor: "#0B6E5F",
    secondaryColor: "#F2A93B",
    logo: {
      light: "https://shop.bamanus-demo.example/branding/logo-light.svg",
      dark: "https://shop.bamanus-demo.example/branding/logo-dark.svg",
    },
    favicon: "https://shop.bamanus-demo.example/branding/favicon.svg",
    splashScreen: "https://shop.bamanus-demo.example/branding/splash.svg",
  },
  apps: {
    storefront: {
      domain: "shop.bamanus-demo.example",
      name: "Bamanus Shop",
      bundleId: "web.bamanus-demo.storefront.app",
      pwa: {
        enabled: true,
        shortName: "Bamanus",
        themeColor: "#0B6E5F",
        backgroundColor: "#FFFFFF",
      },
    },
    customer: {
      bundleId: "com.bamanus.customer",
      name: "Bamanus Shop",
      version: "1.0.0",
      android: {
        versionCode: 1,
        minSdk: 24,
        targetSdk: 34,
        signing: {
          keystorePath: "android/keystores/release.keystore",
          keyAlias: "bamanus-customer-release",
          storePasswordEnv: "ANDROID_KEYSTORE_PASSWORD",
          keyPasswordEnv: "ANDROID_KEY_PASSWORD",
        },
      },
    },
    pro: {
      bundleId: "com.bamanus.pro",
      name: "Bamanus Shop Pro",
      version: "1.0.0",
      android: {
        versionCode: 1,
        minSdk: 24,
        targetSdk: 34,
        signing: {
          keystorePath: "android/keystores/release.keystore",
          keyAlias: "bamanus-pro-release",
          storePasswordEnv: "ANDROID_KEYSTORE_PASSWORD",
          keyPasswordEnv: "ANDROID_KEY_PASSWORD",
        },
      },
    },
    merchantAdmin: {
      subdomain: "merchant",
      name: "Bamanus Shop Marchand",
      bundleId: "web.bamanus-demo.merchant-admin.app",
    },
  },
  supabase: {
    projectRef: "bamanusdemoproject01",
    region: "eu-west-1",
    database: {
      poolSize: 20,
      sslMode: "require",
    },
    auth: {
      siteUrl: "https://shop.bamanus-demo.example",
      redirectUrls: [
        "https://shop.bamanus-demo.example/auth/callback",
        "com.bamanus.customer://auth/callback",
        "com.bamanus.pro://auth/callback",
      ],
      smsProvider: "twilio",
      smsOtpLength: 6,
    },
    storage: {
      buckets: {
        products: "products",
        receipts: "receipts",
        deliveryProofs: "delivery-proofs",
        avatars: "avatars",
      },
    },
    edgeFunctions: {
      verifyJwt: true,
      importMap: "./supabase/functions/import_map.json",
    },
  },
  features: {
    payments: {
      cod: {
        enabled: true,
        maxAmount: 5000000,
        collectionInstructions:
          "Paiement à la livraison en espèces. Montant exact apprécié.",
      },
      orangeMoney: {
        enabled: false,
        merchantId: "DISABLED_FOR_DEMO",
        apiBaseUrl: "https://orange-money.invalid/api",
        webhookSecretEnv: "ORANGE_MONEY_WEBHOOK_SECRET",
        callbackUrl:
          "https://shop.bamanus-demo.example/api/payments/orange-money/callback",
      },
    },
    delivery: {
      enabled: true,
      partners: [
        {
          id: "bamanus-demo-logistics",
          name: "Bamanus Demo Logistics",
          zones: ["Conakry"],
          baseFee: 5000,
          perKmFee: 500,
          codFee: 1000,
          contactPhone: "+224620000000",
          contactEmail: "ops@bamanus-demo.example",
        },
      ],
    },
    notifications: {
      push: true,
      sms: true,
      email: false,
    },
    analytics: {
      enabled: false,
      provider: "posthog",
      apiKeyEnv: "POSTHOG_API_KEY",
    },
  },
  localization: {
    defaultLanguage: "fr",
    supportedLanguages: ["fr"],
    rtlLanguages: [],
  },
  seo: {
    siteName: "Bamanus Shop",
    defaultTitle: "Bamanus Shop - Votre boutique en ligne à Conakry",
    defaultDescription:
      "Bamanus Shop est une boutique de démonstration fictive pour la Guinée. Produits, commandes et livraison à Conakry.",
    ogImage: "https://shop.bamanus-demo.example/branding/og-image.svg",
    robotsTxt:
      "User-agent: *\nAllow: /\n\nSitemap: https://shop.bamanus-demo.example/sitemap.xml",
  },
} satisfies ClientConfig;

export const client = clientConfig.client;
export const branding = clientConfig.branding;
export const brandColors = {
  primary: branding.primaryColor,
  secondary: branding.secondaryColor,
} as const;
export const appConfig = clientConfig.apps.merchantAdmin;
export const appName = appConfig.name;
