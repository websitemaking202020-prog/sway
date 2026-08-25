'use client'

import { createClient } from '@/lib/supabase/client'
import { ArrowLeft } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

export default function AddProductPage() {
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitting(true)

    try {
      const { error } = await supabase.from('products').insert({
        name,
        price: parseFloat(price) || 0,
        is_active: true,
      })

      if (error) throw error

      router.push('/products')
    } catch (error) {
      console.error('Error creating product:', error)
      alert('Failed to create product')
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
        <h1 className="text-2xl font-semibold">New Product</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label htmlFor="name" className="block text-sm font-medium mb-2">
            Product Name *
          </label>
          <input
            id="name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
            placeholder="e.g., Orange Juice"
            required
          />
        </div>

        <div>
          <label htmlFor="price" className="block text-sm font-medium mb-2">
            Price *
          </label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-foreground/60">Rp</span>
            <input
              id="price"
              type="number"
              step="1000"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full pl-12 pr-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
              placeholder="45000"
              required
            />
          </div>
        </div>

        <div className="bg-muted border-2 border-border rounded-2xl p-4">
          <p className="text-sm text-foreground/60">
            After creating the product, you can add a recipe to specify which ingredients are used.
          </p>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 bg-foreground text-background rounded-2xl font-medium active:scale-[0.98] transition-all disabled:opacity-50"
        >
          {submitting ? 'Creating...' : 'Create Product'}
        </button>
      </form>
    </div>
  )
}
