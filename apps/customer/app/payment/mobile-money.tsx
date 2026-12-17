"use client";

import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useLocalSearchParams, useRouter } from "@/navigation/compat";
import {
  checkPaymentStatus,
  initiateMobilePayment,
  type MobilePaymentInitiation,
} from "@/api";
import { formatGnf } from "@bamanashop/domain";
import { GnfAmount, type PaymentStatus } from "@bamanashop/contracts";
import {
  maskPhone,
  normalizeGuineaPhone,
} from "@/features/payments/mobileMoney";
import { SemanticColors } from "@/constants/colors";
import { BorderRadius, FontSize, FontWeight, Spacing } from "@/constants/theme";
import { client } from "@/config/client";

const POLL_INTERVAL_MS = 6_000;
const POLL_MAX_MS = 5 * 60_000;

function statusLabel(status: PaymentStatus): string {
  switch (status) {
    case "paid":
      return "Payé";
    case "failed":
      return "Échoué";
    case "cash_collected":
      return "Encaissé";
    case "requires_action":
      return "En attente de confirmation";
    default:
      return "En attente";
  }
}

export default function MobileMoneyPaymentScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const orderId = typeof params.orderId === "string" ? params.orderId : "";
  const initialTotal = Number(params.total ?? 0);

  const [phone, setPhone] = useState(
    typeof params.phone === "string" ? params.phone : "",
  );
  const [initiation, setInitiation] = useState<MobilePaymentInitiation | null>(
    null,
  );
  const [status, setStatus] = useState<PaymentStatus>("pending");
  const [reference, setReference] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pollStartedAt = useRef<number | null>(null);
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = () => {
    if (pollTimer.current) {
      clearInterval(pollTimer.current);
      pollTimer.current = null;
    }
  };

  useEffect(() => stopPolling, []);

  const goToReceipt = () => {
    stopPolling();
    router.push(`/receipt/${orderId}`);
  };

  const refreshStatus = async (paymentId: string, silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const result = await checkPaymentStatus(paymentId);
      setStatus(result.status);
      if (result.reference) setReference(result.reference);
      if (result.status === "paid") {
        stopPolling();
        Alert.alert(
          "Paiement confirmé",
          "Le prestataire a confirmé votre paiement. Votre reçu est disponible.",
          [{ text: "Voir le reçu", onPress: goToReceipt }],
        );
      } else if (result.status === "failed") {
        stopPolling();
        setError(
          "Le prestataire a refusé le paiement. Aucun montant n'a été débité.",
        );
      }
    } catch (pollError) {
      if (!silent) {
        setError(
          pollError instanceof Error
            ? pollError.message
            : "Impossible de vérifier le statut.",
        );
      }
    } finally {
      setRefreshing(false);
    }
  };

  const startPolling = (paymentId: string) => {
    stopPolling();
    pollStartedAt.current = Date.now();
    pollTimer.current = setInterval(() => {
      if (
        pollStartedAt.current !== null &&
        Date.now() - pollStartedAt.current > POLL_MAX_MS
      ) {
        stopPolling();
        return;
      }
      void refreshStatus(paymentId, true);
    }, POLL_INTERVAL_MS);
  };

  const handlePay = async () => {
    setError(null);

    if (!orderId) {
      setError("Commande introuvable. Revenez au panier pour recommencer.");
      return;
    }

    const normalized = normalizeGuineaPhone(phone);
    if (!normalized) {
      setError("Saisissez un numéro guinéen valide (+224 6XX XX XX XX).");
      return;
    }

    setBusy(true);
    try {
      const result = await initiateMobilePayment({
        orderId,
        phone: normalized,
      });
      setInitiation(result);
      setStatus(result.status);

      if (result.status === "paid") {
        goToReceipt();
        return;
      }

      if (result.paymentUrl) {
        try {
          await Linking.openURL(result.paymentUrl);
        } catch {
          setError(
            "Impossible d'ouvrir l'application Orange Money. Utilisez le bouton ci-dessous.",
          );
        }
      }

      startPolling(result.paymentId);
    } catch (payError) {
      setError(
        payError instanceof Error
          ? payError.message
          : "Le paiement n'a pas pu être initié.",
      );
    } finally {
      setBusy(false);
    }
  };

  const amount = initiation?.amountGnf ?? initialTotal;
  const displayStatus = initiation ? status : "pending";

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          accessibilityLabel="Retour"
        >
          <Ionicons
            name="chevron-back"
            size={24}
            color={SemanticColors.textPrimary}
          />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Paiement mobile</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.amountCard}>
        <Text style={styles.amountLabel}>Montant à payer</Text>
        <Text style={styles.amountValue}>{formatGnf(amount as GnfAmount)}</Text>
        {initiation?.receiptCode ? (
          <Text style={styles.receiptCode}>{initiation.receiptCode}</Text>
        ) : null}
        <Text style={styles.amountNote}>
          Montant confirmé par le serveur lors de l'initiation du paiement.
        </Text>
      </View>

      {!initiation ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Opérateur</Text>
          <View style={styles.operatorRow}>
            <View style={[styles.operatorOption, styles.operatorSelected]}>
              <Ionicons
                name="phone-portrait-outline"
                size={20}
                color={SemanticColors.primaryAction}
              />
              <Text style={styles.operatorLabel}>Orange Money</Text>
              <Ionicons
                name="checkmark-circle"
                size={18}
                color={SemanticColors.success}
              />
            </View>
            <View style={[styles.operatorOption, styles.operatorDisabled]}>
              <Ionicons
                name="phone-portrait-outline"
                size={20}
                color={SemanticColors.textTertiary}
              />
              <Text style={[styles.operatorLabel, styles.operatorLabelMuted]}>
                MTN Mobile Money
              </Text>
              <Text style={styles.operatorSoon}>Non activé</Text>
            </View>
          </View>
          <Text style={styles.hint}>
            MTN sera proposé uniquement après contractualisation marchande.
            Aucun autre opérateur n'est supposé disponible.
          </Text>

          <Text style={[styles.sectionTitle, styles.sectionTitleSpaced]}>
            Numéro Orange Money
          </Text>
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            placeholder="+224 6XX XX XX XX"
            placeholderTextColor={SemanticColors.textPlaceholder}
            keyboardType="phone-pad"
            autoComplete="tel"
            maxLength={20}
            editable={!busy}
          />
          <Text style={styles.hint}>
            Vous recevrez une demande de confirmation sur ce numéro. Les frais
            de paiement sont déjà inclus dans le montant.
          </Text>

          <TouchableOpacity
            style={[styles.primaryButton, busy && styles.buttonDisabled]}
            onPress={handlePay}
            disabled={busy}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryButtonText}>
                Payer {formatGnf(amount as GnfAmount)}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.section}>
          <View style={styles.statusCard}>
            <View
              style={[
                styles.statusIcon,
                {
                  backgroundColor:
                    displayStatus === "paid"
                      ? SemanticColors.successBackground
                      : displayStatus === "failed"
                        ? SemanticColors.errorBackground
                        : SemanticColors.warningBackground,
                },
              ]}
            >
              <Ionicons
                name={
                  displayStatus === "paid"
                    ? "checkmark-circle"
                    : displayStatus === "failed"
                      ? "close-circle"
                      : "time"
                }
                size={26}
                color={
                  displayStatus === "paid"
                    ? SemanticColors.success
                    : displayStatus === "failed"
                      ? SemanticColors.error
                      : SemanticColors.warning
                }
              />
            </View>
            <View style={styles.statusBody}>
              <Text style={styles.statusTitle}>
                {statusLabel(displayStatus)}
              </Text>
              <Text style={styles.statusSubtitle}>
                {initiation.paymentUrl
                  ? "Validez la demande dans Orange Money puis actualisez."
                  : "Aucun statut n'est confirmé sans validation du serveur."}
              </Text>
              {initiation.configured ? (
                <Text style={styles.statusPhone}>{maskPhone(phone)}</Text>
              ) : null}
              {displayStatus === "paid" && reference ? (
                <Text style={styles.statusReference}>
                  Réf. transaction : {reference}
                </Text>
              ) : null}
            </View>
          </View>

          {!initiation.configured ? (
            <View style={styles.warningCard}>
              <Ionicons
                name="information-circle"
                size={20}
                color={SemanticColors.warning}
              />
              <Text style={styles.warningText}>
                {initiation.message ??
                  "Le paiement mobile n'est pas encore activé sur cet environnement. Aucun montant n'a été débité."}
              </Text>
            </View>
          ) : null}

          {initiation.paymentUrl ? (
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => {
                void Linking.openURL(initiation.paymentUrl!);
              }}
            >
              <Ionicons
                name="open-outline"
                size={18}
                color={SemanticColors.secondaryActionText}
              />
              <Text style={styles.secondaryButtonText}>
                Ouvrir Orange Money
              </Text>
            </TouchableOpacity>
          ) : null}

          {displayStatus !== "paid" ? (
            <TouchableOpacity
              style={[
                styles.primaryButton,
                refreshing && styles.buttonDisabled,
              ]}
              onPress={() => void refreshStatus(initiation.paymentId)}
              disabled={refreshing}
            >
              {refreshing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Actualiser le statut
                </Text>
              )}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={goToReceipt}
            >
              <Text style={styles.primaryButtonText}>Voir le reçu</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.linkButton}
            onPress={() => router.push(`/orders/${orderId}`)}
          >
            <Text style={styles.linkButtonText}>Voir ma commande</Text>
          </TouchableOpacity>
        </View>
      )}

      {error ? (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <Text style={styles.footerNote}>
        Le statut est confirmé uniquement par le serveur {client.name} après
        réception du callback du prestataire. Fermer l'application ne valide
        jamais un paiement.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: SemanticColors.screenBackground },
  content: { paddingBottom: Spacing.xxl },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: SemanticColors.borderDefault,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerSpacer: { width: 40 },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: FontSize.lg,
    fontWeight: FontWeight.semibold,
    color: SemanticColors.textPrimary,
  },
  amountCard: {
    margin: Spacing.md,
    padding: Spacing.lg,
    borderRadius: BorderRadius.card,
    backgroundColor: SemanticColors.cardBackground,
    borderWidth: 1,
    borderColor: SemanticColors.cardBorder,
    alignItems: "center",
  },
  amountLabel: {
    fontSize: FontSize.sm,
    color: SemanticColors.textSecondary,
  },
  amountValue: {
    marginTop: Spacing.xs,
    fontSize: FontSize["3xl"],
    fontWeight: FontWeight.bold,
    color: SemanticColors.textPrimary,
  },
  receiptCode: {
    marginTop: Spacing.sm,
    fontSize: FontSize.sm,
    letterSpacing: 1,
    color: SemanticColors.textTertiary,
  },
  amountNote: {
    marginTop: Spacing.sm,
    fontSize: FontSize.xs,
    lineHeight: 16,
    color: SemanticColors.textTertiary,
    textAlign: "center",
  },
  section: {
    marginHorizontal: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.card,
    backgroundColor: SemanticColors.cardBackground,
    borderWidth: 1,
    borderColor: SemanticColors.cardBorder,
  },
  sectionTitle: {
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
    color: SemanticColors.textPrimary,
    marginBottom: Spacing.sm,
  },
  sectionTitleSpaced: { marginTop: Spacing.md },
  operatorRow: { gap: Spacing.sm },
  operatorOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.input,
    borderWidth: 1,
    borderColor: SemanticColors.borderDefault,
  },
  operatorSelected: {
    borderColor: SemanticColors.primaryAction,
    backgroundColor: SemanticColors.primaryBackground,
  },
  operatorDisabled: { opacity: 0.6 },
  operatorLabel: {
    flex: 1,
    fontSize: FontSize.base,
    fontWeight: FontWeight.medium,
    color: SemanticColors.textPrimary,
  },
  operatorLabelMuted: { color: SemanticColors.textTertiary },
  operatorSoon: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.semibold,
    color: SemanticColors.textTertiary,
  },
  input: {
    height: 52,
    borderWidth: 1,
    borderColor: SemanticColors.borderDefault,
    borderRadius: BorderRadius.input,
    paddingHorizontal: Spacing.md,
    fontSize: FontSize.md,
    color: SemanticColors.textPrimary,
    backgroundColor: SemanticColors.inputBackground,
  },
  hint: {
    marginTop: Spacing.sm,
    fontSize: FontSize.sm,
    lineHeight: 20,
    color: SemanticColors.textSecondary,
  },
  primaryButton: {
    marginTop: Spacing.lg,
    height: 52,
    borderRadius: BorderRadius.button,
    backgroundColor: SemanticColors.primaryAction,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: SemanticColors.buttonTextOnPrimary,
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
  },
  secondaryButton: {
    marginTop: Spacing.md,
    height: 48,
    borderRadius: BorderRadius.button,
    borderWidth: 1,
    borderColor: SemanticColors.secondaryActionBorder,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: Spacing.sm,
  },
  secondaryButtonText: {
    color: SemanticColors.secondaryActionText,
    fontSize: FontSize.base,
    fontWeight: FontWeight.semibold,
  },
  linkButton: { marginTop: Spacing.md, alignItems: "center" },
  linkButtonText: {
    fontSize: FontSize.base,
    color: SemanticColors.primaryAction,
    fontWeight: FontWeight.medium,
  },
  buttonDisabled: { opacity: 0.6 },
  statusCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  statusIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  statusBody: { flex: 1 },
  statusTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: SemanticColors.textPrimary,
  },
  statusSubtitle: {
    marginTop: 2,
    fontSize: FontSize.sm,
    color: SemanticColors.textSecondary,
  },
  statusPhone: {
    marginTop: 2,
    fontSize: FontSize.sm,
    color: SemanticColors.textTertiary,
  },
  statusReference: {
    marginTop: 2,
    fontSize: FontSize.sm,
    color: SemanticColors.textTertiary,
  },
  warningCard: {
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    backgroundColor: SemanticColors.warningBackground,
    flexDirection: "row",
    gap: Spacing.sm,
    alignItems: "flex-start",
  },
  warningText: {
    flex: 1,
    fontSize: FontSize.sm,
    lineHeight: 20,
    color: SemanticColors.textPrimary,
  },
  errorCard: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    backgroundColor: SemanticColors.errorBackground,
  },
  errorText: {
    fontSize: FontSize.sm,
    lineHeight: 20,
    color: SemanticColors.error,
  },
  footerNote: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.lg,
    fontSize: FontSize.xs,
    lineHeight: 18,
    color: SemanticColors.textTertiary,
    textAlign: "center",
  },
});
