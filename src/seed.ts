import { addDays, atShanghai, todayShanghai } from './date'
import type { AppData, Report } from './types'

interface SeedFields {
  tasks: string
  summary: string
  plan: string
  selfScore: number
  submittedHour: number
  submittedMinute: number
  reviewed?: boolean
  review?: string
  reviewHour?: number
  reviewMinute?: number
}

function make(employeeId: string, date: string, fields: SeedFields): Report {
  const submittedAt = atShanghai(date, fields.submittedHour, fields.submittedMinute)
  const reviewed = fields.reviewed === true
  return {
    id: `${employeeId}:${date}`,
    employeeId,
    date,
    tasks: fields.tasks,
    summary: fields.summary,
    plan: fields.plan,
    selfScore: fields.selfScore,
    review: reviewed ? (fields.review ?? '').trim() : '',
    attachments: [],
    reviewAttachments: [],
    reviewedAt: reviewed ? atShanghai(date, fields.reviewHour ?? 16, fields.reviewMinute ?? 0) : null,
    submittedAt,
    updatedAt: submittedAt,
  }
}

export function createSeed(now = new Date()): AppData {
  const today = todayShanghai(now)
  const yesterday = addDays(today, -1)
  const day2 = addDays(today, -2)
  const day3 = addDays(today, -3)

  return {
    session: null,
    employees: [
      { id: 'emp-liu', name: '刘飞飞', active: true },
      { id: 'emp-fu', name: '付迎迎', active: true },
      { id: 'emp-he', name: '何远涛', active: true },
      { id: 'emp-zhan', name: '詹静静', active: true },
    ],
    reports: [
      make('emp-fu', today, {
        tasks: '把日报表单的校验补上，并加宽手机上的自评分滑条，避免手指点不准。',
        summary: '三个文本框和滑条已经能交到本地。审阅之后是否锁定，下午会按「保存审阅即锁定，空评语也锁定」自测一遍。',
        plan: '如果今天的审阅没问题，就整理一段给同事的填写说明。',
        selfScore: 8,
        submittedHour: 9,
        submittedMinute: 24,
      }),
      make('emp-liu', today, {
        tasks: '整理本周还没收口的需求，并把日报首页收成「选身份、填姓名、进入」。',
        summary: '首页信息少一些之后，路径清楚了。空列表的文案还偏长，想再削掉一句。',
        plan: '根据审阅意见改空状态文案，并核对示例日报是否覆盖「空评语」。',
        selfScore: 7,
        submittedHour: 9,
        submittedMinute: 41,
      }),
      make('emp-he', yesterday, {
        tasks: '画出员工填写页和上级审阅页的线框，把五个区域的顺序定下来。',
        summary: '顺序按任务、总结、计划、自评分往下排，审阅框只出现在上级页。这样员工不会把评语写进自己的总结里。',
        plan: '出一版首页，并决定示例里用哪几位同事。',
        selfScore: 9,
        submittedHour: 9,
        submittedMinute: 10,
        reviewed: true,
        review: '顺序就这样。首页别写长说明，怎么运行放到 README。',
        reviewHour: 15,
        reviewMinute: 20,
      }),
      make('emp-zhan', yesterday, {
        tasks: '搭好前端骨架，日期按上海时区切天，避免快到零点时提交算错日期。',
        summary: '加减日期用当天中午做锚点，跨月试过是对的。数据先放在浏览器本地。',
        plan: '接上提交，同一天再次提交就覆盖，直到被审阅。',
        selfScore: 8,
        submittedHour: 9,
        submittedMinute: 30,
        reviewed: true,
        review: '时区单独处理是对的。先不要加后端。',
        reviewHour: 15,
        reviewMinute: 36,
      }),
      make('emp-liu', yesterday, {
        tasks: '请三位同事看过字段说明，收集他们希望日报里出现的内容。',
        summary: '大家接受现在这四项。有人问审阅能不能先空着，之后再补一句，这和「空评语也算审过」一致。',
        plan: '把填写方式发到群里，提醒从今天开始试填。',
        selfScore: 8,
        submittedHour: 10,
        submittedMinute: 5,
        reviewed: true,
        review: '',
        reviewHour: 16,
        reviewMinute: 2,
      }),
      make('emp-fu', day2, {
        tasks: '核对上周例会留下的待办，把还没关闭的三件记进自己的清单。',
        summary: '两件已经有负责人。客户回访还缺时间，我先占在周四下午。',
        plan: '确认回访时间，明天的日报里写上结论。',
        selfScore: 7,
        submittedHour: 9,
        submittedMinute: 18,
        reviewed: true,
        review: '回访不要再往后推，周四下午可以。',
        reviewHour: 16,
        reviewMinute: 10,
      }),
      make('emp-he', day2, {
        tasks: '区分「还没审」和「审过但评语是空的」，避免空字符串把两种状态混在一起。',
        summary: '准备用「有没有审阅时间」来决定员工还能不能改。只看评语是不是空的会锁错。',
        plan: '把这个状态写到按钮上，员工能看出今天是可改还是已锁定。',
        selfScore: 9,
        submittedHour: 9,
        submittedMinute: 48,
        reviewed: true,
        review: '按审阅时间锁定。评语为空也要锁。',
        reviewHour: 16,
        reviewMinute: 28,
      }),
      make('emp-zhan', day2, {
        tasks: '重排上级列表：没审的放前面，自评分用单独的数字标出来。',
        summary: '窄屏下列表和详情改成一次只看一块，详情顶部留返回。宽屏可以并排。',
        plan: '再确认切换日期时要不要留着刚才打开的那一份。',
        selfScore: 8,
        submittedHour: 10,
        submittedMinute: 12,
        reviewed: true,
        review: '没审的放前面。一切换日期就回到列表。',
        reviewHour: 16,
        reviewMinute: 40,
      }),
      make('emp-liu', day3, {
        tasks: '把上周散落在聊天里的待办收成一张表，标出哪些要写进日报。',
        summary: '表已经给到同事。有人希望总结里可以写卡点，不只写完成项。',
        plan: '线框里给总结留够高度，并在旁边提示可以写卡点。',
        selfScore: 7,
        submittedHour: 9,
        submittedMinute: 6,
        reviewed: true,
        review: '不用加字段。卡点写在总结里就行。',
        reviewHour: 15,
        reviewMinute: 5,
      }),
      make('emp-he', day3, {
        tasks: '约下周一的客户回访，并把上次没问完的两个问题补进提纲。',
        summary: '客户改到下午，提纲已更新，内部也同步过了。',
        plan: '回访前和付迎迎对一下现在能承诺的范围。',
        selfScore: 8,
        submittedHour: 9,
        submittedMinute: 52,
        reviewed: true,
        review: '范围先别承诺太满，对完再回客户。',
        reviewHour: 15,
        reviewMinute: 48,
      }),
    ],
  }
}
