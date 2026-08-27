'use client'

import ConfirmDialog from '@/components/confirm-dialog'
import { createClient } from '@/lib/supabase/client'
import type { Unit } from '@/lib/utils/units'
import { ArrowLeft, Trash2 } from 'lucide-react'
import { useParams, useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'

type InventoryItem = {
  id: string
  name: string
  unit: Unit
  current_quantity: number
  reorder_point: number
}

export default function InventoryDetailPage() {
  const params = useParams()
  const router = useRouter()
  const itemId = params.id as string

  const [item, setItem] = useState<InventoryItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Form fields
  const [name, setName] = useState('')
  const [unit, setUnit] = useState<Unit>('g')
  const [currentQuantity, setCurrentQuantity] = useState('')
  const [reorderPoint, setReorderPoint] = useState('')

  // Dialog
  const [confirmDelete, setConfirmDelete] = useState(false)

  const load = useCallback(async () => {
    const supabase = createClient()
    const { data } = await supabase
      .from('inventory_items')
      .select('*')
      .eq('id', itemId)
      .single()

    if (data) {
      setItem(data)
      setName(data.name)
      setUnit(data.unit)
      setCurrentQuantity(String(data.current_quantity))
      setReorderPoint(String(data.reorder_point))
    }
    setLoading(false)
  }, [itemId])

  useEffect(() => {
    load()
  }, [load])

  async function saveItem() {
    setError('')
    const qty = parseFloat(currentQuantity)
    const reorder = parseFloat(reorderPoint)

    if (!name.trim()) {
      setError('Item name cannot be empty')
      return
    }
    if (!Number.isFinite(qty) || qty < 0) {
      setError('Enter a valid quantity')
      return
    }
    if (!Number.isFinite(reorder) || reorder < 0) {
      setError('Enter a valid reorder point')
      return
    }

    setSaving(true)
    const supabase = createClient()
    const { error: err } = await supabase
      .from('inventory_items')
      .update({
        name: name.trim(),
        unit,
        current_quantity: qty,
        reorder_point: reorder,
      })
      .eq('id', itemId)

    setSaving(false)
    if (err) {
      setError('Could not save changes')
      return
    }
    router.push('/inventory')
  }

  async function deleteItem() {
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const { error: err } = await supabase.rpc('delete_inventory_item', {
      p_item_id: itemId,
      p_user_id: user?.id ?? null,
    })

    setConfirmDelete(false)

    if (err) {
      setError(err.message || 'Could not delete item')
      return
    }

    router.push('/inventory')
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-foreground/60">Loading...</div>
      </div>
    )
  }

  if (!item) {
    return (
      <div className="p-4 max-w-2xl mx-auto">
        <div className="pt-2 mb-6 flex items-center gap-3">
          <button
            onClick={() => router.push('/inventory')}
            className="w-10 h-10 rounded-full border-2 border-border bg-background flex items-center justify-center"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-2xl font-semibold">Not found</h1>
        </div>
        <div className="bg-muted border-2 border-border p-6 rounded-3xl text-center">
          <p className="text-foreground/60">This inventory item no longer exists.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <div className="pt-2 flex items-center gap-3">
        <button
          onClick={() => router.push('/inventory')}
          className="w-10 h-10 rounded-full border-2 border-border bg-background flex items-center justify-center active:scale-95 transition-transform"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-2xl font-semibold flex-1 truncate">{item.name}</h1>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border-2 border-red-200 rounded-2xl text-red-700 text-sm">
          {error}
        </div>
      )}

      <div className="bg-card border-2 border-border rounded-3xl p-5 space-y-4">
        <div>
          <label htmlFor="iname" className="block text-sm font-medium mb-2">
            Name
          </label>
          <input
            id="iname"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
          />
        </div>

        <div>
          <label htmlFor="iunit" className="block text-sm font-medium mb-2">
            Unit
          </label>
          <select
            id="iunit"
            value={unit}
            onChange={(e) => setUnit(e.target.value as Unit)}
            className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
          >
            {(['kg', 'g', 'L', 'ml', 'pieces', 'packs'] as Unit[]).map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="iqty" className="block text-sm font-medium mb-2">
            Current Quantity
          </label>
          <input
            id="iqty"
            type="number"
            step="0.001"
            value={currentQuantity}
            onChange={(e) => setCurrentQuantity(e.target.value)}
            className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
          />
        </div>

        <div>
          <label htmlFor="ireorder" className="block text-sm font-medium mb-2">
            Reorder Point
          </label>
          <input
            id="ireorder"
            type="number"
            step="0.001"
            value={reorderPoint}
            onChange={(e) => setReorderPoint(e.target.value)}
            className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
          />
        </div>
      </div>

      <div className="space-y-2">
        <button
          onClick={saveItem}
          disabled={saving}
          className="w-full py-3 bg-foreground text-background rounded-2xl font-medium active:scale-[0.98] transition-all disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save changes'}
        </button>
        <button
          onClick={() => setConfirmDelete(true)}
          className="w-full py-3 border-2 border-red-200 bg-red-50 text-red-600 rounded-2xl font-medium active:scale-[0.98] transition-all"
        >
          Delete this item
        </button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${item.name}?`}
        message="If this item is used in any recipes, deletion will be blocked. Past purchases will remain in your records."
        onConfirm={deleteItem}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  )
}
