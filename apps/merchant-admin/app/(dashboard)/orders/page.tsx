"use client";

import { useEffect, useState } from "react";
import { createSupabaseClient } from "@/lib/supabase";

interface Order {
  id: string;
  status: string;
  payment_status: string;
  total_gnf: number;
  created_at: string;
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      const supabase = createSupabaseClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const user = sessionData.session?.user;
      if (!user) {
        setLoading(false);
        return;
      }

      const { data: seller } = await supabase
        .from("seller_profiles")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!seller) {
        setError("Profil vendeur introuvable.");
        setLoading(false);
        return;
      }

      const { data: store } = await supabase
        .from("stores")
        .select("id")
        .eq("seller_id", seller.id)
        .maybeSingle();

      if (!store) {
        setError("Boutique introuvable.");
        setLoading(false);
        return;
      }

      const { data, error: oErr } = await supabase
        .from("orders")
        .select("id,status,payment_status,total_gnf,created_at")
        .eq("store_id", store.id)
        .order("created_at", { ascending: false });

      if (oErr) {
        setError(oErr.message);
        setLoading(false);
        return;
      }
      setOrders((data as Order[]) ?? []);
      setLoading(false);
    };

    void load();
  }, []);

  if (loading) return <p className="p-6 text-sm text-slate-500">Chargement…</p>;
  if (error) return <p className="p-6 text-sm text-red-600">{error}</p>;

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Commandes</h1>
      {orders.length === 0 ? (
        <p className="text-sm text-slate-500">Aucune commande.</p>
      ) : (
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-left">
              <th className="py-2">Commande</th>
              <th className="py-2">Statut</th>
              <th className="py-2">Paiement</th>
              <th className="py-2">Total (GNF)</th>
              <th className="py-2">Date</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-b border-slate-100">
                <td className="py-2 font-mono text-xs">{o.id.slice(0, 8)}</td>
                <td className="py-2">{o.status}</td>
                <td className="py-2">{o.payment_status}</td>
                <td className="py-2">{o.total_gnf}</td>
                <td className="py-2 text-slate-500">
                  {new Date(o.created_at).toLocaleString("fr-FR")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
