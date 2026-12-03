import { useEffect, useState, type FormEvent } from 'react'
import type { Employee, Role } from '../types'

interface NamedPerson {
  id: string
  name: string
}

interface HomeScreenProps {
  employees: Employee[]
  managers: NamedPerson[]
  adminName: string
  bootError: string
  onEnter: (role: Role, name: string, password: string) => Promise<string | undefined>
}

export function HomeScreen({ employees, managers, adminName, bootError, onEnter }: HomeScreenProps) {
  const [role, setRole] = useState<Role>('employee')
  const [pick, setPick] = useState(employees[0]?.id ?? '')
  const [managerId, setManagerId] = useState(managers[0]?.id ?? '')
  const [password, setPassword] = useState('')
  const [passwordReady, setPasswordReady] = useState(false)
  const [error, setError] = useState(bootError)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (!employees.some((item) => item.id === pick) && employees[0]) setPick(employees[0].id)
  }, [employees, pick])

  useEffect(() => {
    if (!managers.some((item) => item.id === managerId) && managers[0]) setManagerId(managers[0].id)
  }, [managers, managerId])

  const selected = employees.find((item) => item.id === pick) ?? employees[0]
  const selectedManager = managers.find((item) => item.id === managerId) ?? managers[0]
  const name = role === 'admin' ? adminName : role === 'manager' ? (selectedManager?.name ?? '') : (selected?.name ?? '')
  const ready = name.length > 0

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!password) {
      setError('请输入密码。')
      return
    }
    setPending(true)
    void (async () => {
      const nextError = await onEnter(role, name, password)
      setError(nextError ?? '')
      setPending(false)
    })()
  }

  return (
    <div className="home-wrap">
      <div className="home-card">
        <img className="brand-lockup" src="/duoduomate-lockup.png" alt="朵朵玛特 Duo Duo Mate" />
        <p className="brand-slogan">相聚，就有新乐趣</p>
        <h1>员工日报</h1>
        <p className="lede">填写姓名和身份，输入密码后进入。</p>
        <form autoComplete="off" onSubmit={onSubmit}>
          <fieldset>
            <legend>身份</legend>
            <div className="choices roles">
              <label className={role === 'admin' ? 'choice on' : 'choice'}>
                <input type="radio" name="role" value="admin" checked={role === 'admin'} onChange={() => setRole('admin')} />
                管理员
              </label>
              <label className={role === 'manager' ? 'choice on' : 'choice'}>
                <input type="radio" name="role" value="manager" checked={role === 'manager'} onChange={() => setRole('manager')} />
                上级
              </label>
              <label className={role === 'employee' ? 'choice on' : 'choice'}>
                <input type="radio" name="role" value="employee" checked={role === 'employee'} onChange={() => setRole('employee')} />
                员工
              </label>
            </div>
          </fieldset>

          {role === 'admin' ? (
            <label className="field">
              <span>姓名</span>
              <input data-testid="admin-name" value={adminName} readOnly />
            </label>
          ) : null}

          {role === 'manager' ? (
            <label className="field">
              <span>姓名</span>
              {managers.length === 0 ? (
                <p className="hint stay">还没有上级，请让管理员先添加。</p>
              ) : (
                <select data-testid="manager-select" value={selectedManager?.id ?? ''} onChange={(event) => setManagerId(event.target.value)}>
                  {managers.map((manager) => (
                    <option key={manager.id} value={manager.id}>
                      {manager.name}
                    </option>
                  ))}
                </select>
              )}
            </label>
          ) : null}

          {role === 'employee' ? (
            <label className="field">
              <span>姓名</span>
              {employees.length === 0 ? (
                <p className="hint stay">名单里还没有员工，请让管理员先添加。</p>
              ) : (
                <select data-testid="employee-select" value={selected?.id ?? ''} onChange={(event) => setPick(event.target.value)}>
                  {employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.name}
                    </option>
                  ))}
                </select>
              )}
            </label>
          ) : null}

          <label className="field">
            <span>密码</span>
            <input
              data-testid="password"
              type="password"
              name="report-passcode"
              value={password}
              autoComplete="off"
              readOnly={!passwordReady}
              onFocus={(event) => {
                event.currentTarget.readOnly = false
                setPasswordReady(true)
              }}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>

          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}

          <button className="btn wide" type="submit" data-testid="enter" disabled={!ready || pending}>
            {pending ? '正在进入…' : '进入'}
          </button>
        </form>
        <p className="hint">每人有自己的密码，初始是 123456。日报保存在服务器上。</p>
      </div>
    </div>
  )
}
