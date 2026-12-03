import { addMonths, daysInMonth, mondayIndex, monthTitle } from '../date'

export function ReportCalendar({
  month,
  selected,
  today,
  marked,
  onMonth,
  onSelect,
  allowFuture = true,
}: {
  month: string
  selected: string
  today: string
  marked: Set<string>
  onMonth: (month: string) => void
  onSelect: (day: string) => void
  allowFuture?: boolean
}) {
  const count = daysInMonth(month)
  const lead = mondayIndex(`${month}-01`)
  const cells = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)]

  return (
    <section className="panel calendar" data-testid="calendar" aria-label="日报日历">
      <div className="calendar-head">
        <button type="button" className="btn ghost" data-testid="calendar-prev" aria-label="上个月" onClick={() => onMonth(addMonths(month, -1))}>
          上月
        </button>
        <strong data-testid="calendar-label">{monthTitle(month)}</strong>
        <button type="button" className="btn ghost" data-testid="calendar-next" aria-label="下个月" onClick={() => onMonth(addMonths(month, 1))}>
          下月
        </button>
      </div>
      <div className="calendar-grid" role="grid">
        {['一', '二', '三', '四', '五', '六', '日'].map((label) => (
          <span key={label} className="calendar-weekday">
            {label}
          </span>
        ))}
        {cells.map((day, index) => {
          if (day === null) return <span key={`blank-${index}`} />
          const date = `${month}-${String(day).padStart(2, '0')}`
          const hasReport = marked.has(date)
          const future = date > today
          return (
            <button
              key={date}
              type="button"
              className={['cal-day', hasReport ? 'has-report' : '', date === selected ? 'is-selected' : '', date === today ? 'is-today' : ''].filter(Boolean).join(' ')}
              data-testid={`cal-${date}`}
              data-has-report={hasReport ? 'true' : 'false'}
              aria-pressed={date === selected}
              aria-label={`${date}${hasReport ? '，已有日报' : ''}`}
              disabled={!allowFuture && future}
              onClick={() => onSelect(date)}
            >
              {day}
            </button>
          )
        })}
      </div>
      <button type="button" className="btn ghost" data-testid="calendar-today" onClick={() => onSelect(today)}>
        今天
      </button>
    </section>
  )
}
