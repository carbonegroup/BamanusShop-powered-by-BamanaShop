import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import { useAuthStore } from "@/store/authStore";
import {
  advanceDelivery,
  confirmCashCollection,
  fetchAssignedMissions,
  isBackendConfigured,
} from "@/api/courier";
import {
  canCollectCash,
  collectionAmount,
  deliveryStatusLabel,
  formatGnfAmount,
  isCashBlockingDelivery,
  maskPhone,
  missionAddress,
  nextCourierAction,
  shortOrderRef,
} from "@/features/courier/cod";
import type { CourierMission } from "@/features/courier/cod";

export default function CourierMissionsScreen() {
  const courierProfile = useAuthStore((state) => state.courierProfile);
  const [missions, setMissions] = useState<CourierMission[]>([]);
  const [loading, setLoading] = useState(isBackendConfigured);
  const [refreshing, setRefreshing] = useState(false);
  const [busyJobId, setBusyJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isBackendConfigured) {
      setLoading(false);
      return;
    }
    try {
      const data = await fetchAssignedMissions();
      setMissions(data);
      setError(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de charger les missions.",
      );
    }
  }, []);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const runAdvance = useCallback(
    async (mission: CourierMission, label: string) => {
      const action = nextCourierAction(mission.deliveryStatus);
      if (!action) return;
      setBusyJobId(mission.jobId);
      setNotice(null);
      try {
        await advanceDelivery(mission.jobId, action.status);
        setNotice(`${label} : ${shortOrderRef(mission.orderId)}`);
        await load();
      } catch (cause) {
        setError(
          cause instanceof Error ? cause.message : "Mise à jour impossible.",
        );
      } finally {
        setBusyJobId(null);
      }
    },
    [load],
  );

  const runCollection = useCallback(
    async (mission: CourierMission, amountGnf: number) => {
      setBusyJobId(mission.jobId);
      setNotice(null);
      try {
        const result = await confirmCashCollection(mission.jobId, amountGnf);
        setNotice(
          result.alreadyConfirmed
            ? "Encaissement déjà confirmé."
            : `Encaissement confirmé : ${formatGnfAmount(result.collectedGnf)}. Reçu mis à jour.`,
        );
        await load();
      } catch (cause) {
        setError(
          cause instanceof Error ? cause.message : "Encaissement impossible.",
        );
      } finally {
        setBusyJobId(null);
      }
    },
    [load],
  );

  const askCollection = useCallback(
    (mission: CourierMission) => {
      const check = canCollectCash(mission);
      if (!check.allowed) {
        setError(check.reason);
        return;
      }
      Alert.alert(
        "Confirmer l'encaissement",
        `Vous déclarez avoir reçu ${formatGnfAmount(check.amountGnf)} en espèces pour la commande ${shortOrderRef(mission.orderId)}. Cette action clôture la livraison et engage votre responsabilité.`,
        [
          { text: "Annuler", style: "cancel" },
          {
            text: "Confirmer",
            onPress: () => void runCollection(mission, check.amountGnf),
          },
        ],
      );
    },
    [runCollection],
  );

  const renderActions = (mission: CourierMission) => {
    const action = nextCourierAction(mission.deliveryStatus);
    const busy = busyJobId === mission.jobId;

    if (isCashBlockingDelivery(mission)) {
      const amountGnf = collectionAmount(mission);
      return (
        <TouchableOpacity
          style={[styles.primaryButton, busy && styles.buttonDisabled]}
          disabled={busy}
          onPress={() => askCollection(mission)}
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="cash-outline" size={18} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>
                Encaisser {formatGnfAmount(amountGnf)} et livrer
              </Text>
            </>
          )}
        </TouchableOpacity>
      );
    }

    if (!action) return null;

    const isConfirmation = action.status === "delivered";
    return (
      <TouchableOpacity
        style={[styles.primaryButton, busy && styles.buttonDisabled]}
        disabled={busy}
        onPress={() => {
          if (!isConfirmation) {
            void runAdvance(mission, action.label);
            return;
          }
          Alert.alert(
            "Confirmer la livraison",
            `La commande ${shortOrderRef(mission.orderId)} a été remise au client.`,
            [
              { text: "Annuler", style: "cancel" },
              {
                text: "Confirmer",
                onPress: () => void runAdvance(mission, action.label),
              },
            ],
          );
        }}
      >
        {busy ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.primaryButtonText}>{action.label}</Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.header}>
          <Text style={styles.eyebrow}>ESPACE LIVREUR</Text>
          <Text style={styles.title}>Missions de livraison</Text>
          <Text style={styles.subtitle}>
            Véhicule : {courierProfile?.vehicle_type ?? "non renseigné"}
          </Text>
          <Text style={styles.subtitle}>
            Statut du profil : {courierProfile?.status ?? "non disponible"}
          </Text>
        </View>

        {!isBackendConfigured ? (
          <View style={styles.notice}>
            <Ionicons name="cloud-offline-outline" size={28} color="#2563EB" />
            <Text style={styles.noticeTitle}>Missions non connectées</Text>
            <Text style={styles.noticeBody}>
              Le backend n'est pas configuré sur cet appareil. Aucune mission
              fictive n'est affichée : renseignez SUPABASE_URL et
              SUPABASE_ANON_KEY pour recevoir de vraies affectations.
            </Text>
          </View>
        ) : null}

        {notice ? (
          <View style={styles.successBanner}>
            <Ionicons
              name="checkmark-circle-outline"
              size={18}
              color="#047857"
            />
            <Text style={styles.successText}>{notice}</Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={() => setError(null)}>
              <Text style={styles.errorDismiss}>Fermer</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color="#2563EB" />
            <Text style={styles.loadingText}>Chargement des missions…</Text>
          </View>
        ) : null}

        {!loading && isBackendConfigured && missions.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="bicycle-outline" size={28} color="#94A3B8" />
            <Text style={styles.emptyTitle}>Aucune mission assignée</Text>
            <Text style={styles.emptyBody}>
              Les courses apparaissent ici dès qu'un administrateur vous affecte
              une livraison. Tirez vers le bas pour actualiser.
            </Text>
          </View>
        ) : null}

        {missions.map((mission) => {
          return (
            <View key={mission.jobId} style={styles.card}>
              <View style={styles.cardHeader}>
                <View>
                  <Text style={styles.cardRef}>
                    {shortOrderRef(mission.orderId)}
                  </Text>
                  <Text style={styles.cardMeta}>
                    {mission.paymentMethod === "cod"
                      ? "Paiement à la livraison"
                      : "Payé en ligne"}
                  </Text>
                </View>
                <View style={styles.statusBadge}>
                  <Text style={styles.statusBadgeText}>
                    {deliveryStatusLabel(mission.deliveryStatus)}
                  </Text>
                </View>
              </View>

              <Text style={styles.amount}>
                {formatGnfAmount(collectionAmount(mission))}
              </Text>
              <Text style={styles.amountHint}>
                {mission.paymentMethod === "cod"
                  ? "Montant à encaisser auprès du client"
                  : "Aucun encaissement : commande déjà réglée"}
              </Text>

              <View style={styles.addressRow}>
                <Ionicons name="location-outline" size={16} color="#64748B" />
                <Text style={styles.addressText}>
                  {missionAddress(mission)}
                </Text>
              </View>
              <View style={styles.addressRow}>
                <Ionicons name="call-outline" size={16} color="#64748B" />
                <Text style={styles.addressText}>
                  {maskPhone(mission.dropoffPhone)}
                </Text>
              </View>

              {renderActions(mission)}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  content: { padding: 20, paddingBottom: 48 },
  header: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E2E8F0",
    borderRadius: 14,
    borderWidth: 1,
    padding: 20,
  },
  eyebrow: {
    color: "#2563EB",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  title: {
    color: "#0F172A",
    fontSize: 22,
    fontWeight: "700",
    marginTop: 8,
  },
  subtitle: { color: "#64748B", fontSize: 13, marginTop: 6 },
  notice: {
    alignItems: "flex-start",
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 16,
    padding: 18,
  },
  noticeTitle: {
    color: "#1E3A8A",
    fontSize: 16,
    fontWeight: "700",
    marginTop: 10,
  },
  noticeBody: {
    color: "#334155",
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
  },
  successBanner: {
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    marginTop: 16,
    padding: 14,
  },
  successText: { color: "#047857", flex: 1, fontSize: 13, lineHeight: 19 },
  errorBanner: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 16,
    padding: 14,
  },
  errorText: { color: "#B91C1C", fontSize: 13, lineHeight: 19 },
  errorDismiss: {
    color: "#B91C1C",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 8,
    textDecorationLine: "underline",
  },
  loading: { alignItems: "center", marginTop: 24 },
  loadingText: { color: "#64748B", fontSize: 13, marginTop: 8 },
  empty: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderColor: "#E2E8F0",
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 16,
    padding: 24,
  },
  emptyTitle: {
    color: "#0F172A",
    fontSize: 16,
    fontWeight: "700",
    marginTop: 10,
  },
  emptyBody: {
    color: "#64748B",
    fontSize: 13,
    lineHeight: 20,
    marginTop: 6,
    textAlign: "center",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E2E8F0",
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 16,
    padding: 18,
  },
  cardHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  cardRef: { color: "#0F172A", fontSize: 16, fontWeight: "700" },
  cardMeta: { color: "#64748B", fontSize: 12, marginTop: 4 },
  statusBadge: {
    backgroundColor: "#EFF6FF",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusBadgeText: { color: "#1D4ED8", fontSize: 11, fontWeight: "700" },
  amount: {
    color: "#0F172A",
    fontSize: 24,
    fontWeight: "700",
    marginTop: 14,
  },
  amountHint: { color: "#64748B", fontSize: 12, marginTop: 2 },
  addressRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
  },
  addressText: { color: "#475569", flex: 1, fontSize: 13, lineHeight: 19 },
  primaryButton: {
    alignItems: "center",
    backgroundColor: "#2563EB",
    borderRadius: 12,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    marginTop: 16,
    minHeight: 48,
    paddingHorizontal: 16,
  },
  buttonDisabled: { opacity: 0.6 },
  primaryButtonText: {
    color: "#FFFFFF",
    flexShrink: 1,
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
  },
});
