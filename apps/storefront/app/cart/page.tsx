"use client";

import Link from "next/link";
import { useCart } from "@/hooks/useCart";

export default function CartPage() {
  const { items, updateQuantity, removeItem, totalGnf } = useCart();

  if (items.length === 0) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <h1 className="text-2xl font-bold mb-4">Panier</h1>
        <p className="text-sm text-slate-500">Votre panier est vide.</p>
        <Link href="/" className="text-sm text-blue-600 mt-4 inline-block">
          ← Continuer les achats
        </Link>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">Panier</h1>
      <table className="w-full text-sm border-collapse mb-4">
        <thead>
          <tr className="border-b border-slate-200 text-left">
            <th className="py-2">Produit</th>
            <th className="py-2">Prix</th>
            <th className="py-2">Qté</th>
            <th className="py-2">Total</th>
            <th className="py-2"></th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.productId} className="border-b border-slate-100">
              <td className="py-2">{i.name}</td>
              <td className="py-2">{i.priceGnf}</td>
              <td className="py-2">
                <input
                  type="number"
                  min={1}
                  value={i.quantity}
                  onChange={(e) =>
                    updateQuantity(i.productId, Number(e.target.value))
                  }
                  className="w-16 rounded-md border border-slate-300 px-2 py-1"
                />
              </td>
              <td className="py-2">{i.priceGnf * i.quantity}</td>
              <td className="py-2">
                <button
                  onClick={() => removeItem(i.productId)}
                  className="text-red-600 text-xs"
                >
                  Retirer
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-lg font-bold mb-4">Total : {totalGnf} GNF</p>
      <Link
        href="/checkout"
        className="rounded-md bg-slate-900 text-white px-4 py-2 text-sm"
      >
        Passer la commande
      </Link>
    </div>
  );
}
