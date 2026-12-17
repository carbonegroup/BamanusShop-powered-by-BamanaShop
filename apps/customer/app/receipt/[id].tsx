"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useLocalSearchParams, useRouter } from "@/navigation/compat";
import { fetchOrderReceipt, type OrderReceipt } from "@/api";
import { formatGnf } from "@bamanashop/domain";
import { GnfAmount } from "@bamanashop/contracts";
import {
  buildReceiptQrPayload,
  normalizeReceiptCode,
} from "@/features/receipts/receiptPayload";
import {
  formatReceiptDate,
  paymentStatusLabel,
} from "@/features/receipts/display";
import { ReceiptQr } from "@/features/receipts/ReceiptQr";
import { SemanticColors } from "@/constants/colors";
import { BorderRadius, FontSize, FontWeight, Spacing } from "@/constants/theme";
import { appName, client } from "@/config/client";

export default function ReceiptDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const orderId = typeof params.id === "string" ? params.id : "";

  const [receipt, setReceipt] = useState<OrderReceipt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!orderId) {
      setError("Reçu introuvable.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setReceipt(await fetchOrderReceipt(orderId));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Impossible de charger le reçu.",
      );
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  const shareReceipt = async () => {
    if (!receipt) return;
    const code = normalizeReceiptCode(receipt.receipt_code ?? "");
    const lines = [
      `${client.name} — Reçu`,
      `Commande #${receipt.order_id.slice(0, 8).toUpperCase()}`,
      receipt.store?.name ? `Boutique : ${receipt.store.name}` : null,
      `Total : ${formatGnf(receipt.total_gnf as GnfAmount)}`,
      `Statut : ${paymentStatusLabel(receipt.payment_status)}`,
      code ? `Code de vérification : ${code}` : null,
      `Vérifiable dans l'application ${client.name}, rubrique Scanner un reçu.`,
    ].filter(Boolean);

    await Share.share({ message: lines.join("\n") });
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={SemanticColors.primaryAction} />
      </View>
    );
  }

  if (error || !receipt) {
    return (
      <View style={styles.centered}>
        <Ionicons
          name="receipt-outline"
          size={46}
          color={SemanticColors.textTertiary}
        />
        <Text style={styles.emptyTitle}>Reçu indisponible</Text>
        <Text style={styles.emptySubtitle}>
          {error ?? "Aucun reçu pour cette commande."}
        </Text>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => void load()}
        >
          <Text style={styles.primaryButtonText}>Réessayer</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const code = normalizeReceiptCode(receipt.receipt_code ?? "");
  const qrPayload = code
    ? buildReceiptQrPayload({ code, totalGnf: receipt.total_gnf })
    : null;
  const isPendingMobilePayment =
    receipt.payment_method === "orange_money" &&
    receipt.payment_status !== "paid";

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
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
        <Text style={styles.headerTitle}>Reçu</Text>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.push("/receipt/scan")}
          accessibilityLabel="Scanner un reçu"
        >
          <Ionicons
            name="scan-outline"
            size={22}
            color={SemanticColors.textPrimary}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.receiptCard}>
        <View style={styles.storeHeader}>
          <View style={styles.storeBadge}>
            <Text style={styles.storeInitial}>
              {(receipt.store?.name ?? "B").slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={styles.storeBody}>
            <Text style={styles.storeName}>
              {receipt.store?.name ?? client.name}
            </Text>
            <Text style={styles.storeMeta}>
              {receipt.store?.commune ?? "Conakry"} ·{" "}
              {formatReceiptDate(receipt.created_at)}
            </Text>
          </View>
        </View>

        <View style={styles.separator} />

        <Text style={styles.orderNumber}>
          Commande #{receipt.order_id.slice(0, 8).toUpperCase()}
        </Text>

        {qrPayload ? (
          <View style={styles.qrWrapper}>
            <ReceiptQr value={qrPayload} />
            <Text style={styles.qrHint}>
              Présentez ce QR pour vérifier le reçu.
            </Text>
          </View>
        ) : null}

        {code ? (
          <Text style={styles.code} accessibilityLabel={`Code ${code}`}>
            {code}
          </Text>
        ) : (
          <Text style={styles.qrHint}>
            Aucun code de vérification pour cette commande.
          </Text>
        )}

        <View style={styles.separator} />

        {receipt.items.map((item) => (
          <View key={`${item.product_id}-${item.name}`} style={styles.lineRow}>
            <Text style={styles.lineName} numberOfLines={2}>
              {item.quantity} × {item.name}
            </Text>
            <Text style={styles.lineAmount}>
              {formatGnf(item.line_total_gnf as GnfAmount)}
            </Text>
          </View>
        ))}

        <View style={styles.separator} />

        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Sous-total</Text>
          <Text style={styles.totalValue}>
            {formatGnf(receipt.subtotal_gnf as GnfAmount)}
          </Text>
        </View>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Livraison</Text>
          <Text style={styles.totalValue}>
            {formatGnf(receipt.delivery_fee_gnf as GnfAmount)}
          </Text>
        </View>
        {receipt.payment_fee_gnf > 0 ? (
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Frais de paiement</Text>
            <Text style={styles.totalValue}>
              {formatGnf(receipt.payment_fee_gnf as GnfAmount)}
            </Text>
          </View>
        ) : null}
        <View style={[styles.totalRow, styles.grandTotal]}>
          <Text style={styles.grandTotalLabel}>Total</Text>
          <Text style={styles.grandTotalValue}>
            {formatGnf(receipt.total_gnf as GnfAmount)}
          </Text>
        </View>

        <View style={styles.separator} />

        <View style={styles.paymentRow}>
          <Ionicons
            name={
              receipt.payment_method === "cod"
                ? "cash-outline"
                : "phone-portrait-outline"
            }
            size={18}
            color={SemanticColors.primaryAction}
          />
          <Text style={styles.paymentMethod}>
            {receipt.payment_method === "cod"
              ? "Paiement à la livraison"
              : "Orange Money"}
          </Text>
        </View>
        <View
          style={[
            styles.paymentBadge,
            receipt.payment_status === "paid" ||
            receipt.payment_status === "cash_collected"
              ? styles.paymentBadgePaid
              : receipt.payment_status === "failed"
                ? styles.paymentBadgeFailed
                : styles.paymentBadgePending,
          ]}
        >
          <Text
            style={[
              styles.paymentBadgeText,
              receipt.payment_status === "paid" ||
              receipt.payment_status === "cash_collected"
                ? { color: SemanticColors.success }
                : receipt.payment_status === "failed"
                  ? { color: SemanticColors.error }
                  : { color: SemanticColors.warning },
            ]}
          >
            {paymentStatusLabel(receipt.payment_status)}
          </Text>
        </View>

        {receipt.payment_method === "cod" ? (
          <Text style={styles.cashNotice}>
            {receipt.payment_status === "cash_collected"
              ? "Le livreur a encaissé le montant à la livraison. Ce reçu fait foi."
              : "Ce reçu est émis dès la commande. Le paiement sera encaissé par le livreur à la réception, puis le reçu passera à « Encaissé » après confirmation serveur."}
          </Text>
        ) : null}

        {receipt.paid_at ? (
          <Text style={styles.paidAt}>
            Confirmé le {formatReceiptDate(receipt.paid_at)}
          </Text>
        ) : null}

        {receipt.provider_reference ? (
          <Text style={styles.paidAt}>
            Réf. transaction : {receipt.provider_reference}
          </Text>
        ) : null}

        <Text style={styles.legal}>
          Ce reçu est vérifiable par son code. Toute modification du montant ou
          du code est détectée par le serveur {client.name}.
        </Text>
      </View>

      {isPendingMobilePayment ? (
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() =>
            router.push(
              `/payment/mobile-money?orderId=${orderId}&total=${receipt.total_gnf}`,
            )
          }
        >
          <Text style={styles.primaryButtonText}>Payer maintenant</Text>
        </TouchableOpacity>
      ) : null}

      <TouchableOpacity style={styles.secondaryButton} onPress={shareReceipt}>
        <Ionicons
          name="share-outline"
          size={18}
          color={SemanticColors.secondaryActionText}
        />
        <Text style={styles.secondaryButtonText}>Partager le reçu</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.linkButton}
        onPress={() => router.push(`/orders/${orderId}`)}
      >
        <Text style={styles.linkButtonText}>Voir la commande</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: SemanticColors.backgroundSecondary },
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
    backgroundColor: SemanticColors.screenBackground,
    borderBottomWidth: 1,
    borderBottomColor: SemanticColors.borderDefault,
  },
  backButton: {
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
  receiptCard: {
    margin: Spacing.md,
    padding: Spacing.lg,
    borderRadius: BorderRadius.card,
    backgroundColor: SemanticColors.cardBackground,
    borderWidth: 1,
    borderColor: SemanticColors.cardBorder,
  },
  storeHeader: { flexDirection: "row", alignItems: "center", gap: Spacing.md },
  storeBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: SemanticColors.primaryBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  storeInitial: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    color: SemanticColors.primaryAction,
  },
  storeBody: { flex: 1 },
  storeName: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: SemanticColors.textPrimary,
  },
  storeMeta: {
    marginTop: 2,
    fontSize: FontSize.sm,
    color: SemanticColors.textSecondary,
  },
  separator: {
    height: 1,
    backgroundColor: SemanticColors.borderDefault,
    marginVertical: Spacing.md,
  },
  orderNumber: {
    fontSize: FontSize.sm,
    color: SemanticColors.textTertiary,
    textAlign: "center",
  },
  qrWrapper: { alignItems: "center", marginTop: Spacing.md },
  qrHint: {
    marginTop: Spacing.sm,
    fontSize: FontSize.sm,
    color: SemanticColors.textSecondary,
    textAlign: "center",
  },
  code: {
    marginTop: Spacing.md,
    textAlign: "center",
    fontSize: FontSize.lg,
    letterSpacing: 3,
    fontWeight: FontWeight.bold,
    color: SemanticColors.textPrimary,
  },
  lineRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: Spacing.xs,
    gap: Spacing.md,
  },
  lineName: {
    flex: 1,
    fontSize: FontSize.base,
    color: SemanticColors.textPrimary,
  },
  lineAmount: {
    fontSize: FontSize.base,
    color: SemanticColors.textSecondary,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 2,
  },
  totalLabel: {
    fontSize: FontSize.base,
    color: SemanticColors.textSecondary,
  },
  totalValue: {
    fontSize: FontSize.base,
    color: SemanticColors.textPrimary,
  },
  grandTotal: { marginTop: Spacing.sm },
  grandTotalLabel: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
    color: SemanticColors.textPrimary,
  },
  grandTotalValue: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
    color: SemanticColors.textPrimary,
  },
  paymentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  paymentMethod: {
    fontSize: FontSize.base,
    color: SemanticColors.textPrimary,
  },
  paymentBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.badge,
  },
  paymentBadgePaid: { backgroundColor: SemanticColors.successBackground },
  paymentBadgeFailed: { backgroundColor: SemanticColors.errorBackground },
  paymentBadgePending: { backgroundColor: SemanticColors.warningBackground },
  paymentBadgeText: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.semibold,
  },
  paidAt: {
    marginTop: Spacing.sm,
    fontSize: FontSize.sm,
    color: SemanticColors.textSecondary,
  },
  cashNotice: {
    marginTop: Spacing.sm,
    fontSize: FontSize.sm,
    lineHeight: 18,
    color: SemanticColors.textSecondary,
  },
  legal: {
    marginTop: Spacing.md,
    fontSize: FontSize.xs,
    lineHeight: 18,
    color: SemanticColors.textTertiary,
    textAlign: "center",
  },
  primaryButton: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.md,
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
    marginHorizontal: Spacing.md,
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
});
