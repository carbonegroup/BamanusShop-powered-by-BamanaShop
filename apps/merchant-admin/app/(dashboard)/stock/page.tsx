"use client";

import { useEffect, useState } from "react";
import { createSupabaseClient } from "@/lib/supabase";

interface StockRow {
  productId: string;
  name: string;
  stock: number;
}

export default function StockPage() {
  const [rows, setRows] = useState<StockRow[]>([]);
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

      const { data: products } = await supabase
        .from("products")
        .select("id,name")
        .eq("store_id", store.id);

      const { data: movements } = await supabase
        .from("inventory_movements")
        .select("product_id,quantity_delta");

      const stockMap = new Map<string, number>();
      for (const m of movements ?? []) {
        const cur = stockMap.get(m.product_id) ?? 0;
        stockMap.set(m.product_id, cur + m.quantity_delta);
      }

      const result: StockRow[] = (products ?? []).map(
        (p: { id: string; name: string }) => ({
          productId: p.id,
          name: p.name,
          stock: stockMap.get(p.id) ?? 0,
        }),
      );

      setRows(result);
      setLoading(false);
    };

    void load();
  }, []);

  if (loading) return <p className="p-6 text-sm text-slate-500">Chargement…</p>;
  if (error) return <p className="p-6 text-sm text-red-600">{error}</p>;

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Stock</h1>
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">Aucun produit.</p>
      ) : (
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-left">
              <th className="py-2">Produit</th>
              <th className="py-2">Stock disponible</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.productId} className="border-b border-slate-100">
                <td className="py-2">{r.name}</td>
                <td className="py-2">{r.stock}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
