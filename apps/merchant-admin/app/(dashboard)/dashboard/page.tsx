"use client";

import { useEffect, useState } from "react";
import { createSupabaseClient } from "@/lib/supabase";

export default function MerchantDashboardPage() {
  const [storeName, setStoreName] = useState<string | null>(null);
  const [productCount, setProductCount] = useState<number>(0);
  const [orderCount, setOrderCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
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
        setError("Aucun profil vendeur trouvé.");
        setLoading(false);
        return;
      }

      const { data: store } = await supabase
        .from("stores")
        .select("id,name")
        .eq("seller_id", seller.id)
        .maybeSingle();

      if (!store) {
        setError("Aucune boutique trouvée.");
        setLoading(false);
        return;
      }

      setStoreName(store.name);

      const { count: pc } = await supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("store_id", store.id);

      const { count: oc } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("store_id", store.id);

      setProductCount(pc ?? 0);
      setOrderCount(oc ?? 0);
      setLoading(false);
    };

    void load();
  }, []);

  if (loading) return <p className="p-6 text-sm text-slate-500">Chargement…</p>;
  if (error) return <p className="p-6 text-sm text-red-600">{error}</p>;

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-2">Tableau de bord marchand</h1>
      <p className="text-slate-600 mb-6">
        Boutique : <strong>{storeName}</strong>
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">Produits</p>
          <p className="text-2xl font-bold">{productCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-sm text-slate-500">Commandes</p>
          <p className="text-2xl font-bold">{orderCount}</p>
        </div>
      </div>
    </div>
  );
}
