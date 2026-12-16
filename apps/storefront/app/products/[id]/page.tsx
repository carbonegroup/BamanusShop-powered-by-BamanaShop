"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { createSupabaseClient } from "@/lib/supabase";
import { useCart } from "@/hooks/useCart";

interface Product {
  id: string;
  name: string;
  description: string | null;
  price_gnf: number;
  store_id: string;
  sku: string | null;
}

export default function ProductPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { addItem } = useCart();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      const supabase = createSupabaseClient();
      const { data, error: pErr } = await supabase
        .from("products")
        .select("id,name,description,price_gnf,store_id,sku")
        .eq("id", params.id)
        .eq("status", "active")
        .maybeSingle();

      if (pErr) {
        setError(pErr.message);
        setLoading(false);
        return;
      }
      if (!data) {
        setError("Produit introuvable.");
        setLoading(false);
        return;
      }
      setProduct(data as Product);
      setLoading(false);
    };
    void load();
  }, [params.id]);

  if (loading) return <p className="p-6 text-sm text-slate-500">Chargement…</p>;
  if (error) return <p className="p-6 text-sm text-red-600">{error}</p>;
  if (!product) return null;

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <button
        onClick={() => router.back()}
        className="text-sm text-slate-500 mb-4"
      >
        ← Retour
      </button>
      <h1 className="text-2xl font-bold">{product.name}</h1>
      {product.sku && (
        <p className="text-xs text-slate-500 mt-1">SKU: {product.sku}</p>
      )}
      <p className="text-xl text-slate-700 mt-2">{product.price_gnf} GNF</p>
      {product.description && (
        <p className="text-slate-600 mt-4">{product.description}</p>
      )}

      <div className="mt-6 flex items-center gap-3">
        <input
          type="number"
          min={1}
          value={qty}
          onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
          className="w-20 rounded-md border border-slate-300 px-3 py-2"
        />
        <button
          type="button"
          onClick={() =>
            addItem(
              {
                productId: product.id,
                name: product.name,
                priceGnf: product.price_gnf,
              },
              qty,
            )
          }
          className="rounded-md bg-slate-900 text-white px-4 py-2 text-sm"
        >
          Ajouter au panier
        </button>
      </div>

      <div className="mt-6">
        <Link href="/cart" className="text-sm text-blue-600">
          Voir le panier →
        </Link>
      </div>
    </div>
  );
}
