import { randomInt } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { eq } from 'drizzle-orm'
import { CONTAINERS, getContainer } from '../src/blob.ts'
import type { Database } from '../src/db/client.ts'
import {
  applicationActivityFlows,
  applicationBasicInfos,
  applicationElectricities,
  applicationFaqs,
  applicationFireIsolations,
  applicationFireProtections,
  applicationInspections,
  applicationInsurances,
  applicationOutdoors,
  applicationPersonnels,
  applicationRegulations,
  applicationRules,
  applications,
  applicationVehicles,
  applicationVenueLayouts,
  uploadedFiles,
  users,
} from '../src/db/schema.ts'
import { hashPassword } from '../src/password.ts'
import { BCRYPT_ROUNDS, type Seeder } from './seeder.ts'

/**
 * Test data for the business verification screens: five approved
 * applications, each with a new applicant account, filled-in basic info and
 * one PDF attachment. Ported from the Laravel BusinessVerifyScenarioSeeder.
 * Not part of the default run; every run adds five more applicants.
 */

const ATTACHMENT = {
  // A fixed ID, so running again updates the same row. It follows the
  // generated-ID format (file_ + 16 [a-z0-9]), which the file routes require.
  id: 'file_bizverifytestpdf',
  path: 'uploads/test-data/business-verify-test-data.pdf',
  filename: '業務審核測試資料.pdf',
  mimeType: 'application/pdf',
  source: new URL('./data/business-verify-test-data.pdf', import.meta.url),
}

const APPLICANT_PASSWORD = '8080'

/** Application::SECTIONS: completion_status key and table of each section. */
const SECTIONS = {
  basicInfo: applicationBasicInfos,
  venueLayout: applicationVenueLayouts,
  personnel: applicationPersonnels,
  insurance: applicationInsurances,
  activityFlow: applicationActivityFlows,
  electricity: applicationElectricities,
  vehicle: applicationVehicles,
  fireProtection: applicationFireProtections,
  fireIsolation: applicationFireIsolations,
  outdoor: applicationOutdoors,
  inspection: applicationInspections,
  rules: applicationRules,
  regulations: applicationRegulations,
  faq: applicationFaqs,
}

interface DateRange { start: string; end: string }

interface VenueDates {
  venueId: string
  venueName: string
  moveIn: DateRange
  activity: DateRange
  moveOut: DateRange
  other: string
}

interface Scenario {
  responsiblePerson: string
  phone: string
  organizationName: string
  businessNumber: string
  activityName: string
  activityFormat: string
  venueIds: string[]
  venueApplicationDates: VenueDates[]
  personnel?: Array<{ name: string; phone: string; responsibility: string }>
}

function venueDates(venueId: string, venueName: string, moveIn: string, activity: string, moveOut: string): VenueDates {
  return {
    venueId,
    venueName,
    moveIn: { start: moveIn, end: moveIn },
    activity: { start: activity, end: activity },
    moveOut: { start: moveOut, end: moveOut },
    other: '',
  }
}

/** YYYY-MM-DD, `days` after `date` (also YYYY-MM-DD). */
function addDays(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`)
  day.setUTCDate(day.getUTCDate() + days)
  return day.toISOString().slice(0, 10)
}

/** Move-in on `start`, activity the next day, move-out the day after. */
function venueDatesFrom(venueId: string, venueName: string, start: string): VenueDates {
  return venueDates(venueId, venueName, start, addDays(start, 1), addDays(start, 2))
}

function scenarios(): Scenario[] {
  // One applicant books 二號倉庫 twice, on random dates in August.
  const firstStart = `2026-08-${String(randomInt(1, 11)).padStart(2, '0')}`
  const secondStart = addDays(firstStart, randomInt(7, 15))

  return [
    {
      responsiblePerson: '林采青',
      phone: '0911000001',
      organizationName: '島嶼手感文化工作室',
      businessNumber: '24536810',
      activityName: '島嶼手感生活節',
      activityFormat: '以生活選物、手作體驗與小型職人講座為主的文創市集活動。',
      venueIds: ['warehouse-1'],
      venueApplicationDates: [
        venueDates('warehouse-1', '一號倉庫', '2026-07-01', '2026-07-02', '2026-07-03'),
      ],
    },
    {
      responsiblePerson: '陳尚宇',
      phone: '0911000002',
      organizationName: '慢光插畫策展有限公司',
      businessNumber: '24536828',
      activityName: '慢光插畫博覽週',
      activityFormat: '集合插畫品牌、紙品設計、簽繪交流與限定快閃店的分週展售活動。',
      venueIds: ['warehouse-2'],
      venueApplicationDates: [
        venueDatesFrom('warehouse-2', '二號倉庫', firstStart),
        venueDatesFrom('warehouse-2', '二號倉庫', secondStart),
      ],
    },
    {
      responsiblePerson: '黃若庭',
      phone: '0911000003',
      organizationName: '竹聲設計研究社',
      businessNumber: '24536836',
      activityName: '竹光好意設計展',
      activityFormat: '以竹材工藝、永續設計、戶外裝置與親子體驗構成的跨場地展覽。',
      venueIds: ['warehouse-3', 'multi-function-hall', 'baroque-garden'],
      venueApplicationDates: [
        venueDates('warehouse-3', '三號倉庫', '2026-09-01', '2026-09-02', '2026-09-03'),
        venueDates('multi-function-hall', '多功能展演廳', '2026-09-04', '2026-09-05', '2026-09-06'),
        venueDates('baroque-garden', '巴洛克花園', '2026-09-07', '2026-09-08', '2026-09-09'),
      ],
    },
    {
      responsiblePerson: '周映禾',
      phone: '0911000005',
      organizationName: '光合城市策展有限公司',
      businessNumber: '24536852',
      activityName: '城市竹影互動展',
      activityFormat: '以竹材燈光裝置、互動影像與城市生活設計為主題的跨場域展覽。',
      venueIds: ['warehouse-5', 'creative-street-east', 'creative-street-west'],
      venueApplicationDates: [
        venueDates('warehouse-5', '五號倉庫', '2026-09-01', '2026-09-02', '2026-09-03'),
        venueDates('creative-street-east', '文創大街東側', '2026-09-04', '2026-09-05', '2026-09-06'),
        venueDates('creative-street-west', '文創大街西側', '2026-09-07', '2026-09-08', '2026-09-09'),
      ],
      personnel: [
        { name: '周映禾', phone: '0911000005', responsibility: '活動總負責' },
        { name: '鄭惟恩', phone: '0911000014', responsibility: '場地進退場協調' },
        { name: '蔡宥嘉', phone: '0911000024', responsibility: '現場安全巡檢' },
      ],
    },
    {
      responsiblePerson: '吳品安',
      phone: '0911000004',
      organizationName: '椰林漫遊創意企劃',
      businessNumber: '24536844',
      activityName: '椰林漫遊創作市集',
      activityFormat: '結合戶外文創攤位、街頭音樂、循環選物與倉庫主題展示的多場地活動。',
      venueIds: ['warehouse-4', 'creative-street-full'],
      venueApplicationDates: [
        venueDates('warehouse-4', '四號倉庫', '2026-10-01', '2026-10-02', '2026-10-03'),
        venueDates('warehouse-4', '四號倉庫', '2026-10-11', '2026-10-12', '2026-10-13'),
        venueDates('creative-street-full', '文創大街全區', '2026-10-05', '2026-10-06', '2026-10-07'),
      ],
    },
  ]
}

/** Earliest start and latest end of one period over all venues. */
function span(dates: VenueDates[], period: 'moveIn' | 'activity' | 'moveOut'): DateRange {
  const starts = dates.map((d) => d[period].start).sort()
  const ends = dates.map((d) => d[period].end).sort()
  return { start: starts[0]!, end: ends.at(-1)! }
}

/** The venues' free-text notes as one line, or null when there are none. */
function otherText(dates: VenueDates[]): string | null {
  const items = dates
    .filter((d) => d.other.trim() !== '')
    .map((d) => `${d.venueName || d.venueId}: ${d.other.trim()}`)
  return items.length ? items.join('; ') : null
}

const ALPHANUMERIC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]

/** Str::random(8) that no account uses yet. */
async function unusedAccount(tx: Transaction): Promise<string> {
  for (;;) {
    const account = Array.from({ length: 8 }, () => ALPHANUMERIC[randomInt(ALPHANUMERIC.length)]).join('')
    const [taken] = await tx.select({ id: users.id }).from(users).where(eq(users.account, account))
    if (!taken) return account
  }
}

export const businessVerifySeeder: Seeder = {
  name: 'business-verify',
  description: '業務審核測試資料（新增 5 個已核准的申請與附件 PDF，需要 Blob）',
  async run(db: Database) {
    const pdf = await readFile(ATTACHMENT.source)
    await getContainer(CONTAINERS.attachments)
      .getBlockBlobClient(ATTACHMENT.path)
      .uploadData(pdf, { blobHTTPHeaders: { blobContentType: ATTACHMENT.mimeType } })

    const password = await hashPassword(APPLICANT_PASSWORD, BCRYPT_ROUNDS)
    const completionStatus = Object.fromEntries(Object.keys(SECTIONS).map((key) => [key, true]))
    const accounts: string[] = []

    await db.transaction(async (tx) => {
      const now = new Date()
      const fileFields = {
        filename: ATTACHMENT.filename,
        mimeType: ATTACHMENT.mimeType,
        size: pdf.length,
        path: ATTACHMENT.path,
        uploadedBy: null,
        uploadedAt: now,
        updatedAt: now,
        purgedAt: null,
      }
      await tx.insert(uploadedFiles)
        .values({ id: ATTACHMENT.id, ...fileFields, createdAt: now })
        .onDuplicateKeyUpdate({ set: fileFields })

      for (const scenario of scenarios()) {
        const account = await unusedAccount(tx)
        const [user] = await tx.insert(users).values({
          name: scenario.responsiblePerson,
          account,
          email: null,
          password,
          phone: scenario.phone,
          role: 'applicant',
          isActive: true,
          createdAt: now,
          updatedAt: now,
        }).$returningId()

        const [application] = await tx.insert(applications).values({
          applicantId: user!.id,
          status: 'approved',
          completionStatus,
          businessVerifiedAt: now,
          createdAt: now,
          updatedAt: now,
        }).$returningId()
        const applicationId = application!.id

        for (const table of Object.values(SECTIONS)) {
          if (table === applicationBasicInfos || table === applicationPersonnels) continue
          await tx.insert(table).values({ applicationId, createdAt: now, updatedAt: now })
        }

        const dates = scenario.venueApplicationDates
        const moveIn = span(dates, 'moveIn')
        const activity = span(dates, 'activity')
        const moveOut = span(dates, 'moveOut')
        await tx.insert(applicationBasicInfos).values({
          applicationId,
          organizationName: scenario.organizationName,
          unifiedBusinessNumber: scenario.businessNumber,
          activityName: scenario.activityName,
          activityDescription: scenario.activityFormat,
          venueIds: scenario.venueIds,
          venueApplicationDates: dates,
          moveInStartDate: moveIn.start,
          moveInEndDate: moveIn.end,
          activityStartDate: activity.start,
          activityEndDate: activity.end,
          moveOutStartDate: moveOut.start,
          moveOutEndDate: moveOut.end,
          elseDate: otherText(dates),
          businessContacts: [{ name: scenario.responsiblePerson, phone: scenario.phone }],
          businessAttachmentFileIds: [ATTACHMENT.id],
          createdAt: now,
          updatedAt: now,
        })
        await tx.insert(applicationPersonnels).values({
          applicationId,
          personnel: scenario.personnel ?? null,
          createdAt: now,
          updatedAt: now,
        })
        accounts.push(account)
      }
    })

    return `新增 ${accounts.length} 個申請者（密碼 ${APPLICANT_PASSWORD}）：${accounts.join(', ')}`
  },
}
