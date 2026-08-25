'use client'

import { createClient } from '@/lib/supabase/client'
import type { Unit } from '@/lib/utils/units'
import { ArrowLeft } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

export default function AddInventoryPage() {
  const [name, setName] = useState('')
  const [category, setCategory] = useState('fruits')
  const [unit, setUnit] = useState<Unit>('kg')
  const [quantity, setQuantity] = useState('0')
  const [lowStock, setLowStock] = useState('')
  const [supplier, setSupplier] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  const categories = ['fruits', 'ingredients', 'packaging', 'supplies', 'equipment', 'other']
  const units: Unit[] = ['kg', 'g', 'L', 'ml', 'pieces', 'packs']

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)

    try {
      const { error } = await supabase.from('inventory_items').insert({
        name,
        category,
        unit,
        current_quantity: parseFloat(quantity) || 0,
        low_stock_threshold: parseFloat(lowStock) || 0,
        is_consumable: category !== 'equipment',
        supplier: supplier || null,
      })

      if (error) throw error

      router.push('/inventory')
    } catch (error) {
      console.error('Error creating inventory item:', error)
      alert('Failed to create inventory item')
      setSubmitting(false)
    }
  }

  return (
    <div className="p-4 max-w-2xl mx-auto">
      <div className="pt-2 mb-6 flex items-center gap-3">
        <button
          onClick={() => router.back()}
          className="w-10 h-10 rounded-full border-2 border-border bg-background flex items-center justify-center active:scale-95 transition-transform"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-2xl font-semibold">New Inventory Item</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label htmlFor="name" className="block text-sm font-medium mb-2">
            Item Name *
          </label>
          <input
            id="name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
            placeholder="e.g., Oranges"
            required
          />
        </div>

        <div>
          <label htmlFor="category" className="block text-sm font-medium mb-2">
            Category *
          </label>
          <select
            id="category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20 capitalize"
            required
          >
            {categories.map((cat) => (
              <option key={cat} value={cat} className="capitalize">
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="quantity" className="block text-sm font-medium mb-2">
              Initial Quantity
            </label>
            <input
              id="quantity"
              type="number"
              step="0.001"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
              placeholder="0"
            />
          </div>
          <div>
            <label htmlFor="unit" className="block text-sm font-medium mb-2">
              Unit *
            </label>
            <select
              id="unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value as Unit)}
              className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
              required
            >
              {units.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="lowStock" className="block text-sm font-medium mb-2">
            Low Stock Alert Threshold
          </label>
          <input
            id="lowStock"
            type="number"
            step="0.001"
            value={lowStock}
            onChange={(e) => setLowStock(e.target.value)}
            className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
            placeholder="e.g., 5"
          />
          <p className="text-sm text-foreground/60 mt-1">
            You'll be notified when quantity falls below this level
          </p>
        </div>

        <div>
          <label htmlFor="supplier" className="block text-sm font-medium mb-2">
            Supplier (optional)
          </label>
          <input
            id="supplier"
            type="text"
            value={supplier}
            onChange={(e) => setSupplier(e.target.value)}
            className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
            placeholder="Supplier name"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 bg-foreground text-background rounded-2xl font-medium active:scale-[0.98] transition-all disabled:opacity-50"
        >
          {submitting ? 'Creating...' : 'Create Item'}
        </button>
      </form>
    </div>
  )
}
