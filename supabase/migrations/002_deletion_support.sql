-- Sway Migration 002: Deletion, editing, and reversal support
-- Goal: anything that can be created accidentally can be undone safely,
-- without ever corrupting inventory or losing history.

-- =====================================================
-- SALE INGREDIENT SNAPSHOTS
-- =====================================================
-- Records what was ACTUALLY deducted for each sale, at the time of sale.
-- This means deleting a sale restores exactly what it took, even if the
-- recipe has been edited since. Historical sales stay truthful.

CREATE TABLE IF NOT EXISTS sale_ingredients (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  inventory_item_id UUID REFERENCES inventory_items(id) ON DELETE SET NULL,
  quantity_deducted DECIMAL(12, 4) NOT NULL,
  unit TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sale_ingredients_sale ON sale_ingredients(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_ingredients_item ON sale_ingredients(inventory_item_id);

ALTER TABLE sale_ingredients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated users all actions on sale_ingredients" ON sale_ingredients;
CREATE POLICY "Allow authenticated users all actions on sale_ingredients"
  ON sale_ingredients FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Let activity_log record reversals
ALTER TABLE activity_log DROP CONSTRAINT IF EXISTS activity_log_activity_type_check;
ALTER TABLE activity_log ADD CONSTRAINT activity_log_activity_type_check
  CHECK (activity_type IN (
    'sale', 'purchase', 'adjustment', 'day_open', 'day_close',
    'recipe_change', 'product_change', 'sale_deleted', 'purchase_deleted',
    'adjustment_deleted', 'product_deleted', 'inventory_deleted',
    'day_reopened', 'day_deleted', 'purchase_edited'
  ));

-- =====================================================
-- UNIT CONVERSION HELPER
-- =====================================================
-- Converts a quantity from one unit into another compatible unit.
-- Raises if the units are incompatible, so bad data fails loudly.

CREATE OR REPLACE FUNCTION convert_quantity(
  p_quantity DECIMAL,
  p_from_unit TEXT,
  p_to_unit TEXT
) RETURNS DECIMAL AS $$
BEGIN
  IF p_from_unit = p_to_unit THEN
    RETURN p_quantity;
  END IF;

  IF NOT units_compatible(p_from_unit, p_to_unit) THEN
    RAISE EXCEPTION 'Cannot convert % to %: incompatible units', p_from_unit, p_to_unit;
  END IF;

  RETURN convert_to_base_unit(p_quantity, p_from_unit)
         / convert_to_base_unit(1, p_to_unit);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- =====================================================
-- RECORD A SALE (atomic)
-- =====================================================
-- Deducts stock per the CURRENT recipe and snapshots exactly what it took.
-- All-or-nothing: if any ingredient fails, the whole sale rolls back.

CREATE OR REPLACE FUNCTION record_sale(
  p_selling_day_id UUID,
  p_product_id UUID,
  p_quantity INTEGER,
  p_payment_method TEXT,
  p_user_id UUID
) RETURNS UUID AS $$
DECLARE
  v_sale_id UUID;
  v_price DECIMAL;
  v_product_name TEXT;
  v_recipe RECORD;
  v_deduction DECIMAL;
BEGIN
  IF p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be greater than zero';
  END IF;

  SELECT price, name INTO v_price, v_product_name
  FROM products WHERE id = p_product_id;

  IF v_price IS NULL THEN
    RAISE EXCEPTION 'Product not found';
  END IF;

  INSERT INTO sales (
    selling_day_id, product_id, quantity, price_at_time,
    payment_method, total_amount, recorded_by
  ) VALUES (
    p_selling_day_id, p_product_id, p_quantity, v_price,
    p_payment_method, v_price * p_quantity, p_user_id
  ) RETURNING id INTO v_sale_id;

  -- Deduct each recipe ingredient, converting into the item's own unit
  FOR v_recipe IN
    SELECT r.quantity, r.unit, r.inventory_item_id, i.unit AS item_unit
    FROM recipes r
    JOIN inventory_items i ON i.id = r.inventory_item_id
    WHERE r.product_id = p_product_id
  LOOP
    v_deduction := convert_quantity(
      v_recipe.quantity * p_quantity,
      v_recipe.unit,
      v_recipe.item_unit
    );

    UPDATE inventory_items
    SET current_quantity = current_quantity - v_deduction
    WHERE id = v_recipe.inventory_item_id;

    -- Snapshot so a later delete restores the true amount
    INSERT INTO sale_ingredients (sale_id, inventory_item_id, quantity_deducted, unit)
    VALUES (v_sale_id, v_recipe.inventory_item_id, v_deduction, v_recipe.item_unit);
  END LOOP;

  INSERT INTO activity_log (
    activity_type, description, user_id, selling_day_id, reference_id, reference_type
  ) VALUES (
    'sale',
    p_quantity || ' x ' || v_product_name || ' sold (' || p_payment_method || ')',
    p_user_id, p_selling_day_id, v_sale_id::TEXT, 'sale'
  );

  RETURN v_sale_id;
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

-- =====================================================
-- DELETE A SALE (atomic, restores stock)
-- =====================================================

CREATE OR REPLACE FUNCTION delete_sale(
  p_sale_id UUID,
  p_user_id UUID
) RETURNS VOID AS $$
DECLARE
  v_sale RECORD;
  v_product_name TEXT;
  v_ing RECORD;
BEGIN
  SELECT * INTO v_sale FROM sales WHERE id = p_sale_id;
  IF v_sale IS NULL THEN
    RAISE EXCEPTION 'Sale not found';
  END IF;

  SELECT name INTO v_product_name FROM products WHERE id = v_sale.product_id;

  -- Restore exactly what this sale deducted
  FOR v_ing IN
    SELECT inventory_item_id, quantity_deducted
    FROM sale_ingredients
    WHERE sale_id = p_sale_id AND inventory_item_id IS NOT NULL
  LOOP
    UPDATE inventory_items
    SET current_quantity = current_quantity + v_ing.quantity_deducted
    WHERE id = v_ing.inventory_item_id;
  END LOOP;

  DELETE FROM sales WHERE id = p_sale_id;

  INSERT INTO activity_log (activity_type, description, user_id, selling_day_id)
  VALUES (
    'sale_deleted',
    'Deleted sale: ' || v_sale.quantity || ' x ' || COALESCE(v_product_name, 'unknown')
      || ' (stock restored)',
    p_user_id, v_sale.selling_day_id
  );
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

-- =====================================================
-- EDIT A PURCHASE (atomic, difference-based)
-- =====================================================
-- Applies only the DELTA to stock. 10kg -> 15kg adds 5kg, never 15kg.
-- Handles the item changing, and unit changes within a compatible family.

CREATE OR REPLACE FUNCTION update_purchase(
  p_purchase_id UUID,
  p_quantity DECIMAL,
  p_unit TEXT,
  p_cost DECIMAL,
  p_supplier TEXT,
  p_notes TEXT,
  p_user_id UUID
) RETURNS VOID AS $$
DECLARE
  v_old RECORD;
  v_item_unit TEXT;
  v_old_in_item_unit DECIMAL;
  v_new_in_item_unit DECIMAL;
BEGIN
  IF p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be greater than zero';
  END IF;
  IF p_cost < 0 THEN
    RAISE EXCEPTION 'Cost cannot be negative';
  END IF;

  SELECT * INTO v_old FROM purchases WHERE id = p_purchase_id;
  IF v_old IS NULL THEN
    RAISE EXCEPTION 'Purchase not found';
  END IF;

  -- Only inventory purchases affect stock
  IF v_old.purchase_type = 'inventory' AND v_old.inventory_item_id IS NOT NULL THEN
    SELECT unit INTO v_item_unit FROM inventory_items WHERE id = v_old.inventory_item_id;

    v_old_in_item_unit := convert_quantity(v_old.quantity, v_old.unit, v_item_unit);
    v_new_in_item_unit := convert_quantity(p_quantity, p_unit, v_item_unit);

    -- Apply only the difference
    UPDATE inventory_items
    SET current_quantity = current_quantity - v_old_in_item_unit + v_new_in_item_unit
    WHERE id = v_old.inventory_item_id;
  END IF;

  UPDATE purchases
  SET quantity = p_quantity,
      unit = p_unit,
      cost = p_cost,
      supplier = p_supplier,
      notes = p_notes
  WHERE id = p_purchase_id;

  INSERT INTO activity_log (
    activity_type, description, user_id, reference_id, reference_type
  ) VALUES (
    'purchase_edited',
    'Edited purchase of ' || v_old.item_name || ': '
      || v_old.quantity || ' ' || v_old.unit || ' -> ' || p_quantity || ' ' || p_unit,
    p_user_id, p_purchase_id::TEXT, 'purchase'
  );
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

-- =====================================================
-- DELETE A PURCHASE (atomic, reverses stock)
-- =====================================================

CREATE OR REPLACE FUNCTION delete_purchase(
  p_purchase_id UUID,
  p_user_id UUID
) RETURNS VOID AS $$
DECLARE
  v_old RECORD;
  v_item_unit TEXT;
  v_to_remove DECIMAL;
BEGIN
  SELECT * INTO v_old FROM purchases WHERE id = p_purchase_id;
  IF v_old IS NULL THEN
    RAISE EXCEPTION 'Purchase not found';
  END IF;

  IF v_old.purchase_type = 'inventory' AND v_old.inventory_item_id IS NOT NULL THEN
    SELECT unit INTO v_item_unit FROM inventory_items WHERE id = v_old.inventory_item_id;
    v_to_remove := convert_quantity(v_old.quantity, v_old.unit, v_item_unit);

    UPDATE inventory_items
    SET current_quantity = current_quantity - v_to_remove
    WHERE id = v_old.inventory_item_id;
  END IF;

  DELETE FROM purchases WHERE id = p_purchase_id;

  INSERT INTO activity_log (activity_type, description, user_id)
  VALUES (
    'purchase_deleted',
    'Deleted purchase: ' || v_old.quantity || ' ' || v_old.unit || ' of ' || v_old.item_name
      || CASE WHEN v_old.purchase_type = 'inventory' THEN ' (stock reversed)' ELSE '' END,
    p_user_id
  );
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

-- =====================================================
-- DELETE AN INVENTORY ADJUSTMENT (atomic, reverses it)
-- =====================================================

CREATE OR REPLACE FUNCTION delete_adjustment(
  p_adjustment_id UUID,
  p_user_id UUID
) RETURNS VOID AS $$
DECLARE
  v_adj RECORD;
  v_item_name TEXT;
BEGIN
  SELECT * INTO v_adj FROM inventory_adjustments WHERE id = p_adjustment_id;
  IF v_adj IS NULL THEN
    RAISE EXCEPTION 'Adjustment not found';
  END IF;

  SELECT name INTO v_item_name FROM inventory_items WHERE id = v_adj.inventory_item_id;

  -- Undo the change it made
  UPDATE inventory_items
  SET current_quantity = current_quantity - v_adj.quantity_change
  WHERE id = v_adj.inventory_item_id;

  DELETE FROM inventory_adjustments WHERE id = p_adjustment_id;

  INSERT INTO activity_log (activity_type, description, user_id)
  VALUES (
    'adjustment_deleted',
    'Reversed adjustment on ' || COALESCE(v_item_name, 'unknown item')
      || ' (' || v_adj.quantity_change || ')',
    p_user_id
  );
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

-- =====================================================
-- RECORD AN INVENTORY ADJUSTMENT (atomic)
-- =====================================================

CREATE OR REPLACE FUNCTION record_adjustment(
  p_inventory_item_id UUID,
  p_quantity_change DECIMAL,
  p_adjustment_type TEXT,
  p_reason TEXT,
  p_user_id UUID
) RETURNS UUID AS $$
DECLARE
  v_adj_id UUID;
  v_item_name TEXT;
  v_unit TEXT;
BEGIN
  IF p_quantity_change = 0 THEN
    RAISE EXCEPTION 'Adjustment cannot be zero';
  END IF;

  SELECT name, unit INTO v_item_name, v_unit
  FROM inventory_items WHERE id = p_inventory_item_id;

  IF v_item_name IS NULL THEN
    RAISE EXCEPTION 'Inventory item not found';
  END IF;

  INSERT INTO inventory_adjustments (
    inventory_item_id, quantity_change, reason, adjustment_type, recorded_by
  ) VALUES (
    p_inventory_item_id, p_quantity_change, p_reason, p_adjustment_type, p_user_id
  ) RETURNING id INTO v_adj_id;

  UPDATE inventory_items
  SET current_quantity = current_quantity + p_quantity_change
  WHERE id = p_inventory_item_id;

  INSERT INTO activity_log (
    activity_type, description, user_id, reference_id, reference_type
  ) VALUES (
    'adjustment',
    v_item_name || ': ' || CASE WHEN p_quantity_change > 0 THEN '+' ELSE '' END
      || p_quantity_change || ' ' || v_unit || ' (' || p_adjustment_type || ')',
    p_user_id, v_adj_id::TEXT, 'adjustment'
  );

  RETURN v_adj_id;
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

-- =====================================================
-- DELETE A PRODUCT (safe: preserves sales history)
-- =====================================================
-- If the product was ever sold, we DISABLE it instead of deleting, so past
-- sales keep their product reference and revenue stays accurate.
-- If it was never sold, it's a genuine mistake and is fully removed.
-- Returns 'deleted' or 'disabled' so the UI can tell the user what happened.

CREATE OR REPLACE FUNCTION delete_product(
  p_product_id UUID,
  p_user_id UUID
) RETURNS TEXT AS $$
DECLARE
  v_name TEXT;
  v_sale_count INTEGER;
BEGIN
  SELECT name INTO v_name FROM products WHERE id = p_product_id;
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'Product not found';
  END IF;

  SELECT COUNT(*) INTO v_sale_count FROM sales WHERE product_id = p_product_id;

  IF v_sale_count > 0 THEN
    UPDATE products SET is_active = false WHERE id = p_product_id;

    INSERT INTO activity_log (activity_type, description, user_id)
    VALUES (
      'product_change',
      v_name || ' has ' || v_sale_count || ' past sale(s), so it was disabled '
        || 'instead of deleted to keep history accurate',
      p_user_id
    );

    RETURN 'disabled';
  END IF;

  -- Never sold: recipes cascade away with it
  DELETE FROM products WHERE id = p_product_id;

  INSERT INTO activity_log (activity_type, description, user_id)
  VALUES ('product_deleted', 'Deleted product: ' || v_name, p_user_id);

  RETURN 'deleted';
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

-- =====================================================
-- DELETE AN INVENTORY ITEM (safe)
-- =====================================================
-- Blocked when a recipe still uses it, with a clear message naming the
-- products, so stock can't silently vanish from under a recipe.

CREATE OR REPLACE FUNCTION delete_inventory_item(
  p_item_id UUID,
  p_user_id UUID
) RETURNS VOID AS $$
DECLARE
  v_name TEXT;
  v_used_by TEXT;
BEGIN
  SELECT name INTO v_name FROM inventory_items WHERE id = p_item_id;
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'Inventory item not found';
  END IF;

  SELECT string_agg(p.name, ', ') INTO v_used_by
  FROM recipes r
  JOIN products p ON p.id = r.product_id
  WHERE r.inventory_item_id = p_item_id;

  IF v_used_by IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot delete %: still used in recipes for %. Remove it from those recipes first.',
      v_name, v_used_by;
  END IF;

  -- Purchase history keeps its rows (inventory_item_id becomes NULL),
  -- so past spending stays in the books.
  DELETE FROM inventory_items WHERE id = p_item_id;

  INSERT INTO activity_log (activity_type, description, user_id)
  VALUES ('inventory_deleted', 'Deleted inventory item: ' || v_name, p_user_id);
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

-- =====================================================
-- REOPEN / DELETE A SELLING DAY
-- =====================================================
-- Closed the day too early? Reopen it. Opened the wrong date? Delete it,
-- but only when nothing was recorded against it.

CREATE OR REPLACE FUNCTION reopen_selling_day(
  p_day_id UUID,
  p_user_id UUID
) RETURNS VOID AS $$
DECLARE
  v_date DATE;
BEGIN
  SELECT date INTO v_date FROM selling_days WHERE id = p_day_id;
  IF v_date IS NULL THEN
    RAISE EXCEPTION 'Selling day not found';
  END IF;

  UPDATE selling_days
  SET status = 'open',
      closing_cash = NULL,
      expected_closing_cash = NULL,
      closed_by = NULL,
      closed_at = NULL
  WHERE id = p_day_id;

  INSERT INTO activity_log (activity_type, description, user_id, selling_day_id)
  VALUES ('day_reopened', 'Reopened selling day ' || v_date, p_user_id, p_day_id);
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

CREATE OR REPLACE FUNCTION delete_selling_day(
  p_day_id UUID,
  p_user_id UUID
) RETURNS VOID AS $$
DECLARE
  v_date DATE;
  v_sales INTEGER;
  v_purchases INTEGER;
BEGIN
  SELECT date INTO v_date FROM selling_days WHERE id = p_day_id;
  IF v_date IS NULL THEN
    RAISE EXCEPTION 'Selling day not found';
  END IF;

  SELECT COUNT(*) INTO v_sales FROM sales WHERE selling_day_id = p_day_id;
  SELECT COUNT(*) INTO v_purchases FROM purchases WHERE selling_day_id = p_day_id;

  IF v_sales > 0 OR v_purchases > 0 THEN
    RAISE EXCEPTION 'Cannot delete this day: it has % sale(s) and % purchase(s). Delete those first.',
      v_sales, v_purchases;
  END IF;

  DELETE FROM selling_days WHERE id = p_day_id;

  INSERT INTO activity_log (activity_type, description, user_id)
  VALUES ('day_deleted', 'Deleted empty selling day ' || v_date, p_user_id);
END;
$$ LANGUAGE plpgsql SECURITY INVOKER;

-- =====================================================
-- BACKFILL: snapshots for sales recorded before this migration
-- =====================================================
-- Older sales have no sale_ingredients rows. Reconstruct them from the
-- current recipe so those sales can still be deleted with stock restored.
-- Best-effort: if the recipe changed since, the estimate may differ slightly.

INSERT INTO sale_ingredients (sale_id, inventory_item_id, quantity_deducted, unit)
SELECT s.id,
       r.inventory_item_id,
       convert_quantity(r.quantity * s.quantity, r.unit, i.unit),
       i.unit
FROM sales s
JOIN recipes r ON r.product_id = s.product_id
JOIN inventory_items i ON i.id = r.inventory_item_id
WHERE NOT EXISTS (
  SELECT 1 FROM sale_ingredients si WHERE si.sale_id = s.id
)
AND units_compatible(r.unit, i.unit);

-- =====================================================
-- GRANTS
-- =====================================================

GRANT EXECUTE ON FUNCTION record_sale(UUID, UUID, INTEGER, TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_sale(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION update_purchase(UUID, DECIMAL, TEXT, DECIMAL, TEXT, TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_purchase(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION record_adjustment(UUID, DECIMAL, TEXT, TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_adjustment(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_product(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_inventory_item(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION reopen_selling_day(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION delete_selling_day(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION convert_quantity(DECIMAL, TEXT, TEXT) TO authenticated;
