'use client'

import { createClient } from '@/lib/supabase/client'
import type { Unit } from '@/lib/utils/units'
import { ArrowLeft } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

type InventoryItem = {
  id: string
  name: string
  unit: Unit
}

export default function AddPurchasePage() {
  const [purchaseType, setPurchaseType] = useState<'inventory' | 'expense'>('inventory')
  const [category, setCategory] = useState('fruits')
  const [itemName, setItemName] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState<Unit>('kg')
  const [cost, setCost] = useState('')
  const [supplier, setSupplier] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  const categories = ['fruits', 'ingredients', 'packaging', 'supplies', 'equipment', 'other']
  const units: Unit[] = ['kg', 'g', 'L', 'ml', 'pieces', 'packs']

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()

      // Check if item exists in inventory
      let inventoryItemId: string | null = null
      if (purchaseType === 'inventory') {
        const { data: existingItem } = await supabase
          .from('inventory_items')
          .select('id, unit, current_quantity')
          .eq('name', itemName)
          .single()

        if (existingItem) {
          inventoryItemId = existingItem.id

          // Update inventory quantity
          const quantityToAdd = parseFloat(quantity) || 0
          await supabase
            .from('inventory_items')
            .update({
              current_quantity: existingItem.current_quantity + quantityToAdd
            })
            .eq('id', inventoryItemId)
        } else {
          // Create new inventory item
          const { data: newItem, error: itemError } = await supabase
            .from('inventory_items')
            .insert({
              name: itemName,
              category,
              unit,
              current_quantity: parseFloat(quantity) || 0,
              low_stock_threshold: 0,
              is_consumable: category !== 'equipment',
              supplier: supplier || null,
            })
            .select()
            .single()

          if (itemError) throw itemError
          inventoryItemId = newItem.id
        }
      }

      // Record purchase
      const { error: purchaseError } = await supabase.from('purchases').insert({
        inventory_item_id: inventoryItemId,
        category,
        item_name: itemName,
        quantity: parseFloat(quantity) || 0,
        unit,
        cost: parseFloat(cost) || 0,
        supplier: supplier || null,
        purchase_type: purchaseType,
        recorded_by: user?.id,
        notes: notes || null,
      })

      if (purchaseError) throw purchaseError

      // Log activity
      await supabase.from('activity_log').insert({
        activity_type: 'purchase',
        description: `Purchased ${quantity} ${unit} of ${itemName} for ${cost}`,
        user_id: user?.id,
      })

      router.push('/purchases')
    } catch (error) {
      console.error('Error recording purchase:', error)
      alert('Failed to record purchase')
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
        <h1 className="text-2xl font-semibold">New Purchase</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Purchase Type */}
        <div>
          <label className="block text-sm font-medium mb-2">Purchase Type *</label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPurchaseType('inventory')}
              className={`flex-1 py-3 rounded-2xl border-2 font-medium transition-all ${
                purchaseType === 'inventory'
                  ? 'bg-foreground text-background border-foreground'
                  : 'bg-background text-foreground border-border'
              }`}
            >
              Inventory Item
            </button>
            <button
              type="button"
              onClick={() => setPurchaseType('expense')}
              className={`flex-1 py-3 rounded-2xl border-2 font-medium transition-all ${
                purchaseType === 'expense'
                  ? 'bg-foreground text-background border-foreground'
                  : 'bg-background text-foreground border-border'
              }`}
            >
              Expense
            </button>
          </div>
          <p className="text-sm text-foreground/60 mt-2">
            {purchaseType === 'inventory'
              ? 'Consumable items that will be tracked in inventory'
              : 'Equipment, services, or non-consumable expenses'}
          </p>
        </div>

        {/* Category */}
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

        {/* Item Name */}
        <div>
          <label htmlFor="itemName" className="block text-sm font-medium mb-2">
            Item Name *
          </label>
          <input
            id="itemName"
            type="text"
            value={itemName}
            onChange={(e) => setItemName(e.target.value)}
            className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
            placeholder="e.g., Oranges, Blender, Napkins"
            required
          />
        </div>

        {/* Quantity & Unit */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="quantity" className="block text-sm font-medium mb-2">
              Quantity *
            </label>
            <input
              id="quantity"
              type="number"
              step="0.001"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
              placeholder="0"
              required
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

        {/* Cost */}
        <div>
          <label htmlFor="cost" className="block text-sm font-medium mb-2">
            Cost *
          </label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-foreground/60">Rp</span>
            <input
              id="cost"
              type="number"
              step="0.01"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              className="w-full pl-12 pr-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
              placeholder="0"
              required
            />
          </div>
        </div>

        {/* Supplier */}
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

        {/* Notes */}
        <div>
          <label htmlFor="notes" className="block text-sm font-medium mb-2">
            Notes (optional)
          </label>
          <textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20 resize-none"
            rows={3}
            placeholder="Any additional notes..."
          />
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 bg-foreground text-background rounded-2xl font-medium active:scale-[0.98] transition-all disabled:opacity-50"
        >
          {submitting ? 'Recording...' : 'Record Purchase'}
        </button>
      </form>
    </div>
  )
}
