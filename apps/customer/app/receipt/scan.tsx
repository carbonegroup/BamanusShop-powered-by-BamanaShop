"use client";

import { useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { launchImageLibrary } from "react-native-image-picker";
import { useRouter } from "@/navigation/compat";
import { useAuthStore } from "@/store/authStore";
import {
  decodeReceiptPhoto,
  verifyReceiptCode,
  type OrderReceipt,
} from "@/api";
import { formatGnf } from "@bamanashop/domain";
import { GnfAmount } from "@bamanashop/contracts";
import {
  normalizeReceiptCode,
  parseReceiptQrPayload,
} from "@/features/receipts/receiptPayload";
import {
  formatReceiptDate,
  paymentStatusLabel,
} from "@/features/receipts/display";
import { SemanticColors } from "@/constants/colors";
import { client } from "@/config/client";
import { BorderRadius, FontSize, FontWeight, Spacing } from "@/constants/theme";

/** Limite alignée sur l'Edge Function decode-receipt (8 Mo de base64). */
const MAX_BASE64_LENGTH = 8_000_000;

export default function ReceiptScanScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [code, setCode] = useState("");
  const [receipt, setReceipt] = useState<OrderReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetResult = () => {
    setReceipt(null);
    setError(null);
  };

  const showReceipt = (next: OrderReceipt) => {
    setReceipt(next);
    setError(null);
  };

  const handleManualVerification = async () => {
    resetResult();

    const normalized = normalizeReceiptCode(code);
    if (!normalized) {
      setError("Format attendu : BS-XXXX-XXXX.");
      return;
    }

    setBusy(true);
    try {
      showReceipt(await verifyReceiptCode(normalized));
    } catch (verifyError) {
      setError(
        verifyError instanceof Error
          ? verifyError.message
          : "Ce reçu n'a pas pu être vérifié.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePhoto = async () => {
    resetResult();

    if (!user) {
      setError("Connectez-vous pour vérifier un reçu.");
      return;
    }

    const result = await launchImageLibrary({
      mediaType: "photo",
      selectionLimit: 1,
      includeBase64: true,
      maxWidth: 1200,
      maxHeight: 1200,
      quality: 0.8,
    });

    if (result.didCancel) return;
    if (result.errorCode) {
      setError(result.errorMessage ?? "Impossible d'ouvrir la galerie.");
      return;
    }

    const asset = result.assets?.[0];
    const base64 = asset?.base64;
    if (!base64) {
      setError(
        "Cette photo n'a pas pu être lue. Essayez une autre photo ou saisissez le code.",
      );
      return;
    }

    if (base64.length > MAX_BASE64_LENGTH) {
      setError(
        "Photo trop volumineuse. Reprenez une photo plus légère ou saisissez le code.",
      );
      return;
    }

    setBusy(true);
    try {
      showReceipt(
        await decodeReceiptPhoto({
          imageBase64: base64,
          mimeType: asset?.type ?? "image/jpeg",
        }),
      );
    } catch (decodeError) {
      setError(
        decodeError instanceof Error
          ? decodeError.message
          : "Aucun QR code lisible sur cette photo.",
      );
    } finally {
      setBusy(false);
    }
  };

  const parsedFromInput = parseReceiptQrPayload(code);

  if (!user) {
    return (
      <View style={styles.centered}>
        <Ionicons
          name="lock-closed-outline"
          size={46}
          color={SemanticColors.textTertiary}
        />
        <Text style={styles.emptyTitle}>Connexion requise</Text>
        <Text style={styles.emptySubtitle}>
          La vérification d'un reçu est réservée aux comptes connectés.
        </Text>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => router.push("/(auth)/login")}
        >
          <Text style={styles.primaryButtonText}>Se connecter</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.iconButton}
          onPress={() => router.back()}
          accessibilityLabel="Retour"
        >
          <Ionicons
            name="chevron-back"
            size={24}
            color={SemanticColors.textPrimary}
          />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Scanner un reçu</Text>
        <View style={styles.iconButton} />
      </View>

      <View style={styles.hero}>
        <Ionicons
          name="qr-code-outline"
          size={52}
          color={SemanticColors.primaryAction}
        />
        <Text style={styles.heroTitle}>Vérifier un reçu {client.name}</Text>
        <Text style={styles.heroSubtitle}>
          Photographiez le QR du reçu, ou saisissez le code à 8 caractères
          affiché sous le QR.
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.primaryButton, busy && styles.buttonDisabled]}
        onPress={() => void handlePhoto()}
        disabled={busy}
      >
        {busy ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <>
            <Ionicons name="camera-outline" size={20} color="#FFFFFF" />
            <Text style={styles.primaryButtonText}>Prendre une photo</Text>
          </>
        )}
      </TouchableOpacity>

      <View style={styles.divider}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>ou</Text>
        <View style={styles.dividerLine} />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Saisir le code</Text>
        <TextInput
          style={styles.input}
          value={code}
          onChangeText={(value) => {
            setCode(value.toUpperCase());
            resetResult();
          }}
          placeholder="BS-XXXX-XXXX"
          placeholderTextColor={SemanticColors.textPlaceholder}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={40}
          editable={!busy}
        />
        <Text style={styles.hint}>
          {parsedFromInput
            ? "Code reconnu. La validité est confirmée par le serveur."
            : "Le code figure sur le reçu, sous le QR."}
        </Text>
        <TouchableOpacity
          style={[
            styles.secondaryButton,
            (busy || !parsedFromInput) && styles.buttonDisabled,
          ]}
          onPress={() => void handleManualVerification()}
          disabled={busy || !parsedFromInput}
        >
          <Text style={styles.secondaryButtonText}>Vérifier le code</Text>
        </TouchableOpacity>
      </View>

      {error ? (
        <View style={styles.errorCard}>
          <Ionicons
            name="alert-circle-outline"
            size={18}
            color={SemanticColors.error}
          />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {receipt ? (
        <View style={styles.resultCard}>
          <View style={styles.resultHeader}>
            <Ionicons
              name="shield-checkmark"
              size={22}
              color={SemanticColors.success}
            />
            <Text style={styles.resultTitle}>Reçu vérifié par le serveur</Text>
          </View>

          <View style={styles.resultRow}>
            <Text style={styles.resultLabel}>Boutique</Text>
            <Text style={styles.resultValue}>
              {receipt.store?.name ?? client.name}
            </Text>
          </View>
          <View style={styles.resultRow}>
            <Text style={styles.resultLabel}>Commande</Text>
            <Text style={styles.resultValue}>
              #{receipt.order_id.slice(0, 8).toUpperCase()}
            </Text>
          </View>
          <View style={styles.resultRow}>
            <Text style={styles.resultLabel}>Date</Text>
            <Text style={styles.resultValue}>
              {formatReceiptDate(receipt.created_at)}
            </Text>
          </View>
          <View style={styles.resultRow}>
            <Text style={styles.resultLabel}>Total</Text>
            <Text style={styles.resultTotal}>
              {formatGnf(receipt.total_gnf as GnfAmount)}
            </Text>
          </View>
          <View style={styles.resultRow}>
            <Text style={styles.resultLabel}>Paiement</Text>
            <Text style={styles.resultValue}>
              {paymentStatusLabel(receipt.payment_status)}
            </Text>
          </View>
          {receipt.provider_reference ? (
            <View style={styles.resultRow}>
              <Text style={styles.resultLabel}>Réf. transaction</Text>
              <Text style={styles.resultValue}>
                {receipt.provider_reference}
              </Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={styles.linkButton}
            onPress={() => router.push(`/receipt/${receipt.order_id}`)}
          >
            <Text style={styles.linkButtonText}>Ouvrir le reçu complet</Text>
            <Ionicons
              name="chevron-forward"
              size={16}
              color={SemanticColors.primaryAction}
            />
          </TouchableOpacity>
        </View>
      ) : null}

      <Text style={styles.footerNote}>
        Le QR et le code ne sont qu'un moyen de retrouver la commande. Seul le
        serveur {client.name} confirme l'authenticité et le montant du reçu.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: SemanticColors.screenBackground },
  content: { paddingBottom: Spacing.xxl },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
    backgroundColor: SemanticColors.screenBackground,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: SemanticColors.borderDefault,
  },
  iconButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: SemanticColors.textPrimary,
  },
  hero: {
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
  },
  heroTitle: {
    marginTop: Spacing.sm,
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: SemanticColors.textPrimary,
    textAlign: "center",
  },
  heroSubtitle: {
    marginTop: Spacing.xs,
    fontSize: FontSize.base,
    lineHeight: 20,
    color: SemanticColors.textSecondary,
    textAlign: "center",
  },
  primaryButton: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.lg,
    height: 52,
    borderRadius: BorderRadius.button,
    backgroundColor: SemanticColors.primaryAction,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: Spacing.sm,
  },
  primaryButtonText: {
    color: SemanticColors.buttonTextOnPrimary,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.lg,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: SemanticColors.borderDefault,
  },
  dividerText: {
    fontSize: FontSize.sm,
    color: SemanticColors.textTertiary,
  },
  card: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.card,
    backgroundColor: SemanticColors.cardBackground,
    borderWidth: 1,
    borderColor: SemanticColors.cardBorder,
  },
  cardTitle: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: SemanticColors.textPrimary,
    marginBottom: Spacing.sm,
  },
  input: {
    height: 52,
    borderWidth: 1,
    borderColor: SemanticColors.borderDefault,
    borderRadius: BorderRadius.input,
    paddingHorizontal: Spacing.md,
    fontSize: FontSize.md,
    letterSpacing: 2,
    color: SemanticColors.textPrimary,
    backgroundColor: SemanticColors.inputBackground,
  },
  hint: {
    marginTop: Spacing.sm,
    fontSize: FontSize.sm,
    color: SemanticColors.textSecondary,
  },
  secondaryButton: {
    marginTop: Spacing.md,
    height: 48,
    borderRadius: BorderRadius.button,
    borderWidth: 1,
    borderColor: SemanticColors.secondaryActionBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryButtonText: {
    color: SemanticColors.secondaryActionText,
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
  },
  buttonDisabled: { opacity: 0.5 },
  errorCard: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    backgroundColor: SemanticColors.errorBackground,
    flexDirection: "row",
    gap: Spacing.sm,
    alignItems: "flex-start",
  },
  errorText: {
    flex: 1,
    fontSize: FontSize.sm,
    lineHeight: 20,
    color: SemanticColors.error,
  },
  resultCard: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.card,
    backgroundColor: SemanticColors.cardBackground,
    borderWidth: 1,
    borderColor: SemanticColors.cardBorder,
  },
  resultHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  resultTitle: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: SemanticColors.success,
  },
  resultRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: Spacing.md,
    paddingVertical: 4,
  },
  resultLabel: {
    fontSize: FontSize.base,
    color: SemanticColors.textSecondary,
  },
  resultValue: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: FontSize.base,
    color: SemanticColors.textPrimary,
  },
  resultTotal: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: SemanticColors.textPrimary,
  },
  linkButton: {
    marginTop: Spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  linkButtonText: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.medium,
    color: SemanticColors.primaryAction,
  },
  emptyTitle: {
    marginTop: Spacing.md,
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: SemanticColors.textPrimary,
  },
  emptySubtitle: {
    marginTop: Spacing.sm,
    fontSize: FontSize.base,
    color: SemanticColors.textSecondary,
    textAlign: "center",
  },
  footerNote: {
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.lg,
    fontSize: FontSize.xs,
    lineHeight: 18,
    color: SemanticColors.textTertiary,
    textAlign: "center",
  },
});
