'use client'

import ConfirmDialog from '@/components/confirm-dialog'
import { createClient } from '@/lib/supabase/client'
import { formatCurrency, formatDate, getTodayDate } from '@/lib/utils'
import { Calendar, DollarSign } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

type SellingDay = {
  id: string
  date: string
  status: 'open' | 'closed'
  opening_cash: number
  closing_cash: number | null
  opened_at: string
}

export default function ManageDayPage() {
  const [currentDay, setCurrentDay] = useState<SellingDay | null>(null)
  const [loading, setLoading] = useState(true)
  const [openingCash, setOpeningCash] = useState('0')
  const [closingCash, setClosingCash] = useState('0')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [confirmReopen, setConfirmReopen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    checkCurrentDay()
  }, [])

  async function checkCurrentDay() {
    const today = getTodayDate()
    const { data } = await supabase
      .from('selling_days')
      .select('*')
      .eq('date', today)
      .single()

    setCurrentDay(data)
    if (data?.opening_cash) {
      setOpeningCash(data.opening_cash.toString())
    }
    setLoading(false)
  }

  async function reopenDay() {
    if (!currentDay) return

    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.rpc('reopen_selling_day', {
      p_day_id: currentDay.id,
      p_user_id: user?.id ?? null,
    })

    setConfirmReopen(false)

    if (error) {
      alert(error.message || 'Could not reopen day')
      return
    }

    checkCurrentDay()
  }

  async function deleteDay() {
    if (!currentDay) return

    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.rpc('delete_selling_day', {
      p_day_id: currentDay.id,
      p_user_id: user?.id ?? null,
    })

    setConfirmDelete(false)

    if (error) {
      alert(error.message || 'Could not delete day')
      return
    }

    checkCurrentDay()
  }

  async function handleOpenDay() {
    setSubmitting(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const today = getTodayDate()

      const { error } = await supabase.from('selling_days').insert({
        date: today,
        opening_cash: parseFloat(openingCash) || 0,
        status: 'open',
        opened_by: user?.id,
        notes: notes || null,
      })

      if (error) throw error

      await supabase.from('activity_log').insert({
        activity_type: 'day_open',
        description: `Selling day opened with ${formatCurrency(parseFloat(openingCash) || 0)} opening cash`,
        user_id: user?.id,
      })

      alert('Selling day opened successfully!')
      checkCurrentDay()
    } catch (error) {
      console.error('Error opening day:', error)
      alert('Failed to open selling day')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleCloseDay() {
    if (!currentDay) return

    setSubmitting(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()

      // Get sales summary
      const { data: sales } = await supabase
        .from('sales')
        .select('total_amount, payment_method')
        .eq('selling_day_id', currentDay.id)

      const totalRevenue = sales?.reduce((sum, s) => sum + Number(s.total_amount), 0) || 0
      const cashSales = sales?.filter(s => s.payment_method === 'cash')
        .reduce((sum, s) => sum + Number(s.total_amount), 0) || 0

      const expectedCash = currentDay.opening_cash + cashSales
      const actualCash = parseFloat(closingCash) || 0

      const { error } = await supabase
        .from('selling_days')
        .update({
          closing_cash: actualCash,
          expected_closing_cash: expectedCash,
          status: 'closed',
          closed_by: user?.id,
          closed_at: new Date().toISOString(),
        })
        .eq('id', currentDay.id)

      if (error) throw error

      await supabase.from('activity_log').insert({
        activity_type: 'day_close',
        description: `Selling day closed. Revenue: ${formatCurrency(totalRevenue)}, Expected cash: ${formatCurrency(expectedCash)}, Actual: ${formatCurrency(actualCash)}`,
        user_id: user?.id,
        selling_day_id: currentDay.id,
      })

      alert('Selling day closed successfully!')
      router.push('/')
    } catch (error) {
      console.error('Error closing day:', error)
      alert('Failed to close selling day')
    } finally {
      setSubmitting(false)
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
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <div className="pt-2">
        <h1 className="text-2xl font-semibold mb-1">Manage Day</h1>
        <p className="text-foreground/60 text-sm">{formatDate(new Date())}</p>
      </div>

      {currentDay?.status === 'open' ? (
        /* Close Day Form */
        <div className="space-y-6">
          <div className="bg-green-50 border-2 border-green-200 p-4 rounded-3xl">
            <div className="flex items-center gap-2 mb-1">
              <Calendar size={18} className="text-green-600" />
              <span className="font-medium text-green-900">Day is Open</span>
            </div>
            <p className="text-sm text-green-700">
              Opened at {new Date(currentDay.opened_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>

          <div className="bg-card border-2 border-border rounded-3xl p-6 space-y-4">
            <h2 className="font-semibold text-lg">Close Selling Day</h2>

            <div>
              <label className="block text-sm font-medium mb-2">Opening Cash</label>
              <div className="text-2xl font-semibold text-foreground/60">
                {formatCurrency(currentDay.opening_cash)}
              </div>
            </div>

            <div>
              <label htmlFor="closingCash" className="block text-sm font-medium mb-2">
                Actual Closing Cash *
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-foreground/60">Rp</span>
                <input
                  id="closingCash"
                  type="number"
                  value={closingCash}
                  onChange={(e) => setClosingCash(e.target.value)}
                  className="w-full pl-12 pr-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
                  placeholder="0"
                  required
                />
              </div>
            </div>

            <button
              onClick={handleCloseDay}
              disabled={submitting}
              className="w-full py-3 bg-foreground text-background rounded-2xl font-medium active:scale-[0.98] transition-all disabled:opacity-50"
            >
              {submitting ? 'Closing...' : 'Close Day'}
            </button>
          </div>
        </div>
      ) : currentDay?.status === 'closed' ? (
        /* Day Already Closed */
        <div className="space-y-4">
          <div className="bg-muted border-2 border-border p-6 rounded-3xl text-center">
            <Calendar size={32} className="mx-auto mb-2 text-foreground/40" />
            <p className="font-medium mb-1">Today's selling day is closed</p>
            <p className="text-sm text-foreground/60">
              You can view the summary in the History section
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setConfirmReopen(true)}
              className="flex-1 py-3 border-2 border-border bg-background rounded-2xl font-medium active:scale-[0.98] transition-all"
            >
              Reopen Day
            </button>
            <button
              onClick={() => setConfirmDelete(true)}
              className="flex-1 py-3 border-2 border-red-200 bg-red-50 text-red-600 rounded-2xl font-medium active:scale-[0.98] transition-all"
            >
              Delete Day
            </button>
          </div>
        </div>
      ) : (
        /* Open Day Form */
        <div className="bg-card border-2 border-border rounded-3xl p-6 space-y-4">
          <h2 className="font-semibold text-lg">Open Selling Day</h2>

          <div>
            <label htmlFor="openingCash" className="block text-sm font-medium mb-2">
              Opening Cash *
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-foreground/60">Rp</span>
              <input
                id="openingCash"
                type="number"
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
                className="w-full pl-12 pr-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20"
                placeholder="0"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="notes" className="block text-sm font-medium mb-2">
              Notes (optional)
            </label>
            <textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-4 py-3 border-2 border-border rounded-2xl bg-background focus:outline-none focus:ring-2 focus:ring-foreground/20 resize-none"
              rows={3}
              placeholder="Any notes for today..."
            />
          </div>

          <button
            onClick={handleOpenDay}
            disabled={submitting}
            className="w-full py-3 bg-foreground text-background rounded-2xl font-medium active:scale-[0.98] transition-all disabled:opacity-50"
          >
            {submitting ? 'Opening...' : 'Open Day'}
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmReopen}
        title="Reopen selling day?"
        message="This will allow you to record more sales and purchases for today. The day will need to be closed again later."
        confirmLabel="Reopen"
        destructive={false}
        onConfirm={reopenDay}
        onCancel={() => setConfirmReopen(false)}
      />

      <ConfirmDialog
        open={confirmDelete}
        title="Delete selling day?"
        message="This will only work if no sales or purchases were recorded. All data for this day will be permanently removed."
        confirmLabel="Delete"
        onConfirm={deleteDay}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  )
}
