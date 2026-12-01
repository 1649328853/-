import { useId, useState, type CSSProperties, type FormEvent } from 'react'
import { formatDay, formatDayLong, formatStamp, todayShanghai } from '../date'
import { employeeReports, findReport, isLocked, reviewLabel } from '../model'
import type { AppData, Report, ReportDraft } from '../types'

interface EmployeeScreenProps {
  data: AppData
  employeeId: string
  onSubmit: (draft: ReportDraft) => string | undefined
}

export function EmployeeScreen({ data, employeeId, onSubmit }: EmployeeScreenProps) {
  const today = todayShanghai()
  const todayReport = findReport(data, employeeId, today)
  const history = employeeReports(data, employeeId).filter((report) => report.date !== today)

  return (
    <div className="stack">
      <header className="page-head">
        <p className="kicker">员工</p>
        <h2>今天的日报</h2>
        <p className="lede">{formatDayLong(today)} · 上海时区</p>
        <p className="hint stay">
          每人每天一份。上级保存审阅之前可以反复修改；保存之后今天只能查看，不能再改。过去的日期不能补写。
        </p>
      </header>
      <ReportForm todayReport={todayReport} onSubmit={onSubmit} />
      <section className="panel" data-testid="history">
        <h2>我的历史</h2>
        {history.length === 0 ? (
          <p className="muted">还没有更早的日报。</p>
        ) : (
          <div>
            {history.map((report) => (
              <details key={report.id} className="history-item">
                <summary>
                  <span>{formatDay(report.date)}</span>
                  <span className="score-pill" aria-label={`自评分 ${report.selfScore} 分`}>
                    <b>{report.selfScore}</b>
                    <small>/10</small>
                  </span>
                  <span className={report.reviewedAt ? 'badge done' : 'badge pending'}>{reviewLabel(report)}</span>
                </summary>
                <div className="history-body">
                  <ReadBlock title="今日任务" text={report.tasks} />
                  <ReadBlock title="今日总结和反馈" text={report.summary} />
                  <ReadBlock title="明日计划" text={report.plan} />
                  <div className="read">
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
                  </div>
                </div>
              </details>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function ReportForm({
  todayReport,
  onSubmit,
}: {
  todayReport: Report | undefined
  onSubmit: (draft: ReportDraft) => string | undefined
}) {
  const scoreId = useId()
  const locked = todayReport ? isLocked(todayReport) : false
  const [tasks, setTasks] = useState(todayReport?.tasks ?? '')
  const [summary, setSummary] = useState(todayReport?.summary ?? '')
  const [plan, setPlan] = useState(todayReport?.plan ?? '')
  const [score, setScore] = useState(todayReport?.selfScore ?? 8)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (locked) return
    const error = onSubmit({ tasks, summary, plan, selfScore: score })
    setMessage(
      error
        ? { kind: 'error', text: error }
        : { kind: 'ok', text: '已保存。上级审阅前，你可以继续修改今天的内容。' },
    )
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
        <span>今日任务</span>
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
          <button className="btn" type="submit" data-testid="submit-report">
            {todayReport ? '更新日报' : '提交日报'}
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
