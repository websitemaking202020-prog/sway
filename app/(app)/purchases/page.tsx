'use client'

import ConfirmDialog from '@/components/confirm-dialog'
import { createClient } from '@/lib/supabase/client'
import { formatCurrency, formatDateShort } from '@/lib/utils'
import { Plus, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'

type Purchase = {
  id: string
  item_name: string
  category: string
  quantity: number
  unit: string
  cost: number
  purchase_type: 'inventory' | 'expense'
  created_at: string
}

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [filter, setFilter] = useState<'all' | 'inventory' | 'expense'>('all')
  const [loading, setLoading] = useState(true)
  const [purchaseToDelete, setPurchaseToDelete] = useState<Purchase | null>(null)
  const supabase = createClient()

  useEffect(() => {
    fetchPurchases()
  }, [])

  async function fetchPurchases() {
    const { data } = await supabase
      .from('purchases')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50)

    if (data) {
      setPurchases(data)
    }
    setLoading(false)
  }

  async function deletePurchase() {
    if (!purchaseToDelete) return

    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.rpc('delete_purchase', {
      p_purchase_id: purchaseToDelete.id,
      p_user_id: user?.id ?? null,
    })

    setPurchaseToDelete(null)

    if (error) {
      alert(error.message || 'Could not delete purchase')
      return
    }

    fetchPurchases()
  }

  const filteredPurchases = purchases.filter(p => {
    if (filter === 'all') return true
    return p.purchase_type === filter
  })

  const totalSpent = filteredPurchases.reduce((sum, p) => sum + Number(p.cost), 0)

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-foreground/60">Loading...</div>
      </div>
    )
  }

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <div className="pt-2 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Purchases</h1>
        <Link
          href="/purchases/add"
          className="w-10 h-10 rounded-full bg-foreground text-background flex items-center justify-center active:scale-95 transition-transform"
        >
          <Plus size={20} />
        </Link>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2">
        <button
          onClick={() => setFilter('all')}
          className={`flex-1 py-2 px-4 rounded-2xl border-2 font-medium text-sm transition-all ${
            filter === 'all'
              ? 'bg-foreground text-background border-foreground'
              : 'bg-background text-foreground border-border'
          }`}
        >
          All
        </button>
        <button
          onClick={() => setFilter('inventory')}
          className={`flex-1 py-2 px-4 rounded-2xl border-2 font-medium text-sm transition-all ${
            filter === 'inventory'
              ? 'bg-foreground text-background border-foreground'
              : 'bg-background text-foreground border-border'
          }`}
        >
          Inventory
        </button>
        <button
          onClick={() => setFilter('expense')}
          className={`flex-1 py-2 px-4 rounded-2xl border-2 font-medium text-sm transition-all ${
            filter === 'expense'
              ? 'bg-foreground text-background border-foreground'
              : 'bg-background text-foreground border-border'
          }`}
        >
          Expenses
        </button>
      </div>

      {/* Total */}
      <div className="bg-card border-2 border-border rounded-3xl p-4">
        <div className="text-sm text-foreground/60 mb-1">
          Total {filter !== 'all' ? filter : 'spent'}
        </div>
        <div className="text-2xl font-semibold">{formatCurrency(totalSpent)}</div>
      </div>

      {/* Purchases List */}
      {filteredPurchases.length === 0 ? (
        <div className="bg-muted border-2 border-border p-6 rounded-3xl text-center">
          <p className="text-foreground/60">No purchases recorded yet</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPurchases.map((purchase) => (
            <div
              key={purchase.id}
              className="bg-card border-2 border-border rounded-3xl p-4"
            >
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="font-medium">{purchase.item_name}</div>
                  <div className="text-sm text-foreground/60 capitalize">
                    {purchase.category}
                    {purchase.purchase_type === 'expense' && ' • Expense'}
                  </div>
                </div>
                <div className="text-right flex items-start gap-3">
                  <div className="font-semibold">{formatCurrency(purchase.cost)}</div>
                  <button
                    onClick={() => setPurchaseToDelete(purchase)}
                    aria-label={`Delete ${purchase.item_name}`}
                    className="w-9 h-9 rounded-xl border-2 border-red-200 bg-red-50 text-red-600 flex items-center justify-center active:scale-95 transition-transform shrink-0"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between text-sm text-foreground/60">
                <span>
                  {purchase.quantity} {purchase.unit}
                </span>
                <span>{formatDateShort(purchase.created_at)}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!purchaseToDelete}
        title="Delete purchase?"
        message={`${
          purchaseToDelete?.item_name ?? 'This purchase'
        } will be removed. ${
          purchaseToDelete?.purchase_type === 'inventory'
            ? 'Stock will be reversed.'
            : ''
        } This cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={deletePurchase}
        onCancel={() => setPurchaseToDelete(null)}
      />
    </div>
  )
}
