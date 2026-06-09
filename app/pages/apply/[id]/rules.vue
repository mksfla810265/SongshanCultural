<script setup lang="ts">
import { z } from 'zod'

definePageMeta({ layout: 'applicant' })

const route = useRoute()
const applicationId = route.params.id as string
const notificationStore = useNotificationStore()
const {
  ruleAcknowledgementTitle,
  ruleAcknowledgementMessage,
  setRulesAcknowledgementComplete,
  setRulesAcknowledgementData,
} = useRulesNavigationGuard(applicationId)

const rulesSchema = z.object({
  electricityAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
  vehicleAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
  wasteAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
  networkAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
  fireIsolationAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
  equipmentAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
  advertisingAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
  otherRemindersAcknowledged: z.boolean().refine(val => val === true, { message: ruleAcknowledgementMessage }),
})

type RulesForm = z.infer<typeof rulesSchema>
type RuleField = keyof RulesForm
interface RuleSection {
  key: string
  title: string
  field: RuleField
  items: string[]
}

const defaultRulesValues: RulesForm = {
  electricityAcknowledged: false,
  vehicleAcknowledged: false,
  wasteAcknowledged: false,
  networkAcknowledged: false,
  fireIsolationAcknowledged: false,
  equipmentAcknowledged: false,
  advertisingAcknowledged: false,
  otherRemindersAcknowledged: false,
}

function getRulesPayload(input: unknown): Partial<RulesForm> {
  const source = (input as any)?.data ?? (input as any)?.rules ?? input

  if (typeof source === 'string') {
    try {
      return JSON.parse(source)
    } catch {
      return {}
    }
  }

  return source && typeof source === 'object' ? source as Partial<RulesForm> : {}
}

function normalizeRules(input: unknown): RulesForm {
  const source = getRulesPayload(input)
  const values = { ...defaultRulesValues }

  for (const key of Object.keys(values) as RuleField[]) {
    values[key] = source[key] === true
  }

  return values
}

const { data: existing } = await useFetch(`/api/applications/${applicationId}/rules`)

const rulesForm = reactive<RulesForm>(normalizeRules(existing.value))
const rulesData = computed<RulesForm>(() => ({ ...rulesForm }))

// Expandable sections
const expandedSections = ref<Record<string, boolean>>({})

function toggleSection(key: string) {
  expandedSections.value[key] = !expandedSections.value[key]
}

// Auto-save
async function saveFn(data: RulesForm) {
  await $fetch(`/api/applications/${applicationId}/auto-save`, {
    method: 'POST',
    body: {
      section: 'rules',
      data,
    },
  })
}

const { isDirty, isSaving, lastSavedAt, saveNow } = useAutoSave({
  data: rulesData,
  saveFn,
})

const { completionPercent } = useFormProgress(
  rulesSchema,
  computed(() => rulesForm as Record<string, unknown>),
)

// Rules content
const ruleSections: RuleSection[] = [
  {
    key: 'electricity',
    title: '用電',
    field: 'electricityAcknowledged',
    items: [
      '用電量需於協調會前提供，園區依實際用量收費',
      '不得私接電源，違者園區有權立即斷電',
      '場地內用電設備需符合安全規範',
      '活動期間若發生跳電，應立即通知場務人員',
      '撤場時需確認所有電器設備已關閉',
    ],
  },
  {
    key: 'vehicle',
    title: '車輛',
    field: 'vehicleAcknowledged',
    items: [
      '車輛進出園區需事先申請通行證',
      '園區內限速 10 公里，禁止鳴喇叭',
      '大型車輛（3.5噸以上）進出需場務人員引導',
      '卸貨完成後車輛需立即駛離或停放指定位置',
      '活動期間園區不提供停車位',
    ],
  },
  {
    key: 'waste',
    title: '垃圾',
    field: 'wasteAcknowledged',
    items: [
      '活動產生之垃圾由申請單位自行清運',
      '禁止將垃圾棄置於園區公共區域',
      '大型廢棄物需事先告知園區安排清運',
      '施工廢料需當日清運，不得留置場地內過夜',
      '如有廚餘，需使用密封容器存放並每日清理',
    ],
  },
  {
    key: 'network',
    title: '網路',
    field: 'networkAcknowledged',
    items: [
      '園區提供有線網路接點，需自備網路設備',
      '無線網路僅供基本使用，不保證頻寬',
      '如需大量頻寬請自行向電信業者申請專線',
      '不得擅自設定或修改園區網路設備',
    ],
  },
  {
    key: 'fireIsolation',
    title: '消防隔離',
    field: 'fireIsolationAcknowledged',
    items: [
      '消防隔離時段為 07:00-22:00',
      '需提前 3 個工作天申請消防隔離',
      '消防隔離期間申請單位需自行負責安全',
      '現場需有管理人全程在場',
      '消防隔離結束後需通知場務恢復消防系統',
    ],
  },
  {
    key: 'equipment',
    title: '園區設備借用',
    field: 'equipmentAcknowledged',
    items: [
      '設備借用需於進場時登記領取',
      '設備如有損壞需照價賠償',
      '借用設備限活動期間使用，不得轉借',
      '撤場時需完整歸還所有借用設備',
    ],
  },
  {
    key: 'advertising',
    title: '廣告',
    field: 'advertisingAcknowledged',
    items: [
      '園區內張貼廣告需經園區核准',
      '不得於建築物外牆、地面噴漆或張貼',
      '活動結束後需清除所有廣告物',
      '付費宣傳版位依合約規定使用',
    ],
  },
  {
    key: 'otherReminders',
    title: '其他提醒事項',
    field: 'otherRemindersAcknowledged',
    items: [
      '園區開放時間為每日 08:00-22:00',
      '活動音量不得超過環保局規定標準',
      '禁止攜帶危險物品進入園區',
      '園區為禁菸區域',
      '如遇天然災害，園區有權要求暫停活動',
      '申請單位需為活動投保公共意外責任險',
    ],
  },
]

const allRulesChecked = computed(() =>
  ruleSections.every(section => rulesForm[section.field]),
)

watch(
  allRulesChecked,
  isComplete => setRulesAcknowledgementComplete(isComplete),
  { immediate: true },
)

watch(
  rulesData,
  value => setRulesAcknowledgementData(value),
  { immediate: true, deep: true },
)

// Navigation
async function onSubmit() {
  const formValues = { ...rulesForm }

  if (!allRulesChecked.value) {
    for (const section of ruleSections) {
      if (!rulesForm[section.field]) {
        expandedSections.value[section.key] = true
      }
    }

    await saveFn(formValues)
    notificationStore.add('warning', ruleAcknowledgementTitle, ruleAcknowledgementMessage, 7000)
    return
  }

  await saveFn(formValues)
  await navigateTo(`/apply/${applicationId}/regulations`)
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">場地使用常用規則</h1>
        <p class="mt-1 text-sm text-gray-500">請詳閱以下規則並逐項確認</p>
      </div>
      <div class="flex items-center gap-3">
        <span v-if="isSaving" class="text-xs text-gray-400">儲存中...</span>
        <span v-else-if="lastSavedAt" class="text-xs text-gray-400">已自動儲存</span>
        <button
          type="button"
          class="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          :disabled="isSaving"
          @click="saveNow"
        >
          儲存
        </button>
      </div>
    </div>

    <form @submit.prevent="onSubmit" class="space-y-4">
      <div
        v-for="section in ruleSections"
        :key="section.key"
        class="rounded-xl border border-neutral-200 bg-white shadow-sm"
      >
        <!-- Section header -->
        <button
          type="button"
          class="flex w-full items-center justify-between px-5 py-4 text-left transition-colors hover:bg-neutral-50"
          @click="toggleSection(section.key)"
        >
          <div class="flex items-center gap-3">
            <h3 class="text-base font-semibold text-neutral-800">{{ section.title }}</h3>
            <LucideCheck
              v-if="rulesForm[section.field]"
              class="h-4 w-4 text-green-600"
            />
          </div>
          <LucideChevronDown
            class="size-5 text-neutral-400 transition-transform duration-200"
            :class="{ 'rotate-180': expandedSections[section.key] }"
          />
        </button>

        <!-- Section content -->
        <div
          class="grid transition-all duration-300 ease-in-out"
          :class="expandedSections[section.key] ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'"
        >
          <div class="overflow-hidden">
            <div class="space-y-4 border-t border-neutral-100 px-5 pb-5 pt-4">
              <ul class="space-y-2">
                <li
                  v-for="(item, idx) in section.items"
                  :key="idx"
                  class="flex items-start gap-2 text-sm text-gray-600"
                >
                  <LucideCircle class="mt-1.5 h-2 w-2 shrink-0 text-gray-400" />
                  <span>{{ item }}</span>
                </li>
              </ul>

              <label class="flex items-center gap-3 cursor-pointer rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                <input
                  v-model="rulesForm[section.field]"
                  type="checkbox"
                  class="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                />
                <span class="text-sm font-medium text-gray-700">我已詳閱並了解上述規則</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <!-- Link to detailed documents -->
      <div class="rounded-lg border border-blue-200 bg-blue-50 p-4">
        <p class="text-sm text-blue-700">
          <LucideFileText class="inline h-4 w-4 mr-1" />
          完整場地使用規則文件請參閱
          <a
            href="#"
            class="font-medium underline hover:text-blue-900"
          >
            松山文創園區場地使用管理辦法
          </a>
        </p>
      </div>

      <!-- Navigation -->
      <div class="flex items-center justify-between border-t border-gray-200 pt-6">
        <NuxtLink
          :to="`/apply`"
          class="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        >
          返回列表
        </NuxtLink>
        <button
          type="submit"
          class="rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 transition-colors"
        >
          下一步
        </button>
      </div>
    </form>
  </div>
</template>
