# Sway Deployment Guide

## Prerequisites

1. Supabase account and project
2. Vercel account
3. GitHub repository

## Step 1: Set Up Supabase

### 1.1 Create Supabase Project

1. Go to https://supabase.com
2. Create a new project
3. Note your project URL and anon key

### 1.2 Run Database Migration

1. Open your Supabase project dashboard
2. Go to SQL Editor
3. Copy the entire contents of `supabase/migrations/001_initial_schema.sql`
4. Paste and run in the SQL Editor
5. Verify tables are created in the Table Editor

### 1.3 Create User Accounts

1. Go to Authentication > Users
2. Click "Add user" and create three users:
   - Email: bianca@sway.com, Password: [secure password]
   - Email: jai@sway.com, Password: [secure password]
   - Email: kyle@sway.com, Password: [secure password]

**Important**: Store these passwords securely. They should NOT be committed to the repository.

3. After creating users, get their user IDs from the Users table
4. Go to SQL Editor and run:

```sql
INSERT INTO user_profiles (id, email, name)
VALUES 
  ('uuid-from-bianca-user', 'bianca@sway.com', 'Bianca'),
  ('uuid-from-jai-user', 'jai@sway.com', 'Jai'),
  ('uuid-from-kyle-user', 'kyle@sway.com', 'Kyle');
```

Replace the UUIDs with the actual user IDs from step 2.

### 1.4 Verify RLS Policies

Ensure Row Level Security is enabled on all tables:

```sql
-- Check RLS is enabled
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public';
```

All tables should show `rowsecurity = true`.

## Step 2: Deploy to Vercel

### 2.1 Push to GitHub

```bash
git add .
git commit -m "Initial Sway deployment"
git push origin main
```

### 2.2 Import to Vercel

1. Go to https://vercel.com
2. Click "Add New" > "Project"
3. Import your GitHub repository
4. Configure project:
   - Framework Preset: Next.js
   - Root Directory: ./
   - Build Command: `npm run build`
   - Output Directory: .next

### 2.3 Add Environment Variables

In Vercel project settings, add:

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

Get these from your Supabase project settings > API.

### 2.4 Deploy

Click "Deploy" and wait for the build to complete.

## Step 3: Seed Initial Data (Optional)

Once deployed, you may want to add some initial products and inventory items:

### Example Products

```sql
INSERT INTO products (name, price, is_active) VALUES
  ('Orange Juice', 45000, true),
  ('Mango Juice', 50000, true),
  ('Green Juice', 55000, true),
  ('Lemonade', 40000, true);
```

### Example Inventory Items

```sql
INSERT INTO inventory_items (name, category, unit, current_quantity, low_stock_threshold, is_consumable) VALUES
  ('Oranges', 'fruits', 'kg', 0, 5, true),
  ('Mangoes', 'fruits', 'kg', 0, 5, true),
  ('Spinach', 'ingredients', 'kg', 0, 2, true),
  ('Ice', 'ingredients', 'kg', 0, 10, true),
  ('Sugar', 'ingredients', 'kg', 0, 3, true),
  ('Cups', 'packaging', 'pieces', 0, 100, true);
```

### Example Recipes

After creating products and inventory, link them with recipes:

```sql
-- Orange Juice recipe (adjust IDs based on your data)
INSERT INTO recipes (product_id, inventory_item_id, quantity, unit) VALUES
  ('orange-juice-product-id', 'oranges-inventory-id', 250, 'g'),
  ('orange-juice-product-id', 'ice-inventory-id', 100, 'g'),
  ('orange-juice-product-id', 'sugar-inventory-id', 15, 'g');
```

## Step 4: Install as PWA

### On Mobile Device

1. Open the Vercel deployment URL on your phone
2. iOS: Tap Share > "Add to Home Screen"
3. Android: Tap Menu > "Add to Home Screen" or "Install"
4. The app icon will appear on your home screen

### Test PWA Features

1. Open the app from home screen (should open without browser UI)
2. Test offline functionality
3. Verify the app feels native

## Step 5: Initial Setup in App

### 5.1 Open a Selling Day

1. Log in with one of the created accounts
2. Go to More > Open/Close Day
3. Click "Open Selling Day"
4. Enter opening cash amount
5. Click "Open Day"

### 5.2 Record a Test Sale

1. Go to Sell tab
2. Select a product and quantity
3. Choose payment method
4. Click "Record Sale"
5. Verify inventory is deducted (if recipes are set up)

### 5.3 Add Inventory

1. Go to More > Purchases
2. Click "New Purchase"
3. Select or create inventory item
4. Enter quantity and cost
5. Save purchase
6. Verify inventory increases

## Troubleshooting

### Build Fails on Vercel

- Check that all dependencies are in `package.json`
- Verify Next.js config is valid
- Check build logs for specific errors

### Authentication Not Working

- Verify Supabase URL and anon key are correct
- Check that users exist in Supabase Auth
- Verify RLS policies are set up correctly

### Sales Not Recording

- Ensure a selling day is open
- Check that products exist and are active
- Verify user is authenticated

### Inventory Not Updating

- Check that recipes exist for products
- Verify inventory items have compatible units
- Check browser console for errors

## Monitoring

### Supabase Dashboard

- Monitor API usage
- Check database size
- Review auth logs

### Vercel Dashboard

- Check deployment status
- Monitor bandwidth usage
- Review function logs

## Backup

Regular backups are recommended:

1. Supabase: Use built-in backup features
2. Database export: Go to Database > Backups
3. Download exports regularly

## Updates

To deploy updates:

```bash
git add .
git commit -m "Update description"
git push origin main
```

Vercel will automatically deploy the changes.

## Security Checklist

- ✅ RLS enabled on all tables
- ✅ Environment variables not in code
- ✅ User passwords stored securely (not in repo)
- ✅ HTTPS enabled (automatic with Vercel)
- ✅ Auth required for all app routes
- ✅ No public registration enabled

## Support

For issues during deployment:
- Check Vercel deployment logs
- Review Supabase logs
- Test locally first with `npm run dev`
