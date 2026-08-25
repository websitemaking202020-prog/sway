export type Database = {
  public: {
    Tables: {
      inventory_items: {
        Row: {
          id: string
          name: string
          category: 'fruits' | 'ingredients' | 'packaging' | 'supplies' | 'equipment' | 'other'
          current_quantity: number
          unit: 'kg' | 'g' | 'L' | 'ml' | 'pieces' | 'packs'
          low_stock_threshold: number
          is_consumable: boolean
          supplier: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          category: 'fruits' | 'ingredients' | 'packaging' | 'supplies' | 'equipment' | 'other'
          current_quantity?: number
          unit: 'kg' | 'g' | 'L' | 'ml' | 'pieces' | 'packs'
          low_stock_threshold?: number
          is_consumable?: boolean
          supplier?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          category?: 'fruits' | 'ingredients' | 'packaging' | 'supplies' | 'equipment' | 'other'
          current_quantity?: number
          unit?: 'kg' | 'g' | 'L' | 'ml' | 'pieces' | 'packs'
          low_stock_threshold?: number
          is_consumable?: boolean
          supplier?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      products: {
        Row: {
          id: string
          name: string
          price: number
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          price: number
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          price?: number
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
      }
      recipes: {
        Row: {
          id: string
          product_id: string
          inventory_item_id: string
          quantity: number
          unit: 'kg' | 'g' | 'L' | 'ml' | 'pieces' | 'packs'
          created_at: string
        }
        Insert: {
          id?: string
          product_id: string
          inventory_item_id: string
          quantity: number
          unit: 'kg' | 'g' | 'L' | 'ml' | 'pieces' | 'packs'
          created_at?: string
        }
        Update: {
          id?: string
          product_id?: string
          inventory_item_id?: string
          quantity?: number
          unit?: 'kg' | 'g' | 'L' | 'ml' | 'pieces' | 'packs'
          created_at?: string
        }
      }
      selling_days: {
        Row: {
          id: string
          date: string
          opening_cash: number
          closing_cash: number | null
          expected_closing_cash: number | null
          notes: string | null
          status: 'open' | 'closed'
          opened_by: string | null
          closed_by: string | null
          opened_at: string
          closed_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          date: string
          opening_cash?: number
          closing_cash?: number | null
          expected_closing_cash?: number | null
          notes?: string | null
          status?: 'open' | 'closed'
          opened_by?: string | null
          closed_by?: string | null
          opened_at?: string
          closed_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          date?: string
          opening_cash?: number
          closing_cash?: number | null
          expected_closing_cash?: number | null
          notes?: string | null
          status?: 'open' | 'closed'
          opened_by?: string | null
          closed_by?: string | null
          opened_at?: string
          closed_at?: string | null
          created_at?: string
        }
      }
      sales: {
        Row: {
          id: string
          selling_day_id: string
          product_id: string
          quantity: number
          price_at_time: number
          payment_method: 'cash' | 'qris' | 'other'
          total_amount: number
          recorded_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          selling_day_id: string
          product_id: string
          quantity: number
          price_at_time: number
          payment_method: 'cash' | 'qris' | 'other'
          total_amount: number
          recorded_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          selling_day_id?: string
          product_id?: string
          quantity?: number
          price_at_time?: number
          payment_method?: 'cash' | 'qris' | 'other'
          total_amount?: number
          recorded_by?: string | null
          created_at?: string
        }
      }
      purchases: {
        Row: {
          id: string
          inventory_item_id: string | null
          category: string
          item_name: string
          quantity: number
          unit: string
          cost: number
          supplier: string | null
          purchase_type: 'inventory' | 'expense'
          selling_day_id: string | null
          recorded_by: string | null
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          inventory_item_id?: string | null
          category: string
          item_name: string
          quantity: number
          unit: string
          cost: number
          supplier?: string | null
          purchase_type: 'inventory' | 'expense'
          selling_day_id?: string | null
          recorded_by?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          inventory_item_id?: string | null
          category?: string
          item_name?: string
          quantity?: number
          unit?: string
          cost?: number
          supplier?: string | null
          purchase_type?: 'inventory' | 'expense'
          selling_day_id?: string | null
          recorded_by?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      inventory_adjustments: {
        Row: {
          id: string
          inventory_item_id: string
          quantity_change: number
          reason: string
          adjustment_type: 'spoiled' | 'damaged' | 'lost' | 'correction' | 'other'
          recorded_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          inventory_item_id: string
          quantity_change: number
          reason: string
          adjustment_type: 'spoiled' | 'damaged' | 'lost' | 'correction' | 'other'
          recorded_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          inventory_item_id?: string
          quantity_change?: number
          reason?: string
          adjustment_type?: 'spoiled' | 'damaged' | 'lost' | 'correction' | 'other'
          recorded_by?: string | null
          created_at?: string
        }
      }
      activity_log: {
        Row: {
          id: string
          activity_type: 'sale' | 'purchase' | 'adjustment' | 'day_open' | 'day_close' | 'recipe_change' | 'product_change'
          description: string
          reference_id: string | null
          reference_type: string | null
          user_id: string | null
          selling_day_id: string | null
          metadata: Record<string, any> | null
          created_at: string
        }
        Insert: {
          id?: string
          activity_type: 'sale' | 'purchase' | 'adjustment' | 'day_open' | 'day_close' | 'recipe_change' | 'product_change'
          description: string
          reference_id?: string | null
          reference_type?: string | null
          user_id?: string | null
          selling_day_id?: string | null
          metadata?: Record<string, any> | null
          created_at?: string
        }
        Update: {
          id?: string
          activity_type?: 'sale' | 'purchase' | 'adjustment' | 'day_open' | 'day_close' | 'recipe_change' | 'product_change'
          description?: string
          reference_id?: string | null
          reference_type?: string | null
          user_id?: string | null
          selling_day_id?: string | null
          metadata?: Record<string, any> | null
          created_at?: string
        }
      }
      user_profiles: {
        Row: {
          id: string
          email: string
          name: string
          created_at: string
        }
        Insert: {
          id: string
          email: string
          name: string
          created_at?: string
        }
        Update: {
          id?: string
          email?: string
          name?: string
          created_at?: string
        }
      }
    }
  }
}
