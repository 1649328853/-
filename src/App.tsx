import { useState } from 'react'
import { formatDay, todayShanghai } from './date'
import { ensureEmployee, saveReview, submitReport, withSession } from './model'
import { createSeed } from './seed'
import { loadState, saveState } from './storage'
import type { AppData, ReportDraft } from './types'
import { EmployeeScreen } from './screens/EmployeeScreen'
import { HomeScreen } from './screens/HomeScreen'
import { ManagerScreen } from './screens/ManagerScreen'

export function App() {
  const [data, setData] = useState<AppData>(() => loadState())

  function replace(next: AppData) {
    saveState(next)
    setData(next)
  }

  function enterEmployee(name: string): string | undefined {
    const created = ensureEmployee(data, name)
    if (!created.employee) return created.error
    replace(
      withSession(created.data, {
        role: 'employee',
        name: created.employee.name,
        employeeId: created.employee.id,
      }),
    )
    return undefined
  }

  function enterManager(name: string): string | undefined {
    const trimmed = name.trim()
    if (!trimmed) return '请填写姓名。'
    if (trimmed.length > 20) return '姓名请控制在 20 个字以内。'
    replace(withSession(data, { role: 'manager', name: trimmed, employeeId: null }))
    return undefined
  }

  function logout() {
    replace({ ...data, session: null })
  }

  function reset() {
    replace(createSeed(new Date()))
  }

  function submit(draft: ReportDraft): string | undefined {
    const employeeId = data.session?.role === 'employee' ? data.session.employeeId : null
    if (!employeeId) return '请先以员工身份进入。'
    const result = submitReport(data, employeeId, draft)
    if (result.error) return result.error
    replace(result.data)
    return undefined
  }

  function review(id: string, text: string): string | undefined {
    const result = saveReview(data, id, text)
    if (result.error) return result.error
    replace(result.data)
    return undefined
  }

  const session = data.session
  if (!session || (session.role === 'employee' && !session.employeeId)) {
    return <HomeScreen employees={data.employees} onEmployee={enterEmployee} onManager={enterManager} onReset={reset} />
  }

  const today = formatDay(todayShanghai())

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden="true">
            日
          </span>
          <div>
            <strong>员工日报</strong>
            <span className="today" title="日期按亚洲/上海时区">
              今天 {today}
            </span>
          </div>
        </div>
        <div className="who">
          <span className="name">{session.name}</span>
          <span className="role-pill">{session.role === 'employee' ? '员工' : '上级'}</span>
          <button type="button" className="linkish" onClick={logout}>
            退出
          </button>
        </div>
      </header>
      <main className={session.role === 'manager' ? 'page' : 'page narrow'}>
        {session.role === 'employee' && session.employeeId ? (
          <EmployeeScreen data={data} employeeId={session.employeeId} onSubmit={submit} />
        ) : (
          <ManagerScreen data={data} onReview={review} />
        )}
      </main>
    </div>
  )
}
