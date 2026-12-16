"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { createSupabaseClient } from "@/lib/supabase";

interface Receipt {
  order_id: string;
  order_status: string;
  payment_status: string;
  payment_method: string;
  total_gnf: number;
  receipt_code: string | null;
  items: Array<{ name: string; quantity: number; line_total_gnf: number }>;
}

export default function OrderPage() {
  const params = useParams<{ id: string }>();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      const supabase = createSupabaseClient();
      const { data, error: rpcErr } = await supabase.rpc("get_order_receipt", {
        p_order_id: params.id,
      });
      if (rpcErr) {
        setError(rpcErr.message);
        setLoading(false);
        return;
      }
      const payload = (data as { receipt?: Receipt } | null)?.receipt;
      if (!payload) {
        setError("Reçu indisponible.");
        setLoading(false);
        return;
      }
      setReceipt(payload as Receipt);
      setLoading(false);
    };
    void load();
  }, [params.id]);

  if (loading) return <p className="p-6 text-sm text-slate-500">Chargement…</p>;
  if (error) return <p className="p-6 text-sm text-red-600">{error}</p>;
  if (!receipt) return null;

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-2">Commande confirmée</h1>
      <p className="text-sm text-slate-500 mb-4">
        Commande #{receipt.order_id.slice(0, 8)}
      </p>

      <div className="rounded-xl border border-slate-200 bg-white p-4 mb-4">
        <p>
          <strong>Statut :</strong> {receipt.order_status}
        </p>
        <p>
          <strong>Paiement :</strong> {receipt.payment_status} (
          {receipt.payment_method})
        </p>
        <p>
          <strong>Total :</strong> {receipt.total_gnf} GNF
        </p>
        {receipt.receipt_code && (
          <p>
            <strong>Code reçu :</strong> {receipt.receipt_code}
          </p>
        )}
      </div>

      <h2 className="text-lg font-semibold mb-2">Articles</h2>
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="border-b border-slate-200 text-left">
            <th className="py-2">Produit</th>
            <th className="py-2">Qté</th>
            <th className="py-2">Total</th>
          </tr>
        </thead>
        <tbody>
          {receipt.items.map((it, idx) => (
            <tr key={idx} className="border-b border-slate-100">
              <td className="py-2">{it.name}</td>
              <td className="py-2">{it.quantity}</td>
              <td className="py-2">{it.line_total_gnf}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-6">
        <a href="/" className="text-sm text-blue-600">
          ← Retour à la boutique
        </a>
      </div>
    </div>
  );
}
