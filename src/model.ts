import { todayShanghai } from './date'
import type { AppData, Employee, Report, ReportDraft, Session } from './types'

/** A saved review locks the report, even when the comment itself is empty. */
export function isLocked(report: Pick<Report, 'reviewedAt'>): boolean {
  return report.reviewedAt !== null
}

export function reportKey(employeeId: string, date: string): string {
  return `${employeeId}:${date}`
}

export function findReport(data: AppData, employeeId: string, date: string): Report | undefined {
  const id = reportKey(employeeId, date)
  return data.reports.find((report) => report.id === id)
}

export function reportsForDate(data: AppData, date: string): Report[] {
  return data.reports.filter((report) => report.date === date)
}

export function employeeReports(data: AppData, employeeId: string): Report[] {
  return data.reports
    .filter((report) => report.employeeId === employeeId)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

/** Shared door password for both roles. Not an account system. */
export const DEFAULT_PASSWORD = '123456'

export function passwordAccepted(input: string): boolean {
  return input.trim() === DEFAULT_PASSWORD
}

export function activeEmployees(data: AppData): Employee[] {
  return data.employees.filter((employee) => employee.active)
}

export function employeeName(data: AppData, employeeId: string): string {
  return data.employees.find((employee) => employee.id === employeeId)?.name ?? '未知员工'
}

export function employeeById(data: AppData, employeeId: string): Employee | undefined {
  return data.employees.find((employee) => employee.id === employeeId)
}

export function reviewLabel(report: Pick<Report, 'reviewedAt' | 'review'>): string {
  if (report.reviewedAt === null) return '待审阅'
  if (report.review.trim() === '') return '已审阅 · 无评语'
  return '已审阅'
}

export function submitReport(
  data: AppData,
  employeeId: string,
  draft: ReportDraft,
  now = new Date(),
): { data: AppData; error?: string } {
  const tasks = draft.tasks.trim()
  const summary = draft.summary.trim()
  const plan = draft.plan.trim()
  if (!tasks || !summary || !plan) {
    return { data, error: '请把今日任务、今日总结和反馈、明日计划都填写完整。' }
  }
  if (!Number.isInteger(draft.selfScore) || draft.selfScore < 0 || draft.selfScore > 10) {
    return { data, error: '自评分需要是 0 到 10 的整数。' }
  }

  const date = todayShanghai(now)
  const existing = findReport(data, employeeId, date)
  if (existing && isLocked(existing)) {
    return { data, error: '上级已审阅，今天的日报不能再修改。' }
  }

  const report: Report = {
    id: reportKey(employeeId, date),
    employeeId,
    date,
    tasks,
    summary,
    plan,
    selfScore: draft.selfScore,
    review: '',
    reviewedAt: null,
    submittedAt: existing?.submittedAt ?? now.toISOString(),
    updatedAt: now.toISOString(),
  }
  const reports = existing
    ? data.reports.map((item) => (item.id === existing.id ? report : item))
    : [report, ...data.reports]
  return { data: { ...data, reports } }
}

export function saveReview(
  data: AppData,
  id: string,
  review: string,
  now = new Date(),
): { data: AppData; error?: string } {
  const existing = data.reports.find((report) => report.id === id)
  if (!existing) return { data, error: '找不到这份日报。' }
  const next: Report = {
    ...existing,
    review: review.trim(),
    reviewedAt: now.toISOString(),
  }
  return {
    data: {
      ...data,
      reports: data.reports.map((report) => (report.id === id ? next : report)),
    },
  }
}

export function addEmployee(
  data: AppData,
  name: string,
  now = new Date(),
): { data: AppData; error?: string } {
  const trimmed = name.trim()
  if (!trimmed) return { data, error: '请填写姓名。' }
  if (trimmed.length > 20) return { data, error: '姓名请控制在 20 个字以内。' }
  const existing = data.employees.find((employee) => employee.name === trimmed)
  if (existing?.active) return { data, error: '已经有这位员工。' }
  if (existing) {
    return {
      data: {
        ...data,
        employees: data.employees.map((employee) =>
          employee.id === existing.id ? { ...employee, active: true } : employee,
        ),
      },
    }
  }
  const employee: Employee = { id: `emp-${now.getTime().toString(36)}`, name: trimmed, active: true }
  return { data: { ...data, employees: [...data.employees, employee] } }
}

export function removeEmployee(data: AppData, id: string): { data: AppData; error?: string } {
  const existing = data.employees.find((employee) => employee.id === id && employee.active)
  if (!existing) return { data, error: '找不到这位员工。' }
  return {
    data: {
      ...data,
      employees: data.employees.map((employee) =>
        employee.id === id ? { ...employee, active: false } : employee,
      ),
    },
  }
}

export function withSession(data: AppData, session: Session): AppData {
  return { ...data, session }
}
