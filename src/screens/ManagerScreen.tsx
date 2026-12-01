import { useEffect, useId, useState, type FormEvent } from 'react'
import { AttachmentList } from '../attachments'
import { addDays, formatDayLong, formatStamp, todayShanghai } from '../date'
import { activeEmployees, employeeById, employeeName, reportsForDate, reviewLabel } from '../model'
import type { AppData, Report } from '../types'

interface ManagerScreenProps {
  data: AppData
  onReview: (id: string, text: string) => Promise<string | undefined>
  onAddEmployee: (name: string) => Promise<string | undefined>
  onRemoveEmployee: (id: string) => Promise<string | undefined>
  onChangePassword: (current: string, next: string) => Promise<string | undefined>
}

export function ManagerScreen({ data, onReview, onAddEmployee, onRemoveEmployee, onChangePassword }: ManagerScreenProps) {
  const today = todayShanghai()
  const [date, setDate] = useState(today)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const narrow = useNarrow()

  const roster = activeEmployees(data)
  const dayReports = reportsForDate(data, date).sort((a, b) => compareReports(a, b, data))
  const pending = dayReports.filter((report) => report.reviewedAt === null).length
  const missing = roster.filter((employee) => !dayReports.some((report) => report.employeeId === employee.id))
  const selected = dayReports.find((report) => report.id === selectedId) ?? null

  function move(next: string) {
    if (!next || next > today) return
    setDate(next)
    setSelectedId(null)
  }

  const showList = !narrow || !selected
  const showDetail = !narrow || Boolean(selected)

  return (
    <div className="stack">
      <div className="daybar">
        <div>
          <p className="kicker">上级</p>
          <h2 data-testid="day-label">{formatDayLong(date)}</h2>
        </div>
        <div className="day-controls">
          <button type="button" className="btn ghost day-prev" data-testid="date-prev" onClick={() => move(addDays(date, -1))}>
            前一天
          </button>
          <input
            className="day-input"
            data-testid="date-input"
            type="date"
            value={date}
            max={today}
            aria-label="选择日期"
            onChange={(event) => move(event.target.value)}
          />
          <button
            type="button"
            className="btn ghost day-next"
            data-testid="date-next"
            disabled={date >= today}
            onClick={() => move(addDays(date, 1))}
          >
            后一天
          </button>
          <button
            type="button"
            className="btn ghost day-today"
            data-testid="date-today"
            onClick={() => move(today)}
            disabled={date === today}
          >
            今天
          </button>
        </div>
      </div>
      <p className="hint stay" data-testid="day-summary">
        已提交 {dayReports.length} 人，待审阅 {pending} 份，未提交 {missing.length} 人
      </p>

      <Roster roster={roster} onAddEmployee={onAddEmployee} onRemoveEmployee={onRemoveEmployee} />
      <PasswordCard onChangePassword={onChangePassword} />

      <div className="board">
        {showList ? (
          <div className="list-col">
            {dayReports.length === 0 ? <p className="empty">这天还没有人提交日报。</p> : null}
            <div className="person-list">
              {dayReports.map((report) => {
                const name = employeeName(data, report.employeeId)
                const removed = employeeById(data, report.employeeId)?.active === false
                const active = report.id === selected?.id
                return (
                  <button
                    key={report.id}
                    type="button"
                    className={active ? 'person active' : 'person'}
                    data-testid={`open-${name}`}
                    aria-pressed={active}
                    onClick={() => setSelectedId(report.id)}
                  >
                    <span className="person-top">
                      <strong>
                        {name}
                        {removed ? <span className="badge pending">已移除</span> : null}
                      </strong>
                      <span className="score-pill">
                        <b>{report.selfScore}</b>
                        <small>/10</small>
                      </span>
                    </span>
                    <span className="person-meta">
                      <span className={report.reviewedAt ? 'badge done' : 'badge pending'}>{reviewLabel(report)}</span>
                    </span>
                    <span className="preview">{report.tasks}</span>
                  </button>
                )
              })}
            </div>
            {missing.length > 0 ? (
              <div className="missing">
                <h3>尚未提交</h3>
                <ul>
                  {missing.map((employee) => (
                    <li key={employee.id} data-testid={`missing-${employee.name}`}>
                      {employee.name}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {showDetail ? (
          <div className="detail-col">
            {narrow && selected ? (
              <button type="button" className="btn ghost back" data-testid="back-list" onClick={() => setSelectedId(null)}>
                返回列表
              </button>
            ) : null}
            {selected ? (
              <ReportDetail report={selected} name={employeeName(data, selected.employeeId)} onReview={onReview} />
            ) : (
              <div className="empty panel">选择一份日报，查看四项内容并填写上级审阅。</div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function PasswordCard({ onChangePassword }: { onChangePassword: (current: string, next: string) => Promise<string | undefined> }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [pending, setPending] = useState(false)

  function save(event: FormEvent) {
    event.preventDefault()
    if (next !== again) {
      setMessage({ kind: 'error', text: '两次输入的新密码不一致。' })
      return
    }
    setPending(true)
    void (async () => {
      const error = await onChangePassword(current, next)
      setPending(false)
      if (error) {
        setMessage({ kind: 'error', text: error })
        return
      }
      setCurrent('')
      setNext('')
      setAgain('')
      setMessage({ kind: 'ok', text: '密码已更新。员工和上级下次进入都用新密码。' })
    })()
  }

  return (
    <form className="panel" data-testid="password-card" onSubmit={save}>
      <h2>修改密码</h2>
      <p className="hint stay">员工和上级共用这一个密码。改完之后，其他浏览器要用新密码才能进入。</p>
      <label className="field">
        <span>当前密码</span>
        <input data-testid="current-password" type="password" value={current} autoComplete="current-password" onChange={(event) => setCurrent(event.target.value)} />
      </label>
      <label className="field">
        <span>新密码</span>
        <input data-testid="next-password" type="password" value={next} autoComplete="new-password" onChange={(event) => setNext(event.target.value)} />
      </label>
      <label className="field">
        <span>再输入一次</span>
        <input data-testid="next-password-again" type="password" value={again} autoComplete="new-password" onChange={(event) => setAgain(event.target.value)} />
      </label>
      <button className="btn" type="submit" data-testid="save-password" disabled={pending}>
        {pending ? '正在保存…' : '保存新密码'}
      </button>
      {message ? (
        <p className={message.kind === 'ok' ? 'ok' : 'error'} role={message.kind === 'ok' ? 'status' : 'alert'} data-testid="password-status">
          {message.text}
        </p>
      ) : null}
    </form>
  )
}

function Roster({
  roster,
  onAddEmployee,
  onRemoveEmployee,
}: {
  roster: AppData['employees']
  onAddEmployee: (name: string) => Promise<string | undefined>
  onRemoveEmployee: (id: string) => Promise<string | undefined>
}) {
  const [name, setName] = useState('')
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  function add(event: FormEvent) {
    event.preventDefault()
    void (async () => {
      const error = await onAddEmployee(name)
      if (error) {
        setMessage({ kind: 'error', text: error })
        return
      }
      setName('')
      setMessage({ kind: 'ok', text: '已添加到名单。' })
    })()
  }

  return (
    <section className="panel roster" data-testid="roster">
      <h2>员工名单</h2>
      <p className="hint stay">删除后不能再选这位员工。已经交过的日报还在，按日期打开就能看。</p>
      {roster.length === 0 ? <p className="muted">名单是空的。</p> : null}
      <ul className="roster-list">
        {roster.map((employee) => (
          <li key={employee.id}>
            <span>{employee.name}</span>
            {pendingId === employee.id ? (
              <span className="actions">
                <button type="button" className="btn ghost" onClick={() => setPendingId(null)}>
                  取消
                </button>
                <button
                  type="button"
                  className="btn"
                  data-testid={`confirm-remove-${employee.name}`}
                  onClick={() => {
                    void (async () => {
                      const error = await onRemoveEmployee(employee.id)
                      if (error) {
                        setMessage({ kind: 'error', text: error })
                        return
                      }
                      setPendingId(null)
                      setMessage({ kind: 'ok', text: `已从名单移除${employee.name}。过去的日报仍可查看。` })
                    })()
                  }}
                >
                  确认删除
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="btn ghost"
                data-testid={`remove-${employee.name}`}
                onClick={() => setPendingId(employee.id)}
              >
                删除
              </button>
            )}
          </li>
        ))}
      </ul>
      <form className="roster-add" onSubmit={add}>
        <label className="field">
          <span>新员工姓名</span>
          <input
            data-testid="add-employee-name"
            value={name}
            maxLength={20}
            placeholder="输入姓名"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <button className="btn" type="submit" data-testid="add-employee">
          添加员工
        </button>
      </form>
      {message ? (
        <p className={message.kind === 'ok' ? 'ok' : 'error'} role={message.kind === 'ok' ? 'status' : 'alert'} data-testid="roster-status">
          {message.text}
        </p>
      ) : null}
    </section>
  )
}

function ReportDetail({
  report,
  name,
  onReview,
}: {
  report: Report
  name: string
  onReview: (id: string, text: string) => Promise<string | undefined>
}) {
  return (
    <article className="panel detail" data-testid="detail">
      <header className="page-head tight">
        <p className="kicker">{formatDayLong(report.date)}</p>
        <h2>{name}</h2>
        <p className="hint stay">提交于 {formatStamp(report.submittedAt)}</p>
      </header>
      <div className="score-hero" data-testid="detail-score">
        <p className="eyebrow">自评分</p>
        <p className="score-hero-num">
          <strong>{report.selfScore}</strong>
          <span>/ 10</span>
        </p>
      </div>
      <ReadBlock title="今日任务" text={report.tasks} />
      <ReadBlock title="今日总结和反馈" text={report.summary} />
      <ReadBlock title="明日计划" text={report.plan} />
      <AttachmentList items={report.attachments} />
      <ReviewEditor key={report.id} report={report} onReview={onReview} />
    </article>
  )
}

function ReviewEditor({
  report,
  onReview,
}: {
  report: Report
  onReview: (id: string, text: string) => Promise<string | undefined>
}) {
  const fieldId = useId()
  const [text, setText] = useState(report.review)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const dirty = text.trim() !== report.review
  const saved = report.reviewedAt !== null && !dirty

  return (
    <div className="review-box">
      <label className="field" htmlFor={fieldId}>
        <span>上级审阅</span>
        <textarea
          id={fieldId}
          data-testid="review"
          maxLength={2000}
          value={text}
          placeholder="可以留空。留空保存也算审阅完成。"
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <p className="hint stay">
        点保存后，员工今天不能再改这份日报。评语可以留空。之后你还可以改评语或清空评语，清空不会解除锁定。
      </p>
      <div className="actions">
        <button type="button" className="btn ghost" data-testid="clear-review" disabled={text.length === 0} onClick={() => setText('')}>
          清空
        </button>
        <button
          type="button"
          className="btn"
          data-testid="save-review"
          disabled={saved}
          onClick={() => {
            void (async () => {
              const error = await onReview(report.id, text)
              if (error) {
                setMessage({ kind: 'error', text: error })
                return
              }
              const empty = text.trim() === ''
              setText(text.trim())
              setMessage({
                kind: 'ok',
                text: empty
                  ? '已保存。评语为空，仍然算审阅完成，员工今天不能再改。'
                  : '已保存审阅。员工今天不能再修改这份日报。',
              })
            })()
          }}
        >
          {saved ? '已保存' : '保存审阅'}
        </button>
      </div>
      {report.reviewedAt ? <p className="hint">最近保存：{formatStamp(report.reviewedAt)}</p> : null}
      {message ? (
        <p
          className={message.kind === 'ok' ? 'ok' : 'error'}
          role={message.kind === 'ok' ? 'status' : 'alert'}
          data-testid="review-status"
        >
          {message.text}
        </p>
      ) : null}
    </div>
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

function compareReports(a: Report, b: Report, data: AppData): number {
  const aPending = a.reviewedAt ? 1 : 0
  const bPending = b.reviewedAt ? 1 : 0
  if (aPending !== bPending) return aPending - bPending
  const order = new Map(data.employees.map((employee, index) => [employee.id, index]))
  return (order.get(a.employeeId) ?? 0) - (order.get(b.employeeId) ?? 0)
}

function useNarrow(): boolean {
  const query = '(max-width: 860px)'
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const onChange = () => setMatches(media.matches)
    onChange()
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])
  return matches
}
