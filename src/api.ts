import type { Attachment, Employee, ManagerAccount, Report, ReportDraft, Role } from './types'

const SESSION_KEY = 'daily-report-session'
export const MAX_FILE_BYTES = 100 * 1024 * 1024

export interface SavedSession {
  token: string
  role: Role
  name: string
  employeeId: string | null
}

export interface PublicState {
  employees: Employee[]
  reports: Report[]
  managers: ManagerAccount[]
  adminName: string
}

export interface RosterInfo {
  employees: Employee[]
  managers: Array<Pick<ManagerAccount, 'id' | 'name'>>
  adminName: string
}

export function readSession(): SavedSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<SavedSession>
    if (!value || typeof value.token !== 'string' || (value.role !== 'admin' && value.role !== 'employee' && value.role !== 'manager')) return null
    if (typeof value.name !== 'string' || !value.name.trim()) return null
    return {
      token: value.token,
      role: value.role,
      name: value.name.trim(),
      employeeId: typeof value.employeeId === 'string' ? value.employeeId : null,
    }
  } catch {
    return null
  }
}

export function writeSession(session: SavedSession | null): void {
  if (!session) sessionStorage.removeItem(SESSION_KEY)
  else sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export async function fetchRoster(): Promise<RosterInfo> {
  const body = await request('/api/roster')
  return {
    employees: asEmployees(body.employees),
    managers: asManagers(body.managers).map(({ id, name }) => ({ id, name })),
    adminName: typeof body.adminName === 'string' && body.adminName.trim() ? body.adminName.trim() : '管理员',
  }
}

export async function login(input: { role: Role; name: string; password: string }): Promise<SavedSession> {
  const body = await request('/api/login', { method: 'POST', json: input })
  const session: SavedSession = {
    token: String(body.token ?? ''),
    role: body.role === 'admin' || body.role === 'manager' || body.role === 'employee' ? body.role : 'employee',
    name: String(body.name ?? ''),
    employeeId: typeof body.employeeId === 'string' ? body.employeeId : null,
  }
  if (!session.token) throw new Error('登录没有成功。')
  writeSession(session)
  return session
}

export async function fetchState(token: string): Promise<PublicState> {
  return asState(await request('/api/state', { token }))
}

export async function submitReport(token: string, draft: ReportDraft): Promise<PublicState> {
  return asState(await request('/api/reports', { method: 'POST', token, json: draft }))
}

export async function uploadAttachment(token: string, reportId: string, file: File): Promise<PublicState> {
  if (file.size > MAX_FILE_BYTES) throw new Error('文件太大。单个文件不能超过 100MB。')
  const form = new FormData()
  form.append('file', file, file.name)
  return asState(await request(`/api/reports/${encodeURIComponent(reportId)}/attachments`, { method: 'POST', token, body: form }))
}

export async function removeAttachment(token: string, reportId: string, fileId: string): Promise<PublicState> {
  return asState(
    await request(`/api/reports/${encodeURIComponent(reportId)}/attachments/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      token,
    }),
  )
}

export async function uploadReviewAttachment(token: string, reportId: string, file: File): Promise<PublicState> {
  if (file.size > MAX_FILE_BYTES) throw new Error('文件太大。单个文件不能超过 100MB。')
  const form = new FormData()
  form.append('file', file, file.name)
  return asState(await request(`/api/reports/${encodeURIComponent(reportId)}/review-attachments`, { method: 'POST', token, body: form }))
}

export async function removeReviewAttachment(token: string, reportId: string, fileId: string): Promise<PublicState> {
  return asState(
    await request(`/api/reports/${encodeURIComponent(reportId)}/review-attachments/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      token,
    }),
  )
}

export async function transcribeSpeech(token: string, wav: Blob): Promise<string> {
  const payload = await request('/api/speech', { method: 'POST', token, body: wav, contentType: 'audio/wav' })
  return typeof payload.text === 'string' ? payload.text.trim() : ''
}

export async function saveReview(token: string, id: string, review: string): Promise<PublicState> {
  return asState(await request(`/api/reports/${encodeURIComponent(id)}/review`, { method: 'POST', token, json: { review } }))
}

export async function addEmployee(token: string, name: string): Promise<PublicState> {
  return asState(await request('/api/employees', { method: 'POST', token, json: { name } }))
}

export async function removeEmployee(token: string, id: string): Promise<PublicState> {
  return asState(await request(`/api/employees/${encodeURIComponent(id)}/remove`, { method: 'POST', token }))
}

export async function addManager(token: string, name: string): Promise<PublicState> {
  return asState(await request('/api/managers', { method: 'POST', token, json: { name } }))
}

export async function removeManager(token: string, id: string): Promise<PublicState> {
  return asState(await request(`/api/managers/${encodeURIComponent(id)}/remove`, { method: 'POST', token }))
}

export async function setAssignments(token: string, id: string, employeeIds: string[]): Promise<PublicState> {
  return asState(await request(`/api/managers/${encodeURIComponent(id)}/assignments`, { method: 'POST', token, json: { employeeIds } }))
}

export async function changePassword(token: string, current: string, next: string): Promise<void> {
  await request('/api/password', { method: 'POST', token, json: { current, next } })
}

async function request(
  path: string,
  options: { method?: string; token?: string; json?: unknown; body?: BodyInit; contentType?: string } = {},
): Promise<Record<string, unknown>> {
  const headers = new Headers()
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`)
  let body = options.body
  if (options.json !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(options.json)
  } else if (options.contentType) {
    headers.set('Content-Type', options.contentType)
  }
  let response: Response
  try {
    response = await fetch(path, { method: options.method ?? 'GET', headers, body })
  } catch {
    throw new Error('暂时连不上服务器。')
  }
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>
  if (!response.ok) throw new Error(typeof payload.error === 'string' ? payload.error : '请求失败。')
  return payload
}

function asState(value: Record<string, unknown>): PublicState {
  return {
    employees: asEmployees(value.employees),
    reports: asReports(value.reports),
    managers: asManagers(value.managers),
    adminName: typeof value.adminName === 'string' ? value.adminName : '管理员',
  }
}

function asManagers(value: unknown): ManagerAccount[] {
  if (!Array.isArray(value)) return []
  const managers: ManagerAccount[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const manager = item as Partial<ManagerAccount>
    if (typeof manager.id !== 'string' || typeof manager.name !== 'string' || !manager.name.trim()) continue
    const employeeIds = Array.isArray(manager.employeeIds)
      ? manager.employeeIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : []
    managers.push({ id: manager.id, name: manager.name.trim(), employeeIds })
  }
  return managers
}

function asEmployees(value: unknown): Employee[] {
  if (!Array.isArray(value)) return []
  const employees: Employee[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const employee = item as Partial<Employee>
    if (typeof employee.id !== 'string' || typeof employee.name !== 'string') continue
    const name = employee.name.trim()
    if (!name) continue
    employees.push({ id: employee.id, name, active: employee.active !== false })
  }
  return employees
}

function asReports(value: unknown): Report[] {
  if (!Array.isArray(value)) return []
  const reports: Report[] = []
  for (const item of value) {
    const report = asReport(item)
    if (report) reports.push(report)
  }
  return reports
}

function asReport(value: unknown): Report | null {
  if (!value || typeof value !== 'object') return null
  const report = value as Partial<Report>
  if (typeof report.employeeId !== 'string' || typeof report.date !== 'string') return null
  if (typeof report.tasks !== 'string' || typeof report.summary !== 'string' || typeof report.plan !== 'string') return null
  if (typeof report.review !== 'string') return null
  if (!(report.reviewedAt === null || typeof report.reviewedAt === 'string')) return null
  if (typeof report.submittedAt !== 'string' || typeof report.updatedAt !== 'string') return null
  if (typeof report.selfScore !== 'number' || !Number.isInteger(report.selfScore)) return null
  const attachments = asAttachmentList(report.attachments)
  const reviewAttachments = asAttachmentList(report.reviewAttachments)
  return {
    id: `${report.employeeId}:${report.date}`,
    employeeId: report.employeeId,
    date: report.date,
    tasks: report.tasks,
    summary: report.summary,
    plan: report.plan,
    selfScore: report.selfScore,
    review: report.reviewedAt ? report.review.trim() : '',
    reviewedAt: report.reviewedAt,
    attachments,
    reviewAttachments,
    submittedAt: report.submittedAt,
    updatedAt: report.updatedAt,
  }
}

function asAttachmentList(value: unknown): Attachment[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    const file = asAttachment(item)
    return file ? [file] : []
  })
}

function asAttachment(value: unknown): Attachment | null {
  if (!value || typeof value !== 'object') return null
  const file = value as Partial<Attachment>
  if (typeof file.id !== 'string' || typeof file.name !== 'string' || typeof file.url !== 'string') return null
  if (!file.url.startsWith('/uploads/')) return null
  return {
    id: file.id,
    name: file.name,
    mime: typeof file.mime === 'string' ? file.mime : 'application/octet-stream',
    size: typeof file.size === 'number' ? file.size : 0,
    url: file.url,
  }
}
