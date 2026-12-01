import { useState, type FormEvent } from 'react'
import type { Employee, Role } from '../types'

interface HomeScreenProps {
  employees: Employee[]
  onEmployee: (name: string) => string | undefined
  onManager: (name: string) => string | undefined
  onReset: () => void
}

export function HomeScreen({ employees, onEmployee, onManager, onReset }: HomeScreenProps) {
  const [role, setRole] = useState<Role>('employee')
  const [pick, setPick] = useState(employees[0]?.id ?? '__new')
  const [customName, setCustomName] = useState('')
  const [managerName, setManagerName] = useState('Gian')
  const [error, setError] = useState('')
  const [askReset, setAskReset] = useState(false)

  const employeeName = pick === '__new' ? customName.trim() : (employees.find((item) => item.id === pick)?.name ?? '')
  const ready = role === 'manager' ? managerName.trim().length > 0 : employeeName.length > 0

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const nextError = role === 'manager' ? onManager(managerName) : onEmployee(employeeName)
    setError(nextError ?? '')
  }

  return (
    <div className="home-wrap">
      <div className="home-card">
        <p className="kicker">团队日报</p>
        <h1>员工日报</h1>
        <p className="lede">员工填写今天的工作，上级按日期查看并留下审阅。不用密码。</p>
        <form onSubmit={onSubmit}>
          <fieldset>
            <legend>我是</legend>
            <div className="choices">
              <label className={role === 'employee' ? 'choice on' : 'choice'}>
                <input
                  type="radio"
                  name="role"
                  value="employee"
                  checked={role === 'employee'}
                  onChange={() => setRole('employee')}
                />
                员工
              </label>
              <label className={role === 'manager' ? 'choice on' : 'choice'}>
                <input
                  type="radio"
                  name="role"
                  value="manager"
                  checked={role === 'manager'}
                  onChange={() => setRole('manager')}
                />
                上级
              </label>
            </div>
          </fieldset>

          {role === 'employee' ? (
            <>
              <label className="field">
                <span>姓名</span>
                <select
                  data-testid="employee-select"
                  value={employees.some((item) => item.id === pick) ? pick : '__new'}
                  onChange={(event) => setPick(event.target.value)}
                >
                  {employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.name}
                    </option>
                  ))}
                  <option value="__new">手动输入新姓名</option>
                </select>
              </label>
              {pick === '__new' || !employees.some((item) => item.id === pick) ? (
                <label className="field">
                  <span>新员工姓名</span>
                  <input
                    data-testid="custom-name"
                    value={customName}
                    maxLength={20}
                    autoComplete="name"
                    placeholder="例如 王宁"
                    onChange={(event) => setCustomName(event.target.value)}
                  />
                </label>
              ) : null}
            </>
          ) : (
            <label className="field">
              <span>姓名</span>
              <input
                data-testid="manager-name"
                value={managerName}
                maxLength={20}
                autoComplete="name"
                placeholder="例如 Gian"
                onChange={(event) => setManagerName(event.target.value)}
              />
            </label>
          )}

          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}

          <button className="btn wide" type="submit" data-testid="enter" disabled={!ready}>
            进入
          </button>
        </form>
        <p className="hint">日报保存在这台浏览器里，换一台电脑或清除站点数据后就没有了。</p>
      </div>

      <div className="home-reset">
        {askReset ? (
          <div className="reset-ask">
            <p>示例数据会覆盖这台浏览器里现有的日报。</p>
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setAskReset(false)}>
                取消
              </button>
              <button
                type="button"
                className="btn"
                data-testid="confirm-reset"
                onClick={() => {
                  onReset()
                  setAskReset(false)
                  setPick('emp-lin')
                  setCustomName('')
                  setError('')
                }}
              >
                确定重置
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="linkish" data-testid="ask-reset" onClick={() => setAskReset(true)}>
            重置为示例数据
          </button>
        )}
      </div>
    </div>
  )
}
