'use client'

import { AlertTriangle } from 'lucide-react'
import { useEffect, useState } from 'react'

type ConfirmDialogProps = {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  destructive?: boolean
  onConfirm: () => void | Promise<void>
  onCancel: () => void
}

export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  destructive = true,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [working, setWorking] = useState(false)

  // Reset the busy state whenever the dialog is reopened
  useEffect(() => {
    if (open) setWorking(false)
  }, [open])

  if (!open) return null

  async function handleConfirm() {
    setWorking(true)
    try {
      await onConfirm()
    } finally {
      setWorking(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div
        className="absolute inset-0 bg-black/40"
        onClick={working ? undefined : onCancel}
      />
      <div className="relative w-full sm:max-w-sm bg-card border-2 border-border rounded-t-3xl sm:rounded-3xl p-6 pb-8 sm:pb-6">
        <div className="flex gap-3 mb-4">
          {destructive && (
            <div className="w-10 h-10 rounded-2xl bg-red-50 border-2 border-red-200 flex items-center justify-center shrink-0">
              <AlertTriangle size={20} className="text-red-600" />
            </div>
          )}
          <div className="flex-1">
            <h2 className="font-semibold text-lg leading-tight mb-1">{title}</h2>
            <p className="text-sm text-foreground/60">{message}</p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            onClick={handleConfirm}
            disabled={working}
            className={`w-full py-3 rounded-2xl font-medium active:scale-[0.98] transition-all disabled:opacity-50 ${
              destructive
                ? 'bg-red-600 text-white'
                : 'bg-foreground text-background'
            }`}
          >
            {working ? 'Working...' : confirmLabel}
          </button>
          <button
            onClick={onCancel}
            disabled={working}
            className="w-full py-3 rounded-2xl border-2 border-border bg-background font-medium active:scale-[0.98] transition-all disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
