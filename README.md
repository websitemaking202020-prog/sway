# Sway - Juice Stand Management

A mobile-first PWA for managing Sway's juice stand operations at La Brisa Bali.

## Features

- **Dashboard**: Real-time revenue, expenses, and performance metrics
- **Quick Sales**: Fast product selection with automatic inventory deduction
- **Inventory Management**: Track ingredients, low-stock alerts, and adjustments
- **Purchases & Expenses**: Record inventory purchases and business expenses
- **Products & Recipes**: Manage drinks with ingredient recipes
- **Daily Operations**: Open/close selling days with cash reconciliation
- **History & Reports**: Transaction logs and weekly performance analysis

## Tech Stack

- **Frontend**: Next.js 15 (App Router), React, TypeScript
- **Styling**: Tailwind CSS
- **Backend**: Supabase (PostgreSQL + Auth)
- **Deployment**: Vercel
- **PWA**: Progressive Web App with offline support

## Getting Started

### Prerequisites

- Node.js 18+
- A Supabase project
- Vercel account (for deployment)

### Setup

1. **Clone and install dependencies**:
```bash
npm install
```

2. **Configure Supabase**:

Create a Supabase project at https://supabase.com

Run the migration in your Supabase SQL editor:
```bash
# Copy contents of supabase/migrations/001_initial_schema.sql
# Paste and run in Supabase SQL Editor
```

3. **Environment Variables**:

Copy `.env.local.example` to `.env.local` and fill in your Supabase credentials:
```bash
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

4. **Create User Accounts**:

In your Supabase dashboard, go to Authentication > Users and create accounts for:
- bianca@sway.com
- jai@sway.com
- kyle@sway.com

Set passwords for each user (passwords should be configured via environment variables in production).

After creating users, insert their profiles:
```sql
INSERT INTO user_profiles (id, email, name)
VALUES 
  ('user_id_1', 'bianca@sway.com', 'Bianca'),
  ('user_id_2', 'jai@sway.com', 'Jai'),
  ('user_id_3', 'kyle@sway.com', 'Kyle');
```

5. **Run Development Server**:
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Deployment to Vercel

1. **Push to GitHub**:
```bash
git add .
git commit -m "Initial Sway app"
git push origin main
```

2. **Deploy on Vercel**:
- Go to https://vercel.com
- Import your GitHub repository
- Add environment variables:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- Deploy

3. **Install as PWA**:
- Open the deployed URL on your mobile device
- Use "Add to Home Screen" option
- App will function like a native mobile app

## Project Structure

```
sway/
├── app/
│   ├── (app)/          # Main app routes (protected)
│   │   ├── page.tsx    # Dashboard
│   │   ├── sell/       # Sales recording
│   │   ├── inventory/  # Inventory management
│   │   └── more/       # Settings & additional features
│   ├── login/          # Authentication
│   └── layout.tsx      # Root layout
├── components/         # Reusable UI components
├── lib/
│   ├── supabase/      # Supabase client configuration
│   ├── contexts/      # React contexts (auth, etc.)
│   ├── types/         # TypeScript types
│   └── utils/         # Utility functions
├── public/            # Static assets (icons, manifest)
└── supabase/
    └── migrations/    # Database schema
```

## Core Workflow

1. **Open Selling Day**: Start the day with opening cash
2. **Record Sales**: Quick product selection with payment method
3. **Automatic Inventory Deduction**: Based on product recipes
4. **Track Purchases**: Add inventory or record expenses
5. **Close Day**: Reconcile cash and view daily summary
6. **Analyze Performance**: Weekly revenue and profit tracking

## Database Schema

Key tables:
- `inventory_items`: Ingredients and supplies
- `products`: Drinks/juices
- `recipes`: Product ingredients (links products to inventory)
- `selling_days`: Daily operation periods
- `sales`: Recorded sales transactions
- `purchases`: Inventory purchases and expenses
- `inventory_adjustments`: Manual stock corrections
- `activity_log`: Transaction history

## Security

- Row Level Security (RLS) enabled on all tables
- Authenticated users only (3 team members)
- No public registration
- Passwords managed via Supabase Auth
- Environment variables for sensitive credentials

## Mobile Optimization

- Touch-friendly button sizes
- Bottom navigation for easy thumb access
- Minimal taps to complete actions
- Optimized for Sunday market conditions
- Works offline with PWA caching

## Support

For issues or questions, contact the Sway development team.

## License

Private - For Sway internal use only.
