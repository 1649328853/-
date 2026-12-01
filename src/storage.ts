import { createSeed } from './seed'
import type { AppData, Employee, Report, Session } from './types'

export const STORAGE_KEY = 'daily-report-app-v1'

export function loadState(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = asAppData(JSON.parse(raw) as unknown)
      if (parsed) return isRetiredSample(parsed) ? persist(createSeed(new Date())) : parsed
    }
  } catch {
    // Unreadable storage falls through to a fresh seed.
  }
  return persist(createSeed(new Date()))
}

export function saveState(data: AppData): void {
  persist(data)
}

function persist(data: AppData): AppData {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch {
    // Private mode or a full disk still leaves the in-memory copy usable.
  }
  return data
}

function asAppData(value: unknown): AppData | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Partial<AppData>
  if (!Array.isArray(raw.employees) || !Array.isArray(raw.reports)) return null

  const employees: Employee[] = []
  for (const item of raw.employees) {
    if (!item || typeof item !== 'object') continue
    const employee = item as Partial<Employee>
    if (typeof employee.id !== 'string' || typeof employee.name !== 'string') continue
    const name = employee.name.trim()
    if (!name || !employee.id) continue
    employees.push({ id: employee.id, name, active: employee.active !== false })
  }
  if (employees.length === 0) return null

  const seen = new Set<string>()
  const reports: Report[] = []
  for (const item of raw.reports) {
    const report = asReport(item)
    if (!report) continue
    if (!employees.some((employee) => employee.id === report.employeeId)) continue
    if (seen.has(report.id)) continue
    seen.add(report.id)
    reports.push(report)
  }

  return { employees, reports, session: asSession(raw.session, employees) }
}

function asReport(value: unknown): Report | null {
  if (!value || typeof value !== 'object') return null
  const report = value as Partial<Report>
  if (typeof report.employeeId !== 'string' || !report.employeeId) return null
  if (typeof report.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(report.date)) return null
  if (typeof report.tasks !== 'string' || typeof report.summary !== 'string' || typeof report.plan !== 'string') {
    return null
  }
  if (typeof report.review !== 'string') return null
  if (!(report.reviewedAt === null || typeof report.reviewedAt === 'string')) return null
  if (typeof report.submittedAt !== 'string' || typeof report.updatedAt !== 'string') return null
  if (
    typeof report.selfScore !== 'number' ||
    !Number.isInteger(report.selfScore) ||
    report.selfScore < 0 ||
    report.selfScore > 10
  ) {
    return null
  }
  const reviewedAt = report.reviewedAt
  return {
    id: `${report.employeeId}:${report.date}`,
    employeeId: report.employeeId,
    date: report.date,
    tasks: report.tasks,
    summary: report.summary,
    plan: report.plan,
    selfScore: report.selfScore,
    review: reviewedAt ? report.review.trim() : '',
    reviewedAt,
    submittedAt: report.submittedAt,
    updatedAt: report.updatedAt,
  }
}

const RETIRED_SAMPLE = ['林晓雨', '陈浩', '周琪']

/** Browsers that only stored the first sample roster get the current four names. */
function isRetiredSample(data: AppData): boolean {
  if (data.employees.length !== RETIRED_SAMPLE.length) return false
  const names = new Set(data.employees.map((employee) => employee.name))
  return RETIRED_SAMPLE.every((name) => names.has(name))
}

function asSession(value: Session | null | undefined, employees: Employee[]): Session | null {
  if (!value || typeof value !== 'object') return null
  if (value.role === 'manager' && typeof value.name === 'string' && value.name.trim()) {
    return { role: 'manager', name: value.name.trim(), employeeId: null }
  }
  if (value.role === 'employee' && typeof value.employeeId === 'string') {
    const employee = employees.find((item) => item.id === value.employeeId && item.active)
    if (!employee) return null
    return { role: 'employee', name: employee.name, employeeId: employee.id }
  }
  return null
}
