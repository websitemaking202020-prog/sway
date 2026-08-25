'use client'

import { createClient } from '@/lib/supabase/client'
import { formatCurrency } from '@/lib/utils'
import { Plus, Settings } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'

type Product = {
  id: string
  name: string
  price: number
  is_active: boolean
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const supabase = createClient()

  useEffect(() => {
    fetchProducts()
  }, [])

  async function fetchProducts() {
    const { data } = await supabase
      .from('products')
      .select('*')
      .order('name')

    if (data) {
      setProducts(data)
    }
    setLoading(false)
  }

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
        <h1 className="text-2xl font-semibold">Products</h1>
        <Link
          href="/products/add"
          className="w-10 h-10 rounded-full bg-foreground text-background flex items-center justify-center active:scale-95 transition-transform"
        >
          <Plus size={20} />
        </Link>
      </div>

      {products.length === 0 ? (
        <div className="bg-muted border-2 border-border p-6 rounded-3xl text-center">
          <p className="text-foreground/60">No products yet. Add your first drink!</p>
        </div>
      ) : (
        <div className="space-y-3">
          {products.map((product) => (
            <Link
              key={product.id}
              href={`/products/${product.id}`}
              className="flex items-center justify-between bg-card border-2 border-border rounded-3xl p-4 active:scale-[0.98] transition-transform"
            >
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{product.name}</span>
                  {!product.is_active && (
                    <span className="text-xs px-2 py-0.5 bg-foreground/10 rounded-full">
                      Inactive
                    </span>
                  )}
                </div>
                <div className="text-sm text-foreground/60">
                  {formatCurrency(product.price)}
                </div>
              </div>
              <Settings size={20} className="text-foreground/40" />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
