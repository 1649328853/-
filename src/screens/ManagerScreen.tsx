import { useEffect, useId, useRef, useState } from 'react'
import { AttachmentList } from '../attachments'
import { canDictate, startDictation, type Dictation } from '../speech'
import { formatDayLong, formatStamp, todayShanghai } from '../date'
import { activeEmployees, employeeById, employeeName, reportsForDate, reviewLabel } from '../model'
import type { AppData, Report } from '../types'
import { PasswordCard } from './PasswordCard'
import { ReportCalendar } from './ReportCalendar'

interface ManagerScreenProps {
  data: AppData
  onReview: (id: string, text: string) => Promise<string | undefined>
  onDictate: (wav: Blob) => Promise<{ text?: string; error?: string }>
  onAddReviewFile: (reportId: string, file: File) => Promise<string | undefined>
  onRemoveReviewFile: (reportId: string, fileId: string) => Promise<string | undefined>
  onChangePassword: (current: string, next: string) => Promise<string | undefined>
}

export function ManagerScreen({ data, onReview, onDictate, onAddReviewFile, onRemoveReviewFile, onChangePassword }: ManagerScreenProps) {
  const today = todayShanghai()
  const [date, setDate] = useState(today)
  const [month, setMonth] = useState(today.slice(0, 7))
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
    setMonth(next.slice(0, 7))
    setSelectedId(null)
  }

  const marked = new Set(data.reports.map((report) => report.date))

  const showList = !narrow || !selected
  const showDetail = !narrow || Boolean(selected)

  return (
    <div className="stack">
      <div className="work-layout">
        <ReportCalendar month={month} selected={date} today={today} marked={marked} onMonth={setMonth} onSelect={move} allowFuture={false} />
        <div className="work-main">
      <div className="daybar">
        <div>
          <p className="kicker">上级</p>
          <h2 data-testid="day-label">{formatDayLong(date)}</h2>
        </div>
      </div>
      <p className="hint stay" data-testid="day-summary">
        已提交 {dayReports.length} 人，待审阅 {pending} 份，未提交 {missing.length} 人
      </p>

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
              <ReportDetail report={selected} name={employeeName(data, selected.employeeId)} onReview={onReview} onDictate={onDictate} onAddReviewFile={onAddReviewFile} onRemoveReviewFile={onRemoveReviewFile} />
            ) : (
              <div className="empty panel">选择一份日报，查看四项内容并填写上级审阅。</div>
            )}
          </div>
        ) : null}
      </div>
        </div>
      </div>
      <PasswordCard onChangePassword={onChangePassword} />
    </div>
  )
}

function ReportDetail({
  report,
  name,
  onReview,
  onDictate,
  onAddReviewFile,
  onRemoveReviewFile,
}: {
  report: Report
  name: string
  onReview: (id: string, text: string) => Promise<string | undefined>
  onDictate: (wav: Blob) => Promise<{ text?: string; error?: string }>
  onAddReviewFile: (reportId: string, file: File) => Promise<string | undefined>
  onRemoveReviewFile: (reportId: string, fileId: string) => Promise<string | undefined>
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
      <ReadBlock title="今日工作完成情况" text={report.tasks} />
      <ReadBlock title="今日总结和反馈" text={report.summary} />
      <ReadBlock title="明日计划" text={report.plan} />
      <AttachmentList items={report.attachments} />
      <ReviewEditor key={report.id} report={report} onReview={onReview} onDictate={onDictate} onAddFile={onAddReviewFile} onRemoveFile={onRemoveReviewFile} />
    </article>
  )
}

function ReviewEditor({
  report,
  onReview,
  onDictate,
  onAddFile,
  onRemoveFile,
}: {
  report: Report
  onReview: (id: string, text: string) => Promise<string | undefined>
  onDictate: (wav: Blob) => Promise<{ text?: string; error?: string }>
  onAddFile: (reportId: string, file: File) => Promise<string | undefined>
  onRemoveFile: (reportId: string, fileId: string) => Promise<string | undefined>
}) {
  const fieldId = useId()
  const [text, setText] = useState(report.review)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [listening, setListening] = useState(false)
  const [recognizing, setRecognizing] = useState(false)
  const [fileMessage, setFileMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const dictation = useRef<Dictation | null>(null)
  const supported = canDictate()
  const dirty = text.trim() !== report.review
  const saved = report.reviewedAt !== null && !dirty

  useEffect(() => {
    return () => dictation.current?.cancel()
  }, [])

  useEffect(() => {
    if (!listening) return
    const timer = window.setTimeout(() => void toggleSpeech(), 60_000)
    return () => window.clearTimeout(timer)
  }, [listening])

  async function toggleSpeech() {
    if (!supported || recognizing) return
    if (listening) {
      const wav = await dictation.current?.stop()
      dictation.current = null
      setListening(false)
      if (!wav) {
        setMessage({ kind: 'error', text: '没有听清，请再说一次。' })
        return
      }
      setRecognizing(true)
      setMessage(null)
      const result = await onDictate(wav)
      setRecognizing(false)
      if (result.error) {
        setMessage({ kind: 'error', text: result.error })
        return
      }
      if (!result.text) {
        setMessage({ kind: 'error', text: '没有听清，请再说一次。' })
        return
      }
      setText((current) => joinSpeech(current, result.text ?? '').slice(0, 2000))
      return
    }
    try {
      dictation.current = await startDictation()
      setListening(true)
      setMessage(null)
    } catch (error) {
      const name = error instanceof DOMException ? error.name : ''
      setMessage({
        kind: 'error',
        text: name === 'NotAllowedError' || name === 'SecurityError' ? '没有麦克风权限。请允许后再试。' : '这个浏览器不能语音输入。',
      })
    }
  }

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
      <div className="actions">
        <button type="button" className="btn ghost" data-testid="dictate-review" disabled={!supported || recognizing} onClick={() => void toggleSpeech()}>
          {recognizing ? '正在识别' : listening ? '停止语音' : '语音输入'}
        </button>
      </div>
      {supported ? (
        <p className="hint stay">
          {recognizing ? '正在把语音转成文字。' : listening ? '正在听，说完可以改文字再保存。' : '用中文说话，识别结果会写进审阅，保存前可以改。'}
        </p>
      ) : (
        <p className="hint stay" data-testid="dictate-unavailable">
          这个浏览器不能语音输入。
        </p>
      )}
      <div className="field" data-testid="review-attachments">
        <span>审阅附件</span>
        <AttachmentList
          items={report.reviewAttachments}
          onRemove={(fileId) => {
            void onRemoveFile(report.id, fileId).then((error) => {
              if (error) setFileMessage({ kind: 'error', text: error })
            })
          }}
        />
        <input
          data-testid="review-file"
          type="file"
          onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file) return
            void onAddFile(report.id, file).then((error) => {
              setFileMessage(error ? { kind: 'error', text: error } : { kind: 'ok', text: '附件已放上。员工打开这一天就能看到。' })
            })
          }}
        />
        <p className="hint stay">可以附上图片、视频或其他文件。文件保存在服务器上。</p>
        {fileMessage ? (
          <p className={fileMessage.kind === 'ok' ? 'ok' : 'error'} role={fileMessage.kind === 'ok' ? 'status' : 'alert'} data-testid="review-file-status">
            {fileMessage.text}
          </p>
        ) : null}
      </div>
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

function joinSpeech(base: string, spoken: string): string {
  const extra = spoken.trim()
  if (!extra) return base
  if (!base.trim()) return extra
  return `${base.replace(/\s+$/u, '')} ${extra}`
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
