import { useState, type FormEvent } from 'react'

export function PasswordCard({ onChangePassword }: { onChangePassword: (current: string, next: string) => Promise<string | undefined> }) {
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
      setMessage({ kind: 'ok', text: '密码已更新。下次用你自己的新密码进入。' })
    })()
  }

  return (
    <form className="panel" data-testid="password-card" onSubmit={save}>
      <h2>修改我的密码</h2>
      <p className="hint stay">只改你自己的密码，不影响其他人。初始密码是 123456。</p>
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
