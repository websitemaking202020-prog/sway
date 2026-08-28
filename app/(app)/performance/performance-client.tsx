'use client'

import { createClient } from '@/lib/supabase/client'
import { formatCurrency, getRecentWeeks, toDateKey } from '@/lib/utils'
import { TrendingDown, TrendingUp } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

// Palette validated for this surface (#ffffff card) with the dataviz validator:
// worst adjacent CVD ΔE 9.2, normal-vision ΔE 27.6. Aqua sits under 3:1
// contrast, so every series it paints also carries a direct label or legend.
const SERIES = {
  revenue: '#2a78d6', // blue   — slot 1
  expenses: '#eb6834', // orange — slot 2
  profit: '#1baf7a', // aqua   — slot 3
}
const INK_MUTED = '#898781'
const GRID = '#e1e0d9'

type WeekPoint = {
  weekStart: string
  label: string
  revenue: number
  expenses: number
  profit: number
  drinks: number
}

type ProductPoint = {
  name: string
  quantity: number
  revenue: number
}

const RANGES = [4, 8, 12] as const

// Supabase types an embedded relation as an array even for a to-one join,
// so accept either shape and fall back when the product row is gone.
function productName(relation: unknown): string {
  const row = Array.isArray(relation) ? relation[0] : relation
  const name = (row as { name?: string } | null)?.name
  return name ?? 'Deleted drink'
}

/** Shared tooltip so every chart reads the same. Values stay in text ink; the
 *  small colour chip beside each row carries series identity. */
function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: { name?: string; value?: number; color?: string }[]
  label?: string
}) {
  if (!active || !payload?.length) return null

  return (
    <div className="bg-card border-2 border-border rounded-2xl px-3 py-2 text-sm shadow-sm">
      <div className="font-medium mb-1">{label}</div>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 rounded-sm shrink-0"
            style={{ backgroundColor: entry.color }}
          />
          <span className="text-foreground/60">{entry.name}</span>
          <span className="ml-auto font-medium tabular-nums">
            {formatCurrency(Number(entry.value ?? 0))}
          </span>
        </div>
      ))}
    </div>
  )
}

/** Compact axis money labels: 1.2jt / 450rb (Indonesian juta / ribu). */
function shortMoney(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}jt`
  if (Math.abs(value) >= 1_000) return `${Math.round(value / 1_000)}rb`
  return String(value)
}

export default function PerformanceClient() {
  const [weekCount, setWeekCount] = useState<(typeof RANGES)[number]>(8)
  const [weeks, setWeeks] = useState<WeekPoint[]>([])
  const [products, setProducts] = useState<ProductPoint[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const range = useMemo(() => getRecentWeeks(weekCount), [weekCount])

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError('')

      try {
        const supabase = createClient()
        const oldest = range[range.length - 1].start
        const newest = range[0].end

        const [daysRes, purchasesRes] = await Promise.all([
          supabase
            .from('selling_days')
            .select('id, date')
            .gte('date', oldest)
            .lte('date', newest),
          supabase
            .from('purchases')
            .select('cost, created_at')
            .gte('created_at', oldest)
            .lte('created_at', `${newest}T23:59:59`),
        ])
        if (daysRes.error) throw daysRes.error
        if (purchasesRes.error) throw purchasesRes.error

        const dayIds = (daysRes.data ?? []).map((d) => d.id)
        const salesRes =
          dayIds.length > 0
            ? await supabase
                .from('sales')
                .select('selling_day_id, quantity, total_amount, products(name)')
                .in('selling_day_id', dayIds)
            : { data: [], error: null }
        if (salesRes.error) throw salesRes.error

        const dateById = new Map((daysRes.data ?? []).map((d) => [d.id, d.date]))

        // Bucket each sale and purchase into the week that contains its date.
        const weekOf = (date: string) =>
          range.find((w) => date >= w.start && date <= w.end)?.start

        const points: WeekPoint[] = range
          .map((week) => ({
            weekStart: week.start,
            // Drop the "This week (...)" prefix — the axis needs a short label.
            label: week.label.replace(/^This week \(|\)$/g, ''),
            revenue: 0,
            expenses: 0,
            profit: 0,
            drinks: 0,
          }))
          .reverse() // oldest first, so time reads left to right

        const byWeek = new Map(points.map((p) => [p.weekStart, p]))

        for (const sale of salesRes.data ?? []) {
          const date = dateById.get(sale.selling_day_id)
          const key = date ? weekOf(date) : undefined
          const point = key ? byWeek.get(key) : undefined
          if (!point) continue
          point.revenue += Number(sale.total_amount)
          point.drinks += sale.quantity
        }

        for (const purchase of purchasesRes.data ?? []) {
          const key = weekOf(purchase.created_at.split('T')[0])
          const point = key ? byWeek.get(key) : undefined
          if (!point) continue
          point.expenses += Number(purchase.cost)
        }

        for (const point of points) {
          point.profit = point.revenue - point.expenses
        }

        // Top drinks across the whole selected range.
        const productTotals = new Map<string, ProductPoint>()
        for (const sale of salesRes.data ?? []) {
          const name = productName(sale.products)
          const entry = productTotals.get(name) ?? { name, quantity: 0, revenue: 0 }
          entry.quantity += sale.quantity
          entry.revenue += Number(sale.total_amount)
          productTotals.set(name, entry)
        }

        const topProducts = [...productTotals.values()]
          .sort((a, b) => b.quantity - a.quantity)
          .slice(0, 6)

        if (!cancelled) {
          setWeeks(points)
          setProducts(topProducts)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load performance data')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [range])

  const weeksWithSales = weeks.filter((w) => w.revenue > 0)
  const totals = weeks.reduce(
    (acc, w) => ({
      revenue: acc.revenue + w.revenue,
      expenses: acc.expenses + w.expenses,
      drinks: acc.drinks + w.drinks,
    }),
    { revenue: 0, expenses: 0, drinks: 0 }
  )
  const avgRevenue =
    weeksWithSales.length > 0 ? totals.revenue / weeksWithSales.length : 0

  // Trend: latest trading week against the one before it.
  const traded = weeksWithSales.slice(-2)
  const trend =
    traded.length === 2 && traded[0].revenue > 0
      ? ((traded[1].revenue - traded[0].revenue) / traded[0].revenue) * 100
      : null

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-foreground/60">Loading...</div>
      </div>
    )
  }

  const hasData = weeksWithSales.length > 0

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <div className="pt-2">
        <h1 className="text-2xl font-semibold mb-1">Performance</h1>
        <p className="text-foreground/60 text-sm">Weekly analysis and insights</p>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border-2 border-red-200 rounded-2xl text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Range filter — one row above the charts */}
      <div className="flex gap-2">
        {RANGES.map((count) => (
          <button
            key={count}
            onClick={() => setWeekCount(count)}
            className={`flex-1 py-2 px-4 rounded-2xl border-2 font-medium text-sm transition-all ${
              weekCount === count
                ? 'bg-foreground text-background border-foreground'
                : 'bg-background text-foreground border-border'
            }`}
          >
            {count} weeks
          </button>
        ))}
      </div>

      {!hasData ? (
        <div className="bg-muted border-2 border-border p-6 rounded-3xl text-center">
          <p className="font-medium mb-1">No sales in this period yet</p>
          <p className="text-sm text-foreground/60">
            Charts appear here once you record your first sales. Open a selling
            day and record a sale to get started.
          </p>
        </div>
      ) : (
        <>
          {/* Headline figures */}
          <div className="bg-foreground text-background p-6 rounded-3xl">
            <div className="text-sm text-background/70 mb-1">
              Average per trading week
            </div>
            <div className="text-3xl font-semibold mb-3">
              {formatCurrency(avgRevenue)}
            </div>
            {trend !== null && (
              <div className="flex items-center gap-1.5 text-sm">
                {trend >= 0 ? (
                  <TrendingUp size={16} className="text-background/90" />
                ) : (
                  <TrendingDown size={16} className="text-background/90" />
                )}
                <span className="text-background/90">
                  {trend >= 0 ? '+' : ''}
                  {trend.toFixed(0)}% vs previous week
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-card border-2 border-border p-4 rounded-3xl">
              <div className="text-xs text-foreground/60 mb-1">Total revenue</div>
              <div className="text-xl font-semibold tabular-nums">
                {formatCurrency(totals.revenue)}
              </div>
            </div>
            <div className="bg-card border-2 border-border p-4 rounded-3xl">
              <div className="text-xs text-foreground/60 mb-1">Total profit</div>
              <div className="text-xl font-semibold tabular-nums">
                {formatCurrency(totals.revenue - totals.expenses)}
              </div>
            </div>
          </div>

          {/* Revenue vs expenses — grouped bars, 2px gap between the pair */}
          <div className="bg-card border-2 border-border p-5 rounded-3xl">
            <h2 className="font-semibold mb-1">Revenue and expenses</h2>
            <p className="text-xs text-foreground/60 mb-4">
              Per week over the last {weekCount} weeks
            </p>

            {/* Legend: identity never rests on colour alone */}
            <div className="flex gap-4 mb-3 text-xs">
              <span className="flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-sm"
                  style={{ backgroundColor: SERIES.revenue }}
                />
                Revenue
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-sm"
                  style={{ backgroundColor: SERIES.expenses }}
                />
                Expenses
              </span>
            </div>

            <div className="h-56 -ml-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeks} barGap={2}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke={INK_MUTED}
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: GRID }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    stroke={INK_MUTED}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={44}
                    tickFormatter={shortMoney}
                  />
                  <Tooltip
                    content={<ChartTooltip />}
                    cursor={{ fill: 'rgba(26,26,26,0.04)' }}
                  />
                  <Bar
                    dataKey="revenue"
                    name="Revenue"
                    fill={SERIES.revenue}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={18}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Expenses"
                    fill={SERIES.expenses}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={18}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Profit trend — single series, so the title names it (no legend) */}
          <div className="bg-card border-2 border-border p-5 rounded-3xl">
            <h2 className="font-semibold mb-1">Profit trend</h2>
            <p className="text-xs text-foreground/60 mb-4">
              Revenue minus expenses, per week
            </p>

            <div className="h-48 -ml-2">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weeks}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke={INK_MUTED}
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: GRID }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    stroke={INK_MUTED}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={44}
                    tickFormatter={shortMoney}
                  />
                  <Tooltip
                    content={<ChartTooltip />}
                    cursor={{ stroke: GRID, strokeWidth: 2 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="profit"
                    name="Profit"
                    stroke={SERIES.profit}
                    strokeWidth={2}
                    dot={{ r: 4, fill: SERIES.profit, stroke: '#ffffff', strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: SERIES.profit, stroke: '#ffffff', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Best sellers — horizontal bars, each directly labelled */}
          {products.length > 0 && (
            <div className="bg-card border-2 border-border p-5 rounded-3xl">
              <h2 className="font-semibold mb-1">Best sellers</h2>
              <p className="text-xs text-foreground/60 mb-4">
                Drinks sold over the last {weekCount} weeks
              </p>

              <div className="space-y-2.5">
                {products.map((product) => {
                  const max = products[0].quantity || 1
                  const width = Math.max((product.quantity / max) * 100, 2)
                  return (
                    <div key={product.name}>
                      <div className="flex items-baseline justify-between mb-1 text-sm">
                        <span className="truncate pr-2">{product.name}</span>
                        <span className="tabular-nums text-foreground/60 shrink-0">
                          {product.quantity} · {formatCurrency(product.revenue)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${width}%`,
                            backgroundColor: SERIES.revenue,
                          }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Table view — the accessible fallback for every chart above */}
          <details className="bg-card border-2 border-border rounded-3xl overflow-hidden">
            <summary className="p-5 font-medium cursor-pointer">
              View as table
            </summary>
            <div className="overflow-x-auto border-t-2 border-border">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-muted border-b-2 border-border">
                    <th className="text-left font-medium px-3 py-2.5 whitespace-nowrap">
                      Week
                    </th>
                    <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">
                      Drinks
                    </th>
                    <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">
                      Revenue
                    </th>
                    <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">
                      Expenses
                    </th>
                    <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">
                      Profit
                    </th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {[...weeks].reverse().map((week) => (
                    <tr key={week.weekStart} className="border-b border-border/15">
                      <td className="px-3 py-2 whitespace-nowrap">{week.label}</td>
                      <td className="px-3 py-2 text-right">{week.drinks}</td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {formatCurrency(week.revenue)}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {formatCurrency(week.expenses)}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {formatCurrency(week.profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  )
}
