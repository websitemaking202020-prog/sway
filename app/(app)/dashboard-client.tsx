'use client'

import { createClient } from '@/lib/supabase/client'
import { formatCurrency, getTodayDate, getWeekStart, getWeekEnd } from '@/lib/utils'
import { TrendingUp, DollarSign, ShoppingBag, AlertCircle, Package } from 'lucide-react'
import { useEffect, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip } from 'recharts'

type DashboardStats = {
  todayRevenue: number
  weekRevenue: number
  weekExpenses: number
  weekProfit: number
  drinksSold: number
  lowStockItems: number
  bestSeller: string | null
}

type WeeklyData = {
  date: string
  revenue: number
  dayName: string
}

export default function DashboardClient() {
  const [stats, setStats] = useState<DashboardStats>({
    todayRevenue: 0,
    weekRevenue: 0,
    weekExpenses: 0,
    weekProfit: 0,
    drinksSold: 0,
    lowStockItems: 0,
    bestSeller: null,
  })
  const [weeklyData, setWeeklyData] = useState<WeeklyData[]>([])
  const [loading, setLoading] = useState(true)
  const supabase = createClient()

  useEffect(() => {
    fetchDashboardData()
  }, [])

  async function fetchDashboardData() {
    try {
      const today = getTodayDate()
      const weekStart = getWeekStart().toISOString().split('T')[0]
      const weekEnd = getWeekEnd().toISOString().split('T')[0]

      // Get today's selling day
      const { data: todayDay } = await supabase
        .from('selling_days')
        .select('id')
        .eq('date', today)
        .single()

      // Get this week's selling days
      const { data: weekDays } = await supabase
        .from('selling_days')
        .select('id, date')
        .gte('date', weekStart)
        .lte('date', weekEnd)

      const weekDayIds = weekDays?.map((d) => d.id) || []

      // Today's revenue
      let todayRevenue = 0
      if (todayDay) {
        const { data: todaySales } = await supabase
          .from('sales')
          .select('total_amount')
          .eq('selling_day_id', todayDay.id)

        todayRevenue = todaySales?.reduce((sum, s) => sum + Number(s.total_amount), 0) || 0
      }

      // Week's revenue
      let weekRevenue = 0
      let drinksSold = 0
      if (weekDayIds.length > 0) {
        const { data: weekSales } = await supabase
          .from('sales')
          .select('total_amount, quantity')
          .in('selling_day_id', weekDayIds)

        weekRevenue = weekSales?.reduce((sum, s) => sum + Number(s.total_amount), 0) || 0
        drinksSold = weekSales?.reduce((sum, s) => sum + s.quantity, 0) || 0
      }

      // Week's expenses
      const { data: weekPurchases } = await supabase
        .from('purchases')
        .select('cost')
        .gte('created_at', weekStart)
        .lte('created_at', weekEnd + 'T23:59:59')

      const weekExpenses = weekPurchases?.reduce((sum, p) => sum + Number(p.cost), 0) || 0

      // Low stock items
      const { data: lowStock } = await supabase
        .from('inventory_items')
        .select('id')
        .eq('is_consumable', true)
        .lte('current_quantity', 'low_stock_threshold')

      const lowStockItems = lowStock?.length || 0

      // Best seller (this week)
      let bestSeller = null
      if (weekDayIds.length > 0) {
        const { data: productSales } = await supabase
          .from('sales')
          .select('product_id, quantity, products(name)')
          .in('selling_day_id', weekDayIds)

        if (productSales && productSales.length > 0) {
          const salesByProduct = productSales.reduce((acc: any, sale: any) => {
            const productName = sale.products?.name || 'Unknown'
            acc[productName] = (acc[productName] || 0) + sale.quantity
            return acc
          }, {})

          const topProduct = Object.entries(salesByProduct).reduce((a: any, b: any) =>
            a[1] > b[1] ? a : b
          )
          bestSeller = topProduct[0]
        }
      }

      // Weekly chart data (last 4 weeks of Sundays)
      const chartData: WeeklyData[] = []
      for (let i = 3; i >= 0; i--) {
        const date = new Date()
        date.setDate(date.getDate() - (i * 7))
        const sunday = getWeekStart(date)
        const sundayStr = sunday.toISOString().split('T')[0]

        const { data: dayData } = await supabase
          .from('selling_days')
          .select('id')
          .eq('date', sundayStr)
          .single()

        let revenue = 0
        if (dayData) {
          const { data: sales } = await supabase
            .from('sales')
            .select('total_amount')
            .eq('selling_day_id', dayData.id)

          revenue = sales?.reduce((sum, s) => sum + Number(s.total_amount), 0) || 0
        }

        chartData.push({
          date: sundayStr,
          revenue,
          dayName: new Intl.DateTimeFormat('id-ID', { month: 'short', day: 'numeric' }).format(sunday),
        })
      }

      setStats({
        todayRevenue,
        weekRevenue,
        weekExpenses,
        weekProfit: weekRevenue - weekExpenses,
        drinksSold,
        lowStockItems,
        bestSeller,
      })
      setWeeklyData(chartData)
    } catch (error) {
      console.error('Error fetching dashboard data:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-foreground/60">Loading...</div>
      </div>
    )
  }

  return (
    <div className="p-4 space-y-6 max-w-2xl mx-auto">
      {/* Header */}
      <div className="pt-2">
        <h1 className="text-2xl font-semibold mb-1">Dashboard</h1>
        <p className="text-foreground/60 text-sm">
          {new Intl.DateTimeFormat('id-ID', {
            weekday: 'long',
            month: 'long',
            day: 'numeric'
          }).format(new Date())}
        </p>
      </div>

      {/* Today's Performance */}
      <div className="bg-foreground text-background p-6 rounded-3xl">
        <div className="flex items-center gap-2 mb-2">
          <DollarSign size={20} />
          <span className="text-sm font-medium opacity-80">Today's Revenue</span>
        </div>
        <div className="text-3xl font-semibold">{formatCurrency(stats.todayRevenue)}</div>
      </div>

      {/* Week Stats Grid */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-card border-2 border-border p-4 rounded-3xl">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp size={18} className="text-foreground/60" />
            <span className="text-xs font-medium text-foreground/60">Week Revenue</span>
          </div>
          <div className="text-xl font-semibold">{formatCurrency(stats.weekRevenue)}</div>
        </div>

        <div className="bg-card border-2 border-border p-4 rounded-3xl">
          <div className="flex items-center gap-2 mb-2">
            <ShoppingBag size={18} className="text-foreground/60" />
            <span className="text-xs font-medium text-foreground/60">Drinks Sold</span>
          </div>
          <div className="text-xl font-semibold">{stats.drinksSold}</div>
        </div>

        <div className="bg-card border-2 border-border p-4 rounded-3xl">
          <div className="flex items-center gap-2 mb-2">
            <DollarSign size={18} className="text-foreground/60" />
            <span className="text-xs font-medium text-foreground/60">Week Expenses</span>
          </div>
          <div className="text-xl font-semibold">{formatCurrency(stats.weekExpenses)}</div>
        </div>

        <div className="bg-card border-2 border-border p-4 rounded-3xl">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp size={18} className="text-foreground/60" />
            <span className="text-xs font-medium text-foreground/60">Est. Profit</span>
          </div>
          <div className="text-xl font-semibold">{formatCurrency(stats.weekProfit)}</div>
        </div>
      </div>

      {/* Alerts */}
      {stats.lowStockItems > 0 && (
        <div className="bg-orange-50 border-2 border-orange-200 p-4 rounded-3xl flex items-start gap-3">
          <AlertCircle size={20} className="text-orange-600 mt-0.5 flex-shrink-0" />
          <div>
            <div className="font-medium text-orange-900">Low Stock Alert</div>
            <div className="text-sm text-orange-700">
              {stats.lowStockItems} item{stats.lowStockItems > 1 ? 's' : ''} running low
            </div>
          </div>
        </div>
      )}

      {/* Best Seller */}
      {stats.bestSeller && (
        <div className="bg-card border-2 border-border p-4 rounded-3xl">
          <div className="flex items-center gap-2 mb-1">
            <Package size={18} className="text-foreground/60" />
            <span className="text-sm font-medium text-foreground/60">Best Seller This Week</span>
          </div>
          <div className="text-lg font-semibold">{stats.bestSeller}</div>
        </div>
      )}

      {/* Weekly Performance Chart */}
      <div className="bg-card border-2 border-border p-6 rounded-3xl">
        <h2 className="text-lg font-semibold mb-4">Weekly Performance</h2>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyData}>
              <XAxis
                dataKey="dayName"
                stroke="#1a1a1a"
                fontSize={12}
                tickLine={false}
              />
              <YAxis
                stroke="#1a1a1a"
                fontSize={12}
                tickLine={false}
                tickFormatter={(value) => `${value / 1000}k`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#ffffff',
                  border: '2px solid #1a1a1a',
                  borderRadius: '12px',
                  fontSize: '14px',
                }}
                formatter={(value) => formatCurrency(Number(value || 0))}
                labelStyle={{ color: '#1a1a1a', fontWeight: 600 }}
              />
              <Bar
                dataKey="revenue"
                fill="#1a1a1a"
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
