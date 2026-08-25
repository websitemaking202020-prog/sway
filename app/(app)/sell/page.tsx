'use client'

import { createClient } from '@/lib/supabase/client'
import { formatCurrency } from '@/lib/utils'
import { Plus, Minus, Check } from 'lucide-react'
import { useEffect, useState } from 'react'

type Product = {
  id: string
  name: string
  price: number
  is_active: boolean
}

type SaleItem = {
  product: Product
  quantity: number
}

export default function SellPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [saleItems, setSaleItems] = useState<SaleItem[]>([])
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'qris' | 'other'>('cash')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [sellingDayId, setSellingDayId] = useState<string | null>(null)
  const supabase = createClient()

  useEffect(() => {
    fetchProducts()
    checkSellingDay()
  }, [])

  async function fetchProducts() {
    const { data } = await supabase
      .from('products')
      .select('*')
      .eq('is_active', true)
      .order('name')

    if (data) {
      setProducts(data)
      setSaleItems(data.map(p => ({ product: p, quantity: 0 })))
    }
    setLoading(false)
  }

  async function checkSellingDay() {
    const today = new Date().toISOString().split('T')[0]
    const { data } = await supabase
      .from('selling_days')
      .select('id, status')
      .eq('date', today)
      .eq('status', 'open')
      .single()

    setSellingDayId(data?.id || null)
  }

  function updateQuantity(productId: string, delta: number) {
    setSaleItems(items =>
      items.map(item => {
        if (item.product.id === productId) {
          const newQuantity = Math.max(0, item.quantity + delta)
          return { ...item, quantity: newQuantity }
        }
        return item
      })
    )
  }

  async function handleSubmit() {
    const itemsToSell = saleItems.filter(item => item.quantity > 0)

    if (itemsToSell.length === 0) {
      alert('Please add at least one item')
      return
    }

    if (!sellingDayId) {
      alert('No selling day is open. Please open a selling day first.')
      return
    }

    setSubmitting(true)

    try {
      const { data: { user } } = await supabase.auth.getUser()

      // Insert sales
      for (const item of itemsToSell) {
        const totalAmount = item.quantity * item.product.price

        const { error: saleError } = await supabase.from('sales').insert({
          selling_day_id: sellingDayId,
          product_id: item.product.id,
          quantity: item.quantity,
          price_at_time: item.product.price,
          payment_method: paymentMethod,
          total_amount: totalAmount,
          recorded_by: user?.id,
        })

        if (saleError) throw saleError

        // Deduct inventory based on recipe
        const { data: recipes } = await supabase
          .from('recipes')
          .select('*, inventory_items(*)')
          .eq('product_id', item.product.id)

        if (recipes) {
          for (const recipe of recipes) {
            const deduction = recipe.quantity * item.quantity

            // Convert units if needed
            let deductionInItemUnit = deduction
            if (recipe.unit !== recipe.inventory_items.unit) {
              // Simple conversion for common cases
              if (recipe.unit === 'g' && recipe.inventory_items.unit === 'kg') {
                deductionInItemUnit = deduction / 1000
              } else if (recipe.unit === 'kg' && recipe.inventory_items.unit === 'g') {
                deductionInItemUnit = deduction * 1000
              } else if (recipe.unit === 'ml' && recipe.inventory_items.unit === 'L') {
                deductionInItemUnit = deduction / 1000
              } else if (recipe.unit === 'L' && recipe.inventory_items.unit === 'ml') {
                deductionInItemUnit = deduction * 1000
              }
            }

            await supabase
              .from('inventory_items')
              .update({
                current_quantity: recipe.inventory_items.current_quantity - deductionInItemUnit
              })
              .eq('id', recipe.inventory_item_id)
          }
        }
      }

      // Reset form
      setSaleItems(items => items.map(item => ({ ...item, quantity: 0 })))
      alert('Sale recorded successfully!')
    } catch (error) {
      console.error('Error recording sale:', error)
      alert('Failed to record sale')
    } finally {
      setSubmitting(false)
    }
  }

  const total = saleItems.reduce((sum, item) => sum + (item.quantity * item.product.price), 0)
  const hasItems = saleItems.some(item => item.quantity > 0)

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-foreground/60">Loading...</div>
      </div>
    )
  }

  if (!sellingDayId) {
    return (
      <div className="p-4 max-w-2xl mx-auto">
        <h1 className="text-2xl font-semibold mb-6 pt-2">Sell</h1>
        <div className="bg-orange-50 border-2 border-orange-200 p-6 rounded-3xl text-center">
          <p className="text-orange-900 font-medium mb-2">No selling day is open</p>
          <p className="text-orange-700 text-sm">Open a selling day from the More menu to start recording sales.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-screen">
      <div className="flex-1 overflow-y-auto p-4 pb-32">
        <div className="max-w-2xl mx-auto">
          <h1 className="text-2xl font-semibold mb-6 pt-2">Sell</h1>

          {products.length === 0 ? (
            <div className="bg-muted border-2 border-border p-6 rounded-3xl text-center">
              <p className="text-foreground/60">No active products. Add products from the More menu.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {saleItems.map((item) => (
                <div
                  key={item.product.id}
                  className="bg-card border-2 border-border rounded-3xl p-4 flex items-center justify-between"
                >
                  <div className="flex-1">
                    <div className="font-medium">{item.product.name}</div>
                    <div className="text-sm text-foreground/60">
                      {formatCurrency(item.product.price)}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => updateQuantity(item.product.id, -1)}
                      disabled={item.quantity === 0}
                      className="w-10 h-10 rounded-full border-2 border-border bg-background flex items-center justify-center active:scale-95 transition-transform disabled:opacity-30"
                    >
                      <Minus size={20} />
                    </button>
                    <div className="w-10 text-center font-semibold text-lg">
                      {item.quantity}
                    </div>
                    <button
                      onClick={() => updateQuantity(item.product.id, 1)}
                      className="w-10 h-10 rounded-full border-2 border-border bg-foreground text-background flex items-center justify-center active:scale-95 transition-transform"
                    >
                      <Plus size={20} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Checkout Bottom Sheet */}
      {hasItems && (
        <div className="fixed bottom-16 left-0 right-0 bg-card border-t-2 border-border p-4 safe-area-bottom">
          <div className="max-w-2xl mx-auto space-y-4">
            {/* Payment Method */}
            <div className="flex gap-2">
              {(['cash', 'qris', 'other'] as const).map((method) => (
                <button
                  key={method}
                  onClick={() => setPaymentMethod(method)}
                  className={`flex-1 py-2 px-4 rounded-2xl border-2 font-medium text-sm transition-all ${
                    paymentMethod === method
                      ? 'bg-foreground text-background border-foreground'
                      : 'bg-background text-foreground border-border'
                  }`}
                >
                  {method.charAt(0).toUpperCase() + method.slice(1)}
                </button>
              ))}
            </div>

            {/* Total & Submit */}
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <div className="text-sm text-foreground/60">Total</div>
                <div className="text-2xl font-semibold">{formatCurrency(total)}</div>
              </div>
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="px-8 py-4 bg-foreground text-background rounded-2xl font-medium flex items-center gap-2 active:scale-95 transition-transform disabled:opacity-50"
              >
                <Check size={20} />
                {submitting ? 'Recording...' : 'Record Sale'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
