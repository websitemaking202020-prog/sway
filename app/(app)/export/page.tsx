'use client'

import { createClient } from '@/lib/supabase/client'
import {
  formatCurrency,
  formatDateShort,
  getRecentWeeks,
  type WeekOption,
} from '@/lib/utils'
import { copyTsv, downloadCsv, type Sheet } from '@/lib/utils/export'
import { Check, ClipboardCopy, Download, Table2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'

type ReportType = 'sales' | 'purchases' | 'summary' | 'inventory'

const REPORTS: { value: ReportType; label: string; hint: string }[] = [
  { value: 'sales', label: 'Sales', hint: 'Every drink sold, line by line' },
  { value: 'purchases', label: 'Purchases', hint: 'Supplies bought and expenses' },
  { value: 'summary', label: 'Daily summary', hint: 'One row per selling day' },
  { value: 'inventory', label: 'Inventory', hint: 'Current stock levels' },
]

const SALES_HEADERS = [
  'Date', 'Time', 'Drink', 'Quantity', 'Unit price', 'Total', 'Payment',
]

// Supabase types an embedded relation as an array even for a to-one join,
// so accept either shape and fall back when the product row is gone.
function productName(relation: unknown): string {
  const row = Array.isArray(relation) ? relation[0] : relation
  const name = (row as { name?: string } | null)?.name
  return name ?? 'Deleted drink'
}

export default function ExportPage() {
  const weeks = useMemo(() => getRecentWeeks(12), [])
  const [selectedWeeks, setSelectedWeeks] = useState<string[]>([weeks[0].start])
  const [reportType, setReportType] = useState<ReportType>('sales')
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  // The selected weeks as one continuous date range. Inventory ignores this —
  // stock levels are a snapshot of right now, not of a past week.
  const range = useMemo(() => {
    if (selectedWeeks.length === 0) return null
    const chosen = weeks.filter((w) => selectedWeeks.includes(w.start))
    const starts = chosen.map((w) => w.start).sort()
    const ends = chosen.map((w) => w.end).sort()
    return { from: starts[0], to: ends[ends.length - 1] }
  }, [selectedWeeks, weeks])

  function toggleWeek(start: string) {
    setSelectedWeeks((current) =>
      current.includes(start)
        ? current.filter((w) => w !== start)
        : [...current, start]
    )
  }

  const buildSheet = useCallback(async (): Promise<Sheet> => {
    const supabase = createClient()

    if (reportType === 'inventory') {
      const { data, error: err } = await supabase
        .from('inventory_items')
        .select('name, category, current_quantity, unit, low_stock_threshold, is_consumable, supplier')
        .order('category')
        .order('name')
      if (err) throw err

      return {
        name: 'Sway inventory',
        headers: ['Item', 'Category', 'In stock', 'Unit', 'Reorder at', 'Low stock?', 'Supplier'],
        rows: (data ?? []).map((i) => [
          i.name,
          i.category,
          Number(i.current_quantity),
          i.unit,
          Number(i.low_stock_threshold),
          i.is_consumable && Number(i.current_quantity) <= Number(i.low_stock_threshold)
            ? 'YES'
            : '',
          i.supplier ?? '',
        ]),
      }
    }

    if (!range) throw new Error('Pick at least one week')

    // Selling days scope sales; purchases are timestamped directly.
    const { data: days, error: daysErr } = await supabase
      .from('selling_days')
      .select('id, date, opening_cash, closing_cash, expected_closing_cash, status')
      .gte('date', range.from)
      .lte('date', range.to)
      .order('date')
    if (daysErr) throw daysErr

    const dayById = new Map((days ?? []).map((d) => [d.id, d]))
    const dayIds = (days ?? []).map((d) => d.id)

    if (reportType === 'sales') {
      if (dayIds.length === 0) return { name: 'Sway sales', headers: SALES_HEADERS, rows: [] }

      const { data, error: err } = await supabase
        .from('sales')
        .select('selling_day_id, quantity, price_at_time, total_amount, payment_method, created_at, products(name)')
        .in('selling_day_id', dayIds)
        .order('created_at')
      if (err) throw err

      return {
        name: 'Sway sales',
        headers: SALES_HEADERS,
        rows: (data ?? []).map((s) => {
          const day = dayById.get(s.selling_day_id)
          return [
            day?.date ?? '',
            new Date(s.created_at).toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            }),
            productName(s.products),
            s.quantity,
            Number(s.price_at_time),
            Number(s.total_amount),
            s.payment_method,
          ]
        }),
      }
    }

    if (reportType === 'purchases') {
      const { data, error: err } = await supabase
        .from('purchases')
        .select('created_at, item_name, category, quantity, unit, cost, purchase_type, supplier, notes')
        .gte('created_at', range.from)
        .lte('created_at', `${range.to}T23:59:59`)
        .order('created_at')
      if (err) throw err

      return {
        name: 'Sway purchases',
        headers: [
          'Date', 'Item', 'Category', 'Quantity', 'Unit', 'Cost', 'Type', 'Supplier', 'Notes',
        ],
        rows: (data ?? []).map((p) => [
          p.created_at.split('T')[0],
          p.item_name,
          p.category,
          Number(p.quantity),
          p.unit,
          Number(p.cost),
          p.purchase_type,
          p.supplier ?? '',
          p.notes ?? '',
        ]),
      }
    }

    // Daily summary: revenue, expenses and profit per selling day.
    const [salesRes, purchasesRes] = await Promise.all([
      dayIds.length > 0
        ? supabase
            .from('sales')
            .select('selling_day_id, quantity, total_amount, payment_method')
            .in('selling_day_id', dayIds)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from('purchases')
        .select('cost, created_at')
        .gte('created_at', range.from)
        .lte('created_at', `${range.to}T23:59:59`),
    ])
    if (salesRes.error) throw salesRes.error
    if (purchasesRes.error) throw purchasesRes.error

    const expenseByDate = new Map<string, number>()
    for (const p of purchasesRes.data ?? []) {
      const key = p.created_at.split('T')[0]
      expenseByDate.set(key, (expenseByDate.get(key) ?? 0) + Number(p.cost))
    }

    return {
      name: 'Sway daily summary',
      headers: [
        'Date', 'Status', 'Drinks sold', 'Revenue', 'Cash sales', 'QRIS sales',
        'Other sales', 'Expenses', 'Profit', 'Opening cash', 'Expected cash',
        'Actual cash', 'Cash difference',
      ],
      rows: (days ?? []).map((day) => {
        const daySales = (salesRes.data ?? []).filter(
          (s) => s.selling_day_id === day.id
        )
        const sumBy = (method: string) =>
          daySales
            .filter((s) => s.payment_method === method)
            .reduce((total, s) => total + Number(s.total_amount), 0)

        const revenue = daySales.reduce((total, s) => total + Number(s.total_amount), 0)
        const expenses = expenseByDate.get(day.date) ?? 0
        const expected = day.expected_closing_cash
        const actual = day.closing_cash

        return [
          day.date,
          day.status,
          daySales.reduce((total, s) => total + s.quantity, 0),
          revenue,
          sumBy('cash'),
          sumBy('qris'),
          sumBy('other'),
          expenses,
          revenue - expenses,
          Number(day.opening_cash),
          expected === null ? '' : Number(expected),
          actual === null ? '' : Number(actual),
          expected === null || actual === null ? '' : Number(actual) - Number(expected),
        ]
      }),
    }
  }, [range, reportType])

  // Rebuild the preview whenever the selection changes, so what you see on
  // screen is exactly what downloads or copies.
  useEffect(() => {
    let cancelled = false

    async function refresh() {
      if (reportType !== 'inventory' && selectedWeeks.length === 0) {
        setSheet(null)
        setError('Pick at least one week')
        return
      }

      setLoading(true)
      setError('')
      try {
        const next = await buildSheet()
        if (!cancelled) setSheet(next)
      } catch (err) {
        if (!cancelled) {
          setSheet(null)
          setError(err instanceof Error ? err.message : 'Could not build the table')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    refresh()
    return () => {
      cancelled = true
    }
  }, [buildSheet, reportType, selectedWeeks.length])

  function handleDownload() {
    if (!sheet) return
    const suffix = reportType === 'inventory' ? 'current' : `${range?.from}_to_${range?.to}`
    downloadCsv(sheet, `sway-${reportType}-${suffix}.csv`)
  }

  async function handleCopy() {
    if (!sheet) return
    const ok = await copyTsv(sheet)
    if (!ok) {
      setError('Could not copy. Use Download CSV instead.')
      return
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const rowCount = sheet?.rows.length ?? 0

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <div className="pt-2">
        <h1 className="text-2xl font-semibold mb-1">Export</h1>
        <p className="text-foreground/60 text-sm">
          Download a table for Excel or Google Sheets
        </p>
      </div>

      {/* What to export */}
      <div>
        <h2 className="text-sm font-medium text-foreground/60 mb-3 px-2">
          What to export
        </h2>
        <div className="grid grid-cols-2 gap-2">
          {REPORTS.map((report) => (
            <button
              key={report.value}
              onClick={() => setReportType(report.value)}
              className={`p-4 rounded-3xl border-2 text-left transition-all active:scale-[0.98] ${
                reportType === report.value
                  ? 'bg-foreground text-background border-foreground'
                  : 'bg-card text-foreground border-border'
              }`}
            >
              <div className="font-medium text-sm">{report.label}</div>
              <div
                className={`text-xs mt-0.5 ${
                  reportType === report.value
                    ? 'text-background/70'
                    : 'text-foreground/60'
                }`}
              >
                {report.hint}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Week picker — inventory is a live snapshot, so no date range applies */}
      {reportType !== 'inventory' && (
        <div>
          <div className="flex items-center justify-between mb-3 px-2">
            <h2 className="text-sm font-medium text-foreground/60">
              Which weeks
            </h2>
            <div className="flex gap-3 text-sm font-medium">
              <button onClick={() => setSelectedWeeks(weeks.map((w) => w.start))}>
                All
              </button>
              <button onClick={() => setSelectedWeeks([])}>None</button>
            </div>
          </div>
          <div className="bg-card border-2 border-border rounded-3xl divide-y-2 divide-border max-h-72 overflow-y-auto">
            {weeks.map((week) => {
              const checked = selectedWeeks.includes(week.start)
              return (
                <button
                  key={week.start}
                  onClick={() => toggleWeek(week.start)}
                  className="w-full flex items-center gap-3 p-4 text-left active:bg-muted transition-colors"
                >
                  <span
                    className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 ${
                      checked
                        ? 'bg-foreground border-foreground text-background'
                        : 'border-border bg-background'
                    }`}
                  >
                    {checked && <Check size={14} strokeWidth={3} />}
                  </span>
                  <span className="text-sm">{week.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 bg-red-50 border-2 border-red-200 rounded-2xl text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Preview */}
      <div>
        <h2 className="text-sm font-medium text-foreground/60 mb-3 px-2">
          Preview{' '}
          {!loading && sheet && (
            <span className="text-foreground/40">
              ({rowCount} {rowCount === 1 ? 'row' : 'rows'})
            </span>
          )}
        </h2>

        {loading ? (
          <div className="bg-muted border-2 border-border p-6 rounded-3xl text-center">
            <p className="text-foreground/60 text-sm">Building table...</p>
          </div>
        ) : !sheet || rowCount === 0 ? (
          <div className="bg-muted border-2 border-border p-6 rounded-3xl text-center">
            <Table2 size={32} className="mx-auto mb-2 text-foreground/40" />
            <p className="text-foreground/60 text-sm">
              Nothing recorded for the weeks you picked
            </p>
          </div>
        ) : (
          <div className="bg-card border-2 border-border rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b-2 border-border">
                    {sheet.headers.map((header) => (
                      <th
                        key={header}
                        className="text-left font-medium px-3 py-2.5 whitespace-nowrap bg-muted"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {sheet.rows.slice(0, 8).map((row, rowIndex) => (
                    <tr key={rowIndex} className="border-b border-border/15">
                      {row.map((cell, cellIndex) => (
                        <td
                          key={cellIndex}
                          className="px-3 py-2 whitespace-nowrap text-foreground/80"
                        >
                          {cell === null || cell === undefined || cell === ''
                            ? '—'
                            : String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rowCount > 8 && (
              <div className="px-3 py-2.5 text-xs text-foreground/60 bg-muted border-t-2 border-border">
                Showing first 8 of {rowCount} rows — the export has all of them
              </div>
            )}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="space-y-2">
        <button
          onClick={handleDownload}
          disabled={!sheet || rowCount === 0}
          className="w-full flex items-center justify-center gap-2 py-3 bg-foreground text-background rounded-2xl font-medium active:scale-[0.98] transition-all disabled:opacity-40"
        >
          <Download size={18} />
          Download CSV
        </button>
        <button
          onClick={handleCopy}
          disabled={!sheet || rowCount === 0}
          className="w-full flex items-center justify-center gap-2 py-3 border-2 border-border bg-background rounded-2xl font-medium active:scale-[0.98] transition-all disabled:opacity-40"
        >
          {copied ? <Check size={18} /> : <ClipboardCopy size={18} />}
          {copied ? 'Copied — paste into a cell' : 'Copy for paste'}
        </button>
        <p className="text-xs text-foreground/60 text-center px-4 pt-1">
          Download opens in Excel or Sheets. Copy pastes straight into a
          spreadsheet cell with the columns already split.
        </p>
      </div>
    </div>
  )
}
