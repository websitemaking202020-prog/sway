'use client'

import { createClient } from '@/lib/supabase/client'
import { formatCurrency, formatDateShort } from '@/lib/utils'
import { Plus } from 'lucide-react'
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
                <div className="text-right">
                  <div className="font-semibold">{formatCurrency(purchase.cost)}</div>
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
    </div>
  )
}
