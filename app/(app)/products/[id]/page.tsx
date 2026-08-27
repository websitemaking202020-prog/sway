'use client'

import ConfirmDialog from '@/components/confirm-dialog'
import { createClient } from '@/lib/supabase/client'
import { formatCurrency } from '@/lib/utils'
import type { Unit } from '@/lib/utils/units'
import { unitsCompatible } from '@/lib/utils/units'
import { ArrowLeft, Plus, Trash2, X } from 'lucide-react'
import { useParams, useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'

type Product = {
  id: string
  name: string
  price: number
  is_active: boolean
}

type RecipeRow = {
  id: string
  inventory_item_id: string
  quantity: number
  unit: Unit
  inventory_items: { name: string; unit: Unit } | null
}

type InventoryOption = {
  id: string
  name: string
  unit: Unit
}

export default function ProductDetailPage() {
  const params = useParams()
  const router = useRouter()
  const productId = params.id as string

  const [product, setProduct] = useState<Product | null>(null)
  const [recipes, setRecipes] = useState<RecipeRow[]>([])
  const [inventory, setInventory] = useState<InventoryOption[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Product fields
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [isActive, setIsActive] = useState(true)

  // Add-ingredient form
  const [showAdd, setShowAdd] = useState(false)
  const [newItemId, setNewItemId] = useState('')
  const [newQty, setNewQty] = useState('')
  const [newUnit, setNewUnit] = useState<Unit>('g')

  // Dialogs
  const [recipeToDelete, setRecipeToDelete] = useState<RecipeRow | null>(null)
  const [confirmDeleteProduct, setConfirmDeleteProduct] = useState(false)

  const load = useCallback(async () => {
    const supabase = createClient()

    const [productRes, recipeRes, invRes] = await Promise.all([
      supabase.from('products').select('*').eq('id', productId).single(),
      supabase
        .from('recipes')
        .select('id, inventory_item_id, quantity, unit, inventory_items(name, unit)')
        .eq('product_id', productId),
      supabase.from('inventory_items').select('id, name, unit').order('name'),
    ])

    if (productRes.data) {
      setProduct(productRes.data)
      setName(productRes.data.name)
      setPrice(String(productRes.data.price))
      setIsActive(productRes.data.is_active)
    }
    if (recipeRes.data) setRecipes(recipeRes.data as unknown as RecipeRow[])
    if (invRes.data) setInventory(invRes.data)
    setLoading(false)
  }, [productId])

  useEffect(() => {
    load()
  }, [load])

  async function saveProduct() {
    setError('')
    const priceValue = parseFloat(price)
    if (!name.trim()) {
      setError('Product name cannot be empty')
      return
    }
    if (!Number.isFinite(priceValue) || priceValue < 0) {
      setError('Enter a valid price')
      return
    }

    setSaving(true)
    const supabase = createClient()
    const { error: err } = await supabase
      .from('products')
      .update({ name: name.trim(), price: priceValue, is_active: isActive })
      .eq('id', productId)

    setSaving(false)
    if (err) {
      setError('Could not save changes')
      return
    }
    router.push('/products')
  }

  async function addIngredient() {
    setError('')
    const qty = parseFloat(newQty)
    if (!newItemId) {
      setError('Pick an ingredient')
      return
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Enter a quantity greater than zero')
      return
    }

    const item = inventory.find((i) => i.id === newItemId)
    if (item && !unitsCompatible(newUnit, item.unit)) {
      setError(`${item.name} is stocked in ${item.unit}, which is not compatible with ${newUnit}`)
      return
    }
    if (recipes.some((r) => r.inventory_item_id === newItemId)) {
      setError('That ingredient is already in this recipe')
      return
    }

    setSaving(true)
    const supabase = createClient()
    const { error: err } = await supabase.from('recipes').insert({
      product_id: productId,
      inventory_item_id: newItemId,
      quantity: qty,
      unit: newUnit,
    })
    setSaving(false)

    if (err) {
      setError('Could not add ingredient')
      return
    }

    setNewItemId('')
    setNewQty('')
    setShowAdd(false)
    load()
  }

  async function updateRecipeQuantity(recipeId: string, value: string) {
    const qty = parseFloat(value)
    if (!Number.isFinite(qty) || qty <= 0) return

    const supabase = createClient()
    await supabase.from('recipes').update({ quantity: qty }).eq('id', recipeId)
    setRecipes((rows) =>
      rows.map((r) => (r.id === recipeId ? { ...r, quantity: qty } : r))
    )
  }

  async function deleteRecipe() {
    if (!recipeToDelete) return
    const supabase = createClient()
    const { error: err } = await supabase
      .from('recipes')
      .delete()
      .eq('id', recipeToDelete.id)

    setRecipeToDelete(null)
    if (err) {
      setError('Could not remove ingredient')
      return
    }
    load()
  }

  async function deleteProduct() {
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    const { data, error: err } = await supabase.rpc('delete_product', {
      p_product_id: productId,
      p_user_id: user?.id ?? null,
    })

    setConfirmDeleteProduct(false)

    if (err) {
      setError(err.message || 'Could not delete product')
      return
    }

    if (data === 'disabled') {
      alert(
        'This drink has past sales, so it was disabled instead of deleted. ' +
          'Those sales stay in your records and it no longer appears on the Sell screen.'
      )
    }
    router.push('/products')
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-foreground/60">Loading...</div>
      </div>
    )
  }

  if (!product) {
    return (
      <div className="p-4 max-w-2xl mx-auto">
        <div className="pt-2 mb-6 flex items-center gap-3">
          <button
            onClick={() => router.push('/products')}
            className="w-10 h-10 rounded-full border-2 border-border bg-background flex items-center justify-center"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-2xl font-semibold">Not found</h1>
        </div>
        <div className="bg-muted border-2 border-border p-6 rounded-3xl text-center">
          <p className="text-foreground/60">This product no longer exists.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <div className="pt-2 flex items-center gap-3">
        <button
          onClick={() => router.push('/products')}
          className="w-10 h-10 rounded-full border-2 border-border bg-background flex items-center justify-center active:scale-95 transition-transform"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-2xl font-semibold flex-1 truncate">{product.name}</h1>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border-2 border-red-200 rounded-2xl text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Product details */}
      <div className="bg-card border-2 border-border rounded-3xl p-5 space-y-4">
        <div>
          <label htmlFor="pname" className="block text-sm font-medium mb-2">
            Name
          </label>
          <input
            id="pname"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
          />
        </div>

        <div>
          <label htmlFor="pprice" className="block text-sm font-medium mb-2">
            Price
          </label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-foreground/60">
              Rp
            </span>
            <input
              id="pprice"
              type="number"
              step="1000"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full pl-12 pr-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsActive((v) => !v)}
          className="w-full flex items-center justify-between py-2"
        >
          <span className="text-sm font-medium text-left">
            Available on Sell screen
          </span>
          <span
            className={`w-14 h-8 rounded-full border-2 border-border flex items-center px-1 transition-colors ${
              isActive ? 'bg-foreground' : 'bg-background'
            }`}
          >
            <span
              className={`w-5 h-5 rounded-full transition-transform ${
                isActive
                  ? 'translate-x-6 bg-background'
                  : 'translate-x-0 bg-foreground'
              }`}
            />
          </span>
        </button>
      </div>

      {/* Recipe */}
      <div>
        <div className="flex items-center justify-between mb-3 px-2">
          <h2 className="text-sm font-medium text-foreground/60">
            Recipe (per drink)
          </h2>
          {!showAdd && (
            <button
              onClick={() => setShowAdd(true)}
              className="flex items-center gap-1 text-sm font-medium"
            >
              <Plus size={16} /> Add
            </button>
          )}
        </div>

        {recipes.length === 0 && !showAdd ? (
          <div className="bg-muted border-2 border-border p-5 rounded-3xl text-center">
            <p className="text-foreground/60 text-sm">
              No ingredients yet. Sales of this drink will not deduct any stock.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {recipes.map((r) => (
              <div
                key={r.id}
                className="bg-card border-2 border-border rounded-3xl p-4 flex items-center gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium truncate">
                    {r.inventory_items?.name ?? 'Deleted item'}
                  </div>
                  <div className="text-xs text-foreground/40">
                    stocked in {r.inventory_items?.unit ?? '—'}
                  </div>
                </div>
                <input
                  type="number"
                  step="0.001"
                  defaultValue={r.quantity}
                  onBlur={(e) => updateRecipeQuantity(r.id, e.target.value)}
                  className="w-20 px-2 py-2 border-2 border-border rounded-xl bg-background text-right focus:outline-none focus:ring-2 focus:ring-foreground/20"
                />
                <span className="text-sm text-foreground/60 w-10">{r.unit}</span>
                <button
                  onClick={() => setRecipeToDelete(r)}
                  aria-label={`Remove ${r.inventory_items?.name ?? 'ingredient'}`}
                  className="w-9 h-9 rounded-xl border-2 border-red-200 bg-red-50 text-red-600 flex items-center justify-center active:scale-95 transition-transform shrink-0"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}

        {showAdd && (
          <div className="mt-2 bg-card border-2 border-border rounded-3xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-medium text-sm">Add ingredient</span>
              <button
                onClick={() => {
                  setShowAdd(false)
                  setError('')
                }}
                aria-label="Cancel adding ingredient"
                className="w-8 h-8 rounded-lg border-2 border-border flex items-center justify-center"
              >
                <X size={14} />
              </button>
            </div>

            <select
              value={newItemId}
              onChange={(e) => {
                const id = e.target.value
                setNewItemId(id)
                const item = inventory.find((i) => i.id === id)
                if (item) setNewUnit(item.unit)
              }}
              className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
            >
              <option value="">Choose an ingredient...</option>
              {inventory.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.unit})
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                step="0.001"
                value={newQty}
                onChange={(e) => setNewQty(e.target.value)}
                placeholder="Amount"
                className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
              />
              <select
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value as Unit)}
                className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
              >
                {(['kg', 'g', 'L', 'ml', 'pieces', 'packs'] as Unit[]).map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={addIngredient}
              disabled={saving}
              className="w-full py-3 bg-foreground text-background rounded-2xl font-medium active:scale-[0.98] transition-all disabled:opacity-50"
            >
              Add to recipe
            </button>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="space-y-2">
        <button
          onClick={saveProduct}
          disabled={saving}
          className="w-full py-3 bg-foreground text-background rounded-2xl font-medium active:scale-[0.98] transition-all disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save changes'}
        </button>
        <button
          onClick={() => setConfirmDeleteProduct(true)}
          className="w-full py-3 border-2 border-red-200 bg-red-50 text-red-600 rounded-2xl font-medium active:scale-[0.98] transition-all"
        >
          Delete this drink
        </button>
      </div>

      <ConfirmDialog
        open={!!recipeToDelete}
        title="Remove ingredient?"
        message={`${
          recipeToDelete?.inventory_items?.name ?? 'This ingredient'
        } will no longer be deducted when this drink is sold. Past sales are unaffected.`}
        confirmLabel="Remove"
        onConfirm={deleteRecipe}
        onCancel={() => setRecipeToDelete(null)}
      />

      <ConfirmDialog
        open={confirmDeleteProduct}
        title={`Delete ${product.name}?`}
        message="If this drink has already been sold, it will be disabled instead so your sales records stay accurate."
        onConfirm={deleteProduct}
        onCancel={() => setConfirmDeleteProduct(false)}
      />
    </div>
  )
}
