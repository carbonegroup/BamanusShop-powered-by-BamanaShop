"use client";

import { useEffect, useState } from "react";
import { createSupabaseClient } from "@/lib/supabase";

interface Product {
  id: string;
  name: string;
  price_gnf: number;
  status: string;
  sku: string | null;
}

interface Category {
  id: string;
  name: string;
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sku, setSku] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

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

    setStoreId(store.id);

    const { data: prods, error: pErr } = await supabase
      .from("products")
      .select("id,name,price_gnf,status,sku")
      .eq("store_id", store.id)
      .order("created_at", { ascending: false });

    if (pErr) {
      setError(pErr.message);
      setLoading(false);
      return;
    }
    setProducts((prods as Product[]) ?? []);

    const { data: cats } = await supabase
      .from("categories")
      .select("id,name")
      .eq("is_active", true)
      .order("name");

    setCategories((cats as Category[]) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!storeId) {
      setFormError("Boutique introuvable.");
      return;
    }
    const priceNum = Number(price);
    if (!name.trim() || !Number.isInteger(priceNum) || priceNum < 0) {
      setFormError("Nom et prix (entier GNF) requis.");
      return;
    }
    if (!categoryId) {
      setFormError("Catégorie requise.");
      return;
    }

    setSubmitting(true);
    const supabase = createSupabaseClient();
    const { error: insertError } = await supabase.from("products").insert({
      store_id: storeId,
      category_id: categoryId,
      name: name.trim(),
      price_gnf: priceNum,
      sku: sku.trim() || null,
      status: "draft",
    });

    setSubmitting(false);
    if (insertError) {
      setFormError(insertError.message);
      return;
    }

    setName("");
    setPrice("");
    setSku("");
    setCategoryId("");
    setShowForm(false);
    await load();
  };

  if (loading) return <p className="p-6 text-sm text-slate-500">Chargement…</p>;
  if (error) return <p className="p-6 text-sm text-red-600">{error}</p>;

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Produits</h1>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="rounded-md bg-slate-900 text-white px-3 py-1.5 text-sm"
        >
          {showForm ? "Annuler" : "Nouveau produit"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="mb-6 rounded-xl border border-slate-200 bg-white p-4 space-y-3"
        >
          <div>
            <label className="block text-sm font-medium">Nom</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Prix (GNF)</label>
            <input
              type="number"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Catégorie</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
              required
            >
              <option value="">— choisir —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium">SKU (optionnel)</label>
            <input
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2"
            />
          </div>
          {formError && <p className="text-sm text-red-600">{formError}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="rounded-md bg-slate-900 text-white px-3 py-1.5 text-sm disabled:opacity-50"
          >
            {submitting ? "Création…" : "Créer (brouillon)"}
          </button>
        </form>
      )}

      {products.length === 0 ? (
        <p className="text-sm text-slate-500">
          Aucun produit. Créez-en un pour commencer.
        </p>
      ) : (
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-left">
              <th className="py-2">Nom</th>
              <th className="py-2">SKU</th>
              <th className="py-2">Prix (GNF)</th>
              <th className="py-2">Statut</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-b border-slate-100">
                <td className="py-2">{p.name}</td>
                <td className="py-2 text-slate-500">{p.sku ?? "—"}</td>
                <td className="py-2">{p.price_gnf}</td>
                <td className="py-2">{p.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
