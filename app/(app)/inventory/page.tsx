'use client'

import { createClient } from '@/lib/supabase/client'
import { formatQuantity } from '@/lib/utils/units'
import { AlertCircle, Package, Plus } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'

type InventoryItem = {
  id: string
  name: string
  category: string
  current_quantity: number
  unit: 'kg' | 'g' | 'L' | 'ml' | 'pieces' | 'packs'
  low_stock_threshold: number
  is_consumable: boolean
}

export default function InventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([])
  const [filter, setFilter] = useState<'all' | 'low'>('all')
  const [loading, setLoading] = useState(true)
  const supabase = createClient()

  useEffect(() => {
    fetchInventory()
  }, [])

  async function fetchInventory() {
    const { data } = await supabase
      .from('inventory_items')
      .select('*')
      .order('name')

    if (data) {
      setItems(data)
    }
    setLoading(false)
  }

  const filteredItems = items.filter(item => {
    if (filter === 'low') {
      return item.is_consumable && item.current_quantity <= item.low_stock_threshold
    }
    return true
  })

  const lowStockCount = items.filter(
    item => item.is_consumable && item.current_quantity <= item.low_stock_threshold
  ).length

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
        <h1 className="text-2xl font-semibold">Inventory</h1>
        <Link
          href="/inventory/add"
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
          All Items
        </button>
        <button
          onClick={() => setFilter('low')}
          className={`flex-1 py-2 px-4 rounded-2xl border-2 font-medium text-sm transition-all relative ${
            filter === 'low'
              ? 'bg-foreground text-background border-foreground'
              : 'bg-background text-foreground border-border'
          }`}
        >
          Low Stock
          {lowStockCount > 0 && (
            <span className="absolute -top-1 -right-1 w-5 h-5 bg-orange-500 text-white text-xs rounded-full flex items-center justify-center">
              {lowStockCount}
            </span>
          )}
        </button>
      </div>

      {/* Inventory List */}
      {filteredItems.length === 0 ? (
        <div className="bg-muted border-2 border-border p-6 rounded-3xl text-center">
          <Package size={32} className="mx-auto mb-2 text-foreground/40" />
          <p className="text-foreground/60">
            {filter === 'low' ? 'No low stock items' : 'No inventory items yet'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const isLowStock = item.is_consumable && item.current_quantity <= item.low_stock_threshold
            return (
              <Link
                key={item.id}
                href={`/inventory/${item.id}`}
                className="block bg-card border-2 border-border rounded-3xl p-4 active:scale-[0.98] transition-transform"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{item.name}</span>
                      {isLowStock && (
                        <AlertCircle size={16} className="text-orange-500" />
                      )}
                    </div>
                    <div className="text-sm text-foreground/60 capitalize">
                      {item.category}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className={`font-semibold ${isLowStock ? 'text-orange-500' : ''}`}>
                      {formatQuantity(item.current_quantity, item.unit)}
                    </div>
                    {item.is_consumable && (
                      <div className="text-xs text-foreground/40">
                        Min: {formatQuantity(item.low_stock_threshold, item.unit)}
                      </div>
                    )}
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
