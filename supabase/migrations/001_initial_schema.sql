-- Sway Juice Stand Database Schema
-- This schema supports the complete workflow: Purchases → Inventory → Recipes → Sales → Auto deduction → Daily finances → Weekly performance

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- INVENTORY ITEMS
-- =====================================================
CREATE TABLE inventory_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('fruits', 'ingredients', 'packaging', 'supplies', 'equipment', 'other')),
  current_quantity DECIMAL(10, 3) DEFAULT 0 NOT NULL,
  unit TEXT NOT NULL CHECK (unit IN ('kg', 'g', 'L', 'ml', 'pieces', 'packs')),
  low_stock_threshold DECIMAL(10, 3) DEFAULT 0,
  is_consumable BOOLEAN DEFAULT true NOT NULL,
  supplier TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_inventory_items_category ON inventory_items(category);
CREATE INDEX idx_inventory_items_low_stock ON inventory_items(current_quantity, low_stock_threshold) WHERE is_consumable = true;

-- =====================================================
-- PRODUCTS (Drinks/Juices)
-- =====================================================
CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_products_active ON products(is_active);

-- =====================================================
-- RECIPES (Product ingredients)
-- =====================================================
CREATE TABLE recipes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  inventory_item_id UUID NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  quantity DECIMAL(10, 3) NOT NULL,
  unit TEXT NOT NULL CHECK (unit IN ('kg', 'g', 'L', 'ml', 'pieces', 'packs')),
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE(product_id, inventory_item_id)
);

CREATE INDEX idx_recipes_product ON recipes(product_id);
CREATE INDEX idx_recipes_inventory ON recipes(inventory_item_id);

-- =====================================================
-- SELLING DAYS
-- =====================================================
CREATE TABLE selling_days (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  date DATE NOT NULL UNIQUE,
  opening_cash DECIMAL(12, 2) DEFAULT 0 NOT NULL,
  closing_cash DECIMAL(12, 2),
  expected_closing_cash DECIMAL(12, 2),
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  opened_by UUID REFERENCES auth.users(id),
  closed_by UUID REFERENCES auth.users(id),
  opened_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_selling_days_date ON selling_days(date DESC);
CREATE INDEX idx_selling_days_status ON selling_days(status);

-- =====================================================
-- SALES
-- =====================================================
CREATE TABLE sales (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  selling_day_id UUID NOT NULL REFERENCES selling_days(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  price_at_time DECIMAL(10, 2) NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'qris', 'other')),
  total_amount DECIMAL(12, 2) NOT NULL,
  recorded_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_sales_selling_day ON sales(selling_day_id);
CREATE INDEX idx_sales_product ON sales(product_id);
CREATE INDEX idx_sales_created ON sales(created_at DESC);

-- =====================================================
-- PURCHASES
-- =====================================================
CREATE TABLE purchases (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  inventory_item_id UUID REFERENCES inventory_items(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  item_name TEXT NOT NULL,
  quantity DECIMAL(10, 3) NOT NULL,
  unit TEXT NOT NULL,
  cost DECIMAL(12, 2) NOT NULL,
  supplier TEXT,
  purchase_type TEXT NOT NULL CHECK (purchase_type IN ('inventory', 'expense')),
  selling_day_id UUID REFERENCES selling_days(id) ON DELETE SET NULL,
  recorded_by UUID REFERENCES auth.users(id),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_purchases_inventory_item ON purchases(inventory_item_id);
CREATE INDEX idx_purchases_selling_day ON purchases(selling_day_id);
CREATE INDEX idx_purchases_created ON purchases(created_at DESC);

-- =====================================================
-- INVENTORY ADJUSTMENTS
-- =====================================================
CREATE TABLE inventory_adjustments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  inventory_item_id UUID NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  quantity_change DECIMAL(10, 3) NOT NULL,
  reason TEXT NOT NULL,
  adjustment_type TEXT NOT NULL CHECK (adjustment_type IN ('spoiled', 'damaged', 'lost', 'correction', 'other')),
  recorded_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_adjustments_inventory ON inventory_adjustments(inventory_item_id);
CREATE INDEX idx_adjustments_created ON inventory_adjustments(created_at DESC);

-- =====================================================
-- ACTIVITY LOG
-- =====================================================
CREATE TABLE activity_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  activity_type TEXT NOT NULL CHECK (activity_type IN ('sale', 'purchase', 'adjustment', 'day_open', 'day_close', 'recipe_change', 'product_change')),
  description TEXT NOT NULL,
  reference_id TEXT,
  reference_type TEXT,
  user_id UUID REFERENCES auth.users(id),
  selling_day_id UUID REFERENCES selling_days(id) ON DELETE SET NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_activity_log_type ON activity_log(activity_type);
CREATE INDEX idx_activity_log_created ON activity_log(created_at DESC);
CREATE INDEX idx_activity_log_selling_day ON activity_log(selling_day_id);

-- =====================================================
-- USER PROFILES (Extended user info)
-- =====================================================
CREATE TABLE user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- FUNCTIONS
-- =====================================================

-- Function to convert units to base units (g for weight, ml for volume)
CREATE OR REPLACE FUNCTION convert_to_base_unit(quantity DECIMAL, unit TEXT)
RETURNS DECIMAL AS $$
BEGIN
  CASE unit
    WHEN 'kg' THEN RETURN quantity * 1000;
    WHEN 'g' THEN RETURN quantity;
    WHEN 'L' THEN RETURN quantity * 1000;
    WHEN 'ml' THEN RETURN quantity;
    WHEN 'pieces' THEN RETURN quantity;
    WHEN 'packs' THEN RETURN quantity;
    ELSE RETURN quantity;
  END CASE;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Function to check if units are compatible
CREATE OR REPLACE FUNCTION units_compatible(unit1 TEXT, unit2 TEXT)
RETURNS BOOLEAN AS $$
BEGIN
  -- Weight units
  IF (unit1 IN ('kg', 'g') AND unit2 IN ('kg', 'g')) THEN RETURN true; END IF;
  -- Volume units
  IF (unit1 IN ('L', 'ml') AND unit2 IN ('L', 'ml')) THEN RETURN true; END IF;
  -- Count units
  IF (unit1 IN ('pieces', 'packs') AND unit2 IN ('pieces', 'packs')) THEN RETURN true; END IF;
  RETURN false;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- =====================================================
-- TRIGGERS
-- =====================================================

-- Update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_inventory_items_updated_at BEFORE UPDATE ON inventory_items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER update_purchases_updated_at BEFORE UPDATE ON purchases
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

-- Enable RLS on all tables
ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE selling_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

-- Policies: Allow all authenticated users to do everything
-- (Since only 3 trusted users have access to the app)

CREATE POLICY "Allow authenticated users all actions on inventory_items"
  ON inventory_items FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated users all actions on products"
  ON products FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated users all actions on recipes"
  ON recipes FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated users all actions on selling_days"
  ON selling_days FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated users all actions on sales"
  ON sales FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated users all actions on purchases"
  ON purchases FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated users all actions on inventory_adjustments"
  ON inventory_adjustments FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated users all actions on activity_log"
  ON activity_log FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow users to read all profiles"
  ON user_profiles FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow users to update own profile"
  ON user_profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY "Allow users to insert own profile"
  ON user_profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
