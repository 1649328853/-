import { useId, useState, type CSSProperties, type FormEvent } from 'react'
import { AttachmentList } from '../attachments'
import { addMonths, daysInMonth, formatDayLong, formatStamp, mondayIndex, monthTitle, todayShanghai } from '../date'
import { employeeReports, findReport, isLocked } from '../model'
import type { AppData, Report, ReportDraft } from '../types'
import { PasswordCard } from './PasswordCard'

interface EmployeeScreenProps {
  data: AppData
  employeeId: string
  onSubmit: (draft: ReportDraft, files: File[]) => Promise<string | undefined>
  onRemoveFile: (reportId: string, fileId: string) => Promise<string | undefined>
  onChangePassword: (current: string, next: string) => Promise<string | undefined>
}

export function EmployeeScreen({ data, employeeId, onSubmit, onRemoveFile, onChangePassword }: EmployeeScreenProps) {
  const today = todayShanghai()
  const [selected, setSelected] = useState(today)
  const [month, setMonth] = useState(today.slice(0, 7))
  const todayReport = findReport(data, employeeId, today)
  const selectedReport = findReport(data, employeeId, selected)
  const marked = new Set(employeeReports(data, employeeId).map((report) => report.date))
  const isToday = selected === today

  function choose(day: string) {
    setSelected(day)
    setMonth(day.slice(0, 7))
  }

  return (
    <div className="stack">
      <div className="employee-top">
        <ReportCalendar month={month} selected={selected} today={today} marked={marked} onMonth={setMonth} onSelect={choose} />
        <header className="page-head">
          <p className="kicker">员工</p>
          <h2>{isToday ? '今天的日报' : '这一天的日报'}</h2>
          <p className="lede">{formatDayLong(selected)} · 上海时区</p>
          <p className="hint stay">
            有日报的日期会标出来。今天在上级审阅前可以修改；审阅之后今天只能查看。过去的日期只能看，不能补写。
          </p>
        </header>
      </div>
      {isToday ? (
        <ReportForm todayReport={todayReport} onSubmit={onSubmit} onRemoveFile={onRemoveFile} />
      ) : (
        <PastDay day={selected} today={today} report={selectedReport} />
      )}
      <PasswordCard onChangePassword={onChangePassword} />
    </div>
  )
}

function ReportCalendar({
  month,
  selected,
  today,
  marked,
  onMonth,
  onSelect,
}: {
  month: string
  selected: string
  today: string
  marked: Set<string>
  onMonth: (month: string) => void
  onSelect: (day: string) => void
}) {
  const count = daysInMonth(month)
  const lead = mondayIndex(`${month}-01`)
  const cells = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)]

  return (
    <section className="panel calendar" data-testid="calendar" aria-label="日报日历">
      <div className="calendar-head">
        <button type="button" className="btn ghost" data-testid="calendar-prev" onClick={() => onMonth(addMonths(month, -1))}>
          上月
        </button>
        <strong data-testid="calendar-label">{monthTitle(month)}</strong>
        <button type="button" className="btn ghost" data-testid="calendar-next" onClick={() => onMonth(addMonths(month, 1))}>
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
          return (
            <button
              key={date}
              type="button"
              className={['cal-day', hasReport ? 'has-report' : '', date === selected ? 'is-selected' : '', date === today ? 'is-today' : ''].filter(Boolean).join(' ')}
              data-testid={`cal-${date}`}
              data-has-report={hasReport ? 'true' : 'false'}
              aria-pressed={date === selected}
              aria-label={`${date}${hasReport ? '，已有日报' : ''}`}
              onClick={() => onSelect(date)}
            >
              {day}
            </button>
          )
        })}
      </div>
      <button type="button" className="btn ghost" data-testid="calendar-today" onClick={() => onSelect(today)}>
        回到今天
      </button>
    </section>
  )
}

function PastDay({ day, today, report }: { day: string; today: string; report: Report | undefined }) {
  if (day > today) {
    return (
      <section className="panel" data-testid="past-report">
        <p className="muted">这一天还没到，不能提前填写。</p>
      </section>
    )
  }
  if (!report) {
    return (
      <section className="panel" data-testid="past-report">
        <p className="muted">这一天没有日报。</p>
      </section>
    )
  }
  return (
    <section className="panel" data-testid="past-report">
      <p className="hint stay">过去的日报只能查看。</p>
      <ReadBlock title="今日工作完成情况" text={report.tasks} />
      <ReadBlock title="今日总结和反馈" text={report.summary} />
      <ReadBlock title="明日计划" text={report.plan} />
      <div className="read">
        <h3>自评分</h3>
        <p data-testid="past-score">{report.selfScore} / 10</p>
      </div>
      <AttachmentList items={report.attachments} />
      <div className="read" data-testid="past-review">
        <h3>上级审阅</h3>
        {report.reviewedAt ? (
          report.review ? (
            <p className="quote">{report.review}</p>
          ) : (
            <p className="muted">已审阅，评语为空。</p>
          )
        ) : (
          <p className="muted">上级还没审阅。</p>
        )}
        {report.reviewedAt ? <p className="hint">审阅于 {formatStamp(report.reviewedAt)}</p> : null}
      </div>
    </section>
  )
}

function ReportForm({
  todayReport,
  onSubmit,
  onRemoveFile,
}: {
  todayReport: Report | undefined
  onSubmit: (draft: ReportDraft, files: File[]) => Promise<string | undefined>
  onRemoveFile: (reportId: string, fileId: string) => Promise<string | undefined>
}) {
  const scoreId = useId()
  const locked = todayReport ? isLocked(todayReport) : false
  const [tasks, setTasks] = useState(todayReport?.tasks ?? '')
  const [summary, setSummary] = useState(todayReport?.summary ?? '')
  const [plan, setPlan] = useState(todayReport?.plan ?? '')
  const [score, setScore] = useState(todayReport?.selfScore ?? 8)
  const [files, setFiles] = useState<File[]>([])
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [pending, setPending] = useState(false)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (locked || pending) return
    setPending(true)
    void (async () => {
      const error = await onSubmit({ tasks, summary, plan, selfScore: score }, files)
      setPending(false)
      if (error) {
        setMessage({ kind: 'error', text: error })
        return
      }
      setFiles([])
      setMessage({ kind: 'ok', text: '已保存。上级审阅前，你可以继续修改今天的内容。' })
    })()
  }

  return (
    <form className="panel" onSubmit={handleSubmit}>
      {locked && todayReport ? (
        <div className="banner" role="status" data-testid="lock-banner">
          上级已审阅，今天的日报已锁定，不能再修改。
          {todayReport.review ? '' : ' 本次评语为空。'}
        </div>
      ) : null}

      <label className="field">
        <span>今日工作完成情况</span>
        <textarea
          data-testid="tasks"
          aria-required="true"
          readOnly={locked}
          maxLength={2000}
          value={tasks}
          placeholder="今天实际在做的事"
          onChange={(event) => setTasks(event.target.value)}
        />
      </label>
      <label className="field">
        <span>今日总结和反馈</span>
        <textarea
          data-testid="summary"
          aria-required="true"
          readOnly={locked}
          maxLength={2000}
          value={summary}
          placeholder="完成了什么，卡在哪里，需要谁知道"
          onChange={(event) => setSummary(event.target.value)}
        />
      </label>
      <label className="field">
        <span>明日计划</span>
        <textarea
          data-testid="plan"
          aria-required="true"
          readOnly={locked}
          maxLength={2000}
          value={plan}
          placeholder="明天准备做什么"
          onChange={(event) => setPlan(event.target.value)}
        />
      </label>

      <div className="field">
        <label htmlFor={scoreId}>自评分</label>
        <div className="score-box">
          <div className="score-readout" data-testid="score-value" aria-hidden="true">
            <strong>{score}</strong>
            <span>/10</span>
          </div>
          <div className="slider" style={{ '--pct': `${score * 10}%` } as CSSProperties}>
            <input
              id={scoreId}
              data-testid="score"
              type="range"
              min={0}
              max={10}
              step={1}
              value={score}
              disabled={locked}
              aria-valuetext={`${score} 分`}
              onChange={(event) => setScore(Number(event.target.value))}
            />
            <div className="slider-scale" aria-hidden="true">
              <span>0</span>
              <span>10</span>
            </div>
          </div>
        </div>
      </div>

      <div className="field">
        <span>附件</span>
        <AttachmentList
          items={todayReport?.attachments ?? []}
          onRemove={
            locked || !todayReport
              ? undefined
              : (fileId) => {
                  void onRemoveFile(todayReport.id, fileId).then((error) => {
                    if (error) setMessage({ kind: 'error', text: error })
                  })
                }
          }
        />
        {locked ? null : (
          <>
            <input
              data-testid="file-input"
              type="file"
              multiple
              onChange={(event) => {
                const picked = [...(event.target.files ?? [])]
                setFiles((current) => [...current, ...picked])
                event.target.value = ''
              }}
            />
            {files.length > 0 ? (
              <ul className="pending-files">
                {files.map((file, index) => (
                  <li key={`${file.name}-${index}`}>
                    <span>{file.name}</span>
                    <button
                      type="button"
                      className="linkish"
                      onClick={() => setFiles((current) => current.filter((_, item) => item !== index))}
                    >
                      取消
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="hint stay">可以附上图片、视频或其他文件。视频保存在服务器上。</p>
            )}
          </>
        )}
      </div>

      {todayReport?.reviewedAt ? (
        <div className="read">
          <h3>上级审阅</h3>
          {todayReport.review ? <p className="quote">{todayReport.review}</p> : <p className="muted">已审阅，评语为空。</p>}
          <p className="hint">审阅于 {formatStamp(todayReport.reviewedAt)}</p>
        </div>
      ) : (
        <p className="hint stay">上级审阅由上级填写。还没审阅时，这里是空的。</p>
      )}

      {todayReport ? (
        <p className="hint">
          提交于 {formatStamp(todayReport.submittedAt)}
          {todayReport.updatedAt !== todayReport.submittedAt ? `，更新于 ${formatStamp(todayReport.updatedAt)}` : ''}
        </p>
      ) : null}

      {locked ? null : (
        <div className="actions">
          <button className="btn" type="submit" data-testid="submit-report" disabled={pending}>
            {pending ? '正在保存…' : todayReport ? '更新日报' : '提交日报'}
          </button>
        </div>
      )}
      {message ? (
        <p className={message.kind === 'ok' ? 'ok' : 'error'} role={message.kind === 'ok' ? 'status' : 'alert'} data-testid="form-status">
          {message.text}
        </p>
      ) : null}
    </form>
  )
}

function ReadBlock({ title, text }: { title: string; text: string }) {
  return (
    <div className="read">
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  )
}
