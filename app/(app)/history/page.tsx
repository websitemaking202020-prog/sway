'use client'

import ConfirmDialog from '@/components/confirm-dialog'
import { createClient } from '@/lib/supabase/client'
import { formatCurrency, formatDateShort, formatTime } from '@/lib/utils'
import { History as HistoryIcon, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'

type ActivityLog = {
  id: string
  activity_type: string
  description: string
  created_at: string
  reference_id: string | null
  reference_type: string | null
}

export default function HistoryPage() {
  const [activities, setActivities] = useState<ActivityLog[]>([])
  const [loading, setLoading] = useState(true)
  const [activityToDelete, setActivityToDelete] = useState<ActivityLog | null>(null)
  const supabase = createClient()

  useEffect(() => {
    fetchHistory()
  }, [])

  async function fetchHistory() {
    const { data } = await supabase
      .from('activity_log')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)

    if (data) {
      setActivities(data)
    }
    setLoading(false)
  }

  async function deleteActivity() {
    if (!activityToDelete) return

    const { data: { user } } = await supabase.auth.getUser()
    let error = null

    // Call appropriate delete function based on reference type
    if (activityToDelete.reference_type === 'sale' && activityToDelete.reference_id) {
      const result = await supabase.rpc('delete_sale', {
        p_sale_id: activityToDelete.reference_id,
        p_user_id: user?.id ?? null,
      })
      error = result.error
    } else if (activityToDelete.reference_type === 'adjustment' && activityToDelete.reference_id) {
      const result = await supabase.rpc('delete_adjustment', {
        p_adjustment_id: activityToDelete.reference_id,
        p_user_id: user?.id ?? null,
      })
      error = result.error
    }

    setActivityToDelete(null)

    if (error) {
      alert(error.message || 'Could not delete activity')
      return
    }

    fetchHistory()
  }

  const canDelete = (activity: ActivityLog) => {
    return (
      (activity.activity_type === 'sale' && activity.reference_type === 'sale') ||
      (activity.activity_type === 'adjustment' && activity.reference_type === 'adjustment')
    )
  }

  const getActivityIcon = (type: string) => {
    const iconClasses = 'w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium'
    switch (type) {
      case 'sale':
        return <div className={`${iconClasses} bg-green-100 text-green-700`}>S</div>
      case 'purchase':
        return <div className={`${iconClasses} bg-blue-100 text-blue-700`}>P</div>
      case 'adjustment':
        return <div className={`${iconClasses} bg-orange-100 text-orange-700`}>A</div>
      case 'day_open':
        return <div className={`${iconClasses} bg-purple-100 text-purple-700`}>O</div>
      case 'day_close':
        return <div className={`${iconClasses} bg-purple-100 text-purple-700`}>C</div>
      default:
        return <div className={`${iconClasses} bg-gray-100 text-gray-700`}>•</div>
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
        <h1 className="text-2xl font-semibold">History</h1>
        <p className="text-foreground/60 text-sm">All transactions and activities</p>
      </div>

      {activities.length === 0 ? (
        <div className="bg-muted border-2 border-border p-6 rounded-3xl text-center">
          <HistoryIcon size={32} className="mx-auto mb-2 text-foreground/40" />
          <p className="text-foreground/60">No activities yet</p>
        </div>
      ) : (
        <div className="space-y-3">
          {activities.map((activity) => (
            <div
              key={activity.id}
              className="bg-card border-2 border-border rounded-3xl p-4"
            >
              <div className="flex gap-3">
                {getActivityIcon(activity.activity_type)}
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-foreground/90 break-words">
                    {activity.description}
                  </div>
                  <div className="text-xs text-foreground/40 mt-1">
                    {formatDateShort(activity.created_at)} at {formatTime(activity.created_at)}
                  </div>
                </div>
                {canDelete(activity) && (
                  <button
                    onClick={() => setActivityToDelete(activity)}
                    aria-label="Delete activity"
                    className="w-9 h-9 rounded-xl border-2 border-red-200 bg-red-50 text-red-600 flex items-center justify-center active:scale-95 transition-transform shrink-0"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!activityToDelete}
        title="Delete activity?"
        message={`${
          activityToDelete?.description ?? 'This activity'
        } will be removed and its effects reversed. Stock will be restored if applicable.`}
        confirmLabel="Delete"
        onConfirm={deleteActivity}
        onCancel={() => setActivityToDelete(null)}
      />
    </div>
  )
}
