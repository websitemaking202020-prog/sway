import { clsx, type ClassValue } from 'clsx'

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs)
}

// Format date for display
export function formatDate(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(d)
}

// Format date short
export function formatDateShort(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return new Intl.DateTimeFormat('id-ID', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d)
}

// Format time
export function formatTime(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

// Format currency (Indonesian Rupiah)
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

// Format currency without symbol
export function formatCurrencyValue(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount)
}

// Get today's date in YYYY-MM-DD format
export function getTodayDate(): string {
  const today = new Date()
  return today.toISOString().split('T')[0]
}

// Get start of week (Sunday)
export function getWeekStart(date: Date = new Date()): Date {
  const d = new Date(date)
  const day = d.getDay()
  const diff = day // Days since Sunday
  d.setDate(d.getDate() - diff)
  d.setHours(0, 0, 0, 0)
  return d
}

// Get end of week (Saturday)
export function getWeekEnd(date: Date = new Date()): Date {
  const d = new Date(date)
  const day = d.getDay()
  const diff = 6 - day // Days until Saturday
  d.setDate(d.getDate() + diff)
  d.setHours(23, 59, 59, 999)
  return d
}

// Format a Date as YYYY-MM-DD in local time.
// Note: don't use toISOString() for this — it converts to UTC first, which
// shifts the date back a day for anyone east of Greenwich (Bali is UTC+8).
export function toDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export type WeekOption = {
  /** Sunday of the week, YYYY-MM-DD — also the <select> value. */
  start: string
  /** Saturday of the week, YYYY-MM-DD. */
  end: string
  /** Human label, e.g. "24 Agu – 30 Agu 2026". */
  label: string
}

// Build the last N weeks (most recent first) for the week picker.
export function getRecentWeeks(count = 12, from: Date = new Date()): WeekOption[] {
  const weeks: WeekOption[] = []

  for (let i = 0; i < count; i++) {
    const ref = new Date(from)
    ref.setDate(ref.getDate() - i * 7)

    const start = getWeekStart(ref)
    const end = getWeekEnd(ref)

    const startLabel = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
    }).format(start)
    const endLabel = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(end)

    weeks.push({
      start: toDateKey(start),
      end: toDateKey(end),
      label:
        i === 0
          ? `This week (${startLabel} – ${endLabel})`
          : `${startLabel} – ${endLabel}`,
    })
  }

  return weeks
}
