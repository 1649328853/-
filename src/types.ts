export type Role = 'admin' | 'manager' | 'employee'

export interface ManagerAccount {
  id: string
  name: string
  employeeIds: string[]
}

export interface Employee {
  id: string
  name: string
  /** False after a manager removes them from the picker. Their reports stay. */
  active: boolean
}

export interface Attachment {
  id: string
  name: string
  mime: string
  size: number
  url: string
}

export interface Report {
  id: string
  employeeId: string
  /** Calendar day in Asia/Shanghai, YYYY-MM-DD. */
  date: string
  tasks: string
  summary: string
  plan: string
  selfScore: number
  review: string
  attachments: Attachment[]
  reviewAttachments: Attachment[]
  /**
   * When the manager last saved a review. Null means not reviewed yet.
   * An empty review string with a timestamp still counts as reviewed.
   */
  reviewedAt: string | null
  submittedAt: string
  updatedAt: string
}

export interface Session {
  role: Role
  name: string
  employeeId: string | null
}

export interface AppData {
  employees: Employee[]
  reports: Report[]
  managers?: ManagerAccount[]
  session: Session | null
}

export interface ReportDraft {
  tasks: string
  summary: string
  plan: string
  selfScore: number
}
