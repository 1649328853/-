import { useEffect, useState } from 'react'
import {
  addEmployee,
  changePassword,
  fetchRoster,
  fetchState,
  login,
  readSession,
  removeAttachment,
  removeEmployee,
  saveReview,
  submitReport,
  uploadAttachment,
  writeSession,
  type SavedSession,
} from './api'
import { formatDay, todayShanghai } from './date'
import { activeEmployees, reportKey } from './model'
import type { Employee, Report, ReportDraft } from './types'
import { EmployeeScreen } from './screens/EmployeeScreen'
import { HomeScreen } from './screens/HomeScreen'
import { ManagerScreen } from './screens/ManagerScreen'

export function App() {
  const [roster, setRoster] = useState<Employee[]>([])
  const [employees, setEmployees] = useState<Employee[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [session, setSession] = useState<SavedSession | null>(null)
  const [ready, setReady] = useState(false)
  const [bootError, setBootError] = useState('')

  function apply(next: { employees: Employee[]; reports: Report[] }) {
    setEmployees(next.employees)
    setReports(next.reports)
    setRoster(activeEmployees({ employees: next.employees, reports: next.reports, session: null }))
  }

  useEffect(() => {
    const saved = readSession()
    void (async () => {
      try {
        setRoster(await fetchRoster())
        setBootError('')
      } catch {
        setBootError('暂时连不上服务器。')
      }
      if (saved) {
        try {
          const state = await fetchState(saved.token)
          apply(state)
          setSession(saved)
        } catch {
          writeSession(null)
        }
      }
      setReady(true)
    })()
  }, [])

  async function enter(role: 'employee' | 'manager', name: string, password: string): Promise<string | undefined> {
    try {
      const next = await login({ role, name, password })
      const state = await fetchState(next.token)
      apply(state)
      setSession(next)
      return undefined
    } catch (error) {
      return error instanceof Error ? error.message : '登录没有成功。'
    }
  }

  function logout() {
    writeSession(null)
    setSession(null)
    setReports([])
    void fetchRoster().then(setRoster).catch(() => undefined)
  }

  async function submit(draft: ReportDraft, files: File[]): Promise<string | undefined> {
    if (!session) return '请先登录。'
    try {
      let state = await submitReport(session.token, draft)
      apply(state)
      const employeeId = session.employeeId
      if (!employeeId) return undefined
      const reportId = reportKey(employeeId, todayShanghai())
      for (const file of files) {
        state = await uploadAttachment(session.token, reportId, file)
        apply(state)
      }
      return undefined
    } catch (error) {
      return error instanceof Error ? error.message : '保存没有成功。'
    }
  }

  async function review(id: string, text: string): Promise<string | undefined> {
    if (!session) return '请先登录。'
    try {
      apply(await saveReview(session.token, id, text))
      return undefined
    } catch (error) {
      return error instanceof Error ? error.message : '保存没有成功。'
    }
  }

  async function addPerson(name: string): Promise<string | undefined> {
    if (!session) return '请先登录。'
    try {
      apply(await addEmployee(session.token, name))
      return undefined
    } catch (error) {
      return error instanceof Error ? error.message : '添加没有成功。'
    }
  }

  async function removePerson(id: string): Promise<string | undefined> {
    if (!session) return '请先登录。'
    try {
      apply(await removeEmployee(session.token, id))
      return undefined
    } catch (error) {
      return error instanceof Error ? error.message : '删除没有成功。'
    }
  }

  async function dropFile(reportId: string, fileId: string): Promise<string | undefined> {
    if (!session) return '请先登录。'
    try {
      apply(await removeAttachment(session.token, reportId, fileId))
      return undefined
    } catch (error) {
      return error instanceof Error ? error.message : '移除没有成功。'
    }
  }

  async function setPassword(current: string, next: string): Promise<string | undefined> {
    if (!session) return '请先登录。'
    try {
      await changePassword(session.token, current, next)
      return undefined
    } catch (error) {
      return error instanceof Error ? error.message : '修改没有成功。'
    }
  }

  if (!ready) {
    return (
      <div className="home-wrap">
        <p className="hint">正在读取名单…</p>
      </div>
    )
  }

  if (!session || (session.role === 'employee' && !session.employeeId)) {
    return <HomeScreen employees={roster} bootError={bootError} onEmployee={(name, password) => enter('employee', name, password)} onManager={(name, password) => enter('manager', name, password)} />
  }

  const data = { employees, reports, session }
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
          <EmployeeScreen data={data} employeeId={session.employeeId} onSubmit={submit} onRemoveFile={dropFile} />
        ) : (
          <ManagerScreen
            data={data}
            onReview={review}
            onAddEmployee={addPerson}
            onRemoveEmployee={removePerson}
            onChangePassword={setPassword}
          />
        )}
      </main>
    </div>
  )
}
