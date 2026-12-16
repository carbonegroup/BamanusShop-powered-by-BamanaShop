"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createSupabaseClient } from "@/lib/supabase";

interface Product {
  id: string;
  name: string;
  price_gnf: number;
  store_id: string;
}

interface Category {
  id: string;
  name: string;
  slug: string;
}

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      const supabase = createSupabaseClient();

      const { data: prods, error: pErr } = await supabase
        .from("products")
        .select("id,name,price_gnf,store_id")
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(40);

      if (pErr) {
        setError(pErr.message);
        setLoading(false);
        return;
      }
      setProducts((prods as Product[]) ?? []);

      const { data: cats } = await supabase
        .from("categories")
        .select("id,name,slug")
        .eq("is_active", true)
        .order("display_order");

      setCategories((cats as Category[]) ?? []);
      setLoading(false);
    };

    void load();
  }, []);

  const filtered = search.trim()
    ? products.filter((p) =>
        p.name.toLowerCase().includes(search.trim().toLowerCase()),
      )
    : products;

  if (loading) return <p className="p-6 text-sm text-slate-500">Chargement…</p>;
  if (error) return <p className="p-6 text-sm text-red-600">{error}</p>;

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <header className="mb-6">
        <h1 className="text-3xl font-bold">Boutique</h1>
        <p className="text-slate-600">Découvrez nos produits.</p>
      </header>

      <div className="mb-4 flex flex-wrap gap-2">
        {categories.map((c) => (
          <span
            key={c.id}
            className="rounded-full border border-slate-200 px-3 py-1 text-sm"
          >
            {c.name}
          </span>
        ))}
      </div>

      <input
        type="search"
        placeholder="Rechercher un produit…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="mb-6 w-full rounded-md border border-slate-300 px-3 py-2"
      />

      {filtered.length === 0 ? (
        <p className="text-sm text-slate-500">Aucun produit.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {filtered.map((p) => (
            <Link
              key={p.id}
              href={`/products/${p.id}`}
              className="rounded-xl border border-slate-200 bg-white p-4 hover:shadow-sm"
            >
              <h2 className="font-semibold">{p.name}</h2>
              <p className="text-slate-600 mt-1">{p.price_gnf} GNF</p>
            </Link>
          ))}
        </div>
      )}

      <div className="mt-8">
        <Link
          href="/cart"
          className="rounded-md bg-slate-900 text-white px-4 py-2 text-sm"
        >
          Voir le panier
        </Link>
      </div>
    </div>
  );
}
