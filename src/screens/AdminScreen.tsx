import { useState, type FormEvent } from 'react'
import { activeEmployees } from '../model'
import type { AppData, ManagerAccount } from '../types'

interface AdminScreenProps {
  data: AppData
  managers: ManagerAccount[]
  onAddEmployee: (name: string) => Promise<string | undefined>
  onRemoveEmployee: (id: string) => Promise<string | undefined>
  onAddManager: (name: string) => Promise<string | undefined>
  onRemoveManager: (id: string) => Promise<string | undefined>
  onAssign: (id: string, employeeIds: string[]) => Promise<string | undefined>
  onChangePassword: (current: string, next: string) => Promise<string | undefined>
}

export function AdminScreen({
  data,
  managers,
  onAddEmployee,
  onRemoveEmployee,
  onAddManager,
  onRemoveManager,
  onAssign,
  onChangePassword,
}: AdminScreenProps) {
  const people = activeEmployees(data)
  return (
    <div className="stack">
      <header className="page-head">
        <p className="kicker">管理员</p>
        <h2>人员和分工</h2>
        <p className="hint stay">上级只能看到分给自己的员工。员工不能改名单。</p>
      </header>
      <ManagerAdmin managers={managers} people={people} onAddManager={onAddManager} onRemoveManager={onRemoveManager} onAssign={onAssign} />
      <EmployeeAdmin people={people} onAddEmployee={onAddEmployee} onRemoveEmployee={onRemoveEmployee} />
      <PasswordForm onChangePassword={onChangePassword} />
    </div>
  )
}

function ManagerAdmin({
  managers,
  people,
  onAddManager,
  onRemoveManager,
  onAssign,
}: {
  managers: ManagerAccount[]
  people: AppData['employees']
  onAddManager: (name: string) => Promise<string | undefined>
  onRemoveManager: (id: string) => Promise<string | undefined>
  onAssign: (id: string, employeeIds: string[]) => Promise<string | undefined>
}) {
  const [name, setName] = useState('')
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  function add(event: FormEvent) {
    event.preventDefault()
    void (async () => {
      const error = await onAddManager(name)
      if (error) {
        setMessage({ kind: 'error', text: error })
        return
      }
      setName('')
      setMessage({ kind: 'ok', text: '已添加上级。请勾选他负责的员工。' })
    })()
  }

  return (
    <section className="panel" data-testid="manager-admin">
      <h2>上级</h2>
      {managers.length === 0 ? <p className="muted">还没有上级。</p> : null}
      {managers.map((manager) => (
        <article key={manager.id} className="read" data-testid={`manager-${manager.name}`}>
          <div className="roster-list">
            <div>
              <strong>{manager.name}</strong>
              {pendingId === manager.id ? (
                <span className="actions">
                  <button type="button" className="btn ghost" onClick={() => setPendingId(null)}>
                    取消
                  </button>
                  <button
                    type="button"
                    className="btn"
                    data-testid={`confirm-remove-manager-${manager.name}`}
                    onClick={() => {
                      void (async () => {
                        const error = await onRemoveManager(manager.id)
                        if (error) {
                          setMessage({ kind: 'error', text: error })
                          return
                        }
                        setPendingId(null)
                        setMessage({ kind: 'ok', text: `已移除上级${manager.name}。` })
                      })()
                    }}
                  >
                    确认删除
                  </button>
                </span>
              ) : (
                <button type="button" className="btn ghost" data-testid={`remove-manager-${manager.name}`} onClick={() => setPendingId(manager.id)}>
                  删除
                </button>
              )}
            </div>
          </div>
          <div className="assign-list">
            {people.map((employee) => {
              const checked = manager.employeeIds.includes(employee.id)
              return (
                <label key={employee.id}>
                  <input
                    type="checkbox"
                    data-testid={`assign-${manager.name}-${employee.name}`}
                    checked={checked}
                    onChange={() => {
                      const next = checked
                        ? manager.employeeIds.filter((id) => id !== employee.id)
                        : [...manager.employeeIds, employee.id]
                      void onAssign(manager.id, next).then((error) => {
                        if (error) setMessage({ kind: 'error', text: error })
                      })
                    }}
                  />
                  {employee.name}
                </label>
              )
            })}
          </div>
        </article>
      ))}
      <form className="roster-add" onSubmit={add}>
        <label className="field">
          <span>新上级姓名</span>
          <input data-testid="add-manager-name" value={name} maxLength={20} placeholder="输入姓名" onChange={(event) => setName(event.target.value)} />
        </label>
        <button className="btn" type="submit" data-testid="add-manager">
          添加上级
        </button>
      </form>
      {message ? (
        <p className={message.kind === 'ok' ? 'ok' : 'error'} role={message.kind === 'ok' ? 'status' : 'alert'} data-testid="manager-admin-status">
          {message.text}
        </p>
      ) : null}
    </section>
  )
}

function EmployeeAdmin({
  people,
  onAddEmployee,
  onRemoveEmployee,
}: {
  people: AppData['employees']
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
      setMessage({ kind: 'ok', text: '已添加到员工名单。' })
    })()
  }

  return (
    <section className="panel roster" data-testid="roster">
      <h2>员工名单</h2>
      <p className="hint stay">删除后不能再选这位员工。已经交过的日报还在，负责的上级仍能查看。</p>
      {people.length === 0 ? <p className="muted">名单是空的。</p> : null}
      <ul className="roster-list">
        {people.map((employee) => (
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
              <button type="button" className="btn ghost" data-testid={`remove-${employee.name}`} onClick={() => setPendingId(employee.id)}>
                删除
              </button>
            )}
          </li>
        ))}
      </ul>
      <form className="roster-add" onSubmit={add}>
        <label className="field">
          <span>新员工姓名</span>
          <input data-testid="add-employee-name" value={name} maxLength={20} placeholder="输入姓名" onChange={(event) => setName(event.target.value)} />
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

function PasswordForm({ onChangePassword }: { onChangePassword: (current: string, next: string) => Promise<string | undefined> }) {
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
      setMessage({ kind: 'ok', text: '密码已更新。所有身份下次进入都用新密码。' })
    })()
  }

  return (
    <form className="panel" data-testid="password-card" onSubmit={save}>
      <h2>修改密码</h2>
      <p className="hint stay">管理员、上级和员工共用这一个密码。</p>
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
