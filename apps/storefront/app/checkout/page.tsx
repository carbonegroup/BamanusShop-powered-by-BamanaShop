"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import { useCart } from "@/hooks/useCart";

export default function CheckoutPage() {
  const router = useRouter();
  const { items, clear, totalGnf } = useCart();
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [commune, setCommune] = useState("");
  const [quartier, setQuartier] = useState("");
  const [phone, setPhone] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "orange_money">(
    "cod",
  );

  useEffect(() => {
    const init = async () => {
      if (!isSupabaseConfigured()) {
        setLoading(false);
        return;
      }
      const supabase = createSupabaseClient();
      const { data } = await supabase.auth.getSession();
      setSessionUserId(data.session?.user.id ?? null);
      setLoading(false);
    };
    void init();
  }, []);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isSupabaseConfigured()) {
      setError("Supabase non configuré.");
      return;
    }
    if (!sessionUserId) {
      setError("Vous devez être connecté pour commander.");
      return;
    }
    if (items.length === 0) {
      setError("Panier vide.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createSupabaseClient();

      // Récupérer les store_id des produits.
      const { data: prods, error: pErr } = await supabase
        .from("products")
        .select("id,store_id")
        .in(
          "id",
          items.map((i) => i.productId),
        );

      if (pErr) throw pErr;

      const storeIds = new Set(
        (prods ?? []).map((p: { store_id: string }) => p.store_id),
      );
      if (storeIds.size !== 1) {
        throw new Error(
          "Le panier doit contenir des produits d'une seule boutique.",
        );
      }
      const storeId = [...storeIds][0];

      // Créer l'adresse de livraison.
      const { data: addr, error: aErr } = await supabase
        .from("addresses")
        .insert({
          user_id: sessionUserId,
          commune,
          quartier,
          phone,
          is_default: false,
        })
        .select("id")
        .single();

      if (aErr) throw aErr;

      // Créer la commande côté serveur.
      const { data, error: rpcErr } = await supabase.rpc("place_order", {
        p_store_id: storeId,
        p_delivery_address_id: addr.id,
        p_payment_method: paymentMethod,
        p_items: items.map((i) => ({
          product_id: i.productId,
          quantity: i.quantity,
        })),
        p_idempotency_key: `web-${sessionUserId}-${Date.now()}`,
      });

      if (rpcErr) throw rpcErr;

      const row = Array.isArray(data) ? data[0] : data;
      if (!row?.o_order_id) {
        throw new Error("Commande non confirmée par le serveur.");
      }

      clear();
      router.push(`/orders/${row.o_order_id}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erreur lors de la commande.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <p className="p-6 text-sm text-slate-500">Chargement…</p>;

  if (!sessionUserId) {
    return (
      <div className="p-6 max-w-md mx-auto">
        <h1 className="text-2xl font-bold mb-4">Checkout</h1>
        <p className="text-sm text-slate-600 mb-4">
          Vous devez être connecté pour passer commande.
        </p>
        <a
          href="/login"
          className="rounded-md bg-slate-900 text-white px-4 py-2 text-sm"
        >
          Se connecter
        </a>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="p-6 max-w-md mx-auto">
        <h1 className="text-2xl font-bold mb-4">Checkout</h1>
        <p className="text-sm text-slate-500">Panier vide.</p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-md mx-auto">
      <h1 className="text-2xl font-bold mb-4">Checkout</h1>
      <p className="text-sm text-slate-600 mb-4">Total : {totalGnf} GNF</p>

      <form onSubmit={handleCheckout} className="space-y-3">
        <input
          placeholder="Commune"
          value={commune}
          onChange={(e) => setCommune(e.target.value)}
          className="w-full rounded-md border border-slate-300 px-3 py-2"
          required
        />
        <input
          placeholder="Quartier"
          value={quartier}
          onChange={(e) => setQuartier(e.target.value)}
          className="w-full rounded-md border border-slate-300 px-3 py-2"
          required
        />
        <input
          placeholder="Téléphone (+224...)"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full rounded-md border border-slate-300 px-3 py-2"
          required
        />
        <select
          value={paymentMethod}
          onChange={(e) =>
            setPaymentMethod(e.target.value as "cod" | "orange_money")
          }
          className="w-full rounded-md border border-slate-300 px-3 py-2"
        >
          <option value="cod">Paiement à la livraison (COD)</option>
          <option value="orange_money">Orange Money</option>
        </select>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-md bg-slate-900 text-white px-4 py-2 text-sm disabled:opacity-50"
        >
          {submitting ? "Commande en cours…" : "Confirmer la commande"}
        </button>
      </form>
    </div>
  );
}
