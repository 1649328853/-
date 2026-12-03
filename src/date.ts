/** Calendar helpers. A "day" is always the Asia/Shanghai calendar date. */

export function todayShanghai(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ''
  return `${pick('year')}-${pick('month')}-${pick('day')}`
}

export function addDays(ymd: string, delta: number): string {
  const anchor = new Date(`${ymd}T12:00:00+08:00`)
  return todayShanghai(new Date(anchor.getTime() + delta * 24 * 60 * 60 * 1000))
}

export function formatDay(ymd: string): string {
  return formatWith(ymd, {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  })
}

export function formatDayLong(ymd: string): string {
  return formatWith(ymd, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  })
}

export function formatStamp(iso: string): string {
  const date = new Date(iso)
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function addMonths(month: string, delta: number): string {
  const [year, mon] = month.split('-').map(Number)
  const date = new Date(Date.UTC(year, mon - 1 + delta, 1))
  const nextYear = date.getUTCFullYear()
  const nextMonth = String(date.getUTCMonth() + 1).padStart(2, '0')
  return `${nextYear}-${nextMonth}`
}

export function monthTitle(month: string): string {
  return formatWith(`${month}-01`, { year: 'numeric', month: 'long' })
}

export function daysInMonth(month: string): number {
  const [year, mon] = month.split('-').map(Number)
  return new Date(Date.UTC(year, mon, 0)).getUTCDate()
}

export function mondayIndex(ymd: string): number {
  const name = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    weekday: 'short',
  }).format(new Date(`${ymd}T12:00:00+08:00`))
  const index = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(name)
  return index < 0 ? 0 : index
}

function formatWith(ymd: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    ...options,
  }).format(new Date(`${ymd}T12:00:00+08:00`))
}

export function atShanghai(ymd: string, hour: number, minute: number): string {
  const hh = String(hour).padStart(2, '0')
  const mm = String(minute).padStart(2, '0')
  return new Date(`${ymd}T${hh}:${mm}:00+08:00`).toISOString()
}
