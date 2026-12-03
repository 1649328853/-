import { useEffect, useState } from 'react'
import {
  addEmployee,
  addManager,
  changePassword,
  fetchRoster,
  fetchState,
  login,
  readSession,
  removeAttachment,
  removeReviewAttachment,
  removeEmployee,
  removeManager,
  saveReview,
  setAssignments,
  transcribeSpeech,
  submitReport,
  uploadAttachment,
  uploadReviewAttachment,
  writeSession,
  type RosterInfo,
  type SavedSession,
} from './api'
import { formatDay, todayShanghai } from './date'
import { activeEmployees, reportKey } from './model'
import type { Employee, ManagerAccount, Report, ReportDraft, Role } from './types'
import { AdminScreen } from './screens/AdminScreen'
import { EmployeeScreen } from './screens/EmployeeScreen'
import { HomeScreen } from './screens/HomeScreen'
import { ManagerScreen } from './screens/ManagerScreen'

const emptyRoster: RosterInfo = { employees: [], managers: [], adminName: '管理员' }

export function App() {
  const [roster, setRoster] = useState<RosterInfo>(emptyRoster)
  const [employees, setEmployees] = useState<Employee[]>([])
  const [managers, setManagers] = useState<ManagerAccount[]>([])
  const [reports, setReports] = useState<Report[]>([])
  const [session, setSession] = useState<SavedSession | null>(null)
  const [ready, setReady] = useState(false)
  const [bootError, setBootError] = useState('')

  function apply(next: { employees: Employee[]; reports: Report[]; managers: ManagerAccount[]; adminName: string }) {
    setEmployees(next.employees)
    setReports(next.reports)
    setManagers(next.managers)
    setRoster((current) => ({
      employees: activeEmployees({ employees: next.employees, reports: next.reports, session: null }),
      managers: next.managers.map(({ id, name }) => ({ id, name })),
      adminName: next.adminName || current.adminName,
    }))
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

  async function enter(role: Role, name: string, password: string): Promise<string | undefined> {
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

  async function dictate(wav: Blob): Promise<{ text?: string; error?: string }> {
    if (!session) return { error: '请先登录。' }
    try {
      return { text: await transcribeSpeech(session.token, wav) }
    } catch (error) {
      return { error: error instanceof Error ? error.message : '语音没有识别成功。' }
    }
  }

  async function addReviewFile(reportId: string, file: File): Promise<string | undefined> {
    if (!session) return '请先登录。'
    try {
      apply(await uploadReviewAttachment(session.token, reportId, file))
      return undefined
    } catch (error) {
      return error instanceof Error ? error.message : '上传没有成功。'
    }
  }

  async function dropReviewFile(reportId: string, fileId: string): Promise<string | undefined> {
    if (!session) return '请先登录。'
    try {
      apply(await removeReviewAttachment(session.token, reportId, fileId))
      return undefined
    } catch (error) {
      return error instanceof Error ? error.message : '移除没有成功。'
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
    return (
      <HomeScreen
        employees={roster.employees}
        managers={roster.managers}
        adminName={roster.adminName}
        bootError={bootError}
        onEnter={enter}
      />
    )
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
          <span className="role-pill">{session.role === 'admin' ? '管理员' : session.role === 'manager' ? '上级' : '员工'}</span>
          <button type="button" className="linkish" onClick={logout}>
            退出
          </button>
        </div>
      </header>
      <main className={session.role === 'employee' ? 'page narrow' : 'page'}>
        {session.role === 'admin' ? (
          <AdminScreen
            data={{ ...data, managers }}
            managers={managers}
            onAddEmployee={addPerson}
            onRemoveEmployee={removePerson}
            onAddManager={async (name) => {
              if (!session) return '请先登录。'
              try {
                apply(await addManager(session.token, name))
                return undefined
              } catch (error) {
                return error instanceof Error ? error.message : '添加没有成功。'
              }
            }}
            onRemoveManager={async (id) => {
              if (!session) return '请先登录。'
              try {
                apply(await removeManager(session.token, id))
                return undefined
              } catch (error) {
                return error instanceof Error ? error.message : '删除没有成功。'
              }
            }}
            onAssign={async (id, employeeIds) => {
              if (!session) return '请先登录。'
              try {
                apply(await setAssignments(session.token, id, employeeIds))
                return undefined
              } catch (error) {
                return error instanceof Error ? error.message : '保存没有成功。'
              }
            }}
            onChangePassword={setPassword}
          />
        ) : session.role === 'employee' && session.employeeId ? (
          <EmployeeScreen data={data} employeeId={session.employeeId} onSubmit={submit} onRemoveFile={dropFile} onChangePassword={setPassword} />
        ) : (
          <ManagerScreen data={data} onReview={review} onDictate={dictate} onAddReviewFile={addReviewFile} onRemoveReviewFile={dropReviewFile} onChangePassword={setPassword} />
        )}
      </main>
    </div>
  )
}
